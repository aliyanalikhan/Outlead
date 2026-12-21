import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { accounts, campaignLeads, mailboxes, outreachMessages, suppressionEntries } from "@/db/schema";
import { AccountSuspended } from "@/server/billing/rebalance";
import { deleteMailbox } from "@/server/internal/mailboxes";
import { sendViaMailbox } from "@/server/internal/mailer";
import { sendInternalReply } from "@/server/internal/reply";
import { listInternalInbox, listInternalMessages } from "@/server/internal/service";
import { addInternalSuppression, suppressionHits } from "@/server/internal/suppression";
import { truncateAll } from "../setup/db";
import { seedAccount, seedCampaign, seedLead, seedMailbox, seedMessage } from "../setup/internal";

vi.mock("@/server/internal/mailer", () => ({ sendViaMailbox: vi.fn() }));

// Every query goes to a slow remote database.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const send = vi.mocked(sendViaMailbox);
let accountId: string;
let campaign: Awaited<ReturnType<typeof seedCampaign>>;

beforeEach(async () => {
  await truncateAll();
  send.mockReset();
  send.mockImplementation(async () => ({ messageId: `<${crypto.randomUUID()}@sent.test>` }));
  accountId = await seedAccount();
  campaign = await seedCampaign(accountId);
});

/** A lead emailed from `mailbox` who wrote back. */
async function repliedLead(
  mailbox: Awaited<ReturnType<typeof seedMailbox>>,
  values: Partial<typeof campaignLeads.$inferInsert> = {},
) {
  const repliedAt = new Date(Date.now() - 30_000);
  const lead = await seedLead(campaign, {
    status: "replied",
    currentStep: 1,
    lastSentAt: new Date(),
    repliedAt,
    ...values,
  });
  await seedMessage(lead, { mailboxId: mailbox.id, mailboxEmail: mailbox.email, messageId: `<first-${lead.id}@a.test>` });
  await seedMessage(lead, {
    direction: "inbound",
    messageId: `<theirs-${lead.id}@lead.test>`,
    subject: "Re: Quick question",
    sentAt: repliedAt,
  });
  return lead;
}

const reload = async (id: string) => (await db.select().from(campaignLeads).where(eq(campaignLeads.id, id)))[0];
const box = async (id: string) => (await db.select().from(mailboxes).where(eq(mailboxes.id, id)))[0];
const ids = async (tab: "need_reply" | "replied" | "sent") => (await listInternalInbox(accountId, tab)).leads.map((l) => l.id);
const sentCount = async (leadId: string) =>
  (await db.select().from(outreachMessages).where(eq(outreachMessages.leadId, leadId))).length;

/** Asserts the exact sentence and that nothing left the building. */
async function refused(leadId: string, sentence: string, account = accountId) {
  await expect(sendInternalReply(account, leadId, "Hi there")).rejects.toThrow(new Error(sentence));
  expect(send).not.toHaveBeenCalled();
}

describe("sending a reply", () => {
  it("threads from the contacting account, stores the alias and moves the lead to Replied", async () => {
    await seedMailbox(accountId);
    const mailbox = await seedMailbox(accountId, { fromEmail: "hello@brand.test" });
    const lead = await repliedLead(mailbox);
    expect(await ids("need_reply")).toEqual([lead.id]);

    await sendInternalReply(accountId, lead.id, "  Thanks\r\nTalk soon  ");

    expect(send).toHaveBeenCalledTimes(1);
    const [used, payload] = send.mock.calls[0];
    expect(used.id).toBe(mailbox.id);
    expect(payload).toMatchObject({
      to: lead.email,
      subject: "Re: Quick question",
      text: "Thanks\nTalk soon",
      inReplyTo: `<theirs-${lead.id}@lead.test>`,
      references: `<first-${lead.id}@a.test> <theirs-${lead.id}@lead.test>`,
      includeUnsubscribeHeader: false,
    });
    const messages = await listInternalMessages(accountId, lead.id);
    expect(messages.at(-1)).toMatchObject({
      direction: "outbound",
      stepNumber: null,
      fromEmail: "hello@brand.test",
      mailboxEmail: mailbox.email,
    });
    expect(await ids("need_reply")).toEqual([]);
    expect(await ids("replied")).toEqual([lead.id]);
    expect((await box(mailbox.id)).sentToday).toBe(1);
  });

  it("stops follow-ups for a silent lead without marking it answered", async () => {
    const mailbox = await seedMailbox(accountId);
    const lead = await seedLead(campaign, {
      status: "contacted",
      currentStep: 1,
      lastSentAt: new Date(),
      nextSendAt: new Date(Date.now() + 86_400_000),
    });
    await seedMessage(lead, { mailboxId: mailbox.id, mailboxEmail: mailbox.email, messageId: "<imap-x-1>" });

    await sendInternalReply(accountId, lead.id, "Following up myself");

    // The placeholder id is left out of the threading headers.
    expect(send.mock.calls[0][1]).toMatchObject({ inReplyTo: null, references: null, includeUnsubscribeHeader: true });
    expect(await reload(lead.id)).toMatchObject({ answeredAt: null, nextSendAt: null, status: "contacted" });
    expect(await ids("sent")).toEqual([lead.id]);
    expect(await ids("replied")).toEqual([]);
  });

  it("refuses another account's lead", async () => {
    const lead = await repliedLead(await seedMailbox(accountId));
    await refused(lead.id, "We couldn't find this conversation.", await seedAccount());
    await refused("not-a-guid", "We couldn't find this conversation.");
  });

  it("refuses a blank message, a never-emailed lead and an address that is not exactly one", async () => {
    const mailbox = await seedMailbox(accountId);
    const lead = await repliedLead(mailbox);
    await expect(sendInternalReply(accountId, lead.id, " \r\n ")).rejects.toThrow(new Error("Write a message first."));
    await expect(sendInternalReply(accountId, lead.id, "x".repeat(10_001))).rejects.toThrow(
      new Error("Messages can be up to 10,000 characters."),
    );
    await refused(
      (await seedLead(campaign)).id,
      "This lead hasn't been emailed yet, so there's nothing to reply to.",
    );
    await db.update(campaignLeads).set({ email: "a@b.test,c@d.test" }).where(eq(campaignLeads.id, lead.id));
    await refused(lead.id, "This lead's email address isn't valid.");
  });

  it("keeps nothing and leaves the account usable when the mail server fails", async () => {
    const mailbox = await seedMailbox(accountId);
    const lead = await repliedLead(mailbox);
    send.mockRejectedValueOnce(new Error("535 secret server text"));

    await expect(sendInternalReply(accountId, lead.id, "Hi")).rejects.toThrow(
      new Error(`Your message wasn't sent from ${mailbox.email}. Check it in Sending accounts and try again.`),
    );

    expect(await sentCount(lead.id)).toBe(2);
    expect((await box(mailbox.id)).status).toBe("active");
    expect((await reload(lead.id)).answeredAt).toBeNull();
  });

  it("refuses a removed account by its login address, and sends again once it is reconnected", async () => {
    const shared = "hello@brand.test";
    await seedMailbox(accountId, { fromEmail: shared });
    const contacting = await seedMailbox(accountId, { fromEmail: shared });
    const lead = await repliedLead(contacting);
    await deleteMailbox(accountId, contacting.id);

    await refused(lead.id, `${contacting.email} contacted this lead and was removed. Connect it again to reply.`);

    const again = await seedMailbox(accountId, { email: contacting.email, fromEmail: shared });
    await sendInternalReply(accountId, lead.id, "Back again");
    expect(send.mock.calls[0][0].id).toBe(again.id);
  });
});

const UNSUBSCRIBED = "This contact unsubscribed, so you can't reply.";
const BOUNCED = "Emails to this address bounce, so you can't reply.";
const blocked = (value: string) => `${value} is on your do-not-contact list, so you can't reply.`;
const inError = (address: string) => `We can't send from ${address} right now. Fix it, then reply.`;

describe("refusals", () => {
  it("refuses an unsubscribed lead by tag, by list entry or by an earlier message", async () => {
    const mailbox = await seedMailbox(accountId);

    await refused((await repliedLead(mailbox, { leadTag: "unsubscribe" })).id, UNSUBSCRIBED);

    const listed = await repliedLead(mailbox, { email: "out@list.test" });
    await addInternalSuppression(accountId, "email", "out@list.test", "unsubscribe");
    await refused(listed.id, UNSUBSCRIBED);

    const earlier = await seedLead(campaign, { status: "replied", leadTag: "interested" });
    await seedMessage(earlier, { mailboxId: mailbox.id });
    await seedMessage(earlier, { direction: "inbound", classification: "unsubscribe" });
    await refused(earlier.id, UNSUBSCRIBED);
  });

  it("refuses a bounced lead by status or by list entry", async () => {
    const mailbox = await seedMailbox(accountId);
    await refused((await repliedLead(mailbox, { status: "bounced" })).id, BOUNCED);
    const listed = await repliedLead(mailbox, { email: "gone@list.test" });
    await addInternalSuppression(accountId, "email", "gone@list.test", "bounce");
    await refused(listed.id, BOUNCED);
  });

  it("refuses a blocked address or domain, not a domain that only ends the same", async () => {
    const mailbox = await seedMailbox(accountId);
    await addInternalSuppression(accountId, "domain", "Acme.com ");
    await addInternalSuppression(accountId, "email", "one@other.test");
    await refused((await repliedLead(mailbox, { email: "x@acme.com" })).id, blocked("acme.com"));
    await refused((await repliedLead(mailbox, { email: "One@other.test" })).id, blocked("one@other.test"));

    await sendInternalReply(accountId, (await repliedLead(mailbox, { email: "x@notacme.com" })).id, "Hi");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("does not call a manual block an unsubscribe, and sends once it is removed", async () => {
    const lead = await repliedLead(await seedMailbox(accountId), { status: "unsubscribed" });
    await addInternalSuppression(accountId, "email", lead.email);
    await refused(lead.id, blocked(lead.email));

    await db.delete(suppressionEntries);
    await sendInternalReply(accountId, lead.id, "Hi");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("refuses an account in error", async () => {
    const mailbox = await seedMailbox(accountId, { status: "error", fromEmail: "hello@brand.test" });
    await refused((await repliedLead(mailbox)).id, inError("hello@brand.test"));
  });

  it("sends from a paused account and at the daily cap", async () => {
    const paused = await seedMailbox(accountId, { status: "paused" });
    await sendInternalReply(accountId, (await repliedLead(paused)).id, "Hi");

    const today = new Date().toISOString().slice(0, 10);
    const full = await seedMailbox(accountId, { dailyCap: 2, sentToday: 2, sentTodayDate: today });
    const lead = await seedLead(campaign, { status: "contacted", currentStep: 1, lastSentAt: new Date() });
    await seedMessage(lead, { mailboxId: full.id });
    await sendInternalReply(accountId, lead.id, "Hi");

    expect(send).toHaveBeenCalledTimes(2);
    expect((await box(full.id)).sentToday).toBe(3);
  });

  it("refuses a suspended account", async () => {
    const lead = await repliedLead(await seedMailbox(accountId));
    await db.update(accounts).set({ status: "suspended" }).where(eq(accounts.id, accountId));
    await expect(sendInternalReply(accountId, lead.id, "Hi")).rejects.toBeInstanceOf(AccountSuspended);
    expect(send).not.toHaveBeenCalled();
  });

  it("reports the unsubscribe first when several refusals apply", async () => {
    const mailbox = await seedMailbox(accountId, { status: "error" });
    const lead = await repliedLead(mailbox, { leadTag: "unsubscribe", status: "bounced" });
    await addInternalSuppression(accountId, "email", lead.email);
    await refused(lead.id, UNSUBSCRIBED);
  });

  it("upgrades a manual entry to a system reason and never back", async () => {
    for (const reason of ["unsubscribe", "bounce"] as const) {
      const email = `${reason}@acme.test`;
      await addInternalSuppression(accountId, "email", email);
      await addInternalSuppression(accountId, "email", email, reason);
      await addInternalSuppression(accountId, "email", email);
      expect(await suppressionHits(accountId, ` ${email.toUpperCase()}`)).toEqual([
        { kind: "email", value: email, reason },
      ]);
    }
  });
});
