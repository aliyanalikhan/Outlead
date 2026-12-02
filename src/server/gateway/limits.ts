import "server-only";
import { Busy } from "@/server/billing/charge";
import { hit } from "@/server/rate-limit";

// shortcut: fixed windows allow short bursts and the values are starting points; use a sliding window
// or a higher provider plan when real load shows it.
export async function guardProvider(accountId: string) {
  if (!(await hit(`provider:acct:${accountId}:m`, 30, 60))) throw new Busy();
  if (!(await hit(`provider:acct:${accountId}:h`, 600, 3600))) throw new Busy();
  if (!(await hit("provider:customers:m", 120, 60))) throw new Busy();
  if (!(await hit("provider:customers:h", 8000, 3600))) throw new Busy();
}
