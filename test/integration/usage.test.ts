import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { InsufficientCredits } from "@/server/billing/charge";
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
    await expect(search()).rejects.toBeInstanceOf(InsufficientCredits);
  });
});
