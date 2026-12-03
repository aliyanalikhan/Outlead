import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import * as gateway from "@/server/gateway";
import { lookUpEmail, searchLeads } from "@/server/leads/actions";
import {
  approveCampaignAction,
  createProjectAction,
  resumeCampaignAction,
  setAutoManageAction,
  setBudgetAction,
  startSearchAction,
} from "@/server/outreach/actions";
import {
  saveAutoReplyAction,
  saveEmailSequenceAction,
  saveMyCopyAction,
  saveProfileAction,
  saveScheduleAction,
  saveTargetingAction,
  setMyCopySourceAction,
} from "@/server/setup/actions";
import { pushForAccount, syncOutreach } from "@/server/outreach/service";
import { truncateAll } from "../setup/db";

const session = vi.hoisted(() => ({ user: { id: "" } }));
vi.mock("@/server/session", () => ({
  requireUser: vi.fn(async () => session.user),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const CANARY_KEY = "canary-secret-key-98765";
const NEWLINE_KEY = "canary-secret\nkey-newline";
// Every mode walks every action against a remote database.
vi.setConfig({ testTimeout: 900_000 });
let accountId: string;

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

beforeEach(async () => {
  await truncateAll();
  const userId = randomUUID();
  session.user = { id: userId };
  await pool.query(
    `insert into "user" (id, name, email, company, terms_version) values ($1, 'A', $2, 'A', 'v')`,
    [userId, `${userId}@example.test`],
  );
  accountId = await ensureAccount(userId);
  await pool.query("update wallets set balance_micros = 100000000 where account_id = $1", [accountId]);
  await pool.query(`insert into price_book values
    ('people_search', now() - interval '1 day', 10000, 2000, 12000),
    ('email_lookup_basic', now() - interval '1 day', 15000, 2000, 18000),
    ('email_send', now() - interval '1 day', 1000000, 2000, 1200000)`);
  await pool.query(
    `insert into explee_projects (account_id, domain, status, explee_project_id) values ($1, 'acme.com', 'ready', 7)`,
    [accountId],
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("key and branding leak prevention", () => {
  it("never leaks the provider key, name, or signed URLs in logs, actions, or gateway", async () => {
    const logs: string[] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, level).mockImplementation((...args) => {
        logs.push(args.map((a) => String(a)).join(" "));
      });
    }

    const modes = [
      () => Response.json({ message: `ExPlEe ${CANARY_KEY} https://signed.explee.com/x` }, { status: 400 }),
      () => Response.json({ detail: `ExPlEe ${CANARY_KEY}` }, { status: 500 }),
      () => new Response(`not json ExPlEe ${CANARY_KEY}`, { status: 200 }),
      () => {
        throw new TypeError(`fetch failed with ${NEWLINE_KEY} ExPlEe`);
      },
    ];

    for (const mode of modes) {
      process.env.EXPLEE_API_KEY = mode === modes[3] ? NEWLINE_KEY : CANARY_KEY;
      vi.stubGlobal("fetch", vi.fn(async () => mode()));

      const form = (entries: Record<string, string>) => {
        const fd = new FormData();
        for (const [k, v] of Object.entries(entries)) fd.set(k, v);
        return fd;
      };

      const check = (val: unknown) => {
        const s = JSON.stringify(val) ?? "";
        expect(s).not.toContain(CANARY_KEY);
        expect(s).not.toContain(NEWLINE_KEY);
        expect(s).not.toMatch(/explee/i);
      };

      await pool.query("delete from request_counters");
      check(await createProjectAction({}, form({ domain: "new.com" })));
      await pool.query("delete from request_counters");
      check(await setBudgetAction({}, form({ budget: "10" })));
      await pool.query("delete from request_counters");
      check(await setAutoManageAction({}, form({ autoManage: "on" })));
      const campaign = form({ campaignId: "101", budget: "10", days: "mon", source: "project", body: "Hi" });
      for (const action of [
        approveCampaignAction,
        startSearchAction,
        resumeCampaignAction,
        saveProfileAction,
        saveTargetingAction,
        saveScheduleAction,
        saveEmailSequenceAction,
        saveMyCopyAction,
        setMyCopySourceAction,
        saveAutoReplyAction,
      ]) {
        await pool.query("delete from request_counters");
        check(await action({}, campaign));
      }

      await pool.query("delete from request_counters");
      check(await searchLeads({}, form({ jobTitle: "CEO", company: "SaaS" })));
      await pool.query("delete from request_counters");
      check(await lookUpEmail({}, form({ first_name: "A", last_name: "B", company_domain: "a.com" })));

      for (const fn of [
        () => gateway.listCampaigns(accountId),
        () => gateway.listInbox(accountId),
        () => gateway.listCampaignLeads(accountId, 101),
        () => gateway.getCampaignReview(accountId, 101),
        () => gateway.getCampaignStatus(accountId, 101),
        () => gateway.getCampaign(accountId, 101),
        () => gateway.getMyCopy(accountId, 101),
        () => gateway.getAutoReply(accountId),
        () => gateway.listHotLeads(accountId),
        () => gateway.listSuppressionLists(accountId, "people"),
      ]) {
        await fn().then(check, (e) => check(e instanceof Error ? e.message : e));
      }

      await syncOutreach(accountId).catch(() => {});
      await pushForAccount(accountId).catch(() => {});
    }

    const allLogs = logs.join("\n");
    expect(allLogs).not.toContain(CANARY_KEY);
    expect(allLogs).not.toContain(NEWLINE_KEY);
  });

  it("enforces route allowlist and server-only provider client imports", () => {
    const routes = walk("src/app")
      .filter((f) => path.basename(f) === "route.ts")
      .map((f) => path.relative("src/app", path.dirname(f)).replace(/\\/g, "/"))
      .sort();
    expect(routes).toEqual([
      "api/attachments/[campaignId]/[personId]/[attachmentId]",
      "api/auth/[...all]",
      "api/cron/tick",
      "api/webhooks/[provider]",
      "api/webhooks/paddle",
    ]);

    const importers = walk("src")
      .filter((f) => /\.(ts|tsx)$/.test(f))
      .filter((f) => readFileSync(f, "utf8").includes("explee/client"))
      .map((f) => f.replace(/\\/g, "/"));
    for (const file of importers) {
      expect(file.startsWith("src/server/")).toBe(true);
    }
  });
});
