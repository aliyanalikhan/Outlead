import "server-only";
import type { AdjustmentNotification, TransactionNotification } from "@paddle/paddle-node-sdk";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { PACKS } from "@/content/pricing";
import { db } from "@/db";
import { accounts, walletLedger, wallets } from "@/db/schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const REF = "paddle_transaction";

/** Locks the wallet so changes to one account happen one at a time. */
async function lockWallet(tx: Tx, accountId: string) {
  await tx.insert(wallets).values({ accountId }).onConflictDoNothing();
  const [wallet] = await tx.select().from(wallets).where(eq(wallets.accountId, accountId)).for("update");
  return wallet;
}

/** Writes the ledger row and moves the balance with it. A repeated key changes nothing. */
async function post(tx: Tx, entry: typeof walletLedger.$inferInsert) {
  const [added] = await tx
    .insert(walletLedger)
    .values(entry)
    .onConflictDoNothing({ target: walletLedger.idempotencyKey })
    .returning({ id: walletLedger.id });
  if (!added) return;
  await tx
    .update(wallets)
    .set({ balanceMicros: sql`${wallets.balanceMicros} + ${entry.amountMicros}`, updatedAt: sql`now()` })
    .where(eq(wallets.accountId, entry.accountId));
}

/** Grants the credit for a completed purchase, once per transaction. */
export async function creditPurchase(tx: Tx, data: TransactionNotification) {
  // Only prices listed in our own code grant credit.
  const micros = data.items.reduce((sum, item) => {
    const pack = PACKS.find((p) => p.priceId === item.price?.id);
    return sum + (pack ? pack.creditMicros * item.quantity : 0);
  }, 0);
  if (!micros) return;

  // Set by our checkout. A buyer who edits it can only give their own purchase away.
  const accountId = z.uuid().safeParse((data.customData as { accountId?: unknown } | null)?.accountId);
  const [account] = accountId.success
    ? await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, accountId.data))
    : [];
  // Failing keeps a paid but unmatched purchase visible in Paddle, where it can be replayed.
  if (!account) throw new Error(`Transaction ${data.id} bought credits but names no known account`);

  await lockWallet(tx, account.id);
  await post(tx, {
    accountId: account.id,
    entryType: "topup",
    amountMicros: micros,
    idempotencyKey: `paddle:topup:${data.id}`,
    refType: REF,
    refId: data.id,
    createdBy: "paddle",
    paidMinor: Number(data.details?.totals?.total ?? 0),
  });
}

/** Takes credit back for approved refunds and chargebacks, and restores reversed chargebacks. */
export async function applyAdjustment(tx: Tx, data: AdjustmentNotification) {
  const action: string = data.action;
  if (data.status !== "approved") return;
  if (!["refund", "chargeback", "chargeback_reverse"].includes(action)) return;

  const [topup] = await tx
    .select()
    .from(walletLedger)
    .where(
      and(
        eq(walletLedger.refType, REF),
        eq(walletLedger.refId, data.transactionId),
        eq(walletLedger.entryType, "topup"),
      ),
    );
  if (!topup) {
    if (data.subscriptionId) return; // a subscription payment never granted credit
    throw new Error(`Adjustment ${data.id}: purchase ${data.transactionId} is not recorded yet`);
  }

  const wallet = await lockWallet(tx, topup.accountId);
  const key = `paddle:adjustment:${data.id}`;
  const [done] = await tx.select().from(walletLedger).where(eq(walletLedger.idempotencyKey, key));
  if (done) return;

  const [{ left }] = await tx
    .select({ left: sql<string>`sum(${walletLedger.amountMicros})` })
    .from(walletLedger)
    .where(and(eq(walletLedger.refType, REF), eq(walletLedger.refId, data.transactionId)));
  const remaining = Number(left);
  // The same share of the credit as the share of the payment returned. Whole micro-USD only.
  const paid = BigInt(topup.paidMinor ?? 0);
  const returned = BigInt(data.totals?.total ?? 0);
  const share =
    paid > BigInt(0) ? Number((BigInt(topup.amountMicros) * returned) / paid) : topup.amountMicros;

  let amount: number;
  if (action === "chargeback_reverse") {
    const removed = topup.amountMicros - remaining;
    if (removed <= 0) throw new Error(`Adjustment ${data.id}: no chargeback recorded to reverse`);
    amount = Math.min(share, removed);
  } else {
    const wanted = Math.min(share, remaining);
    const take = Math.min(wanted, wallet.balanceMicros - wallet.heldMicros);
    // shortcut: credit already spent is only logged; track it as a debt before campaigns can spend.
    if (take < wanted) {
      console.error(`Adjustment ${data.id}: ${wanted - take} micro-USD already spent, account ${topup.accountId}`);
    }
    amount = -take;
  }
  if (amount === 0) return;
  await post(tx, {
    accountId: topup.accountId,
    entryType: action === "refund" ? "refund" : "chargeback",
    amountMicros: amount,
    idempotencyKey: key,
    refType: REF,
    refId: data.transactionId,
    createdBy: "paddle",
  });
}
