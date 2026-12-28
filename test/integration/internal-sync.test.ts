import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, pool } from "@/db";
import { InsufficientCredits } from "@/server/billing/charge";
import { campaignLeads, mailboxes, outreachMessages, suppressionEntries } from "@/db/schema";
import { personalizeEmail } from "@/server/internal/ai";
import { encryptSecret } from "@/server/internal/crypto";
import { syncAllInternalInboxes } from "@/server/internal/inbox-sync";
import { sendViaMailbox } from "@/server/internal/mailer";
import { setMailboxStatus } from "@/server/internal/mailboxes";
import { sendInternalReply } from "@/server/internal/reply";
import { runInternalSendTick } from "@/server/internal/scheduler";
import { monthlyBill } from "@/server/internal/usage";
import { addInternalSuppression, suppressionHits } from "@/server/internal/suppression";
import { truncateAll } from "../setup/db";
import { seedAccount, seedCampaign, seedLead, seedMailbox, seedMessage } from "../setup/internal";

type Incoming = { uid: number; envelope: Record<string, unknown>; source: Buffer; internalDate: Date };
const imap = vi.hoisted(() => ({
  inbox: [] as Incoming[],
  fail: false,
  /** fetch throws after yielding this many messages. */
  failAfter: undefined as number | undefined,
  searched: {} as { uid?: string; since?: Date },
  options: {} as object,
}));

vi.mock("imapflow", () => ({
  ImapFlow: class {
    constructor(options: object) {
      imap.options = options;
    }
    on() {}
    async connect() {
      if (imap.fail) throw new Error("IMAP is down");
    }
    async getMailboxLock() {
      return { release() {} };
    }
    async search(query: { uid?: string; since?: Date }) {
      imap.searched = query;
      return imap.inbox.map((msg) => msg.uid);
    }
    async *fetch() {
      for (const [i, msg] of imap.inbox.entries()) {
        if (i === imap.failAfter) throw new Error("IMAP dropped");
        yield msg;
      }
    }
    async logout() {}
  },
}));
vi.mock("@/server/internal/mailer", () => ({ sendViaMailbox: vi.fn() }));
vi.mock("@/server/internal/ai", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/internal/ai")>();
  return {
    ...real,
    classifyReply: async (subject: string, body: string) => real.heuristicClassifyReply(subject, body),
    personalizeEmail: vi.fn(real.personalizeEmail),
  };
});

// Every query goes to a slow remote database.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const send = vi.mocked(sendViaMailbox);
let accountId: string;
let campaign: Awaited<ReturnType<typeof seedCampaign>>;

beforeEach(async () => {
  await truncateAll();
  process.env.MAILBOX_ENC_KEY = "ab".repeat(32);
  imap.inbox = [];
  imap.fail = false;
  imap.failAfter = undefined;
  send.mockReset();
  send.mockImplementation(async () => ({ messageId: `<${crypto.randomUUID()}@sent.test>` }));
  accountId = await seedAccount();
  campaign = await seedCampaign(accountId, [0, 3, 3]);
});

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

// Connected yesterday: the database clock may differ from the runner's.
const mailboxFor = (values: Parameters<typeof seedMailbox>[1] = {}) =>
  seedMailbox(accountId, { appPasswordEnc: encryptSecret("app-password"), createdAt: daysAgo(1), ...values });

/** A lead with step 1 sent and step 2 due. */
async function dueFollowUp(mailbox: Awaited<ReturnType<typeof mailboxFor>>) {
  const lead = await seedLead(campaign, {
    status: "contacted",
    currentStep: 1,
    lastSentAt: new Date(Date.now() - 4 * 86_400_000),
    nextSendAt: new Date(Date.now() - 60_000),
  });
  await seedMessage(lead, { mailboxId: mailbox.id, mailboxEmail: mailbox.email });
  return lead;
}

function incoming(uid: number, from: string, body: string, inReplyTo?: string): Incoming {
  return {
    uid,
    envelope: {
      from: [{ address: from }],
      subject: "Re: Quick question",
      messageId: `<in-${uid}@lead.test>`,
      inReplyTo,
      date: new Date(),
    },
    source: Buffer.from(`Subject: Re\r\n\r\n${body}`),
    internalDate: new Date(),
  };
}

const reload = async (id: string) => (await db.select().from(campaignLeads).where(eq(campaignLeads.id, id)))[0];
const box = async (id: string) => (await db.select().from(mailboxes).where(eq(mailboxes.id, id)))[0];
const messagesOf = (leadId: string) => db.select().from(outreachMessages).where(eq(outreachMessages.leadId, leadId));

it("sends nothing and refuses replies for an account with no credit", async () => {
  const mailbox = await mailboxFor();
  const lead = await dueFollowUp(mailbox);
  await pool.query("update wallets set balance_micros = 0 where account_id = $1", [accountId]);
  expect(await runInternalSendTick()).toEqual({ sent: 0, skipped: 0, errors: 0 });
  await expect(sendInternalReply(accountId, lead.id, "Hi")).rejects.toBeInstanceOf(InsufficientCredits);
});

it("bills each email sent this month at $0.02, of an account with credit", async () => {
  const mailbox = await mailboxFor();
  await dueFollowUp(mailbox);
  const before = (await monthlyBill(accountId)).sent;
  expect(await runInternalSendTick()).toMatchObject({ sent: 1 });
  const bill = await monthlyBill(accountId);
  expect(bill.sent).toBe(before + 1);
  expect(bill.micros).toBe(bill.sent * 20_000);
});

describe("scheduler", () => {
  it("stores the alias as sender and the login address beside it", async () => {
    const mailbox = await mailboxFor({ fromEmail: "hello@brand.test" });
    const lead = await seedLead(campaign);

    expect(await runInternalSendTick()).toMatchObject({ sent: 1 });

    expect(await messagesOf(lead.id)).toMatchObject([{ fromEmail: "hello@brand.test", mailboxEmail: mailbox.email }]);
    expect(await reload(lead.id)).toMatchObject({ status: "contacted", currentStep: 1, assignedMailboxId: mailbox.id });
    expect((await reload(lead.id)).nextSendAt).not.toBeNull();
  });

  it("completes a manually blocked lead and does not restart when the block is removed", async () => {
    const lead = await dueFollowUp(await mailboxFor());
    await addInternalSuppression(accountId, "email", lead.email);

    await runInternalSendTick();
    expect(await reload(lead.id)).toMatchObject({ status: "completed", nextSendAt: null });

    await db.delete(suppressionEntries);
    await runInternalSendTick();
    expect(send).not.toHaveBeenCalled();
  });

  it("labels a stopped lead by the system reason", async () => {
    await mailboxFor();
    const out = await seedLead(campaign, { email: "out@list.test" });
    const gone = await seedLead(campaign, { email: "gone@list.test" });
    await addInternalSuppression(accountId, "email", out.email, "unsubscribe");
    await addInternalSuppression(accountId, "email", gone.email, "bounce");

    await runInternalSendTick();
    await runInternalSendTick();

    expect((await reload(out.id)).status).toBe("unsubscribed");
    expect((await reload(gone.id)).status).toBe("bounced");
    expect(send).not.toHaveBeenCalled();
  });

  it("never emails a cell that is not one bare address", async () => {
    const mailbox = await mailboxFor();
    await addInternalSuppression(accountId, "domain", "rival.test");
    await addInternalSuppression(accountId, "email", "boss@solo.test");
    const cells = [
      "a@acme.test; boss@rival.test",
      "Name <boss@rival.test>",
      "x:boss@solo.test",
      "boss(a)@solo.test",
    ];
    // One campaign each: the tick claims one lead per campaign.
    const leads = [await seedLead(campaign, { email: cells[0] })];
    for (const email of cells.slice(1)) leads.push(await seedLead(await seedCampaign(accountId), { email }));

    expect(await runInternalSendTick()).toEqual({ sent: 0, skipped: 4, errors: 0 });

    expect(send).not.toHaveBeenCalled();
    for (const lead of leads) expect(await reload(lead.id)).toMatchObject({ status: "completed", nextSendAt: null });
    expect((await box(mailbox.id)).status).toBe("active");
  });

  it("sends a follow-up once when a second tick runs during the send", async () => {
    const lead = await dueFollowUp(await mailboxFor());
    let inner: Awaited<ReturnType<typeof runInternalSendTick>> | undefined;
    send.mockImplementationOnce(async () => {
      inner = await runInternalSendTick();
      return { messageId: "<follow-up@sent.test>" };
    });

    expect(await runInternalSendTick()).toMatchObject({ sent: 1 });

    expect(inner).toMatchObject({ sent: 0 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(await messagesOf(lead.id)).toHaveLength(2);
  });

  it("drops a claimed follow-up when the user writes before it is sent", async () => {
    const lead = await dueFollowUp(await mailboxFor());
    const real = await vi.importActual<typeof import("@/server/internal/ai")>("@/server/internal/ai");
    vi.mocked(personalizeEmail).mockImplementationOnce(async (input) => {
      await sendInternalReply(accountId, lead.id, "Writing myself");
      return real.personalizeEmail(input);
    });

    expect(await runInternalSendTick()).toMatchObject({ sent: 0, skipped: 1 });

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1].text).toBe("Writing myself");
  });

  it("does not re-arm the sequence when the user writes while a follow-up is being sent", async () => {
    const lead = await dueFollowUp(await mailboxFor());
    send.mockImplementationOnce(async () => {
      await sendInternalReply(accountId, lead.id, "Writing myself");
      return { messageId: "<follow-up@sent.test>" };
    });

    expect(await runInternalSendTick()).toMatchObject({ sent: 1 });

    expect(await reload(lead.id)).toMatchObject({ nextSendAt: null, currentStep: 2, status: "contacted" });
  });
});

describe("inbox sync", () => {
  it("returns an answered lead to Needs reply only for a message it had not stored", async () => {
    const mailbox = await mailboxFor();
    const lead = await seedLead(campaign, {
      status: "replied",
      currentStep: 1,
      repliedAt: new Date(Date.now() - 60_000),
      answeredAt: new Date(),
    });
    const sent = await seedMessage(lead, { mailboxId: mailbox.id });
    imap.inbox = [incoming(5, lead.email, "One more question", sent.messageId)];

    await syncAllInternalInboxes();
    expect((await reload(lead.id)).answeredAt).toBeNull();

    // A failed run re-reads the same UID range.
    await db.update(campaignLeads).set({ answeredAt: new Date() });
    await db.update(mailboxes).set({ lastImapUid: 0 });
    await syncAllInternalInboxes();
    expect((await reload(lead.id)).answeredAt).not.toBeNull();
    expect(await messagesOf(lead.id)).toHaveLength(2);
  });

  it("lists both addresses when the unsubscribe comes from another one", async () => {
    const mailbox = await mailboxFor();
    const lead = await seedLead(campaign, { status: "contacted", currentStep: 1, lastSentAt: new Date() });
    const sent = await seedMessage(lead, { mailboxId: mailbox.id });
    await addInternalSuppression(accountId, "email", lead.email);
    imap.inbox = [incoming(1, "assistant@lead.test", "Please unsubscribe us", sent.messageId)];

    await syncAllInternalInboxes();

    expect((await reload(lead.id)).status).toBe("unsubscribed");
    for (const email of [lead.email, "assistant@lead.test"]) {
      expect(await suppressionHits(accountId, email)).toMatchObject([{ value: email, reason: "unsubscribe" }]);
    }
  });

  it("does not unsubscribe a lead for the quoted opt-out line of our own email", async () => {
    await mailboxFor();
    const lead = await seedLead(campaign, { status: "contacted", currentStep: 1, lastSentAt: new Date() });
    const body = "Sounds great, Tuesday works\r\n\r\nOn Mon, 21 Dec 2026, Me wrote:\r\n> Reply unsubscribe to opt out";
    imap.inbox = [incoming(1, lead.email, body)];

    await syncAllInternalInboxes();

    const row = await reload(lead.id);
    expect(row.status).toBe("replied");
    expect(row.leadTag).not.toBe("unsubscribe");
    expect(await suppressionHits(accountId, lead.email)).toEqual([]);
    expect((await messagesOf(lead.id))[0].bodyText).toContain("opt out");
  });

  it("attaches a message without In-Reply-To to the lead that was emailed", async () => {
    await mailboxFor();
    const emailed = await seedLead(campaign, {
      email: "both@lead.test",
      status: "contacted",
      currentStep: 1,
      lastSentAt: new Date(),
    });
    const other = await seedLead(await seedCampaign(accountId), { email: "both@lead.test" });
    imap.inbox = [incoming(1, "both@lead.test", "Who is this?")];

    await syncAllInternalInboxes();

    expect((await reload(emailed.id)).status).toBe("replied");
    expect((await reload(other.id)).status).toBe("pending");
  });

  it("reads a paused mailbox and leaves it paused when the sync fails", async () => {
    const mailbox = await mailboxFor({ status: "paused" });

    expect(await syncAllInternalInboxes()).toMatchObject({ checked: 1, failed: 0 });
    expect((await box(mailbox.id)).lastSyncedAt).not.toBeNull();

    imap.fail = true;
    expect(await syncAllInternalInboxes()).toMatchObject({ checked: 1, failed: 1 });
    expect(await box(mailbox.id)).toMatchObject({ status: "paused", lastError: null });
  });

  it("moves a mailbox that fails on its first sync to the back of the queue, still paused", async () => {
    const mailbox = await mailboxFor({ status: "paused" });
    imap.fail = true;

    expect(await syncAllInternalInboxes()).toMatchObject({ checked: 1, failed: 1 });

    const row = await box(mailbox.id);
    expect(row).toMatchObject({ status: "paused", lastError: null });
    expect(row.lastSyncedAt).not.toBeNull();
    expect(imap.options).toMatchObject({ connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000 });
  });

  it("keeps its place when a run is cut off, so the next run goes further", async () => {
    const mailbox = await mailboxFor({ status: "paused" });
    const first = await seedLead(campaign, { status: "contacted", currentStep: 1, lastSentAt: new Date() });
    const second = await seedLead(campaign, { status: "contacted", currentStep: 1, lastSentAt: new Date() });
    imap.inbox = [incoming(7, first.email, "Who is\0 this?"), incoming(9, second.email, "And you?")];
    imap.failAfter = 1;

    expect(await syncAllInternalInboxes()).toMatchObject({ failed: 1 });

    expect((await reload(first.id)).status).toBe("replied");
    expect((await reload(second.id)).status).toBe("contacted");
    expect((await box(mailbox.id)).lastImapUid).toBe(7);

    imap.failAfter = undefined;
    expect(await syncAllInternalInboxes()).toMatchObject({ synced: 1, failed: 0 });
    expect((await reload(second.id)).status).toBe("replied");
    expect((await box(mailbox.id)).lastImapUid).toBe(9);
  });

  it("changes nothing for mail received before the account was first used", async () => {
    const mailbox = await mailboxFor({ createdAt: new Date() });
    const writer = await seedLead(campaign);
    const named = await seedLead(campaign);
    const notice = incoming(2, "mailer-daemon@googlemail.com", `Could not deliver to ${named.email}`);
    imap.inbox = [
      { ...incoming(1, writer.email, ""), envelope: { from: [{ address: writer.email }], subject: "unsubscribe" } },
      notice,
    ].map((msg) => ({ ...msg, internalDate: daysAgo(30) }));

    expect(await syncAllInternalInboxes()).toMatchObject({ synced: 0, bounces: 0, failed: 0 });

    for (const lead of [writer, named]) expect((await reload(lead.id)).status).toBe("pending");
    expect(await db.select().from(suppressionEntries)).toEqual([]);
    expect((await box(mailbox.id)).lastImapUid).toBe(2);
    expect(imap.searched.since?.getTime()).toBe(mailbox.createdAt.getTime() - DAY_MS);
  });

  it("still reads replies that arrived while a removed account was disconnected", async () => {
    const email = "again@gmail.test";
    const lead = await seedLead(campaign, { status: "contacted", currentStep: 1, lastSentAt: daysAgo(3) });
    await seedMessage(lead, { mailboxEmail: email, sentAt: daysAgo(3) });
    await mailboxFor({ email, createdAt: new Date() });
    imap.inbox = [{ ...incoming(1, lead.email, "Still there?"), internalDate: daysAgo(1) }];

    await syncAllInternalInboxes();

    expect((await reload(lead.id)).status).toBe("replied");
  });

  it("adds no entry for our own subject coming back or for quoted HTML", async () => {
    const mailbox = await mailboxFor();
    const lead = await seedLead(campaign, { status: "contacted", currentStep: 1, lastSentAt: new Date() });
    const subject = "Cut your unsubscribe rate";
    await seedMessage(lead, { mailboxId: mailbox.id, subject });
    const titled = (uid: number, title: string, body: string) => {
      const msg = incoming(uid, lead.email, body);
      return { ...msg, envelope: { ...msg.envelope, subject: title } };
    };
    imap.inbox = [
      titled(1, `Re: ${subject}`, "<div>Sounds great</div><blockquote>Reply unsubscribe to opt out</blockquote>"),
      titled(2, `Automatic reply: ${subject}`, "I am back on Monday"),
    ];

    expect(await syncAllInternalInboxes()).toMatchObject({ synced: 2 });

    expect(await suppressionHits(accountId, lead.email)).toEqual([]);
    expect((await reload(lead.id)).status).toBe("replied");
  });

  it("blocks an address that sends only the subject unsubscribe", async () => {
    const mailbox = await mailboxFor();
    const lead = await seedLead(campaign, { status: "contacted", currentStep: 1, lastSentAt: new Date() });
    // A sent subject that is part of the word must not eat it.
    await seedMessage(lead, { mailboxId: mailbox.id, subject: "subscribe" });
    const msg = incoming(1, lead.email, "");
    imap.inbox = [{ ...msg, envelope: { ...msg.envelope, subject: "unsubscribe" } }];

    await syncAllInternalInboxes();

    expect(await suppressionHits(accountId, lead.email)).toMatchObject([{ reason: "unsubscribe" }]);
  });
});

describe("failed sends and checks", () => {
  const smtpError = (props: object) => Object.assign(new Error("send failed"), props);
  const refusal = (response: string) =>
    smtpError({ code: "EENVELOPE", command: "RCPT TO", responseCode: Number(response.slice(0, 3)), response });

  it.each(["550 5.1.1 No such user", "550 No such user here"])(
    "stops only the lead when the recipient is refused: %s",
    async (response) => {
      const mailbox = await mailboxFor();
      const lead = await seedLead(campaign);
      send.mockRejectedValueOnce(refusal(response));

      expect(await runInternalSendTick()).toMatchObject({ sent: 0, errors: 1 });

      expect(await reload(lead.id)).toMatchObject({ status: "bounced", leadTag: "bounce", nextSendAt: null });
      expect((await box(mailbox.id)).status).toBe("active");
      expect(await db.select().from(suppressionEntries)).toEqual([]);
    },
  );

  it("retries a recipient that is refused for now", async () => {
    const mailbox = await mailboxFor();
    const lead = await seedLead(campaign);
    send.mockRejectedValueOnce(refusal("450 4.2.0 Mailbox busy"));

    await runInternalSendTick();

    expect((await reload(lead.id)).status).toBe("pending");
    expect((await box(mailbox.id)).status).toBe("active");
  });

  it.each([
    "550 5.4.5 Daily user sending limit exceeded",
    "554 5.7.1 Relay access denied",
    "550 5.1.8 Sender address rejected",
    "550 Sender rejected",
  ])("blames the account, not the lead: %s", async (response) => {
    const mailbox = await mailboxFor();
    const lead = await seedLead(campaign);
    send.mockRejectedValueOnce(refusal(response));

    await runInternalSendTick();

    expect((await reload(lead.id)).status).toBe("pending");
    expect((await box(mailbox.id)).status).toBe("error");
  });

  it("undoes a connection failure after a check that works", async () => {
    const mailbox = await mailboxFor();
    await seedLead(campaign);
    send.mockRejectedValueOnce(smtpError({ code: "ETIMEDOUT", command: "CONN", responseCode: false }));

    await runInternalSendTick();
    const failed = await box(mailbox.id);
    expect(failed.status).toBe("error");
    expect(failed.lastError).toMatch(/^Connection failed: /);

    await syncAllInternalInboxes();
    expect(await box(mailbox.id)).toMatchObject({ status: "active", lastError: null });
  });

  it("reads an account with a refused sign-in and leaves it errored", async () => {
    const mailbox = await mailboxFor();
    const lead = await seedLead(campaign);
    send.mockRejectedValueOnce(smtpError({ code: "EAUTH", command: "AUTH PLAIN", responseCode: 535 }));
    await runInternalSendTick();
    const { lastError } = await box(mailbox.id);
    imap.inbox = [incoming(1, lead.email, "Who is this?")];

    await syncAllInternalInboxes();
    expect((await reload(lead.id)).status).toBe("replied");
    expect(await box(mailbox.id)).toMatchObject({ status: "error", lastError });

    imap.fail = true;
    expect(await syncAllInternalInboxes(new Date(Date.now() + 16 * 60_000))).toMatchObject({ failed: 1 });
    expect(await box(mailbox.id)).toMatchObject({ status: "error", lastError });
  });

  it("reads an errored account at most every 15 minutes", async () => {
    await mailboxFor({ status: "error", lastError: "Bad password", lastSyncedAt: new Date(Date.now() - 60_000) });
    expect(await syncAllInternalInboxes()).toMatchObject({ checked: 0 });
    expect(await syncAllInternalInboxes(new Date(Date.now() + 15 * 60_000))).toMatchObject({ checked: 1 });
  });

  it("leaves an account paused during a send that then fails", async () => {
    const mailbox = await mailboxFor();
    await seedLead(campaign);
    send.mockImplementationOnce(async () => {
      await setMailboxStatus(accountId, mailbox.id, "paused");
      throw smtpError({ code: "ETIMEDOUT" });
    });

    await runInternalSendTick();

    expect(await box(mailbox.id)).toMatchObject({ status: "paused", lastError: null });
  });
});
