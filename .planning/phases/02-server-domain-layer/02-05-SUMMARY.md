---
phase: 02-server-domain-layer
plan: 05
subsystem: gateway-security
tags: [gateway, multi-tenancy, client-hardening, leaks, ci]
requires: [02-02, 02-03]
provides:
  - Hardened Explee client (URL normalization guard, redirect error)
  - Tenant-guarded gateway (12 operations) with cross-tenant isolation suite
  - Key/branding leak tests, route allowlist, bundle scan, and GitHub Actions CI workflow
affects:
  - src/server/explee/client.ts
  - src/server/gateway/errors.ts
  - src/server/gateway/index.ts
  - src/server/outreach/service.ts
  - test/integration/gateway.test.ts
  - test/integration/leaks.test.ts
  - test/e2e/bundle.spec.ts
  - playwright.config.ts
  - .github/workflows/test.yml
decisions:
  - "Owner must add a GitHub remote and repository secret DATABASE_URL_UNPOOLED (dev database only) before .github/workflows/test.yml can run"
metrics:
  tasks: 3
  completed_at: "2026-12-02"
---

# Phase 02 Plan 05: Tenant-Guarded Gateway & Leak Prevention Summary

## What Was Built

1. **Client Hardening & Gateway Base (`src/server/explee/client.ts`, `src/server/gateway/errors.ts`, `src/server/gateway/index.ts`, `src/server/outreach/service.ts`)**:
   - `explee()` refuses paths where `new URL(url).href !== url` (`maybeCharged: false`) and sets `redirect: "error"`.
   - `listCampaigns(project, includeArchived)` supports `include_archived=true` for ownership checks.
   - `gateway/errors.ts` defines `NotFound` (404) and `GatewayError`.

2. **12 Guarded Gateway Operations (`src/server/gateway/index.ts`)**:
   - `getProject`, `listCampaigns`, `getCampaign`, `listCampaignLeads`, `listInbox`, `getThread`, `getAttachment`, `sendReply`, `listHotLeads`, `listSuppressionLists`, `getSuppressionList`, `addToSuppressionList`.
   - `sendReply` works at 0 credit, enforces `AccountSuspended`, 1..10,000 char validation, 20/min rate limit, and `can_reply === true`.
   - Suppression lists use `outlead-{providerProjectId}-{name}` and `project_ids: [own]`.

3. **Leak Tests, Bundle Scan & CI (`test/integration/leaks.test.ts`, `test/e2e/bundle.spec.ts`, `playwright.config.ts`, `.github/workflows/test.yml`)**:
   - Verified no canary key, provider name, or signed URLs leak into logs, actions, gateway responses, or `.next/static` + public pages.
   - Verified route allowlist and server-only `explee/client` imports.

## Verification

- `npx vitest run test/integration/gateway.test.ts`
- `npx vitest run test/integration/leaks.test.ts`
- `npm run lint` (exited 0)
