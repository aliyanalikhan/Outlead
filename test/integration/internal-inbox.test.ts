import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { campaignLeads, suppressionEntries } from "@/db/schema";
import { getInternalLeadWithMessages, listInternalInbox } from "@/server/internal/service";
import { addInternalSuppression } from "@/server/internal/suppression";
import { truncateAll } from "../setup/db";
import { seedAccount, seedCampaign, seedLead, seedMailbox, seedMessage } from "../setup/internal";

// Every query goes to a slow remote database.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

let accountId: string;
let campaign: Awaited<ReturnType<typeof seedCampaign>>;

beforeEach(async () => {
  await truncateAll();
  accountId = await seedAccount();
  campaign = await seedCampaign(accountId);
});

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);
const ids = async (tab: "need_reply" | "replied" | "sent", account = accountId) =>
  (await listInternalInbox(account, tab)).leads.map((l) => l.id);

/** A lead who wrote back `minutes` ago. */
const wrote = (minutes: number, values: Partial<typeof campaignLeads.$inferInsert> = {}) =>
  seedLead(campaign, { status: "replied", lastSentAt: ago(1000), repliedAt: ago(minutes), ...values });

describe("inbox tabs", () => {
  it("lists unanswered replies under Needs reply, newest reply first", async () => {
    const old = await wrote(30);
    const fresh = await wrote(10);
    await wrote(5, { answeredAt: ago(1) });
    await seedLead(campaign, { status: "contacted", lastSentAt: ago(1) });
    expect(await ids("need_reply")).toEqual([fresh.id, old.id]);
  });

  it("leaves a blocked lead out of Needs reply until the entry is deleted", async () => {
    const byEmail = await wrote(10, { email: "Ann@One.test" });
    const byDomain = await wrote(20, { email: "bo@two.test" });
    const kept = await wrote(30, { email: "cy@three.test" });
    await addInternalSuppression(accountId, "email", "ann@one.test");
    await addInternalSuppression(accountId, "domain", "two.test");
    // Another account's block changes nothing here.
    await addInternalSuppression(await seedAccount(), "email", "cy@three.test");

    expect(await listInternalInbox(accountId, "need_reply")).toMatchObject({ total: 1, leads: [{ id: kept.id }] });
    expect(await ids("sent")).toHaveLength(3);

    await db.delete(suppressionEntries).where(eq(suppressionEntries.accountId, accountId));
    expect(await ids("need_reply")).toEqual([byEmail.id, byDomain.id, kept.id]);
  });

  it("keeps a lead in Needs reply when its sending account is broken or removed", async () => {
    const broken = await seedMailbox(accountId, { status: "error" });
    const lead = await wrote(10, { assignedMailboxId: broken.id });
    const orphan = await wrote(20);
    await seedMessage(orphan, { mailboxEmail: "gone@gmail.test" });
    expect(await ids("need_reply")).toEqual([lead.id, orphan.id]);
  });

  it("lists only answered leads under Replied, newest answer first", async () => {
    const first = await wrote(5, { answeredAt: ago(4) });
    const second = await wrote(50, { answeredAt: ago(2) });
    await wrote(1);
    expect(await ids("replied")).toEqual([second.id, first.id]);
  });

  it("lists every emailed lead under Sent, newest send first", async () => {
    const bounced = await seedLead(campaign, { status: "bounced", lastSentAt: ago(30) });
    const silent = await seedLead(campaign, { status: "contacted", lastSentAt: ago(10) });
    const left = await seedLead(campaign, { status: "unsubscribed", lastSentAt: ago(20) });
    await seedLead(campaign);
    expect(await ids("sent")).toEqual([silent.id, left.id, bounced.id]);
  });
});

describe("paging and content", () => {
  it("returns 50 per page with the total", async () => {
    await db.insert(campaignLeads).values(
      Array.from({ length: 51 }, (_, i) => ({
        accountId,
        campaignId: campaign.id,
        email: `p${i}@lead.test`,
        lastSentAt: ago(i),
      })),
    );
    const first = await listInternalInbox(accountId, "sent");
    expect(first).toMatchObject({ total: 51, hasMore: true });
    expect(first.leads).toHaveLength(50);
    const second = await listInternalInbox(accountId, "sent", { offset: 50 });
    expect(second).toMatchObject({ total: 51, hasMore: false });
    expect(second.leads.map((l) => l.email)).toEqual(["p50@lead.test"]);
  });

  it("carries the body of the newest inbound message, or null", async () => {
    const talker = await wrote(10);
    await seedMessage(talker, { direction: "inbound", bodyText: "Older", sentAt: ago(20) });
    await seedMessage(talker, { direction: "inbound", bodyText: "Newest", sentAt: ago(10) });
    await seedMessage(talker, { bodyText: "Ours", sentAt: ago(1) });
    const silent = await seedLead(campaign, { status: "contacted", lastSentAt: ago(2000) });
    await seedMessage(silent);

    const { leads } = await listInternalInbox(accountId, "sent");
    expect(leads.map((l) => [l.id, l.latestReply])).toEqual([
      [talker.id, "Newest"],
      [silent.id, null],
    ]);
  });
});

describe("tenant scope", () => {
  it("never returns another account's leads or thread", async () => {
    const mine = await wrote(10, { answeredAt: ago(1) });
    const other = await seedAccount();
    for (const tab of ["need_reply", "replied", "sent"] as const) {
      expect(await listInternalInbox(other, tab)).toEqual({ leads: [], total: 0, hasMore: false });
    }
    expect(await getInternalLeadWithMessages(other, mine.id)).toBeNull();
    expect(await getInternalLeadWithMessages(accountId, mine.id)).toMatchObject({
      lead: { id: mine.id },
      campaign: { name: "Test", steps: 2 },
    });
  });
});
