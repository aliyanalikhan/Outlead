import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { adjustCustomerCredit, updateMarkup } from "@/server/admin/service";
import { priceOf } from "@/server/billing/price";
import { truncateAll } from "../setup/db";

let accountId: string;

const balance = async () =>
  (await pool.query("select balance_micros::int as b from wallets where account_id = $1", [accountId])).rows[0].b;

beforeEach(async () => {
  await truncateAll();
  const userId = randomUUID();
  await pool.query(
    `insert into "user" (id, name, email, company, terms_version) values ($1, 'Alice', $2, 'Acme', 'v')`,
    [userId, `${userId}@example.test`],
  );
  accountId = await ensureAccount(userId);
});

describe("owner console", () => {
  it("adds and removes credit, never below what is reserved", async () => {
    await adjustCustomerCredit(accountId, 10_000_000, "test", "owner@example.test");
    await adjustCustomerCredit(accountId, -4_000_000, "test", "owner@example.test");
    expect(await balance()).toBe(6_000_000);
    await pool.query("update wallets set held_micros = 5000000 where account_id = $1", [accountId]);
    await expect(adjustCustomerCredit(accountId, -2_000_000, "test", "o")).rejects.toThrow("Only $1.00 is free");
    expect(await balance()).toBe(6_000_000);
  });

  it("changes a markup at the current provider cost", async () => {
    await pool.query(`insert into price_book values ('email_send', now() - interval '1 day', 40000, 2000, 48000)`);
    await updateMarkup("email_send", 5000);
    expect(await priceOf("email_send")).toMatchObject({ expleeUnitCostMicros: 40000, customerUnitPriceMicros: 60000 });
    await expect(updateMarkup("email_send", -1)).rejects.toThrow("between");
    await expect(updateMarkup("unknown", 100)).rejects.toThrow("No price");
  });
});
