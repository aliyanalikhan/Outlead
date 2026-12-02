---
phase: 02-server-domain-layer
plan: 04
subsystem: alerts-reconciliation
tags: [alerts, email, reconciliation, cron]
requires: [02-02, 02-03]
provides:
  - Low-credit alert levels (1/2/3) in rebalance with email.credit job
  - Daily 7-day drift reconciliation per account (reconciliations table)
  - Cron tick ordering: expireStaleHolds -> syncOutreach -> reconcile -> runDueJobs
affects:
  - src/server/billing/rebalance.ts
  - src/server/jobs/run.ts
  - src/lib/email-templates.ts
  - src/lib/auth.ts
  - src/server/reconcile.ts
  - src/app/api/cron/tick/route.ts
  - src/app/api/webhooks/paddle/route.ts
  - src/server/leads/actions.ts
  - src/server/outreach/actions.ts
  - src/app/app/campaigns/page.tsx
  - test/integration/alerts.test.ts
  - test/integration/reconcile.test.ts
tech-stack:
  added: []
  patterns:
    - "Alert levels compare balance (not free credit) so open data-call holds never trigger false warnings"
    - "Single-statement INSERT ... SELECT ON CONFLICT DO UPDATE per account in reconcile"
key-files:
  created:
    - src/server/reconcile.ts
    - test/integration/alerts.test.ts
    - test/integration/reconcile.test.ts
  modified:
    - src/server/billing/rebalance.ts
    - src/server/jobs/run.ts
    - src/lib/email-templates.ts
    - src/lib/auth.ts
    - src/app/api/cron/tick/route.ts
    - src/app/api/webhooks/paddle/route.ts
    - src/server/leads/actions.ts
    - src/server/outreach/actions.ts
    - src/app/app/campaigns/page.tsx
decisions:
  - "Reconciliation only records drift for the owner and never moves money"
metrics:
  tasks: 3
  completed_at: "2026-12-01"
---

# Phase 02 Plan 04: Low-Credit Alerts & Daily Reconciliation Summary

## What Was Built

1. **Low-Credit Alerts (`src/server/billing/rebalance.ts`, `src/lib/email-templates.ts`, `src/server/jobs/run.ts`)**:
   - `rebalance` computes alert level (1: below 7 days of chosen budget or $10 with no project; 2: lowered; 3: stopped) from `balance` for active accounts, enqueues `email.credit` when the level rises, and stores `credit_alert_level`.
   - Added `creditMessage` in `email-templates.ts` and `email.credit` handler, `runDueJobs`, and `runJobsSoon` in `jobs/run.ts`.

2. **7-Day Reconciliation (`src/server/reconcile.ts`, `src/app/api/cron/tick/route.ts`)**:
   - `reconcile(now)` fetches `/autogtm/billing/usage?days=8` (only when projects exist) and upserts one `reconciliations` row per account for the 7 complete UTC days (`upstream_micros`, `recorded_micros`, `charged_micros`, `absorbed_micros`, `ledger_gap_micros`, `held_gap_micros`).
   - Cron route runs `expireStaleHolds` -> `syncOutreach` (35s) -> `reconcile` (45s) -> `runDueJobs` -> `pruneExpiredCounters`.

3. **Immediate Email Dispatch**:
   - Wired `runJobsSoon()` into `webhooks/paddle/route.ts`, `leads/actions.ts`, `outreach/actions.ts`, and `campaigns/page.tsx`.

## Verification

- `npx vitest run test/integration/alerts.test.ts test/integration/email.test.ts` (8/8 passed)
- `npx vitest run test/integration/reconcile.test.ts test/integration/jobs.test.ts`
- `npm run lint` (exited 0)
- `npm run build`
