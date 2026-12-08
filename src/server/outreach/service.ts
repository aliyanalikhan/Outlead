import "server-only";
import { and, eq, isNotNull, ne, notExists, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, campaignReviews, expleeProjects, outreachSpend, walletLedger, wallets } from "@/db/schema";
import { InsufficientCredits, priceOf } from "@/server/billing/charge";
import {
  AccountSuspended,
  HOLD_DAYS,
  lockWallet,
  MIN_BUDGET_USD,
  priced,
  rebalance,
  releaseAt,
  type Tx,
} from "@/server/billing/rebalance";
import { explee, ProviderError } from "@/server/explee/client";
import { guardProvider } from "@/server/gateway/limits";
import { hit } from "@/server/rate-limit";

/** A refusal with a message that is safe to show the customer. */
export class OutreachError extends Error {}

const MAX_BUDGET_USD = 1000; // the provider's range
const START_WINDOW_MS = 30_000; // a daily run starts no further project after this
const USAGE_TIMEOUT_MS = 12_000; // below the start window and the cron route's wait

type Project = typeof expleeProjects.$inferSelect;
type UpstreamProject = {
  id: number;
  status?: "creating" | "ready" | "failed";
  daily_budget_usd?: number | null;
};
type UsageDay = { date: string; projects: { project_id: string; spend_usd: number }[] };

const markup = async () => (await priceOf("email_send")).markupBps;

/** What a stored budget costs the customer per day. */
export const dailyPriceMicros = async (usd: number) => priced(usd, await markup());

/** The account's project. Every upstream id comes from here, never from the client. */
export async function projectFor(accountId: string): Promise<Project | undefined> {
  const rows = await db.select().from(expleeProjects).where(eq(expleeProjects.accountId, accountId));
  return rows.find((p) => p.status !== "failed") ?? rows[0];
}

const patchBudget = (upstreamId: number, usd: number) =>
  explee(`/autogtm/projects/${upstreamId}/budget`, { daily_budget_usd: usd }, "PATCH");

const patchAutopilot = (upstreamId: number, enabled: boolean) =>
  explee(`/autogtm/projects/${upstreamId}/autopilot`, { autopilot_enabled: enabled }, "PATCH");

/** The one writer of a confirmed or observed provider budget. Returns the budget now wanted. */
async function recordUpstream(projectId: string, accountId: string, usd: number, now: Date) {
  return db.transaction(async (tx) => {
    await lockWallet(tx, accountId);
    const [row] = await tx
      .update(expleeProjects)
      .set({
        upstreamBudgetUsd: usd,
        // Reads the old row: a lower value, or a first one over reserved credit, starts the release clock.
        budgetLoweredAt: sql`case when ${expleeProjects.upstreamBudgetUsd} > ${usd}
          or (${expleeProjects.upstreamBudgetUsd} is null and ${expleeProjects.holdMicros} > 0)
          then ${now.toISOString()}::timestamptz else ${expleeProjects.budgetLoweredAt} end`,
      })
      .where(eq(expleeProjects.id, projectId))
      .returning({ wanted: expleeProjects.dailyBudgetUsd });
    return row.wanted;
  });
}

/**
 * Sends the budget in effect until what was sent is still what is wanted, so a stale request is
 * always followed by a fresh one. A budget that keeps changing is left to the next sync.
 */
export async function pushProject(projectId: string, now = new Date()) {
  const [found] = await db.select().from(expleeProjects).where(eq(expleeProjects.id, projectId));
  if (!found) return;
  const { accountId } = found;

  for (let attempt = 0; attempt < 3; attempt++) {
    const sending = await db.transaction(async (tx) => {
      await lockWallet(tx, accountId);
      const [row] = await tx.select().from(expleeProjects).where(eq(expleeProjects.id, projectId));
      if (!row?.expleeProjectId) return;
      const usd = row.dailyBudgetUsd;
      const previous = row.upstreamBudgetUsd;
      // A raise may be live once the request leaves, so a concurrent lowering must keep its reservation.
      const raised = previous !== null && usd > previous;
      if (raised) {
        await tx.update(expleeProjects).set({ upstreamBudgetUsd: usd }).where(eq(expleeProjects.id, projectId));
      }
      return { upstreamId: row.expleeProjectId, usd, previous, raised };
    });
    if (!sending) return;
    const { upstreamId, usd, previous, raised } = sending;

    try {
      await patchBudget(upstreamId, usd);
    } catch (error) {
      // Only a certain refusal is taken back. A 429 can hit one of two identical pushes while the other lands.
      if (raised && error instanceof ProviderError && !error.maybeCharged && error.status !== 429) {
        await db.transaction(async (tx) => {
          await lockWallet(tx, accountId);
          await tx
            .update(expleeProjects)
            .set({ upstreamBudgetUsd: previous })
            .where(and(eq(expleeProjects.id, projectId), eq(expleeProjects.upstreamBudgetUsd, usd)));
        });
      }
      throw error;
    }
    if ((await recordUpstream(projectId, accountId, usd, now)) === usd) return;
  }
}

/** Pushes after a money change. Never throws: the change is committed and the sync repairs a failed push. */
export async function pushForAccount(accountId: string, now = new Date()) {
  try {
    const rows = await db
      .select({
        id: expleeProjects.id,
        expleeProjectId: expleeProjects.expleeProjectId,
        autoManage: expleeProjects.autoManage,
        status: accounts.status,
      })
      .from(expleeProjects)
      .innerJoin(accounts, eq(accounts.id, expleeProjects.accountId))
      .where(
        and(
          eq(expleeProjects.accountId, accountId),
          eq(expleeProjects.status, "ready"),
          isNotNull(expleeProjects.expleeProjectId),
        ),
      );
    for (const row of rows) {
      await pushProject(row.id, now);
      await patchAutopilot(row.expleeProjectId!, row.autoManage && row.status === "active");
    }
  } catch (error) {
    console.error(`Budget push failed: account ${accountId}`, error instanceof Error ? error.message : error);
  }
}

export async function createProject(accountId: string, domain: string, options: { reviewFirst?: boolean } = {}) {
  const row = await db.transaction(async (tx) => {
    const { wallet, active } = await lockWallet(tx, accountId);
    if (!active) throw new AccountSuspended();
    if (wallet.balanceMicros - wallet.heldMicros <= 0) throw new InsufficientCredits();
    return true;
  });
  if (row) {
    await guardProvider(accountId);
    if (
      !(await hit(`project-create:${accountId}`, 3, 3600)) ||
      !(await hit("project-create:all", 15, 3600))
    ) {
      throw new OutreachError("Too many project requests right now. Please try again in an hour.");
    }
  }
  const insertedRow = await db.transaction(async (tx) => {
    const { wallet, active } = await lockWallet(tx, accountId);
    if (!active) throw new AccountSuspended();
    if (wallet.balanceMicros - wallet.heldMicros <= 0) throw new InsufficientCredits();

    // A failed attempt frees both the domain and the account's one project slot, unless it has spend.
    await tx
      .delete(expleeProjects)
      .where(
        and(
          eq(expleeProjects.status, "failed"),
          sql`(${expleeProjects.accountId} = ${accountId} or ${expleeProjects.domain} = ${domain})`,
          notExists(tx.select().from(outreachSpend).where(eq(outreachSpend.projectId, expleeProjects.id))),
        ),
      );
    const [inserted] = await tx
      .insert(expleeProjects)
      .values({ accountId, domain, reviewGate: options.reviewFirst === true })
      .onConflictDoNothing()
      .returning();
    return inserted;
  });
  if (!insertedRow) {
    const own = await projectFor(accountId);
    // A failed row that was kept for its spend is not "your project".
    throw new OutreachError(
      own && own.status !== "failed" ? "You already have a project." : "This domain can't be used. Contact support.",
    );
  }

  let created: UpstreamProject;
  try {
    created = await explee<UpstreamProject>("/autogtm/projects", { domain });
  } catch (error) {
    // 503 means the analysis never started.
    if (error instanceof ProviderError && (!error.maybeCharged || error.status === 503)) {
      await db.delete(expleeProjects).where(eq(expleeProjects.id, insertedRow.id));
      if (error.status === 409) throw new OutreachError("This domain can't be used. Contact support.");
      if (error.status === 429) throw new OutreachError("We're busy right now. Please try again in a few minutes.");
    } else {
      // shortcut: never adopt an upstream project by domain (it could be someone else's); link it by hand.
      console.error(`Project creation unclear: row ${insertedRow.id}, domain ${domain}`);
    }
    throw error;
  }
  await db.update(expleeProjects).set({ expleeProjectId: created.id }).where(eq(expleeProjects.id, insertedRow.id));
  // Nothing may spend until the customer sets a budget. A failure here is repaired by the next sync.
  await pushProject(insertedRow.id).catch(console.error);
  await patchAutopilot(created.id, false).catch(console.error);
}

/** The upstream dollars a customer's daily price buys. Rounded down: they never pay more per day than they typed. */
function upstreamUsd(dollars: number, bps: number) {
  const usd = Math.floor((dollars * 10_000) / (10_000 + bps));
  if (dollars > 0 && usd < MIN_BUDGET_USD) {
    throw new OutreachError(`The smallest daily budget is $${Math.ceil(priced(MIN_BUDGET_USD, bps) / 1e6)}.`);
  }
  if (usd > MAX_BUDGET_USD) {
    throw new OutreachError(`The largest daily budget is $${Math.floor(priced(MAX_BUDGET_USD, bps) / 1e6)}.`);
  }
  return usd;
}

/** Stores the choice and reserves for it, then sets the budget upstream. `dollars` is the customer's daily price. */
export async function setDailyBudget(accountId: string, dollars: number, now = new Date()) {
  const bps = await markup();
  const usd = upstreamUsd(dollars, bps);
  const existing = await projectFor(accountId);
  if (usd > (existing?.chosenBudgetUsd ?? 0)) await guardProvider(accountId);

  const project = await db.transaction(async (tx) => {
    const { wallet, active } = await lockWallet(tx, accountId);
    if (!active) throw new AccountSuspended();
    const [row] = await tx
      .select()
      .from(expleeProjects)
      .where(and(eq(expleeProjects.accountId, accountId), eq(expleeProjects.status, "ready")));
    if (!row?.expleeProjectId) throw new OutreachError("Your project is not ready yet.");
    // A raise needs its whole reservation from free credit. Lowering never needs credit.
    const extra = HOLD_DAYS * priced(usd, bps) - row.holdMicros;
    if (usd > row.chosenBudgetUsd && extra > wallet.balanceMicros - wallet.heldMicros) {
      throw new InsufficientCredits();
    }
    // Choosing a budget opens the gate. Sending still needs an approval of each campaign.
    await tx.update(expleeProjects).set({ chosenBudgetUsd: usd, reviewGate: false }).where(eq(expleeProjects.id, row.id));
    await rebalance(tx, accountId);
    return row;
  });

  try {
    // The first budget: Auto-manage must be off at the provider before any money is, or it approves on its own.
    if (project.reviewGate && !project.autoManage) await patchAutopilot(project.expleeProjectId!, false);
    await pushProject(project.id, now);
  } catch (error) {
    // A refused raise is taken back. A lowering is kept, so the next sync re-sends it.
    if (error instanceof ProviderError && !error.maybeCharged && usd > project.chosenBudgetUsd) {
      await db.transaction(async (tx) => {
        await lockWallet(tx, accountId);
        await tx
          .update(expleeProjects)
          .set({ chosenBudgetUsd: project.chosenBudgetUsd, reviewGate: project.reviewGate })
          .where(and(eq(expleeProjects.id, project.id), eq(expleeProjects.chosenBudgetUsd, usd)));
        await rebalance(tx, accountId);
      });
    }
    throw error;
  }
}

/**
 * Approves a campaign behind the wallet: the budget is raised through setDailyBudget (3-day reservation,
 * spend governor) and only then is `approve` called. A refused approval takes the budget and the gate back.
 */
export async function approveWithBudget(
  accountId: string,
  campaignId: number,
  dollars: number,
  approve: () => Promise<void>,
  now = new Date(),
) {
  const usd = upstreamUsd(dollars, await markup());
  const project = await projectFor(accountId);
  if (project?.status !== "ready" || !project.expleeProjectId) throw new OutreachError("Your project is not ready yet.");

  // Clearing the gate is atomic with reading the earlier values, so a concurrent call sees them once.
  const before = await db.transaction(async (tx) => {
    const { active } = await lockWallet(tx, accountId);
    if (!active) throw new AccountSuspended();
    const [row] = await tx.select().from(expleeProjects).where(eq(expleeProjects.id, project.id));
    if (row.reviewGate) await tx.update(expleeProjects).set({ reviewGate: false }).where(eq(expleeProjects.id, row.id));
    return { chosen: row.chosenBudgetUsd, gated: row.reviewGate };
  });

  // Restores the earlier choice unless an approval of this campaign (for the first approval: any) went through.
  const undo = async () => {
    const undone = await db.transaction(async (tx) => {
      await lockWallet(tx, accountId);
      const approved = await tx
        .select({ id: campaignReviews.expleeCampaignId })
        .from(campaignReviews)
        .where(
          and(
            eq(campaignReviews.projectId, project.id),
            isNotNull(campaignReviews.approvedAt),
            before.gated ? undefined : eq(campaignReviews.expleeCampaignId, campaignId),
          ),
        );
      if (approved.length > 0) return false;
      if (before.gated) await tx.update(expleeProjects).set({ reviewGate: true }).where(eq(expleeProjects.id, project.id));
      const reverted = await tx
        .update(expleeProjects)
        .set({ chosenBudgetUsd: before.chosen })
        .where(and(eq(expleeProjects.id, project.id), eq(expleeProjects.chosenBudgetUsd, usd)))
        .returning({ id: expleeProjects.id });
      await rebalance(tx, accountId);
      return reverted.length > 0 && before.chosen !== usd;
    });
    // Only a budget that was actually raised needs sending back.
    if (undone) {
      await pushProject(project.id, now).catch((e) => console.error("Budget push failed:", e instanceof Error ? e.message : e));
    }
  };

  try {
    await setDailyBudget(accountId, dollars, now);
    await approve();
  } catch (error) {
    // Nothing was approved: a raised or unclear budget is taken back and the gate armed again.
    await undo();
    throw error;
  }
}

/**
 * Charges new spend once, from the reservation and free credit. What they do not cover is recorded
 * as absorbed by the owner, never as debt. Only here, with fresh usage, is a release clock cleared.
 */
async function capture(
  tx: Tx,
  projectId: string,
  accountId: string,
  usageDays: UsageDay[],
  bps: number,
  now: Date,
) {
  const { wallet } = await lockWallet(tx, accountId);
  const [project] = await tx.select().from(expleeProjects).where(eq(expleeProjects.id, projectId));
  const rows = await tx.select().from(outreachSpend).where(eq(outreachSpend.projectId, projectId));
  const seen = new Map(rows.map((r) => [r.day, r.providerMicros]));

  const charges: { day: string; total: number; amount: number }[] = [];
  for (const { date: day, projects } of usageDays) {
    const spent = projects.find((p) => p.project_id === String(project.expleeProjectId))?.spend_usd ?? 0;
    const total = Math.round(spent * 1_000_000);
    const before = seen.get(day) ?? 0;
    // A downward correction is not refunded.
    if (total <= before) continue;
    // Difference of running totals, so rounding never adds up across syncs.
    charges.push({ day, total, amount: priced(total / 1e6, bps) - priced(before / 1e6, bps) });
  }

  // Credit reserved by other requests is never touched.
  const otherHeld = wallet.heldMicros - project.holdMicros;
  const cost = charges.reduce((sum, c) => sum + c.amount, 0);
  const take = Math.min(cost, wallet.balanceMicros - otherHeld);
  if (take < cost) console.error(`Outreach spend absorbed: account ${accountId}, ${cost - take} micro-USD`);
  let unpaid = take;
  for (const { day, total, amount } of charges) {
    const part = Math.min(amount, unpaid);
    unpaid -= part;
    await tx
      .insert(outreachSpend)
      .values({ projectId, day, providerMicros: total, chargedMicros: part, absorbedMicros: amount - part })
      .onConflictDoUpdate({
        target: [outreachSpend.projectId, outreachSpend.day],
        set: {
          providerMicros: total,
          chargedMicros: sql`${outreachSpend.chargedMicros} + ${part}`,
          absorbedMicros: sql`${outreachSpend.absorbedMicros} + ${amount - part}`,
        },
      });
    if (part === 0) continue;
    await tx.insert(walletLedger).values({
      accountId,
      entryType: "capture",
      amountMicros: -part,
      idempotencyKey: `outreach:${projectId}:${day}:${total}`,
      refType: "outreach",
      refId: day,
    });
  }

  const hold = Math.max(project.holdMicros - take, 0);
  const loweredAt = project.budgetLoweredAt;
  if (loweredAt && now.getTime() >= releaseAt(loweredAt)) {
    await tx
      .update(expleeProjects)
      .set({ budgetLoweredAt: null })
      .where(and(eq(expleeProjects.id, projectId), eq(expleeProjects.budgetLoweredAt, loweredAt)));
  }
  // One statement: the balance >= held check fires between statements.
  await tx
    .update(wallets)
    .set({ balanceMicros: wallet.balanceMicros - take, heldMicros: otherHeld + hold, updatedAt: sql`now()` })
    .where(eq(wallets.accountId, accountId));
  await tx.update(expleeProjects).set({ holdMicros: hold }).where(eq(expleeProjects.id, projectId));
  await rebalance(tx, accountId);
}

/**
 * The hard stop. Run by the cron for everyone and by the dashboard for one account.
 * Throws when the usage read or any project failed, or a project was left for the next run.
 */
export async function syncOutreach(accountId?: string, now = new Date()) {
  const started = Date.now();
  const rows = await db
    .select()
    .from(expleeProjects)
    .where(
      and(
        isNotNull(expleeProjects.expleeProjectId),
        ne(expleeProjects.status, "failed"),
        accountId ? eq(expleeProjects.accountId, accountId) : undefined,
      ),
    )
    .orderBy(sql`${expleeProjects.lastSyncedAt} asc nulls first`);
  if (rows.length === 0) return;
  // Without usage figures nothing is charged or released, but budgets are still lowered and pushed.
  const usage = await explee<{ days: UsageDay[] }>(
    "/autogtm/billing/usage?days=90",
    undefined,
    "GET",
    USAGE_TIMEOUT_MS,
  ).then(
    (response) => response.days,
    (error) => void console.error("Usage read failed:", error.message),
  );
  const bps = await markup();

  let turns = 0;
  let failed = 0;
  for (const row of rows) {
    // shortcut: projects not started in time wait for the next daily run; use Vercel Pro 5-minute runs
    // or batch the reads once that happens regularly. The first one always starts.
    if (!accountId && turns > 0 && Date.now() - started >= START_WINDOW_MS) break;
    turns++;
    const upstreamId = row.expleeProjectId!;
    try {
      // Set at the start of the turn, so a failing or slow project also moves to the back.
      await db.update(expleeProjects).set({ lastSyncedAt: now }).where(eq(expleeProjects.id, row.id));
      const info = await explee<UpstreamProject>(`/autogtm/projects/${upstreamId}`).catch((error) => {
        // A project whose analysis failed is archived upstream.
        if (error instanceof ProviderError && error.status === 404) {
          return { id: upstreamId, status: "failed" as const, daily_budget_usd: undefined };
        }
        console.error("Project read failed:", error.message);
        return undefined;
      });
      if (row.status === "creating" && (info?.status === "ready" || info?.status === "failed")) {
        await db.update(expleeProjects).set({ status: info.status }).where(eq(expleeProjects.id, row.id));
        if (info.status === "failed") continue;
      }
      const observed = typeof info?.daily_budget_usd === "number" ? info.daily_budget_usd : undefined;
      // Before the capture, so a lower or first value starts the release clock first.
      if (observed !== undefined) await recordUpstream(row.id, row.accountId, observed, now);
      await db.transaction((tx) =>
        usage ? capture(tx, row.id, row.accountId, usage, bps, now) : rebalance(tx, row.accountId),
      );
      const [current] = await db.select().from(expleeProjects).where(eq(expleeProjects.id, row.id));
      // Our budget is the only one allowed upstream, because only it is backed by a reservation.
      if (observed !== current.dailyBudgetUsd) await pushProject(row.id, now);
      const [acct] = await db
        .select({ status: accounts.status })
        .from(accounts)
        .where(eq(accounts.id, row.accountId));
      const wantedAutopilot = Boolean(current.autoManage && acct?.status === "active");
      const autopilot = await explee<{ autopilot_enabled?: boolean }>(
        `/autogtm/projects/${upstreamId}/autopilot`,
      ).catch(() => undefined);
      if (autopilot?.autopilot_enabled !== wantedAutopilot) {
        await patchAutopilot(upstreamId, wantedAutopilot);
      }
    } catch (error) {
      failed++;
      console.error(`Outreach sync failed for project ${row.id}:`, error instanceof Error ? error.message : error);
    }
  }
  const skipped = rows.length - turns;
  if (!usage || failed || skipped) {
    throw new Error(
      `Outreach sync incomplete: ${failed} failed, ${skipped} skipped, usage ${usage ? "read" : "not read"}`,
    );
  }
}

export async function setAutoManage(accountId: string, enabled: boolean) {
  if (enabled) await guardProvider(accountId);
  const upstreamId = await db.transaction(async (tx) => {
    const { active } = await lockWallet(tx, accountId);
    if (!active) throw new AccountSuspended();
    const [project] = await tx
      .select()
      .from(expleeProjects)
      .where(and(eq(expleeProjects.accountId, accountId), ne(expleeProjects.status, "failed")));
    if (project?.status !== "ready" || !project.expleeProjectId) {
      throw new OutreachError("Your project is not ready yet.");
    }
    await tx.update(expleeProjects).set({ autoManage: enabled }).where(eq(expleeProjects.id, project.id));
    return project.expleeProjectId;
  });
  await patchAutopilot(upstreamId, enabled);
}

export type Campaign = { id: number; name: string; status: string; dailyCapMicros: number | null };

export async function listCampaigns(project: Pick<Project, "expleeProjectId">, includeArchived = false): Promise<Campaign[]> {
  const bps = await markup();
  const q = includeArchived ? "&include_archived=true" : "";
  const { campaigns } = await explee<{
    campaigns: {
      id: number;
      project_id: number;
      name: string | null;
      status: string;
      daily_limit_usd: number | null;
    }[];
  }>(`/autogtm/campaigns?project_id=${Number(project.expleeProjectId)}${q}`);
  // Filtered again here: another customer's campaign must never be shown.
  return campaigns
    .filter((c) => c.project_id === project.expleeProjectId)
    .map((c) => ({
      id: c.id,
      name: c.name ?? "Untitled campaign",
      status: c.status,
      dailyCapMicros: c.daily_limit_usd == null ? null : priced(c.daily_limit_usd, bps),
    }));
}
