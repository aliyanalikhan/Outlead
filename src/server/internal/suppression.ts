import "server-only";
import { and, desc, eq, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { suppressionEntries } from "@/db/schema";
import { OutreachError } from "@/server/outreach/service";
import { normalizeDomain } from "./enrich";

type Reason = "manual" | "bounce" | "unsubscribe";

/** Every do-not-contact entry that matches this address or its domain, for this account. */
export async function suppressionHits(accountId: string, email: string) {
  const clean = email.trim().toLowerCase();
  const domain = clean.split("@")[1] ?? "";
  return db
    .select({ kind: suppressionEntries.kind, value: suppressionEntries.value, reason: suppressionEntries.reason })
    .from(suppressionEntries)
    .where(
      and(
        eq(suppressionEntries.accountId, accountId),
        or(
          and(eq(suppressionEntries.kind, "email"), eq(suppressionEntries.value, clean)),
          ...(domain ? [and(eq(suppressionEntries.kind, "domain"), eq(suppressionEntries.value, domain))] : []),
        ),
      ),
    );
}

/** A bounce or unsubscribe makes a manual entry permanent; a manual add never downgrades one. */
export async function addInternalSuppression(
  accountId: string,
  kind: "email" | "domain",
  value: string,
  reason: Reason = "manual",
) {
  const clean = value.trim().toLowerCase();
  if (!clean) return;
  const insert = db.insert(suppressionEntries).values({ accountId, kind, value: clean, reason });
  if (reason === "manual") {
    await insert.onConflictDoNothing();
    return;
  }
  await insert.onConflictDoUpdate({
    target: [suppressionEntries.accountId, suppressionEntries.kind, suppressionEntries.value],
    set: { reason },
    setWhere: eq(suppressionEntries.reason, "manual"),
  });
}

const MAX_LINES = 1000;

/** An "@" inside means an email; a leading one is how people write a domain. */
function parseEntry(line: string) {
  const text = line.toLowerCase().replace(/^@/, "");
  if (text.includes("@")) {
    return text.length <= 254 && z.email().safeParse(text).success ? { kind: "email", value: text } : null;
  }
  const domain = normalizeDomain(text);
  // Empty labels are refused: "rival.com." would be stored and never match an address.
  return domain && domain.length <= 253 && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)
    ? { kind: "domain", value: domain }
    : null;
}

/** Adds one entry per line. Invalid lines are returned; an entry already there keeps its reason. */
export async function blockEntries(accountId: string, text: string) {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) throw new OutreachError("Add at least one email or domain.");
  if (lines.length > MAX_LINES) {
    throw new OutreachError("You can add up to 1,000 lines at a time. Remove some and try again.");
  }

  const invalid: string[] = [];
  const entries = new Map<string, typeof suppressionEntries.$inferInsert>();
  for (const line of lines) {
    const entry = parseEntry(line);
    if (entry) entries.set(`${entry.kind}:${entry.value}`, { accountId, ...entry, reason: "manual" });
    else invalid.push(line);
  }

  const added = entries.size
    ? (
        await db
          .insert(suppressionEntries)
          .values([...entries.values()])
          .onConflictDoNothing()
          .returning({ id: suppressionEntries.id })
      ).length
    : 0;
  return { added, already: lines.length - invalid.length - added, invalid };
}

export async function listBlocked(accountId: string, offset = 0, limit = 50) {
  const mine = eq(suppressionEntries.accountId, accountId);
  const [entries, total] = await Promise.all([
    db
      .select()
      .from(suppressionEntries)
      .where(mine)
      .orderBy(desc(suppressionEntries.createdAt), desc(suppressionEntries.id))
      .limit(limit)
      .offset(offset),
    db.$count(suppressionEntries, mine),
  ]);
  return { entries, total, hasMore: offset + entries.length < total };
}

/** Only hand-added entries come off; bounces and unsubscribes are permanent. No lead is touched. */
export async function removeBlocked(accountId: string, id: string) {
  if (!z.guid().safeParse(id).success) return false;
  const removed = await db
    .delete(suppressionEntries)
    .where(
      and(
        eq(suppressionEntries.id, id),
        eq(suppressionEntries.accountId, accountId),
        eq(suppressionEntries.reason, "manual"),
      ),
    )
    .returning({ id: suppressionEntries.id });
  return removed.length > 0;
}
