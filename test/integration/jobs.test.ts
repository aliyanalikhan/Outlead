import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/cron/tick/route";
import { pool } from "@/db";
import { claimJobs, enqueue } from "@/server/jobs/queue";
import { runJob } from "@/server/jobs/run";
import { truncateAll } from "../setup/db";

beforeEach(truncateAll);
afterEach(() => {
  delete process.env.CRON_SECRET;
});

const query = (text: string, values: unknown[] = []) => pool.query(text, values);
const onlyJob = async () => (await query("select * from jobs")).rows[0];
const tick = (authorization?: string) =>
  GET(
    new Request("http://localhost:3000/api/cron/tick", {
      headers: authorization ? { authorization } : {},
    }),
  );

describe("claiming", () => {
  it("never gives two parallel claims the same job", async () => {
    await query("insert into jobs (kind) select 'noop' from generate_series(1, 50)");
    const [a, b] = await Promise.all([claimJobs(50), claimJobs(50)]);
    const ids = [...a, ...b].map((j) => j.id);
    expect(ids).toHaveLength(50);
    expect(new Set(ids).size).toBe(50);
  });

  it("re-claims an expired lease but not a live one", async () => {
    await query(`insert into jobs (kind, status, locked_until, dedupe_key) values
      ('noop', 'running', now() - interval '1 minute', 'expired'),
      ('noop', 'running', now() + interval '5 minutes', 'live')`);
    const claimed = await claimJobs();
    const expired = (await query("select id::int as id from jobs where dedupe_key = 'expired'")).rows[0];
    expect(claimed.map((j) => j.id)).toEqual([expired.id]);
  });

  it("enqueues a dedupe key once", async () => {
    await enqueue("noop", {}, { dedupeKey: "once" });
    await enqueue("noop", {}, { dedupeKey: "once" });
    expect((await query("select 1 from jobs")).rowCount).toBe(1);
  });
});

describe("running", () => {
  it("marks a successful job done", async () => {
    await enqueue("noop", {});
    const [job] = await claimJobs();
    await runJob(job);
    expect(await onlyJob()).toMatchObject({ status: "done", locked_until: null });
  });

  it("retries a failure with backoff, then dead-letters it", async () => {
    await query("insert into jobs (kind, max_attempts) values ('nope', 2)");
    const [first] = await claimJobs();
    await runJob(first);
    const retried = await onlyJob();
    expect(retried).toMatchObject({ status: "queued", attempts: 1, locked_until: null });
    expect(retried.last_error).toMatch(/^unknown job kind/);
    const { rows } = await query("select extract(epoch from run_at - now())::float as s from jobs");
    expect(rows[0].s).toBeGreaterThan(90);
    expect(rows[0].s).toBeLessThanOrEqual(120);

    await query("update jobs set run_at = now()");
    const [second] = await claimJobs();
    await runJob(second);
    expect(await onlyJob()).toMatchObject({ status: "dead", attempts: 2 });
  });

  it("dead-letters a job whose lease keeps expiring", async () => {
    await query(`insert into jobs (kind, status, attempts, max_attempts, locked_until)
      values ('noop', 'running', 2, 2, now() - interval '1 minute')`);
    const [job] = await claimJobs();
    await runJob(job);
    expect(await onlyJob()).toMatchObject({ status: "dead" });
  });
});

describe("cron tick", () => {
  it("rejects a missing or wrong secret, and everything when none is set", async () => {
    expect((await tick("Bearer anything")).status).toBe(401);
    process.env.CRON_SECRET = "cronsecretcronsecret";
    expect((await tick()).status).toBe(401);
    expect((await tick("Bearer wrong")).status).toBe(401);
  });

  it("runs due jobs and prunes expired counters", async () => {
    process.env.CRON_SECRET = "cronsecretcronsecret";
    await enqueue("noop", {});
    await query(`insert into request_counters (key, count, expires_at) values
      ('old', 1, now() - interval '1 minute'), ('new', 1, now() + interval '1 hour')`);
    const response = await tick("Bearer cronsecretcronsecret");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ran: 1 });
    expect((await onlyJob()).status).toBe("done");
    expect((await query("select key from request_counters")).rows).toEqual([{ key: "new" }]);
  });
});
