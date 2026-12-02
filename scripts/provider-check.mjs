import path from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "https://api.explee.com/public/api/v1";

export async function request(fetchImpl, key, method, reqPath, body) {
  const isGet = method === "GET" && body === undefined;
  const isBudgetZero =
    method === "PATCH" &&
    /^\/autogtm\/projects\/\d+\/budget$/.test(reqPath) &&
    body &&
    typeof body === "object" &&
    Object.keys(body).length === 1 &&
    body.daily_budget_usd === 0;
  const isAutopilotOff =
    method === "PATCH" &&
    /^\/autogtm\/projects\/\d+\/autopilot$/.test(reqPath) &&
    body &&
    typeof body === "object" &&
    Object.keys(body).length === 1 &&
    body.autopilot_enabled === false;

  if (!isGet && !isBudgetZero && !isAutopilotOff) {
    throw new Error(`Refused unsafe provider request: ${method} ${reqPath}`);
  }

  const res = await fetchImpl(BASE + reqPath, {
    method,
    headers: { "X-API-Key": key, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "error",
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

export async function runChecks({ project, writeZero, thread } = {}, fetchImpl = fetch, key = "", log = console.log) {
  const safeLog = (...args) => {
    const line = args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ");
    log(key ? line.split(key).join("[REDACTED]") : line);
  };

  const me = await request(fetchImpl, key, "GET", "/me");
  safeLog("GET /me:", {
    status: me.status,
    plan: me.json?.plan,
    rate_limits: me.json?.rate_limits,
    read_only: me.json?.key?.read_only,
  });

  const billing = await request(fetchImpl, key, "GET", "/autogtm/billing");
  safeLog("GET /autogtm/billing:", {
    status: billing.status,
    billing_mode: billing.json?.billing_mode,
    send_status: billing.json?.send_status,
    email_price_usd: billing.json?.email_price_usd,
    matches_0_04: billing.json?.email_price_usd === 0.04,
  });

  const usage = await request(fetchImpl, key, "GET", "/autogtm/billing/usage?days=8");
  const days = Array.isArray(usage.json?.days) ? usage.json.days : [];
  safeLog("GET /autogtm/billing/usage?days=8:", {
    status: usage.status,
    day_count: days.length,
    total_usd: days.reduce(
      (s, d) => s + (Array.isArray(d.projects) ? d.projects.reduce((ps, p) => ps + (p.spend_usd ?? 0), 0) : 0),
      0,
    ),
  });

  const projects = await request(fetchImpl, key, "GET", "/autogtm/projects");
  const list = Array.isArray(projects.json?.projects) ? projects.json.projects : [];
  safeLog(
    "GET /autogtm/projects:",
    list.map((p) => ({ id: p.id, daily_budget_usd: p.daily_budget_usd })),
  );

  const missing = await request(fetchImpl, key, "GET", "/autogtm/projects/2147483647");
  safeLog("GET /autogtm/projects/2147483647:", { status: missing.status });

  if (project) {
    const p = await request(fetchImpl, key, "GET", `/autogtm/projects/${project}`);
    const a = await request(fetchImpl, key, "GET", `/autogtm/projects/${project}/autopilot`);
    safeLog(`Project ${project} before:`, {
      daily_budget_usd: p.json?.daily_budget_usd,
      autopilot_enabled: a.json?.autopilot_enabled,
      auto_reply_enabled: a.json?.auto_reply_enabled,
    });

    if (writeZero) {
      await request(fetchImpl, key, "PATCH", `/autogtm/projects/${project}/budget`, { daily_budget_usd: 0 });
      await request(fetchImpl, key, "PATCH", `/autogtm/projects/${project}/autopilot`, {
        autopilot_enabled: false,
      });
      const pAfter = await request(fetchImpl, key, "GET", `/autogtm/projects/${project}`);
      const aAfter = await request(fetchImpl, key, "GET", `/autogtm/projects/${project}/autopilot`);
      safeLog(`Project ${project} after write-zero:`, {
        daily_budget_usd: pAfter.json?.daily_budget_usd,
        autopilot_enabled: aAfter.json?.autopilot_enabled,
        auto_reply_enabled: aAfter.json?.auto_reply_enabled,
      });
    }
  }

  if (thread) {
    const t = await request(fetchImpl, key, "GET", `/autogtm/campaigns/${thread.campaignId}/inbox/${thread.personId}`);
    safeLog(`GET thread ${thread.campaignId}/${thread.personId}:`, { status: t.status });
  }
}

const isMain = path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  let project;
  let writeZero = false;
  let thread;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--project" && args[i + 1]) project = Number(args[++i]);
    else if (args[i] === "--write-zero") writeZero = true;
    else if (args[i] === "--thread" && args[i + 1] && args[i + 2]) {
      thread = { campaignId: args[++i], personId: args[++i] };
    } else {
      console.error(
        "Usage: node --env-file=.env.local scripts/provider-check.mjs [--project <id>] [--write-zero] [--thread <campaignId> <personId>]",
      );
      process.exit(1);
    }
  }
  const key = process.env.EXPLEE_API_KEY;
  if (!key) {
    console.error("EXPLEE_API_KEY is required.");
    process.exit(1);
  }
  await runChecks({ project, writeZero, thread }, fetch, key, console.log);
}
