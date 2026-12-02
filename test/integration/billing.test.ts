import { createHmac, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/webhooks/paddle/route";
import { PACKS } from "@/content/pricing";
import { pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { billingFor } from "@/server/billing/access";
import { paddleServer } from "@/server/billing/paddle";
import { openBillingPortal } from "@/server/billing/portal-action";
import { truncateAll } from "../setup/db";

const session = vi.hoisted(() => ({
  user: { email: "buyer@example.test", emailVerified: true },
  create: vi.fn(async () => ({ urls: { general: { overview: "https://portal.test/session" } } })),
}));
vi.mock("@/server/session", () => ({ requireUser: async () => session.user }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/server/billing/paddle", async (importActual) => {
  const actual = await importActual<typeof import("@/server/billing/paddle")>();
  return {
    paddleServer: vi.fn(() => {
      const paddle = actual.paddleServer();
      paddle.customerPortalSessions.create = session.create as never;
      return paddle;
    }),
  };
});

beforeEach(async () => {
  await truncateAll();
  session.create.mockClear();
});

const SECRET = process.env.PADDLE_WEBHOOK_SECRET!;
const at = (minute: number) => `2026-12-01T10:${String(minute).padStart(2, "0")}:00.000000Z`;
const event = (event_type: string, minute: number, data: object, event_id = `evt_${randomUUID()}`) =>
  JSON.stringify({ event_id, event_type, occurred_at: at(minute), notification_id: "ntf_1", data });

const customer = (email = "Buyer@Example.test") => ({ id: "ctm_1", email, status: "active" });
const subscription = (status: string, extra: object = {}) => ({
  id: "sub_1",
  status,
  customer_id: "ctm_1",
  billing_cycle: { interval: "month", frequency: 1 },
  items: [
    {
      status: "active",
      quantity: 1,
      price: { id: "pri_1", product_id: "pro_1", unit_price: { amount: "100", currency_code: "USD" } },
    },
  ],
  ...extra,
});

const sign = (body: string, secret = SECRET, ts = Math.floor(Date.now() / 1000)) =>
  `ts=${ts};h1=${createHmac("sha256", secret).update(`${ts}:${body}`).digest("hex")}`;
const deliver = (body: string, signature: string | null = sign(body)) =>
  POST(
    new Request("http://localhost:3000/api/webhooks/paddle", {
      method: "POST",
      headers: signature ? { "paddle-signature": signature } : {},
      body,
    }),
  );
const rows = async (table: string) => (await pool.query(`select * from ${table}`)).rows;

describe("signature", () => {
  it("refuses unsigned, forged, stale and altered deliveries without storing them", async () => {
    const body = event("customer.created", 1, customer());
    const old = Math.floor(Date.now() / 1000) - 60;
    for (const [sent, signature] of [
      [body, null],
      [body, "nonsense"],
      [body, sign(body, "wrong-secret")],
      [body, sign(body, SECRET, old)],
      [`${body} `, sign(body)],
    ] as const) {
      expect((await deliver(sent, signature)).status).toBe(401);
    }
    expect(await rows("webhook_events")).toHaveLength(0);
    expect(await rows("customers")).toHaveLength(0);
  });
});

describe("mirroring", () => {
  it("applies a repeated delivery once", async () => {
    const body = event("subscription.created", 1, subscription("active"));
    const responses = await Promise.all([deliver(body), deliver(body), deliver(body)]);
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(await rows("subscriptions")).toHaveLength(1);
    expect(await rows("webhook_events")).toHaveLength(1);
  });

  it("ignores older events that arrive late", async () => {
    await deliver(event("subscription.canceled", 5, subscription("canceled")));
    await deliver(event("subscription.created", 1, subscription("active")));
    expect((await rows("subscriptions"))[0].status).toBe("canceled");
  });

  it("accepts a subscription before its customer", async () => {
    await deliver(event("subscription.created", 2, subscription("active")));
    expect((await rows("customers"))[0].email).toBeNull();
    await deliver(event("customer.created", 1, customer()));
    expect((await rows("customers"))[0].email).toBe("Buyer@Example.test");
  });

  it("answers 500 and keeps nothing when handling fails, so a retry works", async () => {
    const id = "evt_retry";
    const broken = event("subscription.created", 1, subscription("active", { items: [] }), id);
    await expect(deliver(broken)).rejects.toThrow("has no price");
    expect(await rows("webhook_events")).toHaveLength(0);
    const fixed = event("subscription.created", 1, subscription("active"), id);
    expect((await deliver(fixed)).status).toBe(200);
  });

  it("handles completed transactions and ignores other events", async () => {
    const transaction = { id: "txn_1", status: "completed", customer_id: "ctm_1", items: [], payments: [] };
    expect((await deliver(event("transaction.completed", 1, transaction))).status).toBe(200);
    expect(await rows("customers")).toHaveLength(1);
    expect((await deliver(event("payout.created", 1, { id: "pay_1" }))).status).toBe(200);
    expect((await deliver(event("something.new", 1, {}))).status).toBe(200);
  });
});

describe("usage credits", () => {
  const PACK = PACKS[0];
  let accountId: string;
  beforeEach(async () => {
    const userId = randomUUID();
    await pool.query(
      `insert into "user" (id, name, email, company, terms_version) values ($1, 'B', $2, 'C', 'v')`,
      [userId, `${userId}@example.test`],
    );
    accountId = await ensureAccount(userId);
  });

  const purchase = (extra: object = {}, id = "txn_1") =>
    event("transaction.completed", 1, {
      id,
      status: "completed",
      customer_id: "ctm_1",
      custom_data: { accountId },
      items: [{ quantity: 1, price: { id: PACK.priceId, unit_price: { amount: "5000", currency_code: "USD" }, quantity: { minimum: 1, maximum: 1 } } }],
      payments: [],
      details: { tax_rates_used: [], line_items: [], totals: { total: "6000", tax: "1000" } },
      ...extra,
    });
  const adjustment = (id: string, subtotal: string, extra: object = {}) =>
    event("adjustment.updated", 3, {
      id,
      action: "refund",
      status: "approved",
      transaction_id: "txn_1",
      customer_id: "ctm_1",
      items: [],
      totals: { total: subtotal, subtotal },
      ...extra,
    });
  const balance = async () => Number((await rows("wallets"))[0].balance_micros);

  it("credits a purchase once, however often it is delivered", async () => {
    const body = purchase();
    await Promise.all([deliver(body), deliver(body)]);
    await deliver(purchase()); // a different event for the same transaction
    expect(await balance()).toBe(PACK.creditMicros);
    expect(await rows("wallet_ledger")).toHaveLength(1);
  });

  it("grants nothing for other prices", async () => {
    const other = { items: [{ quantity: 1, price: { id: "pri_other", unit_price: { amount: "1", currency_code: "USD" }, quantity: { minimum: 1, maximum: 1 } } }] };
    expect((await deliver(purchase(other))).status).toBe(200);
    expect(await balance()).toBe(0);
  });

  it("fails visibly when the account is missing or unknown", async () => {
    for (const custom_data of [null, { accountId: "nope" }, { accountId: randomUUID() }]) {
      await expect(deliver(purchase({ custom_data }))).rejects.toThrow("names no known account");
    }
    expect(await rows("webhook_events")).toHaveLength(0);
  });

  it("removes credit in proportion to an approved refund", async () => {
    await deliver(purchase());
    await deliver(adjustment("adj_0", "0")); // tax-only refund removes no credit
    expect(await balance()).toBe(PACK.creditMicros);
    await deliver(adjustment("adj_1", "2500", { status: "pending_approval" }));
    expect(await balance()).toBe(PACK.creditMicros);
    await deliver(adjustment("adj_1", "2500"));
    await deliver(adjustment("adj_1", "2500"));
    expect(await balance()).toBe(PACK.creditMicros / 2);
    await deliver(adjustment("adj_2", "5000")); // never more than was granted
    expect(await balance()).toBe(0);
  });

  it("restores a reversed chargeback", async () => {
    await deliver(purchase());
    await deliver(adjustment("adj_1", "5000", { action: "chargeback" }));
    expect(await balance()).toBe(0);
    expect((await rows("accounts"))[0].status).toBe("suspended");
    await deliver(adjustment("adj_2", "5000", { action: "chargeback_reverse" }));
    expect(await balance()).toBe(PACK.creditMicros);
    expect((await rows("accounts"))[0].status).toBe("suspended");
  });

  it("takes only what is left after spending or holds", async () => {
    await deliver(purchase());
    await pool.query("update wallets set held_micros = $1", [PACK.creditMicros - 10]);
    expect((await deliver(adjustment("adj_1", "5000"))).status).toBe(200);
    expect(await balance()).toBe(PACK.creditMicros - 10);
    expect(Number((await rows("wallets"))[0].debt_micros)).toBe(PACK.creditMicros - 10);
  });

  it("waits for the purchase when the refund arrives first", async () => {
    await expect(deliver(adjustment("adj_1", "5000"))).rejects.toThrow("not recorded yet");
  });

  it("records debt on spent refunds and pays it on the next top-up", async () => {
    await deliver(purchase());
    await pool.query("update wallets set balance_micros = $1", [10_000_000]);
    await deliver(adjustment("adj_1", "5000"));
    expect(await balance()).toBe(0);
    expect(Number((await rows("wallets"))[0].debt_micros)).toBe(40_000_000);

    await deliver(purchase({ id: "txn_2" }));
    expect(await balance()).toBe(10_000_000);
    expect(Number((await rows("wallets"))[0].debt_micros)).toBe(0);
  });

  it("handles chargeback_warning then chargeback without double-removing", async () => {
    await deliver(purchase({ id: "txn_a" }));
    await deliver(purchase({ id: "txn_b" }));
    // $45 spent -> $55 left ($5 of A + $50 of B)
    await pool.query("update wallets set balance_micros = $1", [55_000_000]);
    await deliver(adjustment("adj_w", "1000", { action: "chargeback_warning", transaction_id: "txn_a" }));
    expect(await balance()).toBe(45_000_000);
    await deliver(adjustment("adj_c", "1000", { action: "chargeback", transaction_id: "txn_a" }));
    expect(await balance()).toBe(45_000_000);
    expect((await rows("accounts"))[0].status).toBe("suspended");
  });

  it("keeps ledger invariants under parallel purchase replay and adjustments", async () => {
    const p1 = purchase();
    await deliver(p1);
    await Promise.all([
      deliver(p1),
      deliver(adjustment("adj_1", "2500")),
      deliver(adjustment("adj_2", "2500")),
    ]);
    const w = (await rows("wallets"))[0];
    const [{ sum }] = (await pool.query("select coalesce(sum(amount_micros), 0) as sum from wallet_ledger")).rows;
    expect(Number(w.balance_micros)).toBe(Number(sum));
    expect(Number(w.balance_micros)).toBeGreaterThanOrEqual(Number(w.held_micros));
    expect(Number(w.held_micros)).toBeGreaterThanOrEqual(0);
  });
});

describe("access", () => {
  const user = { email: "buyer@example.test", emailVerified: true };
  const given = async (status: string, extra: object = {}) => {
    await truncateAll();
    await deliver(event("customer.created", 1, customer()));
    await deliver(event("subscription.updated", 2, subscription(status, extra)));
    return billingFor(user);
  };

  it("follows the status, not a scheduled change", async () => {
    for (const status of ["active", "trialing"]) expect((await given(status))?.hasAccess).toBe(true);
    for (const status of ["past_due", "paused", "canceled"]) {
      expect((await given(status))?.hasAccess).toBe(false);
    }
    const leaving = await given("active", {
      scheduled_change: { action: "cancel", effective_at: at(30) },
    });
    expect(leaving?.hasAccess).toBe(true);
    expect((await rows("subscriptions"))[0].scheduled_change_action).toBe("cancel");
  });

  it("gives nothing to other or unverified users", async () => {
    await given("active");
    expect(await billingFor({ ...user, email: "someone@example.test" })).toBeUndefined();
    expect(await billingFor({ ...user, emailVerified: false })).toBeUndefined();
  });
});

describe("portal", () => {
  it("opens a session for the signed-in user's own customer only", async () => {
    await deliver(event("customer.created", 1, customer()));
    await deliver(event("subscription.created", 2, subscription("active")));
    await expect(openBillingPortal()).rejects.toThrow("REDIRECT https://portal.test/session");
    expect(session.create).toHaveBeenCalledWith("ctm_1", ["sub_1"]);
  });

  it("creates nothing for a user without a Paddle customer", async () => {
    await expect(openBillingPortal()).rejects.toThrow("REDIRECT /app/billing");
    expect(session.create).not.toHaveBeenCalled();
  });

  it("refuses a live key in the sandbox", async () => {
    const real = process.env.PADDLE_API_KEY;
    process.env.PADDLE_API_KEY = "pdl_live_x";
    expect(() => vi.mocked(paddleServer)()).toThrow("does not belong");
    process.env.PADDLE_API_KEY = real;
  });
});
