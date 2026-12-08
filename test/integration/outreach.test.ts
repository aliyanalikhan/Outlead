import { createHmac, randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/tick/route";
import { POST } from "@/app/api/webhooks/paddle/route";
import { PACKS } from "@/content/pricing";
import { pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { InsufficientCredits } from "@/server/billing/charge";
import { AccountSuspended } from "@/server/billing/rebalance";
import { toDomain } from "@/server/outreach/domain";
import {
  createProject,
  listCampaigns,
  OutreachError,
  projectFor,
  pushForAccount,
  pushProject,
  setAutoManage,
  setDailyBudget,
  syncOutreach,
} from "@/server/outreach/service";
import { truncateAll } from "../setup/db";

// Every test makes many round trips to the online database.
vi.setConfig({ testTimeout: 90_000 });

const UPSTREAM_ID = 7;
const DAY = (d: number, hour = 12) => new Date(Date.UTC(2030, 0, d, hour));
const WAIT = { timeout: 20_000, interval: 200 };

let accountId: string;
/** The fake provider's state. */
let upstream: {
  budget: number | null;
  status: string;
  spend: Record<string, number>;
  autopilot: boolean;
  autopilotPatches: Record<string, unknown>[];
  refuse?: number; // every write answers this and changes nothing
  lose?: boolean; // a budget PATCH is applied, then answered 502
  usageStatus?: number;
  hangUsage?: boolean;
  during?: (path: string) => void;
};
const calls: string[] = [];

let gate: { arrived: () => void; opened: Promise<void> } | undefined;
/** Holds the next budget PATCH, before it is applied, until open() is called. */
function gateNextBudget() {
  let arrived!: () => void;
  let open!: () => void;
  const reached = new Promise<void>((resolve) => (arrived = resolve));
  const opened = new Promise<void>((resolve) => (open = resolve));
  gate = { arrived, opened };
  return { reached, open };
}

const provider: typeof fetch = async (input, init) => {
  const path = String(input).split("/public/api/v1")[1];
  const method = init?.method ?? "GET";
  calls.push(`${method} ${path}`);
  upstream.during?.(path);
  if (upstream.refuse && method !== "GET") return Response.json({}, { status: upstream.refuse });
  if (path.startsWith("/autogtm/billing/usage")) {
    if (upstream.hangUsage) return new Promise<Response>(() => {});
    if (upstream.usageStatus) return Response.json({}, { status: upstream.usageStatus });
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
    const held = gate;
    gate = undefined;
    if (held) {
      held.arrived();
      await held.opened;
    }
    upstream.budget = JSON.parse(String(init!.body)).daily_budget_usd;
    return Response.json({}, { status: upstream.lose ? 502 : 200 });
  }
  if (path.endsWith("/autopilot")) {
    if (method === "PATCH") {
      const parsed = JSON.parse(String(init!.body));
      upstream.autopilotPatches.push(parsed);
      upstream.autopilot = parsed.autopilot_enabled;
    }
    return Response.json({ autopilot_enabled: upstream.autopilot, auto_reply_enabled: true });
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
  upstream = { budget: null, status: "ready", spend: {}, autopilot: true, autopilotPatches: [] };
  gate = undefined;
  calls.length = 0;
  vi.stubGlobal("fetch", provider);
  accountId = await newAccount();
  await pool.query(
    `insert into price_book values ('email_send', now() - interval '1 day', 40000, 2000, 48000)`,
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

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
const suspend = () => pool.query("update accounts set status = 'suspended'");
const budgets = async () => {
  const p = (await projectFor(accountId))!;
  return [p.dailyBudgetUsd, p.chosenBudgetUsd, p.upstreamBudgetUsd];
};
/** Returns a function that moves Date.now 31 seconds ahead. */
function slowClock() {
  const real = Date.now;
  let ahead = 0;
  vi.spyOn(Date, "now").mockImplementation(() => real() + ahead);
  return () => {
    ahead = 31_000;
  };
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

  it("keeps a failed project that has spend, and still lets the account start over", async () => {
    await ready();
    await pool.query(
      "insert into outreach_spend (project_id, day, provider_micros) select id, '2030-01-01', 1 from explee_projects",
    );
    await pool.query("update explee_projects set status = 'failed', explee_project_id = 6");
    await createProject(accountId, "new.com");
    expect(await projectFor(accountId)).toMatchObject({ domain: "new.com", expleeProjectId: UPSTREAM_ID });
    const other = await newAccount();
    await pool.query("update wallets set balance_micros = 1000000 where account_id = $1", [other]);
    await expect(createProject(other, "acme.com")).rejects.toThrow("can't be used");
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

  it("accepts a reservation that exactly equals the free credit", async () => {
    await ready(36);
    await setDailyBudget(accountId, 12, DAY(1));
    expect(upstream.budget).toBe(10);
    expect(await wallet()).toEqual([36, 36]);
  });

  it("refuses a budget one micro-USD short and changes nothing", async () => {
    await ready(35.999999);
    await expect(setDailyBudget(accountId, 12, DAY(1))).rejects.toBeInstanceOf(InsufficientCredits);
    expect(upstream.budget).toBe(0);
    expect(await budgets()).toEqual([0, 0, 0]);
    expect(await wallet()).toEqual([35.999999, 0]);
  });

  it("takes back a refused raise", async () => {
    await ready();
    upstream.refuse = 409;
    await expect(setDailyBudget(accountId, 12, DAY(1))).rejects.toThrow("409");
    await syncOutreach(accountId, DAY(1));
    expect(await budgets()).toEqual([0, 0, 0]);
    expect(await wallet()).toEqual([100, 0]);
  });

  it("keeps the lowered choice when the provider refuses a lowering", async () => {
    await ready();
    await setDailyBudget(accountId, 24, DAY(1));
    upstream.refuse = 409;
    await expect(setDailyBudget(accountId, 12, DAY(1))).rejects.toThrow("409");
    expect(await budgets()).toEqual([10, 10, 20]);
    expect(await wallet()).toEqual([100, 72]);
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

  it("shrinks the budget to what the credit covers", async () => {
    await ready(80);
    await setDailyBudget(accountId, 24, DAY(1));
    upstream.spend = { "2030-01-01": 20 };
    await syncOutreach(accountId, DAY(1));
    expect(await wallet()).toEqual([56, 54]);
    expect(await budgets()).toEqual([15, 20, 15]);
    expect(upstream.budget).toBe(15);
    // Late spend of the same day still comes out of the reservation.
    upstream.spend = { "2030-01-01": 30 };
    await syncOutreach(accountId, DAY(2, 3));
    expect(await wallet()).toEqual([44, 43.2]);
    expect(upstream.budget).toBe(12);
  });

  it("stops only when the provider's smallest budget is not covered", async () => {
    await ready(80);
    await setDailyBudget(accountId, 24, DAY(1));
    upstream.spend = { "2030-01-01": 36 };
    await syncOutreach(accountId, DAY(1));
    expect(await wallet()).toEqual([36.8, 36]);
    expect(upstream.budget).toBe(10);
    upstream.spend = { "2030-01-01": 37 };
    await syncOutreach(accountId, DAY(1));
    expect(await wallet()).toEqual([35.6, 34.8]);
    expect(upstream.budget).toBe(0);
    await syncOutreach(accountId, DAY(3, 3));
    expect(await wallet()).toEqual([35.6, 0]);
  });

  it("never raises a budget the customer lowered or set to 0", async () => {
    await ready();
    await setDailyBudget(accountId, 24, DAY(1));
    await setDailyBudget(accountId, 12, DAY(1));
    await fund(500);
    await syncOutreach(accountId, DAY(2, 3));
    expect(upstream.budget).toBe(10);
    await setDailyBudget(accountId, 0, DAY(2));
    await fund(900);
    await syncOutreach(accountId, DAY(4, 3));
    expect(upstream.budget).toBe(0);
    expect(await budgets()).toEqual([0, 0, 0]);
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

  it("records spend above the free credit as absorbed, without debt", async () => {
    await ready(40);
    await setDailyBudget(accountId, 12, DAY(1));
    await pool.query("update wallets set held_micros = held_micros + $1", [usd(3)]);
    upstream.spend = { "2030-01-01": 100 };
    await syncOutreach(accountId, DAY(1));
    expect(await wallet()).toEqual([3, 3]);
    expect(upstream.budget).toBe(0);
    const spend = await pool.query("select charged_micros, absorbed_micros from outreach_spend");
    expect(spend.rows).toEqual([{ charged_micros: "37000000", absorbed_micros: "83000000" }]);
    expect((await pool.query("select debt_micros from wallets")).rows).toEqual([{ debt_micros: "0" }]);
  });

  it("refuses every budget write of a suspended account and stops it", async () => {
    await ready();
    await setDailyBudget(accountId, 12, DAY(1));
    await suspend();
    await syncOutreach(accountId, DAY(1));
    expect(upstream.budget).toBe(0);
    expect(await budgets()).toEqual([0, 10, 0]);
    await expect(setDailyBudget(accountId, 12, DAY(1))).rejects.toBeInstanceOf(AccountSuspended);
    await expect(setDailyBudget(accountId, 0, DAY(1))).rejects.toBeInstanceOf(AccountSuspended);
    await expect(createProject(accountId, "other.com")).rejects.toBeInstanceOf(AccountSuspended);
    expect(await budgets()).toEqual([0, 10, 0]);
  });
});

describe("unconfirmed lowering", () => {
  it("keeps the reservation until the provider accepts the lower budget", async () => {
    await ready();
    await setDailyBudget(accountId, 12, DAY(1));
    upstream.refuse = 502;
    await expect(setDailyBudget(accountId, 0, DAY(1))).rejects.toThrow("502");
    await expect(syncOutreach(accountId, DAY(3))).rejects.toThrow("1 failed");
    expect(await wallet()).toEqual([100, 36]);
    upstream.refuse = undefined;
    await syncOutreach(accountId, DAY(3));
    expect(upstream.budget).toBe(0);
    expect(await wallet()).toEqual([100, 36]);
    await syncOutreach(accountId, DAY(4, 3));
    expect(await wallet()).toEqual([100, 0]);
  });

  it("starts the release clock when a lost answer is observed later", async () => {
    await ready();
    await setDailyBudget(accountId, 12, DAY(1));
    upstream.lose = true;
    await expect(setDailyBudget(accountId, 0, DAY(1))).rejects.toThrow("502");
    upstream.lose = false;
    expect(upstream.budget).toBe(0);
    expect(await wallet()).toEqual([100, 36]);
    await syncOutreach(accountId, DAY(2, 3));
    expect(await wallet()).toEqual([100, 36]);
    await syncOutreach(accountId, DAY(3, 3));
    expect(await wallet()).toEqual([100, 0]);
  });

  it("starts the release clock on a first observation over reserved credit", async () => {
    await ready();
    await setDailyBudget(accountId, 12, DAY(1));
    await pool.query(
      "update explee_projects set upstream_budget_usd = null, chosen_budget_usd = 0, daily_budget_usd = 0",
    );
    upstream.budget = 0;
    await syncOutreach(accountId, DAY(2, 3));
    expect(await wallet()).toEqual([100, 36]);
    await syncOutreach(accountId, DAY(3, 3));
    expect(await wallet()).toEqual([100, 0]);
  });
});

describe("races", () => {
  it("ends with the latest budget when a sync's push arrives late", async () => {
    await ready();
    await setDailyBudget(accountId, 12, DAY(1));
    upstream.budget = 200;
    const held = gateNextBudget();
    const sync = syncOutreach(accountId, DAY(1));
    await held.reached;
    await setDailyBudget(accountId, 0, DAY(1));
    expect(upstream.budget).toBe(0);
    held.open();
    await sync;
    expect(upstream.budget).toBe(0);
  });

  it("keeps the reservation when a lowering overtakes a raise in flight", async () => {
    await ready();
    const held = gateNextBudget();
    const raise = setDailyBudget(accountId, 12, DAY(1));
    await held.reached;
    await setDailyBudget(accountId, 0, DAY(1));
    expect(await wallet()).toEqual([100, 36]);
    held.open();
    await raise;
    expect(upstream.budget).toBe(0);
    expect(await wallet()).toEqual([100, 36]);
  });

  it("records a confirmed budget only under the wallet lock", async () => {
    await ready();
    await setDailyBudget(accountId, 12, DAY(1));
    const held = gateNextBudget();
    const lowering = setDailyBudget(accountId, 0, DAY(1));
    await held.reached;
    const other = await pool.connect();
    try {
      await other.query("begin");
      await other.query("select 1 from wallets where account_id = $1 for update", [accountId]);
      held.open();
      await vi.waitFor(async () => {
        const waiting = await pool.query(
          "select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'",
        );
        expect(waiting.rowCount).toBeGreaterThan(0);
      }, WAIT);
      expect(await projectFor(accountId)).toMatchObject({ upstreamBudgetUsd: 10 });
      await other.query("commit");
    } finally {
      await other.query("rollback");
      other.release();
    }
    await lowering;
    expect(await projectFor(accountId)).toMatchObject({ upstreamBudgetUsd: 0, budgetLoweredAt: DAY(1) });
  });
});

describe("daily run", () => {
  it("stops a budget even when the usage read fails", async () => {
    await ready();
    await setDailyBudget(accountId, 12, DAY(1));
    await suspend();
    upstream.usageStatus = 500;
    await expect(syncOutreach(accountId, DAY(1))).rejects.toThrow("usage not read");
    expect(upstream.budget).toBe(0);
  });

  it("times the usage read out at 12 seconds and still handles the first project", async () => {
    await ready();
    await setDailyBudget(accountId, 12, DAY(1));
    await suspend();
    const jump = slowClock();
    upstream.usageStatus = 500;
    upstream.during = (path) => {
      if (path.startsWith("/autogtm/billing/usage")) jump();
    };
    const timeout = vi.spyOn(AbortSignal, "timeout");
    await expect(syncOutreach(undefined, DAY(1))).rejects.toThrow("usage not read");
    expect(upstream.budget).toBe(0);
    expect(timeout).toHaveBeenCalledWith(12_000);
  });

  it("starts with the least recently synced project and leaves the rest for the next run", async () => {
    await ready();
    const other = await newAccount();
    await pool.query(
      "insert into explee_projects (account_id, explee_project_id, domain, status) values ($1, 8, 'b.com', 'ready')",
      [other],
    );
    const reads = () => calls.filter((c) => /^GET \/autogtm\/projects\/\d+$/.test(c));
    const jump = slowClock();
    upstream.during = (path) => {
      if (path.startsWith("/autogtm/projects/")) jump();
    };
    calls.length = 0;
    await expect(syncOutreach(undefined, DAY(2))).rejects.toThrow("1 skipped");
    expect(reads()).toEqual(["GET /autogtm/projects/8"]);
    vi.restoreAllMocks();
    upstream.during = undefined;
    calls.length = 0;
    await syncOutreach(undefined, DAY(3));
    expect(reads()[0]).toBe("GET /autogtm/projects/7");
  });
});

describe("cron tick", () => {
  const request = () =>
    new Request("http://localhost:3000/api/cron/tick", {
      headers: { authorization: "Bearer cronsecretcronsecret" },
    });
  beforeEach(() => {
    process.env.CRON_SECRET = "cronsecretcronsecret";
  });
  afterEach(() => {
    delete process.env.CRON_SECRET;
  });

  it("lists a failed sync, and nothing after a clean run", async () => {
    await ready();
    upstream.usageStatus = 500;
    const failed = await GET(request());
    expect(failed.status).toBe(200);
    expect(await failed.json()).toEqual({ ran: 0, failed: ["sync", "reconcile"] });
    upstream.usageStatus = undefined;
    expect(await (await GET(request())).json()).toEqual({ ran: 0 });
  });

  it("stops waiting for a sync that hangs", async () => {
    await ready();
    upstream.hangUsage = true;
    const started = request();
    const past = Date.now() - 36_000;
    // Only the route's start time is in the past, so its deadline has already gone by.
    vi.spyOn(Date, "now").mockReturnValueOnce(past);
    expect(await (await GET(started)).json()).toEqual({ ran: 0, failed: ["sync", "reconcile"] });
  });
});

// Many round trips to the online database, plus a push that runs after the response.
describe("top-up", () => {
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

  it("brings back a budget that spending stopped", async () => {
    await ready(40);
    await setDailyBudget(accountId, 12, DAY(1));
    upstream.spend = { "2030-01-01": 31 };
    await syncOutreach(accountId, DAY(1));
    expect(upstream.budget).toBe(0);
    await deliver();
    await sent(10);
    expect(await wallet()).toEqual([52.8, 36]);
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
    await pool.query("update wallets set debt_micros = $1", [usd(10)]);
    await deliver();
    await sent(10);
    expect(await budgets()).toEqual([10, 10, 10]);
    expect(await wallet()).toEqual([40, 36]);
    const { rows } = await pool.query(
      `select w.debt_micros, l.amount_micros from wallets w join wallet_ledger l using (account_id)
        where l.entry_type = 'adjustment' and l.ref_type = 'debt'`,
    );
    expect(rows).toEqual([{ debt_micros: "0", amount_micros: "-10000000" }]);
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

describe("auto-manage", () => {
  it("turns auto-manage off on project creation and stores false", async () => {
    expect(upstream.autopilot).toBe(true);
    await pool.query("update wallets set balance_micros = 10000000 where account_id = $1", [accountId]);
    await createProject(accountId, "acme.com");
    expect(upstream.autopilot).toBe(false);
    expect((await projectFor(accountId))?.autoManage).toBe(false);
    expect(upstream.autopilotPatches).toEqual([{ autopilot_enabled: false }]);
  });

  it("enforces the stored auto-manage choice on write and sync, and sends only autopilot_enabled", async () => {
    await ready(40);
    await setAutoManage(accountId, true);
    expect(upstream.autopilot).toBe(true);
    expect((await projectFor(accountId))?.autoManage).toBe(true);

    // Changed outside Outlead: next sync puts it back.
    upstream.autopilot = false;
    await syncOutreach(accountId, DAY(1));
    expect(upstream.autopilot).toBe(true);

    for (const body of upstream.autopilotPatches) {
      expect(Object.keys(body)).toEqual(["autopilot_enabled"]);
    }
  });

  it("turns auto-manage off upstream while suspended and restores it when active", async () => {
    await ready(40);
    await setAutoManage(accountId, true);
    expect(upstream.autopilot).toBe(true);

    await pool.query("update accounts set status = 'suspended' where id = $1", [accountId]);
    await syncOutreach(accountId, DAY(1));
    expect(upstream.autopilot).toBe(false);
    expect((await projectFor(accountId))?.autoManage).toBe(true);

    // pushForAccount also enforces off while suspended.
    upstream.autopilot = true;
    await pushForAccount(accountId, DAY(1));
    expect(upstream.autopilot).toBe(false);

    // Restored when account returns to active.
    await pool.query("update accounts set status = 'active' where id = $1", [accountId]);
    await syncOutreach(accountId, DAY(2));
    expect(upstream.autopilot).toBe(true);
  });

  it("refuses setAutoManage when suspended or project is not ready", async () => {
    await pool.query("update wallets set balance_micros = 10000000 where account_id = $1", [accountId]);
    await createProject(accountId, "acme.com");
    await expect(setAutoManage(accountId, true)).rejects.toBeInstanceOf(OutreachError);

    await syncOutreach(accountId, DAY(1));
    await pool.query("update accounts set status = 'suspended' where id = $1", [accountId]);
    await expect(setAutoManage(accountId, true)).rejects.toBeInstanceOf(AccountSuspended);
  });
});
