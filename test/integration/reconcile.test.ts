import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/tick/route";
import { pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { reconcile } from "@/server/reconcile";
import { truncateAll } from "../setup/db";

const NOW = new Date(Date.UTC(2030, 0, 10, 3, 0, 0));
const TODAY = "2030-01-10";
const YESTERDAY = "2030-01-09";
const EIGHT_DAYS_AGO = "2030-01-02";

let accountId: string;
let projectId: string;
const provider = vi.fn<typeof fetch>();

beforeEach(async () => {
  await truncateAll();
  provider.mockReset();
  vi.stubGlobal("fetch", provider);
  process.env.EXPLEE_API_KEY = "test-key";
  process.env.CRON_SECRET = "cron-secret";

  const userId = randomUUID();
  await pool.query(
    `insert into "user" (id, name, email, company, terms_version) values ($1, 'Alice', $2, 'Acme', 'v')`,
    [userId, `${userId}@example.test`],
  );
  accountId = await ensureAccount(userId);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.CRON_SECRET;
});

async function addProject() {
  const { rows } = await pool.query(
    `insert into explee_projects (account_id, domain, status, explee_project_id)
     values ($1, 'acme.com', 'ready', 7) returning id`,
    [accountId],
  );
  projectId = rows[0].id;
}

describe("reconcile", () => {
  it("records 7-day window spend, excludes today and >7d ago, and upserts on re-run", async () => {
    await addProject();
    await pool.query(
      `insert into outreach_spend (project_id, day, provider_micros, charged_micros, absorbed_micros) values
       ($1, $2, 5000000, 6000000, 0),
       ($1, $3, 9999999, 9999999, 0)`,
      [projectId, YESTERDAY, EIGHT_DAYS_AGO],
    );

    provider.mockResolvedValue(
      Response.json({
        days: [
          { date: YESTERDAY, projects: [{ project_id: "7", spend_usd: 7 }] },
          { date: TODAY, projects: [{ project_id: "7", spend_usd: 100 }] },
        ],
      }),
    );

    await reconcile(NOW);
    const { rows } = await pool.query("select * from reconciliations where account_id = $1", [accountId]);
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].upstream_micros)).toBe(7_000_000);
    expect(Number(rows[0].recorded_micros)).toBe(5_000_000);
    expect(Number(rows[0].charged_micros)).toBe(6_000_000);
    expect(Number(rows[0].absorbed_micros)).toBe(0);

    // Re-run same day updates the single row
    provider.mockResolvedValue(
      Response.json({
        days: [{ date: YESTERDAY, projects: [{ project_id: "7", spend_usd: 3 }] }],
      }),
    );
    await reconcile(NOW);
    const { rows: rows2 } = await pool.query("select * from reconciliations where account_id = $1", [accountId]);
    expect(rows2).toHaveLength(1);
    expect(Number(rows2[0].upstream_micros)).toBe(3_000_000);
    // Wallet is unchanged
    const [w] = (await pool.query("select balance_micros from wallets where account_id = $1", [accountId])).rows;
    expect(Number(w.balance_micros)).toBe(0);
  });

  it("computes ledger_gap and held_gap", async () => {
    await addProject();
    await pool.query("update wallets set balance_micros = 50000, held_micros = 20000 where account_id = $1", [
      accountId,
    ]);
    await pool.query("update explee_projects set hold_micros = 5000 where id = $1", [projectId]);
    provider.mockResolvedValue(Response.json({ days: [] }));

    await reconcile(NOW);
    const [row] = (await pool.query("select * from reconciliations where account_id = $1", [accountId])).rows;
    expect(Number(row.ledger_gap_micros)).toBe(50_000);
    expect(Number(row.held_gap_micros)).toBe(15_000);
  });

  it("logs unknown provider project ids without writing upstream", async () => {
    await addProject();
    provider.mockResolvedValue(
      Response.json({
        days: [{ date: YESTERDAY, projects: [{ project_id: "999", spend_usd: 12 }] }],
      }),
    );
    await reconcile(NOW);
    expect(provider).toHaveBeenCalledTimes(1);
    expect(provider.mock.calls[0][0]).toContain("/autogtm/billing/usage?days=8");
  });

  it("makes no provider call when no projects exist", async () => {
    await reconcile(NOW);
    expect(provider).not.toHaveBeenCalled();
    const { rows } = await pool.query("select * from reconciliations where account_id = $1", [accountId]);
    expect(rows).toHaveLength(1);
  });
});

describe("cron tick with holds and reconcile", () => {
  it("expires stale holds, reconciles, and returns ran without failed on clean run", async () => {
    await pool.query("update wallets set balance_micros = 50000, held_micros = 10000 where account_id = $1", [
      accountId,
    ]);
    await pool.query(
      `insert into holds (account_id, action, amount_micros, status, created_at)
       values ($1, 'email_lookup_basic', 10000, 'open', now() - interval '25 hours')`,
      [accountId],
    );

    const res = await GET(
      new Request("http://localhost/api/cron/tick", {
        headers: { authorization: "Bearer cron-secret" },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.ran).toBe("number");
    expect(body.failed).toBeUndefined();

    const [h] = (await pool.query("select status from holds where account_id = $1", [accountId])).rows;
    expect(h.status).toBe("expired");
    const { rows } = await pool.query("select * from reconciliations where account_id = $1", [accountId]);
    expect(rows).toHaveLength(1);
  });

  it("lists sync and reconcile in failed when usage read returns 500", async () => {
    await addProject();
    provider.mockImplementation(async (url) => {
      if (String(url).includes("/billing/usage")) return Response.json({}, { status: 500 });
      return Response.json({ id: 7, status: "ready", daily_budget_usd: 0, autopilot_enabled: false });
    });

    const res = await GET(
      new Request("http://localhost/api/cron/tick", {
        headers: { authorization: "Bearer cron-secret" },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.failed).toEqual(expect.arrayContaining(["sync", "reconcile"]));
  });
});
