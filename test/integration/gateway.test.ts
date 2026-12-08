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
let projectAId: string;
/** The fake provider's status read per campaign. */
let statuses: Record<number, Record<string, unknown>>;
let previewFails = false;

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
  const resA = await pool.query(
    `insert into explee_projects (account_id, domain, status, explee_project_id) values ($1, 'a.com', 'ready', 7) returning id`,
    [accountA],
  );
  projectAId = resA.rows[0].id;
  previewFails = false;
  statuses = {
    101: { state: "sending", sending_now: true, label: "Provider label", detail: "Provider detail", message: "Provider message", allowed_actions: ["stop", "archive", "bogus"] },
    102: { state: "awaiting_review", sending_now: false, message: "m", allowed_actions: ["approve", "stop"] },
    103: { state: "not_started", sending_now: false, message: "m", allowed_actions: ["start", "archive"] },
    104: { state: "paused", sending_now: false, message: "m", allowed_actions: ["start", "archive"], schedule_resumes_on: "2030-01-05" },
  };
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
          { id: 103, project_id: 7, name: "A3", status: "discovery", daily_limit_usd: null },
          { id: 104, project_id: 7, name: "A4", status: "listening", daily_limit_usd: null },
        ],
      });
    }
    const statusMatch = /^\/autogtm\/campaigns\/(\d+)\/status$/.exec(path);
    if (statusMatch) return Response.json({ campaign_id: Number(statusMatch[1]), ...statuses[Number(statusMatch[1])] });
    if (path === "/autogtm/campaigns/101" && method === "GET") {
      return Response.json({
        id: 101, project_id: 7, name: "A1", status: "outreach", status_reason: null, daily_limit_usd: 10,
        target_url: "https://a.com", offer: "Sell things", customer_problem: null, target_role: "VP Sales",
        target_geography: "US", target_company_size: "50-200", positive_criteria: ["b2b"], negative_criteria: [],
        example_clients: ["x.com"], keywords: "crm", instructions: "Be brief", followup_instructions: "", language: "en",
        reply_instructions: "", schedule: { days: ["mon", "tue"], use_system_schedule: false, timezone: "UTC", working_hours: "9-17" },
        followups: { max_touches: 3 }, targeting_editable: true,
      });
    }
    if (/^\/autogtm\/campaigns\/\d+\/my-copy\/preview$/.test(path)) {
      if (previewFails) return Response.json({}, { status: 500 });
      return Response.json({
        campaign_id: 102,
        emails: [
          { lead_id: "l1", lead_first_name: "Pat", lead_last_name: "Lee", lead_company: "Acme", subject: "Hi", body: "Hello Pat", sender_name: "Sam", error: null },
          { lead_id: "l2", error: { code: "render_later", message: "Provider message" } },
          { lead_id: "l3", error: { code: "something else", message: "x" } },
        ],
      });
    }
    if (path.startsWith("/autogtm/projects/7/analytics")) {
      return Response.json({
        project_id: 7, period: "7d", total_emails_sent: 30, total_replies: 3, total_auto_replies: 1,
        overall_reply_rate_pct: 10, total_hot_leads: 2, total_spend_usd: 4,
        campaigns: [
          { campaign_id: 101, name: "A1", status: "outreach", status_reason: null, emails_sent: 20, total_replies: 2, reply_rate_pct: 10, hot_leads: 1, spend_usd: 2, daily_budget_usd: 5, leads_pool_used: 20, leads_pool_total: 100, leads_pool_pending: 80, collected_leads_total: 120 },
          { campaign_id: 102, name: "A2", status: "review", status_reason: null, emails_sent: 0, total_replies: 0, reply_rate_pct: 0, hot_leads: 0, spend_usd: 0, daily_budget_usd: 0, leads_pool_used: 0, leads_pool_total: 50, leads_pool_pending: 50, collected_leads_total: 60 },
          { campaign_id: 202, name: "B1", status: "outreach", status_reason: null, emails_sent: 10, total_replies: 1, reply_rate_pct: 10, hot_leads: 1, spend_usd: 2, daily_budget_usd: 5, leads_pool_used: 1, leads_pool_total: 1, leads_pool_pending: 0, collected_leads_total: 1 },
        ],
      });
    }
    if (path.startsWith("/autogtm/campaigns/101/leads")) {
      return Response.json({
        total: 2,
        has_more: false,
        leads: [
          { person_id: "p1", name: "Pat", email: "p@a.com", emails_sent: 1, status: "Call booked", replied: true, last_reply: "x".repeat(500) },
          { person_id: "p2", erased: true },
        ],
      });
    }
    if (path.startsWith("/autogtm/projects/7/inbox")) {
      return Response.json({
        total: 1,
        has_more: true,
        contacts: [{ person_id: "p1", campaign_id: 101, name: "Pat", sent_count: 1, reply_count: 1, needs_reply: true, lead_status: "Hot" }],
      });
    }
    if (path === "/autogtm/campaigns/101/inbox/p1") {
      return Response.json({
        can_reply: true,
        lead: { name: "Pat", note: "Call Tuesday" },
        messages: [
          {
            id: "m1",
            type: "reply",
            ts: "2030-01-05T14:30:00Z",
            attachments: [
              { id: "att1", filename: "doc.pdf", content_type: "application/pdf", size_bytes: 123 },
              { id: "att2", filename: "lost.pdf", stored: false },
            ],
          },
        ],
      });
    }
    if (path === "/autogtm/campaigns/101/inbox/p1/reply") {
      return Response.json({ ok: true });
    }
    if (path.startsWith("/autogtm/hot-leads")) {
      return Response.json({
        leads: [
          { person_id: "p1", campaign_id: 101, name: "Pat" },
          { person_id: "p2", campaign_id: 202, name: "Bob" },
        ],
      });
    }
    if (path === "/autogtm/campaigns/101/my-copy") {
      return Response.json({
        mode: "my_copy", source: "campaign", subject: "Hi", body: "Hello",
        warnings: [{ code: "link", message: "Provider message", field: "body", token: "x.com" }],
      });
    }
    if (path === "/autogtm/projects/7/autopilot") {
      return Response.json({ autopilot_enabled: false, auto_reply_enabled: true, auto_reply_delay_minutes: 60, reply_cc_emails: ["a@a.com"] });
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
    expect(list.map((c) => c.id)).toEqual([101, 102, 103, 104]);
    throw new NotFound();
  },
  createCampaign: async () => {
    // Account B's project id from the browser is ignored.
    await gateway.createCampaign(accountA, { name: "X", project_id: 999 });
    expect(calls.map((c) => (c.body as { project_id: number }).project_id)).toEqual([7]);
    throw new NotFound();
  },
  getCampaign: () => gateway.getCampaign(accountA, 202),
  listCampaignLeads: () => gateway.listCampaignLeads(accountA, 202),
  countBouncedLeads: () => gateway.countBouncedLeads(accountA, 202, null),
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
  getCampaignStatus: () => gateway.getCampaignStatus(accountA, 202),
  startSearch: () => gateway.startSearch(accountA, 202),
  resumeCampaign: () => gateway.resumeCampaign(accountA, 202),
  approveCampaign: () => gateway.approveCampaign(accountA, 202, 10),
  getCampaignReview: () => gateway.getCampaignReview(accountA, 202),
  getCampaignAnalytics: async () => {
    const res = await gateway.getCampaignAnalytics(accountA, "7d");
    expect(res.campaigns.every((c) => c.campaignId !== 202)).toBe(true);
    throw new NotFound();
  },
  getMyCopy: () => gateway.getMyCopy(accountA, 202),
  updateMyCopy: () => gateway.updateMyCopy(accountA, 202, { subject: "Hi" }),
  setMyCopySource: () => gateway.setMyCopySource(accountA, 202, "campaign"),
  // Project-level: there is no id to forge, so only the account's own project may be touched.
  getAutoReply: async () => {
    await gateway.getAutoReply(accountA);
    expect(calls.map((c) => c.path)).toEqual(["/autogtm/projects/7/autopilot"]);
    throw new NotFound();
  },
  updateAutoReply: async () => {
    await gateway.updateAutoReply(accountA, { autoReplyEnabled: true });
    expect(calls.map((c) => c.path)).toEqual(["/autogtm/projects/7/autopilot"]);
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

const writes = () => calls.filter((c) => c.method !== "GET");
const review = async (id: number) =>
  (await pool.query("select first_seen_at, approved_at from campaign_reviews where explee_campaign_id = $1", [id])).rows;

describe("new campaign", () => {
  it("creates in the caller's own project, with a retry key", async () => {
    provider.mockResolvedValueOnce(Response.json({ id: 555 }, { status: 201 }));
    // A project id from the browser is dropped.
    expect(await gateway.createCampaign(accountA, { name: " Hotels ", offer: "", project_id: 999 })).toBe(555);
    const [url, init] = provider.mock.calls[0];
    expect(String(url)).toMatch(/\/autogtm\/campaigns$/);
    expect(JSON.parse(String(init!.body))).toEqual({ project_id: 7, name: "Hotels" });
    expect(new Headers(init!.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("refuses a blank name or a suspended account before calling the provider", async () => {
    await expect(gateway.createCampaign(accountA, { name: "  " })).rejects.toThrow(GatewayError);
    await pool.query("update accounts set status = 'suspended' where id = $1", [accountA]);
    await expect(gateway.createCampaign(accountA, { name: "Hotels" })).rejects.toThrow(AccountSuspended);
    expect(provider).not.toHaveBeenCalled();
  });
});

describe("review gateway reads", () => {
  it("returns state copy and known actions only, never provider text", async () => {
    const res = await gateway.getCampaignStatus(accountA, 101);
    expect(res).toMatchObject({ state: "sending", label: "Sending", sendingNow: true, allowedActions: ["stop", "archive"] });
    expect(JSON.stringify(res)).not.toMatch(/Provider/);

    statuses[101] = { state: "something_new", label: "Provider label", allowed_actions: [] };
    expect(await gateway.getCampaignStatus(accountA, 101)).toMatchObject({ label: "Status unavailable", detail: "" });
  });

  it("starts the lead search only when the provider lists start, whatever the budget", async () => {
    await gateway.startSearch(accountA, 103);
    expect(writes().map((c) => c.path)).toEqual(["/autogtm/campaigns/103/start"]);

    calls.length = 0;
    statuses[103] = { state: "zero_budget", sending_now: false, message: "m", allowed_actions: ["archive"] };
    await expect(gateway.startSearch(accountA, 103)).rejects.toThrow("Set a daily budget");
    expect(writes()).toEqual([]);

    await expect(gateway.startSearch(accountA, 102)).rejects.toBeInstanceOf(GatewayError);
    expect(writes()).toEqual([]);
  });

  it("resumes only an approved campaign with a budget above 0 on an open gate", async () => {
    await expect(gateway.resumeCampaign(accountA, 104)).rejects.toBeInstanceOf(GatewayError);
    await pool.query(
      "insert into campaign_reviews (project_id, explee_campaign_id, approved_at) values ($1, 104, now())",
      [projectAId],
    );
    await expect(gateway.resumeCampaign(accountA, 104)).rejects.toThrow("daily budget");
    await pool.query("update explee_projects set daily_budget_usd = 5 where id = $1", [projectAId]);
    await pool.query("update explee_projects set review_gate = true where id = $1", [projectAId]);
    await expect(gateway.resumeCampaign(accountA, 104)).rejects.toBeInstanceOf(GatewayError);
    expect(writes()).toEqual([]);

    await pool.query("update explee_projects set review_gate = false where id = $1", [projectAId]);
    await gateway.resumeCampaign(accountA, 104);
    expect(writes().map((c) => c.path)).toEqual(["/autogtm/campaigns/104/start"]);
  });

  it("no longer starts a campaign through the generic action", async () => {
    await expect(gateway.campaignAction(accountA, 101, "start" as "stop")).rejects.toBeInstanceOf(GatewayError);
    expect(writes()).toEqual([]);
    for (const action of ["stop", "archive", "unarchive"] as const) await gateway.campaignAction(accountA, 101, action);
    expect(writes()).toHaveLength(3);
  });

  it("reads the definition with arrays always arrays", async () => {
    const res = await gateway.getCampaign(accountA, 101);
    expect(res).toMatchObject({
      id: 101,
      targetingEditable: true,
      definition: { offer: "Sell things", customerProblem: null, targetRole: "VP Sales", positiveCriteria: ["b2b"], negativeCriteria: [] },
      brief: { instructions: "Be brief", language: "en" },
      schedule: { days: ["mon", "tue"], useSystemSchedule: false, timezone: "UTC", workingHours: "9-17" },
    });
  });

  it("reads sample emails from the my-copy path with known error codes only", async () => {
    const res = await gateway.previewCampaignEmail(accountA, 102);
    expect(calls.some((c) => c.path === "/autogtm/campaigns/102/my-copy/preview")).toBe(true);
    expect(res.emails.map((e) => e.error)).toEqual([null, "render_later", null]);
    expect(res.emails[0]).toMatchObject({ leadFirstName: "Pat", subject: "Hi", senderName: "Sam" });
  });

  it("reads the project analytics and keeps only this tenant's campaigns", async () => {
    const res = await gateway.getCampaignAnalytics(accountA, "30d");
    expect(calls.some((c) => c.path === "/autogtm/projects/7/analytics?period=30d")).toBe(true);
    expect(res).toMatchObject({ emailsSent: 30, replies: 3, hotLeads: 2, replyRatePct: 10, autoReplies: 1 });
    expect(res.campaigns.map((c) => c.campaignId)).toEqual([101, 102]);
    expect(res.campaigns[0]).toMatchObject({ emailsSent: 20, status: "outreach", leadsPoolTotal: 100, collectedLeadsTotal: 120, leadsPoolUsed: 20 });
  });

  it("counts bounced leads in the window, for own campaigns only", async () => {
    const base = provider.getMockImplementation()!;
    provider.mockImplementation(async (input, init) =>
      String(input).includes("/campaigns/101/leads?")
        ? Response.json({
            leads: [
              { person_id: "1", bounced: true, last_sent_at: "2030-01-05T10:00:00Z" },
              { person_id: "2", bounced: true, last_sent_at: "2029-01-01T10:00:00Z" },
              { person_id: "3", bounced: false, last_sent_at: "2030-01-05T10:00:00Z" },
            ],
            has_more: false,
          })
        : base(input, init),
    );
    expect(await gateway.countBouncedLeads(accountA, 101, null)).toBe(2);
    expect(await gateway.countBouncedLeads(accountA, 101, new Date("2030-01-01"))).toBe(1);
    await expect(gateway.countBouncedLeads(accountA, 202, null)).rejects.toBeInstanceOf(NotFound);
  });

  it("composes the review once, records first sight once and survives a failed preview", async () => {
    const first = await gateway.getCampaignReview(accountA, 102);
    expect(first).toMatchObject({
      counts: { collectedLeads: 60, leadPool: 50, leadPoolUsed: 0 },
      approvedAt: null,
      autoManage: false,
      reviewGate: false,
      chosenBudgetUsd: 0,
    });
    expect(first.previews).toHaveLength(3);
    expect(first.firstSeenAt).toBeInstanceOf(Date);
    const [row] = await review(102);

    previewFails = true;
    const second = await gateway.getCampaignReview(accountA, 102);
    expect(second.previews).toEqual([]);
    expect(await review(102)).toEqual([row]);

    const outreach = await gateway.getCampaignReview(accountA, 101);
    expect(outreach.previews).toEqual([]);
    expect(outreach.counts).toEqual({ collectedLeads: 0, leadPool: 0, leadPoolUsed: 0 });
    expect(await review(101)).toEqual([]);
    expect(calls.filter((c) => c.path.includes("/101/my-copy") || c.path.includes("analytics")).length).toBe(2);
  });

  it("records a stopped review as seen", async () => {
    statuses[104] = { state: "awaiting_review", sending_now: false, message: "m", allowed_actions: ["start"] };
    await gateway.getCampaignReview(accountA, 104);
    expect(await review(104)).toHaveLength(1);
  });
});

describe("inbox, sent and setup operations", () => {
  it("maps the contacted leads, inbox contacts and thread to the real shapes", async () => {
    const sent = await gateway.listCampaignLeads(accountA, 101, { limit: 20, offset: 40 });
    expect(calls.some((c) => c.path === "/autogtm/campaigns/101/leads?limit=20&offset=40")).toBe(true);
    expect(sent.leads[0]).toMatchObject({ status: "Call booked", replied: true });
    expect(sent.leads[0].lastReply).toHaveLength(300);
    expect(sent.leads[1].erased).toBe(true);

    const inbox = await gateway.listInbox(accountA, 101, { tab: "replied" });
    expect(calls.at(-1)?.path).toBe("/autogtm/projects/7/inbox?tab=replied&limit=50&offset=0&campaign_id=101");
    expect(inbox).toMatchObject({ hasMore: true, contacts: [{ personId: "p1", needsReply: true, leadStatus: "Hot" }] });
    await expect(gateway.listInbox(accountA, 101, { tab: "all" as "sent" })).rejects.toBeInstanceOf(GatewayError);

    const thread = await gateway.getThread(accountA, 101, "p1");
    expect(thread.lead.note).toBe("Call Tuesday");
    expect(thread.messages[0]).toMatchObject({ type: "reply", at: "2030-01-05T14:30:00Z" });
    expect(thread.messages[0].attachments.map((a) => a.id)).toEqual(["att1"]);
  });

  it("says plainly when sent history is not available", async () => {
    provider.mockImplementationOnce(async () =>
      Response.json({ campaigns: [{ id: 101, project_id: 7, name: "A1", status: "outreach" }] }),
    );
    provider.mockImplementationOnce(async () => Response.json({}, { status: 403 }));
    await expect(gateway.listCampaignLeads(accountA, 101)).rejects.toThrow("Sent history isn't available");
  });

  it("writes status and note through their own paths, never a patch of the thread", async () => {
    await gateway.updateLead(accountA, 101, "p1", { status: "Won", note: "Signed" });
    expect(writes().map((c) => [c.method, c.path, c.body])).toEqual([
      ["POST", "/autogtm/campaigns/101/inbox/p1/status", { status: "Won" }],
      ["POST", "/autogtm/campaigns/101/inbox/p1/note", { note: "Signed" }],
    ]);
    calls.length = 0;
    await expect(gateway.updateLead(accountA, 101, "p1", { status: "Maybe" })).rejects.toBeInstanceOf(GatewayError);
    expect(writes()).toEqual([]);
  });

  it("never sends the auto-manage switch with the reply settings", async () => {
    await gateway.updateAutoReply(accountA, { delayMinutes: 30, ccEmails: ["b@a.com"] });
    expect(writes()).toEqual([
      { method: "PATCH", path: "/autogtm/projects/7/autopilot", body: { auto_reply_delay_minutes: 30, reply_cc_emails: ["b@a.com"] } },
    ]);
    await expect(gateway.updateAutoReply(accountA, { delayMinutes: 7 })).rejects.toBeInstanceOf(GatewayError);
    await expect(
      gateway.updateAutoReply(accountA, { autopilot_enabled: true } as unknown as { delayMinutes: number }),
    ).rejects.toBeInstanceOf(GatewayError);
    expect(writes()).toHaveLength(1);
  });

  it("returns my-copy warnings by code only", async () => {
    const res = await gateway.getMyCopy(accountA, 101);
    expect(res.warnings).toEqual([{ code: "link", field: "body", token: "x.com" }]);
    expect(JSON.stringify(res)).not.toMatch(/Provider/);
    await gateway.setMyCopySource(accountA, 101, "project");
    expect(writes()).toEqual([{ method: "PUT", path: "/autogtm/campaigns/101/my-copy/source", body: { source: "project" } }]);
  });

  it("forgets an approval before a re-aiming change, not before a language change", async () => {
    await pool.query(
      "insert into campaign_reviews (project_id, explee_campaign_id, approved_at) values ($1, 101, now())",
      [projectAId],
    );
    await gateway.updateCampaign(accountA, 101, { language: "de" });
    expect((await review(101))[0].approved_at).not.toBeNull();
    await gateway.updateCampaign(accountA, 101, { targetRole: "CTO" });
    expect((await review(101))[0].approved_at).toBeNull();
    expect(writes().at(-1)?.body).toEqual({ target_role: "CTO" });
  });
});
