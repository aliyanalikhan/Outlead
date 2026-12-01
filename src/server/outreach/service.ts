import "server-only";
import { and, eq, isNotNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, expleeProjects, outreachSpend, walletLedger, wallets } from "@/db/schema";
import { InsufficientCredits, priceOf } from "@/server/billing/charge";
import { HOLD_DAYS, lockWallet, priced, releaseAt } from "@/server/billing/rebalance";
import { explee, ProviderError } from "@/server/explee/client";

/** A refusal with a message that is safe to show the customer. */
export class OutreachError extends Error {}

const MAX_BUDGET_USD = 1000; // the provider's range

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
      .select()
      .from(expleeProjects)
      .where(
        and(
          eq(expleeProjects.accountId, accountId),
          eq(expleeProjects.status, "ready"),
          isNotNull(expleeProjects.expleeProjectId),
        ),
      );
    for (const row of rows) await pushProject(row.id, now);
  } catch (error) {
    console.error(`Budget push failed: account ${accountId}`, error instanceof Error ? error.message : error);
  }
}

export async function createProject(accountId: string, domain: string) {
  const [account] = await db
    .select({ status: accounts.status, balance: wallets.balanceMicros, held: wallets.heldMicros })
    .from(accounts)
    .innerJoin(wallets, eq(wallets.accountId, accounts.id))
    .where(eq(accounts.id, accountId));
  if (account.status !== "active" || account.balance - account.held <= 0) throw new InsufficientCredits();

  // A failed attempt frees both the domain and the account's one project slot.
  await db
    .delete(expleeProjects)
    .where(
      and(
        eq(expleeProjects.status, "failed"),
        sql`(${expleeProjects.accountId} = ${accountId} or ${expleeProjects.domain} = ${domain})`,
      ),
    );
  const [row] = await db.insert(expleeProjects).values({ accountId, domain }).onConflictDoNothing().returning();
  if (!row) {
    const own = await projectFor(accountId);
    throw new OutreachError(own ? "You already have a project." : "This domain can't be used. Contact support.");
  }

  let created: UpstreamProject;
  try {
    created = await explee<UpstreamProject>("/autogtm/projects", { domain });
  } catch (error) {
    // 503 means the analysis never started.
    if (error instanceof ProviderError && (!error.maybeCharged || error.status === 503)) {
      await db.delete(expleeProjects).where(eq(expleeProjects.id, row.id));
      if (error.status === 409) throw new OutreachError("This domain can't be used. Contact support.");
    } else {
      // shortcut: never adopt an upstream project by domain (it could be someone else's); link it by hand.
      console.error(`Project creation unclear: row ${row.id}, domain ${domain}`);
    }
    throw error;
  }
  await db.update(expleeProjects).set({ expleeProjectId: created.id }).where(eq(expleeProjects.id, row.id));
  // Nothing may spend until the customer sets a budget. A failure here is repaired by the next sync.
  await patchBudget(created.id, 0).catch((error) => console.error("Budget reset failed:", error.message));
}

/** Reserves the credit first, then sets the budget upstream. `dollars` is what the customer pays per day. */
export async function setDailyBudget(accountId: string, dollars: number, now = new Date()) {
  const bps = await markup();
  // Rounded down: the customer never pays more per day than they typed.
  const usd = Math.floor((dollars * 10_000) / (10_000 + bps));
  if (dollars > 0 && usd < 1) throw new OutreachError("The smallest daily budget is $2.");
  if (usd > MAX_BUDGET_USD) {
    throw new OutreachError(`The largest daily budget is $${Math.floor(priced(MAX_BUDGET_USD, bps) / 1e6)}.`);
  }

  const project = await db.transaction(async (tx) => {
    const { wallet, active } = await lockWallet(tx, accountId);
    const [row] = await tx
      .select()
      .from(expleeProjects)
      .where(and(eq(expleeProjects.accountId, accountId), eq(expleeProjects.status, "ready")));
    if (!row?.expleeProjectId) throw new OutreachError("Your project is not ready yet.");
    const lower = usd < row.dailyBudgetUsd;
    // Lowering never needs credit; the old reservation stays until that day's spend is in.
    const hold = lower ? row.holdMicros : Math.max(row.holdMicros, HOLD_DAYS * priced(usd, bps));
    const extra = hold - row.holdMicros;
    if (usd > 0 && !lower && (!active || wallet.balanceMicros - wallet.heldMicros < extra)) {
      throw new InsufficientCredits();
    }
    await tx
      .update(wallets)
      .set({ heldMicros: wallet.heldMicros + extra, updatedAt: sql`now()` })
      .where(eq(wallets.accountId, accountId));
    await tx
      .update(expleeProjects)
      .set({
        dailyBudgetUsd: usd,
        chosenBudgetUsd: usd,
        holdMicros: hold,
        ...(lower && { budgetLoweredAt: now }),
      })
      .where(eq(expleeProjects.id, row.id));
    return { ...row, upstreamId: row.expleeProjectId };
  });

  try {
    await patchBudget(project.upstreamId, usd);
  } catch (error) {
    // Refused: keep what was there. Unclear: keep the new value and its hold; the next sync re-sends it.
    if (error instanceof ProviderError && !error.maybeCharged) {
      await db
        .update(expleeProjects)
        .set({ dailyBudgetUsd: project.dailyBudgetUsd, chosenBudgetUsd: project.chosenBudgetUsd })
        .where(and(eq(expleeProjects.id, project.id), eq(expleeProjects.dailyBudgetUsd, usd)));
    }
    throw error;
  }
}

/** Charges new spend, resizes the reservation, and zeroes a budget the credit no longer covers. */
async function settle(projectId: string, accountId: string, usage: UsageDay[], bps: number, now: Date) {
  await db.transaction(async (tx) => {
    const { wallet, active } = await lockWallet(tx, accountId);
    const [project] = await tx.select().from(expleeProjects).where(eq(expleeProjects.id, projectId));
    const rows = await tx.select().from(outreachSpend).where(eq(outreachSpend.projectId, projectId));
    const seen = new Map(rows.map((r) => [r.day, r.providerMicros]));

    const charges: { day: string; total: number; amount: number }[] = [];
    for (const { date: day, projects } of usage) {
      const spent = projects.find((p) => p.project_id === String(project.expleeProjectId))?.spend_usd ?? 0;
      const total = Math.round(spent * 1_000_000);
      const before = seen.get(day) ?? 0;
      if (total <= before) continue;
      // Difference of running totals, so rounding never adds up across syncs.
      const amount = priced(total / 1e6, bps) - priced(before / 1e6, bps);
      charges.push({ day, total, amount });
      await tx
        .insert(outreachSpend)
        .values({ projectId, day, providerMicros: total })
        .onConflictDoUpdate({
          target: [outreachSpend.projectId, outreachSpend.day],
          set: { providerMicros: total },
        });
    }

    // Credit reserved by other requests is never touched.
    const otherHeld = wallet.heldMicros - project.holdMicros;
    const cost = charges.reduce((sum, c) => sum + c.amount, 0);
    const take = Math.min(cost, wallet.balanceMicros - otherHeld);
    if (take < cost) console.error(`Unpaid outreach spend: account ${accountId}, ${cost - take} micro-USD`);
    let unpaid = take;
    for (const { day, total, amount } of charges) {
      const part = Math.min(amount, unpaid);
      unpaid -= part;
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

    const balance = wallet.balanceMicros - take;
    const free = balance - otherHeld;
    const target = (usd: number) => HOLD_DAYS * priced(usd, bps);
    let budget = project.dailyBudgetUsd;
    let loweredAt = project.budgetLoweredAt;
    let left = Math.max(project.holdMicros - take, 0);
    if (budget > 0 && (!active || free < target(budget))) {
      left = Math.max(left, target(budget));
      budget = 0;
      loweredAt = now;
    }
    const recent = loweredAt !== null && now.getTime() < releaseAt(loweredAt);
    const hold = Math.min(free, recent ? Math.max(target(budget), left) : target(budget));

    await tx
      .update(wallets)
      .set({ balanceMicros: balance, heldMicros: otherHeld + hold, updatedAt: sql`now()` })
      .where(eq(wallets.accountId, accountId));
    await tx
      .update(expleeProjects)
      .set({ dailyBudgetUsd: budget, holdMicros: hold, budgetLoweredAt: loweredAt })
      .where(eq(expleeProjects.id, projectId));
  });
}

/**
 * The hard stop. Run by the cron for everyone and by the dashboard for one account.
 * shortcut: one upstream read per project; batch with the project list past a few dozen projects.
 */
export async function syncOutreach(accountId?: string, now = new Date()) {
  const rows = await db
    .select()
    .from(expleeProjects)
    .where(
      and(
        isNotNull(expleeProjects.expleeProjectId),
        ne(expleeProjects.status, "failed"),
        accountId ? eq(expleeProjects.accountId, accountId) : undefined,
      ),
    );
  if (rows.length === 0) return;
  // Without usage figures nothing is charged or released.
  const { days } = await explee<{ days: UsageDay[] }>("/autogtm/billing/usage?days=90");
  const bps = await markup();

  let failed = 0;
  for (const row of rows) {
    const upstreamId = row.expleeProjectId!;
    try {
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
      await settle(row.id, row.accountId, days, bps, now);
      const [current] = await db.select().from(expleeProjects).where(eq(expleeProjects.id, row.id));
      // Our budget is the only one allowed upstream, because only it is backed by a reservation.
      if (info?.daily_budget_usd !== current.dailyBudgetUsd) {
        await patchBudget(upstreamId, current.dailyBudgetUsd);
      }
    } catch (error) {
      failed++;
      console.error(`Outreach sync failed for project ${row.id}:`, error instanceof Error ? error.message : error);
    }
  }
  if (failed) throw new Error(`${failed} of ${rows.length} projects did not sync`);
}

export type Campaign = { id: number; name: string; status: string; dailyCapMicros: number | null };

export async function listCampaigns(project: Project): Promise<Campaign[]> {
  const bps = await markup();
  const { campaigns } = await explee<{
    campaigns: {
      id: number;
      project_id: number;
      name: string | null;
      status: string;
      daily_limit_usd: number | null;
    }[];
  }>(`/autogtm/campaigns?project_id=${Number(project.expleeProjectId)}`);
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
