import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  expleeProjects,
  outreachSpend,
  priceBook,
  reconciliations,
  user,
  walletLedger,
  wallets,
} from "@/db/schema";
import { priceOf } from "@/server/billing/price";
import { lockWallet, rebalance } from "@/server/billing/rebalance";
import { explee } from "@/server/explee/client";

export async function getAdminOverview() {
  const customers = await db
    .select({
      accountId: accounts.id,
      status: accounts.status,
      email: user.email,
      balanceMicros: wallets.balanceMicros,
      heldMicros: wallets.heldMicros,
      debtMicros: wallets.debtMicros,
    })
    .from(accounts)
    .innerJoin(user, eq(user.id, accounts.ownerUserId))
    .leftJoin(wallets, eq(wallets.accountId, accounts.id));

  const spendRows = await db
    .select({
      accountId: expleeProjects.accountId,
      charged: sql<string>`coalesce(sum(${outreachSpend.chargedMicros}), 0)`,
      provider: sql<string>`coalesce(sum(${outreachSpend.providerMicros}), 0)`,
    })
    .from(outreachSpend)
    .innerJoin(expleeProjects, eq(expleeProjects.id, outreachSpend.projectId))
    .groupBy(expleeProjects.accountId);

  const driftRows = await db
    .select({
      accountId: reconciliations.accountId,
      ledgerGap: reconciliations.ledgerGapMicros,
      heldGap: reconciliations.heldGapMicros,
      upstream: reconciliations.upstreamMicros,
      recorded: reconciliations.recordedMicros,
    })
    .from(reconciliations)
    .orderBy(desc(reconciliations.runDate));

  const master = await explee<{
    balance_usd?: number;
    send_status?: string;
  }>("/autogtm/billing").catch(() => null);

  const prices = await db.select().from(priceBook).orderBy(desc(priceBook.effectiveFrom));

  return {
    master,
    prices,
    customers: customers.map((c) => {
      const sp = spendRows.find((s) => s.accountId === c.accountId);
      const drift = driftRows.find((d) => d.accountId === c.accountId);
      const charged = Number(sp?.charged ?? 0);
      const provider = Number(sp?.provider ?? 0);
      const hasDrift =
        drift != null &&
        (drift.ledgerGap !== 0 || drift.heldGap !== 0 || drift.upstream !== drift.recorded);
      return {
        ...c,
        balanceMicros: c.balanceMicros ?? 0,
        heldMicros: c.heldMicros ?? 0,
        debtMicros: c.debtMicros ?? 0,
        chargedMicros: charged,
        providerMicros: provider,
        marginMicros: charged - provider,
        hasDrift,
      };
    }),
  };
}

export async function adjustCustomerCredit(
  accountId: string,
  amountMicros: number,
  reason: string,
  actorEmail: string,
) {
  if (!Number.isInteger(amountMicros) || amountMicros === 0) throw new Error("Invalid adjustment amount.");
  if (!reason.trim()) throw new Error("Reason is required.");

  await db.transaction(async (tx) => {
    const { wallet } = await lockWallet(tx, accountId);
    // Reserved credit cannot be removed: the wallet must always cover its holds.
    if (amountMicros < 0 && wallet.balanceMicros - wallet.heldMicros + amountMicros < 0) {
      const free = (wallet.balanceMicros - wallet.heldMicros) / 1_000_000;
      throw new Error(`Only $${free.toFixed(2)} is free to remove; the rest is reserved.`);
    }
    await tx
      .update(wallets)
      .set({ balanceMicros: wallet.balanceMicros + amountMicros, updatedAt: sql`now()` })
      .where(eq(wallets.accountId, accountId));
    await tx.insert(walletLedger).values({
      accountId,
      entryType: "adjustment",
      amountMicros,
      idempotencyKey: `admin:${crypto.randomUUID()}`,
      refType: "admin_adjustment",
      refId: reason.slice(0, 200),
      createdBy: actorEmail,
    });
    await rebalance(tx, accountId);
  });
}

export async function setAccountStatus(accountId: string, status: "active" | "suspended") {
  await db.transaction(async (tx) => {
    await lockWallet(tx, accountId);
    await tx.update(accounts).set({ status }).where(eq(accounts.id, accountId));
    await rebalance(tx, accountId);
  });
}

/** Adds a price row at the current provider cost; the cost never comes from the form. */
export async function updateMarkup(action: string, markupBps: number) {
  if (!Number.isInteger(markupBps) || markupBps < 0 || markupBps > 100_000) {
    throw new Error("Markup must be between 0% and 1000%.");
  }
  const { expleeUnitCostMicros } = await priceOf(action);
  await db.insert(priceBook).values({
    action,
    effectiveFrom: new Date(),
    expleeUnitCostMicros,
    markupBps,
    customerUnitPriceMicros: Math.round((expleeUnitCostMicros * (10_000 + markupBps)) / 10_000),
  });
}
