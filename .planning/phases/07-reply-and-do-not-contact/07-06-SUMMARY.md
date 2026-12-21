---
phase: 07-reply-and-do-not-contact
plan: 06
subsystem: api
tags: [imapflow, imap, nodemailer, smtp, suppression, reply-classification, cron]

requires:
  - phase: 07-reply-and-do-not-contact
    provides: inbox sync, do-not-contact list, sync queue and quoted-text stripping (07-01 to 07-05)
provides:
  - Inbox sync that saves its position per message and ignores mail from before the account was used
  - Opt-out classification on the lead's own words only
  - A refused recipient told apart from a broken sending account; connection failures repair themselves
affects: [internal inbox sync, internal send tick, sending accounts page]

actuals:
  tokens: 9013
  tasks: 3
  commits: 5

tech-stack:
  added: []
  patterns:
    - Long-running sync writes its position after each item, not at the end
    - Account errors caused by the network carry the CONNECTION_FAILED prefix, which a successful check undoes

key-files:
  created: []
  modified:
    - src/server/internal/inbox-sync.ts
    - src/server/internal/ai.ts
    - src/server/internal/mailboxes.ts
    - src/server/internal/scheduler.ts
    - test/integration/internal-sync.test.ts
    - test/unit/internal-pipeline.test.ts

key-decisions:
  - "Mail older than the account's first use (connected, or first sent from) is skipped, bounce notices included"
  - "A refused recipient bounces the lead without a do-not-contact entry, because such entries are permanent (D-06)"
  - "A successful inbox check reactivates only a connection failure; sign-in and limit errors need Test (D-05)"
  - "Errored accounts are still synced, at most every 15 minutes"

requirements-completed: [RPLY-01, RPLY-02, RPLY-03, SUPP-01]

coverage:
  - id: D1
    description: "A sync cut off part-way resumes after the last handled message, and old mail changes no lead"
    requirement: RPLY-02
    verification:
      - kind: integration
        ref: "test/integration/internal-sync.test.ts#keeps its place when a run is cut off, so the next run goes further"
        status: pass
      - kind: integration
        ref: "test/integration/internal-sync.test.ts#changes nothing for mail received before the account was first used"
        status: pass
      - kind: integration
        ref: "test/integration/internal-sync.test.ts#still reads replies that arrived while a removed account was disconnected"
        status: pass
    human_judgment: false
  - id: D2
    description: "Quoted HTML, our own subject and look-alike words add no do-not-contact entry; typed and subject-only opt-outs still block"
    requirement: SUPP-01
    verification:
      - kind: unit
        ref: "test/unit/internal-pipeline.test.ts#only the lead's own words"
        status: pass
      - kind: integration
        ref: "test/integration/internal-sync.test.ts#adds no entry for our own subject coming back or for quoted HTML"
        status: pass
      - kind: integration
        ref: "test/integration/internal-sync.test.ts#blocks an address that sends only the subject unsubscribe"
        status: pass
    human_judgment: false
  - id: D3
    description: "A refused recipient stops one lead, a network failure repairs itself, and an errored account is still read"
    requirement: RPLY-01
    verification:
      - kind: integration
        ref: "test/integration/internal-sync.test.ts#failed sends and checks"
        status: pass
    human_judgment: false

duration: 25min
completed: 2026-12-21
status: complete
---

# Phase 07 Plan 06: Unread Mail and False Unsubscribes Summary

**Inbox sync now gets further on every run, only the lead's own words can unsubscribe them, and one refused address or network blip no longer silences a sending account.**

## Performance

- **Duration:** about 25 min
- **Started:** about 2026-12-21T12:40Z
- **Completed:** 2026-12-21T13:05Z
- **Tasks:** 3
- **Files modified:** 6

## Accomplishments

- The sync position is saved after each message, reading starts at the account's first use, and NUL characters can no longer hold a mailbox (CR-05, verification gap 1).
- Quoted HTML and our own sent subjects are removed before classifying, and opt-out phrases match whole words (WR-12, verification gap 2). The stored message keeps the quote.
- A recipient refused at `RCPT TO` bounces that lead only. Connection failures are undone by the next working check, and errored accounts are still read (WR-13).

## Task Commits

1. **Task 1 (tracer): Every sync makes progress, and old mail changes nothing** - `e2a82b0` (fix)
2. **Task 2: Only the lead's own words can unsubscribe them** - `ca1731d` (test), `de70acf` (fix)
3. **Task 3: A failed send or check does not silence an account** - `b014e94` (test), `49cfd16` (fix)

## Verification

- `internal-sync`: 29 passed. `internal-reply`, `internal-suppression`, `internal-inbox`: 31 passed. Unit tests: 18 passed.
- `npx tsc --noEmit` and `npx eslint src test`: clean.
- The new tests for each fix were run before the fix and failed. The exceptions describe behaviour that already held: the reconnect case, the angle-bracket address case, the subject-only "unsubscribe" case and the four "blames the account" cases.
- The IMAP client and the mailer are mocked; no email was sent and no real mail server was contacted.
- The full `npm test` was not run, as the plan says.

## Decisions Made

None beyond the plan; see `key-decisions`.

## Deviations from Plan

**1. [Rule 2 - Missed opt-out] A subject that is exactly "unsubscribe" is never stripped**

- **Found during:** Task 2
- **Issue:** Removing sent subjects from the incoming subject would also eat part of the List-Unsubscribe subject if a sent subject were a substring of it (for example "subscribe"), and the opt-out would be lost.
- **Fix:** No sent subject is removed when the incoming subject is exactly "unsubscribe".
- **Files modified:** `src/server/internal/inbox-sync.ts`
- **Verification:** `blocks an address that sends only the subject unsubscribe` seeds a sent subject "subscribe"
- **Committed in:** `de70acf`

**2. Tracer gate:** no mid-run human check after Task 1, as in 07-05. `human_verify_mode` is `end-of-phase`, the plan is `autonomous: true`, and the tracer's verify is automated and passed.

**Total deviations:** 1 auto-fixed, plus the tracer gate note. No scope change.

## Known Limits

- Accounts already marked errored before this change have no `Connection failed: ` prefix. They are now read, but need Test before they send again.
- Base64 bodies are still not decoded (WR-11). Past false unsubscribes stay (WR-09).
- Broken accounts share one sync queue with healthy ones (WR-14), and errored ones now add to it. An abandoned send can repeat (WR-15).
- A lead who types an opt-out word in passing is still blocked. Replies quoted without blockquote, ">" lines or known headers can still be misread.
- A successful inbox check also clears a connection failure seen while sending, so a wrong SMTP port flips the account between active and errored about every 15 minutes.
- A recipient that answers 4xx at `RCPT TO` is retried after every lease with no limit.
- Progress relies on FETCH returning rows in ascending UID order. A changed UIDVALIDITY is still not handled.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

The two verification gaps and WR-13 are closed in code; phase 07 is ready for re-verification. Migration `0016_answered_at` is still needed in production before the phase 07 code is deployed.

## Self-Check: PASSED

All six modified files are in the diff from `774cf35`, and commits `e2a82b0`, `ca1731d`, `de70acf`, `b014e94` and `49cfd16` are in the log.

---
*Phase: 07-reply-and-do-not-contact*
*Completed: 2026-12-21*
