import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  campaignLeads,
  campaignSteps,
  internalCampaigns,
  outreachMessages,
  suppressionEntries,
} from "@/db/schema";
import { discoverViaOverpass, discoverViaSerper, discoverViaTavily, parseCsvLeads } from "./discover";
import { enrichDomain, hasValidMx, verifyWithHunter } from "./enrich";
import { getInternalCampaignCounts } from "./scheduler";

export async function createInternalCampaign(
  accountId: string,
  input: { name: string; offer?: string; instructions?: string; dailyLimit?: number },
) {
  const [campaign] = await db
    .insert(internalCampaigns)
    .values({
      accountId,
      name: input.name.trim(),
      offer: input.offer?.trim() ?? "",
      instructions: input.instructions?.trim() ?? "",
      dailyLimit: Math.min(200, Math.max(0, input.dailyLimit ?? 75)),
      status: "draft",
    })
    .returning();

  // Default 3-step sequence (Step 1 immediately, Follow-up 2 Day 3, Follow-up 3 Day 7).
  await db.insert(campaignSteps).values([
    {
      campaignId: campaign.id,
      stepNumber: 1,
      delayDays: 0,
      subjectTemplate: "Quick question for {{company}}",
      bodyTemplate: "Hi {{first_name}},\n\nNoticed {{company}} and wanted to reach out with a quick idea.\n\nWorth a brief chat?",
      useAiPersonalization: true,
    },
    {
      campaignId: campaign.id,
      stepNumber: 2,
      delayDays: 3,
      subjectTemplate: "Quick question for {{company}}",
      bodyTemplate: "Hi {{first_name}}, just bumping this in case it got buried. Happy to share a 2-line summary if helpful.",
      useAiPersonalization: true,
    },
    {
      campaignId: campaign.id,
      stepNumber: 3,
      delayDays: 7,
      subjectTemplate: "Quick question for {{company}}",
      bodyTemplate: "Hi {{first_name}}, last note from me—let me know if timing is better later. Otherwise I won't follow up again.",
      useAiPersonalization: false,
    },
  ]);

  return campaign;
}

export async function listInternalCampaigns(accountId: string) {
  const rows = await db
    .select()
    .from(internalCampaigns)
    .where(eq(internalCampaigns.accountId, accountId))
    .orderBy(desc(internalCampaigns.createdAt));

  return Promise.all(
    rows.map(async (c) => ({
      ...c,
      counts: await getInternalCampaignCounts(c.id),
    })),
  );
}

export async function getInternalCampaignDetail(accountId: string, campaignId: string) {
  const [campaign] = await db
    .select()
    .from(internalCampaigns)
    .where(and(eq(internalCampaigns.id, campaignId), eq(internalCampaigns.accountId, accountId)));
  if (!campaign) return null;

  const [steps, leads, counts] = await Promise.all([
    db
      .select()
      .from(campaignSteps)
      .where(eq(campaignSteps.campaignId, campaign.id))
      .orderBy(asc(campaignSteps.stepNumber)),
    db
      .select()
      .from(campaignLeads)
      .where(and(eq(campaignLeads.campaignId, campaign.id), eq(campaignLeads.accountId, accountId)))
      .orderBy(desc(campaignLeads.createdAt))
      .limit(100),
    getInternalCampaignCounts(campaign.id),
  ]);

  return { campaign, steps, leads, counts };
}

export async function saveCampaignStep(
  accountId: string,
  campaignId: string,
  step: {
    stepNumber: number;
    delayDays: number;
    subjectTemplate: string;
    bodyTemplate: string;
    useAiPersonalization: boolean;
  },
) {
  const [campaign] = await db
    .select({ id: internalCampaigns.id })
    .from(internalCampaigns)
    .where(and(eq(internalCampaigns.id, campaignId), eq(internalCampaigns.accountId, accountId)));
  if (!campaign) throw new Error("Campaign not found");

  await db
    .insert(campaignSteps)
    .values({
      campaignId,
      stepNumber: step.stepNumber,
      delayDays: Math.max(0, step.delayDays),
      subjectTemplate: step.subjectTemplate.trim(),
      bodyTemplate: step.bodyTemplate.trim(),
      useAiPersonalization: step.useAiPersonalization,
    })
    .onConflictDoUpdate({
      target: [campaignSteps.campaignId, campaignSteps.stepNumber],
      set: {
        delayDays: Math.max(0, step.delayDays),
        subjectTemplate: step.subjectTemplate.trim(),
        bodyTemplate: step.bodyTemplate.trim(),
        useAiPersonalization: step.useAiPersonalization,
      },
    });
}

export async function setInternalCampaignStatus(
  accountId: string,
  campaignId: string,
  status: "draft" | "active" | "paused" | "archived",
) {
  await db
    .update(internalCampaigns)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(internalCampaigns.id, campaignId), eq(internalCampaigns.accountId, accountId)));
}

/** Imports CSV leads with MX verification into an internal campaign. */
export async function importInternalCsvLeads(accountId: string, campaignId: string, rawCsv: string) {
  const [campaign] = await db
    .select({ id: internalCampaigns.id })
    .from(internalCampaigns)
    .where(and(eq(internalCampaigns.id, campaignId), eq(internalCampaigns.accountId, accountId)));
  if (!campaign) throw new Error("Campaign not found");

  const parsed = parseCsvLeads(rawCsv);
  let imported = 0;
  let skipped = 0;

  for (const lead of parsed.slice(0, 200)) {
    if (!lead.email) {
      skipped++;
      continue;
    }
    const mxOk = await hasValidMx(lead.companyDomain ?? lead.email.split("@")[1] ?? "");
    if (!mxOk) {
      skipped++;
      continue;
    }
    const hunter = await verifyWithHunter(lead.email);
    if (hunter === "invalid") {
      skipped++;
      continue;
    }
    const [row] = await db
      .insert(campaignLeads)
      .values({
        accountId,
        campaignId,
        email: lead.email,
        firstName: lead.firstName ?? null,
        lastName: lead.lastName ?? null,
        companyName: lead.companyName ?? null,
        companyDomain: lead.companyDomain ?? null,
        jobTitle: lead.jobTitle ?? null,
        website: lead.website ?? null,
        source: "csv",
        verificationStatus: hunter ?? "mx_ok",
      })
      .onConflictDoNothing()
      .returning({ id: campaignLeads.id });
    if (row) imported++;
    else skipped++;
  }
  return { imported, skipped };
}

/** Runs free discovery (Tavily / Serper / Overpass), scrapes sites for emails, verifies MX, and saves leads. */
export async function discoverAndEnrichLeads(
  accountId: string,
  campaignId: string,
  input:
    | { provider: "tavily" | "serper"; query: string; limit?: number }
    | { provider: "osm"; bbox: [number, number, number, number]; tagKey: string; tagValue: string; limit?: number },
) {
  const [campaign] = await db
    .select({ id: internalCampaigns.id })
    .from(internalCampaigns)
    .where(and(eq(internalCampaigns.id, campaignId), eq(internalCampaigns.accountId, accountId)));
  if (!campaign) throw new Error("Campaign not found");

  const discovered =
    input.provider === "osm"
      ? await discoverViaOverpass(input)
      : input.provider === "tavily"
        ? await discoverViaTavily(input.query, input.limit ?? 10)
        : await discoverViaSerper(input.query, input.limit ?? 10);

  let imported = 0;
  let skipped = 0;

  for (const item of discovered.slice(0, 20)) {
    const domain = item.companyDomain;
    if (!domain) {
      skipped++;
      continue;
    }
    const enriched = await enrichDomain(domain);
    if (!enriched.mxOk) {
      skipped++;
      continue;
    }
    const email = item.email?.toLowerCase() || enriched.emails[0];
    if (!email) {
      skipped++;
      continue;
    }
    const [row] = await db
      .insert(campaignLeads)
      .values({
        accountId,
        campaignId,
        email,
        companyName: item.companyName ?? domain,
        companyDomain: enriched.domain,
        website: `https://${enriched.domain}`,
        siteSnippet: enriched.siteSnippet || null,
        source: input.provider,
        verificationStatus: item.email || enriched.emails.includes(email) ? "published" : "mx_ok",
      })
      .onConflictDoNothing()
      .returning({ id: campaignLeads.id });
    if (row) imported++;
    else skipped++;
  }
  return { found: discovered.length, imported, skipped };
}

export async function listInternalMessages(accountId: string, leadId: string) {
  return db
    .select()
    .from(outreachMessages)
    .where(and(eq(outreachMessages.accountId, accountId), eq(outreachMessages.leadId, leadId)))
    .orderBy(asc(outreachMessages.sentAt));
}

export async function addInternalSuppression(
  accountId: string,
  kind: "email" | "domain",
  value: string,
  reason: "manual" | "bounce" | "unsubscribe" = "manual",
) {
  const clean = value.trim().toLowerCase();
  if (!clean) return;
  await db
    .insert(suppressionEntries)
    .values({ accountId, kind, value: clean, reason })
    .onConflictDoNothing();
}

export async function listInternalSuppression(accountId: string) {
  return db
    .select()
    .from(suppressionEntries)
    .where(eq(suppressionEntries.accountId, accountId))
    .orderBy(desc(suppressionEntries.createdAt));
}
