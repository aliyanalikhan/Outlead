---
phase: 07-reply-and-do-not-contact
plan: 05
subsystem: api
tags: [imapflow, imap, timeouts, suppression, reply-classification, cron]

requires:
  - phase: 07-reply-and-do-not-contact
    provides: inbox sync, do-not-contact list, paused-mailbox sync (07-01 to 07-04)
provides:
  - Bounded IMAP connections and an attempt time recorded before each mailbox sync
  - stripQuoted, so only the sender's own words are classified
affects: [internal inbox sync, sending accounts page]

actuals:
  tokens: 2463
  tasks: 2
  commits: 3

tech-stack:
  added: []
  patterns:
    - A sync queue ordered by last attempt, written before the attempt
    - Reply classification sees the body without quoted history; storage and bounce parsing see all of it

key-files:
  created: []
  modified:
    - src/server/internal/inbox-sync.ts
    - src/app/app/mailboxes/page.tsx
    - test/integration/internal-sync.test.ts
    - test/unit/internal-pipeline.test.ts

key-decisions:
  - "mailboxes.last_synced_at is now the time of the last sync attempt, not of the last success; the page says Last checked"
  - "Lines quoted with > are removed one by one; without them, everything from the attribution line down is cut"

requirements-completed: [RPLY-02, RPLY-03, SUPP-01]

coverage:
  - id: D1
    description: "A mailbox that fails to sync goes to the back of the queue, a paused one stays paused, and the IMAP client has connect, greeting and socket timeouts"
    requirement: RPLY-02
    verification:
      - kind: integration
        ref: "test/integration/internal-sync.test.ts#moves a mailbox that fails on its first sync to the back of the queue, still paused"
        status: pass
      - kind: integration
        ref: "test/integration/internal-sync.test.ts#reads a paused mailbox and leaves it paused when the sync fails"
        status: pass
    human_judgment: false
  - id: D2
    description: "The sending accounts page labels the recorded time Last checked"
    verification: []
    human_judgment: true
    rationale: "Label text only; checked by typecheck and reading the diff, not viewed in a browser"
  - id: D3
    description: "Quoted text adds no do-not-contact entry, typed opt-outs are still classified, and the stored body keeps its quotes"
    requirement: SUPP-01
    verification:
      - kind: unit
        ref: "test/unit/internal-pipeline.test.ts#keeps only what the lead typed in a reply"
        status: pass
      - kind: integration
        ref: "test/integration/internal-sync.test.ts#does not unsubscribe a lead for the quoted opt-out line of our own email"
        status: pass
    human_judgment: false

duration: 13min
completed: 2026-12-21
status: complete
---

# Phase 07 Plan 05: Inbox Sync Queue and Quoted Opt-out Summary

**A broken mailbox now goes to the back of the sync queue with bounded IMAP timeouts, and a quoted "unsubscribe" line no longer blocks a lead.**

## Performance

- **Duration:** about 13 min
- **Started:** about 2026-12-21T06:56Z
- **Completed:** 2026-12-21T07:09Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments

- IMAP connections give up after 10 s (connect, greeting) or 15 s of socket silence, and an `error` event has a listener (verification gap 2, CR-02).
- The attempt time is written before connecting, so a failing or hanging mailbox cannot stay first in the queue.
- `stripQuoted` removes quoted history before classification (CR-01). A typed `<` is no longer read as the start of a tag.

## Task Commits

1. **Task 1: A broken mailbox cannot hold up inbox sync** - `6acb015` (fix)
2. **Task 2: Quoted text is not the lead's own words** - `9924f2e` (test), `bf06600` (fix)

## Verification

- `internal-sync` and `internal-suppression`: 21 passed. `internal-reply` and `internal-inbox`: 23 passed. Unit tests: 12 passed.
- `npx tsc --noEmit` and `npx eslint src test`: clean.
- The new tests for both fixes were run before their fixes and failed.
- The IMAP client and the mailer are mocked; no email was sent and no real IMAP server was contacted.
- The full `npm test` was not run, as the plan says.

## Decisions Made

None beyond the plan; see `key-decisions`.

## Deviations from Plan

- **[Rule 1 - Bug] Attribution cannot start on a typed "On ..." line.** The second line of a wrapped "On ... wrote:" attribution may not itself start with "On ". `extractPlainText` collapses blank lines, so without this a typed line such as "On second thought, unsubscribe me" directly above the attribution would be removed with it. Covered by the unit test. Part of `bf06600`.
- **Tracer gate:** no mid-run human check after Task 1. `human_verify_mode` is `end-of-phase`, the plan is `autonomous: true`, and the tracer's verify is automated and passed.

## Known Limits

- Quote detection covers `>` lines, English "On ... wrote:" and Outlook headers. Replies quoted any other way, including some HTML-only ones, can still be read as the lead's words.
- Base64 bodies are still not decoded (review WR-11).
- Unsubscribe entries already recorded from quoted text stay; they are permanent (D-06) and there is no backfill.
- A paused mailbox that keeps failing shows a fresh "Last checked" time and no error, because D-05 leaves `lastError` untouched.
- A healthy IMAP server that is silent for 15 s during a command now fails the sync, and an active mailbox is then marked errored.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Both gap-closure plans (07-04, 07-05) are done and phase 07 is ready for re-verification. Migration `0016_answered_at` is still needed in production before the phase 07 code is deployed.

## Self-Check: PASSED

All four modified files are in the diff from `3ca1c88`, and commits `6acb015`, `9924f2e` and `bf06600` are in the log.

---
*Phase: 07-reply-and-do-not-contact*
*Completed: 2026-12-21*
