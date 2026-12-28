"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { companyProfiles, internalCampaigns, mailboxes } from "@/db/schema";
import { runAction, type FormState } from "@/server/outreach/run";
import { OutreachError } from "@/server/outreach/service";
import { requireUser } from "@/server/session";
import { hasCredit, NO_CREDIT } from "./credit";
import { isPublicHostname } from "./enrich";
import { verifyMailboxImap } from "./inbox-sync";
import { addMailbox, deleteMailbox, setMailboxStatus } from "./mailboxes";
import { verifyMailboxSmtp } from "./mailer";
import { sendInternalReply } from "./reply";
import {
  createInternalCampaign,
  discoverAndEnrichLeads,
  discoverFromAllSources,
  importInternalCsvLeads,
  importInternalDatasetLeads,
  saveCampaignStep,
  setInternalCampaignStatus,
  suggestCampaignsFromBusiness,
  type SuggestedCampaign,
} from "./service";
import { blockEntries, removeBlocked } from "./suppression";

export type InternalActionState = { error?: string; ok?: string };

const addMailboxSchema = z.object({
  email: z.string().email(),
  fromEmail: z.string().email().nullable().optional(),
  displayName: z.string().trim().max(120).default(""),
  appPassword: z.string().min(8).max(128),
  dailyCap: z.coerce.number().int().min(1).max(100).default(25),
  smtpHost: z.string().trim().min(1).max(200).default("smtp.gmail.com"),
  smtpPort: z.coerce.number().int().min(1).max(65535).default(587),
  imapHost: z.string().trim().min(1).max(200).default("imap.gmail.com"),
  imapPort: z.coerce.number().int().min(1).max(65535).default(993),
});

export async function addMailboxAction(
  _prev: InternalActionState,
  formData: FormData,
): Promise<InternalActionState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const smtpHostRaw = String(formData.get("smtpHost") ?? "").trim();
  const imapHostRaw = String(formData.get("imapHost") ?? "").trim();
  const fromEmailRaw = String(formData.get("fromEmail") ?? "").trim();
  const parsed = addMailboxSchema.safeParse({
    email: formData.get("email"),
    fromEmail: fromEmailRaw || null,
    displayName: formData.get("displayName") ?? "",
    appPassword: formData.get("appPassword"),
    dailyCap: formData.get("dailyCap") ?? 25,
    smtpHost: smtpHostRaw || "smtp.gmail.com",
    smtpPort: formData.get("smtpPort") || 587,
    imapHost: imapHostRaw || "imap.gmail.com",
    imapPort: formData.get("imapPort") || 993,
  });
  if (!parsed.success) return { error: "Enter a valid email address, password/app password, and daily cap (1–100)." };
  if (!isPublicHostname(parsed.data.smtpHost) || !isPublicHostname(parsed.data.imapHost)) {
    return { error: "Enter the mail server as a host name, for example smtp.gmail.com." };
  }

  try {
    const added = await addMailbox(accountId, parsed.data);
    revalidatePath("/app/mailboxes");
    return { ok: `Added ${added.email}. Click Test to verify SMTP and IMAP.` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not save mailbox." };
  }
}

export async function testMailboxAction(
  _prev: InternalActionState,
  formData: FormData,
): Promise<InternalActionState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const mailboxId = String(formData.get("mailboxId") ?? "");
  const [row] = await db
    .select()
    .from(mailboxes)
    .where(and(eq(mailboxes.id, mailboxId), eq(mailboxes.accountId, accountId)));
  if (!row) return { error: "Mailbox not found." };

  const smtp = await verifyMailboxSmtp(row);
  if (!smtp.ok) return { error: `SMTP failed: ${smtp.error}` };
  const imap = await verifyMailboxImap(row);
  if (!imap.ok) return { error: `IMAP failed: ${imap.error}` };

  await setMailboxStatus(accountId, mailboxId, "active");
  revalidatePath("/app/mailboxes");
  return { ok: `${row.email}: SMTP and IMAP verified.` };
}

export async function toggleMailboxAction(formData: FormData) {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const mailboxId = String(formData.get("mailboxId") ?? "");
  const next = formData.get("status") === "paused" ? "paused" : "active";
  await setMailboxStatus(accountId, mailboxId, next);
  revalidatePath("/app/mailboxes");
}

export async function setMailboxCapAction(
  _prev: InternalActionState,
  formData: FormData,
): Promise<InternalActionState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const mailboxId = String(formData.get("mailboxId") ?? "");
  const dailyCap = Number(formData.get("dailyCap"));
  // Same range as the database check.
  if (!Number.isInteger(dailyCap) || dailyCap < 1 || dailyCap > 100) return { error: "Enter a whole number from 1 to 100." };
  const updated = await db
    .update(mailboxes)
    .set({ dailyCap })
    .where(and(eq(mailboxes.id, mailboxId), eq(mailboxes.accountId, accountId)))
    .returning({ id: mailboxes.id });
  if (updated.length === 0) return { error: "Mailbox not found." };
  revalidatePath("/app/mailboxes");
  return { ok: "Saved." };
}

export async function removeMailboxAction(formData: FormData) {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const mailboxId = String(formData.get("mailboxId") ?? "");
  await deleteMailbox(accountId, mailboxId);
  revalidatePath("/app/mailboxes");
}

export async function createInternalCampaignAction(
  _prev: InternalActionState,
  formData: FormData,
): Promise<InternalActionState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Enter a campaign name." };
  const offer = String(formData.get("offer") ?? "").trim();
  const instructions = String(formData.get("instructions") ?? "").trim();
  const dailyLimit = Number(formData.get("dailyLimit") ?? 75);
  try {
    await createInternalCampaign(accountId, { name, offer, instructions, dailyLimit });
    revalidatePath("/app/mailboxes");
    return { ok: `Created campaign "${name}" with 3 default sequence steps.` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to create campaign." };
  }
}

export async function setInternalCampaignStatusAction(formData: FormData) {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const campaignId = String(formData.get("campaignId") ?? "");
  const raw = String(formData.get("status") ?? "paused");
  const status = raw === "active" || raw === "archived" || raw === "draft" ? raw : "paused";
  if (status === "active" && !(await hasCredit(accountId))) redirect("/app/billing");
  await setInternalCampaignStatus(accountId, campaignId, status);
  revalidatePath("/app/mailboxes");
}

export async function saveStepAction(
  _prev: InternalActionState,
  formData: FormData,
): Promise<InternalActionState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const campaignId = String(formData.get("campaignId") ?? "");
  const stepNumber = Number(formData.get("stepNumber") ?? 1);
  const delayDays = Number(formData.get("delayDays") ?? 0);
  const subjectTemplate = String(formData.get("subjectTemplate") ?? "");
  const bodyTemplate = String(formData.get("bodyTemplate") ?? "");
  const useAiPersonalization = formData.get("useAi") === "on";
  try {
    await saveCampaignStep(accountId, campaignId, {
      stepNumber,
      delayDays,
      subjectTemplate,
      bodyTemplate,
      useAiPersonalization,
    });
    revalidatePath("/app/mailboxes");
    return { ok: `Saved step ${stepNumber}.` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to save step." };
  }
}

export type SuggestActionState = {
  error?: string;
  summary?: string;
  suggestions?: SuggestedCampaign[];
};

export type LaunchWizardState = {
  error?: string;
  campaignId?: string;
  name?: string;
  found?: number;
  imported?: number;
  skipped?: number;
};

export async function suggestCampaignsAction(
  _prev: SuggestActionState,
  formData: FormData,
): Promise<SuggestActionState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  if (!(await hasCredit(accountId))) return { error: NO_CREDIT };
  const website = String(formData.get("website") ?? "").trim();
  const details = String(formData.get("details") ?? "").trim();
  if (!website && !details) {
    return { error: "Enter your website URL or a short description of your business." };
  }
  try {
    const result = await suggestCampaignsFromBusiness({ accountId, website, details });
    return { summary: result.summary, suggestions: result.suggestions };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not analyze your business right now." };
  }
}

export async function saveInternalProfileAction(
  _prev: InternalActionState,
  formData: FormData,
): Promise<InternalActionState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const about = String(formData.get("about") ?? "").trim().slice(0, 2000);
  const facts = String(formData.get("facts") ?? "").trim().slice(0, 3000);
  const avoid = String(formData.get("avoid") ?? "").trim().slice(0, 1500);
  const meetingLink = String(formData.get("meetingLink") ?? "").trim().slice(0, 300);
  const postalAddress = String(formData.get("postalAddress") ?? "").trim().slice(0, 300);
  if (meetingLink && !/^https:\/\//i.test(meetingLink)) {
    return { error: "Meeting link must start with https:// (or leave blank)." };
  }
  await db
    .insert(companyProfiles)
    .values({ accountId, about, facts, avoid, meetingLink, postalAddress })
    .onConflictDoUpdate({
      target: companyProfiles.accountId,
      set: { about, facts, avoid, meetingLink, postalAddress, updatedAt: new Date() },
    });
  revalidatePath("/app/setup/company");
  return { ok: "Company profile saved. AI campaigns and emails now use these details." };
}

export async function saveInternalTargetingAction(
  _prev: InternalActionState,
  formData: FormData,
): Promise<InternalActionState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const campaignId = String(formData.get("campaignId") ?? "");
  const offer = String(formData.get("offer") ?? "").trim().slice(0, 1000);
  const targetingBrief = String(formData.get("targetingBrief") ?? "").trim().slice(0, 2000);
  const instructions = String(formData.get("instructions") ?? "").trim().slice(0, 2000);
  await db
    .update(internalCampaigns)
    .set({ offer, targetingBrief, instructions, updatedAt: new Date() })
    .where(and(eq(internalCampaigns.id, campaignId), eq(internalCampaigns.accountId, accountId)));
  revalidatePath("/app/setup/targeting");
  return { ok: "Targeting saved. Future emails and discovery use these settings." };
}

export async function saveInternalScheduleAction(
  _prev: InternalActionState,
  formData: FormData,
): Promise<InternalActionState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const campaignId = String(formData.get("campaignId") ?? "");
  const allowed = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const sendDays = formData
    .getAll("sendDays")
    .map((v) => String(v).toLowerCase())
    .filter((v) => allowed.includes(v));
  if (sendDays.length === 0) return { error: "Select at least one sending day." };
  const dailyLimit = Math.min(200, Math.max(0, Number(formData.get("dailyLimit") ?? 75)));
  const timezone = String(formData.get("timezone") ?? "").trim();
  if (!Intl.supportedValuesOf("timeZone").includes(timezone) && timezone !== "UTC") {
    return { error: "Pick a time zone from the list, for example America/New_York." };
  }
  const sendStartHour = Number(formData.get("sendStartHour"));
  const sendEndHour = Number(formData.get("sendEndHour"));
  if (
    !Number.isInteger(sendStartHour) ||
    !Number.isInteger(sendEndHour) ||
    sendStartHour < 0 ||
    sendEndHour > 24 ||
    sendStartHour >= sendEndHour
  ) {
    return { error: "Sending hours must be whole hours, and the start must come before the end." };
  }
  await db
    .update(internalCampaigns)
    .set({ sendDays, dailyLimit, timezone, sendStartHour, sendEndHour, updatedAt: new Date() })
    .where(and(eq(internalCampaigns.id, campaignId), eq(internalCampaigns.accountId, accountId)));
  revalidatePath("/app/setup/schedule");
  return { ok: "Sending schedule saved." };
}

export async function launchSuggestedCampaignAction(
  _prev: LaunchWizardState,
  formData: FormData,
): Promise<LaunchWizardState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  if (!(await hasCredit(accountId))) return { error: NO_CREDIT };
  const name = String(formData.get("name") ?? "").trim();
  const offer = String(formData.get("offer") ?? "").trim();
  const instructions = String(formData.get("instructions") ?? "").trim();
  const searchQuery = String(formData.get("searchQuery") ?? "").trim();
  const subjectTemplate = String(formData.get("subjectTemplate") ?? "").trim();
  const bodyTemplate = String(formData.get("bodyTemplate") ?? "").trim();

  if (!name || !searchQuery) return { error: "Missing campaign name or target search query." };

  try {
    const campaign = await createInternalCampaign(accountId, { name, offer, instructions });
    if (subjectTemplate || bodyTemplate) {
      await saveCampaignStep(accountId, campaign.id, {
        stepNumber: 1,
        delayDays: 0,
        subjectTemplate: subjectTemplate || "idea for {{company}}",
        bodyTemplate: bodyTemplate || "Hi {{first_name}},\n\nI work with teams like {{company}} on one specific problem.\n\nWorth a look?",
        useAiPersonalization: true,
      });
    }
    const found = await discoverFromAllSources(accountId, campaign.id, {
      query: searchQuery,
      fetchCount: 500,
    });
    revalidatePath("/app/campaigns");
    revalidatePath("/app/mailboxes");
    return {
      campaignId: campaign.id,
      name: campaign.name,
      found: found.found,
      imported: found.imported,
      skipped: found.skipped,
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not create campaign and discover leads." };
  }
}

export async function importInternalCsvAction(
  _prev: InternalActionState,
  formData: FormData,
): Promise<InternalActionState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  if (!(await hasCredit(accountId))) return { error: NO_CREDIT };
  const campaignId = String(formData.get("campaignId") ?? "");
  const file = formData.get("csvFile");
  let csv = String(formData.get("csv") ?? "");
  if (file instanceof File && file.size > 0) {
    if (file.size > 10 * 1024 * 1024) return { error: "CSV file must be 10 MB or smaller." };
    csv = await file.text();
  }
  if (!csv.trim()) return { error: "Upload a CSV file or paste rows (email,first_name,last_name,company)." };
  try {
    const res = await importInternalCsvLeads(accountId, campaignId, csv);
    revalidatePath("/app/mailboxes");
    revalidatePath("/app/campaigns");
    return { ok: `Imported ${res.imported} verified leads from ${res.found} rows (${res.skipped} skipped).` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Import failed." };
  }
}

export async function importInternalDatasetAction(
  _prev: InternalActionState,
  formData: FormData,
): Promise<InternalActionState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  if (!(await hasCredit(accountId))) return { error: NO_CREDIT };
  const campaignId = String(formData.get("campaignId") ?? "");
  const datasetId = String(formData.get("datasetId") ?? "").trim();
  const limit = Math.min(10_000, Math.max(1, Number(formData.get("limit") ?? 5000)));
  if (!datasetId) return { error: "Enter a lead list dataset ID." };
  try {
    const res = await importInternalDatasetLeads(accountId, campaignId, datasetId, limit);
    revalidatePath("/app/mailboxes");
    revalidatePath("/app/campaigns");
    return { ok: `Synced ${res.imported} verified leads from ${res.found} records (${res.skipped} skipped).` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Dataset sync failed." };
  }
}

export async function discoverLeadsAction(
  _prev: InternalActionState,
  formData: FormData,
): Promise<InternalActionState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  if (!(await hasCredit(accountId))) return { error: NO_CREDIT };
  const campaignId = String(formData.get("campaignId") ?? "");
  const mode = String(formData.get("provider") ?? "all");
  const query = String(formData.get("query") ?? "").trim();
  if (!query) return { error: "Enter a search query." };
  try {
    const res =
      mode === "all"
        ? await discoverFromAllSources(accountId, campaignId, { query, fetchCount: 500 })
        : await discoverAndEnrichLeads(accountId, campaignId, {
            provider: mode === "deep" || mode === "serper" ? "serper" : "tavily",
            query,
            limit: 20,
          });
    revalidatePath("/app/mailboxes");
    revalidatePath("/app/campaigns");
    return { ok: `Scanned ${res.found} records, added ${res.imported} verified leads (${res.skipped} skipped).` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Lead search failed." };
  }
}

export async function sendInternalReplyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(
    "",
    async (accountId) => {
      await sendInternalReply(accountId, String(formData.get("leadId") ?? ""), String(formData.get("body") ?? ""));
      // Only after success: a re-render on refusal would swap the composer and drop the typed text.
      revalidatePath("/app/inbox");
    },
    [],
  );
}

export type BlockState = { error?: string; status?: string; rest?: string };

export async function blockEntriesAction(_prev: BlockState, formData: FormData): Promise<BlockState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  try {
    const { added, already, invalid } = await blockEntries(accountId, String(formData.get("entries") ?? ""));
    revalidatePath("/app/suppression");
    revalidatePath("/app/inbox");
    const status = [added && `Added ${added}.`, already && `${already} already on the list.`].filter(Boolean).join(" ");
    return {
      ...(status && { status }),
      ...(invalid.length > 0 && {
        error: `${invalid.length} line(s) aren't an email or domain. Fix them and try again.`,
      }),
      rest: invalid.join("\n"),
    };
  } catch (err) {
    if (err instanceof OutreachError) return { error: err.message };
    console.error("Blocking entries failed:", err instanceof Error ? err.message : err);
    return { error: "We couldn't save these entries. Please try again in a moment." };
  }
}

export async function removeBlockedAction(_prev: { error?: string }, formData: FormData): Promise<{ error?: string }> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const failed = { error: "We couldn't remove this entry. Please try again in a moment." };
  try {
    const removed = await removeBlocked(accountId, String(formData.get("id") ?? ""));
    revalidatePath("/app/suppression");
    revalidatePath("/app/inbox");
    return removed ? {} : failed;
  } catch (err) {
    console.error("Removing a block failed:", err instanceof Error ? err.message : err);
    return failed;
  }
}
