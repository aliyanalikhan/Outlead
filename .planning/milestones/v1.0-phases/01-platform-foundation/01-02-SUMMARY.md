---
phase: 01-platform-foundation
plan: 02
status: complete
completed: 2026-12-01
requirements-completed: []
---

# Plan 01-02 Summary: data model, job runner, webhook inbox

All Phase 1 tables exist with money rules enforced by Postgres, the ledger is append-only, RLS is on for all 13 tables, and sign-up creates one account and one empty wallet. The cron tick claims jobs safely, retries and dead-letters them. Signed webhook deliveries are stored and queued exactly once.

## Verification

- `npx vitest run`: 3 files, 22 tests passed against a fresh Neon database.
- `npx playwright test`: 4 passed (includes `npm run build`). `tsc` and `eslint` pass.
- Not checked: the cron on Vercel (Plan 07), real provider webhooks (Phase 2).

## For later plans

- Migrations: `0000_auth.sql`, `0001_app_schema.sql`, `0002_ledger_guards.sql`. All applied to the dev database.
- Research assumption A2 confirmed: with RLS on and no policies, the table-owner connection still reads and writes.
- Vitest harness: one `outlead_test_*` database per run, dropped afterwards. `truncateAll()` refuses any other database. `test/setup/env.ts` overwrites mail and auth settings, so tests never send email.

## Deviations

- `runJob` also dead-letters a job claimed more than `max_attempts` times, so a handler that always times out cannot loop forever.
- `webhookProviders()` returns a `Map`, so names like `constructor` are unknown providers.
- Vitest warns that `vitest.config.ts` will need ESM in a future Vite version.

## Known limit

- The cron claims 10 jobs at a time; a batch of slow handlers could pass the 60 s limit and be re-run by the lease. Revisit when Phase 2 adds real handlers.

AUTH-01 stays open until login exists.
