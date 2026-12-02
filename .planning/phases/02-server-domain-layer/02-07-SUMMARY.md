---
phase: 02-server-domain-layer
plan: 07
subsystem: fairness-rate-limits
tags: [rate-limit, fairness, gateway, outreach, leads]
requires: [02-04, 02-05]
provides:
  - guardProvider(accountId) in src/server/gateway/limits.ts
  - Exempted governor, budget lowerings/stops, and auto-manage off
  - Project creation caps (3/acct/hr, 15/all/hr) and Campaigns page-visit usage cap (1/acct/min, 4/all/min)
  - Flood load test and limit boundary suite in test/integration/fairness.test.ts
affects:
  - src/server/gateway/limits.ts
  - src/server/gateway/index.ts
  - src/server/leads/service.ts
  - src/server/leads/actions.ts
  - src/server/outreach/service.ts
  - src/server/outreach/actions.ts
  - src/app/app/campaigns/page.tsx
  - test/integration/fairness.test.ts
decisions:
  - "2000 req/hr reserved for governor by capping all customers at 8000 req/hr"
metrics:
  tasks: 2
  completed_at: "2026-12-02"
---

# Phase 02 Plan 07: Tenant Fairness & Provider Limits Summary

## What Was Built

1. **Provider Guard (`src/server/gateway/limits.ts`, `src/server/gateway/index.ts`, `src/server/leads/service.ts`)**:
   - `guardProvider(accountId)` enforces `30/m` and `600/h` per account, and `120/m` and `8000/h` across all customers, throwing `Busy` on the first exceeded limit.
   - Wired into `gateway/index.ts` (`upstream()`) and `leads/service.ts` (`searchPeople`, `findEmail`).

2. **Outreach Writes, Creation Caps & Page-Visit Caps (`src/server/outreach/service.ts`, `src/server/outreach/actions.ts`, `src/server/leads/actions.ts`, `src/app/app/campaigns/page.tsx`)**:
   - `createProject` enforces `guardProvider` + `project-create:{id}` (3/hr) + `project-create:all` (15/hr), and maps provider `429` to a busy `OutreachError`.
   - `setDailyBudget` calls `guardProvider` only on raises; `setAutoManage` calls `guardProvider` only when enabling. Stops, lowerings, and governor calls stay exempt.
   - `campaigns/page.tsx` gates visit syncs with `outreach-sync:{id}` (1/min) + `usage-read:visits` (4/min) + `guardProvider`.

## Verification

- `npx vitest run test/integration/fairness.test.ts`
- `npm run lint`
- `npm run build`
