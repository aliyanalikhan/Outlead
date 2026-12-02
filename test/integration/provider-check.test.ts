import { describe, expect, it, vi } from "vitest";
import { request, runChecks } from "../../scripts/provider-check.mjs";

const KEY = "secret-provider-key-123";

describe("provider-check.mjs", () => {
  it("makes only GET calls when writeZero is false", async () => {
    const calls: { method: string; url: string }[] = [];
    const fakeFetch: typeof fetch = async (input, init) => {
      calls.push({ method: init?.method ?? "GET", url: String(input) });
      return Response.json({ plan: "standard", email_price_usd: 0.04, days: [], projects: [] });
    };
    await runChecks({ project: 7, writeZero: false, thread: { campaignId: "1", personId: "p1" } }, fakeFetch, KEY, () => {});
    expect(calls.every((c) => c.method === "GET")).toBe(true);
  });

  it("sends exactly budget 0 and autopilot false with --project 7 --write-zero", async () => {
    const writes: { method: string; path: string; body: unknown }[] = [];
    const fakeFetch: typeof fetch = async (input, init) => {
      const method = init?.method ?? "GET";
      const path = new URL(String(input)).pathname;
      if (method !== "GET") {
        writes.push({ method, path, body: JSON.parse(String(init?.body)) });
      }
      return Response.json({ daily_budget_usd: 0, autopilot_enabled: false });
    };
    await runChecks({ project: 7, writeZero: true }, fakeFetch, KEY, () => {});
    expect(writes).toEqual([
      { method: "PATCH", path: "/public/api/v1/autogtm/projects/7/budget", body: { daily_budget_usd: 0 } },
      { method: "PATCH", path: "/public/api/v1/autogtm/projects/7/autopilot", body: { autopilot_enabled: false } },
    ]);
  });

  it("refuses unsafe methods, paths, and bodies without calling fetch", async () => {
    const fakeFetch = vi.fn<typeof fetch>();
    await expect(request(fakeFetch, KEY, "POST", "/autogtm/projects", { domain: "a.com" })).rejects.toThrow("Refused");
    await expect(request(fakeFetch, KEY, "DELETE", "/autogtm/projects/7")).rejects.toThrow("Refused");
    await expect(
      request(fakeFetch, KEY, "PATCH", "/autogtm/projects/7/budget", { daily_budget_usd: 10 }),
    ).rejects.toThrow("Refused");
    await expect(
      request(fakeFetch, KEY, "PATCH", "/autogtm/projects/7/autopilot", { autopilot_enabled: true }),
    ).rejects.toThrow("Refused");
    expect(fakeFetch).not.toHaveBeenCalled();
  });

  it("never prints the key even when echoed in a response", async () => {
    const logs: string[] = [];
    const fakeFetch: typeof fetch = async () => Response.json({ plan: `echo ${KEY}` });
    await runChecks({}, fakeFetch, KEY, (msg: string) => logs.push(msg));
    expect(logs.join("\n")).not.toContain(KEY);
  });
});
