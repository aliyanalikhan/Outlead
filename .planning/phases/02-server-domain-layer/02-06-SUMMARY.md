---
phase: 02-server-domain-layer
plan: 06
subsystem: owner-ops-suspension
tags: [cli, suspension, provider-check, billing-ui]
requires: [02-02, 02-03]
provides:
  - Owner CLI scripts/account.mjs (suspend, restore, show) with upstream confirmation
  - View-only suspension notices in app layout, Billing, and Pricing
  - Free-only live check script scripts/provider-check.mjs
affects:
  - scripts/account.mjs
  - scripts/provider-check.mjs
  - src/app/app/layout.tsx
  - src/app/app/billing/page.tsx
  - src/app/(marketing)/pricing/page.tsx
  - test/integration/account-script.test.ts
  - test/integration/provider-check.test.ts
decisions:
  - "account.mjs uses APP_URL or BETTER_AUTH_URL and CRON_SECRET to trigger /api/cron/tick and confirms upstream_budget_usd"
metrics:
  tasks: 3
  completed_at: "2026-12-02"
---

# Phase 02 Plan 06: Owner Ops, Suspension UI & Provider Check Summary

## What Was Built

1. **Owner Account Script (`scripts/account.mjs`)**:
   - Exports `setStatus`, `show`, `triggerRun`, and `confirmed`, plus CLI `suspend|restore|show <email>`.
   - `suspend` and `restore` trigger `/api/cron/tick` and verify `upstream_budget_usd` before reporting success.

2. **Suspended View-Only UI (`src/app/app/layout.tsx`, `src/app/app/billing/page.tsx`, `src/app/(marketing)/pricing/page.tsx`)**:
   - `AppLayout` renders a suspension `FormAlert` above `children` when `accounts.status === 'suspended'`.
   - `BillingPage` and `PricingPage` replace `TopUp` with a neutral `FormAlert` when suspended.

3. **Free-Only Provider Check Script (`scripts/provider-check.mjs`)**:
   - Exports `request` (allowlisting only `GET`, `PATCH .../budget` with `{ daily_budget_usd: 0 }`, and `PATCH .../autopilot` with `{ autopilot_enabled: false }`) and `runChecks`.
   - Redacts `EXPLEE_API_KEY` from all output.

## Verification

- `npx vitest run test/integration/account-script.test.ts`
- `npx vitest run test/integration/provider-check.test.ts`
- `npm run lint`
