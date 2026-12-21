# Requirements: Outlead, milestone v1.1 Internal Outreach Usability

**Defined:** 2026-12-21
**Core Value:** A paying customer can go from "enter my domain" to an AI campaign sending emails and replies landing in their inbox.

v1.0 requirements (unfinished) are in `milestones/v1.0-REQUIREMENTS.md`.

All requirements apply to `OUTREACH_PROVIDER=internal`. Customer-facing text names no vendor or provider. The Explee paths stay intact.

## v1.1 Requirements

### Inbox reply

- [ ] **RPLY-01**: User can reply to a lead from `/app/inbox`; the reply is sent through the sending account that contacted the lead and stays in the same email thread
- [ ] **RPLY-02**: The reply appears in the thread with the address it was sent from, and the lead moves from "Needs reply" to "Replied"
- [ ] **RPLY-03**: User cannot reply to a lead who unsubscribed, bounced or is on the do-not-contact list

### Leads

- [ ] **LEAD-09**: User can see all their leads across campaigns at `/app/leads`, with search, status filter and pages
- [ ] **LEAD-10**: User can search and page through a campaign's lead table with 10K+ leads

### Do not contact

- [ ] **SUPP-01**: User can view, add and remove blocked emails and domains at `/app/suppression`; unsubscribe entries cannot be removed

### Sending accounts

- [ ] **ACCT-01**: User can edit display name, alias, daily cap and server settings without re-entering the app password; warmup progress is kept

## Out of Scope

| Item | Reason |
|------|--------|
| Reply attachments and cc | Not needed to answer a lead |
| AI-drafted replies | Later, after manual reply works |
| Bulk lead actions and CSV export | Later |
| Wallet charging for the internal pipeline | Not decided by the owner; sends and lead searches are currently free to customers |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| RPLY-01 | Phase 7 | Gaps Found |
| RPLY-02 | Phase 7 | Gaps Found |
| RPLY-03 | Phase 7 | Gaps Found |
| SUPP-01 | Phase 7 | Gaps Found |
| LEAD-09 | Phase 8 | Pending |
| LEAD-10 | Phase 8 | Pending |
| ACCT-01 | Phase 8 | Pending |

**Coverage:** 7 of 7 mapped.
