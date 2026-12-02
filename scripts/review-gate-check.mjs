import path from "node:path";
import { fileURLToPath } from "node:url";
import { request } from "./provider-check.mjs";

// Read-only: every request below is a GET (request() refuses anything else). Prints codes and numbers only.
const MAX_CAMPAIGNS = 20;
const code = (v) => (typeof v === "string" && /^[a-z_]{1,40}$/.test(v) ? v : v == null ? "none" : "?");
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : "?");
const bool = (v) => (v === true ? "true" : v === false ? "false" : "?");
const actions = (v) => (Array.isArray(v) ? v.map(code).join(",") || "none" : "?");

export async function runReviewGateChecks({ project } = {}, fetchImpl = fetch, key = "", log = console.log) {
  const safeLog = (line) => log(key ? line.split(key).join("[REDACTED]") : line);
  const get = (p) => request(fetchImpl, key, "GET", p);

  const p = await get(`/autogtm/projects/${project}`);
  const a = await get(`/autogtm/projects/${project}/autopilot`);
  const budget = p.json?.daily_budget_usd;
  safeLog(
    `project ${project} status=${code(p.json?.status)} daily_budget_usd=${num(budget)} paused_for_review=${bool(p.json?.paused_for_review)}`,
  );
  safeLog(`autopilot_enabled=${bool(a.json?.autopilot_enabled)} auto_reply_enabled=${bool(a.json?.auto_reply_enabled)}`);

  const list = await get(`/autogtm/campaigns?project_id=${project}`);
  const campaigns = (Array.isArray(list.json?.campaigns) ? list.json.campaigns : []).slice(0, MAX_CAMPAIGNS);

  const rows = [];
  for (const c of campaigns) {
    const id = Number(c.id);
    if (!Number.isSafeInteger(id) || id < 1) continue;
    const s = await get(`/autogtm/campaigns/${id}/status`);
    const row = {
      id,
      status: code(c.status),
      reason: code(c.status_reason),
      state: code(s.json?.state),
      sending: bool(s.json?.sending_now),
      allowed: Array.isArray(s.json?.allowed_actions) ? s.json.allowed_actions.map(code) : null,
    };
    rows.push(row);
    safeLog(
      `campaign ${id} status=${row.status} status_reason=${row.reason} state=${row.state} sending_now=${row.sending} allowed_actions=${actions(row.allowed)}`,
    );
  }

  const listed = (r, action) => (r.allowed?.includes(action) ? "listed" : "not listed");
  const discovery = rows.find((r) => r.status === "discovery");
  const review = rows.find((r) => r.status === "review");
  const outreach = rows.find((r) => r.status === "outreach");
  const pending = rows.find((r) => r.status === "listening" && r.state === "awaiting_review");

  safeLog(`FINDING budget_now=${num(budget)}`);
  safeLog(`FINDING start_for_discovery_campaign=${discovery ? listed(discovery, "start") : "no discovery campaign to test"}`);
  safeLog(`FINDING approve_for_review_campaign=${review ? listed(review, "approve") : "none"}`);
  safeLog(`FINDING state_of_outreach_campaign=${outreach ? outreach.state : "none"}`);
  safeLog(
    `FINDING listening_with_pending_review=${pending ? `state=${pending.state} allowed_actions=${actions(pending.allowed)}` : "none"}`,
  );
  if (typeof budget === "number" && budget > 0) {
    safeLog("WARNING budget is above 0, so this readout is not the budget-0 case");
  }
}

const isMain = path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const project = args[0] === "--project" && /^\d{1,10}$/.test(args[1] ?? "") ? Number(args[1]) : 0;
  if (!project || args.length !== 2) {
    console.error("Usage: node --env-file=.env.local scripts/review-gate-check.mjs --project <id>");
    process.exit(1);
  }
  const key = process.env.EXPLEE_API_KEY;
  if (!key) {
    console.error("EXPLEE_API_KEY is required.");
    process.exit(1);
  }
  await runReviewGateChecks({ project }, fetch, key, console.log);
}
