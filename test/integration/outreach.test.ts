import { createHmac, randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/webhooks/paddle/route";
import { PACKS } from "@/content/pricing";
import { pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { InsufficientCredits } from "@/server/billing/charge";
import { toDomain } from "@/server/outreach/domain";
import {
  createProject,
  listCampaigns,
  projectFor,
  pushProject,
  setDailyBudget,
  syncOutreach,
} from "@/server/outreach/service";
import { truncateAll } from "../setup/db";

const UPSTREAM_ID = 7;
const DAY = (d: number, hour = 12) => new Date(Date.UTC(2030, 0, d, hour));

let accountId: string;
/** The fake provider's state. */
let upstream: { budget: number | null; status: string; spend: Record<string, number>; refuse?: number };
const calls: string[] = [];

const provider: typeof fetch = async (input, init) => {
  const path = String(input).split("/public/api/v1")[1];
  const method = init?.method ?? "GET";
  calls.push(`${method} ${path}`);
  if (upstream.refuse && method !== "GET") return Response.json({}, { status: upstream.refuse });
  if (path.startsWith("/autogtm/billing/usage")) {
    return Response.json({
      days: Object.entries(upstream.spend).map(([date, spend_usd]) => ({
        date,
        projects: [
          { project_id: String(UPSTREAM_ID), spend_usd },
          { project_id: "999", spend_usd: 500 }, // another customer's spend
        ],
      })),
    });
  }
  if (path.endsWith("/budget")) {
    upstream.budget = JSON.parse(String(init!.body)).daily_budget_usd;
    return Response.json({});
  }
  if (path.startsWith("/autogtm/campaigns")) {
    return Response.json({
      campaigns: [
        { id: 1, project_id: UPSTREAM_ID, name: "Mine", status: "outreach", daily_limit_usd: 10 },
        { id: 2, project_id: 999, name: "Theirs", status: "outreach", daily_limit_usd: 10 },
      ],
    });
  }
  return Response.json({ id: UPSTREAM_ID, status: upstream.status, daily_budget_usd: upstream.budget });
};

async function newAccount() {
  const userId = randomUUID();
  await pool.query(
    `insert into "user" (id, name, email, company, terms_version) values ($1, 'U', $2, 'C', 'v')`,
    [userId, `${userId}@example.test`],
  );
  return ensureAccount(userId);
}

beforeEach(async () => {
  await truncateAll();
  upstream = { budget: null, status: "ready", spend: {} };
  calls.length = 0;
  vi.stubGlobal("fetch", provider);
  accountId = await newAccount();
  await pool.query(
    `insert into price_book values ('email_send', now() - interval '1 day', 40000, 2000, 48000)`,
  );
});
afterEach(() => vi.unstubAllGlobals());

const usd = (n: number) => Math.round(n * 1_000_000);
const fund = (dollars: number) =>
  pool.query("update wallets set balance_micros = $1 where account_id = $2", [usd(dollars), accountId]);
const wallet = async () => {
  const { rows } = await pool.query("select balance_micros, held_micros from wallets where account_id = $1", [
    accountId,
  ]);
  return [Number(rows[0].balance_micros) / 1e6, Number(rows[0].held_micros) / 1e6];
};
/** A ready project with credit. */
async function ready(dollars = 100) {
  await fund(dollars);
  await createProject(accountId, "acme.com");
  await syncOutreach(accountId, DAY(1));
}

describe("domain", () => {
  it("reduces a pasted address to its domain and refuses the rest", () => {
    expect(toDomain(" https://www.Acme.co.uk/path?q=1 ")).toBe("acme.co.uk");
    for (const bad of ["", "acme", "127.0.0.1", "a b.com", "localhost"]) expect(toDomain(bad)).toBeNull();
  });
});

describe("projects", () => {
  it("needs credit before calling the provider", async () => {
    await expect(createProject(accountId, "acme.com")).rejects.toBeInstanceOf(InsufficientCredits);
    expect(calls).toEqual([]);
  });

  it("maps the project to the account with a zero budget", async () => {
    await ready();
    expect(upstream.budget).toBe(0);
    expect(await projectFor(accountId)).toMatchObject({ expleeProjectId: UPSTREAM_ID, status: "ready" });
    await expect(createProject(accountId, "other.com")).rejects.toThrow("already have");
  });

  it("never gives a second account the same domain", async () => {
    await ready();
    const other = await newAccount();
    await pool.query("update wallets set balance_micros = 1000000");
    await expect(createProject(other, "acme.com")).rejects.toThrow("can't be used");
    expect(await projectFor(other)).toBeUndefined();
  });

  it("frees the domain when the provider refuses, and keeps it when unclear", async () => {
    await fund(100);
    upstream.refuse = 409;
    await expect(createProject(accountId, "acme.com")).rejects.toThrow("can't be used");
    expect(await projectFor(accountId)).toBeUndefined();
    upstream.refuse = 502;
    await expect(createProject(accountId, "acme.com")).rejects.toThrow("502");
    expect(await projectFor(accountId)).toMatchObject({ status: "creating", expleeProjectId: null });
  });

  it("lists only the project's own campaigns, at the customer price", async () => {
    await ready();
    const campaigns = await listCampaigns((await projectFor(accountId))!);
    expect(campaigns).toEqual([{ id: 1, name: "Mine", status: "outreach", dailyCapMicros: usd(12) }]);
  });
});

describe("daily budget", () => {
  it("reserves three days at the customer price before setting it upstream", async () => {
    await ready();
    await setDailyBudget(accountId, 12, DAY(1));
    expect(upstream.budget).toBe(10);
    expect(await wallet()).toEqual([100, 36]);
  });

  it("refuses a budget the credit cannot cover and changes nothing", async () => {
    await ready(35);
    await expect(setDailyBudget(accountId, 12, DAY(1))).rejects.toBeInstanceOf(InsufficientCredits);
    expect(upstream.budget).toBe(0);
    expect(await wallet()).toEqual([35, 0]);
  });

  it("restores the old budget when the provider refuses", async () => {
    await ready();
    upstream.refuse = 409;
    await expect(setDailyBudget(accountId, 12, DAY(1))).rejects.toThrow("409");
    await syncOutreach(accountId, DAY(1));
    expect(await wallet()).toEqual([100, 0]);
  });

  it("charges each day's spend once, with the markup", async () => {
    await ready();
    await setDailyBudget(accountId, 12, DAY(1));
    upstream.spend = { "2030-01-01": 5 };
    await syncOutreach(accountId, DAY(1));
    await syncOutreach(accountId, DAY(1));
    expect(await wallet()).toEqual([94, 36]);
    upstream.spend = { "2030-01-01": 7.5 };
    await syncOutreach(accountId, DAY(2));
    expect(await wallet()).toEqual([91, 36]);
    const { rows } = await pool.query("select sum(amount_micros) as total from wallet_ledger");
    expect(Number(rows[0].total)).toBe(-usd(9));
  });

  it("stops upstream when credit runs short, keeping it reserved until the day is over", async () => {
    await ready(40);
    await setDailyBudget(accountId, 12, DAY(1));
    upstream.spend = { "2030-01-01": 5 };
    await syncOutreach(accountId, DAY(1));
    expect(upstream.budget).toBe(0);
    expect(await projectFor(accountId)).toMatchObject({ dailyBudgetUsd: 0, chosenBudgetUsd: 10 });
    expect(await wallet()).toEqual([34, 34]);
    // Late spend of the same day still comes out of the reservation.
    upstream.spend = { "2030-01-01": 10 };
    await syncOutreach(accountId, DAY(2, 3));
    expect(await wallet()).toEqual([28, 0]);
  });

  it("releases a lowered budget's reservation only after its UTC day", async () => {
    await ready();
    await setDailyBudget(accountId, 12, DAY(1));
    await setDailyBudget(accountId, 0, DAY(1));
    await syncOutreach(accountId, DAY(1, 23));
    expect(await wallet()).toEqual([100, 36]);
    await syncOutreach(accountId, DAY(2, 3));
    expect(await wallet()).toEqual([100, 0]);
  });

  it("puts back a budget changed outside Outlead", async () => {
    await ready();
    upstream.budget = 200;
    await syncOutreach(accountId, DAY(1));
    expect(upstream.budget).toBe(0);
  });

  it("never takes more than the wallet or another request's reservation", async () => {
    await ready(40);
    await setDailyBudget(accountId, 12, DAY(1));
    await pool.query("update wallets set held_micros = held_micros + $1", [usd(3)]);
    upstream.spend = { "2030-01-01": 100 };
    await syncOutreach(accountId, DAY(1));
    expect(await wallet()).toEqual([3, 3]);
    expect(upstream.budget).toBe(0);
  });

  it("stops a suspended account", async () => {
    await ready();
    await setDailyBudget(accountId, 12, DAY(1));
    await pool.query("update accounts set status = 'suspended'");
    await syncOutreach(accountId, DAY(1));
    expect(upstream.budget).toBe(0);
    await expect(setDailyBudget(accountId, 12, DAY(1))).rejects.toBeInstanceOf(InsufficientCredits);
  });
});

// Many round trips to the online database, plus a push that runs after the response.
describe("top-up", { timeout: 90_000 }, () => {
  const WAIT = { timeout: 20_000, interval: 200 };

  /** A verified $50 purchase ($60 with tax), signed as the payment provider signs it. */
  function deliver(eventId = "evt_1") {
    const price = {
      id: PACKS[0].priceId,
      unit_price: { amount: "5000", currency_code: "USD" },
      quantity: { minimum: 1, maximum: 1 },
    };
    const body = JSON.stringify({
      event_id: eventId,
      event_type: "transaction.completed",
      occurred_at: "2030-01-01T12:00:00.000000Z",
      notification_id: "ntf_1",
      data: {
        id: "txn_1",
        status: "completed",
        customer_id: "ctm_1",
        custom_data: { accountId },
        items: [{ quantity: 1, price }],
        payments: [],
        details: { tax_rates_used: [], line_items: [], totals: { total: "6000", tax: "1000" } },
      },
    });
    const ts = Math.floor(Date.now() / 1000);
    const h1 = createHmac("sha256", process.env.PADDLE_WEBHOOK_SECRET!).update(`${ts}:${body}`).digest("hex");
    return POST(
      new Request("http://localhost:3000/api/webhooks/paddle", {
        method: "POST",
        headers: { "paddle-signature": `ts=${ts};h1=${h1}` },
        body,
      }),
    );
  }

  /** A ready project whose chosen budget of 10 was stopped for lack of credit. */
  async function stopped() {
    await ready();
    await fund(0);
    await pool.query("update explee_projects set chosen_budget_usd = 10, upstream_budget_usd = 0");
  }
  const budgets = async () => {
    const p = (await projectFor(accountId))!;
    return [p.dailyBudgetUsd, p.chosenBudgetUsd, p.upstreamBudgetUsd];
  };
  /** The push runs after the response. */
  const sent = (usd: number) => vi.waitFor(() => expect(upstream.budget).toBe(usd), WAIT);
  /** For a budget that was already 0: with no record beforehand, the record shows the push ran. */
  const recorded = (usd: number) => vi.waitFor(async () => expect((await budgets())[2]).toBe(usd), WAIT);

  it("restores the chosen daily budget at the provider, once per purchase", async () => {
    await stopped();
    expect((await deliver()).status).toBe(200);
    await sent(10);
    expect(await budgets()).toEqual([10, 10, 10]);
    expect(await wallet()).toEqual([50, 36]);

    calls.length = 0;
    expect((await deliver()).status).toBe(200);
    expect(await wallet()).toEqual([50, 36]);
    expect(calls).toEqual([]);
  });

  it("leaves a budget the customer set to 0 at 0", async () => {
    await ready();
    await setDailyBudget(accountId, 12, DAY(1));
    await setDailyBudget(accountId, 0, DAY(1));
    await deliver();
    await recorded(0);
    expect(upstream.budget).toBe(0);
    expect(await budgets()).toEqual([0, 0, 0]);
    expect(await wallet()).toEqual([150, 36]);
  });

  it("pays a recorded debt before sizing the budget", async () => {
    await stopped();
    await pool.query("update wallets set debt_micros = $1", [usd(40)]);
    await deliver();
    await sent(2);
    expect(await budgets()).toEqual([2, 10, 2]);
    expect(await wallet()).toEqual([10, 7.2]);
    const { rows } = await pool.query(
      `select w.debt_micros, l.amount_micros from wallets w join wallet_ledger l using (account_id)
        where l.entry_type = 'adjustment' and l.ref_type = 'debt'`,
    );
    expect(rows).toEqual([{ debt_micros: "0", amount_micros: "-40000000" }]);
  });

  it("credits a suspended account and keeps its budget at 0", async () => {
    await stopped();
    await pool.query("update explee_projects set upstream_budget_usd = null");
    await pool.query("update accounts set status = 'suspended'");
    expect((await deliver()).status).toBe(200);
    await recorded(0);
    expect(upstream.budget).toBe(0);
    expect(await budgets()).toEqual([0, 10, 0]);
    expect(await wallet()).toEqual([50, 0]);
  });

  it("keeps the record of a raise unless the provider certainly applied nothing", async () => {
    await stopped();
    await pool.query("update explee_projects set daily_budget_usd = 10");
    const { id } = (await projectFor(accountId))!;
    upstream.refuse = 409;
    await expect(pushProject(id)).rejects.toThrow("409");
    expect(await budgets()).toEqual([10, 10, 0]);
    // A rate limit can hit one of two identical pushes while the other lands.
    upstream.refuse = 429;
    await expect(pushProject(id)).rejects.toThrow("429");
    expect(await budgets()).toEqual([10, 10, 10]);
  });
});
