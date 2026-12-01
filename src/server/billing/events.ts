import "server-only";
import {
  EventName,
  type AdjustmentNotification,
  type CustomerNotification,
  type EventEntity,
  type SubscriptionNotification,
  type TransactionNotification,
} from "@paddle/paddle-node-sdk";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { customers, subscriptions, webhookEvents } from "@/db/schema";
import { applyAdjustment, creditPurchase } from "./credits";
import type { Tx } from "./rebalance";

/** A row that only holds the ID, so later data can arrive in any order. */
const ensureCustomer = (tx: Tx, customerId: string) =>
  tx
    .insert(customers)
    .values({ customerId, occurredAt: new Date(0).toISOString() })
    .onConflictDoNothing();

async function saveCustomer(tx: Tx, data: CustomerNotification, occurredAt: string) {
  const row = { email: data.email, occurredAt };
  await tx
    .insert(customers)
    .values({ customerId: data.id, ...row })
    .onConflictDoUpdate({
      target: customers.customerId,
      set: { ...row, updatedAt: sql`now()` },
      setWhere: sql`${customers.occurredAt} <= excluded.occurred_at`,
    });
}

async function saveSubscription(tx: Tx, data: SubscriptionNotification, occurredAt: string) {
  // shortcut: only the first item is mirrored; store items separately when add-ons are sold.
  const price = data.items[0]?.price;
  if (!price?.productId) throw new Error(`Subscription ${data.id} has no price`);
  const row = {
    customerId: data.customerId,
    status: data.status,
    priceId: price.id,
    productId: price.productId,
    scheduledChangeAction: data.scheduledChange?.action ?? null,
    scheduledChangeAt: data.scheduledChange?.effectiveAt ?? null,
    occurredAt,
  };
  await ensureCustomer(tx, data.customerId);
  await tx
    .insert(subscriptions)
    .values({ subscriptionId: data.id, ...row })
    .onConflictDoUpdate({
      target: subscriptions.subscriptionId,
      set: { ...row, updatedAt: sql`now()` },
      setWhere: sql`${subscriptions.occurredAt} <= excluded.occurred_at`,
    });
}

async function completeTransaction(tx: Tx, data: TransactionNotification) {
  if (data.customerId) await ensureCustomer(tx, data.customerId);
  return creditPurchase(tx, data);
}

/** Returns the account that was credited, if any. */
async function route(tx: Tx, event: EventEntity): Promise<string | void> {
  switch (event.eventType) {
    case EventName.CustomerCreated:
    case EventName.CustomerUpdated:
      return saveCustomer(tx, event.data as CustomerNotification, event.occurredAt);
    // Paddle also sends "updated" for activation, pause and past-due changes.
    case EventName.SubscriptionCreated:
    case EventName.SubscriptionUpdated:
    case EventName.SubscriptionCanceled:
      return saveSubscription(tx, event.data as SubscriptionNotification, event.occurredAt);
    case EventName.TransactionCompleted:
      return completeTransaction(tx, event.data as TransactionNotification);
    // A refund is created pending and approved later by an update.
    case EventName.AdjustmentCreated:
    case EventName.AdjustmentUpdated:
      return applyAdjustment(tx, event.data as AdjustmentNotification);
  }
}

/**
 * Applies a verified event once. The inbox row and the changes commit together, so a failure
 * leaves nothing behind and Paddle's retry starts clean. Returns the credited account's id.
 */
export async function handlePaddleEvent(event: EventEntity, rawBody: string) {
  return db.transaction(async (tx) => {
    const [fresh] = await tx
      .insert(webhookEvents)
      .values({ provider: "paddle", eventId: event.eventId, rawBody, processedAt: sql`now()` })
      .onConflictDoNothing({ target: [webhookEvents.provider, webhookEvents.eventId] })
      .returning({ id: webhookEvents.id });
    if (fresh) return route(tx, event);
  });
}
