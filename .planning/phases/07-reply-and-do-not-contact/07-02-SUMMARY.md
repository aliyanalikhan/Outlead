---
phase: 07-reply-and-do-not-contact
plan: 02
subsystem: ui
tags: [inbox, paging, drizzle, server-components, design]

requires:
  - phase: 07-01
    provides: getReplyState, ReplyForm, sendInternalReplyAction, answeredAt
  - phase: 07-03
    provides: /app/suppression and the Do not contact sidebar item
provides:
  - Internal /app/inbox as the designed conversation screen (tabs, paging, thread, reply box or refusal, lead card)
  - Paged listInternalInbox returning { leads, total, hasMore } with each lead's latest reply
  - Shared ThreadLayout and MessageCard used by both inbox modes
affects: [Phase 08 lead search and paging]

actuals:
  tokens: 12432   # chars/4 over the code and test diff, f7f949d..3f5fbe4
  tasks: 3
  commits: 4      # task commits, not counting the docs commit

tech-stack:
  added: []
  patterns:
    - "ThreadLayout renders two grid cells; its parent is a lg:grid-cols-[minmax(0,1fr)_250px] grid"

key-files:
  created:
    - src/components/inbox/internal-thread.tsx
    - test/integration/internal-inbox.test.ts
  modified:
    - src/server/internal/service.ts
    - src/app/app/inbox/page.tsx
    - src/components/inbox/conversations.tsx
    - src/components/inbox/thread-view.tsx
    - src/components/inbox/thread-controls.tsx
    - src/app/app/sent/page.tsx
    - src/app/app/hot-leads/page.tsx
    - "src/app/app/inbox/[campaignId]/[personId]/page.tsx"
    - test/integration/internal-reply.test.ts

key-decisions:
  - "Any do-not-contact entry matching the address or domain keeps a lead out of Needs reply, because it cannot be answered"
  - "The conversation card fills the screen height on large screens, as the design draws it (still at least 560px)"

requirements-completed: [RPLY-01, RPLY-02, RPLY-03]  # no real email was sent; see D4

coverage:
  - id: D1
    description: "Each tab returns the right leads in the right order, 50 per page, for one account only"
    requirement: "RPLY-03"
    verification:
      - kind: integration
        ref: "test/integration/internal-inbox.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "Conversation screen matches the design at 1440px: thread with sender addresses, follow-up warning, refusal notice, lead card, empty states"
    requirement: "RPLY-02"
    verification:
      - kind: other
        ref: "screenshots in test-results/phase-07 (temporary Playwright spec, not committed)"
        status: pass
    human_judgment: true
    rationale: "The owner judges design fidelity"
  - id: D3
    description: "A failed send keeps the draft and shows the message; a draft survives the 60s refresh and does not carry to another lead; no sideways scroll at 375px"
    requirement: "RPLY-01"
    verification:
      - kind: e2e
        ref: "temporary Playwright spec (removed), passed"
        status: pass
    human_judgment: false
  - id: D4
    description: "A real reply arrives in the same thread from the address shown"
    requirement: "RPLY-01"
    verification: []
    human_judgment: true
    rationale: "No real email was sent"

duration: 22min
completed: 2026-12-21
status: complete
---

# Phase 7 Plan 02: Inbox Conversation Screen Summary

**The internal inbox is now the designed conversation screen: three paged tabs, the thread with sender addresses, a reply box or the reason there is none, and the lead card.**

## Before deploying

**Production still needs migration `drizzle/0016_answered_at.sql` before this phase's code is deployed.**

## Task commits

| Task | Commit(s) |
|------|-----------|
| 1. Paged inbox queries per tab (TDD) | 9bdd600 (test), 79e90e6 (feat) |
| 2. Shared list and thread layout | 8e8d928 |
| 3. Internal conversation screen | 3f5fbe4 |

## Still to check by hand

1. Compare the conversation screen with the design at 1440px.
2. From a real connected sending account, reply to a test lead and confirm it arrives in the same thread from the address shown. Also watch the "Sending…" and "Sent." states, which were not exercised.
3. Open the provider-mode inbox, Sent page and single conversation page: they share the new layout and were only type-checked and linted.
4. Still open from 07-03: the Do not contact screen check.

## Remaining differences from the design

Beyond the UI-SPEC deviations table:

- List rows and lead facts are taller: the app uses the UI-SPEC line height of 1.5, the design file uses the browser default.
- The list dot shows for hot leads only (the design also draws a grey one).
- The card starts 3px lower than in the design.
- The sidebar and top bar differ. They belong to the app shell, not this plan.
- In internal mode the sidebar's `Sent` entry still opens the old plain list, which the plan keeps. The designed Sent view is the inbox's `Sent` tab.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Reply box did not match the design**
- **Found during:** Task 3 screenshots
- **Issue:** a second, square focus outline was drawn over the text area, and the box was shorter than drawn
- **Fix:** dropped the outline on the text area (the box keeps its focus ring), 72px minimum height, 13.5px text
- **Files modified:** src/components/inbox/thread-controls.tsx (not in the plan's file list)
- **Commit:** 3f5fbe4

**2. [Design] Two layout details the plan did not spell out**
- The card fills the screen height on large screens.
- The empty lead column stays when no conversation is open, and the lead card reaches the top of the card. To do this `ThreadLayout` renders two grid cells instead of its own grid.

**3. [Rule 3 - Blocking] `internal-reply.test.ts` updated for the new return shape** (79e90e6)

## Verification

- Internal integration tests 40/40 (inbox, reply, sync, suppression).
- `npx tsc --noEmit` and `npx eslint src test`: clean.
- Screenshot run passed twice on a throwaway database; the sending account in it had an unusable password and a local host, so nothing was sent.
- Not run: the full `npm test`, `npm run lint`, and the unit test file (it covers code this plan does not touch).

## Known Stubs

None.

## Noticed, not changed

The sidebar shows a lock on `Inbox` and `Sent` for an account without credit, although the internal pages open.

## Self-Check: PASSED
