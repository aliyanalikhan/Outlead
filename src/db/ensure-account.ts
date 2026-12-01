// No "server-only" here: auth.ts imports this.
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, wallets } from "@/db/schema";

/** The user's tenant account ID, creating the account and empty wallet if missing. */
export async function ensureAccount(userId: string) {
  return db.transaction(async (tx) => {
    await tx
      .insert(accounts)
      .values({ ownerUserId: userId })
      .onConflictDoNothing({ target: accounts.ownerUserId });
    const [account] = await tx
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.ownerUserId, userId));
    await tx.insert(wallets).values({ accountId: account.id }).onConflictDoNothing();
    return account.id;
  });
}
