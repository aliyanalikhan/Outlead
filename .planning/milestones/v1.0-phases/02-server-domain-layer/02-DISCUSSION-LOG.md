# Phase 2: Server Domain Layer - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-01
**Phase:** 02-Server Domain Layer
**Areas discussed:** Running out of credit, Access without subscription, Going live safely, Refunds and chargebacks

---

## Running out of credit

| Question | Options | Choice |
|----------|---------|--------|
| Credit can't cover the reservation | Shrink the budget / Stop completely / You decide | Shrink the budget |
| After a top-up | Restore automatically / Customer sets it again / You decide | Restore automatically |
| Low-credit email | Based on days left / Fixed dollar amount / Only when sending changes | Based on days left |
| Room for searches and lookups | Campaigns reserve first / Keep a share free / You decide | Campaigns reserve first |

## Access without subscription

| Question | Options | Choice |
|----------|---------|--------|
| What unlocks paid features | Credit only / Owner activates / Both, with expiry | Credit only |
| At $0 credit | See and reply / Read only / Locked | See and reply |
| Suspending accounts | Script now / Wait for admin screens | Script now |
| Suspended customer | View only / Locked out / You decide | View only |

## Going live safely

| Question | Options | Choice |
|----------|---------|--------|
| Check frequency | 5 min on paid plan / External free timer / Daily for now | "free for now wha you recommend" |
| Auto-manage | Always off / Leave it on / Customer chooses | "customer can choose to stay it on or off" |
| Auto-manage default | Off by default / Off until approved / On by default | Off by default |
| Pending approvals | Build, hold launch / Already approved / Wait to build | "we can use explee API they already provide users to use API and use thier services" |
| Live testing | Free calls only / Small paid test up to $10 / No live calls | Free calls only |

**Notes:** Claude's recommendation for free hosting was the daily check plus the page-visit check, with Vercel Pro before the first paying customer. On approvals, Claude noted that API access does not by itself permit resale under another brand and left GATE-01 and GATE-02 pending.

## Refunds and chargebacks

| Question | Options | Choice |
|----------|---------|--------|
| Chargeback | Suspend and stop / Stop only if short / Remove credit only | Suspend and stop |
| Refund of reserved credit | Free it and take it / Suspend as well / Take unreserved only | Free it and take it |
| Money already spent | Record as debt / Log only / You decide | Record as debt |
| Sending overrun | Owner absorbs / Customer owes / You decide | Owner absorbs |

## Claude's Discretion

Areas not discussed: rate-limit fairness, test design, reconciliation, email wording, placement of the auto-manage switch.

## Deferred Ideas

- Auto-manage versus first-campaign approval (Phase 4).
- Paid hosting and database before the first paying customer.
- Capped paid live test.
