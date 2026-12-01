import { claimJobs, pruneExpiredCounters } from "@/server/jobs/queue";
import { runJob } from "@/server/jobs/run";
import { syncOutreach } from "@/server/outreach/service";
import { safeEqual } from "@/server/safe-equal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Vercel Cron may deliver a run twice or skip one and never retries; the queue covers both.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const stopAt = Date.now() + 45_000;
  // Money first: charge campaign spend and stop budgets the credit no longer covers.
  await syncOutreach().catch((error) => console.error("Outreach sync failed:", error.message));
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
  await pruneExpiredCounters();
  return Response.json({ ran });
}
