# Architecture Research

**Domain:** Multi-tenant SaaS reselling one upstream API organization (Explee Public API, one master `X-API-Key`) to many paying customers, with a prepaid usage wallet
**Researched:** 2026-11-30
**Confidence:** HIGH for Explee behavior (read directly from `.planning/reference/explee-openapi.json`); MEDIUM-HIGH for Paddle/Vercel specifics (official docs plus secondary sources); HIGH for ledger/tenancy patterns (standard practice)

---

## Explee Facts That Shape the Architecture (verified in the spec)

These come from the OpenAPI descriptions. They decide most of the design below.

| # | Fact (source: spec) | Architectural consequence |
|---|---------------------|---------------------------|
| F1 | `GET /me` returns `key.project_ids` (`null` = whole org) and `key.read_only`. A project-scoped key gets 403 `project_out_of_scope` on other projects and **403 `project_scoped_key` on organization-level endpoints**. **No endpoint creates API keys.** Keys are made by hand in the Explee dashboard. | Per-customer scoped keys can't be automated, and they can't call search, enrich, billing, project creation or the org-wide hot-leads feed anyway. **Use one master key, server-side only. Enforce tenant isolation in Outlead's database.** Hand-made scoped keys per project are a possible later defense-in-depth layer for inbox and campaign calls, not part of v1. |
| F2 | `POST /autogtm/projects` takes `{domain}` (or `no_website` answers) and returns `202` with `status: creating`. It is `ready` after about 1-2 minutes, or `failed`. Errors: `payment_required` 402 (the org has never paid), `project_exists` 409 (this org already has that domain, so a retry is safe), `domain_unavailable` 409 (free-mail domains, or domains used by several other orgs), `creation_in_progress` 429 (5 projects already creating). | **One Explee project per customer domain** is the tenancy unit, and it can be fully automated. The domain must be **globally unique across Outlead customers** (the org can hold only one project per domain). Provisioning is an async job with polling. The owner must top up Explee once before provisioning works at all. |
| F3 | Project budget: `PATCH /projects/{id}/budget` with `daily_budget_usd` as an **integer from 0 to 1000**. **`0` pauses all sending at once** and works with Auto-manage on or off. Campaign budget is 1-1000 and returns 409 while Auto-manage is ON. **Monthly cap ranges from 500 to 1,000,000 USD.** | **The project daily budget is the only usable spend lever.** The monthly cap's $500 minimum makes it useless as a wallet guard for small wallets; use it at most as a backstop. Allowed spend is quantized to whole dollars per day. |
| F4 | Auto-manage (`autopilot_enabled`) auto-approves lead lists at the end of the review window, starts campaigns and splits budget. `start` and campaign budget return 409 while it is ON. | **Outlead forces Auto-manage OFF** when it provisions a project, and a periodic drift check turns it OFF again if needed. Start and approve then happen only through Outlead, after a wallet check. |
| F5 | `GET /autogtm/billing/usage?days=N` returns spend per UTC day, **split by `project_id`** (`days[].projects[].spend_usd`, `emails_sent`, `linkedin_touches`). It is one org-wide call. | Outreach spend maps to customers directly, because project = customer. **One call every few minutes covers every tenant.** This feeds both the spend governor and reconciliation. |
| F6 | Data calls return `credits_charged` (1 credit = $0.01, fractional values such as 0.5 and 1.5 are possible) in their response metadata. Async tasks (batch enrich, find-and-enrich) have `credits_charged: null` until they complete. Find-and-enrich "holds worst-case credits up front (402 if insufficient)". | Data spend is metered **per call, synchronously**, from the response. Async jobs copy Explee's own model: **hold the worst case, capture the actual amount on completion**. Money is stored as integers in sub-cent units. |
| F7 | Webhooks: one per project (up to 20 per project), events `reply.received`, `hot_lead.received`, `lead.erased`, `meeting.*`. Signed with `X-Explee-Signature: t=<unix>,v1=<hex>`, an HMAC-SHA256 over `"<t>.<raw body>"`, with a separate secret per webhook. Failed deliveries (5xx/408/429) are retried for at least 6 hours. **Webhooks need the Standard plan or higher, otherwise 403.** The account is on the free plan today. | **Polling is the source of truth, and webhooks only lower latency.** `inbox/changes` (one cursor per project, about 1 minute lag) and `hot-leads?since=` (org-wide, fanned out by `project_id`) must work alone from day one. |
| F8 | Org-wide-by-default resources: **suppression lists apply to ALL projects unless `project_ids` is passed**. `hot-leads`, `campaigns` and `tasks` list across the org unless filtered. Dedup lists are org-level and only affect search. | Each of these is a **cross-tenant leak or blast-radius risk**. The gateway must always send `project_ids: [customerProject]` on suppression writes, always filter lists, and keep its own ownership rows for dedup lists and tasks. |
| F9 | Shared limits across all tenants: 10k req/h, 150 concurrent, **4 concurrent heavy reads**, 90 s timeout, 3 concurrent brief moderations per org, 100 campaign creates/h, 5 concurrent project creations, 200 attachment uploads/h per key. | Outlead needs a **shared limiter with per-tenant fair share**, so one customer can't starve the rest. Background sync should prefer org-wide calls (F5, hot-leads) over per-tenant calls. |
| F10 | One org balance pays for data and outreach. `GET /autogtm/billing` returns `send_status` (`ok`/`no_card`/`no_funds`). Campaigns show `billing_pause` when it runs out. | If the master balance runs dry, **every customer stops at once**. The admin console needs a master-balance monitor with an alert threshold. |
| F11 | `Idempotency-Key` header (24 h) is supported on campaign create and import, among others. Project create is idempotent by domain. | Every mutating Explee call that supports it gets an idempotency key derived from Outlead's own row id, so retries are safe. |

---

## Standard Architecture

### System Overview

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ BROWSER (customer UI / admin UI): never sees the Explee key or raw Explee ids │
└───────────────┬──────────────────────────────────────────────┬───────────────┘
                │ Server Actions / Route Handlers (session)    │ Paddle.js checkout
┌───────────────▼──────────────────────────────────────────────▼───────────────┐
│ NEXT.JS APP (Vercel)                                                          │
│  ┌──────────────┐  ┌───────────────────────────────────────────────┐          │
│  │ Auth + Tenant │→ │ Domain services (feature logic)               │          │
│  │ Guard         │  │ search · enrich · lists · projects · campaigns │          │
│  │ (account,     │  │ inbox · suppression · analytics · admin        │          │
│  │ subscription, │  └──────┬──────────────────────┬─────────────────┘          │
│  │ ownership)    │         │ 1. hold/capture      │ 2. owned-resource call     │
│  └──────────────┘  ┌──────▼──────────┐   ┌───────▼─────────────────────┐       │
│                    │ Wallet / Ledger │   │ Explee Gateway (ONLY module │       │
│                    │ + Price Book    │   │ with the key): limiter,     │       │
│                    └──────▲──────────┘   │ retries, idempotency, log   │       │
│                           │              └───────┬─────────────────────┘       │
│  ┌────────────────────────┴───────────┐          │                             │
│  │ Background: Job Runner (cron/min)  │──────────┤                             │
│  │ task poller · provisioner ·        │          │                             │
│  │ spend governor · reconciler ·      │          │                             │
│  │ inbox/hot-lead sync · drift check  │          │                             │
│  └────────────────▲───────────────────┘          │                             │
│  ┌────────────────┴───────────────────┐          │                             │
│  │ Webhook Ingress: /api/webhooks/    │          │                             │
│  │ paddle · explee/[hookId]           │          │                             │
│  │ verify → store raw → enqueue → 200 │          │                             │
│  └────────────────▲───────────────────┘          │                             │
└───────────────────┼──────────────────────────────┼─────────────────────────────┘
        Paddle ─────┤                              ▼
        Explee ─────┘                   Explee Public API (1 org, 1 key)
┌──────────────────────────────────────────────────────────────────────────────┐
│ POSTGRES (Supabase): accounts · subscriptions · wallets + ledger · holds ·    │
│ explee_projects/campaigns (ownership map) · tasks · inbox mirror · leads ·    │
│ webhook_events · jobs queue · explee_request_log · price_book · recon         │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Direction rule:** the browser talks only to Outlead. Domain services call the **Wallet** first and the **Gateway** second. Only the Gateway talks to Explee. Webhooks and cron never call domain UI code. They write to Postgres and enqueue jobs, and job handlers use the same domain services.

### Component Responsibilities

| Component | Owns | Talks to | Typical implementation |
|-----------|------|----------|------------------------|
| **Auth + Tenant Guard** | Session to `account_id`, active-subscription gate, admin role, **ownership resolution** (Outlead id to Explee id, or a 404) | Postgres | Supabase Auth with `@supabase/ssr`. `requireAccount()`, `requireActiveSub()`, `requireOwnedProject()` and `requireOwnedCampaign()` helpers, called first in every Server Action and Route Handler |
| **Explee Gateway** | The key (env var), typed client, shared rate/concurrency limiter, heavy-read semaphore (4), retry with backoff on 429/503 `Retry-After`, `Idempotency-Key`, error mapping, request log (account, path, status, credits, ms) | Explee only | `src/server/explee/*` marked `import 'server-only'`. Types generated with `openapi-typescript` from the saved spec, plus a thin `fetch` wrapper. Its functions accept **owned-resource objects**, not raw ids (see Pattern 2) |
| **Wallet / Ledger** | Balance, holds, captures, releases, top-ups, refunds, adjustments. Enforces "never below zero" | Postgres only | Append-only `wallet_ledger` plus a `wallets` row locked with `SELECT … FOR UPDATE` in Postgres functions (RPC), with a DB `CHECK` constraint |
| **Price Book** | Explee unit cost by action, markup, and the conversion from Explee cost to customer charge | Wallet | `price_book` table with `effective_from`. Explee's live `email_price_usd` (from `/autogtm/billing`) is checked against it by the reconciler |
| **Spend Governor** | Keeping each project's Explee **daily budget** at or below what the wallet can cover. Daily outreach holds. Pausing (budget 0) when the wallet runs out or the subscription lapses | Wallet, Gateway, Postgres | A job every 5 min, plus an inline call whenever the customer changes a budget, starts a campaign, tops up or cancels |
| **Reconciler** | Turning Explee's real spend into ledger captures (outreach), and comparing Outlead charges with Explee cost (margin report and drift alerts) | Gateway (`billing/usage`, `billing/activity`, `billing`, `tasks`), Wallet | Job every 5-15 min for intraday captures, plus a nightly full-window job (`days=7`) |
| **Job Runner** | Durable background work: async task polling, project provisioning, inbox sync, governor, reconcile, webhook event processing | Everything server-side | A Postgres `jobs` table claimed with `FOR UPDATE SKIP LOCKED`, driven by a Vercel Cron route every minute (needs Vercel **Pro**, since Hobby allows only daily crons) |
| **Webhook Ingress** | Signature check, idempotent storage of raw events, fast 200 | Postgres (`webhook_events`, `jobs`) | `/api/webhooks/paddle` (`Paddle-Signature: ts=…;h1=…`, HMAC over `ts:rawBody`) and `/api/webhooks/explee/[hookId]` (per-project secret, HMAC over `t.rawBody`). Read the raw body with `await req.text()` before parsing |
| **Billing (Paddle)** | Subscription mirror, top-up transactions, customer portal link | Paddle API, Wallet | Paddle Billing with Paddle.js overlay checkout. `custom_data: {account_id, kind}` on every checkout. Webhooks are the source of truth |
| **Inbox Mirror** | A local list of conversations per project (needs_reply, intent, status, last message), the hot-leads feed, notes and status cache | Gateway, Postgres | Upsert on `(explee_project_id, person_id)`. Full threads and attachments are **read live** through the Gateway, not mirrored |
| **Admin Console** | All accounts, subscriptions, wallets, usage against Explee cost, master balance and `send_status`, reconciliation diffs, request log, manual ledger adjustments | Postgres, Gateway (read-only org calls) | `/admin` route group behind a `role = 'admin'` check. Writes only through audited ledger adjustments |

---

## Core Data Model

Money is stored as `bigint` **micro-USD** (1 USD = 1,000,000). Explee credits are fractional (0.5, 1.5) and 1 credit = $0.01 = 10,000 micro-USD, so integers stay exact. Never use floats.

```
accounts            id PK, owner_user_id (auth.users, UNIQUE in v1), company_domain, status,
                    created_at
admin_users         user_id PK                              -- owner(s) only
subscriptions       account_id PK/FK, paddle_customer_id, paddle_subscription_id UNIQUE,
                    status (active|trialing|past_due|paused|canceled), current_period_end,
                    updated_from_event_at                   -- ignore out-of-order events

wallets             account_id PK, balance_micros bigint, held_micros bigint,
                    CHECK (held_micros >= 0), CHECK (balance_micros - held_micros >= 0)  -- hard stop
wallet_ledger       id, account_id, entry_type (topup|capture|refund|chargeback|adjustment|
                    promo), amount_micros (signed), hold_id NULL, ref_type, ref_id,
                    idempotency_key UNIQUE, explee_cost_micros NULL, created_by, created_at
wallet_holds        id, account_id, amount_micros, captured_micros, status (open|captured|
                    released|unresolved), purpose (search|enrich|batch|find_enrich|
                    outreach_day), ref_type/ref_id (task_id, project+date), expires_at
price_book          action PK+effective_from, explee_unit_cost_micros, markup_bps,
                    customer_unit_price_micros

explee_projects     id PK, account_id FK, explee_project_id UNIQUE, domain UNIQUE,
                    status (creating|ready|failed|suspended), autopilot_enforced_off bool,
                    customer_daily_budget_usd int,  -- what the customer asked for
                    applied_daily_budget_usd int,   -- what the governor set on Explee
                    webhook_id, webhook_secret_enc, inbox_cursor, inbox_synced_at
explee_campaigns    id PK, account_id, project_id FK, explee_campaign_id UNIQUE, name,
                    status_cache, status_reason_cache, archived, updated_at
explee_tasks        id PK, account_id, kind (batch_enrich|find_enrich|import|project_create),
                    explee_task_id UNIQUE, idempotency_key, hold_id, status, credits_charged,
                    result_ref, next_poll_at, attempts
outreach_spend_daily account_id, explee_project_id, utc_date, PK(project,date),
                    explee_spend_micros_seen, emails_sent, charged_micros, hold_id

saved_leads / lead_lists / lead_list_items   account-owned search and enrich results (CSV export)
suppression_lists   id, account_id, kind (people|companies), explee_list_name UNIQUE,
                    explee_project_ids int[]   -- always [own project], never NULL
dedup_lists         id, account_id, explee_list_id UNIQUE, name

inbox_conversations explee_project_id, person_id, PK(project, person), account_id,
                    campaign_id, needs_reply, latest_intent, lead_status, last_message_at
hot_leads           explee_project_id, person_id, PK, account_id, became_hot_at, payload jsonb

webhook_events      id, source (paddle|explee), external_id UNIQUE(source, external_id)
                    -- paddle event_id / explee delivery_id
                    payload jsonb, received_at, processed_at, error
jobs                id, kind, payload jsonb, run_at, locked_until, attempts, last_error,
                    dedupe_key UNIQUE NULL
explee_request_log  id, account_id NULL, method, path, status, duration_ms, credits_charged,
                    error_code, created_at          -- admin and debugging, prune after 30-90 days
recon_runs          id, window, explee_total_micros, outlead_charged_micros, diff_micros,
                    details jsonb
```

Every customer-facing table carries `account_id`. Enable Supabase **RLS** as a second line of defense (`account_id = current account`), but server code is the primary enforcement point. The Explee calls run with a service role and only see what the guard resolved.

---

## Recommended Project Structure

```
src/
├── app/
│   ├── (marketing)/            # public pages, pricing
│   ├── (auth)/                 # login, signup
│   ├── (app)/                  # customer app: requires session + active subscription
│   │   ├── onboarding/         # enter domain → provision project
│   │   ├── search/  enrich/  lists/
│   │   ├── campaigns/[id]/     # review, copy, preview, approve, start/stop
│   │   ├── inbox/  hot-leads/  suppression/
│   │   └── billing/            # wallet, top-up, spend history, subscription
│   ├── admin/                  # admin-role only
│   └── api/
│       ├── webhooks/paddle/route.ts
│       ├── webhooks/explee/[hookId]/route.ts
│       └── cron/tick/route.ts  # claims due jobs (CRON_SECRET header check)
├── server/                     # all server-only code ('server-only' import)
│   ├── explee/                 # gateway.ts, limiter.ts, types.gen.ts (openapi-typescript), errors.ts
│   ├── tenancy/                # guards: requireAccount, requireActiveSub, requireOwned*
│   ├── wallet/                 # ledger.ts (calls SQL RPCs), pricing.ts
│   ├── spend/                  # governor.ts, reconcile.ts
│   ├── jobs/                   # queue.ts, handlers/{taskPoll,provision,inboxSync,...}.ts
│   ├── billing/                # paddle.ts (verify, map events)
│   └── features/               # search.ts, enrich.ts, campaigns.ts, inbox.ts ... (domain services)
supabase/migrations/            # tables, RLS, wallet_* plpgsql functions
test/explee-mock/               # fixture server from the OpenAPI spec (Explee has no sandbox)
```

### Structure Rationale

- **`server/explee/` is the only import site of `EXPLEE_API_KEY`.** Enforce this with an ESLint `no-restricted-imports` rule for client and feature code, plus `server-only`. That is a reviewable boundary.
- **`server/features/` holds the guard → hold → gateway → capture sequence**, so Server Actions stay thin and the same code runs from jobs.
- **Wallet math lives in SQL functions.** Atomicity and the non-negative check belong to the database, not to app code that races across serverless instances.
- **`test/explee-mock/`**: every real Explee call costs real money and there is no sandbox. Phases need a mock to build against.

---

## Architectural Patterns

### Pattern 1: Hold → Call → Capture/Release (pre-authorization)

**What:** Before any billable Explee call, reserve the **worst-case** customer price in the wallet. After the call, capture the actual price (based on `credits_charged` × markup) and release the rest.
**When to use:** Every billable call. Sync (search, enrich email/phone) settles in one request. Async (batch enrich, find-and-enrich) settles when the task poller sees `completed` or `failed`.
**Trade-offs:** The customer briefly sees a reduced "available" balance. That is the price of a hard stop that is safe under concurrency.

```sql
-- supabase/migrations/..._wallet.sql (sketch)
create function wallet_hold(p_account uuid, p_amount bigint, p_purpose text, p_ref text, p_idem text)
returns uuid language plpgsql as $$
declare h uuid;
begin
  perform 1 from wallets where account_id = p_account for update;      -- serialize per tenant
  update wallets set held_micros = held_micros + p_amount where account_id = p_account;
  -- CHECK (balance_micros - held_micros >= 0) raises here if funds are short → map to 402
  insert into wallet_holds(account_id, amount_micros, purpose, ref_id, status)
    values (p_account, p_amount, p_purpose, p_ref, 'open') returning id into h;
  return h;
end $$;
-- wallet_capture(hold, actual): held -= hold.amount; balance -= actual; insert ledger(capture, -actual)
-- wallet_release(hold): held -= hold.amount; status = released
```

```typescript
// server/features/enrich.ts
const acct = await requireActiveSub();
const worst = price('enrich_email_premium', 1);                 // micro-USD
const hold = await wallet.hold(acct.id, worst, 'enrich', reqId); // throws InsufficientFunds → 402 UI
try {
  const r = await explee.enrichEmail(body);
  await wallet.capture(hold, chargeFor('enrich_email', r.metadata.credits_charged));
  return r;
} catch (e) {
  if (isDefinitelyNotCharged(e)) await wallet.release(hold);    // 4xx before work
  else await wallet.markUnresolved(hold, e);                     // timeout/5xx → reconciler or admin decides
  throw e;
}
```

### Pattern 2: Owned-resource handles (tenant isolation by type)

**What:** Gateway functions never accept raw Explee ids from the request. They accept `OwnedProject` and `OwnedCampaign` objects that only the guard can create, after a DB lookup of `(account_id, outlead_id)`. Any miss returns 404, the same way Explee hides foreign ids.
**When to use:** Every proxied call that has a path or body id: campaigns, inbox, budgets, suppression `project_ids`, webhooks, tasks.
**Trade-offs:** One extra indexed DB read per call, which costs almost nothing.

```typescript
type OwnedCampaign = { readonly __owned: unique symbol; accountId: string; exProjectId: number; exCampaignId: number };
export async function requireOwnedCampaign(accountId: string, campaignId: string): Promise<OwnedCampaign> {
  const row = await db.campaign.findFirst({ where: { id: campaignId, accountId, archived: false } });
  if (!row) notFound();
  return row as unknown as OwnedCampaign;
}
// gateway: replyInThread(c: OwnedCampaign, personId: string, body) — the person_id is scoped by Explee to the campaign path
```

Also, **never** expose a generic `/api/explee/[...path]` passthrough. Every Explee capability gets an explicit, guarded function.

### Pattern 3: Spend Governor via daily budget reservation (outreach)

**What:** Outreach can't be pre-authorized per email, because Explee sends over hours. The only reliable ceiling is the project's integer `daily_budget_usd`, and Explee never spends above it in a UTC day. So:
1. `applied = min(customer_daily_budget, floor(available_micros / customer_price_per_usd_of_explee_spend))`. If `applied < 1`, set it to `0`, which pauses.
2. At the start of each UTC day (or on any change), place an `outreach_day` hold of `applied × markup` for that project and date, then `PATCH /projects/{id}/budget` to `applied`.
3. Every 5 min, a single org-wide `GET /autogtm/billing/usage?days=2` call yields per-project `spend_usd`. Capture the delta since the last read against the day's hold.
4. At day rollover, do a final capture for yesterday (re-read `days=2` to pick up late rows), release the remainder, and open today's hold.
5. Triggers that re-run the governor at once: top-up, budget edit, campaign start, subscription change (`canceled`/`past_due` set the budget to 0), refund or chargeback.

**Why it is safe:** the most Explee can spend for a customer today equals the hold already taken, so the wallet can't go negative from outreach. The remaining risks are an Explee price change (the reconciler compares `email_price_usd`) and possible intraday overshoot of the budget ceiling, which needs live verification (see Open Questions).
**Trade-offs:** Whole-dollar granularity, and a customer with $3 left can send at most about $3 of Explee spend that day. That is acceptable.

### Pattern 4: Webhook = doorbell, poll = ledger

**What:** Store incoming webhooks idempotently (`UNIQUE(source, external_id)`) and return 200 within milliseconds. Do the work in a job. Pollers with stored cursors (`inbox/changes` per project, `hot-leads?since=` org-wide, task status) are the source of truth. A webhook only schedules the next poll for that project to run now.
**When to use:** All Explee events (webhooks may be unavailable on the plan, F7), Paddle events, and async tasks.
**Trade-offs:** Slightly more code, but nothing is lost when webhooks are down, unpaid or misconfigured.

### Pattern 5: Org-wide fetch, tenant fan-out

**What:** For background sync, prefer one org-level call and route the results by `project_id` to `account_id` using `explee_projects`. Examples: `billing/usage` (split by project), `hot-leads` (has `project_id`), `GET /tasks` (match `explee_task_id`). Drop any row whose project isn't mapped and log it, because it means an unmanaged project such as the owner's own designkhan.com.
**When to use:** Anything polled on a schedule. It keeps the shared 10k req/h budget roughly flat as tenants grow. Per-project `inbox/changes` is the main exception: poll it every 2-5 min per active project and only for projects with running or listening campaigns.

---

## Data Flow

### Request flow (sync billable call)

```
UI action → Server Action
  → requireActiveSub() → requireOwned*()          (404 if not theirs)
  → wallet.hold(worst case)                       (402 → "Top up" UI)
  → explee gateway (limiter → fetch → log)
  ← response + credits_charged
  → wallet.capture(actual × markup) / release
  → persist results (saved_leads, campaigns cache)
← UI renders (no Explee key or foreign ids ever reach the browser)
```

### Key Data Flows

1. **Signup and subscription:** sign up (Supabase) → `accounts` row → Paddle checkout with `custom_data.account_id` → `subscription.created/activated` webhook → `subscriptions` → the guard unlocks `(app)`. `past_due`/`canceled` → the governor sets every project budget of the account to 0. The UI goes read-only except billing.
2. **Wallet top-up:** Paddle one-time price checkout (`custom_data.kind = 'topup'`) → `transaction.completed` webhook → `wallet_ledger(topup, +amount)` with `idempotency_key = paddle txn id` → governor re-run. Refunds and chargebacks (`adjustment.*`) produce a negative ledger entry. If that drives available funds below 0, the governor pauses and the account is flagged in admin. The `CHECK` constraint must allow this one path, for example by applying chargebacks as an adjustment that may go negative under an admin-only function.
3. **Project provisioning:** onboarding domain → check `explee_projects.domain` uniqueness → `POST /autogtm/projects` → row `creating` → provisioning job polls `GET /projects/{id}` every 20 s → on `ready`: **set budget to 0 → autopilot OFF → (if the plan allows) create webhook and store the encrypted secret → import the suggested campaigns into `explee_campaigns`**. Handle `domain_unavailable` and `failed` with clear UX and an admin override path.
4. **Campaign lifecycle:** create (with `Idempotency-Key`) → edit (`PATCH`) → preview copy → `start` (search, free) → status `review` → customer approves → **governor check (wallet ≥ one day at the applied budget)** → `approve` → `outreach`. Stop is always allowed and sent straight through. Status is refreshed from `GET /campaigns?project_id=` and `/campaigns/{id}/status`, whose `allowed_actions` drives which UI buttons are enabled.
5. **Async enrichment:** hold worst case (for example, 100 contacts × 5 credits × markup) → `POST /enrich/email/batch` or `/find-and-enrich` → `explee_tasks` row → poller with backoff (`next_poll_at`) → `completed`: capture `credits_charged`, store results. `failed`: release. Stuck longer than N hours: mark unresolved and alert the admin.
6. **Inbox:** webhook `reply.received` (if available) or cron → `inbox/changes?cursor=` per project → upsert `inbox_conversations` → UI list from the DB. Opening a thread reads it live (`GET /campaigns/{c}/inbox/{person}`). Reply, note and status calls go through the guard. Attachments are uploaded through the server and downloads use the 5-minute signed URL Explee returns (safe to hand to the browser, since it carries no key). `lead.erased` deletes local PII for that person.
7. **Reconciliation (nightly):** Σ captured outreach per project per day vs `billing/usage` per project per day. Σ data captures vs Explee's `credits_charged` from the request log and tasks. Org-level Explee spend vs the sum over mapped projects, where the gap is unmanaged usage. Store the results in `recon_runs`, and the admin sees margin and any drift.

### State management (frontend)

Server Components read from Postgres. Mutations are Server Actions followed by `revalidatePath`. Inbox and task progress use light polling (`router.refresh()` every 10-30 s on those pages). No client-side state library is needed for v1.

---

## Suggested Build Order

Dependencies drive this order. **Never ship "start/approve campaign" before the Spend Governor exists.**

| # | Phase | Builds | Depends on | Why here |
|---|-------|--------|------------|----------|
| 1 | Foundation | Next.js + Supabase Auth, `accounts`, `admin_users`, **Explee Gateway skeleton** (key in env, limiter, request log, `GET /me`, `/billing/balance`, `/autogtm/billing`), the mock server, the admin page showing master balance and `send_status` | none | Every later phase uses the gateway and guard. Shows early that the key never leaves the server |
| 2 | Subscriptions | Paddle sandbox, webhook ingress pattern (`webhook_events`, signature check, jobs table + cron tick), `subscriptions`, access gating | 1 | The webhook/job infrastructure is reused by wallet, Explee events and pollers |
| 3 | Wallet | `wallets`/`ledger`/`holds` SQL functions, `price_book`, top-up checkout plus webhook, balance and history UI, admin adjustments | 2 | Every billable feature needs hold/capture |
| 4 | Metered data | Search (NL to filters, companies, people), single enrich email/phone, saved lists, CSV export, dedup lists owned per account | 3 | Simplest billable flows (sync), and they prove Pattern 1 end to end |
| 5 | Async jobs | Batch enrich, find-and-enrich, task poller, unresolved-hold handling | 3, 2 (jobs) | Adds the async hold lifecycle |
| 6 | Projects and campaigns (no sending) | Provisioning job (budget 0, autopilot OFF), campaigns create/edit/preview/start-search/review, import own list, ownership map, drift check | 1, 2. **Requires the owner to have paid Explee once (402 otherwise)** | Tenancy unit plus everything that is free on Explee |
| 7 | Spend governor and sending | Daily budget reservation, approve/start gated on the wallet, `billing/usage` intraday capture, day rollover, subscription-lapse pause, nightly reconciliation | 3, 6 | The core money-safety piece. Unlocks real outreach |
| 8 | Inbox and engagement | Inbox mirror (cursor sync), thread read/reply/attachments, notes, status, hot-leads feed, suppression lists (always `project_ids`), optional Explee webhooks, `lead.erased` handling | 6 (7 for live data) | Needs running campaigns to produce real data |
| 9 | Analytics and admin console | Project and campaign analytics, spend history, admin: all tenants, margin vs Explee cost, recon diffs, request log, alerts | 3, 7 | Reads data that earlier phases produce |

Phases 4-5 and phase 6 can run in parallel after phase 3, as long as phase 6 doesn't expose start/approve until phase 7.

---

## Scaling Considerations

| Scale | Architecture adjustments |
|-------|--------------------------|
| 0-100 customers | A single Next.js monolith on Vercel Pro, Supabase Postgres, Postgres jobs table plus a 1-minute cron. Enough. |
| 100-1,000 customers | **The Explee shared quota breaks first (10k req/h, 4 heavy-read slots).** Move to webhooks (Standard plan) for inbox triggers, poll inbox only for projects with recent activity, use per-tenant token buckets in the limiter (a Postgres or Upstash Redis counter), and cache search results per account. |
| 1,000+ customers | Ask Explee for higher org limits or several orgs (sharding customers across org keys, with `explee_org_id` on `explee_projects`). Move jobs to a real queue (for example Inngest or QStash). Prune or partition `explee_request_log`. |

### Scaling priorities

1. **First bottleneck: shared Explee rate limits and concurrency.** Fix with Pattern 5, webhooks, and fair-share limiting.
2. **Second bottleneck: master Explee balance and cash flow.** The owner prepays Explee for everyone. Alert at a threshold, and keep the Explee balance above the sum of all open holds plus a buffer.

---

## Anti-Patterns

### Anti-Pattern 1: Generic proxy route
**What people do:** Build `/api/explee/[...path]` that forwards any call with the master key.
**Why it's wrong:** Any logged-in customer can reach any project, campaign, suppression list or billing endpoint in the org.
**Do this instead:** Write explicit, guarded functions per capability that take owned-resource handles (Pattern 2).

### Anti-Pattern 2: Charge after the call (or decrement a balance column)
**What people do:** Call Explee, then `UPDATE wallets SET balance = balance - x`.
**Why it's wrong:** Concurrent requests overspend, and the result has no audit trail. A failure between the call and the update means free usage.
**Do this instead:** Hold → call → capture, using an append-only ledger, row locks and a DB CHECK.

### Anti-Pattern 3: Trusting Explee guardrails for the wallet
**What people do:** Rely on the monthly cap or Auto-manage to keep spend in line.
**Why it's wrong:** The monthly cap minimum is $500. Auto-manage starts and approves campaigns by itself.
**Do this instead:** Force Auto-manage OFF and treat the integer project daily budget, owned by the governor, as the only ceiling.

### Anti-Pattern 4: Forgetting org-wide defaults
**What people do:** Create a suppression list without `project_ids`, or list hot-leads, campaigns or tasks without a filter.
**Why it's wrong:** One customer's do-not-contact list silently suppresses every other customer, and feeds leak cross-tenant data.
**Do this instead:** Make the gateway's suppression functions *require* an `OwnedProject` and always send `project_ids`. Filter every list and drop unmapped rows.

### Anti-Pattern 5: Webhook-only sync
**What people do:** Build the inbox around Explee webhooks.
**Why it's wrong:** The free plan returns 403. Deliveries stop retrying after about 6 hours. Only events after subscription are sent.
**Do this instead:** Cursor polling as the source of truth, with webhooks as acceleration (Pattern 4).

### Anti-Pattern 6: Testing against live Explee
**What people do:** Develop features by calling the real API.
**Why it's wrong:** Real money, a shared quota with paying customers, and a tiny balance today ($1.84 outreach, 184 credits).
**Do this instead:** Use a mock server from the OpenAPI spec for development and CI, plus a short, budgeted live smoke test per phase.

### Anti-Pattern 7: Floats and Explee ids as primary keys
**What people do:** Store `spend_usd` as `numeric` or float math in JS, and key tenant data by Explee ids alone.
**Why it's wrong:** Rounding drift in the ledger. An Explee id gets reused or remapped (for example after a project `failed` and is recreated).
**Do this instead:** bigint micro-USD. Outlead UUIDs as primary keys, with Explee ids as UNIQUE mapped columns.

---

## Integration Points

### External Services

| Service | Integration pattern | Notes |
|---------|---------------------|-------|
| Explee Public API | Server-only gateway, master key, typed from the saved spec | No sandbox. 90 s timeout (within Vercel Pro function limits). `Retry-After` on 429/503. Brief moderation `PATCH` can take up to about 85 s, so run it as a job or with an extended `maxDuration` |
| Explee webhooks | Per-project webhook, URL `/api/webhooks/explee/{our_hook_uuid}`, secret stored encrypted | Standard plan or higher. Verify `t=,v1=` HMAC over `t.rawBody`. Dedupe on `delivery_id` |
| Paddle Billing | Paddle.js checkout, server SDK for portal links and lookups, webhooks as truth | Verify `Paddle-Signature` (`ts=…;h1=…`, HMAC-SHA256 over `ts:rawBody`, possibly several `h1` values during secret rotation). Events can arrive out of order, so compare `occurred_at`. Use the sandbox until launch |
| Supabase | Postgres + Auth + RLS (defense in depth) | Wallet logic as plpgsql RPCs. Use the service role only on the server |
| Vercel | Hosting + Cron | **Pro plan required** for 1-minute crons (Hobby is daily only) |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| Features ↔ Gateway | Direct function calls with owned handles | The only path to Explee |
| Features ↔ Wallet | SQL RPC (hold/capture/release) | Must run before the gateway call for billable actions |
| Webhooks/Cron ↔ Features | `jobs` table, with handlers calling feature services | Ingress does no business logic |
| Governor ↔ Explee | Gateway `setProjectBudget(owned, usd)` | The only writer of project budgets. The customer's budget edits go through the governor |
| Admin ↔ everything | Read-only queries; writes only through audited `wallet_adjust` | Admin role check on every admin route |

---

## Open Questions (need live verification or Explee confirmation)

- **Budget ceiling strictness:** can a project's spend exceed `daily_budget_usd` intraday (in-flight sends, follow-ups, emails verified at send time)? This sets the safety margin on outreach holds.
- **`billing/usage` freshness:** how quickly does per-project `spend_usd` update? This sets the governor's polling interval and the size of uncaptured exposure.
- **Default budget for a new project:** is it 0, null or a positive value? The provisioner sets 0 right away regardless, but the race window should be confirmed.
- **Scoped keys in the dashboard:** can the owner create project-scoped keys there? Useful later for defense in depth on inbox and campaign calls.
- **Person scoping:** does Explee 404 when a `person_id` doesn't belong to the `campaign_id` in the path? This is assumed in Pattern 2 and should be verified with a negative test.
- **Plan tier:** webhooks need Standard or higher. Confirm the owner's planned Explee plan and whether the sending, mailboxes and domain ordering costs per project should be passed on to customers.
- **Reseller terms:** Explee's acceptance of white-label resale, and of the "a domain several other organizations already use" rule for agencies.

## Sources

- `.planning/reference/explee-openapi.json`: `GET /me` (`MeKey`), `POST /autogtm/projects`, `PUT …/monthly-cap`, `PATCH …/budget` (`SetProjectBudgetBody`), `PATCH …/autopilot`, `POST /autogtm/webhooks` (`CreatedWebhook.secret`), `GET /autogtm/billing[/usage|/activity]` (`UsageProject`), `GET …/inbox/changes`, `GET /autogtm/hot-leads`, `GET /tasks` (`TaskItem`), `SearchMetadata`, `EnrichEmailMetadata`, batch/find-and-enrich pricing (HIGH)
- `.planning/reference/explee-api-guide.md`: workflows, suppression-list scoping, statuses (HIGH)
- [Paddle signature verification](https://developer.paddle.com/webhooks/signature-verification) (HIGH); [DEV: Paddle raw-body pitfalls](https://dev.to/eventdock/how-to-verify-paddle-billing-webhook-signatures-and-the-raw-body-bug-that-breaks-them-2a14) (LOW, retry timing unverified)
- [Vercel Cron usage and pricing](https://vercel.com/docs/cron-jobs/usage-and-pricing) (HIGH: Hobby once per day, Pro once per minute)
- Ledger, hold and tenancy patterns: standard payments and multi-tenant practice (MEDIUM, not tied to one source)

---
*Architecture research for: multi-tenant reseller SaaS on the Explee Public API*
*Researched: 2026-11-30*
