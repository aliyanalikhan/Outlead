import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

export async function setStatus(client, email, status) {
  await client.query("begin");
  try {
    const { rows } = await client.query(
      `select a.id from accounts a join "user" u on u.id = a.owner_user_id where lower(u.email) = lower($1)`,
      [email],
    );
    if (rows.length === 0) throw new Error(`Unknown account: ${email}`);
    const accountId = rows[0].id;
    // Lock wallet first (same lock order as server code).
    await client.query("select 1 from wallets where account_id = $1 for update", [accountId]);
    await client.query("update accounts set status = $1 where id = $2", [status, accountId]);
    await client.query("commit");
    return accountId;
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  }
}

export async function show(client, email) {
  const { rows: acctRows } = await client.query(
    `select a.id, a.status, w.balance_micros, w.held_micros, w.debt_micros
     from accounts a
     join "user" u on u.id = a.owner_user_id
     left join wallets w on w.account_id = a.id
     where lower(u.email) = lower($1)`,
    [email],
  );
  if (acctRows.length === 0) throw new Error(`Unknown account: ${email}`);
  const acct = acctRows[0];

  const { rows: spendRows } = await client.query(
    `select coalesce(sum(os.absorbed_micros), 0) as absorbed
     from outreach_spend os
     join explee_projects ep on ep.id = os.project_id
     where ep.account_id = $1`,
    [acct.id],
  );
  const { rows: holdRows } = await client.query(
    `select
       count(*) filter (where status = 'open') as open_holds,
       count(*) filter (where status = 'expired') as expired_holds,
       coalesce(sum(absorbed_micros), 0) as hold_absorbed
     from holds
     where account_id = $1`,
    [acct.id],
  );
  const { rows: reconciliations } = await client.query(
    `select run_date, upstream_micros, recorded_micros, charged_micros, absorbed_micros, ledger_gap_micros, held_gap_micros
     from reconciliations
     where account_id = $1
     order by run_date desc
     limit 7`,
    [acct.id],
  );

  return {
    accountId: acct.id,
    status: acct.status,
    balanceMicros: Number(acct.balance_micros ?? 0),
    heldMicros: Number(acct.held_micros ?? 0),
    debtMicros: Number(acct.debt_micros ?? 0),
    outreachAbsorbedMicros: Number(spendRows[0].absorbed),
    holdAbsorbedMicros: Number(holdRows[0].hold_absorbed),
    openHolds: Number(holdRows[0].open_holds),
    expiredHolds: Number(holdRows[0].expired_holds),
    reconciliations,
  };
}

export async function triggerRun(baseUrl, secret, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(`${baseUrl.replace(/\/$/, "")}/api/cron/tick`, {
      headers: { authorization: `Bearer ${secret}` },
    });
    if (res.status !== 200) return false;
    const body = await res.json();
    if (Array.isArray(body.failed) && body.failed.includes("sync")) return false;
    return true;
  } catch {
    return false;
  }
}

export async function confirmed(client, email) {
  const { rows } = await client.query(
    `select a.status, ep.daily_budget_usd, ep.upstream_budget_usd
     from accounts a
     join "user" u on u.id = a.owner_user_id
     left join explee_projects ep on ep.account_id = a.id and ep.explee_project_id is not null and ep.status <> 'failed'
     where lower(u.email) = lower($1)`,
    [email],
  );
  if (rows.length === 0) throw new Error(`Unknown account: ${email}`);
  for (const row of rows) {
    if (row.daily_budget_usd === null && row.upstream_budget_usd === null) continue;
    const expected = row.status === "suspended" ? 0 : row.daily_budget_usd;
    if (row.upstream_budget_usd !== expected) return false;
  }
  return true;
}

const isMain = path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url);
if (isMain) {
  const [cmd, email] = process.argv.slice(2);
  if (!["suspend", "restore", "show"].includes(cmd) || !email) {
    console.error("Usage: node --env-file=.env.local scripts/account.mjs suspend|restore|show <email>");
    process.exit(1);
  }
  const dbUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("DATABASE_URL_UNPOOLED or DATABASE_URL is required.");
    process.exit(1);
  }
  const parsed = new URL(dbUrl);
  console.log(`Target database: ${parsed.host}/${parsed.pathname.replace(/^\//, "")}`);

  const client = new pg.Client({ connectionString: dbUrl });
  await client.connect();
  try {
    if (cmd === "show") {
      const info = await show(client, email);
      const usd = (m) => `$${(m / 1_000_000).toFixed(2)}`;
      console.log(`Status: ${info.status}`);
      console.log(`Balance: ${usd(info.balanceMicros)}, Held: ${usd(info.heldMicros)}, Debt: ${usd(info.debtMicros)}`);
      console.log(
        `Absorbed: outreach ${usd(info.outreachAbsorbedMicros)}, holds ${usd(info.holdAbsorbedMicros)}`,
      );
      console.log(`Holds: ${info.openHolds} open, ${info.expiredHolds} expired`);
      console.log(`Recent reconciliations (${info.reconciliations.length}):`, info.reconciliations);
    } else {
      const targetStatus = cmd === "suspend" ? "suspended" : "active";
      await setStatus(client, email, targetStatus);
      const baseUrl = process.env.APP_URL || process.env.BETTER_AUTH_URL;
      const secret = process.env.CRON_SECRET;
      const ran = baseUrl && secret ? await triggerRun(baseUrl, secret) : false;
      const ok = ran && (await confirmed(client, email));
      if (ok) {
        console.log(
          cmd === "suspend"
            ? "Suspended. The provider confirmed a sending budget of 0 and auto-manage off."
            : "Restored. Sending resumes: the chosen daily budget returns if credit covers it.",
        );
      } else {
        console.error(
          `The database is updated but the provider did not confirm it: ${
            cmd === "suspend"
              ? "sending may continue until a later run."
              : "sending may not resume until a later run."
          } Check the server log and run the command again.`,
        );
        process.exitCode = 1;
      }
    }
  } finally {
    await client.end();
  }
}
