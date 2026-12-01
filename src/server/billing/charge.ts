import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, walletLedger, wallets } from "@/db/schema";
import { ProviderError } from "@/server/explee/client";

export { customerMicros, priceOf } from "./price";

export class InsufficientCredits extends Error {}

const release = (accountId: string, holdMicros: number) =>
  db
    .update(wallets)
    .set({ heldMicros: sql`${wallets.heldMicros} - ${holdMicros}`, updatedAt: sql`now()` })
    .where(eq(wallets.accountId, accountId));

/**
 * Hard stop: reserves the worst-case cost, runs the paid call, then takes the real cost.
 * `holdMicros` must be at least the most the call can cost.
 */
export async function withCharge<T>(
  accountId: string,
  action: string,
  holdMicros: number,
  run: () => Promise<{ result: T; costMicros: number }>,
): Promise<T> {
  // One statement, so concurrent requests cannot both spend the same credit.
  const [held] = await db
    .update(wallets)
    .set({ heldMicros: sql`${wallets.heldMicros} + ${holdMicros}`, updatedAt: sql`now()` })
    .where(
      and(
        eq(wallets.accountId, accountId),
        sql`${wallets.balanceMicros} - ${wallets.heldMicros} >= ${holdMicros}`,
        sql`exists (select 1 from ${accounts} where ${accounts.id} = ${accountId} and ${accounts.status} = 'active')`,
      ),
    )
    .returning({ accountId: wallets.accountId });
  if (!held) throw new InsufficientCredits();

  let outcome: { result: T; costMicros: number };
  try {
    outcome = await run();
  } catch (error) {
    if (error instanceof ProviderError && !error.maybeCharged) await release(accountId, holdMicros);
    // shortcut: an unclear outcome keeps the credit on hold; reconcile against provider usage.
    else console.error(`Credit held for review: account ${accountId}, ${action}, ${holdMicros}`);
    throw error;
  }

  const cost = Math.min(outcome.costMicros, holdMicros);
  if (cost < outcome.costMicros) {
    console.error(`${action} cost ${outcome.costMicros} above its hold ${holdMicros}`);
  }
  await db.transaction(async (tx) => {
    await tx
      .update(wallets)
      .set({
        heldMicros: sql`${wallets.heldMicros} - ${holdMicros}`,
        balanceMicros: sql`${wallets.balanceMicros} - ${cost}`,
        updatedAt: sql`now()`,
      })
      .where(eq(wallets.accountId, accountId));
    if (cost > 0) {
      await tx.insert(walletLedger).values({
        accountId,
        entryType: "capture",
        amountMicros: -cost,
        idempotencyKey: `usage:${crypto.randomUUID()}`,
        refType: "usage",
        refId: action,
      });
    }
  });
  return outcome.result;
}
