import "server-only";
import { isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { expleeProjects, wallets } from "@/db/schema";
import { explee } from "@/server/explee/client";

type UsageDay = { date: string; projects: { project_id: string; spend_usd: number }[] };

/** Records 7-day drift per account for the owner. Never moves money. */
export async function reconcile(now = new Date()) {
  const projects = await db
    .select({ accountId: expleeProjects.accountId, expleeProjectId: expleeProjects.expleeProjectId })
    .from(expleeProjects)
    .where(isNotNull(expleeProjects.expleeProjectId));

  const days = projects.length
    ? (await explee<{ days: UsageDay[] }>("/autogtm/billing/usage?days=8")).days
    : [];

  const runDate = now.toISOString().slice(0, 10);
  const fromDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 7))
    .toISOString()
    .slice(0, 10);
  const toDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1))
    .toISOString()
    .slice(0, 10);

  const knownIds = new Set(projects.map((p) => p.expleeProjectId));
  const upstreamByProject = new Map<number, number>();
  for (const day of days) {
    if (day.date < fromDate || day.date > toDate) continue;
    for (const p of day.projects) {
      const pid = Number(p.project_id);
      if (!knownIds.has(pid)) {
        console.error(`Reconciliation unknown provider project: ${p.project_id}`);
        continue;
      }
      upstreamByProject.set(pid, (upstreamByProject.get(pid) ?? 0) + Math.round(p.spend_usd * 1_000_000));
    }
  }

  const allWallets = await db.select({ accountId: wallets.accountId }).from(wallets);
  let failed = 0;

  // shortcut: one statement per account, batch past a few hundred accounts.
  for (const { accountId } of allWallets) {
    try {
      const upstreamMicros = projects
        .filter((p) => p.accountId === accountId)
        .reduce((sum, p) => sum + (upstreamByProject.get(p.expleeProjectId!) ?? 0), 0);

      const res = await db.execute<{
        recorded_micros: string;
        ledger_gap_micros: string;
        held_gap_micros: string;
      }>(sql`
        insert into reconciliations (
          run_date, account_id, upstream_micros, recorded_micros, charged_micros, absorbed_micros,
          ledger_gap_micros, held_gap_micros
        )
        select
          ${runDate}::date,
          w.account_id,
          ${upstreamMicros}::bigint,
          coalesce(s.recorded, 0),
          coalesce(s.charged, 0),
          coalesce(s.absorbed, 0),
          w.balance_micros - coalesce(l.total, 0),
          w.held_micros - (coalesce(h.open_holds, 0) + coalesce(p.project_holds, 0))
        from wallets w
        left join (
          select ep.account_id,
            sum(os.provider_micros) as recorded,
            sum(os.charged_micros) as charged,
            sum(os.absorbed_micros) as absorbed
          from outreach_spend os
          join explee_projects ep on ep.id = os.project_id
          where ep.account_id = ${accountId}
            and os.day >= ${fromDate}::date
            and os.day <= ${toDate}::date
          group by ep.account_id
        ) s on s.account_id = w.account_id
        left join (
          select account_id, sum(amount_micros) as total
          from wallet_ledger
          where account_id = ${accountId}
          group by account_id
        ) l on l.account_id = w.account_id
        left join (
          select account_id, sum(amount_micros) as open_holds
          from holds
          where account_id = ${accountId} and status = 'open'
          group by account_id
        ) h on h.account_id = w.account_id
        left join (
          select account_id, sum(hold_micros) as project_holds
          from explee_projects
          where account_id = ${accountId}
          group by account_id
        ) p on p.account_id = w.account_id
        where w.account_id = ${accountId}
        on conflict (run_date, account_id) do update set
          upstream_micros = excluded.upstream_micros,
          recorded_micros = excluded.recorded_micros,
          charged_micros = excluded.charged_micros,
          absorbed_micros = excluded.absorbed_micros,
          ledger_gap_micros = excluded.ledger_gap_micros,
          held_gap_micros = excluded.held_gap_micros
        returning recorded_micros, ledger_gap_micros, held_gap_micros
      `);

      const row = res.rows[0];
      if (
        row &&
        (upstreamMicros !== Number(row.recorded_micros) ||
          Number(row.ledger_gap_micros) !== 0 ||
          Number(row.held_gap_micros) !== 0)
      ) {
        console.error(
          `Reconciliation drift: account ${accountId}, upstream ${upstreamMicros}, recorded ${row.recorded_micros}, ledger_gap ${row.ledger_gap_micros}, held_gap ${row.held_gap_micros}`,
        );
      }
    } catch (error) {
      failed++;
      console.error(`Reconciliation failed for account ${accountId}:`, error instanceof Error ? error.message : error);
    }
  }

  if (failed > 0) throw new Error(`Reconciliation failed for ${failed} account(s)`);
}
