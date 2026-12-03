import "server-only";
import { revalidatePath } from "next/cache";
import { ensureAccount } from "@/db/ensure-account";
import { Busy, InsufficientCredits } from "@/server/billing/charge";
import { AccountSuspended } from "@/server/billing/rebalance";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { runJobsSoon } from "@/server/jobs/run";
import { hit } from "@/server/rate-limit";
import { requireUser } from "@/server/session";
import { OutreachError } from "./service";

export type FormState = { error?: string; value?: string; ok?: boolean; warnings?: string[] };

/** Signs the caller in, rate limits, runs, and turns failures into safe messages. */
export async function runAction(
  value: string,
  task: (accountId: string) => Promise<void>,
  revalidate: string[] = ["/app/campaigns"],
): Promise<FormState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  if (!(await hit(`outreach-write:${accountId}`, 10, 60))) {
    return { value, error: "Too many requests. Please wait a minute." };
  }
  try {
    await task(accountId);
    return { value, ok: true };
  } catch (error) {
    if (error instanceof OutreachError) return { value, error: error.message };
    if (error instanceof InsufficientCredits) {
      return { value, error: "Not enough credit. Top up on the Billing page." };
    }
    if (error instanceof AccountSuspended) {
      return { value, error: "Your account is suspended. Contact support." };
    }
    if (error instanceof Busy) {
      return { value, error: "Too many requests are running. Please try again in a moment." };
    }
    if (error instanceof GatewayError || error instanceof NotFound) {
      return { value, error: error.message };
    }
    console.error("Outreach request failed:", error instanceof Error ? error.message : error);
    return { value, error: "Something went wrong. Please try again in a moment." };
  } finally {
    for (const path of revalidate) revalidatePath(path);
    runJobsSoon();
  }
}
