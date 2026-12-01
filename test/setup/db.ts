import { pool } from "@/db";

/** Empties every public table. TRUNCATE is not blocked by the row-level ledger trigger. */
export async function truncateAll() {
  const database = new URL(process.env.DATABASE_URL!).pathname.slice(1);
  if (!database.startsWith("outlead_test_")) throw new Error(`Refusing to truncate ${database}`);
  const { rows } = await pool.query<{ tablename: string }>(
    "select tablename from pg_tables where schemaname = 'public'",
  );
  const tables = rows.map((r) => `"${r.tablename}"`).join(", ");
  await pool.query(`truncate ${tables} restart identity cascade`);
}
