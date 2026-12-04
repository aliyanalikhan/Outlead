import "server-only";
import { Busy } from "@/server/billing/charge";
import { hit } from "@/server/rate-limit";

// shortcut: fixed windows allow short bursts and the values are starting points; use a sliding window
// or a higher provider plan when real load shows it.
export async function guardProvider(accountId: string) {
  const limit = async (key: string, max: number, windowSec: number) => {
    if (await hit(key, max, windowSec)) return;
    // Pages turn this into a "couldn't load" note, so without a line here it leaves no trace.
    console.error(`Provider limit reached: ${key}`);
    throw new Busy();
  };
  await limit(`provider:acct:${accountId}:m`, 150, 60);
  await limit(`provider:acct:${accountId}:h`, 3000, 3600);
  await limit("provider:customers:m", 400, 60);
  await limit("provider:customers:h", 8000, 3600);
}
