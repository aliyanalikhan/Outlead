// Creates one ready-to-use test login: email already verified, no sign-up form, no email sent.
// Usage: node --env-file=.env.local scripts/create-test-user.mjs <email>
// With --sql instead of a database, it writes .test-user.sql to paste into the database console.
// The password is random and written to .test-login.txt (never printed, never committed).
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import pg from "pg";

const email = process.argv[2]?.trim().toLowerCase();
const asSql = process.argv.includes("--sql");
const dbUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
// Strict, because --sql puts the address inside a statement.
if (!/^[a-z0-9._+-]+@[a-z0-9.-]+$/.test(email ?? "") || (!asSql && !dbUrl)) {
  console.error("Usage: node --env-file=<env file> scripts/create-test-user.mjs <email>   (or <email> --sql)");
  process.exit(1);
}

const terms = /POLICY_VERSION = "([^"]+)"/.exec(readFileSync("src/content/legal/version.ts", "utf8"))?.[1];
const password = `T1!${randomBytes(18).toString("base64url")}`;
const hash = await hashPassword(password);
if (!terms || !(await verifyPassword({ hash, password }))) throw new Error("Self-check failed; nothing written.");

const login = `email: ${email}
password: ${password}
`;

if (asSql) {
  const id = randomUUID();
  // One statement, so it is all or nothing; an existing email inserts no rows.
  writeFileSync(
    ".test-user.sql",
    `with u as (
  insert into "user" (id, name, email, email_verified, company, terms_version)
  select '${id}', 'Test User', '${email}', true, 'Test company', '${terms}'
  where not exists (select 1 from "user" where lower(email) = '${email}')
  returning id
)
insert into auth_account (id, account_id, provider_id, user_id, password, updated_at)
select '${randomUUID()}', id::text, 'credential', id, '${hash}', now() from u
returning user_id;
`,
  );
  writeFileSync(".test-login.txt", login);
  console.log("Written: .test-user.sql (run it in the database console) and .test-login.txt (the login)");
  process.exit(0);
}

const target = new URL(dbUrl);
console.log(`Target database: ${target.host}${target.pathname}`);
const client = new pg.Client({ connectionString: dbUrl });
await client.connect();
try {
  await client.query("begin");
  const found = await client.query('select 1 from "user" where lower(email) = $1', [email]);
  // Never takes over an account that already exists.
  if (found.rowCount) throw new Error(`${email} already exists; nothing changed.`);
  const id = randomUUID();
  await client.query(
    `insert into "user" (id, name, email, email_verified, company, terms_version)
     values ($1, 'Test User', $2, true, 'Test company', $3)`,
    [id, email, terms],
  );
  // The tenant account and wallet are created on the first visit to /app. No credit is added.
  await client.query(
    `insert into auth_account (id, account_id, provider_id, user_id, password, updated_at)
     values ($1, $2, 'credential', $3, $4, now())`,
    [randomUUID(), id, id, hash],
  );
  writeFileSync(".test-login.txt", `email: ${email}\npassword: ${password}\n`, { flag: "w" });
  await client.query("commit");
  console.log("Test user created. The login is in .test-login.txt");
} catch (error) {
  await client.query("rollback").catch(() => {});
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
