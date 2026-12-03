# Roadmap: Outlead

## Overview

Outlead is built in horizontal layers (the owner's choice) at coarse granularity. Phase 0 is an owner-only gate with no code: the written approvals and paid accounts the business depends on. After that come five build phases. Phase 1 is the platform foundation: the app, Postgres schema, auth, job runner and webhook inbox. Phase 2 is the server domain layer: the tenant-guarded Explee gateway, the wallet ledger and Paddle webhooks, the spend governor and the reconciler. Phases 3 and 4 build the customer UI in two slices: billing and lead data first, then outreach and inbox. Phase 5 adds admin, analytics and hardening, and is where everything comes together. One hard rule shapes the order: no customer-facing campaign approve or start exists until the wallet reservation and spend governor from Phase 2 have been built and verified live against Explee. The campaign screens only arrive in Phase 4.

## Phases

**Phase Numbering:**

- Phase 0: Owner prerequisite gate (no code; sentinel phase, not counted in progress)
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [ ] **Phase 0: Business Approvals & Accounts** - Owner secures written Paddle and Explee approvals, paid accounts, and a rotated API key (no code)
- [ ] **Phase 1: Platform Foundation** - Deployed app with accounts, legal pages, core schema, job runner and webhook inbox
- [ ] **Phase 2: Server Domain Layer** - Tenant-guarded Explee gateway, wallet ledger, Paddle webhooks, spend governor and reconciliation
- [ ] **Phase 3: Customer Billing & Lead Data UI** - Subscribe, manage the wallet, search, enrich, save and export leads
- [ ] **Phase 4: Customer Outreach & Inbox UI** - Domain onboarding, AI campaigns gated by the governor, inbox, hot leads and suppression
- [ ] **Phase 5: Admin, Analytics & Hardening** - Customer analytics, owner console (margin, master balance, kill switch, prices) and GDPR erasure

## Phase Details

### Phase 0: Business Approvals & Accounts

**Goal**: The owner has every written approval and paid account the build depends on, so no code is written that a rejection would waste
**Depends on**: Nothing (owner actions; runs before or alongside Phase 1)
**Requirements**: GATE-01, GATE-02, GATE-03, GATE-04, GATE-05
**Success Criteria** (what must be TRUE):

  1. Paddle's written approval for a $200/month subscription plus one-time "usage credit packs" for AI sales software is saved where the owner can show it
  2. Explee's written confirmation that white-label resale under the Outlead brand is allowed is saved where the owner can show it
  3. The Explee account is on the Standard plan or higher, has a card on file and at least one payment made, and creating a test project no longer returns 402
  4. Vercel Pro and a paid Neon database plan exist, and the payout route (Payoneer or wire, sole trader or company) is decided
  5. The old Explee API key is revoked (a call with it fails), and the new key exists only in server environment variables

**Plans**: None (owner checklist, no code)

### Phase 1: Platform Foundation

**Goal**: A deployed Outlead app where a visitor can create a verified account and sign in, built on the Postgres schema, background job runner and webhook inbox that every later layer uses
**Depends on**: Phase 0 (GATE-04 and GATE-05 must be done to deploy; GATE-01 and GATE-02 should be in hand before Phase 2)
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-04, COMP-03
**Success Criteria** (what must be TRUE):

  1. A visitor can read public Terms, Privacy Policy and Acceptable Use pages, and can only sign up with email and password after accepting them; they then receive a verification email
  2. A user can reset a forgotten password through an emailed link, stays signed in across browser refreshes, and can log out from any page
  3. The app runs on Vercel Pro against paid Neon Postgres, and migrations create the account, tenancy-map, ledger (with a database CHECK that the balance never goes below zero), price-book, jobs and webhook-event tables
  4. A 1-minute cron tick claims queued jobs so that two parallel ticks never run the same job, and the webhook endpoint stores each delivery exactly once even when it is replayed

**Plans**: 5/7 plans executed in 4 waves

Plans:
**Wave 1**

- [x] 01-01-PLAN.md — Wave 1: package approval + Docker (owner), tracer sign-up → verify → /app, theme/brand/error pages

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 01-02-PLAN.md — Wave 2: app schema with DB money rules + tenant account on sign-up, cron job runner, webhook inbox
- [x] 01-03-PLAN.md — Wave 2: full auth screens (sign-up, login, verify, reset), branded emails, auth e2e
- [x] 01-05-PLAN.md — Wave 2: Terms / Privacy / AUP pages, app shell sidebar with locked sections and logout

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 01-04-PLAN.md — Wave 3: landing page + Book-a-demo form (honeypot, rate limit, email to owner)
- [ ] 01-06-PLAN.md — Wave 3: region decision + owner accounts/DNS (owner), [BLOCKING] production + dev schema push

**Wave 4** *(blocked on Wave 3 completion)*

- [ ] 01-07-PLAN.md — Wave 4: Vercel Pro production deploy, domain, live cron/endpoint checks, owner email checks

**UI hint**: yes

### Phase 2: Server Domain Layer

**Goal**: The server enforces every money and tenancy rule before any customer screen can trigger them. Every Explee call goes through a tenant-guarded gateway, every billable action is held against the customer's own wallet, and outreach spend can never exceed what the wallet covers
**Depends on**: Phase 1; Phase 0 gates GATE-01, GATE-02 and GATE-03 closed
**Requirements**: TEN-01, TEN-02, TEN-03, TEN-04, WAL-01, WAL-03, WAL-04, WAL-06, WAL-07, SUB-02, SPEND-01, SPEND-02, SPEND-03
**Success Criteria** (what must be TRUE):

  1. A cross-tenant test suite runs in CI and proves that every gateway operation (projects, campaigns, leads, lists, tasks, inbox, attachments, hot leads, suppression) returns 404 when customer A uses customer B's ids. Suppression writes always carry the caller's project_ids, and there is no generic pass-through proxy route
  2. The Explee key never shows up in responses, client bundles, logs or errors (a test scans build output and captured logs). Explee errors, links and attachment URLs reach callers only as Outlead copy and Outlead URLs. In a load test where one tenant floods requests, other tenants are still served within the shared 10k/hour and 150-concurrent limits
  3. In the Paddle sandbox, a verified credit-pack payment webhook adds credits exactly once even when replayed, and refunds or chargebacks remove them. Parallel debits never drive the balance below zero. Every billable call is priced from the owner-set markup, held first, refused when the balance can't cover it, then captured or released. A low-balance email goes out once when the threshold is crossed
  4. Features stay locked unless the subscription is active. Every Explee project is provisioned with daily budget 0 and auto-manage OFF, and a drift sweep turns auto-manage back off. The governor runs every 5 minutes and inline on top-up, cancel and start. It keeps each project's daily budget at or below what the customer's credits cover, drops it to 0 when credits run out or the subscription goes past_due or cancelled, and restores it after a top-up. All of this is verified with live negative tests on the real Explee account
  5. Spend captured from Explee billing/usage during the day settles each customer's held credits, and a nightly job over a 7-day window records the drift between Outlead charges and Explee cost per customer

**Plans:** 1/8 plans executed in 5 waves (02-CONTEXT.md decisions D-01 to D-21 override the criteria above where they differ)

Plans:
**Wave 1**

- [x] 02-01-PLAN.md — Wave 1: commit the base, tracer (top-up restores the chosen budget), [BLOCKING] schema migration

**Wave 2** *(blocked on Wave 1 completion)*

- [ ] 02-02-PLAN.md — Wave 2: spend governor (shrink, restore, overrun record, race fixes) and auto-manage switch
- [ ] 02-03-PLAN.md — Wave 2: refunds, chargebacks and debt; durable holds for paid data calls

**Wave 3** *(blocked on Wave 2 completion)*

- [ ] 02-04-PLAN.md — Wave 3: low-credit email, daily reconciliation, cron wiring
- [ ] 02-05-PLAN.md — Wave 3: tenant gateway, cross-tenant and leak tests, CI workflow
- [ ] 02-06-PLAN.md — Wave 3: owner suspend/restore script, view-only UI, free live-check script

**Wave 4** *(blocked on Wave 3 completion)*

- [ ] 02-07-PLAN.md — Wave 4: fair sharing of provider limits and flood load test

**Wave 5** *(blocked on Wave 4 completion)*

- [ ] 02-08-PLAN.md — Wave 5: full verification, owner-run free live checks and Paddle sandbox (paid live tests deferred)

### Phase 3: Customer Billing & Lead Data UI

**Goal**: A subscribed customer can pay, manage their wallet, and find, enrich, save and export leads, seeing each cost up front and having it charged to their own credits
**Depends on**: Phase 2
**Requirements**: SUB-01, SUB-03, WAL-02, WAL-05, LEAD-01, LEAD-02, LEAD-03, LEAD-04, LEAD-05, LEAD-06, LEAD-07, LEAD-08, LIST-01, LIST-02, LIST-03
**Success Criteria** (what must be TRUE):

  1. A new user subscribes at $200/month through Paddle checkout and the app unlocks. They can open the Paddle customer portal to change their card, see invoices and cancel, and cancelling locks the app again
  2. A user buys a credit pack and sees the credits arrive once. They see their balance, held amount and full history of top-ups, charges and refunds. They can turn on auto top-up, and the saved card is charged for the chosen pack when the balance drops below their threshold
  3. A user can search companies and people in plain English and/or with filters, paste a list of domains, find an email by name and company, and find a phone number from a LinkedIn URL. They see the credit cost before each paid action and the charge in their history afterwards
  4. A user can upload a list for batch email finding and run "find people + emails" as background jobs, watch progress until each job is done, and get the results even after closing the tab
  5. A user can save results into named lists, rename and delete lists, remove leads from them, and export a list to CSV (cells that would run as spreadsheet formulas are escaped). Cross-tenant tests cover every new route and server action

**Plans**: TBD
**UI hint**: yes

### Phase 4: Customer Outreach & Inbox UI

**Goal**: A customer can go from "enter my domain" to an approved AI campaign that sends emails within their wallet, then work replies and hot leads in one inbox
**Depends on**: Phase 3 (and the Phase 2 spend governor verified live)
**Requirements**: CAMP-01, CAMP-02, CAMP-03, CAMP-04, CAMP-05, CAMP-06, CAMP-07, CAMP-08, CAMP-09, CAMP-10, CAMP-11, LIST-04, INBX-01, INBX-02, INBX-03, INBX-04, INBX-05, INBX-06, INBX-07, INBX-08, COMP-01, TEN-05, TEN-06
**Success Criteria** (what must be TRUE):

  1. A user enters their company domain (refused if another customer already owns it) and gets AI-drafted campaigns. They can edit targeting and email briefs (with a warning that re-targeting drops uncontacted leads), set a custom sender name, and preview the first email. They can also import their own leads from CSV (seeing which rows were imported or skipped) or turn a saved list into a campaign in one click
  2. A user starts lead search, sees lead counts and sample leads in review, sets send days and a daily budget, then approves to start sending. Approval is refused with a clear message when the wallet can't cover the reservation. A test proves that no route reaches Explee approve or start without going through the Phase 2 wallet reservation and governor
  3. A user can stop, restart, archive and unarchive campaigns and turn on AI auto-reply. They always see a plain-English status (searching, in review, sending, paused) that explains why a campaign isn't sending, for example because credits ran out
  4. A user sees all conversations across their campaigns, filterable by "needs reply" and by campaign. They can read a full thread with the enriched lead profile, reply with cc and attachments, download lead attachments through Outlead links, and set a lead's status and a private note. New replies appear within a few minutes without a refresh
  5. A customer must verify domain ownership (DNS TXT or verification email) before their workspace is created, and their first campaign cannot send until the owner approves it from an admin approval queue
  6. A user sees a hot-leads feed that contains only their own leads, and gets an email when a lead becomes hot. Their do-not-contact lists affect only their own campaigns. Cross-tenant tests cover every campaign, inbox, attachment, hot-lead and suppression route

**Plans**: TBD
**UI hint**: yes

### Phase 5: Admin, Analytics & Hardening

**Goal**: Customers see what their campaigns did and what they spent at Outlead prices, the owner can run the business from one console, and GDPR erasure is honored across all stored data
**Depends on**: Phase 4
**Requirements**: ANLY-01, ANLY-02, ANLY-03, ANLY-04, ADM-01, ADM-02, ADM-03, ADM-04, ADM-05, COMP-02
**Success Criteria** (what must be TRUE):

  1. A user sees campaign analytics (emails sent, replies, reply rate, hot leads, spend) for today, 7 days, 30 days and all time, project totals with a per-campaign breakdown, and A/B results for first-email variants. Every spend figure comes from the Outlead ledger, never from Explee's cost
  2. The owner sees every customer's subscription status, credit balance and usage, plus margin (customer charges against Explee cost) per customer and in total, with reconciliation differences flagged
  3. The owner sees the master Explee balance and sending status and gets an alert when the balance runs low. The owner can set the markup per email and per data credit and the credit pack sizes, and new charges use the new prices
  4. The owner can pause any customer, which drops their sending budget to 0 and locks their features, and can make credit adjustments that are recorded in the ledger with who made them and why. Non-owner accounts get 404 on every admin route
  5. When a lead is erased (through Explee's lead.erased event or a manual request), it disappears from lists, the inbox mirror and all other stored Outlead data

**Plans**: TBD
**UI hint**: yes

## Progress

**Execution Order:**
Phase 0 (owner gate) runs before or alongside Phase 1. Build phases run in numeric order: 1 → 2 → 3 → 4 → 5

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 0. Business Approvals & Accounts | n/a (owner) | Not started | - |
| 1. Platform Foundation | 5/7 | In Progress|  |
| 2. Server Domain Layer | 1/8 | In Progress|  |
| 3. Customer Billing & Lead Data UI | 0/TBD | Not started | - |
| 4. Customer Outreach & Inbox UI | 0/TBD | Not started | - |
| 5. Admin, Analytics & Hardening | 0/TBD | Not started | - |

### Phase 6: App Redesign and Explee Agent Features

**Goal:** Restyle the customer app from the design template in `Outleas website redesign/` (a visual template only: no pricing copy, no promises, current prices unchanged) and connect the Explee agent features: business analysis with suggested campaigns, a "Review before sending" step (project budget stays 0 until the customer approves, inside Explee's ~12h auto-approve window), setup pages (company profile, targeting, sending schedule, auto-replies, email sequence), inbox and sent, on Explee's default shared mailboxes. Spend still goes through the tenant-guarded gateway and the customer's wallet.
**Requirements**: UI6-01, UI6-02, UI6-03, UI6-04, AGT6-01, AGT6-02, AGT6-03, AGT6-04, AGT6-05, AGT6-06, AGT6-07, AGT6-08, AGT6-09, AGT6-10, AGT6-11 (defined in 06-COVERAGE.md)
**Depends on:** Phase 5
**Plans:** 7/7 plans executed (browser tests and owner checks pending)

Plans:

- [x] 06-01-PLAN.md — Light theme (Geist, Geist Mono) and the new app shell: grouped sidebar, top bar with credit, locks that follow the account (wave 1)
- [x] 06-02-PLAN.md — Review before sending, money-safe core: project gate at budget 0, Approve through the wallet hold and spend governor, safe Find leads and Resume, gateway reads for the review screen, owner's live check script (wave 1)
- [x] 06-03-PLAN.md — Setup backend: company profile table and fold into instructions, real campaign update fields, My copy, auto-reply settings, Server Actions (wave 2)
- [x] 06-04-PLAN.md — Overview with analysis state and real KPIs, Campaigns list, campaign page with stage tracker and review panel (wave 2)
- [x] 06-05-PLAN.md — Template restyle of landing, pricing, welcome, legal and auth pages, with a copy guard test (wave 2)
- [x] 06-06-PLAN.md — Inbox (three tabs, thread, reply, status, note), Sent page and hot leads on the provider's real shapes (wave 3)
- [x] 06-07-PLAN.md — Setup pages: Company profile, Targeting with re-aim warning, Schedule, Auto-replies, Email sequence with My copy and preview (wave 3)
