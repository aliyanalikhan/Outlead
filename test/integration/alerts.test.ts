import { randomUUID } from "node:crypto";
import { readdir, readFile, rm } from "node:fs/promises";
import { beforeEach, describe, expect, it } from "vitest";
import { db, pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { rebalance } from "@/server/billing/rebalance";
import { runDueJobs } from "@/server/jobs/run";
import { truncateAll } from "../setup/db";

const MAIL_DIR = process.env.MAIL_DIR || ".tmp/mail";
let accountId: string;
let email: string;

async function setBalance(balanceMicros: number, heldMicros = 0, projectHold = 0) {
  await pool.query("update wallets set balance_micros = $1, held_micros = $2 where account_id = $3", [
    balanceMicros,
    heldMicros,
    accountId,
  ]);
  await pool.query("update explee_projects set hold_micros = $1 where account_id = $2", [
    projectHold,
    accountId,
  ]);
}

async function runRebalance() {
  await db.transaction((tx) => rebalance(tx, accountId));
}

async function jobLevels() {
  const { rows } = await pool.query(
    "select (payload->>'level')::int as level from jobs where kind = 'email.credit' order by created_at asc",
  );
  return rows.map((r) => r.level);
}

beforeEach(async () => {
  await truncateAll();
  await rm(MAIL_DIR, { recursive: true, force: true }).catch(() => {});
  const userId = randomUUID();
  email = `${userId}@example.test`;
  await pool.query(
    `insert into "user" (id, name, email, company, terms_version) values ($1, 'Alice', $2, 'Acme', 'v')`,
    [userId, email],
  );
  accountId = await ensureAccount(userId);
  await pool.query(
    `insert into price_book values ('email_send', now() - interval '1 day', 1000000, 2000, 1200000)`,
  );
});

describe("low-credit alerts", () => {
  const addProject = async (usd = 10) => {
    await pool.query(
      `insert into explee_projects (account_id, domain, status, explee_project_id, chosen_budget_usd, daily_budget_usd, upstream_budget_usd)
       values ($1, 'acme.com', 'ready', 7, $2, $2, $2)`,
      [accountId, usd],
    );
  };

  it("queues level 1 once when balance drops below 7 days of chosen budget", async () => {
    await addProject();
    await setBalance(84_000_000);
    await runRebalance();
    expect(await jobLevels()).toEqual([]);

    await setBalance(83_999_999);
    await runRebalance();
    expect(await jobLevels()).toEqual([1]);

    await runRebalance();
    expect(await jobLevels()).toEqual([1]);
  });

  it("queues levels 2 and 3, re-arms on recovery, and warns again on drop", async () => {
    // Level 2 needs room between the chosen budget and the provider's smallest one.
    await addProject(20);
    await setBalance(40_000_000);
    await runRebalance();
    expect(await jobLevels()).toEqual([2]);

    await runRebalance();
    expect(await jobLevels()).toEqual([2]);

    await setBalance(3_000_000);
    await runRebalance();
    expect(await jobLevels()).toEqual([2, 3]);

    await setBalance(200_000_000);
    await runRebalance();
    expect(await jobLevels()).toEqual([2, 3]);

    await setBalance(40_000_000);
    await runRebalance();
    expect(await jobLevels()).toEqual([2, 3, 2]);
  });

  it("uses $10 threshold when no project exists", async () => {
    await setBalance(10_000_000);
    await runRebalance();
    expect(await jobLevels()).toEqual([]);

    await setBalance(9_999_999);
    await runRebalance();
    expect(await jobLevels()).toEqual([1]);
  });

  it("never queues credit emails for suspended accounts", async () => {
    await addProject();
    await pool.query("update accounts set status = 'suspended' where id = $1", [accountId]);
    await setBalance(3_000_000);
    await runRebalance();
    expect(await jobLevels()).toEqual([]);
  });

  it("does not queue lowered or stopped emails for open data-call holds", async () => {
    await addProject();
    // Balance 90, 60 held by open data call -> effective 8, no job
    await setBalance(90_000_000, 60_000_000, 0);
    await runRebalance();
    expect(await jobLevels()).toEqual([]);

    // Remove data-call hold -> effective 10, still no job
    await setBalance(90_000_000, 0, 0);
    await runRebalance();
    expect(await jobLevels()).toEqual([]);

    // Balance 90, 88 held by open data call -> effective 0, no job
    await setBalance(90_000_000, 88_000_000, 0);
    await runRebalance();
    expect(await jobLevels()).toEqual([]);
  });

  it("sends one plain email per job without provider name or dollar signs", async () => {
    await addProject();
    await setBalance(83_000_000);
    await runRebalance();
    expect(await runDueJobs(Date.now() + 10_000)).toBe(1);

    const files = await readdir(MAIL_DIR);
    expect(files).toHaveLength(1);
    const mail = JSON.parse(await readFile(`${MAIL_DIR}/${files[0]}`, "utf8"));
    expect(mail.to).toBe(email);
    expect(mail.text).toContain("/app/billing");
    for (const part of [mail.subject, mail.text, mail.html]) {
      expect(part).not.toMatch(/explee/i);
      expect(part).not.toContain("$");
    }
  });
});
