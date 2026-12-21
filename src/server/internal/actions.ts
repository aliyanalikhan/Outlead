"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { mailboxes } from "@/db/schema";
import { requireUser } from "@/server/session";
import { verifyMailboxImap } from "./inbox-sync";
import { addMailbox, deleteMailbox, setMailboxStatus } from "./mailboxes";
import { verifyMailboxSmtp } from "./mailer";
import {
  createInternalCampaign,
  discoverAndEnrichLeads,
  importInternalCsvLeads,
  saveCampaignStep,
  setInternalCampaignStatus,
} from "./service";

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

export async function importInternalCsvAction(
  _prev: InternalActionState,
  formData: FormData,
): Promise<InternalActionState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const campaignId = String(formData.get("campaignId") ?? "");
  const csv = String(formData.get("csv") ?? "");
  if (!csv.trim()) return { error: "Paste CSV rows (email,first_name,last_name,company_name)." };
  try {
    const res = await importInternalCsvLeads(accountId, campaignId, csv);
    revalidatePath("/app/mailboxes");
    return { ok: `Imported ${res.imported} leads (${res.skipped} skipped / failed MX).` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Import failed." };
  }
}

export async function discoverLeadsAction(
  _prev: InternalActionState,
  formData: FormData,
): Promise<InternalActionState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const campaignId = String(formData.get("campaignId") ?? "");
  const provider = String(formData.get("provider") ?? "tavily");
  const query = String(formData.get("query") ?? "").trim();
  if (!query) return { error: "Enter a search query." };
  try {
    const res = await discoverAndEnrichLeads(accountId, campaignId, {
      provider: provider === "serper" ? "serper" : "tavily",
      query,
      limit: 10,
    });
    revalidatePath("/app/mailboxes");
    return { ok: `Found ${res.found} domains, imported ${res.imported} verified leads (${res.skipped} skipped).` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Discovery failed." };
  }
}
