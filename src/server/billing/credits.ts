import "server-only";
import type { AdjustmentNotification, TransactionNotification } from "@paddle/paddle-node-sdk";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { PACKS } from "@/content/pricing";
import { accounts, creditReturns, expleeProjects, walletLedger, wallets, webhookEvents } from "@/db/schema";
import { lockWallet, rebalance, type Tx } from "./rebalance";

const REF = "paddle_transaction";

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

/** Grants the credit for a completed purchase, once per transaction. Returns the account credited. */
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
    paidMinor: Number(data.details?.totals?.total ?? 0) - Number(data.details?.totals?.tax ?? 0),
  });
  // Same transaction: debt and the campaign reservation take the credit before a search can.
  await rebalance(tx, account.id);
  return account.id;
}

const REMOVAL_ACTIONS = new Set(["refund", "chargeback", "chargeback_warning"]);
const REVERSE_ACTIONS = new Set(["chargeback_reverse", "chargeback_warning_reverse"]);

/** Takes credit back for approved refunds and chargebacks, and restores reversed chargebacks. */
export async function applyAdjustment(tx: Tx, data: AdjustmentNotification) {
  const action: string = data.action;
  if (data.status !== "approved") return;
  if (!REMOVAL_ACTIONS.has(action) && !REVERSE_ACTIONS.has(action)) return;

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
    // shortcut: sequential scan, index it if the inbox grows
    const [processed] = await tx
      .select({ id: webhookEvents.id })
      .from(webhookEvents)
      .where(
        and(
          eq(webhookEvents.provider, "paddle"),
          sql`(${webhookEvents.rawBody}::jsonb)->>'event_type' = 'transaction.completed'`,
          sql`(${webhookEvents.rawBody}::jsonb)->'data'->>'id' = ${data.transactionId}`,
        ),
      )
      .limit(1);
    if (processed) return;
    throw new Error(`Adjustment ${data.id}: purchase ${data.transactionId} is not recorded yet`);
  }

  const { wallet } = await lockWallet(tx, topup.accountId);
  const [done] = await tx
    .select({ id: creditReturns.adjustmentId })
    .from(creditReturns)
    .where(eq(creditReturns.adjustmentId, data.id));
  if (done) return topup.accountId;

  const txReturns = await tx
    .select()
    .from(creditReturns)
    .where(eq(creditReturns.transactionId, data.transactionId));
  const sumActions = (rows: typeof txReturns, actions: string[]) =>
    rows.filter((r) => actions.includes(r.action)).reduce((s, r) => s + r.amountMicros, 0);

  if (REVERSE_ACTIONS.has(action)) {
    const hasDispute = txReturns.some((r) => r.action === "chargeback" || r.action === "chargeback_warning");
    if (!hasDispute) throw new Error(`Adjustment ${data.id}: no chargeback recorded to reverse`);

    const disputeRemoved = sumActions(txReturns, ["chargeback", "chargeback_warning"]);
    const restored = sumActions(txReturns, ["chargeback_reverse", "chargeback_warning_reverse"]);
    const hasUnreversedChargeback =
      txReturns.some((r) => r.action === "chargeback") &&
      !txReturns.some((r) => r.action === "chargeback_reverse");

    // shortcut: a reversal restores everything the chargeback took, even if only part were reversed; split by amount if Paddle ever does that.
    const amount =
      action === "chargeback_warning_reverse" && hasUnreversedChargeback
        ? 0
        : Math.max(0, disputeRemoved - restored);
    const cancel = Math.min(amount, wallet.debtMicros);
    const creditBack = amount - cancel;

    if (cancel > 0) {
      await tx
        .update(wallets)
        .set({ debtMicros: wallet.debtMicros - cancel, updatedAt: sql`now()` })
        .where(eq(wallets.accountId, topup.accountId));
    }
    if (creditBack > 0) {
      await post(tx, {
        accountId: topup.accountId,
        entryType: "chargeback",
        amountMicros: creditBack,
        idempotencyKey: `paddle:adjustment:${data.id}`,
        refType: REF,
        refId: data.transactionId,
        createdBy: "paddle",
      });
    }
    await tx.insert(creditReturns).values({
      adjustmentId: data.id,
      accountId: topup.accountId,
      transactionId: data.transactionId,
      action,
      amountMicros: amount,
      debtMicros: -cancel,
    });
    await rebalance(tx, topup.accountId);
    return topup.accountId;
  }

  const paid = BigInt(topup.paidMinor ?? 0);
  const subtotal = BigInt(data.totals?.subtotal ?? 0);
  const share = paid > BigInt(0) ? Number((BigInt(topup.amountMicros) * subtotal) / paid) : topup.amountMicros;

  const removed = sumActions(txReturns, ["refund", "chargeback", "chargeback_warning"]);
  const restored = sumActions(txReturns, ["chargeback_reverse", "chargeback_warning_reverse"]);
  const outstanding = Math.max(0, topup.amountMicros - (removed - restored));

  // shortcut: no per-purchase spend ledger, every top-up of the account is summed; revisit if accounts reach hundreds of purchases.
  const accountTopups = await tx
    .select()
    .from(walletLedger)
    .where(and(eq(walletLedger.accountId, topup.accountId), eq(walletLedger.entryType, "topup")))
    .orderBy(asc(walletLedger.id));
  const laterTopups = accountTopups.filter((t) => t.id > topup.id);
  const laterReturns = laterTopups.length
    ? await tx
      .select()
      .from(creditReturns)
      .where(
        inArray(
          creditReturns.transactionId,
          laterTopups.map((t) => t.refId).filter((id): id is string => Boolean(id)),
        ),
      )
    : [];
  const laterOutstanding = laterTopups.reduce((sum, t) => {
    const rows = laterReturns.filter((r) => r.transactionId === t.refId);
    const rem = sumActions(rows, ["refund", "chargeback", "chargeback_warning"]);
    const res = sumActions(rows, ["chargeback_reverse", "chargeback_warning_reverse"]);
    return sum + Math.max(0, t.amountMicros - (rem - res));
  }, 0);
  const unspent = Math.max(0, Math.min(outstanding, wallet.balanceMicros - laterOutstanding));

  let returned: number;
  let target: number;
  if (action === "refund") {
    returned = Math.min(share, outstanding);
    target = returned;
  } else if (action === "chargeback_warning") {
    returned = Math.min(share, outstanding);
    target = Math.max(returned, unspent);
  } else {
    const warned =
      sumActions(txReturns, ["chargeback_warning"]) - sumActions(txReturns, ["chargeback_warning_reverse"]);
    returned = Math.max(0, Math.min(share - warned, outstanding));
    target = Math.max(returned, unspent);
  }

  const [{ projectHold }] = await tx
    .select({ projectHold: sql<string>`coalesce(sum(${expleeProjects.holdMicros}), 0)` })
    .from(expleeProjects)
    .where(eq(expleeProjects.accountId, topup.accountId));
  const projHold = Number(projectHold);
  const otherHeld = wallet.heldMicros - projHold;
  const spendable = wallet.balanceMicros - otherHeld;
  const take = Math.min(target, spendable);
  const debtAdded = Math.max(0, returned - take);

  const newBalance = wallet.balanceMicros - take;
  const newProjHold = Math.min(projHold, Math.max(0, newBalance - otherHeld));
  const newHeld = otherHeld + newProjHold;

  await tx
    .update(wallets)
    .set({
      balanceMicros: newBalance,
      heldMicros: newHeld,
      debtMicros: wallet.debtMicros + debtAdded,
      updatedAt: sql`now()`,
    })
    .where(eq(wallets.accountId, topup.accountId));

  if (newProjHold < projHold) {
    await tx
      .update(expleeProjects)
      .set({ holdMicros: newProjHold })
      .where(and(eq(expleeProjects.accountId, topup.accountId), sql`${expleeProjects.holdMicros} > 0`));
  }

  if (take > 0) {
    await tx.insert(walletLedger).values({
      accountId: topup.accountId,
      entryType: action === "refund" ? "refund" : "chargeback",
      amountMicros: -take,
      idempotencyKey: `paddle:adjustment:${data.id}`,
      refType: REF,
      refId: data.transactionId,
      createdBy: "paddle",
    });
  }

  if (action === "chargeback" || action === "chargeback_warning") {
    await tx.update(accounts).set({ status: "suspended" }).where(eq(accounts.id, topup.accountId));
  }

  await tx.insert(creditReturns).values({
    adjustmentId: data.id,
    accountId: topup.accountId,
    transactionId: data.transactionId,
    action,
    amountMicros: take + debtAdded,
    debtMicros: debtAdded,
  });

  await rebalance(tx, topup.accountId);
  return topup.accountId;
}
