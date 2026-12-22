import { waitUntil } from "@vercel/functions";
import { expireStaleHolds } from "@/server/billing/charge";
import { isInternalProvider } from "@/server/internal/config";
import { syncAllInternalInboxes } from "@/server/internal/inbox-sync";
import { runInternalSendTick } from "@/server/internal/scheduler";
import { pruneExpiredCounters } from "@/server/jobs/queue";
import { runDueJobs } from "@/server/jobs/run";
import { syncOutreach } from "@/server/outreach/service";
import { reconcile } from "@/server/reconcile";
import { safeEqual } from "@/server/safe-equal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Rejects once the deadline passes. The work itself is not cancelled. */
function within<T>(deadline: number, work: Promise<T>) {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Timed out")), Math.max(deadline - Date.now(), 0));
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

// Vercel Cron may deliver a run twice or skip one and never retries; the queue covers both.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const started = Date.now();
  const failed: string[] = [];

  await expireStaleHolds().catch((error) => {
    console.error("Expire stale holds failed:", error instanceof Error ? error.message : error);
    failed.push("holds");
  });

  if (isInternalProvider()) {
    await within(started + 25_000, syncAllInternalInboxes()).catch((error) => {
      console.error("Internal inbox sync failed:", error instanceof Error ? error.message : error);
      failed.push("inbox_sync");
    });
    await within(started + 45_000, runInternalSendTick(new Date(), 20, started + 30_000)).catch((error) => {
      console.error("Internal send tick failed:", error instanceof Error ? error.message : error);
      failed.push("internal_send");
    });
  } else {
    // Money first: charge campaign spend and stop budgets the credit no longer covers.
    const sync = syncOutreach();
    // An abandoned sync is not suspended inside a transaction; the next run repairs what it leaves.
    waitUntil(sync.catch(() => {}));
    // One provider call may take 50 s and the function has 60.
    await within(started + 35_000, sync).catch((error) => {
      console.error("Outreach sync failed:", error.message);
      failed.push("sync");
    });

    await within(started + 45_000, reconcile()).catch((error) => {
      console.error("Reconciliation failed:", error instanceof Error ? error.message : error);
      failed.push("reconcile");
    });
  }

  const ran = await runDueJobs(started + 50_000);
  await pruneExpiredCounters();
  return Response.json(failed.length ? { ran, failed } : { ran });
}
