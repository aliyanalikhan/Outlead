---
phase: 07-reply-and-do-not-contact
plan: 03
subsystem: ui
tags: [suppression, do-not-contact, server-actions, drizzle, migration]

requires:
  - phase: 07-01
    provides: suppressionHits, addInternalSuppression, migration 0016, scheduler rules for blocked leads
provides:
  - Do not contact screen at /app/suppression in internal mode, with a sidebar item under Setup
  - blockEntries, listBlocked and removeBlocked, scoped to one account
  - Migration 0016 applied to the .env.local database (run by the owner)
affects: [07-02 inbox screen, production deploy]

actuals:
  tokens: 5422   # chars/4 over the code and test diff, 79866b8..9c608f7
  tasks: 3
  commits: 3     # task commits, not counting the docs commit

tech-stack:
  added: []
  patterns:
    - "Only reason = manual rows can be deleted; the filter is in the delete statement itself"

key-files:
  created:
    - src/components/suppression/blocklist.tsx
    - test/integration/internal-suppression.test.ts
  modified:
    - src/server/internal/suppression.ts
    - src/server/internal/actions.ts
    - src/app/app/suppression/page.tsx
    - src/components/app-shell/nav-items.ts

key-decisions:
  - "A domain with an empty label (such as rival.com.) is reported as invalid, because it would never match an address"

requirements-completed: [SUPP-01]  # hand check of the screen is still open (D4)

coverage:
  - id: D1
    description: "Many lines are detected as email or domain, invalid lines come back, repeats are stored once, more than 1,000 lines saves nothing"
    requirement: "SUPP-01"
    verification:
      - kind: integration
        ref: "test/integration/internal-suppression.test.ts#blockEntries"
        status: pass
    human_judgment: false
  - id: D2
    description: "The list is per account and paged; only the account's own manual entries can be removed"
    requirement: "SUPP-01"
    verification:
      - kind: integration
        ref: "test/integration/internal-suppression.test.ts#list and remove"
        status: pass
    human_judgment: false
  - id: D3
    description: "Removing a block does not restart a stopped sequence"
    requirement: "SUPP-01"
    verification:
      - kind: integration
        ref: "test/integration/internal-suppression.test.ts#does not restart a stopped sequence when the block is removed"
        status: pass
    human_judgment: false
  - id: D4
    description: "Screen and nav item: layout at 1440px and 375px, confirm prompt, busy label, page titles"
    requirement: "SUPP-01"
    verification: []
    human_judgment: true
    rationale: "Not opened in a browser"
  - id: D5
    description: "campaign_leads.answered_at and outreach_messages.mailbox_email exist in the .env.local database"
    verification: []
    human_judgment: true
    rationale: "The owner ran the migration and it reported success; the two columns were not queried"

duration: 11min
completed: 2026-12-21
status: complete
---

# Phase 7 Plan 03: Do Not Contact Summary

**Internal-mode users can block many emails and domains from one box, see them in one paged list, and remove only the ones they added by hand.**

## Before deploying

**Production still needs migration `drizzle/0016_answered_at.sql` before this phase's code is deployed.** The agent did not migrate or query any production database.

## Task commits

| Task | Commit(s) |
|------|-----------|
| 1. Add, list and remove blocked entries (TDD) | bb15a3b (test), e504e0b (feat) |
| 2. Do not contact screen and nav item | 9c608f7 |
| 3. Apply migration 0016 (owner decision: apply-dev) | no code change |

## Task 3: migration

The owner chose apply-dev and ran `npm run db:migrate`. The output reported by the owner was `Migrating ep-winter-band-bb6udbdd.c-15.us-east-1.aws.neon.tech:5432/neondb ... Migrations applied`.

**The two columns were not independently queried.** To confirm, run this against that database; it should return 2 rows:

```sql
select table_name, column_name from information_schema.columns
where (table_name, column_name) in (('campaign_leads','answered_at'), ('outreach_messages','mailbox_email'));
```

## Deviations from Plan

No code deviations from the plan's actions.

- Task 3: a secret read guard hook blocked `node --env-file=.env.local scripts/migrate.mjs --print-target`. It was not retried another way. The owner ran the migration, whose output names the target.
- One test beyond the plan's behaviour list covers the messages of the two server actions.
- `BlockForm` repeats the submit pattern of `useSave` instead of calling it, because `useSave` is typed to a different state.

## Verification

- `test/integration/internal-suppression.test.ts`: 8/8 pass, against throwaway databases.
- `npx tsc --noEmit` and `npx eslint src test`: clean.
- Not run: the full `npm test` (over an hour against the remote database), `npm run lint`, `next build`, and the other internal tests. 07-01 recorded older `npm run lint` errors in an untracked design folder.

## Still open

Hand check in internal mode: add a mix of emails, domains and one bad line, remove one entry and read the prompt, and compare the layout with the design's setup pages at 1440px and 375px.

## Next

07-02 builds the inbox conversation screen.

## Self-Check: PASSED

The created files and the three task commits exist.
