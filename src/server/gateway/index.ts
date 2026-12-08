import "server-only";
import { createHash } from "node:crypto";
import { and, eq, isNotNull } from "drizzle-orm";
import { cache } from "react";
import { z } from "zod";
import {
  AUTO_REPLY_DELAYS,
  INSTRUCTIONS_LIMIT,
  LANGUAGES,
  LEAD_STATUSES,
  LIST_ITEM_LIMIT,
  MAX_CC,
  MY_COPY_LIMITS,
  NOTE_LIMIT,
  TARGETING_LIST_LIMITS,
  TARGETING_TEXT_LIMITS,
} from "@/lib/setup-options";
import { db } from "@/db";
import { accounts, campaignReviews, expleeProjects } from "@/db/schema";
import { explee, ProviderError } from "@/server/explee/client";
import { AccountSuspended } from "@/server/billing/rebalance";
import { approveWithBudget, listCampaigns as outreachListCampaigns, projectFor } from "@/server/outreach/service";
import { hit } from "@/server/rate-limit";
import { GatewayError, NotFound } from "./errors";
import { guardProvider } from "./limits";
import { describeState } from "./state-copy";

const code = (value: unknown) => (typeof value === "string" && /^[a-z_]{1,40}$/.test(value) ? value : null);
/** A status the customer's team picked, such as "Call booked". Anything longer or odder is dropped. */
const stageName = (value: unknown) =>
  typeof value === "string" && /^[A-Za-z][A-Za-z _-]{0,39}$/.test(value) ? value : null;
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

const pageSchema = z.object({
  limit: z.number().int().min(1).max(200).default(50),
  offset: z.number().int().min(0).default(0),
});

async function upstream<T>(accountId: string, run: () => Promise<T>): Promise<T> {
  await guardProvider(accountId);
  try {
    return await run();
  } catch (error) {
    if (error instanceof ProviderError) {
      console.error("Gateway provider error:", error.message);
      if (error.status === 404) throw new NotFound();
      if (error.status === 429) throw new GatewayError("We're busy right now. Please try again in a moment.");
      throw new GatewayError("Something went wrong. Please try again in a moment.");
    }
    throw error;
  }
}

async function ownProject(accountId: string) {
  const project = await projectFor(accountId);
  if (!project || project.status !== "ready" || !project.expleeProjectId) throw new NotFound();
  return project;
}

// One campaign list per page render: every campaign read checks ownership against it.
const accountCampaigns = cache((accountId: string, expleeProjectId: number | null) =>
  upstream(accountId, () => outreachListCampaigns({ expleeProjectId }, true)),
);

const campaignIdSchema = z.number().int().min(1).max(2147483647);

async function ownCampaign(accountId: string, campaignId: number) {
  if (!campaignIdSchema.safeParse(campaignId).success) throw new NotFound();
  const project = await ownProject(accountId);
  const campaigns = await accountCampaigns(accountId, project.expleeProjectId);
  const match = campaigns.find((c) => c.id === campaignId);
  if (!match) throw new NotFound();
  return { project, campaign: match };
}

async function requireActive(accountId: string) {
  const [acct] = await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId));
  if (acct?.status !== "active") throw new AccountSuspended();
}

export async function getProject(accountId: string, projectId: string) {
  if (!z.uuid().safeParse(projectId).success) throw new NotFound();
  const [row] = await db
    .select({ id: expleeProjects.id, domain: expleeProjects.domain, status: expleeProjects.status })
    .from(expleeProjects)
    .where(and(eq(expleeProjects.id, projectId), eq(expleeProjects.accountId, accountId)));
  if (!row) throw new NotFound();
  return { id: row.id, domain: row.domain, status: code(row.status) };
}

export async function listCampaigns(accountId: string) {
  const project = await ownProject(accountId);
  const campaigns = await accountCampaigns(accountId, project.expleeProjectId);
  return campaigns.map((c) => ({
    id: c.id,
    name: c.name,
    status: code(c.status),
    dailyCapMicros: c.dailyCapMicros,
  }));
}

const optionalText = (max: number) =>
  z.string().trim().max(max).transform((v) => v || undefined).optional();
const newCampaignSchema = z.object({
  name: z.string().trim().min(1).max(80),
  offer: optionalText(2000),
  target_role: optionalText(2000),
  target_geography: optionalText(2000),
});

/** Creating is free and sends nothing: the campaign starts as a draft, before its lead search. */
export async function createCampaign(accountId: string, input: unknown) {
  const parsed = newCampaignSchema.safeParse(input);
  if (!parsed.success) throw new GatewayError("Enter a campaign name of up to 80 characters.");
  const project = await ownProject(accountId);
  await requireActive(accountId);
  if (!(await hit(`campaign-create:${accountId}`, 5, 3600))) {
    throw new GatewayError("You've created several campaigns just now. Please try again in an hour.");
  }
  const body = { project_id: Number(project.expleeProjectId), ...parsed.data };
  // The same request again returns the first campaign, so a retry after a timeout makes no duplicate.
  const key = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  const created = await upstream(accountId, () =>
    explee<{ id: number }>("/autogtm/campaigns", body, "POST", 50_000, { "Idempotency-Key": key }),
  );
  return created.id;
}

type UpstreamDefinition = {
  status_reason?: string | null;
  target_url?: string | null;
  offer?: string | null;
  customer_problem?: string | null;
  target_role?: string | null;
  target_geography?: string | null;
  target_company_size?: string | null;
  positive_criteria?: string[];
  negative_criteria?: string[];
  example_clients?: string[];
  keywords?: string | null;
  instructions?: string | null;
  followup_instructions?: string | null;
  language?: string | null;
  schedule?: { days?: string[]; use_system_schedule?: boolean; timezone?: string | null; working_hours?: string | null };
  followups?: { max_touches?: number; delay_days?: number | null };
  targeting_editable?: boolean;
};

type OwnedCampaign = Awaited<ReturnType<typeof ownCampaign>>["campaign"];

/** Only for a campaign that already passed ownCampaign. */
async function readDefinition(accountId: string, campaign: OwnedCampaign) {
  const raw = await upstream(accountId, () => explee<UpstreamDefinition>(`/autogtm/campaigns/${campaign.id}`));
  const text = (v: string | null | undefined) => v || null;
  return {
    id: campaign.id,
    name: campaign.name,
    status: code(campaign.status),
    statusReason: code(raw.status_reason),
    dailyCapMicros: campaign.dailyCapMicros,
    targetingEditable: raw.targeting_editable === true,
    targetUrl: text(raw.target_url),
    definition: {
      offer: text(raw.offer),
      customerProblem: text(raw.customer_problem),
      targetRole: text(raw.target_role),
      targetGeography: text(raw.target_geography),
      targetCompanySize: text(raw.target_company_size),
      positiveCriteria: strings(raw.positive_criteria),
      negativeCriteria: strings(raw.negative_criteria),
      exampleClients: strings(raw.example_clients),
      keywords: text(raw.keywords),
    },
    brief: {
      instructions: text(raw.instructions),
      followupInstructions: text(raw.followup_instructions),
      language: text(raw.language),
    },
    schedule: {
      days: strings(raw.schedule?.days),
      useSystemSchedule: raw.schedule?.use_system_schedule === true,
      timezone: text(raw.schedule?.timezone),
      workingHours: text(raw.schedule?.working_hours),
    },
    followups: { maxTouches: raw.followups?.max_touches ?? null, delayDays: raw.followups?.delay_days ?? null },
  };
}

export async function getCampaign(accountId: string, campaignId: number) {
  const { campaign } = await ownCampaign(accountId, campaignId);
  return readDefinition(accountId, campaign);
}

type UpstreamContacted = {
  person_id: string;
  name?: string | null;
  email?: string | null;
  job_title?: string | null;
  company_name?: string | null;
  company_domain?: string | null;
  country?: string | null;
  emails_sent?: number;
  first_sent_at?: string | null;
  last_sent_at?: string | null;
  status?: string | null;
  replied?: boolean;
  bounced?: boolean;
  unsubscribed?: boolean;
  last_reply_at?: string | null;
  last_reply?: string | null;
  erased?: boolean;
};

export async function listCampaignLeads(
  accountId: string,
  campaignId: number,
  opts: { limit?: number; offset?: number } = {},
) {
  const page = pageSchema.safeParse(opts);
  if (!page.success) throw new GatewayError("Invalid page.");
  await ownCampaign(accountId, campaignId);
  const res = await upstream(accountId, async () => {
    try {
      return await explee<{ leads?: UpstreamContacted[]; total?: number; has_more?: boolean }>(
        `/autogtm/campaigns/${campaignId}/leads?limit=${page.data.limit}&offset=${page.data.offset}`,
      );
    } catch (error) {
      // Some provider plans don't include this read.
      if (error instanceof ProviderError && error.status === 403) {
        throw new GatewayError("Sent history isn't available right now.");
      }
      throw error;
    }
  });
  return {
    leads: (res.leads ?? []).map((l) => ({
      personId: l.person_id,
      name: l.name ?? null,
      email: l.email ?? null,
      jobTitle: l.job_title ?? null,
      companyName: l.company_name ?? null,
      companyDomain: l.company_domain ?? null,
      country: l.country ?? null,
      emailsSent: l.emails_sent ?? 0,
      firstSentAt: l.first_sent_at ?? null,
      lastSentAt: l.last_sent_at ?? null,
      status: stageName(l.status),
      replied: l.replied === true,
      bounced: l.bounced === true,
      unsubscribed: l.unsubscribed === true,
      lastReplyAt: l.last_reply_at ?? null,
      lastReply: l.last_reply?.slice(0, 300) ?? null,
      erased: l.erased === true,
    })),
    total: res.total ?? 0,
    hasMore: res.has_more === true,
  };
}

/** Leads whose latest email, sent since `since`, bounced. The provider has no total for this. */
export async function countBouncedLeads(accountId: string, campaignId: number, since: Date | null) {
  await ownCampaign(accountId, campaignId);
  let bounced = 0;
  for (let offset = 0, more = true; more; offset += 5000) {
    // shortcut: reads every emailed lead on each visit; store bounces once campaigns pass a few thousand leads.
    const res = await upstream(accountId, () =>
      explee<{ leads?: UpstreamContacted[]; has_more?: boolean }>(
        `/autogtm/campaigns/${campaignId}/leads?limit=5000&offset=${offset}`,
      ),
    );
    bounced += (res.leads ?? []).filter(
      (l) => l.bounced && (!since || new Date(l.last_sent_at ?? 0) >= since),
    ).length;
    more = res.has_more === true;
  }
  return bounced;
}

type UpstreamContact = {
  person_id?: string | null;
  campaign_id?: number | null;
  name?: string | null;
  email?: string | null;
  latest_subject?: string | null;
  latest_intent?: string | null;
  sent_count?: number;
  reply_count?: number;
  latest_sent_at?: string | null;
  latest_reply_at?: string | null;
  needs_reply?: boolean;
  lead_status?: string | null;
  erased?: boolean;
};

const inboxSchema = pageSchema.extend({ tab: z.enum(["need_reply", "replied", "sent"]).default("need_reply") });

export async function listInbox(
  accountId: string,
  campaignId?: number,
  opts: { tab?: "need_reply" | "replied" | "sent"; limit?: number; offset?: number } = {},
) {
  const parsed = inboxSchema.safeParse(opts);
  if (!parsed.success) throw new GatewayError("Invalid page.");
  const { tab, limit, offset } = parsed.data;
  const project =
    campaignId !== undefined ? (await ownCampaign(accountId, campaignId)).project : await ownProject(accountId);
  const q = campaignId !== undefined ? `&campaign_id=${campaignId}` : "";
  const res = await upstream(accountId, () =>
    explee<{ contacts?: UpstreamContact[]; total?: number; has_more?: boolean }>(
      `/autogtm/projects/${Number(project.expleeProjectId)}/inbox?tab=${tab}&limit=${limit}&offset=${offset}${q}`,
    ),
  );
  return {
    contacts: (res.contacts ?? []).map((c) => ({
      personId: c.person_id ?? null,
      campaignId: c.campaign_id ?? null,
      name: c.name ?? null,
      email: c.email ?? null,
      latestSubject: c.latest_subject ?? null,
      latestIntent: code(c.latest_intent),
      sentCount: c.sent_count ?? 0,
      replyCount: c.reply_count ?? 0,
      latestSentAt: c.latest_sent_at ?? null,
      latestReplyAt: c.latest_reply_at ?? null,
      needsReply: c.needs_reply === true,
      leadStatus: stageName(c.lead_status),
      erased: c.erased === true,
    })),
    total: res.total ?? 0,
    hasMore: res.has_more === true,
  };
}

type UpstreamThread = {
  can_reply?: boolean;
  reply_blocked_reason?: string | null;
  latest_intent?: string | null;
  erased?: boolean;
  lead?: {
    name?: string | null;
    email?: string | null;
    job_title?: string | null;
    company_name?: string | null;
    company_domain?: string | null;
    country?: string | null;
    phone?: string | null;
    note?: string | null;
  } | null;
  messages?: {
    id: string;
    type?: string | null;
    from_email?: string | null;
    to_email?: string | null;
    cc?: string[] | null;
    subject?: string | null;
    body_text?: string | null;
    ts?: string | null;
    attachments?: {
      id: string;
      filename?: string | null;
      content_type?: string | null;
      size_bytes?: number | null;
      stored?: boolean;
    }[];
  }[];
};

const personIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);

async function ownThread(accountId: string, campaignId: number, personId: string) {
  if (!personIdSchema.safeParse(personId).success) throw new NotFound();
  await ownCampaign(accountId, campaignId);
  return upstream(accountId, () => explee<UpstreamThread>(`/autogtm/campaigns/${campaignId}/inbox/${personId}`));
}

export async function getThread(accountId: string, campaignId: number, personId: string) {
  const res = await ownThread(accountId, campaignId, personId);
  const lead = res.lead ?? {};
  return {
    canReply: res.can_reply === true,
    replyBlockedReason: code(res.reply_blocked_reason),
    latestIntent: code(res.latest_intent),
    erased: res.erased === true,
    lead: {
      name: lead.name ?? null,
      email: lead.email ?? null,
      jobTitle: lead.job_title ?? null,
      companyName: lead.company_name ?? null,
      companyDomain: lead.company_domain ?? null,
      country: lead.country ?? null,
      phone: lead.phone ?? null,
      note: lead.note ?? null,
    },
    messages: (res.messages ?? []).map((m) => ({
      id: m.id,
      type: m.type === "sent" || m.type === "reply" ? m.type : null,
      fromEmail: m.from_email ?? null,
      toEmail: m.to_email ?? null,
      cc: m.cc ?? [],
      subject: m.subject ?? null,
      bodyText: m.body_text ?? null,
      at: m.ts ?? null,
      // A file the provider could not keep has nothing to download.
      attachments: (m.attachments ?? [])
        .filter((a) => a.stored !== false)
        .map((a) => ({
          id: a.id,
          filename: a.filename ?? null,
          contentType: a.content_type ?? null,
          sizeBytes: a.size_bytes ?? null,
        })),
    })),
  };
}

export async function getAttachment(
  accountId: string,
  campaignId: number,
  personId: string,
  attachmentId: string,
) {
  const thread = await getThread(accountId, campaignId, personId);
  for (const msg of thread.messages) {
    const att = msg.attachments.find((a) => a.id === attachmentId);
    if (att) return att;
  }
  throw new NotFound();
}

const replyBodySchema = z.string().trim().min(1).max(10_000);

export async function sendReply(accountId: string, campaignId: number, personId: string, body: string) {
  const parsed = replyBodySchema.safeParse(body);
  if (!parsed.success) throw new GatewayError("Write a message of up to 10,000 characters.");
  await requireActive(accountId);
  if (!(await hit(`reply:${accountId}`, 20, 60))) {
    throw new GatewayError("We're busy right now. Please try again in a moment.");
  }
  const thread = await ownThread(accountId, campaignId, personId);
  if (thread.can_reply !== true) throw new GatewayError("You can't reply to this contact.");
  try {
    await explee(`/autogtm/campaigns/${campaignId}/inbox/${personId}/reply`, {
      body_text: parsed.data,
      reply_all: true,
    });
  } catch (error) {
    if (error instanceof ProviderError && error.status === 403) {
      throw new GatewayError("You can't reply to this contact.");
    }
    if (error instanceof ProviderError) {
      if (error.status === 404) throw new NotFound();
      if (error.status === 429) throw new GatewayError("We're busy right now. Please try again in a moment.");
      console.error("Gateway provider error:", error.message);
      throw new GatewayError("Something went wrong. Please try again in a moment.");
    }
    throw error;
  }
}

export async function listHotLeads(accountId: string) {
  const project = await ownProject(accountId);
  const campaigns = await accountCampaigns(accountId, project.expleeProjectId);
  const ownIds = new Set(campaigns.map((c) => c.id));
  const res = await upstream(accountId, () =>
    explee<{
      leads?: {
        person_id: string;
        campaign_id: number;
        name: string | null;
        email: string | null;
        job_title: string | null;
        company_name: string | null;
        company_domain: string | null;
        why_hot: string | null;
        became_hot_at: string | null;
        replied_at: string | null;
        erased: boolean;
      }[];
    }>(`/autogtm/hot-leads?project_id=${Number(project.expleeProjectId)}&limit=100`),
  );
  return (res.leads ?? [])
    .filter((h) => ownIds.has(h.campaign_id))
    .map((h) => ({
      personId: h.person_id,
      campaignId: h.campaign_id,
      name: h.name,
      email: h.email,
      jobTitle: h.job_title,
      companyName: h.company_name,
      companyDomain: h.company_domain,
      whyHot: h.why_hot,
      becameHotAt: h.became_hot_at,
      repliedAt: h.replied_at,
      erased: Boolean(h.erased),
    }));
}

type SuppressionKind = "people" | "companies";
const kindSchema = z.enum(["people", "companies"]);
const listNameSchema = z
  .string()
  .min(1)
  .max(200)
  .refine((s) => !s.includes("/") && s !== "." && s !== "..");

const isOwnList = (projectIds: number[] | undefined, ownId: number) =>
  Array.isArray(projectIds) && projectIds.length === 1 && projectIds[0] === ownId;

const prefixFor = (ownId: number) => `outlead-${ownId}-`;

export async function listSuppressionLists(accountId: string, kind: SuppressionKind) {
  if (!kindSchema.safeParse(kind).success) throw new NotFound();
  const project = await ownProject(accountId);
  const ownId = Number(project.expleeProjectId);
  const prefix = prefixFor(ownId);
  const res = await upstream(accountId, () =>
    explee<{ lists?: { name: string; project_ids?: number[]; count?: number }[] }>(
      `/autogtm/suppress-list/${kind}`,
    ),
  );
  return (res.lists ?? [])
    .filter((l) => isOwnList(l.project_ids, ownId) && l.name.startsWith(prefix))
    .map((l) => ({ name: l.name.slice(prefix.length), count: l.count ?? 0 }));
}

export async function getSuppressionList(accountId: string, kind: SuppressionKind, name: string) {
  if (!kindSchema.safeParse(kind).success || !listNameSchema.safeParse(name).success) throw new NotFound();
  const project = await ownProject(accountId);
  const ownId = Number(project.expleeProjectId);
  const upstreamName = `${prefixFor(ownId)}${name}`;
  const res = await upstream(accountId, () =>
    explee<{ name: string; project_ids?: number[]; entries?: unknown[] }>(
      `/autogtm/suppress-list/${kind}/${encodeURIComponent(upstreamName)}`,
    ),
  );
  if (!isOwnList(res.project_ids, ownId)) throw new NotFound();
  return { name, entries: res.entries ?? [] };
}

const peopleEntriesSchema = z
  .array(
    z.object({
      email: z.string().optional(),
      first_name: z.string().optional(),
      last_name: z.string().optional(),
      company_domain: z.string().optional(),
    }),
  )
  .min(1)
  .max(1000);
const companiesEntriesSchema = z.array(z.string().min(1)).min(1).max(1000);

export async function addToSuppressionList(
  accountId: string,
  kind: SuppressionKind,
  name: string,
  entries: unknown,
) {
  if (!kindSchema.safeParse(kind).success || !listNameSchema.safeParse(name).success) throw new NotFound();
  const parsed =
    kind === "people" ? peopleEntriesSchema.safeParse(entries) : companiesEntriesSchema.safeParse(entries);
  if (!parsed.success) throw new GatewayError("Invalid suppression entries.");

  await requireActive(accountId);

  const project = await ownProject(accountId);
  const ownId = Number(project.expleeProjectId);
  const upstreamName = `${prefixFor(ownId)}${name}`;

  const existing = await upstream(accountId, () =>
    explee<{ lists?: { name: string; project_ids?: number[] }[] }>(`/autogtm/suppress-list/${kind}`),
  );
  const match = (existing.lists ?? []).find((l) => l.name === upstreamName);
  if (match && !isOwnList(match.project_ids, ownId)) throw new NotFound();

  await upstream(accountId, () =>
    explee(`/autogtm/suppress-list/${kind}`, {
      list: upstreamName,
      project_ids: [ownId],
      entries: parsed.data,
    }),
  );
}

const textField = (max: number) => z.string().max(max).optional();
const listField = (max: number) => z.array(z.string().min(1).max(LIST_ITEM_LIMIT)).max(max).optional();
const campaignPatchSchema = z.strictObject({
  name: z.string().min(1).max(255).optional(),
  offer: textField(TARGETING_TEXT_LIMITS.offer),
  customerProblem: textField(TARGETING_TEXT_LIMITS.customerProblem),
  targetRole: textField(TARGETING_TEXT_LIMITS.targetRole),
  targetGeography: textField(TARGETING_TEXT_LIMITS.targetGeography),
  targetCompanySize: textField(TARGETING_TEXT_LIMITS.targetCompanySize),
  positiveCriteria: listField(TARGETING_LIST_LIMITS.positiveCriteria),
  negativeCriteria: listField(TARGETING_LIST_LIMITS.negativeCriteria),
  exampleClients: listField(TARGETING_LIST_LIMITS.exampleClients),
  instructions: textField(INSTRUCTIONS_LIMIT),
  followupInstructions: textField(INSTRUCTIONS_LIMIT),
  language: z.enum(LANGUAGES.map((l) => l.value)).optional(),
  sendDays: z.array(z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"])).min(1).max(7).optional(),
  useSystemSchedule: z.boolean().optional(),
});
export type CampaignPatch = z.input<typeof campaignPatchSchema>;

const PROVIDER_FIELD: Record<string, string> = {
  name: "name",
  offer: "offer",
  customerProblem: "customer_problem",
  targetRole: "target_role",
  targetGeography: "target_geography",
  targetCompanySize: "target_company_size",
  positiveCriteria: "positive_criteria",
  negativeCriteria: "negative_criteria",
  exampleClients: "example_clients",
  instructions: "instructions",
  followupInstructions: "followup_instructions",
  language: "language",
};
// A change to any of these makes the provider search again and ask for a new review.
const REAIM_FIELDS = [
  "name",
  "offer",
  "customerProblem",
  "targetRole",
  "targetGeography",
  "targetCompanySize",
  "positiveCriteria",
  "negativeCriteria",
  "exampleClients",
] as const;
const CONTENT_CHECK_MS = 90_000;

const reviewRow = async (projectId: string, campaignId: number) =>
  (
    await db
      .select()
      .from(campaignReviews)
      .where(and(eq(campaignReviews.projectId, projectId), eq(campaignReviews.expleeCampaignId, campaignId)))
  )[0];

/** Forgets an approval, so the campaign cannot be resumed until the customer approves its new leads. */
const forgetApproval = (projectId: string, campaignId: number) =>
  db
    .update(campaignReviews)
    .set({ approvedAt: null, firstSeenAt: new Date() })
    .where(
      and(
        eq(campaignReviews.projectId, projectId),
        eq(campaignReviews.expleeCampaignId, campaignId),
        isNotNull(campaignReviews.approvedAt),
      ),
    );

export async function updateCampaign(accountId: string, campaignId: number, patch: CampaignPatch) {
  const { project } = await ownCampaign(accountId, campaignId);
  const parsed = campaignPatchSchema.safeParse(patch);
  if (!parsed.success) throw new GatewayError("Some of those values aren't valid. Check them and try again.");
  await requireActive(accountId);
  const { sendDays, useSystemSchedule, ...fields } = parsed.data;
  const body: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) body[PROVIDER_FIELD[key]] = value;
  }
  if (sendDays !== undefined || useSystemSchedule !== undefined) {
    body.schedule = {
      ...(sendDays !== undefined && { days: sendDays }),
      ...(useSystemSchedule !== undefined && { use_system_schedule: useSystemSchedule }),
    };
  }
  if (Object.keys(body).length === 0) return;
  // Before the write: an unclear answer must not leave an approval for leads nobody has seen.
  if (REAIM_FIELDS.some((f) => fields[f] !== undefined)) await forgetApproval(project.id, campaignId);
  const checked = fields.instructions !== undefined || fields.followupInstructions !== undefined;
  await upstream(accountId, async () => {
    try {
      await explee(`/autogtm/campaigns/${campaignId}`, body, "PATCH", checked ? CONTENT_CHECK_MS : undefined);
    } catch (error) {
      if (error instanceof ProviderError && error.status === 422) {
        throw new GatewayError(
          checked
            ? "We couldn't accept that text. Please reword it and try again."
            : "Some of those values aren't valid. Check them and try again.",
        );
      }
      if (error instanceof ProviderError && error.status === 409) {
        throw new GatewayError("This campaign's targeting can't be changed right now.");
      }
      if (error instanceof ProviderError && error.status === 503) {
        throw new GatewayError("This is taking longer than usual. Please try again in a moment.");
      }
      throw error;
    }
  });
}

export async function campaignAction(accountId: string, campaignId: number, action: "stop" | "archive" | "unarchive") {
  await ownCampaign(accountId, campaignId);
  // Starting is not here: it goes through approveCampaign, startSearch or resumeCampaign.
  if (!["stop", "archive", "unarchive"].includes(action)) throw new GatewayError("Invalid campaign action.");
  await upstream(accountId, () => explee(`/autogtm/campaigns/${campaignId}/${action}`, {}));
}

const budgetSchema = z.number().int().min(1).max(100_000);

/**
 * The only door to sending: the budget goes through the wallet reservation first (approveWithBudget),
 * then the provider approves. A stopped review is approved by starting it again.
 */
export async function approveCampaign(accountId: string, campaignId: number, budgetDollars: number) {
  const { project, campaign } = await ownCampaign(accountId, campaignId);
  const budget = budgetSchema.safeParse(budgetDollars);
  if (!budget.success) throw new GatewayError("Enter a whole number of dollars.");
  await requireActive(accountId);

  let action: "approve" | "start" | undefined;
  if (campaign.status === "review") action = "approve";
  else if (campaign.status === "listening") {
    const row = await reviewRow(project.id, campaignId);
    if (row && !row.approvedAt) action = "start";
  }
  if (!action) throw new GatewayError("This campaign isn't waiting for your review.");
  if (!(await hit(`approve:${project.id}:${campaignId}`, 1, 30))) {
    throw new GatewayError("This campaign is already being approved.");
  }

  await approveWithBudget(accountId, campaignId, budget.data, () =>
    upstream(accountId, async () => {
      try {
        await explee(`/autogtm/campaigns/${campaignId}/${action}`, {});
      } catch (error) {
        if (error instanceof ProviderError && error.status === 409) {
          throw new GatewayError("This campaign can't be approved right now. Refresh the page and try again.");
        }
        throw error;
      }
    }),
  );
  // The provider has acted; a failed note must not turn into a retry.
  await db
    .insert(campaignReviews)
    .values({ projectId: project.id, expleeCampaignId: campaignId, approvedAt: new Date() })
    .onConflictDoUpdate({
      target: [campaignReviews.projectId, campaignReviews.expleeCampaignId],
      set: { approvedAt: new Date() },
    })
    .catch((error) => console.error("Approval record failed:", error instanceof Error ? error.message : error));
}

const PREVIEW_ERRORS = ["my_copy_skipped", "generation_failed", "render_later", "no_leads_yet"];

async function readPreview(accountId: string, campaignId: number) {
  const res = await upstream(accountId, () =>
    explee<{
      emails?: {
        lead_first_name?: string | null;
        lead_last_name?: string | null;
        lead_company?: string | null;
        subject?: string | null;
        body?: string | null;
        sender_name?: string | null;
        error?: { code?: string } | null;
      }[];
    }>(`/autogtm/campaigns/${campaignId}/my-copy/preview`),
  );
  return (res.emails ?? []).map((e) => ({
    leadFirstName: e.lead_first_name || null,
    leadLastName: e.lead_last_name || null,
    leadCompany: e.lead_company || null,
    subject: e.subject || null,
    body: e.body || null,
    senderName: e.sender_name || null,
    error: PREVIEW_ERRORS.includes(e.error?.code ?? "") ? (e.error?.code ?? null) : null,
  }));
}

export async function previewCampaignEmail(accountId: string, campaignId: number) {
  await ownCampaign(accountId, campaignId);
  return { emails: await readPreview(accountId, campaignId) };
}

export async function importCampaignLeads(
  accountId: string,
  campaignId: number,
  leads: { email: string; first_name?: string; last_name?: string; company_name?: string }[],
) {
  await ownCampaign(accountId, campaignId);
  await requireActive(accountId);
  const res = await upstream(accountId, () =>
    explee<{ imported?: number; skipped?: number }>(`/autogtm/campaigns/${campaignId}/leads/import`, { leads }),
  );
  return { imported: res.imported ?? 0, skipped: res.skipped ?? 0 };
}

const leadPatchSchema = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  note: z.string().max(NOTE_LIMIT).optional(),
});

export async function updateLead(
  accountId: string,
  campaignId: number,
  personId: string,
  patch: { status?: string; note?: string },
) {
  await ownThread(accountId, campaignId, personId);
  const parsed = leadPatchSchema.safeParse(patch);
  if (!parsed.success) {
    throw new GatewayError(`Pick a status from the list and keep the note under ${NOTE_LIMIT} characters.`);
  }
  await requireActive(accountId);
  const { status, note } = parsed.data;
  const path = `/autogtm/campaigns/${campaignId}/inbox/${personId}`;
  if (status !== undefined) {
    await upstream(accountId, async () => {
      try {
        await explee(`${path}/status`, { status });
      } catch (error) {
        if (error instanceof ProviderError && error.status === 409) {
          throw new GatewayError("You can set a status after the lead has replied.");
        }
        throw error;
      }
    });
  }
  if (note !== undefined) await upstream(accountId, () => explee(`${path}/note`, { note }));
}

export type AnalyticsWindow = "today" | "7d" | "30d" | "all";

type UpstreamAnalytics = {
  total_emails_sent?: number;
  total_replies?: number;
  total_auto_replies?: number;
  overall_reply_rate_pct?: number;
  total_hot_leads?: number;
  campaigns?: {
    campaign_id: number;
    name?: string | null;
    status?: string | null;
    status_reason?: string | null;
    emails_sent?: number;
    total_replies?: number;
    hot_leads?: number;
    leads_pool_used?: number;
    leads_pool_total?: number;
    collected_leads_total?: number;
  }[];
};

const readAnalytics = (accountId: string, projectId: number, window: AnalyticsWindow) =>
  upstream(accountId, () => explee<UpstreamAnalytics>(`/autogtm/projects/${projectId}/analytics?period=${window}`));

export async function getCampaignAnalytics(accountId: string, window: AnalyticsWindow = "7d") {
  const project = await ownProject(accountId);
  const campaigns = await accountCampaigns(accountId, project.expleeProjectId);
  const ownIds = new Set(campaigns.map((c) => c.id));
  const res = await readAnalytics(accountId, Number(project.expleeProjectId), window);
  return {
    emailsSent: res.total_emails_sent ?? 0,
    replies: res.total_replies ?? 0,
    hotLeads: res.total_hot_leads ?? 0,
    replyRatePct: res.overall_reply_rate_pct ?? 0,
    autoReplies: res.total_auto_replies ?? 0,
    campaigns: (res.campaigns ?? [])
      .filter((c) => ownIds.has(c.campaign_id))
      .map((c) => ({
        campaignId: c.campaign_id,
        name: c.name ?? "Untitled campaign",
        status: code(c.status),
        statusReason: code(c.status_reason),
        emailsSent: c.emails_sent ?? 0,
        replies: c.total_replies ?? 0,
        hotLeads: c.hot_leads ?? 0,
        leadsPoolTotal: c.leads_pool_total ?? 0,
        leadsPoolUsed: c.leads_pool_used ?? 0,
        collectedLeadsTotal: c.collected_leads_total ?? 0,
      })),
  };
}

const ACTIONS = ["start", "stop", "approve", "archive", "unarchive"];

/** Only for a campaign that already passed ownCampaign. The provider allows about one read a minute. */
async function readStatus(accountId: string, campaignId: number) {
  const res = await upstream(accountId, () =>
    explee<{ state?: string; sending_now?: boolean; allowed_actions?: string[]; schedule_resumes_on?: string | null }>(
      `/autogtm/campaigns/${campaignId}/status`,
    ),
  );
  const state = code(res.state);
  const resumes = res.schedule_resumes_on;
  return {
    state,
    ...describeState(state),
    sendingNow: res.sending_now === true,
    allowedActions: strings(res.allowed_actions).filter((a) => ACTIONS.includes(a)),
    scheduleResumesOn: resumes && /^\d{4}-\d{2}-\d{2}$/.test(resumes) ? resumes : null,
  };
}

export async function getCampaignStatus(accountId: string, campaignId: number) {
  await ownCampaign(accountId, campaignId);
  return readStatus(accountId, campaignId);
}

/** Starts the lead search of a new campaign. A search sends nothing, so no budget is needed here. */
export async function startSearch(accountId: string, campaignId: number) {
  const { campaign } = await ownCampaign(accountId, campaignId);
  await requireActive(accountId);
  // From any other status, start would go on to send.
  if (campaign.status !== "discovery") throw new GatewayError("This campaign has already searched for leads.");
  const status = await readStatus(accountId, campaignId);
  if (!status.allowedActions.includes("start")) {
    throw new GatewayError(status.detail || "The lead search can't start yet. Try again in a few minutes.");
  }
  await upstream(accountId, () => explee(`/autogtm/campaigns/${campaignId}/start`, {}));
}

export async function resumeCampaign(accountId: string, campaignId: number) {
  const { project, campaign } = await ownCampaign(accountId, campaignId);
  await requireActive(accountId);
  if (campaign.status !== "listening") throw new GatewayError("This campaign isn't paused.");
  // A stopped review that is started again sends without another approval.
  if (!(await reviewRow(project.id, campaignId))?.approvedAt) {
    throw new GatewayError("Review and approve this campaign first.");
  }
  if (project.reviewGate || project.dailyBudgetUsd <= 0) {
    throw new GatewayError("Set a daily budget above $0 before resuming.");
  }
  await upstream(accountId, () => explee(`/autogtm/campaigns/${campaignId}/start`, {}));
}

/** Everything the campaign page needs, with one tenant check. */
export async function getCampaignReview(accountId: string, campaignId: number) {
  const { project, campaign } = await ownCampaign(accountId, campaignId);
  const pending = campaign.status === "review" || campaign.status === "listening";
  const [definition, state, analytics, previews] = await Promise.all([
    readDefinition(accountId, campaign),
    readStatus(accountId, campaignId).catch(() => ({
      state: null,
      ...describeState(null),
      sendingNow: false,
      allowedActions: [] as string[],
      scheduleResumesOn: null,
    })),
    pending ? readAnalytics(accountId, Number(project.expleeProjectId), "all").catch(() => null) : null,
    pending ? readPreview(accountId, campaignId).catch(() => []) : [],
  ]);
  // Waiting for review again means the earlier approval no longer covers these leads.
  if (campaign.status === "review") await forgetApproval(project.id, campaignId);
  if (campaign.status === "review" || (campaign.status === "listening" && state.state === "awaiting_review")) {
    await db.insert(campaignReviews).values({ projectId: project.id, expleeCampaignId: campaignId }).onConflictDoNothing();
  }
  const row = await reviewRow(project.id, campaignId);
  const counts = analytics?.campaigns?.find((c) => c.campaign_id === campaignId);
  return {
    campaign: definition,
    state,
    counts: {
      collectedLeads: counts?.collected_leads_total ?? 0,
      leadPool: counts?.leads_pool_total ?? 0,
      leadPoolUsed: counts?.leads_pool_used ?? 0,
    },
    previews,
    firstSeenAt: row?.firstSeenAt ?? null,
    approvedAt: row?.approvedAt ?? null,
    autoManage: project.autoManage,
    reviewGate: project.reviewGate,
    chosenBudgetUsd: project.chosenBudgetUsd,
  };
}

type UpstreamCopy = {
  mode?: string;
  source?: string;
  subject?: string | null;
  body?: string | null;
  warnings?: { code?: string; field?: string | null; token?: string | null }[];
  stopped?: { at?: string; sent?: number; bounced?: number } | null;
};

// Codes only: the provider's warning sentences never reach the browser.
const toMyCopy = (res: UpstreamCopy) => ({
  mode: res.mode === "my_copy" ? ("my_copy" as const) : ("instructions" as const),
  source: res.source === "project" ? ("project" as const) : ("campaign" as const),
  subject: res.subject ?? "",
  body: res.body ?? "",
  warnings: (res.warnings ?? []).map((w) => ({
    code: code(w.code),
    field: w.field === "subject" || w.field === "body" ? w.field : null,
    token: w.token?.slice(0, 80) || null,
  })),
  stopped: res.stopped
    ? { at: res.stopped.at ?? null, sent: res.stopped.sent ?? 0, bounced: res.stopped.bounced ?? 0 }
    : null,
});

export async function getMyCopy(accountId: string, campaignId: number) {
  await ownCampaign(accountId, campaignId);
  return toMyCopy(await upstream(accountId, () => explee<UpstreamCopy>(`/autogtm/campaigns/${campaignId}/my-copy`)));
}

const copySchema = z.strictObject({
  mode: z.enum(["instructions", "my_copy"]).optional(),
  subject: z.string().max(MY_COPY_LIMITS.subject).optional(),
  body: z.string().max(MY_COPY_LIMITS.body).optional(),
});

export async function updateMyCopy(
  accountId: string,
  campaignId: number,
  patch: { mode?: string; subject?: string; body?: string },
) {
  await ownCampaign(accountId, campaignId);
  const parsed = copySchema.safeParse(patch);
  if (!parsed.success) throw new GatewayError("Keep the subject under 300 characters and the email under 3,000.");
  await requireActive(accountId);
  const res = await upstream(accountId, async () => {
    try {
      return await explee<UpstreamCopy>(
        `/autogtm/campaigns/${campaignId}/my-copy`,
        parsed.data,
        "PATCH",
        CONTENT_CHECK_MS,
      );
    } catch (error) {
      if (error instanceof ProviderError && error.status === 422) {
        throw new GatewayError("That copy couldn't be saved. Check the variables, and remove any links or addresses.");
      }
      if (error instanceof ProviderError && error.status === 409) {
        throw new GatewayError(
          "That copy couldn't be saved. If this campaign uses your project's shared copy, switch to its own copy first. Otherwise reload and try again.",
        );
      }
      throw error;
    }
  });
  return toMyCopy(res);
}

export async function setMyCopySource(accountId: string, campaignId: number, source: "project" | "campaign") {
  await ownCampaign(accountId, campaignId);
  if (source !== "project" && source !== "campaign") throw new GatewayError("Pick where the email comes from.");
  await requireActive(accountId);
  await upstream(accountId, () => explee(`/autogtm/campaigns/${campaignId}/my-copy/source`, { source }, "PUT"));
}

export async function getAutoReply(accountId: string) {
  const project = await ownProject(accountId);
  const res = await upstream(accountId, () =>
    explee<{ auto_reply_enabled?: boolean; auto_reply_delay_minutes?: number; reply_cc_emails?: string[] }>(
      `/autogtm/projects/${Number(project.expleeProjectId)}/autopilot`,
    ),
  );
  return {
    autoReplyEnabled: res.auto_reply_enabled === true,
    delayMinutes: res.auto_reply_delay_minutes ?? 0,
    ccEmails: strings(res.reply_cc_emails),
  };
}

const autoReplySchema = z.strictObject({
  autoReplyEnabled: z.boolean().optional(),
  delayMinutes: z.literal(AUTO_REPLY_DELAYS.map((d) => d.value)).optional(),
  ccEmails: z.array(z.email()).max(MAX_CC).optional(),
});

/** Writes the three auto-reply fields only. Auto-manage is a different switch and stays off. */
export async function updateAutoReply(
  accountId: string,
  patch: { autoReplyEnabled?: boolean; delayMinutes?: number; ccEmails?: string[] },
) {
  const project = await ownProject(accountId);
  const parsed = autoReplySchema.safeParse(patch);
  if (!parsed.success) {
    throw new GatewayError(`Pick a delay from the list and enter up to ${MAX_CC} valid email addresses.`);
  }
  await requireActive(accountId);
  const { autoReplyEnabled, delayMinutes, ccEmails } = parsed.data;
  await upstream(accountId, () =>
    explee(
      `/autogtm/projects/${Number(project.expleeProjectId)}/autopilot`,
      {
        ...(autoReplyEnabled !== undefined && { auto_reply_enabled: autoReplyEnabled }),
        ...(delayMinutes !== undefined && { auto_reply_delay_minutes: delayMinutes }),
        ...(ccEmails !== undefined && { reply_cc_emails: ccEmails }),
      },
      "PATCH",
    ),
  );
}
