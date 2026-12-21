---
status: testing
phase: 02-server-domain-layer
source: [02-VERIFICATION.md]
started: 2026-12-02T00:24:46Z
updated: 2026-12-02T00:24:46Z
---

## Current Test

number: 1
name: Free live provider check
expected: |
  Only GETs plus budget 0 and autopilot off are sent; exits 0; the key is never printed
awaiting: user response

## Tests

### 1. Free live provider check (node --env-file=.env.local scripts/provider-check.mjs)
expected: Only GETs plus budget 0 and autopilot off are sent; exits 0; the key is never printed
result: [pending]

### 2. Paddle sandbox: buy a pack, replay the webhook, refund, then chargeback; check /app/billing, /app/campaigns and /pricing while suspended
expected: Credit added once; refund and chargeback remove it; suspended account sees the view-only notice and no top-up button
result: [pending]

### 3. Leak test on a fast database (npx vitest run test/integration/leaks.test.ts)
expected: Both tests pass within the 300 s limit
result: [pending]

### 4. CI: add a git remote and DATABASE_URL_UNPOOLED secret, push, watch .github/workflows/test.yml
expected: Lint and the integration suite pass in CI
result: [pending]

### 5. Decide review finding CR-01 (unknown pack price id credits nothing and answers 200)
expected: Fix before any live purchase, or record an explicit override
result: [pending]

## Summary

total: 5
passed: 0
issues: 0
pending: 5
skipped: 0
blocked: 0

## Gaps
