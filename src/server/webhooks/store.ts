import "server-only";
import { db } from "@/db";
import { webhookEvents } from "@/db/schema";
import { enqueue } from "@/server/jobs/queue";

/** Stores a delivery and queues it, together and only once. Returns false for a duplicate. */
export async function storeWebhookEvent(provider: string, eventId: string, rawBody: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(webhookEvents)
      .values({ provider, eventId, rawBody })
      .onConflictDoNothing({ target: [webhookEvents.provider, webhookEvents.eventId] })
      .returning({ id: webhookEvents.id });
    if (row) {
      await enqueue("webhook.process", { id: row.id }, { dedupeKey: `webhook:${row.id}` }, tx);
    }
    return Boolean(row);
  });
}
