import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, campaignLeads, mailboxes, outreachMessages } from "@/db/schema";
import { InsufficientCredits } from "@/server/billing/charge";
import { AccountSuspended } from "@/server/billing/rebalance";
import { hasCredit } from "./credit";
import { OutreachError } from "@/server/outreach/service";
import { isOneAddress } from "./enrich";
import { markMailboxSent, sendingAddress, type MailboxRow } from "./mailboxes";
import { sendViaMailbox } from "./mailer";
import { getInternalLeadWithMessages } from "./service";
import { suppressionHits } from "./suppression";

type Lead = typeof campaignLeads.$inferSelect;
type Message = typeof outreachMessages.$inferSelect;
type RefusalKind = "unsubscribed" | "bounced" | "blocked" | "not_emailed" | "account_removed" | "account_error";
type ReplyState =
  | { refusal: { kind: RefusalKind; message: string }; mailbox: null; from: null }
  | { refusal: null; mailbox: MailboxRow; from: string };

const refuse = (kind: RefusalKind, message: string): ReplyState => ({
  refusal: { kind, message },
  mailbox: null,
  from: null,
});

/**
 * Whether this lead can be messaged now, and from which connected account. `messages` is oldest first.
 * The first refusal that applies wins.
 */
export async function getReplyState(accountId: string, lead: Lead, messages: Message[]): Promise<ReplyState> {
  const hits = await suppressionHits(accountId, lead.email);
  // status "unsubscribed" alone proves nothing: manual blocks used to set it too.
  if (
    lead.leadTag === "unsubscribe" ||
    hits.some((h) => h.reason === "unsubscribe") ||
    messages.some((m) => m.direction === "inbound" && m.classification === "unsubscribe")
  ) {
    return refuse("unsubscribed", "This contact unsubscribed, so you can't reply.");
  }
  if (lead.status === "bounced" || hits.some((h) => h.reason === "bounce")) {
    return refuse("bounced", "Emails to this address bounce, so you can't reply.");
  }
  // Only manual entries are left.
  if (hits.length > 0) {
    return refuse("blocked", `${hits[0].value} is on your do-not-contact list, so you can't reply.`);
  }

  // The latest outbound message names the contacting account; assignedMailboxId can differ after rotation.
  const last = messages.findLast((m) => m.direction === "outbound");
  if (!last) return refuse("not_emailed", "This lead hasn't been emailed yet, so there's nothing to reply to.");

  // Matched by id or login address, never by alias: several accounts can share one.
  const login = last.mailboxEmail ?? last.fromEmail;
  const own = await db.select().from(mailboxes).where(eq(mailboxes.accountId, accountId));
  const mailbox = own.find((m) => m.id === last.mailboxId) ?? own.find((m) => m.email === login);
  if (!mailbox) {
    return refuse("account_removed", `${login} contacted this lead and was removed. Connect it again to reply.`);
  }
  // A paused account may still reply; only a broken one refuses.
  if (mailbox.status === "error") {
    return refuse("account_error", `We can't send from ${sendingAddress(mailbox)} right now. Fix it, then reply.`);
  }
  return { refusal: null, mailbox, from: sendingAddress(mailbox) };
}

/** Sends one message the user wrote to a lead, in the existing thread. */
export async function sendInternalReply(accountId: string, leadId: string, body: string, now = new Date()) {
  const [account] = await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId));
  if (account?.status !== "active") throw new AccountSuspended();
  if (!(await hasCredit(accountId))) throw new InsufficientCredits();

  const text = body.replace(/\r\n/g, "\n").trim();
  if (!text) throw new OutreachError("Write a message first.");
  if (text.length > 10_000) throw new OutreachError("Messages can be up to 10,000 characters.");

  const found = z.guid().safeParse(leadId).success ? await getInternalLeadWithMessages(accountId, leadId) : null;
  if (!found) throw new OutreachError("We couldn't find this conversation.");
  const { lead, messages } = found;

  const { refusal, mailbox, from } = await getReplyState(accountId, lead, messages);
  if (refusal) throw new OutreachError(refusal.message);
  // Lead addresses are third-party data: exactly one, so it cannot add recipients.
  if (!isOneAddress(lead.email)) throw new OutreachError("This lead's email address isn't valid.");

  const latest = messages[messages.length - 1];
  // "<imap-…>" ids are our own placeholders for mail that arrived without one.
  const ids = messages.map((m) => m.messageId).filter((id) => !id.startsWith("<imap-"));
  const inReplyTo = ids.at(-1) ?? null;
  const references = ids.join(" ") || null;
  const subject = /^re:/i.test(latest.subject) ? latest.subject : `Re: ${latest.subject}`;

  let messageId: string;
  try {
    ({ messageId } = await sendViaMailbox(mailbox, {
      to: lead.email,
      subject,
      text,
      inReplyTo,
      references,
      includeUnsubscribeHeader: !messages.some((m) => m.direction === "inbound"),
    }));
  } catch (error) {
    // The mailbox is not marked as errored: that would hide the composer and lose the draft.
    console.error("Manual reply failed:", error instanceof Error ? error.message : error);
    throw new OutreachError(`Your message wasn't sent from ${from}. Check it in Sending accounts and try again.`);
  }

  await db.transaction(async (tx) => {
    await tx.insert(outreachMessages).values({
      accountId,
      campaignId: lead.campaignId,
      leadId: lead.id,
      mailboxId: mailbox.id,
      mailboxEmail: mailbox.email,
      direction: "outbound",
      messageId,
      inReplyTo,
      referencesHeader: references,
      fromEmail: from,
      toEmail: lead.email,
      subject,
      bodyText: text,
      sentAt: now,
    });
    // A manual message stops the scheduled follow-ups.
    await tx.update(campaignLeads).set({ lastSentAt: now, nextSendAt: null }).where(eq(campaignLeads.id, lead.id));
    // Only if the lead wrote back, and nothing newer arrived while sending.
    if (lead.repliedAt) {
      await tx
        .update(campaignLeads)
        .set({ answeredAt: now })
        .where(and(eq(campaignLeads.id, lead.id), eq(campaignLeads.repliedAt, lead.repliedAt)));
    }
  });
  await markMailboxSent(mailbox.id, now);
}
