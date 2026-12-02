import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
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

async function upstream<T>(accountId: string, run: () => Promise<T>): Promise<T> {
  await guardProvider(accountId);
  try {
    return await run();
  } catch (error) {
    if (error instanceof ProviderError) {
      if (error.status === 404) throw new NotFound();
      if (error.status === 429) throw new GatewayError("We're busy right now. Please try again in a moment.");
      console.error("Gateway provider error:", error.message);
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

const campaignIdSchema = z.number().int().min(1).max(2147483647);

async function ownCampaign(accountId: string, campaignId: number) {
  if (!campaignIdSchema.safeParse(campaignId).success) throw new NotFound();
  const project = await ownProject(accountId);
  const campaigns = await upstream(accountId, () => outreachListCampaigns(project, true));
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
  const campaigns = await upstream(accountId, () => outreachListCampaigns(project));
  return campaigns.map((c) => ({
    id: c.id,
    name: c.name,
    status: code(c.status),
    dailyCapMicros: c.dailyCapMicros,
  }));
}

export async function getCampaign(accountId: string, campaignId: number) {
  const { campaign } = await ownCampaign(accountId, campaignId);
  const raw = await upstream(accountId, () =>
    explee<{
      id?: number;
      offer?: string | null;
      customer_problem?: string | null;
      target_role?: string | null;
      positive_criteria?: string[];
      negative_criteria?: string[];
      instructions?: string | null;
      language?: string | null;
      schedule?: {
        days?: string[];
        use_system_schedule?: boolean;
        timezone?: string | null;
        working_hours?: string | null;
      };
      targeting_editable?: boolean;
    }>(`/autogtm/campaigns/${campaignId}`),
  ).catch(() => null);

  return {
    id: campaign.id,
    name: campaign.name,
    status: code(campaign.status),
    dailyCapMicros: campaign.dailyCapMicros,
    targetingEditable: Boolean(raw?.targeting_editable),
    definition: {
      offer: raw?.offer ?? null,
      customerProblem: raw?.customer_problem ?? null,
      targetRole: raw?.target_role ?? null,
      positiveCriteria: Array.isArray(raw?.positive_criteria) ? raw.positive_criteria : [],
      negativeCriteria: Array.isArray(raw?.negative_criteria) ? raw.negative_criteria : [],
    },
    brief: {
      instructions: raw?.instructions ?? null,
      language: raw?.language ?? null,
    },
    schedule: {
      days: Array.isArray(raw?.schedule?.days) ? raw.schedule.days : [],
      useSystemSchedule: Boolean(raw?.schedule?.use_system_schedule),
      timezone: raw?.schedule?.timezone ?? null,
      workingHours: raw?.schedule?.working_hours ?? null,
    },
  };
}

export async function listCampaignLeads(accountId: string, campaignId: number) {
  await ownCampaign(accountId, campaignId);
  const res = await upstream(accountId, () =>
    explee<{
      leads?: {
        person_id: string;
        name: string | null;
        email: string | null;
        job_title: string | null;
        company_name: string | null;
        company_domain: string | null;
        country: string | null;
        emails_sent: number;
        last_sent_at: string | null;
        status: string | null;
        replied: boolean;
        last_reply_at: string | null;
        erased: boolean;
      }[];
    }>(`/autogtm/campaigns/${campaignId}/leads?limit=50`),
  );
  return (res.leads ?? []).map((l) => ({
    personId: l.person_id,
    name: l.name,
    email: l.email,
    jobTitle: l.job_title,
    companyName: l.company_name,
    companyDomain: l.company_domain,
    country: l.country,
    emailsSent: l.emails_sent,
    lastSentAt: l.last_sent_at,
    status: code(l.status),
    replied: Boolean(l.replied),
    lastReplyAt: l.last_reply_at,
    erased: Boolean(l.erased),
  }));
}

export async function listInbox(accountId: string, campaignId?: number) {
  const project =
    campaignId !== undefined ? (await ownCampaign(accountId, campaignId)).project : await ownProject(accountId);
  const q = campaignId !== undefined ? `&campaign_id=${campaignId}` : "";
  const res = await upstream(accountId, () =>
    explee<{
      items?: {
        person_id: string;
        campaign_id: number;
        name: string | null;
        email: string | null;
        latest_subject: string | null;
        sent_count: number;
        reply_count: number;
        latest_reply_at: string | null;
        needs_reply: boolean;
        lead_status: string | null;
        erased: boolean;
      }[];
    }>(`/autogtm/projects/${Number(project.expleeProjectId)}/inbox?limit=50${q}`),
  );
  return (res.items ?? []).map((i) => ({
    personId: i.person_id,
    campaignId: i.campaign_id,
    name: i.name,
    email: i.email,
    latestSubject: i.latest_subject,
    sentCount: i.sent_count,
    replyCount: i.reply_count,
    latestReplyAt: i.latest_reply_at,
    needsReply: Boolean(i.needs_reply),
    leadStatus: code(i.lead_status),
    erased: Boolean(i.erased),
  }));
}

type UpstreamThread = {
  can_reply?: boolean;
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
  };
  messages?: {
    id: string;
    type?: string | null;
    from_email?: string | null;
    to_email?: string | null;
    cc?: string[] | null;
    subject?: string | null;
    body_text?: string | null;
    sent_at?: string | null;
    attachments?: {
      id: string;
      filename?: string | null;
      content_type?: string | null;
      size_bytes?: number | null;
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
    erased: Boolean(res.erased),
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
      type: code(m.type),
      fromEmail: m.from_email ?? null,
      toEmail: m.to_email ?? null,
      cc: m.cc ?? [],
      subject: m.subject ?? null,
      bodyText: m.body_text ?? null,
      sentAt: m.sent_at ?? null,
      attachments: (m.attachments ?? []).map((a) => ({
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
  const [acct] = await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId));
  if (acct?.status !== "active") throw new AccountSuspended();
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
  const campaigns = await upstream(accountId, () => outreachListCampaigns(project, true));
  const ownIds = new Set(campaigns.map((c) => c.id));
  const res = await upstream(accountId, () =>
    explee<{
      hot_leads?: {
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
  return (res.hot_leads ?? [])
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

  const [acct] = await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId));
  if (acct?.status !== "active") throw new AccountSuspended();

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

export async function updateCampaign(
  accountId: string,
  campaignId: number,
  patch: {
    name?: string;
    senderName?: string;
    targeting?: string;
    emailBrief?: string;
    sendDays?: string[];
    dailyLimitUsd?: number;
    autoReplyEnabled?: boolean;
  },
) {
  await ownCampaign(accountId, campaignId);
  const [acct] = await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId));
  if (acct?.status !== "active") throw new AccountSuspended();
  await upstream(accountId, () =>
    explee(
      `/autogtm/campaigns/${campaignId}`,
      {
        ...(patch.name !== undefined && { name: patch.name }),
        ...(patch.senderName !== undefined && { sender_name: patch.senderName }),
        ...(patch.targeting !== undefined && { targeting: patch.targeting }),
        ...(patch.emailBrief !== undefined && { email_brief: patch.emailBrief }),
        ...(patch.sendDays !== undefined && { send_days: patch.sendDays }),
        ...(patch.dailyLimitUsd !== undefined && { daily_limit_usd: patch.dailyLimitUsd }),
        ...(patch.autoReplyEnabled !== undefined && { auto_reply_enabled: patch.autoReplyEnabled }),
      },
      "PATCH",
    ),
  );
}

export async function campaignAction(
  accountId: string,
  campaignId: number,
  action: "start" | "stop" | "archive" | "unarchive",
) {
  const { project } = await ownCampaign(accountId, campaignId);
  if (action === "start") {
    const [acct] = await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId));
    if (acct?.status !== "active") throw new AccountSuspended();
    if (project.dailyBudgetUsd <= 0) {
      throw new GatewayError("Set a daily budget above $0 before starting a campaign.");
    }
  }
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
    const [row] = await db
      .select()
      .from(campaignReviews)
      .where(and(eq(campaignReviews.projectId, project.id), eq(campaignReviews.expleeCampaignId, campaignId)));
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

export async function previewCampaignEmail(accountId: string, campaignId: number) {
  await ownCampaign(accountId, campaignId);
  const res = await upstream(accountId, () =>
    explee<{
      emails?: {
        lead_id: string;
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
  const ALLOWED_PREVIEW_ERRORS = new Set(["render_later"]);
  return {
    emails: (res.emails ?? []).map((e) => ({
      leadId: e.lead_id,
      leadFirstName: e.lead_first_name ?? null,
      leadLastName: e.lead_last_name ?? null,
      leadCompany: e.lead_company ?? null,
      subject: e.subject ?? null,
      body: e.body ?? null,
      senderName: e.sender_name ?? null,
      error: e.error?.code && ALLOWED_PREVIEW_ERRORS.has(e.error.code) ? e.error.code : null,
    })),
  };
}

export async function importCampaignLeads(
  accountId: string,
  campaignId: number,
  leads: { email: string; first_name?: string; last_name?: string; company_name?: string }[],
) {
  await ownCampaign(accountId, campaignId);
  const [acct] = await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId));
  if (acct?.status !== "active") throw new AccountSuspended();
  const res = await upstream(accountId, () =>
    explee<{ imported?: number; skipped?: number }>(`/autogtm/campaigns/${campaignId}/leads/import`, { leads }),
  );
  return { imported: res.imported ?? 0, skipped: res.skipped ?? 0 };
}

export async function updateLead(
  accountId: string,
  campaignId: number,
  personId: string,
  patch: { status?: string; note?: string },
) {
  await ownThread(accountId, campaignId, personId);
  await upstream(accountId, () =>
    explee(
      `/autogtm/campaigns/${campaignId}/inbox/${personId}`,
      {
        ...(patch.status !== undefined && { status: patch.status }),
        ...(patch.note !== undefined && { note: patch.note }),
      },
      "PATCH",
    ),
  );
}

export type AnalyticsWindow = "today" | "7d" | "30d" | "all";

export async function getCampaignAnalytics(accountId: string, window: AnalyticsWindow = "7d") {
  const project = await ownProject(accountId);
  const campaigns = await upstream(accountId, () => outreachListCampaigns(project, true));
  const ownIds = new Set(campaigns.map((c) => c.id));
  const res = await upstream(accountId, () =>
    explee<{
      summary?: {
        total_emails_sent?: number;
      total_replies?: number;
      total_hot_leads?: number;
      total_auto_replies?: number;
      emails_sent?: number;
        replies?: number;
        hot_leads?: number;
        reply_rate_pct?: number;
        auto_replies?: number;
      };
      totals?: {
        total_emails_sent?: number;
      total_replies?: number;
      total_hot_leads?: number;
      total_auto_replies?: number;
      emails_sent?: number;
        replies?: number;
        hot_leads?: number;
        reply_rate_pct?: number;
        auto_replies?: number;
      };
      total_emails_sent?: number;
      total_replies?: number;
      total_hot_leads?: number;
      total_auto_replies?: number;
      emails_sent?: number;
      replies?: number;
      hot_leads?: number;
      reply_rate_pct?: number;
      auto_replies?: number;
      campaigns?: {
        campaign_id: number;
        name?: string | null;
        status?: string | null;
        summary?: {
        total_emails_sent?: number;
      total_replies?: number;
      total_hot_leads?: number;
      total_auto_replies?: number;
      emails_sent?: number;
        replies?: number;
        hot_leads?: number;
        reply_rate_pct?: number;
        auto_replies?: number;
      };
      totals?: {
        total_emails_sent?: number;
      total_replies?: number;
      total_hot_leads?: number;
      total_auto_replies?: number;
      emails_sent?: number;
        replies?: number;
        hot_leads?: number;
        reply_rate_pct?: number;
        auto_replies?: number;
      };
      total_emails_sent?: number;
      total_replies?: number;
      total_hot_leads?: number;
      total_auto_replies?: number;
      emails_sent?: number;
        replies?: number;
        hot_leads?: number;
        leads_pool_total?: number;
        collected_leads_total?: number;
        leads_pool_used?: number;
        variants?: { variant: string; emails_sent?: number; replies?: number }[];
      }[];
    }>(`/autogtm/projects/${Number(project.expleeProjectId)}/analytics?period=${window}`),
  );
  const byCampaign = (res.campaigns ?? [])
    .filter((c) => ownIds.has(c.campaign_id))
    .map((c) => ({
      campaignId: c.campaign_id,
      name: c.name ?? "Untitled campaign",
      status: code(c.status),
      emailsSent: c.emails_sent ?? 0,
      replies: c.replies ?? 0,
      hotLeads: c.hot_leads ?? 0,
      leadsPoolTotal: c.leads_pool_total ?? 0,
      collectedLeadsTotal: c.collected_leads_total ?? 0,
      leadsPoolUsed: c.leads_pool_used ?? 0,
      variants: (c.variants ?? []).map((v) => ({
        variant: v.variant,
        emailsSent: v.emails_sent ?? 0,
        replies: v.replies ?? 0,
      })),
    }));
  const emailsSent =
    res.total_emails_sent ??
    res.summary?.emails_sent ??
    res.totals?.emails_sent ??
    res.emails_sent ??
    byCampaign.reduce((s, c) => s + c.emailsSent, 0);
  const replies =
    res.total_replies ??
    res.summary?.replies ??
    res.totals?.replies ??
    res.replies ??
    byCampaign.reduce((s, c) => s + c.replies, 0);
  return {
    emailsSent,
    replies,
    hotLeads:
      res.total_hot_leads ??
      res.summary?.hot_leads ??
      res.totals?.hot_leads ??
      res.hot_leads ??
      byCampaign.reduce((s, c) => s + c.hotLeads, 0),
    replyRatePct:
      res.summary?.reply_rate_pct ??
      res.totals?.reply_rate_pct ??
      res.reply_rate_pct ??
      (emailsSent > 0 ? Math.round((replies / emailsSent) * 1000) / 10 : 0),
    autoReplies:
      res.total_auto_replies ?? res.summary?.auto_replies ?? res.totals?.auto_replies ?? res.auto_replies ?? 0,
    campaigns: byCampaign,
  };
}

const KNOWN_ACTIONS = new Set(["start", "stop", "archive", "unarchive", "approve"]);
const STATE_LABELS: Record<string, string> = {
  sending: "Sending",
  awaiting_review: "Ready for review",
  discovery: "Finding leads",
  paused: "Paused",
  zero_budget: "Paused (no budget)",
};

export async function getCampaignStatus(accountId: string, campaignId: number) {
  await ownCampaign(accountId, campaignId);
  const res = await upstream(accountId, () =>
    explee<{
      state?: string;
      status?: string;
      status_reason?: string | null;
      sending_now?: boolean;
      allowed_actions?: string[];
    }>(`/autogtm/campaigns/${campaignId}/status`),
  );
  const state = code(res.state ?? res.status);
  const reason = code(res.status_reason);
  const label = state && STATE_LABELS[state] ? STATE_LABELS[state] : "Status unavailable";
  const detail = state && STATE_LABELS[state] ? describeState(state, reason) : "";
  return {
    state,
    status: state,
    reason,
    label,
    detail,
    description: detail || label,
    sendingNow: Boolean(res.sending_now),
    allowedActions: Array.isArray(res.allowed_actions) ? res.allowed_actions.filter((a) => KNOWN_ACTIONS.has(a)) : [],
  };
}

export async function startSearch(accountId: string, campaignId: number) {
  await ownCampaign(accountId, campaignId);
  const [acct] = await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId));
  if (acct?.status !== "active") throw new AccountSuspended();
  const st = await getCampaignStatus(accountId, campaignId);
  if (st.state === "zero_budget") {
    throw new GatewayError("Set a daily budget first.");
  }
  if (!st.allowedActions.includes("start")) {
    throw new GatewayError("Lead search cannot be started right now.");
  }
  await upstream(accountId, () => explee(`/autogtm/campaigns/${campaignId}/start`, {}));
}

export async function resumeCampaign(accountId: string, campaignId: number) {
  const { project } = await ownCampaign(accountId, campaignId);
  const [acct] = await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId));
  if (acct?.status !== "active") throw new AccountSuspended();
  if (project.reviewGate || project.dailyBudgetUsd <= 0) {
    throw new GatewayError("Approve a campaign and set a daily budget before resuming.");
  }
  await upstream(accountId, () => explee(`/autogtm/campaigns/${campaignId}/start`, {}));
}

export async function getCampaignReview(accountId: string, campaignId: number) {
  const { project, campaign } = await ownCampaign(accountId, campaignId);
  const isReview = campaign.status === "review" || campaign.status === "listening";
  if (!isReview) {
    return {
      previews: [],
      firstSeenAt: null,
      counts: { collectedLeads: 0, leadPool: 0, leadPoolUsed: 0 },
      approvedAt: null,
      autoManage: project.autoManage,
      reviewGate: project.reviewGate,
      chosenBudgetUsd: project.chosenBudgetUsd,
    };
  }
  const [previewsRes, analyticsRes] = await Promise.all([
    previewCampaignEmail(accountId, campaignId).catch(() => ({ emails: [] })),
    getCampaignAnalytics(accountId, "30d").catch(() => ({ campaigns: [] })),
  ]);
  await db
    .insert(campaignReviews)
    .values({ projectId: project.id, expleeCampaignId: campaignId })
    .onConflictDoNothing();
  const cAnalytics = analyticsRes.campaigns.find((c) => c.campaignId === campaignId) as
    | { collectedLeadsTotal?: number; leadsPoolTotal?: number; leadsPoolUsed?: number }
    | undefined;
  return {
    previews: previewsRes.emails,
    firstSeenAt: new Date(),
    counts: {
      collectedLeads: cAnalytics?.collectedLeadsTotal ?? 0,
      leadPool: cAnalytics?.leadsPoolTotal ?? 0,
      leadPoolUsed: cAnalytics?.leadsPoolUsed ?? 0,
    },
    approvedAt: null,
    autoManage: project.autoManage,
    reviewGate: project.reviewGate,
    chosenBudgetUsd: project.chosenBudgetUsd,
  };
}

export async function getMyCopy(accountId: string, campaignId: number) {
  await ownCampaign(accountId, campaignId);
  const res = await upstream(accountId, () =>
    explee<{
      mode?: string;
      source?: string;
      subject?: string | null;
      body?: string | null;
      warnings?: { code?: string; token?: string }[];
    }>(`/autogtm/campaigns/${campaignId}/my-copy`),
  );
  return {
    mode: code(res.mode),
    source: code(res.source),
    subject: res.subject ?? null,
    body: res.body ?? null,
    warnings: (res.warnings ?? []).map((w) => ({
      code: w.code ? code(w.code) : null,
      token: w.token ?? null,
    })),
  };
}

export async function updateMyCopy(
  accountId: string,
  campaignId: number,
  patch: { mode?: string; subject?: string; body?: string },
) {
  await ownCampaign(accountId, campaignId);
  const [acct] = await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId));
  if (acct?.status !== "active") throw new AccountSuspended();
  await upstream(accountId, () =>
    explee(
      `/autogtm/campaigns/${campaignId}/my-copy`,
      {
        ...(patch.mode !== undefined && { mode: patch.mode }),
        ...(patch.subject !== undefined && { subject: patch.subject }),
        ...(patch.body !== undefined && { body: patch.body }),
      },
      "PATCH",
    ),
  );
}

export async function setMyCopySource(accountId: string, campaignId: number, source: "project" | "campaign") {
  await ownCampaign(accountId, campaignId);
  const [acct] = await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId));
  if (acct?.status !== "active") throw new AccountSuspended();
  await upstream(accountId, () =>
    explee(`/autogtm/campaigns/${campaignId}/my-copy/source`, { source }, "PATCH"),
  );
}

export async function getAutoReply(accountId: string, campaignId: number) {
  await ownCampaign(accountId, campaignId);
  const res = await upstream(accountId, () =>
    explee<{
      auto_reply_enabled?: boolean;
      auto_reply_delay_minutes?: number;
      reply_cc_emails?: string[];
    }>(`/autogtm/campaigns/${campaignId}/auto-reply`),
  );
  return {
    autoReplyEnabled: Boolean(res.auto_reply_enabled),
    autoReplyDelayMinutes: res.auto_reply_delay_minutes ?? 0,
    replyCcEmails: Array.isArray(res.reply_cc_emails) ? res.reply_cc_emails : [],
  };
}

export async function updateAutoReply(
  accountId: string,
  campaignId: number,
  patch: {
    autoReplyEnabled?: boolean;
    autoReplyDelayMinutes?: number;
    replyCcEmails?: string[];
  },
) {
  await ownCampaign(accountId, campaignId);
  const [acct] = await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId));
  if (acct?.status !== "active") throw new AccountSuspended();
  await upstream(accountId, () =>
    explee(
      `/autogtm/campaigns/${campaignId}/auto-reply`,
      {
        ...(patch.autoReplyEnabled !== undefined && { auto_reply_enabled: patch.autoReplyEnabled }),
        ...(patch.autoReplyDelayMinutes !== undefined && {
          auto_reply_delay_minutes: patch.autoReplyDelayMinutes,
        }),
        ...(patch.replyCcEmails !== undefined && { reply_cc_emails: patch.replyCcEmails }),
      },
      "PATCH",
    ),
  );
}
