import "server-only";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import { decryptSecret } from "./crypto";
import { sendingAddress, type MailboxRow } from "./mailboxes";

export type OutboundPayload = {
  to: string;
  subject: string;
  text: string;
  inReplyTo?: string | null;
  references?: string | null;
  includeUnsubscribeHeader?: boolean;
};

function createTransport(mailbox: MailboxRow) {
  const pass = decryptSecret(mailbox.appPasswordEnc);
  return nodemailer.createTransport({
    host: mailbox.smtpHost,
    port: mailbox.smtpPort,
    secure: mailbox.smtpPort === 465,
    auth: { user: mailbox.email, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

/** Verifies SMTP login credentials without sending any email. */
export async function verifyMailboxSmtp(mailbox: MailboxRow): Promise<{ ok: true } | { ok: false; error: string }> {
  const transport = createTransport(mailbox);
  try {
    await transport.verify();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "SMTP verify failed" };
  } finally {
    transport.close();
  }
}

/** Sends a plain-text cold email or reply through the given mailbox. No tracking pixels. */
export async function sendViaMailbox(
  mailbox: MailboxRow,
  payload: OutboundPayload,
): Promise<{ messageId: string }> {
  const senderEmail = sendingAddress(mailbox);
  const domain = senderEmail.split("@")[1] || "localhost";
  const generatedId = `<${randomUUID()}@${domain}>`;
  const transport = createTransport(mailbox);
  try {
    const info = await transport.sendMail({
      from: mailbox.displayName ? `"${mailbox.displayName.replace(/"/g, "")}" <${senderEmail}>` : senderEmail,
      replyTo: senderEmail,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      messageId: generatedId,
      ...(payload.inReplyTo ? { inReplyTo: payload.inReplyTo } : {}),
      ...(payload.references ? { references: payload.references } : {}),
      ...(payload.includeUnsubscribeHeader
        ? { headers: { "List-Unsubscribe": `<mailto:${senderEmail}?subject=unsubscribe>` } }
        : {}),
    });
    return { messageId: info.messageId || generatedId };
  } finally {
    transport.close();
  }
}
