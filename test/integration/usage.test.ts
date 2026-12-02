import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { Busy, expireStaleHolds, InsufficientCredits, withCharge } from "@/server/billing/charge";
import { AccountSuspended } from "@/server/billing/rebalance";
import { findEmail, searchPeople } from "@/server/leads/service";
import { truncateAll } from "../setup/db";

let accountId: string;
const provider = vi.fn<typeof fetch>();
const reply = (body: object, status = 200) => async () => Response.json(body, { status });

beforeEach(async () => {
  await truncateAll();
  provider.mockReset();
  vi.stubGlobal("fetch", provider);
  const userId = randomUUID();
  await pool.query(
    `insert into "user" (id, name, email, company, terms_version) values ($1, 'U', $2, 'C', 'v')`,
    [userId, `${userId}@example.test`],
  );
  accountId = await ensureAccount(userId);
  await pool.query(`insert into price_book values
    ('people_search', now() - interval '1 day', 10000, 2000, 12000),
    ('email_lookup_basic', now() - interval '1 day', 15000, 2000, 18000)`);
});
afterEach(() => vi.unstubAllGlobals());

const fund = (micros: number) => pool.query("update wallets set balance_micros = $1", [micros]);
const wallet = async () => {
  const { rows } = await pool.query("select balance_micros, held_micros from wallets");
  return [Number(rows[0].balance_micros), Number(rows[0].held_micros)];
};
const PERSON = { first_name: "A", last_name: "B", company_domain: "acme.test" };
const search = () => searchPeople(accountId, { jobTitle: "CTO", company: "software" });

describe("charging", () => {
  it("never calls the provider without enough credit", async () => {
    await fund(25 * 12000 - 1);
    await expect(search()).rejects.toBeInstanceOf(InsufficientCredits);
    expect(provider).not.toHaveBeenCalled();
  });

  it("takes the provider's charge plus the markup and returns only shown fields", async () => {
    await fund(1_000_000);
    provider.mockImplementation(
      reply({ people: [{ first_name: "A", summary: "private" }], meta: { credits_charged: 15 } }),
    );
    const leads = await search();
    expect(leads[0]).not.toHaveProperty("summary");
    expect(await wallet()).toEqual([1_000_000 - 180_000, 0]);
    const { rows } = await pool.query("select entry_type, amount_micros from wallet_ledger");
    expect(rows).toEqual([{ entry_type: "capture", amount_micros: "-180000" }]);
  });

  it("charges nothing when nothing is billed", async () => {
    await fund(18_000);
    provider.mockImplementation(reply({ email: null, meta: { credits_charged: 0 } }));
    expect(await findEmail(accountId, PERSON)).toBeNull();
    expect(await wallet()).toEqual([18_000, 0]);
  });

  it("lets only one of two requests spend the last credit", async () => {
    await fund(18_000);
    provider.mockImplementation(reply({ email: "a@acme.test", meta: { credits_charged: 1.5 } }));
    const results = await Promise.allSettled([findEmail(accountId, PERSON), findEmail(accountId, PERSON)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(provider).toHaveBeenCalledTimes(1);
    expect(await wallet()).toEqual([0, 0]);
  });

  it("releases the hold when the provider refuses", async () => {
    await fund(18_000);
    provider.mockImplementation(reply({}, 402));
    await expect(findEmail(accountId, PERSON)).rejects.toThrow("402");
    expect(await wallet()).toEqual([18_000, 0]);
  });

  it("keeps the hold when the outcome is unclear", async () => {
    await fund(36_000);
    provider.mockImplementationOnce(reply({}, 502)).mockImplementationOnce(reply({ email: "x" }));
    await expect(findEmail(accountId, PERSON)).rejects.toThrow("502");
    await expect(findEmail(accountId, PERSON)).rejects.toThrow("no charge figure");
    expect(await wallet()).toEqual([36_000, 36_000]);
  });

  it("refuses a suspended account", async () => {
    await fund(1_000_000);
    await pool.query("update accounts set status = 'suspended'");
    await expect(search()).rejects.toBeInstanceOf(AccountSuspended);
    expect(provider).not.toHaveBeenCalled();
  });

  it("records hold status for captured, released, open and excess cost", async () => {
    await fund(100_000);
    provider.mockImplementationOnce(reply({ email: "a@c.com", meta: { credits_charged: 1.5 } }));
    await findEmail(accountId, { first_name: "A", last_name: "B", company_domain: "c.com" });
    const [h1] = (await pool.query("select status, captured_micros, provider_micros from holds")).rows;
    expect(h1).toEqual({ status: "captured", captured_micros: "18000", provider_micros: "15000" });

    // Cost above hold: captured = hold, absorbed = excess
    provider.mockImplementationOnce(reply({ email: "a@c.com", meta: { credits_charged: 2.5 } }));
    await findEmail(accountId, { first_name: "A", last_name: "B", company_domain: "c.com" });
    const [h2] = (
      await pool.query("select status, captured_micros, absorbed_micros from holds order by created_at desc limit 1")
    ).rows;
    expect(h2).toEqual({ status: "captured", captured_micros: "18000", absorbed_micros: "12000" });

    // 402 -> released
    provider.mockImplementationOnce(reply({}, 402));
    await expect(findEmail(accountId, { first_name: "A", last_name: "B", company_domain: "c.com" })).rejects.toThrow();
    const [h3] = (
      await pool.query("select status from holds order by created_at desc limit 1")
    ).rows;
    expect(h3.status).toBe("released");

    // 502 -> stays open
    provider.mockImplementationOnce(reply({}, 502));
    await expect(findEmail(accountId, { first_name: "A", last_name: "B", company_domain: "c.com" })).rejects.toThrow();
    const [h4] = (
      await pool.query("select status from holds order by created_at desc limit 1")
    ).rows;
    expect(h4.status).toBe("open");
  });

  it("caps open holds at 3 per account with Busy", async () => {
    await fund(200_000);
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const slow = () =>
      withCharge(accountId, "email_lookup_basic", 18_000, async () => {
        await gate;
        return { result: "ok", costMicros: 18_000, providerMicros: 15_000 };
      });
    const p1 = slow();
    const p2 = slow();
    const p3 = slow();
    await vi.waitFor(
      async () => {
        const [{ count }] = (await pool.query("select count(*) from holds where status = 'open'")).rows;
        expect(Number(count)).toBe(3);
      },
      { timeout: 15_000, interval: 200 },
    );
    await expect(slow()).rejects.toBeInstanceOf(Busy);
    release();
    await Promise.all([p1, p2, p3]);
  });

  it("expires holds older than 24h and absorbs late settlements", async () => {
    await fund(100_000);
    let settle!: () => void;
    const gate = new Promise<void>((r) => {
      settle = r;
    });
    const pending = withCharge(accountId, "email_lookup_basic", 18_000, async () => {
      await gate;
      return { result: "ok", costMicros: 18_000, providerMicros: 15_000 };
    });
    await vi.waitFor(
      async () => {
        const [{ count }] = (await pool.query("select count(*) from holds where status = 'open'")).rows;
        expect(Number(count)).toBe(1);
      },
      { timeout: 15_000, interval: 200 },
    );
    // 23 hours old: stays open
    await pool.query("update holds set created_at = now() - interval '23 hours'");
    expect(await expireStaleHolds()).toBe(0);

    // 25 hours old: expired
    await pool.query("update holds set created_at = now() - interval '25 hours'");
    expect(await expireStaleHolds()).toBe(1);
    const [expiredRow] = (await pool.query("select status from holds")).rows;
    expect(expiredRow.status).toBe("expired");

    // Late settlement charges nothing and stores absorbed_micros
    settle();
    await pending;
    const [settledRow] = (await pool.query("select status, absorbed_micros, provider_micros from holds")).rows;
    expect(settledRow).toEqual({ status: "expired", absorbed_micros: "18000", provider_micros: "15000" });
    const [w] = (await pool.query("select balance_micros, held_micros from wallets")).rows;
    expect(Number(w.balance_micros)).toBe(100_000);
    expect(Number(w.held_micros)).toBe(0);
  });
});
