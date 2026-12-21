---
phase: 07-reply-and-do-not-contact
plan: 04
subsystem: api
tags: [nodemailer, zod, suppression, cron, drizzle, row-lock]

requires:
  - phase: 07-reply-and-do-not-contact
    provides: do-not-contact list, send tick, reply box (07-01 to 07-03)
provides:
  - One bare-address check (isOneAddress) used at send, reply and all four lead imports
  - A 15-minute claim lease so overlapping cron ticks send each step once
affects: [internal outreach send tick, lead imports]

actuals:
  tokens: 3000
  tasks: 3
  commits: 5

tech-stack:
  added: []
  patterns:
    - A recipient string reaches nodemailer only if isOneAddress accepts it
    - A claimed job is leased by moving its due time forward inside the claiming transaction

key-files:
  created: []
  modified:
    - src/server/internal/enrich.ts
    - src/server/internal/scheduler.ts
    - src/server/internal/reply.ts
    - src/server/internal/discover.ts
    - src/server/internal/service.ts
    - test/integration/internal-sync.test.ts
    - test/unit/internal-pipeline.test.ts
    - .planning/phases/07-reply-and-do-not-contact/deferred-items.md

key-decisions:
  - "A lead cell is sendable only if z.email() accepts it, the validator the do-not-contact screen uses; anything else is completed and never sent"
  - "The send tick leases a claimed lead for 15 minutes through nextSendAt; no schema change"

requirements-completed: [RPLY-01, RPLY-03, SUPP-01]

coverage:
  - id: D1
    description: "A stored cell that is not one bare address never reaches the mail server, from the send tick or the reply box"
    requirement: SUPP-01
    verification:
      - kind: integration
        ref: "test/integration/internal-sync.test.ts#never emails a cell that is not one bare address"
        status: pass
      - kind: integration
        ref: "test/integration/internal-reply.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "CSV imports store only cells holding one bare address"
    requirement: SUPP-01
    verification:
      - kind: unit
        ref: "test/unit/internal-pipeline.test.ts#keeps only one bare address from a CSV row"
        status: pass
    human_judgment: false
  - id: D3
    description: "Dataset, search and finder imports apply the same check"
    requirement: SUPP-01
    verification: []
    human_judgment: true
    rationale: "No test drives these three insert paths; checked by typecheck and reading the diff only"
  - id: D4
    description: "Two overlapping send ticks send a follow-up once, and a reply made during a tick still stops the sequence"
    requirement: RPLY-03
    verification:
      - kind: integration
        ref: "test/integration/internal-sync.test.ts#sends a follow-up once when a second tick runs during the send"
        status: pass
      - kind: integration
        ref: "test/integration/internal-sync.test.ts#does not re-arm the sequence when the user writes while a follow-up is being sent"
        status: pass
    human_judgment: false

duration: 17min
completed: 2026-12-21
status: complete
---

# Phase 07 Plan 04: Single-Address Sending and Claim Lease Summary

**Only a single bare address can be emailed, replied to or imported, and overlapping cron ticks now send each follow-up once.**

## Performance

- **Duration:** about 17 min
- **Started:** 2026-12-21T06:38:33Z
- **Completed:** 2026-12-21T06:55:20Z
- **Tasks:** 3
- **Files modified:** 8

## Accomplishments

- A cell with several addresses, a display name, group syntax or a comment is completed by the send tick before the do-not-contact lookup and the mailer (verification gap 1, CR-03).
- The reply box refuses such a cell, and all four lead imports skip it.
- The claiming transaction leases the lead, so a second tick finds nothing to send (CR-04).

## Task Commits

1. **Task 1: A lead cell that is not one bare address never reaches the mail server** - `5a391d4` (fix)
2. **Task 2: Imports keep only one bare address** - `18df58d` (test), `8281f7c` (fix)
3. **Task 3: Overlapping send ticks send a follow-up once** - `ee5163f` (test), `ae4fb45` (fix)

## Verification

- `internal-sync` and `internal-suppression`: 19 passed. `internal-reply`: 15 passed. Unit tests: 11 passed.
- `npx tsc --noEmit` and `npx eslint src test`: clean.
- The CSV test and the overlap test were run before their fixes and failed.
- The mailer is mocked in the send tests; no email was sent.
- The full `npm test` was not run, as the plan says.

## Decisions Made

None beyond the plan; see `key-decisions`.

## Deviations from Plan

- **Small addition (Rule 1):** `discoverAndEnrichLeads` now trims the email found by the search provider before checking it, so surrounding spaces alone do not drop a lead. Part of `8281f7c`.
- **Tracer gate:** no mid-run human check after Task 1. `human_verify_mode` is `end-of-phase`, the plan is `autonomous: true`, and the tracer's verify is automated and passed.

## Known Limits

- A lead already stored with a multi-address cell is completed when it next comes due. It is not split.
- `z.email()` also refuses some rare valid addresses; those leads are not emailed.
- A failed send is now retried after 15 minutes, not on the next tick, and the conversation screen can show the lease time as the next follow-up while the lead is claimed.
- A run cut off after the mail server accepted and before the message was stored still sends that step again (`shortcut:` comment in `scheduler.ts`).

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Ready for 07-05. Migration `0016_answered_at` is still needed in production before the phase 07 code is deployed.

## Self-Check: PASSED

All modified files are in the diff from `5962904`, and commits `5a391d4`, `18df58d`, `8281f7c`, `ee5163f` and `ae4fb45` are in the log.

---
*Phase: 07-reply-and-do-not-contact*
*Completed: 2026-12-21*
