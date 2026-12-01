---
phase: 02-server-domain-layer
plan: 01
subsystem: payments
tags: [paddle, webhooks, wallet, ledger, spend-governor, drizzle, postgres, explee]

requires:
  - phase: 01
    provides: wallets and wallet_ledger, signed Paddle webhook inbox, migration script, fresh-database test setup
provides:
  - One rebalance step that pays debt, sets the daily budget in effect and sizes the campaign reservation
  - A verified top-up restores the chosen daily budget and pushes it to the provider after the webhook response
  - All phase 2 schema changes (migrations 0010 and 0011), applied to the online dev database
  - "--print-target stop point in scripts/migrate.mjs"
affects: [02-02 spend governor, 02-03 refunds and holds, 02-04 reconciliation and alerts, 02-06 suspend and restore]

actuals:
  tokens: 33719   # chars/4 over git diff 7756573..07d443a; about 10094 without the generated drizzle/meta snapshots. The base commit a5ae6db is earlier work and is not counted.
  tasks: 4
  commits: 5      # task commits, including the two base commits; the final docs commit is not counted

tech-stack:
  added: []
  patterns:
    - "lockWallet is the first lock of every money transaction"
    - "The provider budget is pushed outside the transaction and re-read until sent equals wanted"

key-files:
  created:
    - src/server/billing/rebalance.ts
    - src/server/billing/price.ts
    - drizzle/0010_server_domain.sql
    - drizzle/0011_drop_stopped_for_credit.sql
  modified:
    - src/db/app-schema.ts
    - src/server/billing/charge.ts
    - src/server/billing/credits.ts
    - src/server/billing/events.ts
    - src/app/api/webhooks/paddle/route.ts
    - src/server/outreach/service.ts
    - src/app/app/campaigns/page.tsx
    - test/integration/outreach.test.ts
    - test/integration/schema.test.ts
    - scripts/migrate.mjs

key-decisions:
  - "Recorded debt is stored on the wallet and paid inside the top-up transaction before the reservation is sized (D-15)"
  - "The chosen daily budget is stored apart from the budget in effect; stopped_for_credit is dropped and derived as daily < chosen"
  - "A refused budget raise is taken back only on a certain refusal; a 429 or an unclear error keeps the record"
  - "The online migration runs only after the printed host and database name are confirmed"

patterns-established:
  - "rebalance(tx, accountId) is the only place that sizes the campaign reservation after a top-up"
  - "pushForAccount runs in waitUntil after a money change and never throws"

requirements-completed: [WAL-01, SPEND-01]   # copied from the plan; both IDs are also declared by later plans (see Next Phase Readiness)

coverage:
  - id: D1
    description: "A signed top-up webhook credits the account once, pays debt, sizes the reservation and restores the chosen daily budget at the provider (fake provider)"
    requirement: WAL-01
    verification:
      - kind: integration
        ref: "test/integration/outreach.test.ts#top-up"
        status: pass
    human_judgment: false
  - id: D2
    description: "Migrations 0010 and 0011 applied to the online dev database"
    verification:
      - kind: manual_procedural
        ref: "npm run db:migrate printed 'Migrations applied' after the confirmed target line"
        status: pass
    human_judgment: false
  - id: D3
    description: "scripts/migrate.mjs --print-target shows the target without connecting"
    verification:
      - kind: other
        ref: "node scripts/migrate.mjs --print-target against an unreachable address exits 0"
        status: pass
    human_judgment: false

duration: 59min
completed: 2026-12-01
status: complete
---

# Phase 2 Plan 01: Top-up restores the chosen daily budget Summary

**A signature-verified Paddle top-up now credits the account, pays recorded debt, reserves 3 days of campaign budget and restores the customer's chosen daily budget at the provider (a fake in tests), with the phase 2 schema applied to the online dev database.**

## Performance

- **Duration:** about 59 min, including the wait at the Task 4 checkpoint
- **Started:** about 2026-12-01T12:25Z
- **Completed:** 2026-12-01T13:24Z
- **Tasks:** 4 of 4
- **Files modified:** 14 source, test, script and SQL files, plus 3 generated drizzle meta files (not counting the base commit)

## Accomplishments

- The earlier uncommitted work is its own commit, separate from all phase 2 changes.
- `rebalance` pays debt (D-15), sets the budget in effect (D-01) and sizes the reservation inside the top-up transaction.
- `pushProject` and `pushForAccount` send the budget after the webhook response; the provider budget record is written under the wallet lock there.
- Migrations 0010 and 0011 hold all phase 2 schema changes, so later plans generate none.

## Task Commits

1. **Task 1: Verify and commit the existing base** - `a5ae6db` (feat), `7756573` (docs(02))
2. **Task 2: Tracer, a verified top-up restores the chosen daily budget** - `9d5db1f` (test, RED), `03d4c74` (feat, GREEN)
3. **Task 3: --print-target stop point** - `07d443a` (chore)
4. **Task 4: Confirm the target and migrate** - no file change, no commit

## Verification

- Before the base commit: `db:local`, `lint` and `build` passed, `npm test` passed 75 of 75 (338 s). No fix was needed.
- Task 2: RED run 7 failed, 21 passed. GREEN run of the four targeted files 53 of 53 (388 s); `lint` and `build` exited 0.
- Task 3: `db:generate` reported "No schema changes"; the flag runs printed no credentials and migrated nothing.
- Task 4: `npm run db:migrate -- --print-target` printed `Migrating ep-winter-band-bb6udbdd.c-15.us-east-1.aws.neon.tech:5432/neondb`, identical to the line shown to the owner. `npm run db:migrate` then ran once, printed "Migrations applied" and exited 0.
- After Task 4: `lint` exited 0. The full test suite was not rerun after Task 2, and `build` was not rerun after Task 2.
- Row level security on 19 tables is asserted by `schema.test.ts` on a fresh database. It was not queried on the online dev database: the secret-read guard hook blocked the ad hoc check, and it was not worked around.

The test and build results for Tasks 1 to 3 come from the executor run that did those tasks.

## Migration confirmation

- The owner was asked to check the printed host against their Vercel database and that no live customers use it, and replied "confirmed". The executor received this reply through the orchestrator.
- Database migrated: `neondb` on the host above. The Vercel dashboard names the resource `neon-pink-lever`; no resource is literally named `outlead-dev`, which is the name the plan uses.
- Migration files: `drizzle/0010_server_domain.sql`, `drizzle/0011_drop_stopped_for_credit.sql`.

## Tracer feedback gate

Auto mode is off. The orchestrator's instruction was to stop at Task 4; the evidence is the passing top-up tests (provider budget 10, wallet [50, 36]).

## Decisions Made

None beyond the plan; see `key-decisions` for the ones the code now carries.

## Deviations from Plan

No auto-fixed issues. Two small additions in Task 2:

- One extra test: a 409 refusal takes back the raise record, a 429 keeps it.
- A 90 s timeout on the top-up tests (many round trips to the online database).

## Issues Encountered

- A secret-read guard hook blocked the first base commit command because it named an env-file pattern. The staged files were listed and checked instead; no env file was committed.
- `db:migrate` prints a `pg` warning that the SSL mode `require` will get weaker semantics in pg 9. The connection string should say `sslmode=verify-full` before that upgrade.

## User Setup Required

None.

## Next Phase Readiness

- **Not for customers before 02-02:** saving the budget form while the budget is lowered overwrites the chosen budget, and sync and the form do not yet record the provider budget.
- **Deployments on this database:** 0011 dropped `explee_projects.stopped_for_credit`. Any deployed build older than `03d4c74` that reads that column against this database will fail on project queries until redeployed. Whether such a build exists was not checked.
- WAL-01 and SPEND-01 stay open in REQUIREMENTS.md while later plans that declare them are unfinished.
- Nothing was pushed. The top-up path has been checked only with signed fake events and a fake provider.

## Self-Check: PASSED

Checked: the created files and drizzle snapshots exist; commits `a5ae6db`, `7756573`, `9d5db1f`, `03d4c74` and `07d443a` exist; `src`, `drizzle`, `test` and `scripts` have no uncommitted changes.
