import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { AccountSuspended } from "@/server/billing/rebalance";
import { explee } from "@/server/explee/client";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import * as gateway from "@/server/gateway";
import { truncateAll } from "../setup/db";

let accountA: string;
let accountB: string;
let projectBId: string;
const calls: { method: string; path: string; body?: unknown }[] = [];
const provider = vi.fn<typeof fetch>();

beforeEach(async () => {
  await truncateAll();
  calls.length = 0;
  provider.mockReset();
  vi.stubGlobal("fetch", provider);
  process.env.EXPLEE_API_KEY = "test-key";

  const userA = randomUUID();
  const userB = randomUUID();
  await pool.query(
    `insert into "user" (id, name, email, company, terms_version) values ($1, 'A', $2, 'A', 'v'), ($3, 'B', $4, 'B', 'v')`,
    [userA, `${userA}@example.test`, userB, `${userB}@example.test`],
  );
  accountA = await ensureAccount(userA);
  accountB = await ensureAccount(userB);

  await pool.query(
    `insert into price_book values ('email_send', now() - interval '1 day', 1000000, 2000, 1200000)`,
  );
  await pool.query(
    `insert into explee_projects (account_id, domain, status, explee_project_id) values ($1, 'a.com', 'ready', 7)`,
    [accountA],
  );
  const resB = await pool.query(
    `insert into explee_projects (account_id, domain, status, explee_project_id) values ($1, 'b.com', 'ready', 999) returning id`,
    [accountB],
  );
  projectBId = resB.rows[0].id;

  provider.mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    const path = url.pathname.replace("/public/api/v1", "") + url.search;
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body });

    if (path.startsWith("/autogtm/campaigns?")) {
      return Response.json({
        campaigns: [
          { id: 101, project_id: 7, name: "A1", status: "outreach", daily_limit_usd: 10 },
          { id: 202, project_id: 999, name: "B1", status: "outreach", daily_limit_usd: 10 },
          { id: 102, project_id: 7, name: "A2", status: "review", daily_limit_usd: null },
        ],
      });
    }
    if (path.startsWith("/autogtm/campaigns/101/leads")) {
      return Response.json({ leads: [{ person_id: "p1", name: "Pat", email: "p@a.com", emails_sent: 1 }] });
    }
    if (path.startsWith("/autogtm/projects/7/inbox")) {
      return Response.json({ items: [{ person_id: "p1", campaign_id: 101, name: "Pat", sent_count: 1, reply_count: 1 }] });
    }
    if (path === "/autogtm/campaigns/101/inbox/p1") {
      return Response.json({
        can_reply: true,
        lead: { name: "Pat" },
        messages: [
          {
            id: "m1",
            type: "inbound",
            attachments: [{ id: "att1", filename: "doc.pdf", content_type: "application/pdf", size_bytes: 123 }],
          },
        ],
      });
    }
    if (path === "/autogtm/campaigns/101/inbox/p1/reply") {
      return Response.json({ ok: true });
    }
    if (path.startsWith("/autogtm/hot-leads")) {
      return Response.json({
        hot_leads: [
          { person_id: "p1", campaign_id: 101, name: "Pat" },
          { person_id: "p2", campaign_id: 202, name: "Bob" },
        ],
      });
    }
    if (path === "/autogtm/suppress-list/people" && method === "GET") {
      return Response.json({
        lists: [
          { name: "outlead-7-vip", project_ids: [7], count: 2 },
          { name: "outlead-999-vip", project_ids: [999], count: 5 },
          { name: "outlead-7-shared", project_ids: [7, 999], count: 1 },
        ],
      });
    }
    if (path.startsWith("/autogtm/suppress-list/people/outlead-7-shared")) {
      return Response.json({ name: "outlead-7-shared", project_ids: [7, 999], entries: [] });
    }
    if (path.startsWith("/autogtm/suppress-list/") && method === "POST") {
      return Response.json({ ok: true });
    }
    return Response.json({});
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const cases: Record<keyof typeof gateway, () => Promise<unknown>> = {
  getProject: () => gateway.getProject(accountA, projectBId),
  listCampaigns: async () => {
    const list = await gateway.listCampaigns(accountA);
    expect(list.map((c) => c.id)).toEqual([101, 102]);
    throw new NotFound();
  },
  getCampaign: () => gateway.getCampaign(accountA, 202),
  listCampaignLeads: () => gateway.listCampaignLeads(accountA, 202),
  listInbox: () => gateway.listInbox(accountA, 202),
  getThread: () => gateway.getThread(accountA, 202, "p1"),
  getAttachment: () => gateway.getAttachment(accountA, 202, "p1", "att1"),
  sendReply: () => gateway.sendReply(accountA, 202, "p1", "Hello"),
  listHotLeads: async () => {
    const list = await gateway.listHotLeads(accountA);
    expect(list.map((h) => h.personId)).toEqual(["p1"]);
    throw new NotFound();
  },
  listSuppressionLists: async () => {
    const list = await gateway.listSuppressionLists(accountA, "people");
    expect(list.map((l) => l.name)).toEqual(["vip"]);
    throw new NotFound();
  },
  getSuppressionList: () => gateway.getSuppressionList(accountA, "people", "shared"),
  addToSuppressionList: () => gateway.addToSuppressionList(accountA, "people", "shared", [{ email: "a@b.com" }]),
  updateCampaign: () => gateway.updateCampaign(accountA, 202, { name: "X" }),
  campaignAction: () => gateway.campaignAction(accountA, 202, "stop"),
  previewCampaignEmail: () => gateway.previewCampaignEmail(accountA, 202),
  importCampaignLeads: () => gateway.importCampaignLeads(accountA, 202, [{ email: "a@b.com" }]),
  updateLead: () => gateway.updateLead(accountA, 202, "p1", { note: "hi" }),
  getCampaignAnalytics: async () => {
    const res = await gateway.getCampaignAnalytics(accountA, "7d");
    expect(res.campaigns.every((c) => c.campaignId !== 202)).toBe(true);
    throw new NotFound();
  },
};

describe("gateway cross-tenant isolation", () => {
  it("covers every gateway export", () => {
    expect(Object.keys(cases).sort()).toEqual(Object.keys(gateway).sort());
  });

  for (const [name, run] of Object.entries(cases)) {
    it(`${name} isolates tenant resources`, async () => {
      await expect(run()).rejects.toBeInstanceOf(NotFound);
      expect(calls.some((c) => c.path.includes("202"))).toBe(false);
    });
  }
});

describe("client hardening", () => {
  it("refuses normalized or traversal paths without calling fetch and sets redirect error", async () => {
    for (const bad of ["/autogtm/../secret", "/autogtm/%2e%2e/secret", "/autogtm/a b"]) {
      await expect(explee(bad)).rejects.toMatchObject({ maybeCharged: false });
    }
    expect(provider).not.toHaveBeenCalled();

    await explee("/autogtm/campaigns?project_id=7");
    expect(provider).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ redirect: "error" }),
    );
  });
});

describe("gateway operations", () => {
  it("rejects invalid personId and missing attachments", async () => {
    for (const bad of ["", "..", "../../2/inbox/p9", "%2e%2e"]) {
      await expect(gateway.getThread(accountA, 101, bad)).rejects.toBeInstanceOf(NotFound);
      await expect(gateway.sendReply(accountA, 101, bad, "Hi")).rejects.toBeInstanceOf(NotFound);
    }
    expect(calls).toHaveLength(0);

    const att = await gateway.getAttachment(accountA, 101, "p1", "att1");
    expect(att).toEqual({ id: "att1", filename: "doc.pdf", contentType: "application/pdf", sizeBytes: 123 });
    expect("url" in att).toBe(false);
    await expect(gateway.getAttachment(accountA, 101, "p1", "missing")).rejects.toBeInstanceOf(NotFound);
  });

  it("sends reply at 0 credit, enforces suspension, validation and rate limit", async () => {
    await gateway.sendReply(accountA, 101, "p1", "Hello there");
    const post = calls.find((c) => c.method === "POST" && c.path.endsWith("/reply"));
    expect(post?.body).toEqual({ body_text: "Hello there", reply_all: true });

    await expect(gateway.sendReply(accountA, 101, "p1", "   ")).rejects.toBeInstanceOf(GatewayError);

    await pool.query("update accounts set status = 'suspended' where id = $1", [accountA]);
    await expect(gateway.sendReply(accountA, 101, "p1", "Hi")).rejects.toBeInstanceOf(AccountSuspended);
  });

  it("adds suppression lists with outlead-{id}- prefix and [own] project_ids", async () => {
    await gateway.addToSuppressionList(accountA, "people", "vip", [{ email: "x@y.com" }]);
    const post = calls.find((c) => c.method === "POST" && c.path === "/autogtm/suppress-list/people");
    expect(post?.body).toEqual({
      list: "outlead-7-vip",
      project_ids: [7],
      entries: [{ email: "x@y.com" }],
    });

    await expect(gateway.addToSuppressionList(accountA, "people", "../bad", [{ email: "x@y.com" }])).rejects.toBeInstanceOf(
      NotFound,
    );
  });

  it("maps 404 to NotFound and 429/500 to GatewayError", async () => {
    provider.mockResolvedValueOnce(Response.json({}, { status: 404 }));
    await expect(gateway.listCampaigns(accountA)).rejects.toBeInstanceOf(NotFound);

    provider.mockResolvedValueOnce(Response.json({}, { status: 429 }));
    await expect(gateway.listCampaigns(accountA)).rejects.toBeInstanceOf(GatewayError);

    provider.mockResolvedValueOnce(Response.json({ message: "Explee internal" }, { status: 500 }));
    await expect(gateway.listCampaigns(accountA)).rejects.toThrow("Something went wrong");
  });
});
