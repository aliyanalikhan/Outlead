import "server-only";
import { eq, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { jobs, requestCounters } from "@/db/schema";

// Only transaction-scoped features here: the app connects through a transaction pooler.

export type ClaimedJob = {
  id: number;
  kind: string;
  payload: unknown;
  attempts: number;
  max_attempts: number;
};

/** Adds a job. A repeated dedupeKey adds nothing. Pass `tx` to enqueue inside a transaction. */
export async function enqueue(
  kind: string,
  payload: unknown,
  options: { runAt?: Date; dedupeKey?: string } = {},
  tx: Pick<typeof db, "insert"> = db,
) {
  await tx
    .insert(jobs)
    .values({ kind, payload, runAt: options.runAt, dedupeKey: options.dedupeKey })
    .onConflictDoNothing({ target: jobs.dedupeKey });
}

// One statement, so one transaction. SKIP LOCKED hides rows another claim is taking right now;
// the lease hides claimed rows from later ticks. The lease must outlast the route's maxDuration.
export async function claimJobs(limit = 10, leaseSec = 300) {
  const result = await db.execute<ClaimedJob>(sql`
    update jobs set status = 'running', locked_until = now() + make_interval(secs => ${leaseSec}),
                    attempts = attempts + 1, updated_at = now()
    where id in (
      select id from jobs
      where (status = 'queued' and run_at <= now()) or (status = 'running' and locked_until < now())
      order by run_at
      limit ${limit}
      for update skip locked)
    returning id::int as id, kind, payload, attempts, max_attempts`);
  return result.rows;
}

export async function completeJob(id: number) {
  await db
    .update(jobs)
    .set({ status: "done", lockedUntil: null, updatedAt: sql`now()` })
    .where(eq(jobs.id, id));
}

/** Retries after min(2^attempts, 60) minutes; dead once attempts reach max_attempts. */
export async function failJob(job: ClaimedJob, error: unknown) {
  const message = (error instanceof Error ? error.message : String(error)).slice(0, 2000);
  const delayMinutes = Math.min(2 ** job.attempts, 60);
  await db
    .update(jobs)
    .set({
      ...(job.attempts >= job.max_attempts
        ? { status: "dead" }
        : { status: "queued", runAt: sql`now() + make_interval(mins => ${delayMinutes}::int)` }),
      lockedUntil: null,
      lastError: message,
      updatedAt: sql`now()`,
    })
    .where(eq(jobs.id, job.id));
}

export async function pruneExpiredCounters() {
  await db.delete(requestCounters).where(lte(requestCounters.expiresAt, sql`now()`));
}
