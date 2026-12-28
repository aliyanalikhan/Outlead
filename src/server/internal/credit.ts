import "server-only";
import { eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { wallets } from "@/db/schema";

/** SQL form of "this wallet has unreserved credit". */
export const walletHasCredit = gt(wallets.balanceMicros, wallets.heldMicros);

export const NO_CREDIT = "Not enough credit. Top up on the Billing page.";

// shortcut: any positive balance unlocks the engine and nothing is charged for it; add per-use charging once it has prices.
export async function hasCredit(accountId: string): Promise<boolean> {
  const [wallet] = await db.select().from(wallets).where(eq(wallets.accountId, accountId));
  return !!wallet && wallet.balanceMicros > wallet.heldMicros;
}
