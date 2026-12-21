import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { mailboxes } from "@/db/schema";
import { DEFAULT_MIN_SEND_GAP_MS } from "./config";
import { encryptSecret } from "./crypto";

export type MailboxRow = typeof mailboxes.$inferSelect;
export type PublicMailbox = Omit<MailboxRow, "appPasswordEnc">;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Effective daily sending cap applying automatic warmup ramp (5 -> 12 -> dailyCap). */
export function effectiveDailyCap(
  dailyCap: number,
  warmupStartedAt: Date,
  now = new Date(),
): number {
  const ageDays = Math.max(0, Math.floor((now.getTime() - warmupStartedAt.getTime()) / DAY_MS));
  const ramp = ageDays < 7 ? 5 : ageDays < 14 ? 12 : dailyCap;
  return Math.min(dailyCap, ramp);
}

/** Warmup day number (1-indexed) since `warmupStartedAt`. */
export function warmupDay(warmupStartedAt: Date, now = new Date()): number {
  return Math.max(1, Math.floor((now.getTime() - warmupStartedAt.getTime()) / DAY_MS) + 1);
}

/** Current UTC date as YYYY-MM-DD. */
export const utcDate = (now = new Date()) => now.toISOString().slice(0, 10);

/** The address recipients see: the alias when the account has one, else the login address. */
export const sendingAddress = (mailbox: Pick<MailboxRow, "email" | "fromEmail">) => mailbox.fromEmail || mailbox.email;

/** Strip encrypted credentials before returning mailbox rows to any UI or action. */
export function toPublicMailbox(row: MailboxRow): PublicMailbox {
  const { appPasswordEnc: _omitted, ...pub } = row;
  void _omitted;
  return pub;
}

export async function listMailboxes(accountId: string): Promise<PublicMailbox[]> {
  const rows = await db
    .select()
    .from(mailboxes)
    .where(eq(mailboxes.accountId, accountId))
    .orderBy(asc(mailboxes.createdAt));
  return rows.map(toPublicMailbox);
}

export async function addMailbox(
  accountId: string,
  input: {
    email: string;
    fromEmail?: string | null;
    displayName: string;
    appPassword: string;
    smtpHost?: string;
    smtpPort?: number;
    imapHost?: string;
    imapPort?: number;
    dailyCap?: number;
  },
): Promise<PublicMailbox> {
  const email = input.email.trim().toLowerCase();
  const fromEmail = input.fromEmail?.trim().toLowerCase() || null;
  const dailyCap = Math.min(100, Math.max(1, Math.floor(input.dailyCap ?? 25)));
  const cleanPassword = input.appPassword.replace(/\s+/g, "");
  const [inserted] = await db
    .insert(mailboxes)
    .values({
      accountId,
      email,
      fromEmail,
      displayName: input.displayName.trim(),
      smtpHost: input.smtpHost?.trim() || "smtp.gmail.com",
      smtpPort: input.smtpPort ?? 587,
      imapHost: input.imapHost?.trim() || "imap.gmail.com",
      imapPort: input.imapPort ?? 993,
      appPasswordEnc: encryptSecret(cleanPassword),
      dailyCap,
      status: "active",
    })
    .onConflictDoUpdate({
      target: [mailboxes.accountId, mailboxes.email],
      set: {
        fromEmail,
        displayName: input.displayName.trim(),
        smtpHost: input.smtpHost?.trim() || "smtp.gmail.com",
        smtpPort: input.smtpPort ?? 587,
        imapHost: input.imapHost?.trim() || "imap.gmail.com",
        imapPort: input.imapPort ?? 993,
        appPasswordEnc: encryptSecret(cleanPassword),
        dailyCap,
        status: "active",
        lastError: null,
      },
    })
    .returning();
  return toPublicMailbox(inserted);
}

export async function setMailboxStatus(
  accountId: string,
  mailboxId: string,
  status: "active" | "paused",
): Promise<void> {
  await db
    .update(mailboxes)
    .set({ status, ...(status === "active" ? { lastError: null } : {}) })
    .where(and(eq(mailboxes.id, mailboxId), eq(mailboxes.accountId, accountId)));
}

export async function deleteMailbox(accountId: string, mailboxId: string): Promise<void> {
  await db
    .delete(mailboxes)
    .where(and(eq(mailboxes.id, mailboxId), eq(mailboxes.accountId, accountId)));
}

/**
 * Picks the least-recently-used healthy mailbox for `accountId` that still has warmup
 * quota left today and has respected the minimum spacing gap.
 */
export async function pickReadyMailbox(
  accountId: string,
  now = new Date(),
  minGapMs = DEFAULT_MIN_SEND_GAP_MS,
): Promise<MailboxRow | null> {
  const today = utcDate(now);
  const rows = await db
    .select()
    .from(mailboxes)
    .where(and(eq(mailboxes.accountId, accountId), eq(mailboxes.status, "active")))
    .orderBy(sql`${mailboxes.lastSentAt} asc nulls first`);

  for (const row of rows) {
    const sentToday = row.sentTodayDate === today ? row.sentToday : 0;
    const cap = effectiveDailyCap(row.dailyCap, row.warmupStartedAt, now);
    if (sentToday >= cap) continue;
    if (row.lastSentAt && now.getTime() - row.lastSentAt.getTime() < minGapMs) continue;
    return row;
  }
  return null;
}

/** Atomically increments `sentToday` (resetting at UTC midnight) and records `lastSentAt`. */
export async function markMailboxSent(mailboxId: string, now = new Date()): Promise<void> {
  const today = utcDate(now);
  await db
    .update(mailboxes)
    .set({
      sentToday: sql`case when ${mailboxes.sentTodayDate} = ${today}::date then ${mailboxes.sentToday} + 1 else 1 end`,
      sentTodayDate: today,
      lastSentAt: now,
    })
    .where(eq(mailboxes.id, mailboxId));
}

/** Starts `lastError` when the server could not be reached: the next successful check undoes it. */
export const CONNECTION_FAILED = "Connection failed: ";

/** Only an active account changes, so a pause and an earlier error message both survive. */
export async function markMailboxError(mailboxId: string, message: string): Promise<void> {
  await db
    .update(mailboxes)
    .set({ status: "error", lastError: message.slice(0, 300) })
    .where(and(eq(mailboxes.id, mailboxId), eq(mailboxes.status, "active")));
}
