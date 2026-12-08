import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { InsufficientCredits } from "@/server/billing/charge";
import { approveCampaign } from "@/server/gateway";
import { GatewayError } from "@/server/gateway/errors";
import {
  createProject,
  dailyPriceMicros,
  projectFor,
  setDailyBudget,
  syncOutreach,
} from "@/server/outreach/service";
import { truncateAll } from "../setup/db";

// Every query goes to a slow remote database.
vi.setConfig({ testTimeout: 120_000 });

const UPSTREAM_ID = 7;
let accountId: string;
let fake: {
  budget: number | null;
  campaigns: { id: number; status: string }[];
  approveRefuse?: number; // approve and start answer this and change nothing
};
const calls: { method: string; path: string; body?: { daily_budget_usd?: number } }[] = [];

const provider: typeof fetch = async (input, init) => {
  const url = new URL(String(input));
  const path = url.pathname.replace("/public/api/v1", "") + url.search;
  const method = init?.method ?? "GET";
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  calls.push({ method, path, body });
  if (path.startsWith("/autogtm/billing/usage")) return Response.json({ days: [] });
  if (path.endsWith("/budget")) {
    fake.budget = body.daily_budget_usd;
    return Response.json({});
  }
  if (path.endsWith("/autopilot")) return Response.json({ autopilot_enabled: false, auto_reply_enabled: true });
  if (path.startsWith("/autogtm/campaigns?")) {
    return Response.json({
      campaigns: fake.campaigns.map((c) => ({ ...c, project_id: UPSTREAM_ID, name: `C${c.id}`, daily_limit_usd: null })),
    });
  }
  if (/\/campaigns\/\d+\/(approve|start)$/.test(path)) {
    return Response.json({}, { status: fake.approveRefuse ?? 200 });
  }
  return Response.json({ id: UPSTREAM_ID, status: "ready", daily_budget_usd: fake.budget });
};

beforeEach(async () => {
  await truncateAll();
  fake = { budget: null, campaigns: [{ id: 101, status: "review" }] };
  calls.length = 0;
  vi.stubGlobal("fetch", provider);
  process.env.EXPLEE_API_KEY = "test-key";
  const userId = randomUUID();
  await pool.query(
    `insert into "user" (id, name, email, company, terms_version) values ($1, 'U', $2, 'C', 'v')`,
    [userId, `${userId}@example.test`],
  );
  accountId = await ensureAccount(userId);
  await pool.query(`insert into price_book values ('email_send', now() - interval '1 day', 40000, 2000, 48000)`);
});
afterEach(() => vi.unstubAllGlobals());

const usd = (n: number) => n * 1_000_000;
const fund = (dollars: number) =>
  pool.query("update wallets set balance_micros = $1 where account_id = $2", [usd(dollars), accountId]);
const wallet = async () => {
  const { rows } = await pool.query("select balance_micros, held_micros from wallets where account_id = $1", [accountId]);
  return [Number(rows[0].balance_micros), Number(rows[0].held_micros)];
};
async function ready(dollars: number, reviewFirst = true) {
  await fund(dollars);
  await createProject(accountId, "acme.com", reviewFirst ? { reviewFirst: true } : {});
  await syncOutreach(accountId, new Date(Date.UTC(2030, 0, 1, 12)));
  calls.length = 0;
}
const budgetPatches = () => calls.filter((c) => c.method === "PATCH" && c.path.endsWith("/budget")).map((c) => c.body!.daily_budget_usd!);
const writes = () => calls.filter((c) => c.method !== "GET");
const reviewRow = async () =>
  (await pool.query("select approved_at from campaign_reviews where explee_campaign_id = 101")).rows[0];

describe("review gate", () => {
  it("keeps a new project at budget 0 until the customer sets one, which sends nothing by itself", async () => {
    await ready(100);
    expect((await projectFor(accountId))!.reviewGate).toBe(true);
    expect(fake.budget).toBe(0);
    expect(await wallet()).toEqual([usd(100), 0]);
    await setDailyBudget(accountId, 12);
    expect(writes().map((c) => c.path.split("/").at(-1))).toEqual(["autopilot", "budget"]);
    expect(writes()[0].body).toEqual({ autopilot_enabled: false });
    expect(fake.budget).toBe(10);
    expect(await wallet()).toEqual([usd(100), 3 * (await dailyPriceMicros(10))]);
    expect((await projectFor(accountId))!.reviewGate).toBe(false);
    expect(await reviewRow()).toBeUndefined();
  });

  it("refuses a budget below the provider's minimum before any write", async () => {
    await ready(100);
    await expect(setDailyBudget(accountId, 11)).rejects.toThrow("smallest daily budget is $12");
    expect(writes()).toEqual([]);
  });

  it("approves through the wallet reservation, in order", async () => {
    await ready(100);
    await approveCampaign(accountId, 101, 12);
    const order = calls.filter((c) => c.method !== "GET").map((c) => `${c.method} ${c.path.split("/").slice(-1)[0]}`);
    expect(order.filter((o) => o !== "PATCH autopilot")).toEqual(["PATCH budget", "POST approve"]);
    expect(budgetPatches().every((b) => b > 0)).toBe(true);
    expect(fake.budget).toBe(10);
    expect(await wallet()).toEqual([usd(100), 3 * (await dailyPriceMicros(10))]);
    const project = (await projectFor(accountId))!;
    expect(project).toMatchObject({ reviewGate: false, chosenBudgetUsd: 10 });
    expect((await reviewRow()).approved_at).not.toBeNull();
  });

  it("stops before any provider write when the wallet cannot cover the budget", async () => {
    await ready(20);
    await expect(approveCampaign(accountId, 101, 12)).rejects.toBeInstanceOf(InsufficientCredits);
    expect(writes()).toEqual([]);
    expect((await projectFor(accountId))!.reviewGate).toBe(true);
    expect(await wallet()).toEqual([usd(20), 0]);
  });

  it("takes the budget and the gate back when the provider refuses the approval", async () => {
    await ready(100);
    fake.approveRefuse = 409;
    await expect(approveCampaign(accountId, 101, 12)).rejects.toBeInstanceOf(GatewayError);
    expect(budgetPatches().at(-1)).toBe(0);
    expect(fake.budget).toBe(0);
    const project = (await projectFor(accountId))!;
    expect(project).toMatchObject({ reviewGate: true, chosenBudgetUsd: 0, dailyBudgetUsd: 0 });
    // The raise reached the provider, so the Phase 2 reservation stays until its release clock runs out.
    expect((await wallet())[1]).toBeLessThanOrEqual(3 * (await dailyPriceMicros(10)));
    expect((await reviewRow())).toBeUndefined();
  });

  it("refuses a campaign that is not waiting for review without any provider write", async () => {
    await ready(100);
    for (const status of ["outreach", "discovery", "error", "archived"]) {
      fake.campaigns = [{ id: 101, status }];
      await expect(approveCampaign(accountId, 101, 12)).rejects.toBeInstanceOf(GatewayError);
    }
    expect(writes()).toEqual([]);
    expect((await projectFor(accountId))!.reviewGate).toBe(true);
  });

  it("allows one approval per campaign every 30 seconds", async () => {
    await ready(100);
    await approveCampaign(accountId, 101, 12);
    const before = writes().length;
    await expect(approveCampaign(accountId, 101, 12)).rejects.toThrow("already being approved");
    expect(writes()).toHaveLength(before);
  });

  it("leaves a project created without the option exactly as before", async () => {
    await ready(100, false);
    expect((await projectFor(accountId))!.reviewGate).toBe(false);
    await setDailyBudget(accountId, 12);
    expect(fake.budget).toBe(10);
  });
});
