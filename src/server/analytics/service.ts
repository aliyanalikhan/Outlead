import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { expleeProjects, outreachSpend, walletLedger } from "@/db/schema";
import { getCampaignAnalytics, type AnalyticsWindow } from "@/server/gateway";

function sinceDate(window: AnalyticsWindow): Date | null {
  if (window === "all") return null;
  const now = new Date();
  const days = window === "today" ? 0 : window === "7d" ? 6 : 29;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days));
}

/** Returns campaign metrics + Outlead-ledger spend (never Explee's upstream cost). */
export async function getCustomerAnalytics(accountId: string, window: AnalyticsWindow = "7d") {
  const since = sinceDate(window);
  const sinceStr = since ? since.toISOString().slice(0, 10) : null;

  const [outreachRow] = await db
    .select({ charged: sql<string>`coalesce(sum(${outreachSpend.chargedMicros}), 0)` })
    .from(outreachSpend)
    .innerJoin(expleeProjects, eq(expleeProjects.id, outreachSpend.projectId))
    .where(
      and(
        eq(expleeProjects.accountId, accountId),
        ...(sinceStr ? [gte(outreachSpend.day, sinceStr)] : []),
      ),
    );

  const [usageRow] = await db
    .select({ spent: sql<string>`coalesce(sum(-${walletLedger.amountMicros}), 0)` })
    .from(walletLedger)
    .where(
      and(
        eq(walletLedger.accountId, accountId),
        eq(walletLedger.entryType, "capture"),
        ...(since ? [gte(walletLedger.createdAt, since)] : []),
      ),
    );

  let unavailable = false;
  const metrics = await getCampaignAnalytics(accountId, window).catch(() => {
    unavailable = true;
    return { emailsSent: 0, replies: 0, hotLeads: 0, campaigns: [] };
  });

  const replyRate = metrics.emailsSent > 0 ? (metrics.replies / metrics.emailsSent) * 100 : 0;

  return {
    window,
    unavailable,
    emailsSent: metrics.emailsSent,
    replies: metrics.replies,
    replyRate,
    hotLeads: metrics.hotLeads,
    outreachSpendMicros: Number(outreachRow?.charged ?? 0),
    dataSpendMicros: Number(usageRow?.spent ?? 0),
    campaigns: metrics.campaigns,
  };
}

/** Outreach credit charged per UTC day, oldest first, with quiet days as zero. */
export async function getDailySpend(accountId: string, days = 14) {
  const now = new Date();
  const dates = Array.from({ length: days }, (_, i) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1 - i)))
      .toISOString()
      .slice(0, 10),
  );
  const rows = await db
    .select({ day: outreachSpend.day, charged: sql<string>`sum(${outreachSpend.chargedMicros})` })
    .from(outreachSpend)
    .innerJoin(expleeProjects, eq(expleeProjects.id, outreachSpend.projectId))
    .where(and(eq(expleeProjects.accountId, accountId), gte(outreachSpend.day, dates[0])))
    .groupBy(outreachSpend.day);
  const byDay = new Map(rows.map((r) => [r.day, Number(r.charged)]));
  return dates.map((day) => ({ day, micros: byDay.get(day) ?? 0 }));
}
