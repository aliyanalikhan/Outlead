// Checks that the online dev database answers, and builds per-run database URLs.
import { Client } from "pg";

function unpooledUrl() {
  try {
    process.loadEnvFile(".env.local"); // variables already set in the environment win
  } catch {}
  const url = process.env.DATABASE_URL_UNPOOLED;
  if (!url) throw new Error("DATABASE_URL_UNPOOLED is not set");
  return url;
}

/** The unpooled connection string pointed at another database on the same server. */
export function dbUrlFor(name) {
  const url = new URL(unpooledUrl());
  url.pathname = `/${name}`;
  return url.toString();
}

async function check() {
  const connectionString = unpooledUrl();
  const deadline = Date.now() + 60_000;
  for (;;) {
    const client = new Client({ connectionString, connectionTimeoutMillis: 20_000 });
    try {
      await client.connect();
      await client.query("select 1");
      console.log("Online dev database is reachable");
      return;
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, 3_000));
    } finally {
      await client.end().catch(() => {});
    }
  }
}

// Not import.meta: Playwright compiles this file to CommonJS when the config imports it.
if (/[\\/]test-db\.mjs$/.test(process.argv[1] ?? "")) {
  check().catch((error) => {
    console.error(
      "Online dev database not reachable — check outlead-dev under Storage in the Vercel dashboard",
      `(${error.code ?? error.name})`,
    );
    process.exit(1);
  });
}
