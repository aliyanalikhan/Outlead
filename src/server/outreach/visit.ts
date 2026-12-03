import "server-only";
import { Busy } from "@/server/billing/charge";
import { guardProvider } from "@/server/gateway/limits";
import { runJobsSoon } from "@/server/jobs/run";
import { projectFor, syncOutreach } from "@/server/outreach/service";
import { hit } from "@/server/rate-limit";

/** Charges new spend when a customer looks, at most once a minute per account and 4 times globally. */
export async function syncOnVisit(accountId: string) {
  if (!(await projectFor(accountId))?.expleeProjectId) return;
  if ((await hit(`outreach-sync:${accountId}`, 1, 60)) && (await hit("usage-read:visits", 4, 60))) {
    const allowed = await guardProvider(accountId).then(
      () => true,
      (e) => {
        if (e instanceof Busy) return false;
        throw e;
      },
    );
    if (allowed) {
      await syncOutreach(accountId).catch((error) => console.error("Outreach sync failed:", error.message));
      runJobsSoon();
    }
  }
}
