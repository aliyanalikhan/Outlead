import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/cron/tick/route";
import { POST } from "@/app/api/webhooks/[provider]/route";
import { pool } from "@/db";
import { verifyTimestampedHmac } from "@/server/webhooks/hmac";
import { truncateAll } from "../setup/db";

const SECRET = "test-webhook-secret";

beforeEach(async () => {
  await truncateAll();
  process.env.WEBHOOK_TEST_SECRET = SECRET;
});
afterEach(() => {
  delete process.env.WEBHOOK_TEST_SECRET;
  delete process.env.CRON_SECRET;
});

const now = () => Math.floor(Date.now() / 1000);
const sign = (raw: string, secret = SECRET, t = now()) =>
  `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex")}`;
const deliver = (raw: string, signature = sign(raw), provider = "test") =>
  POST(
    new Request(`http://localhost:3000/api/webhooks/${provider}`, {
      method: "POST",
      headers: { "x-outlead-signature": signature },
      body: raw,
    }),
    { params: Promise.resolve({ provider }) },
  );
const rows = async (table: "webhook_events" | "jobs") =>
  (await pool.query(`select * from ${table}`)).rows;

describe("signature", () => {
  const raw = '{"id":"e1"}';
  it("accepts a valid one and rejects everything else", () => {
    expect(verifyTimestampedHmac(sign(raw), raw, SECRET)).toBe(true);
    expect(verifyTimestampedHmac(sign(raw), raw + " ", SECRET)).toBe(false);
    expect(verifyTimestampedHmac(sign(raw, "other"), raw, SECRET)).toBe(false);
    expect(verifyTimestampedHmac(sign(raw, SECRET, now() - 301), raw, SECRET)).toBe(false);
    expect(verifyTimestampedHmac(null, raw, SECRET)).toBe(false);
    expect(verifyTimestampedHmac(`t=${now()},v1=abcd`, raw, SECRET)).toBe(false);
  });
});

describe("webhook endpoint", () => {
  const raw = '{ "id": "evt_1",\n  "note": "spacing kept" }';

  it("stores and queues a delivery once, however often it arrives", async () => {
    const responses = [await deliver(raw), await deliver(raw), await deliver(raw)];
    responses.push(...(await Promise.all([deliver(raw), deliver(raw), deliver(raw)])));
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200, 200, 200]);
    const bodies = await Promise.all(responses.map((r) => r.json()));
    expect(bodies.map((b) => b.duplicate)).toEqual([false, true, true, true, true, true]);

    const events = await rows("webhook_events");
    expect(events).toHaveLength(1);
    expect(events[0].raw_body).toBe(raw);
    expect(await rows("jobs")).toMatchObject([
      { kind: "webhook.process", dedupe_key: `webhook:${events[0].id}` },
    ]);
  });

  it("stores once when the first deliveries arrive together", async () => {
    const responses = await Promise.all([deliver(raw), deliver(raw), deliver(raw)]);
    const bodies = await Promise.all(responses.map((r) => r.json()));
    expect(bodies.filter((b) => !b.duplicate)).toHaveLength(1);
    expect(await rows("webhook_events")).toHaveLength(1);
    expect(await rows("jobs")).toHaveLength(1);
  });

  it("refuses bad, stale and id-less deliveries", async () => {
    expect((await deliver(raw, sign(raw, "other"))).status).toBe(401);
    expect((await deliver(raw, sign(raw, SECRET, now() - 301))).status).toBe(401);
    for (const body of ['{"id":5}', '{"id":""}', "null", "not json"]) {
      expect((await deliver(body)).status).toBe(401);
    }
    expect(await rows("webhook_events")).toHaveLength(0);
  });

  it("answers 404 to unknown providers and when the test secret is unset", async () => {
    for (const provider of ["paddle", "constructor"]) {
      expect((await deliver(raw, sign(raw), provider)).status).toBe(404);
    }
    delete process.env.WEBHOOK_TEST_SECRET;
    expect((await deliver(raw)).status).toBe(404);
  });

  it("marks the event processed when the cron runs the job", async () => {
    await deliver(raw);
    process.env.CRON_SECRET = "cronsecretcronsecret";
    await GET(
      new Request("http://localhost:3000/api/cron/tick", {
        headers: { authorization: "Bearer cronsecretcronsecret" },
      }),
    );
    expect((await rows("webhook_events"))[0].processed_at).not.toBeNull();
  });
});
