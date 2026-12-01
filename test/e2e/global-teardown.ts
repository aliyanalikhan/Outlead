// Drops the per-run database so runs do not pile up on the free plan.
import { Client } from "pg";
import { dbUrlFor } from "../../scripts/test-db.mjs";

export default async function globalTeardown() {
  const name = process.env.E2E_DB!;
  if (!/^outlead_e2e_\d+$/.test(name)) return; // never drop anything else
  const client = new Client({ connectionString: dbUrlFor("postgres") });
  await client.connect();
  try {
    await client.query(`drop database if exists "${name}" with (force)`);
  } finally {
    await client.end();
  }
}
