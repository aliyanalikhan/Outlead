import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { webhookEvents } from "@/db/schema";
import { completeJob, failJob, type ClaimedJob } from "./queue";

// Handlers run at-least-once and must be idempotent.
const handlers: Record<string, (payload: unknown, job: ClaimedJob) => Promise<void>> = {
  noop: async () => {},
  "webhook.process": async (payload) => {
    const { id } = payload as { id: string };
    const [event] = await db
      .select({ id: webhookEvents.id })
      .from(webhookEvents)
      .where(eq(webhookEvents.id, id));
    if (!event) throw new Error(`webhook event ${id} not found`);
    await db
      .update(webhookEvents)
      .set({ processedAt: sql`now()` })
      .where(and(eq(webhookEvents.id, id), isNull(webhookEvents.processedAt)));
  },
};

export async function runJob(job: ClaimedJob) {
  try {
    // A handler that keeps timing out never reaches failJob; stop it here.
    if (job.attempts > job.max_attempts) throw new Error("lease expired too many times");
    if (!Object.hasOwn(handlers, job.kind)) throw new Error(`unknown job kind ${job.kind}`);
    await handlers[job.kind](job.payload, job);
  } catch (error) {
    await failJob(job, error);
    return;
  }
  await completeJob(job.id);
}
