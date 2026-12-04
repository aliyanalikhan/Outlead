import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { REAIM_WARNING } from "@/lib/setup-options";
import { setAutoManageAction } from "@/server/outreach/actions";
import {
  saveEmailSequenceAction,
  saveProfileAction,
  saveScheduleAction,
  saveTargetingAction,
} from "@/server/setup/actions";
import { applyProfile } from "@/server/setup/apply-profile";
import { composeInstructions, splitInstructions, suggestProfile } from "@/server/setup/instructions";
import { changedTargeting, readTargeting } from "@/server/setup/targeting";
import { truncateAll } from "../setup/db";

const session = vi.hoisted(() => ({ user: { id: "" } }));
vi.mock("@/server/session", () => ({ requireUser: vi.fn(async () => session.user) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.setConfig({ testTimeout: 120_000 });

const EMPTY = { about: "", facts: "", avoid: "", meetingLink: "" };

const form = (entries: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) for (const v of [value].flat()) data.append(key, v);
  return data;
};

describe("setup instructions and targeting", () => {
  it("folds the profile between markers and keeps the customer's own text", () => {
    const profile = { ...EMPTY, about: "We build widgets.", meetingLink: "https://cal.com/x" };
    const composed = composeInstructions(profile, "  Keep it under 80 words.  ");
    if (!composed.ok) throw new Error("too long");
    expect(composed.text).toBe(
      "[Company facts]\nAbout: We build widgets.\nMeeting link: https://cal.com/x\n[End company facts]\n\nKeep it under 80 words.",
    );
    expect(splitInstructions(composed.text).customInstructions).toBe("Keep it under 80 words.");
    expect(composeInstructions(EMPTY, "Own text")).toEqual({ ok: true, text: "Own text" });
    expect(splitInstructions("Own text")).toEqual({ profileBlock: "", customInstructions: "Own text" });
    expect(composeInstructions(EMPTY, "a".repeat(3012))).toEqual({ ok: false, overBy: 12 });
  });

  it("suggests a profile from the analysis within the field limits", () => {
    expect(suggestProfile({ offer: "o".repeat(900), customerProblem: null })).toEqual({ ...EMPTY, about: "o".repeat(600) });
    expect(suggestProfile({ offer: null, customerProblem: "Slow quotes" }).facts).toBe("Problem we solve: Slow quotes");
  });

  it("finds only the targeting fields that changed", () => {
    const stored = {
      offer: "Widgets",
      customerProblem: null,
      targetRole: "CTO",
      targetGeography: null,
      targetCompanySize: null,
      positiveCriteria: ["b2b"],
      negativeCriteria: [],
      exampleClients: [],
    };
    const same = { offer: " Widgets ", targetRole: "CTO", positiveCriteria: "b2b\r\n\r\nb2b" };
    expect(changedTargeting(stored, readTargeting(form(same)))).toEqual({});
    expect(changedTargeting(stored, readTargeting(form({ ...same, positiveCriteria: "b2b\nsaas" })))).toEqual({
      positiveCriteria: ["b2b", "saas"],
    });
  });
});

describe("setup actions", () => {
  let accountId: string;
  let instructions: string;
  let editable: boolean;
  let patchStatus: number;
  const patches: { path: string; body: Record<string, unknown> }[] = [];

  beforeEach(async () => {
    await truncateAll();
    patches.length = 0;
    instructions = "Keep it short.";
    editable = true;
    patchStatus = 200;
    process.env.EXPLEE_API_KEY = "test-key";
    const userId = randomUUID();
    session.user = { id: userId };
    await pool.query(
      `insert into "user" (id, name, email, company, terms_version) values ($1, 'A', $2, 'A', 'v')`,
      [userId, `${userId}@example.test`],
    );
    accountId = await ensureAccount(userId);
    await pool.query(
      `insert into price_book values ('email_send', now() - interval '1 day', 1000000, 2000, 1200000)`,
    );
    await pool.query(
      `insert into explee_projects (account_id, domain, status, explee_project_id) values ($1, 'a.com', 'ready', 7)`,
      [accountId],
    );
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname.replace("/public/api/v1", "");
      if (path === "/autogtm/campaigns") {
        return Response.json({ campaigns: [{ id: 101, project_id: 7, name: "A1", status: "review" }] });
      }
      if (init?.method === "PATCH") {
        patches.push({ path, body: JSON.parse(String(init.body)) });
        return Response.json({ message: "Explee says no" }, { status: patchStatus });
      }
      return Response.json({ id: 101, offer: "Widgets", instructions, targeting_editable: editable });
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("saves one profile row and rewrites the campaign instructions around the customer's text", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    expect(await saveProfileAction({}, form({ about: " First " }))).toMatchObject({ ok: true });
    expect(patches).toEqual([]);
    expect(await saveProfileAction({}, form({ about: "Second", campaignId: "101" }))).toMatchObject({ ok: true });
    const { rows } = await pool.query("select about from company_profiles where account_id = $1", [accountId]);
    expect(rows).toEqual([{ about: "Second" }]);
    expect(patches).toEqual([
      {
        path: "/autogtm/campaigns/101",
        body: { instructions: "[Company facts]\nAbout: Second\n[End company facts]\n\nKeep it short." },
      },
    ]);
    expect(timeout).toHaveBeenCalledWith(90_000);
  });

  it("puts a saved profile into a campaign once, and does nothing without one", async () => {
    await applyProfile(accountId, 101);
    expect(patches).toEqual([]);
    await saveProfileAction({}, form({ about: "We build widgets." }));
    await applyProfile(accountId, 101);
    expect(patches.map((p) => p.body)).toEqual([
      { instructions: "[Company facts]\nAbout: We build widgets.\n[End company facts]\n\nKeep it short." },
    ]);
    instructions = String(patches[0].body.instructions);
    await applyProfile(accountId, 101);
    expect(patches).toHaveLength(1);
  });

  it("refuses a bad meeting link, an overage and gives a plain message when the text is refused", async () => {
    const bad = await saveProfileAction({}, form({ meetingLink: "http://cal.com/x" }));
    expect(bad.error).toContain("https://");

    instructions = "a".repeat(2990);
    const over = await saveProfileAction({}, form({ about: "b".repeat(100), campaignId: "101" }));
    expect(over.error).toMatch(/\d+ characters over the 3,000 limit/);
    expect(patches).toEqual([]);

    instructions = "Short";
    patchStatus = 422;
    const refused = await saveEmailSequenceAction({}, form({ campaignId: "101", instructions: "Hi", language: "de" }));
    expect(refused.error).toBe("We couldn't accept that text. Please reword it and try again.");
  });

  it("sends the three brief fields together and refuses an unknown language", async () => {
    await saveProfileAction({}, form({ facts: "SOC2" }));
    const ok = await saveEmailSequenceAction(
      {},
      form({ campaignId: "101", instructions: "Be brief", followupInstructions: "Nudge once", language: "de" }),
    );
    expect(ok.ok).toBe(true);
    expect(patches[0].body).toEqual({
      instructions: "[Company facts]\nFacts: SOC2\n[End company facts]\n\nBe brief",
      followup_instructions: "Nudge once",
      language: "de",
    });
    const bad = await saveEmailSequenceAction({}, form({ campaignId: "101", instructions: "x", language: "xx" }));
    expect(bad.error).toBeTruthy();
    expect(patches).toHaveLength(1);
  });

  it("needs a confirmation before re-aiming and sends only what changed", async () => {
    const fields = { campaignId: "101", offer: "Gadgets" };
    expect((await saveTargetingAction({}, form(fields))).error).toBe(REAIM_WARNING);
    expect((await saveTargetingAction({}, form({ campaignId: "101", offer: "Widgets" }))).error).toBe(
      "Nothing changed.",
    );
    editable = false;
    expect((await saveTargetingAction({}, form({ ...fields, confirmReaim: "on" }))).error).toContain("can't be changed");
    expect(patches).toEqual([]);

    editable = true;
    expect((await saveTargetingAction({}, form({ ...fields, confirmReaim: "on" }))).ok).toBe(true);
    expect(patches).toEqual([{ path: "/autogtm/campaigns/101", body: { offer: "Gadgets" } }]);
  });

  it("never switches auto-manage on", async () => {
    const provider = vi.fn();
    vi.stubGlobal("fetch", provider);
    expect((await setAutoManageAction({}, form({ autoManage: "on" }))).error).toContain("stays off");
    expect(provider).not.toHaveBeenCalled();
  });

  it("saves send days and refuses none, unknown days and another account's campaign", async () => {
    expect((await saveScheduleAction({}, form({ campaignId: "101" }))).error).toContain("at least one");
    expect((await saveScheduleAction({}, form({ campaignId: "101", days: "funday" }))).error).toBeTruthy();
    expect((await saveScheduleAction({}, form({ campaignId: "999", days: "mon" }))).error).toBeTruthy();
    expect(patches).toEqual([]);

    expect((await saveScheduleAction({}, form({ campaignId: "101", days: ["mon", "mon", "fri"] }))).ok).toBe(true);
    expect(patches[0].body).toEqual({ schedule: { days: ["mon", "fri"], use_system_schedule: false } });
  });
});
