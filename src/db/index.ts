// No "server-only" here: the auth CLI and Vitest load this through auth.ts.
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  idleTimeoutMillis: 5_000,
  max: 10,
});
attachDatabasePool(pool);
// Without a listener, the server closing an idle connection crashes the process.
pool.on("error", (error) => console.error("Idle database connection error:", error.message));

export const db = drizzle({ client: pool, schema });
export { pool };
