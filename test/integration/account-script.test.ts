import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/tick/route";
import { pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { confirmed, setStatus, show, triggerRun } from "../../scripts/account.mjs";
import { truncateAll } from "../setup/db";

let accountId: string;
let email: string;
let upstream: { budget: number; autopilot: boolean; refuse?: number };
const provider = vi.fn<typeof fetch>();

const tickFetch: typeof fetch = async (_input, init) => {
  return GET(
    new Request("http://localhost/api/cron/tick", {
      headers: init?.headers as HeadersInit,
    }),
  );
};

beforeEach(async () => {
  await truncateAll();
  provider.mockReset();
  vi.stubGlobal("fetch", provider);
  process.env.EXPLEE_API_KEY = "test-key";
  process.env.CRON_SECRET = "cron-secret";
  upstream = { budget: 10, autopilot: true };

  provider.mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.includes("/billing/usage")) return Response.json({ days: [] });
    if (url.endsWith("/budget") && method === "PATCH") {
      if (upstream.refuse) return Response.json({}, { status: upstream.refuse });
      upstream.budget = JSON.parse(String(init?.body)).daily_budget_usd;
      return Response.json({});
    }
    if (url.endsWith("/autopilot") && method === "PATCH") {
      if (upstream.refuse) return Response.json({}, { status: upstream.refuse });
      upstream.autopilot = JSON.parse(String(init?.body)).autopilot_enabled;
      return Response.json({ autopilot_enabled: upstream.autopilot });
    }
    if (url.endsWith("/autopilot")) {
      return Response.json({ autopilot_enabled: upstream.autopilot });
    }
    return Response.json({ id: 7, status: "ready", daily_budget_usd: upstream.budget });
  });

  const userId = randomUUID();
  email = `owner-${userId}@example.test`;
  await pool.query(
    `insert into "user" (id, name, email, company, terms_version) values ($1, 'Alice', $2, 'Acme', 'v')`,
    [userId, email],
  );
  accountId = await ensureAccount(userId);
  await pool.query("update wallets set balance_micros = 100000000 where account_id = $1", [accountId]);
  await pool.query(
    `insert into price_book values ('email_send', now() - interval '1 day', 1000000, 2000, 1200000)`,
  );
  await pool.query(
    `insert into explee_projects (account_id, domain, status, explee_project_id, chosen_budget_usd, daily_budget_usd, upstream_budget_usd, auto_manage)
     values ($1, 'acme.com', 'ready', 7, 10, 10, 10, true)`,
    [accountId],
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.CRON_SECRET;
});

describe("account.mjs", () => {
  it("suspends and restores an account and confirms upstream state", async () => {
    await setStatus(pool, email, "suspended");
    expect(await triggerRun("http://localhost", "cron-secret", tickFetch)).toBe(true);
    expect(upstream.budget).toBe(0);
    expect(upstream.autopilot).toBe(false);
    expect(await confirmed(pool, email)).toBe(true);

    const [proj] = (await pool.query("select chosen_budget_usd, auto_manage from explee_projects")).rows;
    expect(proj.chosen_budget_usd).toBe(10);
    expect(proj.auto_manage).toBe(true);

    await setStatus(pool, email, "active");
    expect(await triggerRun("http://localhost", "cron-secret", tickFetch)).toBe(true);
    expect(upstream.budget).toBe(10);
    expect(upstream.autopilot).toBe(true);
    expect(await confirmed(pool, email)).toBe(true);
  });

  it("throws on unknown email and shows account details", async () => {
    await expect(setStatus(pool, "missing@example.test", "suspended")).rejects.toThrow("Unknown account");
    const info = await show(pool, email);
    expect(info.status).toBe("active");
    expect(info.balanceMicros).toBe(100_000_000);
    expect(info.openHolds).toBe(0);
    expect(info.expiredHolds).toBe(0);
    expect(Array.isArray(info.reconciliations)).toBe(true);
  });

  it("returns false from triggerRun on non-200, network error, or failed sync", async () => {
    expect(await triggerRun("http://localhost", "wrong", tickFetch)).toBe(false);
    expect(
      await triggerRun("http://localhost", "cron-secret", async () => {
        throw new Error("network");
      }),
    ).toBe(false);

    upstream.refuse = 502;
    await setStatus(pool, email, "suspended");
    expect(await triggerRun("http://localhost", "cron-secret", tickFetch)).toBe(false);
    expect(await confirmed(pool, email)).toBe(false);
  });

  it("returns false from confirmed when suspended project has budget > 0 or null", async () => {
    await setStatus(pool, email, "suspended");
    expect(await confirmed(pool, email)).toBe(false);

    await pool.query("update explee_projects set upstream_budget_usd = null");
    expect(await confirmed(pool, email)).toBe(false);
  });
});
