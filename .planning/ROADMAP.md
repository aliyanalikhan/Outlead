# Roadmap: Outlead, milestone v1.1 Internal Outreach Usability

## Overview

Two phases on top of the existing internal pipeline (`src/server/internal/`). Phase numbering continues from v1.0, which is archived unfinished in `milestones/v1.0-ROADMAP.md`.

## Phases

- [ ] **Phase 7: Reply and Do Not Contact** - Answer leads from the inbox and manage blocked addresses
- [ ] **Phase 8: Lead Views and Account Editing** - Browse large lead sets and edit sending accounts

## Phase Details

### Phase 7: Reply and Do Not Contact

**Goal**: A customer can answer a lead from the app and control who is never contacted
**Depends on**: Nothing
**Requirements**: RPLY-01, RPLY-02, RPLY-03, SUPP-01
**Success Criteria** (what must be TRUE):

  1. A reply sent from the inbox arrives at the lead in the same thread, from the sending account that contacted them
  2. The thread shows the reply with its sender address, and the lead moves from "Needs reply" to "Replied"; a new message from the lead moves it back
  3. A reply to an unsubscribed, bounced or blocked lead is refused by the server
  4. A user can add and remove blocked emails and domains, cannot remove unsubscribe entries, and sees only their own entries

**Plans**: 6/6 plans executed

Plans:
**Wave 1**

- [x] 07-01-PLAN.md — Reply end to end, refusal rules, scheduler and inbox sync (wave 1)

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 07-03-PLAN.md — Do not contact screen; apply the migration (wave 2)

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 07-02-PLAN.md — Inbox conversation screen per the design, paged tabs (wave 3, after 07-03)

**Gap closure** *(from 07-VERIFICATION.md and 07-REVIEW.md)*

- [x] 07-04-PLAN.md — Only one bare address is ever emailed; overlapping ticks send once (gap wave 1)
- [x] 07-05-PLAN.md — A broken mailbox cannot stall inbox sync; quoted text is not an opt-out (gap wave 2, after 07-04)
- [x] 07-06-PLAN.md — Every mailbox's new mail is read; only the lead's words unsubscribe; one failure no longer silences an account (second gap round)

**UI hint**: yes

### Phase 8: Lead Views and Account Editing

**Goal**: A customer can find any lead among 10K+ and change a sending account without reconnecting it
**Depends on**: Phase 7
**Requirements**: LEAD-09, LEAD-10, ACCT-01
**Success Criteria** (what must be TRUE):

  1. `/app/leads` lists the user's leads across campaigns, with search, status filter and pages, and never another account's leads
  2. A campaign's lead table can be searched and paged to its oldest lead with 10K+ leads loaded
  3. A user changes a sending account's name, alias, daily cap or server settings without entering the password, and its warmup day is unchanged

**Plans**: TBD
**UI hint**: yes

## Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 7. Reply and Do Not Contact | 6/6 | In Progress|  |
| 8. Lead Views and Account Editing | 0/TBD | Not started | - |
