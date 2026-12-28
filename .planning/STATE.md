---
gsd_state_version: 1.0
milestone: v1.1
milestone_name: Internal Outreach Usability
current_phase: 07
current_phase_name: reply-and-do-not-contact
status: executing
stopped_at: Completed 07-06-PLAN.md
last_updated: "2026-12-21T13:04:57.239Z"
last_activity: 2026-12-21
last_activity_desc: Milestone v1.1 started
progress:
  total_phases: 2
  completed_phases: 1
  total_plans: 6
  completed_plans: 6
  percent: 50
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-11-30)

**Core value:** A paying customer can go from "enter my domain" to an AI campaign sending emails and replies landing in their inbox, with every action billed correctly against their own wallet and never against another customer.
**Current focus:** Phase 07 — reply-and-do-not-contact

## Current Position

Phase: 07 (reply-and-do-not-contact) — EXECUTING
Plan: 6 of 6
Status: All plans executed, ready for verification
Last activity: 2026-12-21 — Phase 07 execution started

## Performance Metrics

**Velocity:**

- Total plans completed: 0
- Average duration: -
- Total execution time: 0 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| - | - | - | - |

**Recent Trend:**

- Last 5 plans: -
- Trend: -

*Updated after each plan completion*
**Per-Plan Metrics:**

| Plan | Duration | Tasks | Files |
|------|----------|-------|-------|
| Phase 02 P01 | 59min | 4 tasks | 17 files |
| Phase 06 P01 | ~1h | 3 tasks | 13 files |
| Phase 07 P01 | 62min | 3 tasks | 18 files |
| Phase 07 P03 | 11min | 3 tasks | 6 files |
| Phase 07 P02 | 22min | 3 tasks | 11 files |
| Phase 07 P04 | 17min | 3 tasks | 8 files |
| Phase 07 P05 | 13min | 2 tasks | 4 files |
| Phase 07 P06 | 25min | 3 tasks | 6 files |

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- [Roadmap]: Horizontal layers at coarse granularity: foundation, then server domain layer, then customer UI (two slices), then admin/analytics/hardening
- [Roadmap]: The GATE-01..05 owner prerequisites form Phase 0, a sentinel phase with no code
- [Roadmap]: No customer-facing campaign approve/start before the Phase 2 wallet reservation and spend governor are verified live; the campaign UI arrives in Phase 4
- [Research]: Better Auth (not Supabase Auth); Neon (Vercel Marketplace, decided 2026-12-01, replaces Supabase) used as plain Postgres via Drizzle; the outreach spend lever is the project daily_budget_usd (not monthly-cap, which has a $500 minimum)
- [Phase 02]: Recorded debt is stored on the wallet and paid inside the top-up transaction before the reservation is sized (D-15)
- [Phase 02]: Chosen daily budget is stored apart from the budget in effect; stopped_for_credit dropped
- [Phase 02]: A refused budget raise is taken back only on a certain refusal; 429 or unclear errors keep the record
- [Phase 07]: campaign_leads.answered_at records an answered reply; outreach_messages.mailbox_email keeps the sending account identifiable after removal
- [Phase 07]: A manual block sets a lead to completed, so removing it cannot restart the sequence
- [Phase 07]: Only manual do-not-contact entries can be deleted; bounce and unsubscribe entries are permanent
- [Phase 07]: Any do-not-contact entry matching the address or domain keeps a lead out of Needs reply
- [Phase 07]: The conversation card fills the screen height on large screens, as the design draws it
- [Phase 07]: A lead cell is sent to only if z.email() accepts it as one bare address; anything else is completed
- [Phase 07]: The send tick leases a claimed lead for 15 minutes through nextSendAt
- [Phase 07]: mailboxes.last_synced_at is the last sync attempt, written before connecting
- [Phase 07]: Only the sender's own words are classified; quoted history is stripped first
- [Phase 07]: A refused recipient bounces the lead without a do-not-contact entry; only connection failures are undone by a successful check
- [Phase 07]: Mail older than the account's first use is skipped; errored accounts are still synced, at most every 15 minutes

### Pending Todos

None yet.

### Blockers/Concerns

- [Phase 1, 2026-12-01]: Owner chose Vercel Hobby (free) for now: private preview only, cron daily in vercel.json. Plans 01-06 and 01-07 (production) are deferred. Before any paying customer: Vercel Pro (Hobby is non-commercial), cron back to every minute, paid Neon, Resend.

- [Phase 0]: GATE-04 (Vercel Pro / paid Neon) and GATE-05 (key rotation) are needed before Phase 1 deploys; GATE-01 (Paddle), GATE-02 (Explee resale) and GATE-03 (Explee Standard + card + payment) must close before Phase 2 starts
- [Phase 2]: Research flag: Paddle credit packs, webhooks and refunds; ledger schema; how strictly Explee enforces the daily budget, how fresh billing/usage is, and what budget a new project starts with (needs live negative tests)
- [Phase 3]: WAL-05 auto top-up depends on Paddle charging a saved card for a one-time pack; confirm during planning
- [Phase 4]: Research flag: whether Explee rejects a person_id that isn't in the campaign; webhook availability on the bought plan; CAMP-10 sender name needs the Standard plan
- [Abuse]: One abusive tenant can get the shared Explee org banned. Research suggests domain verification and manual approval of each customer's first campaign; neither is a v1 requirement yet
- Phase 2: not for customers before plan 02-02 (saving the budget form while lowered overwrites the chosen budget; sync and form do not yet record the provider budget)
- [Phase 07]: Production still needs migration 0016_answered_at before the phase 07 code is deployed (the .env.local database was migrated by the owner, 07-03 Task 3; columns not queried)

### Roadmap Evolution

- Phase 6 added: App Redesign and Explee Agent Features (design template in `Outleas website redesign/` is visual only; keep current prices)

## Deferred Items

Items acknowledged and carried forward from previous milestone close:

| Category | Item | Status | Deferred At |
|----------|------|--------|-------------|
| *(none)* | | | |

## Session Continuity

Last session: 2026-12-21T13:04:57.228Z
Stopped at: Completed 07-06-PLAN.md
Resume file: None

### Quick Tasks Completed

| Date | Task | Directory |
|------|------|-----------|
| 2026-12-03 | Landing page rebuilt in the template layout | quick/20261203-landing-template |
| 2026-12-03 | Signed-in app switched to the v1 design | quick/20261203-app-v1-design |
| 2026-12-03 | Full v1 design with sample data | quick/20261203-app-v1-sample |
| 2026-12-03 | v1 design shown exactly | quick/20261203-app-v1-exact |
| 2026-12-03 | Landing page shown exactly as the PDF (local) | quick/20261203-landing-exact |
| 2026-12-03 | No sample data in builds; pushed | quick/20261203-no-sample-live |
| 2026-12-03 | Test login script | quick/20261203-test-user |
| 2026-12-04 | Admin credit and markup forms | quick/20261204-admin-forms |
| 2026-12-04 | Online top-up switched off | quick/20261204-topup-off |
| 2026-12-04 | Onboarding after analysis, campaign controls, email page error | quick/20261204-onboarding-feedback |
| 2026-12-08 | New campaign button and form | quick/20261208-new-campaign |
| 2026-12-08 | Provider minimum daily budget | quick/20261208-min-budget |
| 2026-12-08 | Reserved credit shown under Credit | quick/20261208-reserved-credit |
| 2026-12-29 | Accounts with no credit are blocked | quick/20261229-credit-block |
