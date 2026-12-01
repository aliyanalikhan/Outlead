import "server-only";
import { and, desc, eq, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { priceBook } from "@/db/schema";

/** Current price list row for an action. Inside a transaction, pass it: no second pool connection. */
export async function priceOf(action: string, source: Pick<typeof db, "select"> = db) {
  const [row] = await source
    .select()
    .from(priceBook)
    .where(and(eq(priceBook.action, action), lte(priceBook.effectiveFrom, sql`now()`)))
    .orderBy(desc(priceBook.effectiveFrom))
    .limit(1);
  if (!row) throw new Error(`No price for ${action}`);
  return row;
}

/** What the customer pays for a provider charge given in credits (1 credit = $0.01). */
export const customerMicros = (credits: number, markupBps: number) =>
  Math.ceil((Math.round(credits * 10_000) * (10_000 + markupBps)) / 10_000);
