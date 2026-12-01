import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

/** Counts one hit in a fixed window, atomically. False once the window already holds `max`. */
export async function hit(key: string, max: number, windowSec: number) {
  const result = await db.execute<{ count: number }>(sql`
    insert into request_counters (key, count, expires_at)
    values (${key}, 1, now() + make_interval(secs => ${windowSec}))
    on conflict (key) do update set
      count = case when request_counters.expires_at <= now() then 1 else request_counters.count + 1 end,
      expires_at = case when request_counters.expires_at <= now() then excluded.expires_at
                        else request_counters.expires_at end
    returning count`);
  return result.rows[0].count <= max;
}
