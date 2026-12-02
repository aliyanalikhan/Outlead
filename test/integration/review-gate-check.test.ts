import { describe, expect, it } from "vitest";
import { runReviewGateChecks } from "../../scripts/review-gate-check.mjs";

const KEY = "secret-provider-key-123";

/** A fake provider with a discovery campaign at budget 0 that may or may not list start. */
function fakeProvider(startListed: boolean, calls: { method: string; path: string }[] = []): typeof fetch {
  return async (input, init) => {
    const path = new URL(String(input)).pathname.replace("/public/api/v1", "");
    calls.push({ method: init?.method ?? "GET", path });
    if (path === "/autogtm/projects/7") return Response.json({ status: "ready", daily_budget_usd: 0, paused_for_review: false });
    if (path === "/autogtm/projects/7/autopilot") return Response.json({ autopilot_enabled: false, auto_reply_enabled: true });
    if (path === "/autogtm/campaigns") {
      return Response.json({
        campaigns: [
          { id: 1, status: "discovery", status_reason: null },
          { id: 2, status: "review", status_reason: null },
          { id: 3, status: "listening", status_reason: "user_pause", note: KEY },
        ],
      });
    }
    if (path === "/autogtm/campaigns/1/status") {
      return Response.json({ state: "not_started", sending_now: false, allowed_actions: startListed ? ["start", "archive"] : ["archive"] });
    }
    if (path === "/autogtm/campaigns/2/status") {
      return Response.json({ state: "awaiting_review", sending_now: false, allowed_actions: ["approve", "stop"], message: `free text ${KEY}` });
    }
    return Response.json({ state: "awaiting_review", sending_now: false, allowed_actions: ["start"] });
  };
}

async function run(startListed: boolean, calls: { method: string; path: string }[] = []) {
  const lines: string[] = [];
  await runReviewGateChecks({ project: 7 }, fakeProvider(startListed, calls), KEY, (l: string) => lines.push(l));
  return lines;
}

describe("review-gate-check.mjs", () => {
  it("makes only GET calls", async () => {
    const calls: { method: string; path: string }[] = [];
    await run(true, calls);
    expect(calls.length).toBeGreaterThan(5);
    expect(calls.every((c) => c.method === "GET")).toBe(true);
  });

  it("reports whether start is listed for a discovery campaign at budget 0", async () => {
    expect(await run(true)).toContain("FINDING start_for_discovery_campaign=listed");
    const lines = await run(false);
    expect(lines).toContain("FINDING start_for_discovery_campaign=not listed");
    expect(lines).toContain("FINDING approve_for_review_campaign=listed");
    expect(lines).toContain("FINDING budget_now=0");
    expect(lines).toContain("FINDING listening_with_pending_review=state=awaiting_review allowed_actions=start");
    expect(lines.some((l) => l.startsWith("WARNING"))).toBe(false);
  });

  it("never prints the key or provider free text", async () => {
    const text = (await run(true)).join("\n");
    expect(text).not.toContain(KEY);
    expect(text).not.toContain("free text");
  });
});
