import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull, notExists, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  campaignLeads,
  campaignSteps,
  companyProfiles,
  internalCampaigns,
  outreachMessages,
  suppressionEntries,
} from "@/db/schema";
import { generateText } from "./ai";
import {
  discoverViaApifyDataset,
  discoverViaOverpass,
  discoverViaSerper,
  discoverViaTavily,
  parseCsvLeads,
  runApifyLeadsFinder,
  type DiscoveredLead,
} from "./discover";
import {
  enrichDomain,
  extractSiteSnippet,
  hasValidMx,
  isDisposableDomain,
  isOneAddress,
  normalizeDomain,
  verifyWithHunter,
  isPublicHostname,
} from "./enrich";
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
      subjectTemplate: "idea for {{company}}",
      bodyTemplate: "Hi {{first_name}},\n\nI work with teams like {{company}} on one specific problem. Happy to send a 2-line summary of how it works.\n\nWorth a look?",
      useAiPersonalization: true,
    },
    {
      campaignId: campaign.id,
      stepNumber: 2,
      delayDays: 3,
      subjectTemplate: "idea for {{company}}",
      bodyTemplate: "Hi {{first_name}}, bumping this in case it got buried. Want the 2-line version?",
      useAiPersonalization: true,
    },
    {
      campaignId: campaign.id,
      stepNumber: 3,
      delayDays: 7,
      subjectTemplate: "idea for {{company}}",
      bodyTemplate: "Hi {{first_name}}, I'll stop here. If the timing is better later, just reply and I'll pick it up.",
      useAiPersonalization: true,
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

/** Imports CSV leads (up to 10,000 rows) with cached DNS MX verification. */
export async function importInternalCsvLeads(accountId: string, campaignId: string, rawCsv: string) {
  const [campaign] = await db
    .select({ id: internalCampaigns.id })
    .from(internalCampaigns)
    .where(and(eq(internalCampaigns.id, campaignId), eq(internalCampaigns.accountId, accountId)));
  if (!campaign) throw new Error("Campaign not found");

  const parsed = parseCsvLeads(rawCsv).slice(0, 10_000);
  const mxCache = new Map<string, boolean>();
  const uniqueDomains = Array.from(
    new Set(
      parsed
        .map((l) => (l.companyDomain ?? l.email?.split("@")[1] ?? "").toLowerCase())
        .filter((d) => d && !isDisposableDomain(d)),
    ),
  );
  for (let i = 0; i < uniqueDomains.length; i += 25) {
    const batch = uniqueDomains.slice(i, i + 25);
    await Promise.all(
      batch.map(async (d) => {
        mxCache.set(d, await hasValidMx(d));
      }),
    );
  }

  const useHunter = parsed.length <= 25;
  const toInsert: (typeof campaignLeads.$inferInsert)[] = [];
  let skipped = 0;

  for (const lead of parsed) {
    if (!lead.email) {
      skipped++;
      continue;
    }
    const domain = (lead.companyDomain ?? lead.email.split("@")[1] ?? "").toLowerCase();
    const mxOk = domain ? (mxCache.get(domain) ?? false) : false;
    if (!mxOk) {
      skipped++;
      continue;
    }
    if (useHunter) {
      const hunter = await verifyWithHunter(lead.email);
      if (hunter === "invalid") {
        skipped++;
        continue;
      }
    }
    toInsert.push({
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
      verificationStatus: "mx_ok",
    });
  }

  let imported = 0;
  for (let i = 0; i < toInsert.length; i += 200) {
    const chunk = toInsert.slice(i, i + 200);
    const inserted = await db
      .insert(campaignLeads)
      .values(chunk)
      .onConflictDoNothing()
      .returning({ id: campaignLeads.id });
    imported += inserted.length;
    skipped += chunk.length - inserted.length;
  }
  return { found: parsed.length, imported, skipped };
}

/** Pulls leads from an external dataset (up to 10,000 rows) with MX validation. */
export async function importInternalDatasetLeads(
  accountId: string,
  campaignId: string,
  datasetId: string,
  limit = 5000,
) {
  const [campaign] = await db
    .select({ id: internalCampaigns.id })
    .from(internalCampaigns)
    .where(and(eq(internalCampaigns.id, campaignId), eq(internalCampaigns.accountId, accountId)));
  if (!campaign) throw new Error("Campaign not found");

  const items = await discoverViaApifyDataset(datasetId, limit);
  const mxCache = new Map<string, boolean>();
  const checkMx = async (domain: string) => {
    const key = domain.toLowerCase();
    if (isDisposableDomain(key)) return false;
    if (!mxCache.has(key)) mxCache.set(key, await hasValidMx(key));
    return mxCache.get(key) ?? false;
  };

  const toInsert: (typeof campaignLeads.$inferInsert)[] = [];
  let skipped = 0;

  for (const item of items) {
    const email = item.email?.toLowerCase().trim();
    if (!email || !isOneAddress(email)) {
      skipped++;
      continue;
    }
    const domain = item.companyDomain ?? email.split("@")[1] ?? "";
    if (!domain || !(await checkMx(domain))) {
      skipped++;
      continue;
    }
    toInsert.push({
      accountId,
      campaignId,
      email,
      firstName: item.firstName ?? null,
      lastName: item.lastName ?? null,
      companyName: item.companyName ?? null,
      companyDomain: domain,
      jobTitle: item.jobTitle ?? null,
      website: item.website ?? `https://${domain}`,
      source: "dataset",
      verificationStatus: "published",
    });
  }

  let imported = 0;
  for (let i = 0; i < toInsert.length; i += 200) {
    const chunk = toInsert.slice(i, i + 200);
    const inserted = await db
      .insert(campaignLeads)
      .values(chunk)
      .onConflictDoNothing()
      .returning({ id: campaignLeads.id });
    imported += inserted.length;
    skipped += chunk.length - inserted.length;
  }
  return { found: items.length, imported, skipped };
}

export type SuggestedCampaign = {
  name: string;
  targetAudience: string;
  offer: string;
  searchQuery: string;
  instructions: string;
  subjectTemplate: string;
  bodyTemplate: string;
};

/** Fetches a business website snippet and uses AI to propose 3 targeted outreach campaigns. */
export async function suggestCampaignsFromBusiness(input: {
  accountId?: string;
  website?: string;
  details?: string;
}): Promise<{ summary: string; suggestions: SuggestedCampaign[] }> {
  let siteSnippet = "";
  const domain = input.website ? normalizeDomain(input.website) : null;
  if (domain && isPublicHostname(domain)) {
    try {
      const res = await fetch(`https://${domain}`, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; OutleadBot/1.0)" },
        redirect: "follow",
        signal: AbortSignal.timeout(6_000),
      });
      if (res.ok) siteSnippet = extractSiteSnippet((await res.text()).slice(0, 300_000), 1200);
    } catch {
      siteSnippet = "";
    }
  }

  let savedProfile: { about: string; facts: string; avoid: string; meetingLink: string } | null = null;
  if (input.accountId) {
    const [row] = await db
      .select()
      .from(companyProfiles)
      .where(eq(companyProfiles.accountId, input.accountId))
      .limit(1);
    savedProfile = row ?? null;
  }

  const context = [
    domain ? `Website: ${domain}` : "",
    savedProfile?.about ? `Company profile: ${savedProfile.about}` : "",
    savedProfile?.facts ? `Company facts: ${savedProfile.facts}` : "",
    savedProfile?.avoid ? `Things to avoid: ${savedProfile.avoid}` : "",
    savedProfile?.meetingLink ? `Meeting link: ${savedProfile.meetingLink}` : "",
    input.details?.trim() ? `Business details: ${input.details.trim()}` : "",
    siteSnippet ? `Website content: ${siteSnippet}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const prompt = `You are a B2B outbound strategist. Based on this business context, return strict JSON only (no markdown fences) with this shape:
{"summary":"1 short sentence describing the business","suggestions":[{"name":"short campaign name","targetAudience":"who to reach","offer":"1 concise value prop","searchQuery":"4-6 word Google search query to find target company websites","instructions":"1 sentence tone/goal for AI emails","subjectTemplate":"short plain subject line using {{company}}","bodyTemplate":"3-sentence plain text email using {{first_name}} and {{company}}"}]}
Generate exactly 3 distinct, practical campaign suggestions.

${context}`;

  try {
    const raw = await generateText(prompt);
    const jsonMatch = raw ? /\{[\s\S]*\}/.exec(raw) : null;
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as {
        summary?: string;
        suggestions?: Partial<SuggestedCampaign>[];
      };
      const clean = (parsed.suggestions ?? [])
        .filter((s) => s.name && s.searchQuery)
        .slice(0, 3)
        .map((s) => ({
          name: String(s.name).slice(0, 100),
          targetAudience: String(s.targetAudience ?? "Decision makers").slice(0, 200),
          offer: String(s.offer ?? input.details ?? "").slice(0, 250),
          searchQuery: String(s.searchQuery).slice(0, 120),
          instructions: String(s.instructions ?? "Keep it concise, casual, and end with one low-friction question.").slice(0, 300),
          subjectTemplate: String(s.subjectTemplate ?? "Quick question for {{company}}").slice(0, 120),
          bodyTemplate: String(
            s.bodyTemplate ??
              "Hi {{first_name}},\n\nNoticed {{company}} and thought this might be relevant.\n\nOpen to a quick chat?",
          ).slice(0, 1200),
        }));
      if (clean.length > 0) {
        return {
          summary: parsed.summary?.slice(0, 240) ?? `Outreach ideas for ${domain ?? "your business"}.`,
          suggestions: clean,
        };
      }
    }
  } catch {
    // Fallback below if LLM quota/parse fails.
  }

  const label = domain ?? "your business";
  return {
    summary: `Tailored starter outreach campaigns for ${label}.`,
    suggestions: [
      {
        name: "Brand & Agency Partnerships",
        targetAudience: "Founders and heads of partnerships",
        offer: input.details?.trim() || `Growth partnerships with ${label}`,
        searchQuery: `${(input.details ?? "creative agency").split(/\s+/).slice(0, 4).join(" ")} USA`,
        instructions: "Short, friendly, under 80 words, ask one easy question.",
        subjectTemplate: "Quick idea for {{company}}",
        bodyTemplate: "Hi {{first_name}},\n\nSaw what you're building at {{company}} and had a quick idea to share.\n\nWorth a brief chat this week?",
      },
      {
        name: "Direct Decision Makers",
        targetAudience: "Owners, CEOs, and marketing leads",
        offer: input.details?.trim() || `Helping teams get faster results with ${label}`,
        searchQuery: `${(input.details ?? "video production studio").split(/\s+/).slice(0, 4).join(" ")} contact`,
        instructions: "Direct, no fluff, reference their website briefly.",
        subjectTemplate: "{{company}} + quick question",
        bodyTemplate: "Hi {{first_name}},\n\nCame across {{company}} and wanted to see if you're open to exploring a quick collaboration.\n\nLet me know if it makes sense to send over details.",
      },
      {
        name: "Growing SMB Outreach",
        targetAudience: "Small and mid-sized business teams",
        offer: input.details?.trim() || `Reliable partner support from ${label}`,
        searchQuery: `${(input.details ?? "digital media brand").split(/\s+/).slice(0, 4).join(" ")} company`,
        instructions: "Conversational tone, zero hype, single call to action.",
        subjectTemplate: "Question for {{company}}",
        bodyTemplate: "Hi {{first_name}},\n\nNoticed {{company}} online and wanted to reach out directly.\n\nAre you taking on new partners this quarter?",
      },
    ],
  };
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
        ? await discoverViaTavily(input.query, input.limit ?? 20)
        : await discoverViaSerper(input.query, input.limit ?? 20);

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
    const email = item.email?.toLowerCase().trim() || enriched.emails[0];
    if (!email || !isOneAddress(email)) {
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

/** Uses AI to expand 1 search topic into up to 5 distinct city/niche search queries. */
async function expandSearchQueries(baseQuery: string, extraContext?: string): Promise<string[]> {
  const clean = baseQuery.trim();
  const fallback = [
    clean,
    `${clean} agency`,
    `${clean} studio`,
    `${clean} Los Angeles New York`,
    `${clean} contact email`,
  ];
  try {
    const raw = await generateText(
      `Return ONLY a JSON array of 5 distinct, practical Google search queries (4-7 words each) to find real company websites matching this target: "${clean}". ${extraContext ? `Context: ${extraContext.slice(0, 300)}` : ""} Vary cities, sub-niches, and keywords so results don't overlap. No markdown.`,
    );
    const match = raw ? /\[[\s\S]*\]/.exec(raw) : null;
    if (match) {
      const parsed = JSON.parse(match[0]) as unknown;
      if (Array.isArray(parsed)) {
        const list = parsed
          .map((q) => String(q).trim())
          .filter((q) => q.length >= 3 && q.length <= 100)
          .slice(0, 5);
        if (list.length >= 2) return Array.from(new Set([clean, ...list])).slice(0, 5);
      }
    }
  } catch {
    // Use deterministic fallback queries below.
  }
  return Array.from(new Set(fallback)).slice(0, 5);
}

/**
 * Combined one-click bulk lead discovery:
 * - Expands the query into 5 distinct search variations via AI
 * - Runs structured B2B people finder + 5x smart web search + 5x deep web search in parallel
 * - Deduplicates all domains and enriches up to 60 sites concurrently in batches of 8
 * - Verifies MX + disposable blocklist, cleans brand names, and saves all verified leads in one go
 */
export async function discoverFromAllSources(
  accountId: string,
  campaignId: string,
  input: { query: string; jobTitles?: string[]; locations?: string[]; fetchCount?: number },
): Promise<{ found: number; imported: number; skipped: number; queriesUsed: number }> {
  const [campaign] = await db
    .select({
      id: internalCampaigns.id,
      offer: internalCampaigns.offer,
      targetingBrief: internalCampaigns.targetingBrief,
    })
    .from(internalCampaigns)
    .where(and(eq(internalCampaigns.id, campaignId), eq(internalCampaigns.accountId, accountId)));
  if (!campaign) throw new Error("Campaign not found");

  const queries = await expandSearchQueries(
    input.query,
    [campaign.offer, campaign.targetingBrief].filter(Boolean).join(" | "),
  );

  const searchTasks: Promise<DiscoveredLead[]>[] = [
    runApifyLeadsFinder({
      query: input.query,
      jobTitles: input.jobTitles,
      locations: input.locations,
      fetchCount: input.fetchCount ?? 1000,
    }),
    ...queries.map((q) => discoverViaTavily(q, 20)),
    ...queries.map((q) => discoverViaSerper(q, 20)),
  ];

  const settled = await Promise.allSettled(searchTasks);
  const directLeads: DiscoveredLead[] = [];
  const webDomains: DiscoveredLead[] = [];
  const seenDomains = new Set<string>();

  for (let i = 0; i < settled.length; i++) {
    const res = settled[i];
    if (res.status !== "fulfilled") continue;
    if (i === 0) {
      for (const l of res.value) {
        if (l.email) directLeads.push(l);
      }
      continue;
    }
    for (const l of res.value) {
      const dom = l.companyDomain;
      if (!dom || seenDomains.has(dom)) continue;
      seenDomains.add(dom);
      webDomains.push(l);
    }
  }

  const mxCache = new Map<string, boolean>();
  const checkMx = async (domain: string) => {
    const key = domain.toLowerCase();
    if (isDisposableDomain(key)) return false;
    if (!mxCache.has(key)) mxCache.set(key, await hasValidMx(key));
    return mxCache.get(key) ?? false;
  };

  const toInsert: (typeof campaignLeads.$inferInsert)[] = [];
  const seenEmails = new Set<string>();
  let skipped = 0;

  for (const lead of directLeads) {
    const email = lead.email?.toLowerCase().trim();
    if (!email || !isOneAddress(email) || seenEmails.has(email)) {
      skipped++;
      continue;
    }
    const domain = lead.companyDomain ?? email.split("@")[1] ?? "";
    if (!domain || !(await checkMx(domain))) {
      skipped++;
      continue;
    }
    seenEmails.add(email);
    toInsert.push({
      accountId,
      campaignId,
      email,
      firstName: lead.firstName ?? null,
      lastName: lead.lastName ?? null,
      jobTitle: lead.jobTitle ?? null,
      companyName: lead.companyName ?? null,
      companyDomain: domain,
      website: lead.website ?? `https://${domain}`,
      source: "finder",
      verificationStatus: "published",
    });
  }

  // Enrich up to 120 unique domains concurrently in batches of 12 so all discovered domains get checked.
  const domainBatch = webDomains.slice(0, 120);
  for (let i = 0; i < domainBatch.length; i += 12) {
    const slice = domainBatch.slice(i, i + 12);
    const enrichedResults = await Promise.allSettled(
      slice.map(async (item) => ({ item, enriched: await enrichDomain(item.companyDomain ?? "") })),
    );
    for (const r of enrichedResults) {
      if (r.status !== "fulfilled") {
        skipped++;
        continue;
      }
      const { item, enriched } = r.value;
      if (!enriched.mxOk) {
        skipped++;
        continue;
      }
      const email = enriched.emails[0];
      if (!email || !isOneAddress(email) || seenEmails.has(email)) {
        skipped++;
        continue;
      }
      seenEmails.add(email);
      toInsert.push({
        accountId,
        campaignId,
        email,
        companyName: item.companyName ?? enriched.domain,
        companyDomain: enriched.domain,
        website: `https://${enriched.domain}`,
        siteSnippet: enriched.siteSnippet || null,
        source: item.source,
        verificationStatus: "published",
      });
    }
  }

  let imported = 0;
  for (let i = 0; i < toInsert.length; i += 200) {
    const chunk = toInsert.slice(i, i + 200);
    const inserted = await db
      .insert(campaignLeads)
      .values(chunk)
      .onConflictDoNothing()
      .returning({ id: campaignLeads.id });
    imported += inserted.length;
    skipped += chunk.length - inserted.length;
  }

  return {
    found: directLeads.length + webDomains.length,
    imported,
    skipped,
    queriesUsed: queries.length,
  };
}

export async function listInternalMessages(accountId: string, leadId: string) {
  return db
    .select()
    .from(outreachMessages)
    .where(and(eq(outreachMessages.accountId, accountId), eq(outreachMessages.leadId, leadId)))
    .orderBy(asc(outreachMessages.sentAt));
}

export async function listInternalCampaignLeads(accountId: string, campaignId: string, limit = 100) {
  return db
    .select()
    .from(campaignLeads)
    .where(and(eq(campaignLeads.accountId, accountId), eq(campaignLeads.campaignId, campaignId)))
    .orderBy(desc(campaignLeads.createdAt))
    .limit(limit);
}

export async function listInternalInbox(
  accountId: string,
  tab: "need_reply" | "replied" | "sent",
  { offset = 0, limit = 50 } = {},
) {
  // A blocked address or domain cannot be answered, so it waits outside "Needs reply" until unblocked.
  const email = sql`lower(trim(${campaignLeads.email}))`;
  const blocked = db
    .select({ one: sql`1` })
    .from(suppressionEntries)
    .where(
      and(
        eq(suppressionEntries.accountId, accountId),
        or(
          and(eq(suppressionEntries.kind, "email"), eq(suppressionEntries.value, email)),
          and(eq(suppressionEntries.kind, "domain"), eq(suppressionEntries.value, sql`split_part(${email}, '@', 2)`)),
        ),
      ),
    );
  const view = {
    need_reply: {
      date: campaignLeads.repliedAt,
      filter: and(eq(campaignLeads.status, "replied"), isNull(campaignLeads.answeredAt), notExists(blocked)),
    },
    replied: { date: campaignLeads.answeredAt, filter: isNotNull(campaignLeads.answeredAt) },
    sent: { date: campaignLeads.lastSentAt, filter: isNotNull(campaignLeads.lastSentAt) },
  }[tab];
  const where = and(eq(campaignLeads.accountId, accountId), view.filter);

  const [rows, total] = await Promise.all([
    db
      .select()
      .from(campaignLeads)
      .where(where)
      .orderBy(desc(view.date), desc(campaignLeads.id))
      .limit(limit + 1)
      .offset(offset),
    db.$count(campaignLeads, where),
  ]);
  const page = rows.slice(0, limit);

  const replies = page.length
    ? await db
        .selectDistinctOn([outreachMessages.leadId], { leadId: outreachMessages.leadId, body: outreachMessages.bodyText })
        .from(outreachMessages)
        .where(
          and(
            eq(outreachMessages.accountId, accountId),
            eq(outreachMessages.direction, "inbound"),
            inArray(
              outreachMessages.leadId,
              page.map((l) => l.id),
            ),
          ),
        )
        .orderBy(outreachMessages.leadId, desc(outreachMessages.sentAt))
    : [];
  const latest = new Map(replies.map((r) => [r.leadId, r.body]));

  return {
    leads: page.map((l) => ({ ...l, latestReply: latest.get(l.id) ?? null })),
    total,
    hasMore: rows.length > limit,
  };
}

export async function listInternalHotLeads(accountId: string) {
  return db
    .select()
    .from(campaignLeads)
    .where(and(eq(campaignLeads.accountId, accountId), eq(campaignLeads.leadTag, "hot")))
    .orderBy(desc(campaignLeads.repliedAt))
    .limit(100);
}

export async function getInternalLeadWithMessages(accountId: string, leadId: string) {
  const [lead] = await db
    .select()
    .from(campaignLeads)
    .where(and(eq(campaignLeads.accountId, accountId), eq(campaignLeads.id, leadId)))
    .limit(1);
  if (!lead) return null;
  const [messages, [campaign]] = await Promise.all([
    listInternalMessages(accountId, lead.id),
    db
      .select({ name: internalCampaigns.name, steps: db.$count(campaignSteps, eq(campaignSteps.campaignId, lead.campaignId)) })
      .from(internalCampaigns)
      .where(and(eq(internalCampaigns.id, lead.campaignId), eq(internalCampaigns.accountId, accountId))),
  ]);
  return { lead, messages, campaign };
}
