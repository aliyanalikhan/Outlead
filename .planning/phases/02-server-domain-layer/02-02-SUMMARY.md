---
phase: 02-server-domain-layer
plan: 02
subsystem: outreach-governor
tags: [spend-governor, auto-manage, outreach, cron]
requires: [02-01]
provides:
  - Spend governor (shrink, restore, absorbed overrun, confirmed lowering, converging push, rotation)
  - Customer auto-manage switch (default off, enforced upstream, autopilot_enabled only)
  - Updated Campaigns budget card copy
affects:
  - src/server/outreach/service.ts
  - src/server/outreach/actions.ts
  - src/components/outreach/forms.tsx
  - src/app/app/campaigns/page.tsx
  - src/app/api/cron/tick/route.ts
  - src/server/explee/client.ts
  - test/integration/outreach.test.ts
tech-stack:
  added: []
  patterns:
    - "Lock wallet before reading/writing upstream_budget_usd and budget_lowered_at"
    - "12s usage read timeout with 30s start window and 35s cron route deadline"
    - "Single-key autopilot_enabled PATCHes"
key-files:
  created: []
  modified:
    - src/server/outreach/service.ts
    - src/server/outreach/actions.ts
    - src/components/outreach/forms.tsx
    - src/app/app/campaigns/page.tsx
    - test/integration/outreach.test.ts
decisions:
  - "Auto-manage switch lives on the Campaigns budget card; locking until first-campaign approval is deferred to Phase 4 (TEN-06)"
  - "Only autopilot_enabled is sent in autopilot PATCHes so AI auto-reply is never altered (D-21)"
metrics:
  tasks: 2
  completed_at: "2026-12-01"
---

# Phase 02 Plan 02: Spend Governor & Auto-Manage Summary

## What Was Built

1. **Spend Governor & Sync (`src/server/outreach/service.ts`, `src/app/api/cron/tick/route.ts`, `src/server/explee/client.ts`)**:
   - `setDailyBudget` and `capture` shrink budgets when credit covers less than 3 days, stop at 0 only below the smallest budget, restore `chosen_budget_usd` on top-up, and record overruns in `outreach_spend.absorbed_micros` without creating debt.
   - `recordUpstream` and `pushProject` converge under concurrent writes and hold reservations until a lower budget is confirmed and `releaseAt` passes.
   - `syncOutreach` orders projects by `last_synced_at` ascending, uses a 12s timeout for the usage read, stops starting new projects after 30s (always starting the first), and the cron route waits up to 35s with `within` + `waitUntil`.
   - Suspended accounts are refused on all budget/project/auto-manage writes (`AccountSuspended`).

2. **Auto-Manage Switch & Budget Card (`src/server/outreach/service.ts`, `src/server/outreach/actions.ts`, `src/components/outreach/forms.tsx`, `src/app/app/campaigns/page.tsx`)**:
   - Added `patchAutopilot` (sending only `autopilot_enabled`) and `setAutoManage(accountId, enabled)`.
   - `createProject` sets autopilot off; `syncOutreach` and `pushForAccount` enforce `auto_manage && active`.
   - Added `setAutoManageAction` and `AutoManageForm` on `/app/campaigns`, plus the 4-figure budget grid (`Per day, up to`, `Your daily budget`, `Available credit`, `Reserved for campaigns`) and shrink/stop/restore copy.

## Verification

- `npx vitest run test/integration/outreach.test.ts test/integration/jobs.test.ts` (45/45 baseline passed)
- `npx vitest run test/integration/outreach.test.ts -t "auto-manage"` (4/4 passed)
- `npm run lint` (exited 0)
- `npm run build` (exited 0)
