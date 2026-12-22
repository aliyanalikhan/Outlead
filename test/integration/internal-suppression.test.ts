import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { accounts, campaignLeads, mailboxes, suppressionEntries } from "@/db/schema";
import { blockEntriesAction, removeBlockedAction, setMailboxCapAction } from "@/server/internal/actions";
import { sendViaMailbox } from "@/server/internal/mailer";
import { runInternalSendTick } from "@/server/internal/scheduler";
import { addInternalSuppression, blockEntries, listBlocked, removeBlocked } from "@/server/internal/suppression";
import { truncateAll } from "../setup/db";
import { seedAccount, seedCampaign, seedLead, seedMailbox } from "../setup/internal";

const session = vi.hoisted(() => ({ userId: "" }));

vi.mock("@/server/session", () => ({ requireUser: async () => ({ id: session.userId }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/internal/mailer", () => ({ sendViaMailbox: vi.fn(), verifyMailboxSmtp: vi.fn() }));

// Every query goes to a slow remote database.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

let accountId: string;

beforeEach(async () => {
  await truncateAll();
  accountId = await seedAccount();
  const [account] = await db.select().from(accounts).where(eq(accounts.id, accountId));
  session.userId = account.ownerUserId;
});

const rows = () => db.select().from(suppressionEntries);
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

describe("blockEntries", () => {
  it("detects emails and domains and hands back the invalid lines", async () => {
    const result = await blockEntries(
      accountId,
      "Bob@Example.com\r\nhttps://www.Competitor.com/pricing\n\n  @competitor.com  \nlocalhost\na@b\nnot an email\nrival.com.\n",
    );

    expect(result).toEqual({
      added: 2,
      already: 1,
      invalid: ["localhost", "a@b", "not an email", "rival.com."],
    });
    expect((await rows()).map((r) => `${r.kind}:${r.value}:${r.reason}`).sort()).toEqual([
      "domain:competitor.com:manual",
      "email:bob@example.com:manual",
    ]);
  });

  it("saves nothing for blank input or more than 1,000 lines", async () => {
    await expect(blockEntries(accountId, " \n\n ")).rejects.toThrow("Add at least one email or domain.");
    const many = Array.from({ length: 1001 }, (_, i) => `d${i}.test`).join("\n");
    await expect(blockEntries(accountId, many)).rejects.toThrow("You can add up to 1,000 lines at a time.");
    expect(await rows()).toHaveLength(0);
  });

  it("keeps one row for a value added twice, also at the same moment", async () => {
    expect(await blockEntries(accountId, "a.test\nA.test")).toMatchObject({ added: 1, already: 1 });
    expect(await blockEntries(accountId, "a.test")).toMatchObject({ added: 0, already: 1 });

    await Promise.all([blockEntries(accountId, "x@y.test"), blockEntries(accountId, "x@y.test")]);
    expect(await rows()).toHaveLength(2);
  });

  it("ends permanent when a manual add races an unsubscribe", async () => {
    await Promise.all([
      blockEntries(accountId, "x@y.test"),
      addInternalSuppression(accountId, "email", "x@y.test", "unsubscribe"),
    ]);
    expect(await rows()).toMatchObject([{ reason: "unsubscribe" }]);
  });
});

describe("list and remove", () => {
  it("lists only this account's entries, newest first, 50 per page", async () => {
    await blockEntries(accountId, Array.from({ length: 50 }, (_, i) => `d${i}.test`).join("\n"));
    await blockEntries(accountId, "newest.test");
    await blockEntries(await seedAccount(), "theirs.test");

    const first = await listBlocked(accountId);
    expect(first).toMatchObject({ total: 51, hasMore: true });
    expect(first.entries).toHaveLength(50);
    expect(first.entries[0].value).toBe("newest.test");

    const second = await listBlocked(accountId, 50);
    expect(second).toMatchObject({ total: 51, hasMore: false });
    expect(second.entries).toHaveLength(1);
  });

  it("removes only the account's own manual entry", async () => {
    const other = await seedAccount();
    await blockEntries(accountId, "mine.test");
    await blockEntries(other, "theirs.test");
    await addInternalSuppression(accountId, "email", "out@list.test", "unsubscribe");
    await addInternalSuppression(accountId, "email", "gone@list.test", "bounce");
    const all = await rows();
    const id = (value: string) => all.find((r) => r.value === value)!.id;

    for (const target of [id("out@list.test"), id("gone@list.test"), id("theirs.test"), "not-an-id"]) {
      expect(await removeBlocked(accountId, target)).toBe(false);
    }
    expect(await rows()).toHaveLength(4);

    expect(await removeBlocked(accountId, id("mine.test"))).toBe(true);
    expect(await rows()).toHaveLength(3);
  });

  it("does not restart a stopped sequence when the block is removed", async () => {
    const campaign = await seedCampaign(accountId);
    await seedMailbox(accountId);
    const lead = await seedLead(campaign, {
      status: "contacted",
      currentStep: 1,
      nextSendAt: new Date(Date.now() - 60_000),
    });
    await blockEntries(accountId, lead.email);
    await runInternalSendTick();

    const [entry] = await rows();
    expect(await removeBlocked(accountId, entry.id)).toBe(true);
    await runInternalSendTick();

    expect(sendViaMailbox).not.toHaveBeenCalled();
    const [after] = await db.select().from(campaignLeads).where(eq(campaignLeads.id, lead.id));
    expect(after).toMatchObject({ status: "completed", nextSendAt: null });
  });
});

describe("actions", () => {
  it("reports what was added, keeps invalid lines and refuses a failed removal", async () => {
    expect(await blockEntriesAction({}, form({ entries: "a.test\nnope" }))).toEqual({
      status: "Added 1.",
      error: "1 line(s) aren't an email or domain. Fix them and try again.",
      rest: "nope",
    });
    expect(await blockEntriesAction({}, form({ entries: "a.test" }))).toEqual({
      status: "1 already on the list.",
      rest: "",
    });
    expect(await blockEntriesAction({}, form({ entries: " " }))).toEqual({ error: "Add at least one email or domain." });

    expect(await removeBlockedAction({}, form({ id: "not-an-id" }))).toEqual({
      error: "We couldn't remove this entry. Please try again in a moment.",
    });
    const [entry] = await rows();
    expect(await removeBlockedAction({}, form({ id: entry.id }))).toEqual({});
  });
});

describe("setMailboxCapAction", () => {
  const capOf = async (id: string) => (await db.select().from(mailboxes).where(eq(mailboxes.id, id)))[0].dailyCap;

  it("changes the cap of the user's own mailbox, within 1 to 100", async () => {
    const mailbox = await seedMailbox(accountId);

    expect(await setMailboxCapAction({}, form({ mailboxId: mailbox.id, dailyCap: "40" }))).toEqual({ ok: "Saved." });
    expect(await capOf(mailbox.id)).toBe(40);

    expect(await setMailboxCapAction({}, form({ mailboxId: mailbox.id, dailyCap: "101" }))).toHaveProperty("error");
    expect(await setMailboxCapAction({}, form({ mailboxId: mailbox.id, dailyCap: "2.5" }))).toHaveProperty("error");
    expect(await capOf(mailbox.id)).toBe(40);
  });

  it("never changes another account's mailbox", async () => {
    const other = await seedMailbox(await seedAccount());

    expect(await setMailboxCapAction({}, form({ mailboxId: other.id, dailyCap: "90" }))).toEqual({
      error: "Mailbox not found.",
    });
    expect(await capOf(other.id)).toBe(25);
  });
});
