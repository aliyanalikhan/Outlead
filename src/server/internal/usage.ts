import "server-only";
import { and, count, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import { outreachMessages } from "@/db/schema";

/** $0.02 for every email Outlead sends. Lead search, AI and inbox are included. */
export const EMAIL_PRICE_MICROS = 20_000;

/** First instant of the UTC calendar month `back` months before `now`, shifted so 0 is this month. */
export const monthStart = (now: Date, back = 0) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));

// shortcut: counted from the stored messages at today's price; store invoices once payments are collected or the price changes.
export async function monthlyBill(accountId: string, back = 0, now = new Date()) {
  const from = monthStart(now, back);
  const [{ sent }] = await db
    .select({ sent: count() })
    .from(outreachMessages)
    .where(
      and(
        eq(outreachMessages.accountId, accountId),
        eq(outreachMessages.direction, "outbound"),
        gte(outreachMessages.sentAt, from),
        lt(outreachMessages.sentAt, monthStart(now, back - 1)),
      ),
    );
  return { from, sent, micros: sent * EMAIL_PRICE_MICROS };
}
