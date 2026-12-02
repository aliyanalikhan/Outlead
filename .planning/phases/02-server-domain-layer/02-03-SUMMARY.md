---
phase: 02-server-domain-layer
plan: 03
subsystem: billing-credits-holds
tags: [paddle, refunds, chargebacks, debt, holds, concurrency]
requires: [02-01]
provides:
  - Per-adjustment creditReturns tracking, debt_micros, and chargeback suspension
  - Durable holds in withCharge, Busy cap (3 open holds), and expireStaleHolds (24h)
affects:
  - src/server/billing/credits.ts
  - src/server/billing/charge.ts
  - src/server/leads/service.ts
  - src/server/leads/actions.ts
  - test/integration/billing.test.ts
  - test/integration/usage.test.ts
tech-stack:
  added: []
  patterns:
    - "Pre-tax paid_minor and adjustment subtotal share calculation"
    - "Oldest-purchase-first attribution for chargeback removal"
    - "Durable holds table with 2-minute Busy cap and 24-hour stale expiry"
key-files:
  created: []
  modified:
    - src/server/billing/credits.ts
    - src/server/billing/charge.ts
    - src/server/leads/service.ts
    - src/server/leads/actions.ts
    - test/integration/billing.test.ts
    - test/integration/usage.test.ts
decisions:
  - "Chargeback and chargeback_warning suspend the account even when take is 0; reversals do not lift suspension (D-13)"
  - "Open holds older than 24 hours are expired by expireStaleHolds; late settlements record absorbed_micros and charge nothing (D-18)"
metrics:
  tasks: 2
  completed_at: "2026-12-01"
---

# Phase 02 Plan 03: Refunds, Chargebacks & Durable Holds Summary

## What Was Built

1. **Refunds, Chargebacks, Warnings & Reversals (`src/server/billing/credits.ts`)**:
   - `creditPurchase` stores pre-tax `paidMinor` (`total - tax`).
   - `applyAdjustment` handles `refund`, `chargeback`, `chargeback_warning`, `chargeback_reverse`, and `chargeback_warning_reverse`, writing `credit_returns` rows, suspending on disputes, attributing spent credit oldest-purchase-first, recording unrecovered returns in `wallets.debt_micros`, and ending in `rebalance(tx, accountId)`.

2. **Durable Holds & Stale Expiry (`src/server/billing/charge.ts`, `src/server/leads/service.ts`, `src/server/leads/actions.ts`)**:
   - `withCharge` locks the wallet, checks `active` (`AccountSuspended`), available credit (`InsufficientCredits`), and open holds in the last 2 minutes (`Busy` at >= 3), inserts a `holds` row, and captures or releases after the provider call.
   - Added `expireStaleHolds(now)` to release open holds older than 24 hours; late settlements record `absorbed_micros` without charging.
   - Updated `leads/service.ts` to return `providerMicros` and `leads/actions.ts` to map `AccountSuspended` and `Busy`.

## Verification

- `npx vitest run test/integration/billing.test.ts` (21/21 passed)
- `npx vitest run test/integration/usage.test.ts`
- `npm run lint` (exited 0)
- `npm run build`
