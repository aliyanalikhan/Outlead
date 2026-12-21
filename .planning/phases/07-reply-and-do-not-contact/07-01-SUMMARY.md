---
phase: 07-reply-and-do-not-contact
plan: 01
subsystem: api
tags: [nodemailer, imap, drizzle, server-actions, inbox, suppression]

requires:
  - phase: internal outreach (own mailboxes)
    provides: mailboxes, campaign leads, scheduler and inbox sync
provides:
  - Reply to an emailed lead from /app/inbox in internal mode, threaded from the contacting account
  - Server-side refusals for unsubscribed, bounced, blocked, never-emailed, removed, errored and suspended cases
  - Scheduler and inbox sync that follow the same do-not-contact and answered rules
affects: [07-02 inbox screen, 07-03 do-not-contact page and migration]

actuals:
  tokens: 35382   # chars/4 over the whole diff; 15074 without the generated drizzle snapshot
  tasks: 3
  commits: 5      # task commits, not counting the docs commit

tech-stack:
  added: []
  patterns:
    - "Contacting account = latest outbound message, matched by mailbox id or login address, never by alias"
    - "Scheduler writes status and nextSendAt only if both still equal the claimed values"

key-files:
  created:
    - src/server/internal/reply.ts
    - src/server/internal/suppression.ts
    - drizzle/0016_answered_at.sql
    - drizzle/meta/0016_snapshot.json
    - test/setup/internal.ts
    - test/integration/internal-reply.test.ts
    - test/integration/internal-sync.test.ts
  modified:
    - src/db/app-schema.ts
    - drizzle/meta/_journal.json
    - src/server/internal/scheduler.ts
    - src/server/internal/inbox-sync.ts
    - src/server/internal/mailboxes.ts
    - src/server/internal/mailer.ts
    - src/server/internal/service.ts
    - src/server/internal/actions.ts
    - src/components/inbox/thread-controls.tsx
    - src/components/inbox/thread-view.tsx
    - src/app/app/inbox/page.tsx

key-decisions:
  - "campaign_leads.answered_at records that a reply was answered; a newly stored inbound message clears it"
  - "outreach_messages.mailbox_email keeps the sending account identifiable after it is removed"
  - "A manual block sets a lead to completed, so removing the block cannot restart the sequence"

requirements-completed: []  # RPLY-01..03 are shared with 07-02, which holds the screen and the real-send check

coverage:
  - id: D1
    description: "Reply is threaded from the contacting account, stored with the visible address, and moves the lead to Replied"
    requirement: "RPLY-01"
    verification:
      - kind: integration
        ref: "test/integration/internal-reply.test.ts#sending a reply"
        status: pass
    human_judgment: true
    rationale: "No real mail was sent, so threading in a real mail client is unproven"
  - id: D2
    description: "Sends that must not happen are refused at send time with the documented sentence"
    requirement: "RPLY-03"
    verification:
      - kind: integration
        ref: "test/integration/internal-reply.test.ts#refusals"
        status: pass
    human_judgment: false
  - id: D3
    description: "Scheduler and inbox sync never re-arm a stopped sequence, mislabel a manual block or miss a new message"
    requirement: "RPLY-02"
    verification:
      - kind: integration
        ref: "test/integration/internal-sync.test.ts"
        status: pass
    human_judgment: false
  - id: D4
    description: "Reply composer: Sending state, shortcut, kept draft on error, long text at 375px"
    verification: []
    human_judgment: true
    rationale: "Not opened in a browser"

duration: 62min
completed: 2026-12-21
status: complete
---

# Phase 7 Plan 01: Reply and Do-Not-Contact (server) Summary

**Internal-mode inbox can answer a lead in the same thread from the account that emailed them, and the reply action, scheduler and IMAP sync share one set of do-not-contact rules.**

## Before deploying

**Production needs migration `drizzle/0016_answered_at.sql` before this code is deployed.** The database in `.env.local` was not migrated either (07-03 Task 3). Until it is, internal-mode pages and the send and sync ticks fail against it.

## Task commits

| Task | Commit(s) |
|------|-----------|
| 1. Reply end to end (tracer) | 60ba2c7 |
| 2. Refusals (TDD) | 2065e69 (test), f6fc488 (feat) |
| 3. Scheduler and inbox sync (TDD) | b64c7c0 (test), 3a9fa2e (feat) |

## Visible behaviour changes

- "Replied" now lists only answered leads. Unsubscribed leads appear under "Sent" only (as the UI spec says). Leads already in `replied` status stay in "Needs reply" after the migration.
- The inbox no longer opens the first conversation by itself.
- Paused accounts are now inbox-synced.
- The provider-mode reply box has the new look and says "Sent." instead of "Saved."

## Deviations from Plan

No code deviations from the plan's actions.

- The tracer feedback gate was not used as a stop. Auto-advance is off, but `human_verify_mode` is `end-of-phase` and the task was to run the whole plan; Task 1's verify passed before Task 2 started.
- In-Reply-To uses the latest message id that is not an `<imap-…>` placeholder.

## Known limits

- If the database write fails after the mail server accepts a reply, the user sees a generic error and may send it twice.
- A follow-up already being handed to the mail server when the user sends still goes out.
- Older problems noticed and left alone: see `deferred-items.md` (overlapping send ticks can double-send; bounce parsing ignores aliases).

## Verification

- Internal integration tests 24/24, unit tests 10/10, `npx tsc --noEmit` and `npx eslint src test` clean.
- `npm run lint`: 2 errors and 8 warnings, all in the untracked `Outleas website redesign/support.js`.
- Integration suite: run file by file in parallel processes, not as one `npm test` (about 20 s per test against the remote database). One real failure remains, older than this plan: `schema.test.ts` expects 21 public tables and the schema has 27.
- Three other files had failures that passed on rerun: cron tick and account script tests take the internal path because `scripts/test-db.mjs` loads `.env.local` into the test process (they pass with `OUTREACH_PROVIDER=explee`), and one test hit a database deadlock while truncating.
- No `next build` and no browser check.

## Next

07-02 builds the designed screen on `getReplyState` and `ReplyForm`.

## Self-Check: PASSED

All listed files and task commits exist.
