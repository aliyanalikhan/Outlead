import { randomBytes, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { POLICY_VERSION } from "@/content/legal/version";
import { pool } from "@/db";
import { auth } from "@/lib/auth";
import { truncateAll } from "../setup/db";

beforeEach(truncateAll);

const query = (text: string, values: unknown[] = []) => pool.query(text, values);
const fails = (promise: Promise<unknown>, code: string) =>
  expect(promise).rejects.toMatchObject({ code });

async function makeAccount() {
  const userId = randomUUID();
  await query(
    `insert into "user" (id, name, email, company, terms_version) values ($1, 'T', $2, 'C', 'v')`,
    [userId, `${userId}@example.test`],
  );
  const { rows } = await query("insert into accounts (owner_user_id) values ($1) returning id", [userId]);
  const accountId: string = rows[0].id;
  await query("insert into wallets (account_id) values ($1)", [accountId]);
  return accountId;
}

const addEntry = (accountId: string, key: string, amount = 100, type = "topup") =>
  query(
    "insert into wallet_ledger (account_id, entry_type, amount_micros, idempotency_key) values ($1, $2, $3, $4)",
    [accountId, type, amount, key],
  );

describe("wallets", () => {
  it("never holds more than the balance or a negative amount", async () => {
    const id = await makeAccount();
    await fails(query("update wallets set held_micros = balance_micros + 1 where account_id = $1", [id]), "23514");
    await fails(query("update wallets set held_micros = -1 where account_id = $1", [id]), "23514");
    await fails(query("update wallets set balance_micros = -1 where account_id = $1", [id]), "23514");
  });
});

describe("wallet ledger", () => {
  it("refuses a repeated key, a zero amount and an unknown type", async () => {
    const id = await makeAccount();
    await addEntry(id, "k1");
    await fails(addEntry(id, "k1"), "23505");
    await fails(addEntry(id, "k2", 0), "23514");
    await fails(addEntry(id, "k3", 100, "bogus"), "23514");
  });

  it("is append-only", async () => {
    const id = await makeAccount();
    await addEntry(id, "k1");
    await expect(query("update wallet_ledger set amount_micros = 1")).rejects.toThrow("append-only");
    await expect(query("delete from wallet_ledger")).rejects.toThrow("append-only");
  });
});

describe("jobs and webhook events", () => {
  it("refuses an unknown job status", async () => {
    await fails(query("insert into jobs (kind, status) values ('noop', 'bogus')"), "23514");
  });

  it("dedupes jobs by key but not NULL keys", async () => {
    const insert = (key: string | null) =>
      query("insert into jobs (kind, dedupe_key) values ('noop', $1) on conflict (dedupe_key) do nothing", [key]);
    await insert("same");
    await insert("same");
    await insert(null);
    await insert(null);
    expect((await query("select 1 from jobs")).rowCount).toBe(3);
  });

  it("stores a provider event once", async () => {
    const insert = () =>
      query("insert into webhook_events (provider, event_id, raw_body) values ('test', 'e1', '{}')");
    await insert();
    await fails(insert(), "23505");
  });
});

describe("sign-up", () => {
  it("creates exactly one account and one empty wallet", async () => {
    const email = `${randomUUID()}@example.test`;
    const response = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": "10.1.2.3",
        },
        body: JSON.stringify({
          name: "New Person",
          email,
          password: `Aa1!${randomBytes(18).toString("base64url")}`,
          company: "New Co",
          termsVersion: POLICY_VERSION,
        }),
      }),
    );
    expect(response.status).toBe(200);
    const { rows } = await query(
      `select a.status, w.balance_micros, w.held_micros
         from "user" u
         join accounts a on a.owner_user_id = u.id
         join wallets w on w.account_id = a.id
        where u.email = $1`,
      [email],
    );
    expect(rows).toEqual([{ status: "active", balance_micros: "0", held_micros: "0" }]);
  });
});

describe("row level security", () => {
  it("is enabled on every public table", async () => {
    const { rows } = await query(
      `select c.relname, c.relrowsecurity from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'`,
    );
    expect(rows).toHaveLength(16);
    expect(rows.filter((r) => !r.relrowsecurity)).toEqual([]);
  });
});
