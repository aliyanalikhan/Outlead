// Creates one ready-to-use test login: email already verified, no sign-up form, no email sent.
// Usage: node --env-file=.env.local scripts/create-test-user.mjs <email>
// The password is random and written to .test-login.txt (never printed, never committed).
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import pg from "pg";

const email = process.argv[2]?.trim().toLowerCase();
const dbUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!email?.includes("@") || !dbUrl) {
  console.error("Usage: node --env-file=<env file> scripts/create-test-user.mjs <email>");
  process.exit(1);
}
const target = new URL(dbUrl);
console.log(`Target database: ${target.host}${target.pathname}`);

const terms = /POLICY_VERSION = "([^"]+)"/.exec(readFileSync("src/content/legal/version.ts", "utf8"))?.[1];
const password = `T1!${randomBytes(18).toString("base64url")}`;
const hash = await hashPassword(password);
if (!terms || !(await verifyPassword({ hash, password }))) throw new Error("Self-check failed; nothing written.");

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
