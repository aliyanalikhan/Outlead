import "server-only";
import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { holds, walletLedger, wallets } from "@/db/schema";
import { ProviderError } from "@/server/explee/client";
import { AccountSuspended, lockWallet, rebalance } from "./rebalance";

export { customerMicros, priceOf } from "./price";

export class InsufficientCredits extends Error { }
export class Busy extends Error { }

const MAX_OPEN_HOLDS = 3;
const OPEN_WINDOW_MS = 2 * 60 * 1000;
const STALE_HOLD_MS = 24 * 60 * 60 * 1000;

async function releaseHold(accountId: string, holdId: string, holdMicros: number) {
  await db.transaction(async (tx) => {
    await lockWallet(tx, accountId);
    const [changed] = await tx
      .update(holds)
      .set({ status: "released", settledAt: sql`now()` })
      .where(and(eq(holds.id, holdId), eq(holds.status, "open")))
      .returning({ id: holds.id });
    if (!changed) return;
    await tx
      .update(wallets)
      .set({ heldMicros: sql`${wallets.heldMicros} - ${holdMicros}`, updatedAt: sql`now()` })
      .where(eq(wallets.accountId, accountId));
    await rebalance(tx, accountId);
  });
}

/**
 * Hard stop: reserves the worst-case cost in a durable hold row, runs the paid call, then captures or releases.
 * `holdMicros` must be at least the most the call can cost.
 */
export async function withCharge<T>(
  accountId: string,
  action: string,
  holdMicros: number,
  run: () => Promise<{ result: T; costMicros: number; providerMicros: number }>,
): Promise<T> {
  const holdId = await db.transaction(async (tx) => {
    const { wallet, active } = await lockWallet(tx, accountId);
    if (!active) throw new AccountSuspended();
    if (wallet.balanceMicros - wallet.heldMicros < holdMicros) throw new InsufficientCredits();

    const cutoff = new Date(Date.now() - OPEN_WINDOW_MS);
    const [{ count }] = await tx
      .select({ count: sql<string>`count(*)` })
      .from(holds)
      .where(and(eq(holds.accountId, accountId), eq(holds.status, "open"), sql`${holds.createdAt} >= ${cutoff}`));
    if (Number(count) >= MAX_OPEN_HOLDS) throw new Busy();

    const [created] = await tx
      .insert(holds)
      .values({ accountId, action, amountMicros: holdMicros, status: "open" })
      .returning({ id: holds.id });
    await tx
      .update(wallets)
      .set({ heldMicros: sql`${wallets.heldMicros} + ${holdMicros}`, updatedAt: sql`now()` })
      .where(eq(wallets.accountId, accountId));
    return created.id;
  });

  let outcome: { result: T; costMicros: number; providerMicros: number };
  try {
    outcome = await run();
  } catch (error) {
    if (error instanceof ProviderError && !error.maybeCharged) {
      await releaseHold(accountId, holdId, holdMicros);
    } else {
      console.error(`Credit held for review: account ${accountId}, ${action}, ${holdMicros}, hold ${holdId}`);
    }
    throw error;
  }

  const captured = Math.min(outcome.costMicros, holdMicros);
  const absorbed = Math.max(0, outcome.costMicros - holdMicros);
  if (absorbed > 0) {
    console.error(`${action} cost ${outcome.costMicros} above its hold ${holdMicros}`);
  }

  await db.transaction(async (tx) => {
    await lockWallet(tx, accountId);
    const [matched] = await tx
      .update(holds)
      .set({
        status: captured > 0 ? "captured" : "released",
        capturedMicros: captured,
        providerMicros: outcome.providerMicros,
        absorbedMicros: absorbed,
        settledAt: sql`now()`,
      })
      .where(and(eq(holds.id, holdId), eq(holds.status, "open")))
      .returning({ id: holds.id });

    if (!matched) {
      await tx
        .update(holds)
        .set({ providerMicros: outcome.providerMicros, absorbedMicros: outcome.costMicros })
        .where(eq(holds.id, holdId));
      return;
    }

    await tx
      .update(wallets)
      .set({
        heldMicros: sql`${wallets.heldMicros} - ${holdMicros}`,
        balanceMicros: sql`${wallets.balanceMicros} - ${captured}`,
        updatedAt: sql`now()`,
      })
      .where(eq(wallets.accountId, accountId));

    if (captured > 0) {
      await tx.insert(walletLedger).values({
        accountId,
        entryType: "capture",
        amountMicros: -captured,
        idempotencyKey: `hold:${holdId}`,
        refType: "usage",
        refId: action,
      });
    }
    await rebalance(tx, accountId);
  });

  return outcome.result;
}

/** Releases open holds older than 24 hours so stuck calls cannot lock credit forever. */
export async function expireStaleHolds(now = new Date()) {
  const cutoff = new Date(now.getTime() - STALE_HOLD_MS);
  const stale = await db
    .select({ id: holds.id, accountId: holds.accountId, amountMicros: holds.amountMicros })
    .from(holds)
    .where(and(eq(holds.status, "open"), lt(holds.createdAt, cutoff)));

  let expired = 0;
  for (const row of stale) {
    await db.transaction(async (tx) => {
      await lockWallet(tx, row.accountId);
      const [changed] = await tx
        .update(holds)
        .set({ status: "expired", settledAt: now })
        .where(and(eq(holds.id, row.id), eq(holds.status, "open")))
        .returning({ id: holds.id });
      if (!changed) return;
      await tx
        .update(wallets)
        .set({ heldMicros: sql`${wallets.heldMicros} - ${row.amountMicros}`, updatedAt: sql`now()` })
        .where(eq(wallets.accountId, row.accountId));
      await rebalance(tx, row.accountId);
      expired++;
    });
  }
  return expired;
}
