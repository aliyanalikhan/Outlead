// One fresh database per run, dropped afterwards, so parallel runs never collide.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { Client } from "pg";
import type { TestProject } from "vitest/node";
import { dbUrlFor } from "../../scripts/test-db.mjs";

declare module "vitest" {
  interface ProvidedContext {
    databaseUrl: string;
  }
}

export default async function setup(project: TestProject) {
  execFileSync(process.execPath, ["scripts/test-db.mjs"], { stdio: "inherit" });
  const name = `outlead_test_${Date.now()}_${randomBytes(3).toString("hex")}`;
  const url = dbUrlFor(name);
  execFileSync(process.execPath, ["scripts/migrate.mjs", "--create"], {
    stdio: "inherit",
    // Both are set so nothing falls back to the shared dev database.
    env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
  });
  project.provide("databaseUrl", url);

  return async () => {
    const client = new Client({ connectionString: dbUrlFor("postgres") });
    await client.connect();
    try {
      await client.query(`drop database if exists "${name}" with (force)`);
    } finally {
      await client.end();
    }
  };
}
