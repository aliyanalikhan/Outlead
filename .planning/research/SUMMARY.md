# Project Research Summary

**Project:** Outlead
**Domain:** Multi-tenant white-label reseller SaaS (B2B lead gen + AI cold email) on the Explee Public API, billed via Paddle
**Researched:** 2026-11-30
**Confidence:** MEDIUM-HIGH (HIGH on Explee API behavior and stack; MEDIUM/LOW on Paddle policy, Explee ToS and compliance)

## Executive Summary

Outlead is a thin layer over Explee that handles the money. Explee does data, AI copy and sending. Outlead owns auth, tenancy, billing, the wallet and the brand. Every customer shares the owner's single Explee organization and one master API key. Explee has no endpoint that creates keys, and scoped keys can't call org-level endpoints, so **tenant isolation and spend control live entirely in Outlead's Postgres**. Experts build this kind of product with three pieces:

- a typed, server-only gateway that accepts only resources the customer owns;
- a double-entry ledger that places a hold, makes the call, then captures or releases;
- a background job runner where polling is the source of truth and webhooks only speed things up.

**Recommended approach:**

- Next.js 16 on Vercel **Pro**. The 1-minute cron is mandatory.
- Supabase used as plain Postgres via Drizzle + `pg`, with Better Auth.
- Paddle Billing for the subscription and for one-time "usage credit packs".
- An `openapi-fetch` client generated from the saved Explee spec.
- Outreach spend is controlled by the **project `daily_budget_usd`**, an integer from 0 to 1000 where 0 pauses sending at once. It is clamped to the wallet, and Auto-manage is forced OFF.
- `monthly-cap` can't be used because its minimum is $500.
- Spend is reconciled from the org-wide `billing/usage`, which is split by project_id.

The biggest risks are business, not code. Paddle's acceptable-use policy bans "stored value" and "mass marketing". Explee's permission for resale and white-labelling is unconfirmed. Both need **written approval before building billing**. The owner must also upgrade Explee and add a card: project creation returns 402 until the org has paid once, and webhooks need the Standard plan.

The technical risks are:

- cross-tenant leaks through endpoints that are org-wide by default (suppression lists apply to ALL projects unless `project_ids` is passed);
- the wallet overrunning, because outreach cost is only known after the fact;
- races that spend the same wallet balance twice.

## Key Findings

### Recommended Stack

One Next.js app and one Postgres, with no Redis or queue vendor. Background work is a Postgres `jobs` table claimed with `FOR UPDATE SKIP LOCKED` and driven by a 1-minute Vercel Cron.

**Core technologies:**

- **Next.js 16.4** (App Router, `proxy.ts` on the Node runtime): app, Server Actions and Route Handlers. Owner's choice.
- **Supabase Postgres 17 on the Pro plan**, used as plain Postgres through the transaction pooler (port 6543; migrations on 5432). The free tier pauses and has no backups, which is unacceptable for money. Don't use RLS or Supabase Auth.
- **Drizzle ORM 0.45.x + `pg` 8.23**: first-class transactions, `FOR UPDATE` and `SKIP LOCKED`. Stay off the Drizzle 1.0 release candidate.
- **Better Auth 1.7**: auth tables live in our schema (real FKs), and the admin plugin covers the owner console.
- **Paddle Billing** (node SDK 3.12, paddle-js 1.6): subscription, credit packs, portal and refunds. Use `webhooks.unmarshal` to verify signatures.
- **`openapi-typescript` 7.13 + `openapi-fetch` 0.17**: one typed Explee client whose middleware adds the key and the Idempotency-Key and handles Retry-After.
- **Supporting libraries:**
  - zod 4, shadcn/ui 4 and Tailwind 4.
  - TanStack Table **v9**: its API changed, and most snippets online are v8.
  - papaparse: in CSV export, escape cells that start with `= + - @`.
  - Resend for email, Sentry from the billing phase on, Vitest and Playwright for tests.
- **Version note:** if TypeScript 7 is installed, set `experimental.useTypeScriptCli: true`, or `next build` fails.
- **Conflict resolved:** use Better Auth, not the Supabase Auth mentioned in ARCHITECTURE.md.

### Expected Features

**Must have (v1):**

- Auth and the $200/mo Paddle subscription gate
- Wallet ledger, Paddle top-ups, hold and settle, automatic pause at zero
- Tenant map, ownership checks and namespacing on every Explee call
- Domain onboarding that creates the Explee project and suggested AI campaigns
- Campaign lifecycle with the budget clamped to the wallet: create, edit targeting and copy, preview, approve/start/stop/archive, plus CSV import and schedule
- Inbox, threads, reply with attachments, status and notes, hot-leads feed, hot-lead email alert
- Search (natural language + filters), single enrich and find-and-enrich
- Saved lists (Outlead builds these; Explee has none) and CSV export
- Tenant-scoped suppression lists
- Analytics using the marked-up spend from the ledger (never Explee's `spend_usd`), spend history, owner admin console

**Differentiators (mostly free through Explee):** campaigns built from just a domain in minutes, no mailbox setup because Explee provides managed shared sending, hard-capped prepaid spend, and a plain-English "why it's not sending" status.

**Defer to v1.x/v2:**

- batch enrich by name, phone enrichment, search by domain list
- one-click list-to-campaign
- AI auto-reply and Auto-manage mode
- custom sender name (gated by Explee plan) and A/B results
- auto top-up and outbound webhooks/Zapier
- team seats, multi-project switching for agencies, dedicated domain ordering
- GDPR erasure propagation (pull into v1 if selling to the EU)

**Do not build:**

- customer-connected mailboxes or SMTP, or customers bringing their own Explee key
- row-by-row review of leads before approval (no API for it)
- fixed bodies with no AI, links or open tracking, multichannel, a built-in CRM
- unlimited plans or postpaid billing
- `monthly-cap` as the spend limit
- passing any Explee text, links or errors through to customers

### Architecture Approach

A server-only Explee Gateway sits behind a Tenant Guard. Postgres holds tenancy, the ledger, jobs and the webhook inbox. The tenancy unit is one Explee project per customer domain, so a domain must be unique across all Outlead customers.

**Major components:**

1. **Auth + Tenant Guard:** `requireAccount`, `requireActiveSub`, `requireOwnedProject` and `requireOwnedCampaign`, returning 404 for ids the customer doesn't own.
2. **Explee Gateway:** holds the master key and accepts owned-resource objects, never raw ids. There is no generic proxy route. It also handles:
   - a shared limiter with a fair share per tenant (10k/h, 150 concurrent, 4 heavy reads);
   - retries and idempotency keys;
   - Explee errors mapped to Outlead copy;
   - a request log.
3. **Wallet/Ledger + Price Book:**
   - append-only ledger in integer micro-dollars;
   - wallet row locked with `SELECT ... FOR UPDATE`, and a DB CHECK so the balance never goes below zero;
   - holds, captures and releases.
4. **Spend Governor:** keeps each project's daily budget at or below what the wallet covers. It sets the budget to 0 when the wallet is empty or the subscription lapses. It runs every 5 minutes and also inline on start, top-up and cancel.
5. **Reconciler:** captures spend from `billing/usage` during the day, plus a nightly job over a 7-day window. Produces the margin and drift report.
6. **Job Runner:** provisioning, async task polling, inbox cursor sync, the governor, reconciliation and webhook processing.
7. **Webhook Ingress:** Paddle and Explee (HMAC secret per project). Reads the raw body, stores events idempotently, returns 200 fast.
8. **Inbox Mirror** caches the conversation list; full threads are read live.
9. **Admin Console** monitors the master balance and `send_status`.

### Critical Pitfalls

1. **Building before Paddle and Explee approve.** Phase 0 gate: written Paddle approval, framed as non-refundable "usage credits" for AI sales software, and Explee's written OK for white-label resale.
2. **Cross-tenant leaks through org-wide endpoints.**
   - Always pass `project_ids` on suppression writes.
   - Filter hot-leads, campaigns and tasks.
   - Keep Outlead's own ownership rows for dedup lists and tasks.
   - Never reuse the project id returned by a 409 `project_exists`.
   - Run a cross-tenant test for every route in CI.
3. **Wallet overrun, because cost is known only after the fact.** Reserve the daily budget as a hold before setting it at Explee, then capture actual spend from `billing/usage`. Async jobs hold the worst case. Never check the balance and then call.
4. **Wallet races and double-credited top-ups.** Use row locks and idempotent handling of Paddle webhooks. Test with parallel debits and webhook replays.
5. **Autopilot or a lapsed subscription taking control.**
   - Provision every project with budget 0 and autopilot OFF.
   - A drift sweep forces autopilot OFF again if needed.
   - A `past_due` subscription sets the budget to 0.

One abusive tenant can get the shared Explee org banned for everyone. Mitigate with domain verification, manual approval of each customer's first campaign, a kill switch and abuse alerts.

Also:

- **Refunds and chargebacks after the money is spent at Explee:** credits are non-refundable, and a refund debits the wallet.
- **Owner cash-flow gap:** the owner prepays Explee while Paddle pays out monthly. Payoneer or wire payouts to Pakistan are unverified.
- **Cold-email compliance:** CAN-SPAM and GDPR liability also lands on Outlead. It needs legal pages and erasure handling.

## Implications for Roadmap

The owner asked for coarse granularity, so this is a non-code gate plus 5 build phases. All four research files agree on one hard rule: **never expose approve or start before the Spend Governor exists.**

### Phase 0 (gate, not code): Business Approvals and Accounts

**Rationale:** The billing design and the whole business depend on it. A rejection would waste the build.

**Delivers:**

- written Paddle approval for the credit-pack framing;
- Explee's written OK for resale and white-labelling;
- Explee plan upgrade (Standard, for webhooks), a card on file and one payment (removes the 402);
- Vercel Pro and Supabase Pro;
- the payout route decided.

### Phase 1: Foundation, Subscriptions and Wallet

**Rationale:** Every billable feature needs the guard, gateway, jobs and ledger.

**Delivers:**

- Next.js with Better Auth, accounts and the Tenant Guard;
- Explee Gateway skeleton and a mock Explee server;
- jobs table, cron tick and webhook ingress;
- Paddle subscription gate;
- wallet ledger, holds and price book, top-up checkout, balance and history UI;
- admin view of the master balance.

### Phase 2: Lead Data (Search, Enrich, Lists, Export, Async)

**Rationale:** These are the simplest metered flows. They prove hold, call and capture end to end, then the async version.

**Delivers:** natural-language and filter search, single enrich, find-and-enrich with a worst-case hold, task poller, saved lists, CSV export, dedup lists per account.

### Phase 3: Projects, Campaigns, Spend Governor and Sending

**Rationale:** The core value and the core money risk ship together, so start and approve only exist behind the governor. This phase can start in parallel with Phase 2 once Phase 1 is done.

**Delivers:**

- domain onboarding and provisioning (budget 0, autopilot OFF, drift check);
- campaign create, edit, preview and review; CSV import and schedule;
- daily-budget reservation and approve/start gated on the wallet;
- intraday spend capture and day rollover;
- pause when the subscription lapses;
- nightly reconciliation.

### Phase 4: Inbox, Hot Leads and Suppression

**Rationale:** It needs running campaigns to produce real data.

**Delivers:**

- inbox mirror synced with the `inbox/changes` cursor;
- read threads, reply with attachments, status and notes;
- org-wide hot-leads feed split out per customer, plus an email alert;
- Explee webhooks to speed up updates;
- suppression lists scoped to the tenant;
- `lead.erased` handling.

### Phase 5: Analytics and Admin Console

**Rationale:** It reads data that earlier phases produce.

**Delivers:**

- project and campaign analytics using ledger spend;
- customer spend history;
- admin views: all tenants, subscriptions, margin against Explee cost, reconciliation diffs, request log and alerts;
- audited ledger adjustments and a kill switch.

### Research Flags

These phases need deeper research during planning:

- **Phase 1:** specifics of Paddle credit packs, webhooks and refunds; details of the ledger schema.
- **Phase 3:** how strictly Explee enforces the daily budget, how fresh `billing/usage` is, and what budget a new project starts with. This needs live negative tests on the real account.
- **Phase 4:** whether Explee rejects a person_id that isn't in the campaign (negative test), and whether webhooks are available on the plan.

Standard patterns, so skip research: **Phase 2** (sync metered calls, well specified in the OpenAPI spec) and **Phase 5** (reporting over Outlead's own data).

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | Versions checked on the npm registry on 2026-11-30; choices checked against official docs |
| Features | HIGH (API mapping) / MEDIUM (competitors) | The API mapping was read from the spec; competitor data comes from vendor blogs |
| Architecture | HIGH | Explee behavior read directly from the spec; ledger and tenancy are standard practice |
| Pitfalls | MEDIUM | Explee behavior is HIGH; Paddle policy MEDIUM; Explee ToS, Pakistan tax and payouts, and CAN-SPAM figures LOW |

**Overall confidence:** MEDIUM-HIGH. The code path is clear; the business gate is the unknown.

### Gaps to Address

- Whether Paddle approves "usage credits" for a cold-email product: unverified, and decided case by case.
- Explee's ToS and resale permission: not publicly reachable.
- How far a project can go over its daily budget during the day, and how far `billing/usage` lags. Together these set the safety margin on holds; verify live.
- Whether the owner can create project-scoped keys by hand in the Explee dashboard (useful later as an extra layer of defense).
- Features gated by Explee plan (webhooks, sender name, contacted-leads export) depend on which plan the owner buys.
- Paddle payouts to Pakistan: Payoneer or wire, sole proprietor or company. Confirm with an accountant.
- GDPR scope: pull erasure propagation into v1 if selling to the EU.

## Sources

### Primary (HIGH confidence)

- `.planning/reference/explee-openapi.json` and `.planning/reference/explee-api-guide.md`
- npm registry (versions); docs for Next.js, Drizzle, Better Auth, Vercel Cron and functions; Paddle signature verification docs

### Secondary (MEDIUM confidence)

- Paddle acceptable-use policy, its guidance for AI companies on credit packs, refund policy and payout docs
- Competitor comparisons (Instantly, Smartlead, Apollo) from vendor blogs

### Tertiary (LOW confidence)

- Write-ups of Paddle rejections, Payoneer's Pakistan guidance, CAN-SPAM penalty figures, general knowledge of GDPR/PECR/CASL

---
*Research completed: 2026-11-30*
*Ready for roadmap: yes*
