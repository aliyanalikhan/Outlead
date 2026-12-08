import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { Busy } from "@/server/billing/charge";
import * as gateway from "@/server/gateway";
import { searchLeads } from "@/server/leads/actions";
import { findEmail } from "@/server/leads/service";
import { createProject, OutreachError, setAutoManage, setDailyBudget, syncOutreach } from "@/server/outreach/service";
import { truncateAll } from "../setup/db";

const session = vi.hoisted(() => ({ user: { id: "" } }));
vi.mock("@/server/session", () => ({ requireUser: vi.fn(async () => session.user) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.setConfig({ testTimeout: 120_000 });

let accountA: string;
let accountB: string;
const provider = vi.fn<typeof fetch>();

async function makeAccount(name: string, projectId: number, domain: string) {
  const userId = randomUUID();
  await pool.query(
    `insert into "user" (id, name, email, company, terms_version) values ($1, $2, $3, $2, 'v')`,
    [userId, name, `${userId}@example.test`],
  );
  const id = await ensureAccount(userId);
  await pool.query("update wallets set balance_micros = 500000000 where account_id = $1", [id]);
  await pool.query(
    `insert into explee_projects (account_id, domain, status, explee_project_id, chosen_budget_usd, daily_budget_usd, upstream_budget_usd)
     values ($1, $2, 'ready', $3, 10, 10, 10)`,
    [id, domain, projectId],
  );
  return { id, userId };
}

async function seedCounter(key: string, count: number, windowSeconds = 60) {
  await pool.query(
    `insert into request_counters (key, count, expires_at) values ($1, $2, now() + make_interval(secs => $3))
     on conflict (key) do update set count = $2, expires_at = excluded.expires_at`,
    [key, count, windowSeconds],
  );
}

beforeEach(async () => {
  await truncateAll();
  provider.mockReset();
  vi.stubGlobal("fetch", provider);
  process.env.EXPLEE_API_KEY = "test-key";
  await pool.query(`insert into price_book values
    ('people_search', now() - interval '1 day', 10000, 2000, 12000),
    ('email_lookup_basic', now() - interval '1 day', 15000, 2000, 18000),
    ('email_send', now() - interval '1 day', 1000000, 2000, 1200000)`);
  const a = await makeAccount("A", 7, "a.com");
  const b = await makeAccount("B", 999, "b.com");
  accountA = a.id;
  accountB = b.id;
  session.user = { id: a.userId };
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("tenant fairness and provider limits", () => {
  it("caps flooding account at 150 inbox reads and 3 open holds while serving account B", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    let inFlightA = 0;
    let maxInFlightA = 0;
    provider.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/projects/7/")) {
        inFlightA++;
        maxInFlightA = Math.max(maxInFlightA, inFlightA);
        await gate;
        return Response.json({ items: [] });
      }
      return Response.json({ items: [], email: "b@b.com", meta: { credits_charged: 1 } });
    });

    const flood = Promise.allSettled(Array.from({ length: 200 }, () => gateway.listInbox(accountA)));
    const bResult = await gateway.listInbox(accountB);
    expect(bResult).toEqual({ contacts: [], total: 0, hasMore: false });
    release();
    const settled = await flood;
    const okCount = settled.filter((r) => r.status === "fulfilled").length;
    const busyCount = settled.filter((r) => r.status === "rejected" && r.reason instanceof Busy).length;
    expect(okCount).toBe(150);
    expect(busyCount).toBe(50);
    expect(maxInFlightA).toBe(150);

    // 20 paid lookups for A -> 3 succeed, 17 Busy; B succeeds
    await pool.query("delete from request_counters");
    let releaseLookup!: () => void;
    const lookupGate = new Promise<void>((r) => {
      releaseLookup = r;
    });
    provider.mockImplementation(async (_input, init) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (body.company_domain === "a.com") await lookupGate;
      return Response.json({ email: "x@y.com", meta: { credits_charged: 1 } });
    });

    const lookups = Promise.allSettled(
      Array.from({ length: 20 }, () =>
        findEmail(accountA, { first_name: "A", last_name: "B", company_domain: "a.com" }),
      ),
    );
    await vi.waitFor(
      async () => {
        const [{ count }] = (await pool.query("select count(*) from holds where status = 'open'")).rows;
        expect(Number(count)).toBe(3);
      },
      { timeout: 15_000, interval: 200 },
    );
    expect(await findEmail(accountB, { first_name: "B", last_name: "B", company_domain: "b.com" })).toBe("x@y.com");
    releaseLookup();
    const lookupSettled = await lookups;
    expect(lookupSettled.filter((r) => r.status === "fulfilled")).toHaveLength(3);
  });

  it("enforces 150/m, 3000/h, 400/m, 8000/h boundaries and never consumes shared counters on account refusal", async () => {
    provider.mockImplementation(async () => Response.json({ items: [] }));

    await seedCounter(`provider:acct:${accountA}:m`, 149, 60);
    await gateway.listInbox(accountA);
    await expect(gateway.listInbox(accountA)).rejects.toBeInstanceOf(Busy);

    // Refused account call did not increment shared counter
    const { rows } = await pool.query("select count from request_counters where key = 'provider:customers:m'");
    expect(Number(rows[0]?.count ?? 0)).toBe(1);

    await pool.query("delete from request_counters");
    await seedCounter(`provider:acct:${accountA}:h`, 2999, 3600);
    await gateway.listInbox(accountA);
    await expect(gateway.listInbox(accountA)).rejects.toBeInstanceOf(Busy);

    await pool.query("delete from request_counters");
    await seedCounter("provider:customers:m", 399, 60);
    await gateway.listInbox(accountA);
    await expect(gateway.listInbox(accountB)).rejects.toBeInstanceOf(Busy);

    await pool.query("delete from request_counters");
    await seedCounter("provider:customers:h", 7999, 3600);
    await gateway.listInbox(accountA);
    await expect(gateway.listInbox(accountB)).rejects.toBeInstanceOf(Busy);
  });

  it("exempts governor, budget lowerings, 0, and auto-manage off when shared counters are exhausted", async () => {
    await seedCounter("provider:customers:m", 400, 60);
    provider.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/billing/usage")) return Response.json({ days: [] });
      if (url.endsWith("/autopilot")) return Response.json({ autopilot_enabled: false });
      return Response.json({ id: 7, status: "ready", daily_budget_usd: 0 });
    });

    await syncOutreach(accountA);
    await setDailyBudget(accountA, 12);
    await setDailyBudget(accountA, 0);
    await setAutoManage(accountA, false);

    await expect(setDailyBudget(accountA, 12)).rejects.toBeInstanceOf(Busy);
    await expect(setAutoManage(accountA, true)).rejects.toBeInstanceOf(Busy);
    await expect(createProject(accountB, "new-b.com")).rejects.toBeInstanceOf(Busy);
  });

  it("enforces project creation caps (3/acct, 15/all) and maps 429 on searchLeads", async () => {
    await pool.query("delete from explee_projects");
    provider.mockResolvedValue(Response.json({ id: 10, status: "creating" }));

    await seedCounter(`project-create:${accountA}`, 3, 3600);
    await expect(createProject(accountA, "x1.com")).rejects.toBeInstanceOf(OutreachError);
    const { rows: sharedRows } = await pool.query(
      "select count from request_counters where key = 'project-create:all'",
    );
    expect(sharedRows).toHaveLength(0);

    await seedCounter("project-create:all", 15, 3600);
    await expect(createProject(accountB, "x2.com")).rejects.toBeInstanceOf(OutreachError);

    provider.mockResolvedValueOnce(Response.json({}, { status: 429 }));
    const fd = new FormData();
    fd.set("jobTitle", "CEO");
    fd.set("company", "SaaS");
    const res = await searchLeads({}, fd);
    expect(res.error).toBe("We're busy right now. Please try again in a moment.");
  });
});
