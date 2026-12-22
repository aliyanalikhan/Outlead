import "server-only";
import { and, asc, eq, isNull, like, lte, ne, or, sql } from "drizzle-orm";
import { ImapFlow, type FetchMessageObject } from "imapflow";
import { db } from "@/db";
import { campaignLeads, mailboxes, outreachMessages } from "@/db/schema";
import { classifyReply } from "./ai";
import { decryptSecret } from "./crypto";
import { CONNECTION_FAILED, markMailboxError, type MailboxRow } from "./mailboxes";
import { addInternalSuppression } from "./suppression";

const BOUNCE_SENDERS = /(mailer-daemon|postmaster|mail delivery subsystem|delivery status)/i;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const DAY_MS = 24 * 60 * 60 * 1000;
// An errored account is still listened to, but a wrong password is not tried on every tick.
const ERRORED_RETRY_MS = 15 * 60 * 1000;

/** Detects whether an incoming message is a delivery failure (bounce/NDR). */
export function isBounceMessage(fromEmail: string, subject: string): boolean {
  return (
    BOUNCE_SENDERS.test(fromEmail) ||
    /delivery status notification|undeliverable|mail delivery failed|returned mail/i.test(subject)
  );
}

/** Extracts candidate recipient addresses from a bounce body, excluding our own mailbox. */
export function extractBouncedEmail(text: string, ownEmail: string): string | null {
  const own = ownEmail.toLowerCase();
  const matches = text.match(EMAIL_RE) ?? [];
  for (const m of matches) {
    const clean = m.toLowerCase();
    if (clean === own) continue;
    if (BOUNCE_SENDERS.test(clean)) continue;
    return clean;
  }
  return null;
}

/** Removes quoted history from HTML. One pass with a depth count: the input is attacker controlled. */
function dropBlockquotes(html: string): string {
  let depth = 0;
  return html
    .split(/(<\/?blockquote(?=[\s/>])[^<>]*>)/i)
    .map((part, i) => {
      // split() puts the captured tags at the odd positions.
      if (i % 2) {
        depth = part[1] === "/" ? Math.max(0, depth - 1) : depth + 1;
        // The ">" line tells stripQuoted this reply marks its quotes, so text below "wrote:" stays.
        return part[1] === "/" ? "\n" : "\n>\n";
      }
      return depth ? "" : part;
    })
    .join("");
}

// The name must end here, so "<pat.smith@example.test>" is not taken for a paragraph.
const BLOCK_TAG = /<\/?(?:br|p|div|li|tr|hr|h[1-6]|ul|ol|table|blockquote)(?=[\s/>])[^<>]*>/gi;

/** Best-effort plain-text body extraction from a raw RFC822 message buffer. `ownWordsOnly` drops quoted HTML. */
export function extractPlainText(raw: string, ownWordsOnly = false): string {
  const sepIdx = raw.indexOf("\r\n\r\n");
  const body = sepIdx >= 0 ? raw.slice(sepIdx + 4) : raw;
  const plainMatch = /Content-Type:\s*text\/plain[\s\S]*?\r\n\r\n([\s\S]*?)(?:\r\n--|$)/i.exec(body);
  const candidate = plainMatch ? plainMatch[1] : body;
  // Soft line breaks first: a tag can be split across them.
  const joined = candidate.replace(/=\r\n/g, "");
  return (ownWordsOnly ? dropBlockquotes(joined) : joined)
    .replace(BLOCK_TAG, "\n")
    // A tag, not a typed "< 5k", which would swallow the next ">" quote marker.
    .replace(/<(?![\s=])[^<>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s+\n/g, "\n")
    .replace(/\n /g, "\n")
    // Postgres refuses NUL in text, so one such message would fail on every run.
    .replaceAll("\0", "")
    .trim()
    .slice(0, 8000);
}

function imapClient(mailbox: MailboxRow) {
  const client = new ImapFlow({
    host: mailbox.imapHost,
    port: mailbox.imapPort,
    secure: mailbox.imapPort === 993,
    auth: { user: mailbox.email, pass: decryptSecret(mailbox.appPasswordEnc) },
    logger: false,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  // The pending command rejects by itself; an "error" event nobody hears would take the process down.
  client.on("error", () => {});
  return client;
}

const OUTLOOK_QUOTE = /^(?:-{2,} ?Original Message|_{10,}$|From:[^\n]*\n(?:Sent|Date):)/m;
// "On ... wrote:", wrapped at most once. Bounded: the text is attacker controlled.
const ATTRIBUTION = /^On [^\n]{0,200}?(?:\n(?!On )[^\n]{0,200}?)??wrote:[ \t]*$/m;
const QUOTED_LINE = /^[ \t]*>.*/gm;

/** The sender's own words: a reply without the history it quotes. */
export function stripQuoted(text: string): string {
  const cut = text.search(OUTLOOK_QUOTE);
  const head = cut < 0 ? text : text.slice(0, cut);
  const unquoted = head.replace(QUOTED_LINE, "");
  // With ">" quoting they may type below or between the quotes, so only those lines go.
  if (unquoted !== head) return unquoted.replace(ATTRIBUTION, "").trim();
  const attribution = head.search(ATTRIBUTION);
  return (attribution < 0 ? head : head.slice(0, attribution)).trim();
}

/** Verifies IMAP login credentials without modifying any messages. */
export async function verifyMailboxImap(mailbox: MailboxRow): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = imapClient(mailbox);
  try {
    await client.connect();
    await client.logout();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "IMAP verify failed" };
  }
}

/**
 * When this account started being used: it was connected, or first sent from if it was removed
 * and connected again (which gives it a new createdAt).
 */
async function usedSince(mailbox: MailboxRow): Promise<Date> {
  const [first] = await db
    .select({ sentAt: outreachMessages.sentAt })
    .from(outreachMessages)
    .where(
      and(
        eq(outreachMessages.accountId, mailbox.accountId),
        eq(outreachMessages.direction, "outbound"),
        eq(sql`coalesce(${outreachMessages.mailboxEmail}, ${outreachMessages.fromEmail})`, mailbox.email),
      ),
    )
    .orderBy(asc(outreachMessages.sentAt))
    .limit(1);
  return first && first.sentAt < mailbox.createdAt ? first.sentAt : mailbox.createdAt;
}

/** Applies one incoming message to its lead. Throws when it could not be recorded. */
async function handleMessage(
  mailbox: MailboxRow,
  msg: FetchMessageObject,
  cutoff: Date,
  now: Date,
): Promise<"reply" | "bounce" | null> {
  if (msg.internalDate && new Date(msg.internalDate) < cutoff) return null;

  const env = msg.envelope;
  const fromEmail = env?.from?.[0]?.address?.toLowerCase() ?? "";
  const subject = (env?.subject ?? "").replaceAll("\0", "");
  const messageId = env?.messageId || `<imap-${mailbox.id}-${msg.uid}>`;
  const inReplyTo = env?.inReplyTo ?? null;
  const rawSource = msg.source ? msg.source.toString("utf8") : "";
  const bodyText = extractPlainText(rawSource);

  if (isBounceMessage(fromEmail, subject)) {
    const failedAddr = extractBouncedEmail(bodyText, mailbox.email);
    if (!failedAddr) return null;
    await db
      .update(campaignLeads)
      .set({ status: "bounced", leadTag: "bounce", nextSendAt: null })
      .where(and(eq(campaignLeads.accountId, mailbox.accountId), eq(campaignLeads.email, failedAddr)));
    await addInternalSuppression(mailbox.accountId, "email", failedAddr, "bounce");
    return "bounce";
  }

  if (!fromEmail || fromEmail === mailbox.email.toLowerCase()) return null;

  // Match lead by In-Reply-To message id first, then by sender email.
  let lead = null;
  if (inReplyTo) {
    const [refMsg] = await db
      .select({ leadId: outreachMessages.leadId })
      .from(outreachMessages)
      .where(and(eq(outreachMessages.accountId, mailbox.accountId), eq(outreachMessages.messageId, inReplyTo)))
      .limit(1);
    if (refMsg) {
      const [found] = await db
        .select()
        .from(campaignLeads)
        .where(eq(campaignLeads.id, refMsg.leadId))
        .limit(1);
      lead = found ?? null;
    }
  }
  if (!lead) {
    const [found] = await db
      .select()
      .from(campaignLeads)
      .where(and(eq(campaignLeads.accountId, mailbox.accountId), eq(campaignLeads.email, fromEmail)))
      .orderBy(sql`${campaignLeads.lastSentAt} desc nulls last`)
      .limit(1);
    lead = found ?? null;
  }
  if (!lead) return null;

  // Only their own words may block them: not the history they quote, nor our subject coming back.
  const sent = await db
    .select({ subject: outreachMessages.subject })
    .from(outreachMessages)
    .where(
      and(
        eq(outreachMessages.accountId, mailbox.accountId),
        eq(outreachMessages.direction, "outbound"),
        eq(outreachMessages.toEmail, lead.email),
      ),
    )
    .orderBy(sql`length(${outreachMessages.subject}) desc`);
  // "unsubscribe" alone is what the List-Unsubscribe link sends, so nothing is removed from it.
  const ownSubject =
    subject.trim().toLowerCase() === "unsubscribe"
      ? subject
      : sent.reduce((rest, message) => rest.replaceAll(message.subject, ""), subject);
  const classification = await classifyReply(ownSubject, stripQuoted(extractPlainText(rawSource, true)));
  const isUnsub = classification.tag === "unsubscribe";
  const parsedDate = env?.date ? new Date(env.date) : now;
  const msgDate = Number.isNaN(parsedDate.getTime()) ? now : parsedDate;

  // One transaction: the message is never stored without the lead reflecting it.
  await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(outreachMessages)
      .values({
        accountId: mailbox.accountId,
        campaignId: lead.campaignId,
        leadId: lead.id,
        mailboxId: mailbox.id,
        direction: "inbound",
        messageId,
        inReplyTo,
        fromEmail,
        toEmail: mailbox.email,
        subject,
        bodyText,
        classification: classification.tag,
        classificationReason: classification.reason,
        sentAt: msgDate,
      })
      .onConflictDoNothing({ target: outreachMessages.messageId })
      .returning({ id: outreachMessages.id });

    await tx
      .update(campaignLeads)
      .set({
        status: isUnsub ? "unsubscribed" : "replied",
        leadTag: classification.tag,
        classificationReason: classification.reason,
        repliedAt: msgDate,
        nextSendAt: null,
        // Only a message not seen before needs a new answer: a failed run re-reads the same UIDs.
        ...(inserted ? { answeredAt: null } : {}),
      })
      .where(eq(campaignLeads.id, lead.id));
  });

  if (isUnsub) {
    // They may write from another address than the one we email: block both.
    for (const address of new Set([fromEmail, lead.email.toLowerCase()])) {
      await addInternalSuppression(mailbox.accountId, "email", address, "unsubscribe");
    }
  }
  return "reply";
}

/** Polls one mailbox for new replies/bounces since `lastImapUid`. */
export async function syncMailboxInbox(mailbox: MailboxRow, now = new Date()): Promise<{ synced: number; bounces: number }> {
  const client = imapClient(mailbox);

  let synced = 0;
  let bounces = 0;

  try {
    const cutoff = await usedSince(mailbox);
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      // One day early: the server compares dates only, in its own time zone.
      const found = await client.search(
        { uid: `${mailbox.lastImapUid + 1}:*`, since: new Date(cutoff.getTime() - DAY_MS) },
        { uid: true },
      );
      // A failed search must not pass for an empty inbox.
      if (!found) throw new Error("Mailbox search failed");
      // "n:*" also matches the newest message when its UID is below n.
      const firstUid = found.find((uid) => uid > mailbox.lastImapUid);
      if (firstUid !== undefined) {
        for await (const msg of client.fetch(
          `${firstUid}:*`,
          { uid: true, envelope: true, source: true, internalDate: true },
          { uid: true },
        )) {
          if (msg.uid <= mailbox.lastImapUid) continue;
          const result = await handleMessage(mailbox, msg, cutoff, now);
          // Saved per message: a run that is cut off goes further next time. A throw keeps the failed one.
          await db.update(mailboxes).set({ lastImapUid: msg.uid }).where(eq(mailboxes.id, mailbox.id));
          if (result === "reply") synced++;
          if (result === "bounce") bounces++;
        }
      }
    } finally {
      lock.release();
    }
    await client.logout();

    // A check that works undoes a connection failure, not a refused sign-in or sending limit. Paused stays paused.
    await db
      .update(mailboxes)
      .set({
        lastSyncedAt: now,
        lastError: null,
        status: sql`case when ${mailboxes.status} = 'error' then 'active' else ${mailboxes.status} end`,
      })
      .where(
        and(
          eq(mailboxes.id, mailbox.id),
          or(ne(mailboxes.status, "error"), like(mailboxes.lastError, `${CONNECTION_FAILED}%`)),
        ),
      );
    return { synced, bounces };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "IMAP sync failed";
    await markMailboxError(mailbox.id, CONNECTION_FAILED + msg);
    throw err;
  }
}

const SYNC_BATCH = 5;

/** Polls every mailbox: replies and opt-outs still arrive at a paused or errored account. */
export async function syncAllInternalInboxes(now = new Date()): Promise<{
  checked: number;
  synced: number;
  bounces: number;
  failed: number;
}> {
  const rows = await db
    .select()
    .from(mailboxes)
    .where(
      or(
        ne(mailboxes.status, "error"),
        isNull(mailboxes.lastSyncedAt),
        lte(mailboxes.lastSyncedAt, new Date(now.getTime() - ERRORED_RETRY_MS)),
      ),
    )
    .orderBy(sql`${mailboxes.lastSyncedAt} asc nulls first`);

  let synced = 0;
  let bounces = 0;
  let failed = 0;

  // A few at a time: one by one, a run reaches only about 10 mailboxes before its time is up.
  for (let i = 0; i < rows.length; i += SYNC_BATCH) {
    const results = await Promise.allSettled(
      rows.slice(i, i + SYNC_BATCH).map(async (row) => {
        // Before connecting, so a mailbox that fails or hangs still goes to the back of the queue.
        await db.update(mailboxes).set({ lastSyncedAt: now }).where(eq(mailboxes.id, row.id));
        return syncMailboxInbox(row, now);
      }),
    );
    for (const r of results) {
      if (r.status === "fulfilled") {
        synced += r.value.synced;
        bounces += r.value.bounces;
      } else failed++;
    }
  }
  return { checked: rows.length, synced, bounces, failed };
}
