import "server-only";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, expleeProjects, walletLedger, wallets } from "@/db/schema";
import { enqueue } from "@/server/jobs/queue";
import { customerMicros, priceOf } from "./price";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Spend happens upstream between syncs, so this many days of budget stay reserved.
// shortcut: 3 days survives one missed daily cron; sync hourly (Vercel Pro) and this can drop to 2.
export const HOLD_DAYS = 3;

/** The provider refuses a daily budget between 0 and this, in its own dollars. */
export const MIN_BUDGET_USD = 10;
const sendable = (usd: number) => (usd >= MIN_BUDGET_USD ? usd : 0);

/** Customer price of upstream dollars. */
export const priced = (usd: number, markupBps: number) => customerMicros(usd * 100, markupBps);

/** Spend of a lowered budget can arrive until its UTC day is over; one hour of slack for late counters. */
export const releaseAt = (loweredAt: Date) =>
  Date.UTC(loweredAt.getUTCFullYear(), loweredAt.getUTCMonth(), loweredAt.getUTCDate() + 1, 1);

export class AccountSuspended extends Error {}

/** Locks the wallet so changes to one account happen one at a time. Always the first lock. */
export async function lockWallet(tx: Tx, accountId: string) {
  await tx.insert(wallets).values({ accountId }).onConflictDoNothing();
  const [wallet] = await tx.select().from(wallets).where(eq(wallets.accountId, accountId)).for("update");
  // Read after the lock, so a suspension committed while we waited is seen.
  const [account] = await tx.select().from(accounts).where(eq(accounts.id, accountId));
  return { wallet, active: account.status === "active" };
}

/**
 * The only place that sizes the campaign reservation: pays debt, then sets the budget in effect,
 * then the hold. It never clears budget_lowered_at; only fresh usage figures may do that.
 */
export async function rebalance(tx: Tx, accountId: string): Promise<void> {
  const { wallet, active } = await lockWallet(tx, accountId);
  const [project] = await tx
    .select()
    .from(expleeProjects)
    .where(and(eq(expleeProjects.accountId, accountId), ne(expleeProjects.status, "failed")));
  const ownHold = project?.holdMicros ?? 0;
  // Credit reserved by other requests is never touched.
  const otherHeld = wallet.heldMicros - ownHold;
  let balance = wallet.balanceMicros;
  let debt = wallet.debtMicros;
  let free = balance - otherHeld;

  const pay = Math.min(debt, free);
  if (pay > 0) {
    balance -= pay;
    debt -= pay;
    free -= pay;
    await tx.insert(walletLedger).values({
      accountId,
      entryType: "adjustment",
      amountMicros: -pay,
      idempotencyKey: `debt:${accountId}:${crypto.randomUUID()}`,
      refType: "debt",
    });
  }

  // A gated project (before its first Approve) is sized as if the customer chose 0.
  const chosen = project?.reviewGate ? 0 : (project?.chosenBudgetUsd ?? 0);
  const bps = chosen > 0 ? (await priceOf("email_send", tx)).markupBps : 0;
  // The largest whole upstream dollar the free credit covers, never above the customer's choice.
  const effective =
    active && chosen > 0 ? sendable(Math.min(chosen, Math.floor(free / (HOLD_DAYS * priced(1, bps))))) : 0;

  // The old reservation stays while the provider may still be spending at a higher budget.
  const keep =
    project &&
    (project.upstreamBudgetUsd === null ||
      project.upstreamBudgetUsd > effective ||
      project.budgetLoweredAt !== null);
  const hold = project ? Math.min(free, Math.max(HOLD_DAYS * priced(effective, bps), keep ? ownHold : 0)) : 0;

  // All three levels compare the balance, not the free credit behind the budget in effect, so an open
  // data-call hold cannot send a false warning.
  // shortcut: while a call stays unsettled (at most 24 hours), sending can be lower without an email;
  // its capture rebalances and warns if the balance really fell.
  let creditAlertLevel = wallet.creditAlertLevel;
  if (active) {
    const threshold = chosen > 0 ? 7 * priced(chosen, bps) : 10_000_000;
    const coverable = chosen > 0 ? sendable(Math.min(chosen, Math.floor(balance / (HOLD_DAYS * priced(1, bps))))) : 0;
    const level = coverable < chosen ? (coverable === 0 ? 3 : 2) : balance < threshold ? 1 : 0;
    if (level > wallet.creditAlertLevel) {
      await enqueue("email.credit", { accountId, level }, {}, tx);
    }
    creditAlertLevel = level;
  }

  // One statement: the balance >= held check fires between statements.
  await tx
    .update(wallets)
    .set({
      balanceMicros: balance,
      heldMicros: otherHeld + hold,
      debtMicros: debt,
      creditAlertLevel,
      updatedAt: sql`now()`,
    })
    .where(eq(wallets.accountId, accountId));
  if (project) {
    await tx
      .update(expleeProjects)
      .set({ dailyBudgetUsd: effective, holdMicros: hold })
      .where(eq(expleeProjects.id, project.id));
  }
}
