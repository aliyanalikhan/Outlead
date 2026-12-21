import "server-only";
import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { suppressionEntries } from "@/db/schema";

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
