import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { customers, subscriptions } from "@/db/schema";

// past_due and paused do not grant access; add them here to change that rule.
// A scheduled cancel or pause changes nothing until Paddle changes the status.
const ACCESS_STATUSES = ["active", "trialing"];

export const grantsAccess = (status: string) => ACCESS_STATUSES.includes(status);

/**
 * The Paddle records of a signed-in user, matched on their verified email address.
 * Never pass an email or customer ID that came from the client.
 */
export async function billingFor(user: { email: string; emailVerified: boolean }) {
  if (!user.emailVerified) return undefined;
  const rows = await db
    .select({ customerId: customers.customerId, subscription: subscriptions })
    .from(customers)
    .leftJoin(subscriptions, eq(subscriptions.customerId, customers.customerId))
    .where(sql`lower(${customers.email}) = lower(${user.email})`)
    .orderBy(desc(subscriptions.occurredAt));
  if (rows.length === 0) return undefined;
  // Prefer the subscription that grants access, then the most recently changed one.
  const best =
    rows.find((r) => r.subscription && grantsAccess(r.subscription.status)) ??
    rows.find((r) => r.subscription) ??
    rows[0];
  const own = rows.flatMap((r) =>
    r.subscription && r.customerId === best.customerId ? [r.subscription] : [],
  );
  return {
    customerId: best.customerId,
    subscriptionIds: own.map((s) => s.subscriptionId),
    status: best.subscription?.status,
    hasAccess: Boolean(best.subscription && grantsAccess(best.subscription.status)),
  };
}
