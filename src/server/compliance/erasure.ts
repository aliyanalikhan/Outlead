import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Honors GDPR erasure requests (lead.erased or manual) by redacting stored webhook payloads
 * referencing the lead's email or personId, without altering financial ledger history.
 */
export async function eraseLead({ email, personId }: { email?: string; personId?: string }) {
  const targets = [email?.trim(), personId?.trim()].filter((v): v is string => Boolean(v));
  if (targets.length === 0) return 0;

  let redacted = 0;
  for (const target of targets) {
    const res = await db.execute(sql`
      update webhook_events
      set raw_body = replace(raw_body, ${target}, '[ERASED]')
      where raw_body like ${`%${target}%`}
    `);
    redacted += res.rowCount ?? 0;
  }
  return redacted;
}
