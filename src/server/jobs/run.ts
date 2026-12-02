import "server-only";
import { waitUntil } from "@vercel/functions";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, user, webhookEvents } from "@/db/schema";
import { baseURL } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { creditMessage } from "@/lib/email-templates";
import { claimJobs, completeJob, failJob, type ClaimedJob } from "./queue";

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
  "email.credit": async (payload) => {
    const { accountId, level } = payload as { accountId: string; level: number };
    const [owner] = await db
      .select({ email: user.email, name: user.name })
      .from(accounts)
      .innerJoin(user, eq(user.id, accounts.ownerUserId))
      .where(eq(accounts.id, accountId));
    if (!owner) return;
    await sendEmail(creditMessage(owner, level, `${baseURL}/app/billing`));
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

export async function runDueJobs(stopAt: number) {
  let ran = 0;
  while (Date.now() < stopAt) {
    // shortcut: a batch of slow jobs can pass maxDuration; the lease re-runs them. Claim fewer once handlers do real work.
    const batch = await claimJobs(10);
    if (batch.length === 0) break;
    for (const job of batch) {
      await runJob(job);
      ran++;
    }
  }
  return ran;
}

export function runJobsSoon() {
  waitUntil(
    runDueJobs(Date.now() + 10_000).catch((error) => {
      console.error("Background job run failed:", error instanceof Error ? error.message : error);
    }),
  );
}
