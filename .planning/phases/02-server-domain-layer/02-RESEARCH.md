# Phase 2: Server Domain Layer - Research

**Researched:** 2026-12-01
**Domain:** prepaid-credit money layer, outreach spend governor, tenant-guarded provider gateway (Next.js 16 + Drizzle + Neon + Paddle Billing + Explee API)
**Confidence:** HIGH for the code analysis; MEDIUM for Paddle behaviour; LOW to MEDIUM for live Explee behaviour (nothing was called live)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Phase boundary and roadmap changes (verbatim; these win over ROADMAP.md and REQUIREMENTS.md)

The server enforces every money and customer-isolation rule before more customer screens can trigger them: a tenant-guarded gateway to the provider, held-then-captured charging from the customer's credits, Paddle refund and chargeback handling, the spend governor, and reconciliation.

Requirements: TEN-01..04, WAL-01, WAL-03, WAL-04, WAL-06, WAL-07, SPEND-01..03, and SUB-02 as replaced below.

- Pay as you go only. SUB-02 ("locked unless subscribed") is replaced by D-05 to D-08.
- SPEND-03 ("auto-manage stays off") is replaced by D-11.
- Success criterion 4's 5-minute governor is deferred as in D-09.
- Phase 0 gates are still open; see D-12.

**Built before this discussion, outside GSD** (plan from it, do not rebuild it): Paddle top-ups and refund handling, charging for people search and email lookup, and, uncommitted at the time of writing, projects from a domain, the campaign list and the daily budget hard stop.

### Locked Decisions

#### Running out of credit
- **D-01:** When credit can no longer cover the reservation for the daily budget, **shrink the budget** to what the credit covers. Stop (budget $0) only when it cannot cover the smallest budget. This changes current code, which stops completely.
- **D-02:** After a top-up, the customer's **chosen** daily budget is **restored automatically**, as soon as the payment arrives. The chosen budget must be stored separately from the budget in effect. A budget the customer lowered or set to $0 themselves is their choice and is not raised.
- **D-03:** Low-credit email when credit covers less than about **7 days** of the chosen daily budget (a fixed **$10** threshold when no budget is set), and again when sending is lowered or stopped. Once per crossing.
- **D-04:** The campaign reservation **comes first**: searches and lookups can only spend unreserved credit. Show available and reserved amounts.

#### Access without a subscription
- **D-05:** **Available credit alone** unlocks paid features. The $200 monthly fee is billed outside the app and the app does not check it.
- **D-06:** At $0 credit the customer can still see projects, campaigns, replies and history, and **can reply to leads**. Only paid actions are blocked.
- **D-07:** The owner suspends and restores accounts with a **command-line script** in this phase. Admin screens stay in Phase 5.
- **D-08:** A suspended customer is **view only**: login, data and billing history work; no sending, replies, paid actions or new top-ups. A payment that arrives anyway must still be recorded.

#### Going live
- **D-09:** Stay on free hosting for private testing: **one daily run plus a check when the customer opens Campaigns**, with a **3-day** reservation. Move to **Vercel Pro with 5-minute checks before the first paying customer** (the reservation can then shrink to about 2 days). The owner answered "free for now, what you recommend".
- **D-10:** Live testing against the real provider account uses **free calls only** (reads and $0 budgets). A paid test needs the owner to approve a spending limit first.
- **D-11:** **The customer can switch auto-manage on or off**; new projects start **off**. Outlead stores the choice and puts the provider back to it if it differs. When on, the provider may start campaigns and split the budget, still inside the reserved credit.
- **D-12:** Keep building while approvals are pending. The owner's position is that the provider offers its API for customers to use. Written white-label resale permission (GATE-02) and Paddle approval (GATE-01) are **not marked done**: an open API alone does not show resale under another brand is allowed. Confirm both in writing before any paying customer.

#### Refunds, chargebacks and overruns
- **D-13:** A **chargeback** suspends the account, stops sending and removes all remaining credit from that purchase, including credit reserved for campaigns. A reversed chargeback restores the credit; the owner restores the account by script.
- **D-14:** An owner-approved **refund** that needs reserved credit lowers or stops the campaign budget to free it, then removes the refunded amount. No suspension.
- **D-15:** Returned money that was **already spent** is recorded as a **debt**: the next top-up pays it first, and the owner can see it. — **Reversibility:** costly — needs new stored money state and changes how top-ups are credited.
- **D-16:** Sending **overruns** (for example a missed scheduled check) are **absorbed by the owner**: the customer's balance stops at $0, the overrun amount is recorded for the owner, and it never becomes customer debt.

### Claude's Discretion
- Fair sharing of the provider's rate limits between customers (TEN-04), cross-tenant test design (TEN-01), key and error leak tests (TEN-02, TEN-03), and the reconciliation design (SPEND-02).
- Email wording, the exact meaning of "about 7 days", and where the auto-manage switch appears (existing project page or Phase 4 screens).

### Deferred Ideas (OUT OF SCOPE)
- TEN-06 (owner approves a customer's first campaign, Phase 4): with auto-manage on, the provider could start a campaign without that approval. Phase 4 must close this, for example by locking the switch until approval.
- Vercel Pro, 5-minute checks and a paid database: before the first paying customer.
- A capped paid test on the real provider account: needs the owner's spending limit.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | State in working tree and what is left |
|----|-------------|----------------------------------------|
| TEN-01 | A customer can never see or act on another customer's projects, campaigns, leads, lists, tasks, inbox or attachments (server-side ownership checks; cross-customer tests) | Project ids come from own rows; campaign list double-filtered. Missing: gateway ownership resolvers for campaign/thread ids, path guard, cross-tenant suite |
| TEN-02 | The provider key is server-only and never in browser, responses, logs or errors | Single client with `server-only`. Missing: redirect and path hardening, leak tests |
| TEN-03 | No provider branding, links or raw error text reaches customers | Actions map errors to fixed copy. Missing: tests; never pass through provider `message`/`detail`/`hint` fields |
| TEN-04 | Shared rate limits spread fairly | Only per-account counters on two actions. Missing: org-wide ceiling, hourly per-account cap, concurrency cap, project-creation cap, usage-read cap |
| WAL-01 | Credit packs via Paddle; credited only after verified webhook, never twice | Done and tested. Left: D-15 debt repayment on top-up, inline governor, hide top-up when suspended |
| WAL-03 | Every billable action reserves first, refused when balance can't cover; never below zero | Done for search, lookup, daily budget. Missing: durable hold records; capture/release for every hold |
| WAL-04 | Usage charged at Outlead prices (owner-configurable markup) | Done via `price_book`. Nothing new except recording provider cost per hold |
| WAL-06 | Low-balance email before credits run out | Missing (D-03) |
| WAL-07 | Paddle refunds and chargebacks remove credits | Partial; has real bugs (see Findings F4, F5, F7, F8). Missing D-13, D-14, D-15 |
| SUB-02 (replaced by D-05..D-08) | Credit alone unlocks; $0 can view and reply; suspended is view only; owner script | D-05 done. Missing: reply operation, suspend script, view-only enforcement |
| SPEND-01 | Sending held to what credit covers; pauses when out, resumes after top-up | Stop-only today. Missing: shrink (D-01), restore (D-02), confirmed-upstream state (F1, F2) |
| SPEND-02 | Spend captured per customer during the day and reconciled nightly | Capture done. Missing: overrun record, 7-day drift record |
| SPEND-03 (replaced by D-11) | Customer-chosen auto-manage, default off, enforced upstream | Missing entirely |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- Next.js (TypeScript, App Router) + Postgres on Neon, Vercel. Webhook routes use `runtime = "nodejs"` and the raw body (`req.text()`). `proxy.ts`, not `middleware.ts`.
- Provider key stays in a server env var; all provider calls go through the server with tenant checks; no generic pass-through.
- Drizzle over `pg`; migrations use the unpooled URL; commit SQL migrations. No Supabase client, no RLS as the tenant boundary.
- Money is bigint micro-USD, integer math, append-only ledger, balance under `FOR UPDATE`. Hold, call, then capture or release. Customer usage never exceeds the wallet.
- Credit only from the verified `transaction.completed` webhook. Call credits "non-refundable usage credits", not a wallet with cash value.
- No Redis/BullMQ/Upstash; Postgres tables plus Cron. No TanStack Query, react-hook-form, axios, t3-env. zod on every server input.
- Vitest must cover ledger math, tenant-ownership guard, Paddle signature checks (and CSV escaper later).
- File edits go through a GSD command.
- `AGENTS.md`: read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code.
- CLAUDE.md suggests `openapi-fetch`; the code uses a 44-line hand-written client. Extend the existing client; do not add the generator in this phase.
- CLAUDE.md's subscription text is superseded by the pay-as-you-go decision.

## Summary

The money core already exists in the working tree and is sound in its main shape: one wallet row per account, balance and held amount with database checks, an append-only ledger, hold then capture for data calls, a once-only Paddle credit, and a daily-budget governor that charges upstream spend by running totals. The phase is an extension: roughly one migration, one shared "rebalance after any money change" function, a durable holds table, an adjustment record with debt, a small gateway module, and tests.

Reading the code found real problems that D-01..D-16 do not mention. The most serious: the budget push to the provider can race and leave a stale, higher budget live until the next check (up to about a day on free hosting); the reservation is released on the intended lowering, not a confirmed one; a Paddle tax refund removes credit the customer paid for; a `chargeback_warning` (which returns the money) is ignored; and data-call holds have no record, so a crashed or unclear request locks credit with no way to find it.

On the provider side, the saved spec answers some questions (budget `0` pauses all sending, auto-manage cannot be bypassed for the project total, usage reads share a limit of 4 concurrent, project creation is 20 per hour for the whole organization) and leaves others open (new-project default budget and auto-manage, intraday budget strictness, usage freshness, whether a `person_id` is scoped to its campaign, whether campaigns resume after a $0 budget is raised). Code must enforce both settings explicitly and must not rely on the open points.

**Primary recommendation:** make every wallet change end in one `rebalance(tx, accountId)` (debt, effective budget, reservation, alert level), push upstream through one converging `pushProject()` that records the confirmed value, and add no new packages.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Never-below-zero invariant | Database (checks, row lock) | API/Backend | Existing `CHECK`s are the last line of defence |
| Hold, capture, release, debt, reservation | API/Backend (`src/server/billing`, `outreach`) | Database | One locked transaction per money change |
| Tenant ownership of provider ids | API/Backend (gateway) | Database | Provider only isolates the organization, not our customers |
| Push budget/auto-manage upstream | API/Backend (after commit) | Cron | Never hold a DB transaction across HTTP |
| Scheduled capture, drift, expiry, emails | Vercel Cron route | jobs table | D-09: daily |
| Paddle money events | Webhook route (Node) | `waitUntil` for push | Paddle needs a 200 within 5 s |
| Rate-limit fairness | API/Backend + Postgres counters | — | No Redis; serverless instances share only the DB |
| Suspend/restore | CLI script | Cron route applies upstream | D-07; key stays on the server |
| Suspended/low-credit display | Server Components | — | No money logic in the browser |

## Current Code: What Exists and the Gap

Verbatim source values the plan must respect [VERIFIED: src/db/app-schema.ts]:

- line 37: `check("accounts_status_chk", sql`${t.status} in ('active','suspended')`)`
- line 58: `check("explee_projects_status_chk", sql`${t.status} in ('creating','ready','failed','suspended')`)`
- lines 89-90: `check("wallets_held_nonneg", sql`${t.heldMicros} >= 0`)`, `check("wallets_available_nonneg", sql`${t.balanceMicros} - ${t.heldMicros} >= 0`)`
- line 114: `sql`${t.entryType} in ('topup','capture','refund','chargeback','adjustment','promo')``
- line 156: `check("jobs_status_chk", sql`${t.status} in ('queued','running','done','dead')`)`
- `HOLD_DAYS = 3`, `MAX_BUDGET_USD = 1000` [VERIFIED: src/server/outreach/service.ts:13-14]

| Decision | Existing | Gap |
|----------|----------|-----|
| D-01 | `settle()` sets budget 0 when `free < target(budget)` (service.ts:200-205) | Compute largest affordable whole upstream dollar |
| D-02 | One column `daily_budget_usd`; UI says "set the budget again" (campaigns/page.tsx:89-91) | Add chosen budget; restore inside the top-up transaction; change copy; form shows chosen value |
| D-03 | none | Alert level on wallet + email job |
| D-04 | Searches already limited to `balance - held`; billing and campaigns pages show both | Keep; reserve before anything else can spend (rebalance in the same transaction as the top-up) |
| D-05 | no subscription check | none |
| D-06 | locked screens only when no project and no credit | Build guarded reply (server only) |
| D-07 | none | `scripts/account.mjs` |
| D-08 | `withCharge`, `createProject` refuse suspended; governor zeroes budget | Refuse all budget writes (F9), auto-manage, reply; hide top-up on `/app/billing` and `/pricing` (pass no checkout); suspended notice |
| D-09 | daily cron `0 3 * * *`, sync on Campaigns visit, 3 days | Keep. Add time budget to the cron sync |
| D-11 | autopilot never read or written | Column, switch, create-time and drift enforcement |
| D-13/14 | takes only unreserved credit; no suspend | Take reserved credit, shrink, suspend on chargeback |
| D-15 | logged only (`shortcut:` at credits.ts:108) | Debt column, adjustment record, repay in rebalance |
| D-16 | logged only (service.ts:177; charge.ts:67) | Store absorbed amounts |
| SC4 provisioning | patches budget 0 | Also set auto-manage off |
| SC5 | none | Reconciliation table |

## Correctness Findings in Existing Code

Fix these in this phase. Line numbers are from the working tree.

| # | Severity | Where | Problem | Fix |
|---|----------|-------|---------|-----|
| F1 | HIGH | service.ts:134 and 257-260 | Race: sync reads budget 10, customer commits and pushes 0, sync then pushes 10. Provider stays at 10 until the next check. Same race can undo a credit stop or suspension | One converging `pushProject()` used by every writer (Code Examples) |
| F2 | HIGH | service.ts:127, 204-207 | `budgetLoweredAt` is set before the provider confirms. If the PATCH keeps failing, the reservation is still released next day while sending continues | Store confirmed `upstream_budget_usd`; set `budget_lowered_at` only on confirmation; release only in the capture path |
| F3 | HIGH | charge.ts:42-63 | Holds are only a sum in `wallets.held_micros`. Timeout (client aborts at 50 s, provider allows 90 s), function kill (`maxDuration` 60), or failed settle leaves credit locked with only a console line | `holds` table; stale-hold expiry; reconcile |
| F4 | HIGH | credits.ts:94-98 | Share is `adjustment.total / transaction.total`. Paddle creates tax adjustments (for example a VAT number added later) as refunds of tax only; this removes credit although the pre-tax price was kept | Use pre-tax basis: store `total - tax` in `paid_minor` for new top-ups, compare with `totals.subtotal` (`"0"` for tax adjustments) |
| F5 | HIGH | credits.ts:67 | `chargeback_warning` is ignored, but Paddle refunds the disputed amount when it creates one and normally no `chargeback` follows. Customer keeps the credit | Handle `chargeback_warning` like `chargeback` and `chargeback_warning_reverse` like `chargeback_reverse` (policy: Open Question 1) |
| F6 | HIGH (latent) | explee/client.ts:26 | Paths are string-concatenated. A string id such as `../../999/inbox/x` resolves to another campaign (verified with `new URL`); bare `..` survives `encodeURIComponent`. No caller passes client strings yet; reply/attachments will | Strict id regex in the gateway plus a normalization check in the client |
| F7 | MEDIUM | credits.ts:84-87, 114 | An adjustment that takes 0 writes no row, so a later `adjustment.updated` for the same id can apply it after a top-up | Record every processed adjustment |
| F8 | MEDIUM | credits.ts:100-104 | Reversal when the chargeback took nothing (all spent) throws forever. `removed = granted - remaining` also counts refunds, so a reversal can give back refunded credit | Compute from per-adjustment records (chargeback amounts only) |
| F9 | MEDIUM | service.ts:110-114 | A suspended account can lower to a positive budget (the `lower` path skips the `active` check) and it is pushed upstream | Refuse every write when suspended |
| F10 | MEDIUM | outreach/actions.ts:17 | 10 writes/min per account; project creation is 20/hour for the whole organization, refusals included, with 5 `creating` at once. One customer can block all signups | Per-account (about 3/hour) and global (about 15/hour) caps on creation |
| F11 | MEDIUM | service.ts:236-237 | If `billing/usage` fails, nothing is rebalanced, so suspension, refund or credit stops are not applied | Separate capture (needs usage) from rebalance and push (does not) |
| F12 | MEDIUM | campaigns/page.tsx:40-41 | Every visit reads `billing/usage?days=90`; that read shares an organization limit of 4 concurrent | Global counter for page-visit usage reads; cron exempt |
| F13 | LOW | explee/client.ts:26 | Node `fetch` forwards `X-API-Key` on a cross-origin redirect (verified locally; `Authorization` is dropped, custom headers are not) | `redirect: "error"` |
| F14 | LOW | charge.ts:49 | The `active` check is a subquery in the hold statement; a suspension committing while it waits on the row lock can be missed | Lock wallet, then read status (same pattern as `lockWallet`) |
| F15 | LOW | credits.ts:79-81 | Refund of a one-time Paddle transaction that granted no credit throws and retries for days | Skip if the transaction is known and granted nothing, else keep throwing |

No cross-tenant leak was found in the current operations: project id comes from the account's row, campaigns are filtered twice, usage is matched by own project id, and Paddle portal uses the session's verified email. [VERIFIED: files listed in Sources]

## Standard Stack

No new libraries. Versions are the installed ones [CITED: package.json]: next 16.4.6, drizzle-orm 0.45.4, drizzle-kit 0.31.11, pg 8.23.1, zod 4.6.7, @paddle/paddle-node-sdk 3.12.0, @vercel/functions 3.12.0, resend 6.41.0, vitest 5.1.2, @playwright/test 1.65.1.

| Instead of | Could Use | Decision |
|------------|-----------|----------|
| `waitUntil` (`@vercel/functions`, already used in `src/lib/auth.ts`) | Next `after()` | Use `waitUntil`; calling a route directly in Vitest has no request scope. Outside Vercel it is a no-op wrapper and the promise still runs, so tests use `vi.waitFor` |
| Script calls the cron route | Load app TS from the script via vite or tsx | Script does the SQL and calls the route: no dependency, key stays on the server |
| Postgres counters (`hit()`) | Redis limiter | Forbidden and unnecessary |

**Installation:** none.

## Package Legitimacy Audit

No external packages are installed in this phase. Removed: none. Flagged: none.

## Architecture Patterns

### System flow

```
Paddle webhook ─> verify raw body ─> TX[ inbox row, lock wallet, credit | adjustment, rebalance, enqueue email ] ─> 200
                                                                         └─ waitUntil: pushProject, run due jobs
Customer action ─> session ─> view/paid/reply policy ─> rate limit ─> gateway ownership ─┐
   paid data call:  TX[lock, hold row] ─> provider ─> TX[capture|release, rebalance]     │
   budget/auto:     TX[lock, store choice, rebalance] ─> pushProject ────────────────────┤─> explee() (only HTTP client)
Cron (daily) / Campaigns visit ─> read usage ─> per project TX[capture, overrun, rebalance] ─> compare + push
Cron only ─> expire stale holds ─> 7-day drift rows ─> run due jobs (emails)
Owner script ─> TX[lock wallet, set status] ─> GET /api/cron/tick (bearer secret)
```

### Placement

```
src/server/billing/rebalance.ts   # NEW: debt, effective budget, reservation, alert level
src/server/billing/charge.ts      # holds table
src/server/billing/credits.ts     # adjustments, debt, suspend
src/server/outreach/service.ts    # capture, pushProject, auto-manage
src/server/gateway/index.ts       # NEW: ownership resolvers + guarded operations
src/server/reconcile.ts           # NEW
scripts/account.mjs               # NEW: suspend | restore | show
```

### Schema changes (one migration after 0009)

| Table | Change |
|-------|--------|
| `wallets` | `debt_micros` (>= 0, default 0), `credit_alert_level` smallint default 0 |
| `explee_projects` | `chosen_budget_usd` int default 0; `upstream_budget_usd` int null (last confirmed or observed); `auto_manage` bool default false; `daily_budget_usd` stays and means "budget in effect" |
| `outreach_spend` | `charged_micros`, `absorbed_micros` (customer-price micro-USD) |
| `holds` (new) | id, account_id, action, amount_micros, status `open/captured/released/expired`, captured_micros, provider_micros, absorbed_micros, created_at, settled_at |
| `credit_returns` (new) | adjustment_id PK, account_id, transaction_id, action, amount_micros (credit returned or restored), debt_micros, created_at |
| `reconciliations` (new) | PK (run_date, account_id); upstream_micros, recorded_micros, charged_micros, absorbed_micros, ledger_gap_micros, held_gap_micros |

Backfill `chosen_budget_usd = daily_budget_usd`. Leave `stopped_for_credit` in place or drop it in a **separate** `drizzle-kit generate` run: adding and dropping columns on one table in one run makes drizzle-kit ask an interactive rename question [ASSUMED]. "Stopped or lowered for credit" is derived: `daily < chosen`. New tables need `.enableRLS()` and the table count in `test/integration/schema.test.ts:121` (16) must be raised. New enums above are proposals, not existing values.

Debt and ledger: keep the invariant `balance = sum(wallet_ledger)`. Debt repayment is a ledger row `entry_type 'adjustment'`, `ref_type 'debt'` (no check-constraint change). Do not use `ref_type 'paddle_transaction'` for it.

### Pattern 1: `rebalance(tx, accountId)` — the only place that sizes the reservation

Call it, inside the same transaction, after every wallet change: top-up, adjustment, capture (data and outreach), release, budget change, suspension seen by sync. It must also work for an account with no project (`project.hold = 0`, `chosen = 0`), so debt and the $10 alert apply to search-only customers.

```
wallet = locked FOR UPDATE (always the first lock)
free   = balance - (held - project.hold)            // other requests' holds are untouchable
1. debt:      pay = min(debt, free); balance -= pay; debt -= pay; free -= pay; ledger row
2. effective: active ? min(chosen, floor(free / (HOLD_DAYS * priced(1)))) : 0
3. carry:     (upstream > effective, or budget_lowered_at is not null) ? project.hold : 0
   hold  =    min(free, max(HOLD_DAYS * priced(effective), carry))
4. alert level (Pattern 5)
5. write wallet (balance and held in ONE update, or the check constraint fires) and project
return needsPush = effective != upstream
```

`priced(usd)` is exactly linear for integer dollars (`usd * 100 * (10000 + bps)`), so the floor division is exact. Smallest budget is $1 upstream (customer price $1.20 today).

Behaviour to expect and to put in tests: shrink is repeated, each capture lowers the budget again, ending at $0 when `free < HOLD_DAYS * priced(1)` ($3.60 today); that remainder is spendable by searches. Top-up: debt first, then reservation, then budget back to `chosen`, all atomically, so a search cannot grab credit in between (D-04).

Only the **capture path** (fresh usage in hand) may clear `budget_lowered_at` once `now >= releaseAt(budget_lowered_at)`. Capture first subtracts the amount it charged from `project.hold` (floor 0), then calls rebalance.

Setting a budget (customer): suspended refuses; raising `chosen` above the old `chosen` requires `HOLD_DAYS * priced(new) - project.hold <= balance - held` (keeps today's refusal); lowering always accepted. Then rebalance, then push.

Existing test changes: "stops upstream when credit runs short" (outreach.test.ts:174-186) becomes shrink (balance 40, spend $5 gives balance 34, upstream 9).

### Pattern 2: push and drift (D-11)

`pushProject(projectId, now)` converges (Code Examples). Sync, per project: read `GET /autogtm/projects/{id}` (budget, status) and `GET .../autopilot`; store the observed budget in `upstream_budget_usd`; push if it differs; PATCH autopilot if `autopilot_enabled != (auto_manage && account active)`. Also force `auto_reply_enabled: false` (no customer switch until CAMP-11, and a suspended account must not auto-reply) (Open Question 5). At creation PATCH budget 0 **and** `{"autopilot_enabled": false}`; if either fails the sync repairs it. Order projects with a positive budget first and give the cron sync a deadline (about 40 s) with a `shortcut:` comment; today it is unbounded inside a 60 s function.

Auto-manage switch: put it on the existing Campaigns budget card (a checkbox and a server action). The project daily budget remains the money lever in both modes. Campaign-level budget PATCH and campaign start change the project total ("The project total follows the sum of its campaigns"), so Phase 4 must route them through the governor.

### Pattern 3: durable holds (WAL-03)

```
TX1: lock wallet; account active; balance - held >= amount; count(open holds for account, younger than 2 min) < 3
     insert hold(open); held += amount
call provider
TX2: update hold set captured|released where id and status='open'   -- if no row (expired): record absorbed, charge nothing extra
     held -= amount; balance -= cost; ledger key `hold:{id}`; cost above hold -> absorbed_micros; rebalance
unclear outcome: leave open
cron: open holds older than 24 h -> expired, held -= amount (Open Question 2)
```
The open-hold count doubles as the per-account concurrency limit; refuse it with a "busy" error, not `InsufficientCredits`. Async tasks (Phase 3) reuse the table with a task reference; do not add it now.

### Pattern 4: Paddle adjustments (WAL-07, D-13..D-15)

Paddle facts:
- Actions, from the installed SDK: `'credit' | 'credit_reverse' | 'refund' | 'chargeback' | 'chargeback_reverse' | 'chargeback_warning' | 'chargeback_warning_reverse'`; statuses: `'pending_approval' | 'approved' | 'rejected' | 'reversed'` [CITED: node_modules/@paddle/paddle-node-sdk/dist/types/enums/adjustment/adjustment-action.d.ts, adjustment-status.d.ts].
- Most live refunds start `pending_approval`; sandbox approves refunds about every ten minutes; `adjustment.updated` carries the approval. Chargebacks are created by Paddle. `reversed` is set on the original when a reversal is created. [CITED: developer.paddle.com/webhooks/adjustments/adjustment-updated]
- `totals.subtotal` is before tax; "For tax adjustments, the value is 0". [CITED: same page]
- `chargeback_warning` refunds the disputed amount; a later `chargeback` is possible but rare. [CITED: developer.paddle.com/build/transactions/create-transaction-adjustments, paddle.com/help/.../understanding-chargebacks-with-paddle]
- Webhooks: respond within 5 s; live retries up to 60 times over about 2 days, sandbox 3; order not guaranteed. [CITED: developer.paddle.com/webhooks/about/respond-to-webhooks]

Algorithm (one transaction, DB only):

```
act only on status 'approved'; ignore credit, credit_reverse
lock wallet; if credit_returns has adjustment.id -> return
share   = granted * adj.totals.subtotal / topup.paid_minor(pre-tax)
removal: wanted = min(share, granted - (removed - restored) for this transaction)
         spendable = balance - (held - project.hold)            // includes the reservation (D-13, D-14)
         take = min(wanted, spendable); debt += wanted - take
         balance -= take; project.hold = min(project.hold, balance - otherHeld)
         chargeback or chargeback_warning: accounts.status = 'suspended'
restore: if no chargeback/warning row for the transaction -> throw (out of order, Paddle retries)
         amount = min(share, chargeback removed - restored)
         cancel = min(amount, debt); debt -= cancel; ledger += amount - cancel
insert credit_returns row (even for 0); rebalance
```
The cap on `granted` also prevents a warning followed by a chargeback from removing credit twice for a full dispute. Credits stay fungible, as today: "spent" means beyond the whole spendable balance. In-flight request holds are never seized; if they release later, rebalance collects the debt.

`creditPurchase`: after `post()`, call rebalance; a repeated delivery changes nothing. Return the affected account id from `handlePaddleEvent` so the route can `waitUntil(pushForAccount(id))`; set `maxDuration` on the route.

Known limit to state in the plan: spend sent today but not yet captured is invisible to the webhook. If the refund or chargeback takes the reservation, the later capture finds no credit and it is recorded as absorbed (D-16), not debt (Open Question 3).

### Pattern 5: low-credit email, once per crossing (D-03)

In rebalance (active accounts only):

```
threshold = chosen > 0 ? 7 * priced(chosen) : 10_000_000
level = effective < chosen ? (effective == 0 ? 3 : 2) : (balance < threshold ? 1 : 0)
if level > stored: enqueue("email.credit", { accountId, level }, {}, tx)
stored = level
```
"About 7 days" = 7 times the customer price of the chosen daily budget, compared with **balance** (not available): balance only falls through charges and rises through top-ups, so holds cannot make it flap. Enqueueing inside the locked transaction is the once-only guarantee. Handler: load `user.email` through `accounts.owner_user_id`, reuse `renderEmailLayout` and `linkMessage`, link to `/app/billing`, no rates in the text. Move the job loop out of the cron route into `runDueJobs(stopAt)` and call it with `waitUntil` after money changes, otherwise the email waits for the daily run. Delivery is at-least-once. The base URL logic is private in `src/lib/auth.ts`; export it.

### Pattern 6: tenant gateway (TEN-01..03)

- Operations take `accountId` plus client ids; project id is always from our row. Any miss throws one `NotFound` (UI maps to `notFound()`).
- Campaign: positive int32; `GET /autogtm/campaigns?project_id=<own>&include_archived=true`; require id and `project_id` match. No mapping table needed.
- Thread/person: `^[A-Za-z0-9_-]{1,100}$` [ASSUMED format; spec says only string], then owned campaign, then `GET .../inbox/{person_id}`; 404 becomes NotFound. Reply requires a successful thread read.
- Hot leads: always send own `project_id`, filter items to own campaign ids (items carry `campaign_id`, no `project_id`).
- Project inbox: own project in the path; an optional `campaign_id` filter must pass the campaign check.
- Suppression: lists are organization-wide and `project_ids: null` means all projects. Writes always send `project_ids: [own]`; a list is yours only if `project_ids` equals `[own]`; names go through that membership check, reject `.`/`..`, then `encodeURIComponent`; never expose the scope PATCH.
- Attachments: return nothing that contains the provider's signed `url`; the download route that streams it is Phase 4.
- Reply (D-06/D-08): active account, no credit check (replies are free), body 1..10000 chars, per-account limit. Send only `body_text`; set `reply_all` per spec default; **no** `cc_emails` or `attachment_ids` in this phase (abuse and unverified attachment ownership).
- Output mapping: return named fields only. Never forward `message`, `detail`, `label`, `hint`, `next_action`, `failure_reason`, URLs: several mention the provider's app. Translate codes (`status`, `state`) into Outlead copy.
- Never expose provider pass-through routes. Never set `page_size` of 10 or less: all-free searches draw on an organization-wide daily free quota and then 429.

Scope note: success criterion 1 names projects, campaigns, leads, lists, tasks, inbox, attachments, hot leads and suppression. Lists and tasks have no table or operation yet (Phase 3). Build thin guarded read/write functions for the families that have provider ids, and let the coverage test force Phase 3/4 to add the rest (Open Question 6).

### Pattern 7: fairness without Redis (TEN-04)

Limits: guide says "10000 requests/hour, 150 concurrent per organization" [VERIFIED: .planning/reference/explee-api-guide.md:9]; the spec's `/me` schema says the hourly limit is "Per API key, per endpoint" and `heavy_read_max_concurrent_requests` 4 per organization for `leads`, `status`, `inbox/changes`, `billing/usage` (the usage endpoint text adds `projects/{id}/inbox`). Design for the stricter reading.

One function in the gateway, called by every customer-initiated provider operation:

| Counter (`hit`) | Suggested value |
|-----------------|-----------------|
| `provider:acct:{id}` per hour | 600 (keep the existing 20/min bursts) |
| `provider:customers` per hour | 8000 (2000 reserved for governor, which is exempt) |
| open holds per account | 3 |
| project creation per account / global, per hour | 3 / 15 |
| page-visit usage reads, global per minute | 4 |

Values are starting points [ASSUMED]. On upstream 429, `withCharge` already releases (4xx); show "busy, try again". Fixed windows allow short bursts; add `shortcut:` comments. Load test: one account fires many parallel calls against a deferred fake provider; assert its in-flight count stays at the cap, total stays under the global cap, and a second account's call succeeds.

### Pattern 8: reconciliation (SPEND-02, SC5)

Daily cron after sync: from one `billing/usage?days=8`, for the 7 complete UTC days per account write one row (upsert): upstream spend, `sum(outreach_spend.provider_micros)`, charged, absorbed, `balance - sum(ledger)`, `held - (open holds + project holds)`. Drift = upstream minus recorded; downward provider corrections show as negative and are not auto-refunded. Log usage for project ids that match no account (owner's own or orphaned creations; never auto-modify them). `billing/activity` lists only the last 50 deposits, so it cannot reconcile customer spend. There is no per-request log for data calls; `holds.provider_micros` is our record. Owner reads rows via `account.mjs show` until Phase 5.

### Pattern 9: owner script (D-07)

`node --env-file=.env.local scripts/account.mjs suspend|restore|show <email>`: plain `pg`; transaction that locks the wallet **before** updating `accounts.status`; then `GET $APP_URL/api/cron/tick` with `Bearer $CRON_SECRET` so the server applies budget 0 and auto-manage off (restore lets rebalance bring back the chosen budget). Exit non-zero and say "sending may continue until the next run" if the call fails. Export the SQL function so a Vitest test can call it (as `test-db.mjs` is imported today). `show` prints balance, held, debt, absorbed totals, stale holds.

### Anti-Patterns to Avoid
- Calling `priceOf()` (uses `db`) inside a transaction: it needs a second pool connection; with `max: 10` and no connection timeout, concurrent webhooks can deadlock. Read the price before, or pass `tx`.
- HTTP calls inside a DB transaction or inside the Paddle webhook before the response.
- Releasing a reservation because we *asked* the provider to lower.
- Two places that compute the reservation.
- Trusting the provider's 404 as customer isolation: all customers share one organization.

## Provider API Facts (saved spec; not called live)

[CITED: .planning/reference/explee-openapi.json and explee-api-guide.md]

| Topic | What the docs say | Not stated |
|-------|-------------------|------------|
| Project budget | `PATCH /autogtm/projects/{id}/budget {"daily_budget_usd": n}`, integer >= 0, "up to 1000 or the current budget if higher"; "`0` pauses all sending ... the sending campaigns park at once"; change spread over active campaigns; works in either mode | Whether spend can exceed it intraday; queued emails after a non-zero lowering |
| Resume after $0 | Start endpoint: "A campaign paused by billing (daily budget $0, ...) gets a 409 ... fix it and the campaign resumes on its own" | Needs a paid test to confirm |
| New project | `202`, `status` `creating`/`ready`/`failed`; "Nothing sends after this call"; `daily_budget_usd` `null` = not set; org must have paid once and have a card (402); 409 `project_exists`/`domain_unavailable`; 429 with 5 creating; 20 calls/hour | Default budget behaviour when null; default `autopilot_enabled`, `auto_reply_enabled` |
| Auto-manage | `GET/PATCH .../autopilot`; ON: agent starts campaigns, splits budgets, auto-approves review lists after 12 h; `start` and campaign budget 409; stop always works | Whether the agent can change the project total |
| Usage | `GET /autogtm/billing/usage?days=1..90`, UTC days, `days[].projects[].{project_id (string), spend_usd}` | Freshness (status counters "refresh every two minutes"; nothing said for usage) |
| Campaign status | `today.spend_usd` is "the figure the daily budget is checked against"; `state` enum includes `zero_budget`, `daily_budget_reached` | — |
| Balance | Every request, including budget PATCH and project reads, can 402 on an empty organization balance; `GET /autogtm/billing` gives `billing_mode`, `send_status`, `email_price_usd` | — |
| Errors | `{detail, code, request_id}` | Never forward to customers |
| Webhooks | Phase 4 | — |

**Live checks allowed by D-10** (owner-run checkpoint; the executor must not use the key unasked): `/me`, `/autogtm/billing` (confirm email price matches `price_book` cost 40000), `/autogtm/billing/usage`, projects list; create a throwaway project (only if the org has paid, GATE-03) and read its default budget and autopilot **before** patching; PATCH 0 and autopilot false and read back; unknown ids give 404; if the owner's account already has two campaigns with threads, request a `person_id` of one under the other. Strictness, resume and freshness stay unverified until a paid test; SC4's full "live negative tests" cannot be completed for free.

## Testing Approach (existing Vitest setup)

Fresh online database per run, `fetch` stubbed, `truncateAll` (also empties `price_book`, so tests insert prices).

| Concern | Test |
|---------|------|
| Cross-tenant (TEN-01) | Fake provider that serves **any** id (no isolation of its own). Table keyed by gateway export name; assert `Object.keys(table)` equals `Object.keys(gateway)`. For each: account A with B's ids throws NotFound, and recorded calls contain no write and no URL for B's resource beyond what the ownership check needs. Include traversal and encoded ids |
| No pass-through | Walk `src`: route handlers equal an allowlist (`api/auth`, `api/cron/tick`, `api/webhooks/paddle`, `api/webhooks/[provider]`); only `src/server/**` imports `@/server/explee/client` |
| Leaks (TEN-02/03) | Fake returns bodies containing the key and "explee" with 4xx/5xx/garbage; also set the key with a trailing newline (undici's `TypeError` message includes the header value, verified locally; the client must keep logging only `error.name`). Spy on all `console` methods; run every server action (mock `requireUser`, `next/cache`). Logs and results lack the key; results lack `/explee/i` |
| Bundle scan | Playwright spec (build already runs in `webServer`): set a canary `EXPLEE_API_KEY` in `playwright.config.ts`, scan `.next/static/**` and a few page responses for canary and `/explee/i` |
| Concurrency | Parallel captures, adjustments and holds; invariants after each: `balance >= held >= 0`, `balance = sum(ledger)`, `held = open holds + project holds` |
| Money flows | Shrink, restore, user-lowered not restored, debt repaid first, tax refund, warning, reversal with zero taken, one email per crossing, push race (delay one PATCH in the fake) |
| Manual | Paddle sandbox: purchase, replay, refund, simulator chargeback events |

Commands: `npm test`, `npm run lint`, `npm run build`, `npm run test:e2e`.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead |
|---------|-------------|-------------|
| Once-only money events | New dedupe cache | Existing `webhook_events` unique key, ledger `idempotencyKey`, `credit_returns` PK |
| Serialising money changes | App mutex | Wallet row `FOR UPDATE` |
| Email retries | Retry loop | Existing `jobs` queue |
| Rate counters | Redis | Existing `hit()` |
| Signature checks | Custom HMAC for Paddle | `paddle.webhooks.unmarshal` |
| HTML email | New template engine | `renderEmailLayout` |

## Common Pitfalls

1. **Check constraint mid-change:** lowering balance before held in separate statements fails. Update both in one statement.
2. **Lock order:** wallet row first, everywhere (script included); then account, project, holds.
3. **Stale price/status inside locks:** read account status after acquiring the wallet lock (READ COMMITTED gives a fresh snapshot per statement).
4. **Releasing without usage:** only capture clears the lowered-day carry.
5. **Old test fixtures:** adjustment fixtures lack `subtotal`, transaction fixtures lack `tax`; update with F4.
6. **`syncOutreach` failures are swallowed by the cron route** (returns 200). The reconciliation rows are the visible signal.
7. **Hobby cron fires anywhere within the hour** (±59 min) [CITED: vercel.com/docs/cron-jobs/usage-and-pricing]. 3 days covers one missed run, not two; the excess is absorbed (D-16).
8. **Unclear project creation** leaves a `creating` row with no upstream id that blocks the account. Never auto-adopt by domain; owner resolves by hand.
9. **Failed project with spend rows** cannot be deleted by `createProject` (foreign key). Only delete rows with no spend.
10. **Uncommitted base:** the outreach code, migration 0009 and many UI edits are uncommitted. First task: run tests, commit them, then branch the work from that.

## Code Examples

```ts
// converge: whoever writes last re-checks, so a stale PATCH is always followed by a fresh one
export async function pushProject(projectId: string, now = new Date()) {
  for (let i = 0; i < 3; i++) {
    const p = await projectById(projectId);
    const usd = p.dailyBudgetUsd;
    await patchBudget(p.expleeProjectId!, usd); // throws: upstream stays unconfirmed, carry stays
    const [row] = await db.update(expleeProjects)
      .set({
        upstreamBudgetUsd: usd,
        budgetLoweredAt: sql`case when ${expleeProjects.upstreamBudgetUsd} > ${usd}
          then ${now.toISOString()}::timestamptz else ${expleeProjects.budgetLoweredAt} end`,
      })
      .where(eq(expleeProjects.id, projectId))
      .returning({ wanted: expleeProjects.dailyBudgetUsd });
    if (row.wanted === usd) return;
  }
}
// A refused PATCH no longer needs the revert at service.ts:137-142: chosen stays, sync retries.
// If a refusal must reject the customer's new value, restore chosen under the lock and rebalance.
```

```ts
// explee/client.ts hardening: refuse any path the URL parser would rewrite
const url = BASE + path;
if (new URL(url).href !== url) throw new ProviderError("refused path", false);
await fetch(url, { /* ...existing */ redirect: "error" });
```
Ids with characters the parser re-encodes must be `encodeURIComponent`-ed first.

## Runtime State (data migration)

Not a rename phase. Existing rows: backfill `chosen_budget_usd`; leave `upstream_budget_usd` null (first sync observes it). Old top-up rows store tax-inclusive `paid_minor` (sandbox only). Open anonymous holds in `held_micros` (if any) have no hold row; the held-gap check will show them; clear by hand.

## Security Domain

| ASVS Category | Applies | Control |
|---------------|---------|---------|
| V2 Authentication | yes | Existing Better Auth, `requireUser` in every action |
| V3 Session | yes | Existing |
| V4 Access Control | yes | Gateway ownership; suspended = view only; owner script is local with secrets |
| V5 Input Validation | yes | zod on every action; id regex and int ranges |
| V6 Cryptography | yes | SDK signature check; existing `safeEqual`; no new crypto |
| V7 Errors/Logging | yes | Fixed customer copy; never log key, bodies |
| V11 Business Logic | yes | Locks, constraints, caps, rate limits |
| V13 API | yes | No pass-through; cron bearer secret |

| Threat | STRIDE | Mitigation |
|--------|--------|------------|
| Another customer's id | Information disclosure / Tampering | Ownership resolvers, NotFound |
| Path traversal through string ids | Elevation | Regex + client guard (F6) |
| Key leaves via redirect or error | Information disclosure | `redirect: "error"`, log `error.name` only |
| Parallel spend | Tampering | Row lock, holds, checks |
| Replayed or forged webhook | Spoofing | Signature + inbox key |
| Shared quota exhaustion | Denial of service | Pattern 7 |
| Auto-reply or auto-manage left on | Tampering | Drift sweep |
| Edited checkout `customData` | Tampering | Only gifts own money; suspended top-up hidden in UI only, payment still recorded (D-08) |

## Environment Availability

| Dependency | Available | Note |
|------------|-----------|------|
| Node / npm | yes (24.22.3 / 11.19.1) | verified this session |
| Vitest, Playwright | installed | tests were **not run** in this research |
| Online dev database | not checked | needs `.env.local` (not read) |
| Explee org paid + card (GATE-03) | unknown; STATE.md says creation returned 402 on the free plan | blocks live project creation checks; fake covers code |
| Paddle sandbox with `adjustment.*` subscribed | not checked | manual verification |
| Resend | not needed for tests (`MAIL_SINK=file`) | real alerts need it before paying customers |

Blocking for code: none. Blocking for full live verification: GATE-03 and a spending limit.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `person_id` matches `[A-Za-z0-9_-]` | Pattern 6 | Valid replies refused |
| A2 | Provider scopes `person_id` to the campaign in the path | Pattern 6 | Cross-tenant read/reply; verify before Phase 4 inbox |
| A3 | Budget $0 then raise resumes campaigns | D-02 | Restore sets budget but nothing sends |
| A4 | Spend never exceeds the daily budget by much, usage is fresh within hours | Pattern 1 | Owner absorbs more (D-16) |
| A5 | Auto-manage never changes the project total | Pattern 2 | Corrected only at next check |
| A6 | Rate-limit values in Pattern 7 | Pattern 7 | Too tight or too loose |
| A7 | drizzle-kit prompts on same-table add+drop | Schema | Migration step stalls |
| A8 | `credit` adjustments return no money for card-paid packs | Pattern 4 | Credit not removed |
| A9 | Adjustment `totals.subtotal` equals refunded amount net of tax and discount, comparable to transaction `total - tax` | F4 | Wrong share; check in sandbox |
| A10 | Provider applies sequential PATCHes in order | pushProject | Rare stale budget until next sync |

## Open Questions (RESOLVED)

Answered by the owner on 2026-12-01; recorded as D-17 to D-21 in `02-CONTEXT.md`. Where the body of this document says otherwise, these win.

1. **`chargeback_warning`** — RESOLVED: treat like a chargeback (D-17).
2. **Unclear holds** — RESOLVED: auto-release after 24 h, recorded as `expired` (D-18).
3. **Reserved credit on refund or chargeback** — RESOLVED: remove immediately, late spend recorded as absorbed (D-19).
4. **Restore resumes sending** — RESOLVED: yes (D-20).
5. **AI auto-reply** — RESOLVED: leave the provider setting as it is; do **not** force it off (D-21). This overrides the research recommendation.
6. **Gateway breadth** — RESOLVED (Claude's discretion): thin guarded functions now for resource families with provider ids; lists and tasks in Phase 3.

## Sources

### Primary (HIGH)
- Read this session: `src/server/{outreach/*,billing/*,leads/*,explee/client.ts,jobs/*}`, `src/db/app-schema.ts`, cron route, campaigns page, `test/integration/{billing,outreach,usage}.test.ts`, `02-CONTEXT.md`, `REQUIREMENTS.md`, `STATE.md`, `explee-api-guide.md`
- Viewed through shell output: test setup, configs, webhook routes, migrations, remaining pages
- Saved OpenAPI spec (endpoint descriptions and schemas, extracted with node); installed Paddle SDK types
- Local node checks: URL normalization, redirect header forwarding, invalid-header error text (dummy values)

### Secondary (MEDIUM)
- https://developer.paddle.com/webhooks/adjustments/adjustment-updated
- https://developer.paddle.com/build/transactions/create-transaction-adjustments
- https://developer.paddle.com/webhooks/about/respond-to-webhooks
- https://www.paddle.com/help/manage/risk-prevention/understanding-chargebacks-with-paddle
- https://vercel.com/docs/cron-jobs/usage-and-pricing

The GSD research-plan and confidence commands are not available in the installed tool version; web results were fetched directly.

## Metadata

**Confidence:** code analysis HIGH (read, not executed); architecture HIGH to MEDIUM (design, untested); Paddle MEDIUM; live provider behaviour LOW.
**Research date:** 2026-12-01
**Valid until:** about 2026-12-31; re-check the provider spec before planning later phases.
