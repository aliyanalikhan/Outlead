# Phase 2: Server Domain Layer - Context

**Gathered:** 2026-12-01
**Status:** Ready for planning

<domain>
## Phase Boundary

The server enforces every money and customer-isolation rule before more customer screens can trigger them: a tenant-guarded gateway to the provider, held-then-captured charging from the customer's credits, Paddle refund and chargeback handling, the spend governor, and reconciliation.

Requirements: TEN-01..04, WAL-01, WAL-03, WAL-04, WAL-06, WAL-07, SPEND-01..03, and SUB-02 as replaced below.

**Roadmap changes since it was written** (these win over ROADMAP.md and REQUIREMENTS.md):

- Pay as you go only. SUB-02 ("locked unless subscribed") is replaced by D-05 to D-08.
- SPEND-03 ("auto-manage stays off") is replaced by D-11.
- Success criterion 4's 5-minute governor is deferred as in D-09.
- Phase 0 gates are still open; see D-12.

**Built before this discussion, outside GSD** (plan from it, do not rebuild it): Paddle top-ups and refund handling, charging for people search and email lookup, and, uncommitted at the time of writing, projects from a domain, the campaign list and the daily budget hard stop.

</domain>

<decisions>
## Implementation Decisions

### Running out of credit
- **D-01:** When credit can no longer cover the reservation for the daily budget, **shrink the budget** to what the credit covers. Stop (budget $0) only when it cannot cover the smallest budget. This changes current code, which stops completely.
- **D-02:** After a top-up, the customer's **chosen** daily budget is **restored automatically**, as soon as the payment arrives. The chosen budget must be stored separately from the budget in effect. A budget the customer lowered or set to $0 themselves is their choice and is not raised.
- **D-03:** Low-credit email when credit covers less than about **7 days** of the chosen daily budget (a fixed **$10** threshold when no budget is set), and again when sending is lowered or stopped. Once per crossing.
- **D-04:** The campaign reservation **comes first**: searches and lookups can only spend unreserved credit. Show available and reserved amounts.

### Access without a subscription
- **D-05:** **Available credit alone** unlocks paid features. The $200 monthly fee is billed outside the app and the app does not check it.
- **D-06:** At $0 credit the customer can still see projects, campaigns, replies and history, and **can reply to leads**. Only paid actions are blocked.
- **D-07:** The owner suspends and restores accounts with a **command-line script** in this phase. Admin screens stay in Phase 5.
- **D-08:** A suspended customer is **view only**: login, data and billing history work; no sending, replies, paid actions or new top-ups. A payment that arrives anyway must still be recorded.

### Going live
- **D-09:** Stay on free hosting for private testing: **one daily run plus a check when the customer opens Campaigns**, with a **3-day** reservation. Move to **Vercel Pro with 5-minute checks before the first paying customer** (the reservation can then shrink to about 2 days). The owner answered "free for now, what you recommend".
- **D-10:** Live testing against the real provider account uses **free calls only** (reads and $0 budgets). A paid test needs the owner to approve a spending limit first.
- **D-11:** **The customer can switch auto-manage on or off**; new projects start **off**. Outlead stores the choice and puts the provider back to it if it differs. When on, the provider may start campaigns and split the budget, still inside the reserved credit.
- **D-12:** Keep building while approvals are pending. The owner's position is that the provider offers its API for customers to use. Written white-label resale permission (GATE-02) and Paddle approval (GATE-01) are **not marked done**: an open API alone does not show resale under another brand is allowed. Confirm both in writing before any paying customer.

### Refunds, chargebacks and overruns
- **D-13:** A **chargeback** suspends the account, stops sending and removes all remaining credit from that purchase, including credit reserved for campaigns. A reversed chargeback restores the credit; the owner restores the account by script.
- **D-14:** An owner-approved **refund** that needs reserved credit lowers or stops the campaign budget to free it, then removes the refunded amount. No suspension.
- **D-15:** Returned money that was **already spent** is recorded as a **debt**: the next top-up pays it first, and the owner can see it. — **Reversibility:** costly — needs new stored money state and changes how top-ups are credited.
- **D-16:** Sending **overruns** (for example a missed scheduled check) are **absorbed by the owner**: the customer's balance stops at $0, the overrun amount is recorded for the owner, and it never becomes customer debt.

### Claude's Discretion
- Fair sharing of the provider's rate limits between customers (TEN-04), cross-tenant test design (TEN-01), key and error leak tests (TEN-02, TEN-03), and the reconciliation design (SPEND-02).
- Email wording, the exact meaning of "about 7 days", and where the auto-manage switch appears (existing project page or Phase 4 screens).

</decisions>

<decisions>
## Decisions Added After Research (2026-12-01)

Answers to the open questions in `02-RESEARCH.md`. Locked.

- **D-17:** A Paddle **chargeback warning** is treated like a chargeback (D-13): suspend, stop sending, take back that purchase's credit.
- **D-18:** A hold whose charge outcome is **unclear** is released automatically after **24 hours** and recorded for the owner, who absorbs any provider cost.
- **D-19:** Refunds and chargebacks take reserved credit back **immediately**; spend reported later is recorded as an absorbed overrun (D-16).
- **D-20:** Restoring a suspended account **resumes sending**: the chosen daily budget returns if credit covers it (as in D-02), and the script says so.
- **D-21:** The provider's **AI auto-reply setting is left as it is**. Outlead does not force it off.

### Claude's Discretion
- Gateway breadth (research open question 6): the research recommends thin guarded functions now for the resource families that have provider ids; lists and tasks arrive in Phase 3.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Scope and requirements
- `.planning/PROJECT.md` — product, constraints (key server-only, hard stop); see the pay-as-you-go note at the top
- `.planning/REQUIREMENTS.md` — TEN, WAL and SPEND requirements
- `.planning/ROADMAP.md` §Phase 2 — goal and success criteria, subject to the changes listed above
- `.planning/notes/2026-12-01-dashboard-like-explee.md` — owner's dashboard request, build order, "only what the API provides, no LinkedIn", never name the provider

### Technical research
- `.planning/research/ARCHITECTURE.md` — data model, holds, governor
- `.planning/research/PITFALLS.md` — tenancy and money pitfalls
- `.planning/research/STACK.md` — versions; its subscription sections are out of date

### External API
- `.planning/reference/explee-openapi.json` — budgets, autopilot, usage, webhooks
- `.planning/reference/explee-api-guide.md` — campaign states, auto-manage behaviour

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/server/billing/charge.ts` — `withCharge` hold/capture, `priceOf`, `customerMicros`
- `src/server/billing/credits.ts` — top-up and adjustment posting under a wallet lock; its `shortcut:` comment about spent credit is what D-15 closes
- `src/server/outreach/service.ts` — project creation, daily budget reservation, `syncOutreach` governor
- `src/server/explee/client.ts` — the only provider client
- `src/server/jobs/` and `src/app/api/cron/tick/route.ts` — job queue and daily tick
- `src/server/rate-limit.ts` — per-key counters
- `src/lib/email.ts`, `src/lib/email-templates.ts` — transactional email

### Established Patterns
- Money is whole micro-USD; the ledger is append-only; database checks keep balance ≥ held ≥ 0 (a debt cannot be a negative balance).
- Provider ids come only from the account's own rows; refusals carry safe messages.
- Integration tests run against a fresh online dev database with a faked provider.

### Integration Points
- Gaps between current code and these decisions: stop instead of shrink (D-01); no auto-restore (D-02); no low-credit email (D-03); no suspend script (D-07); replies and suspended top-up blocking not built (D-06, D-08); auto-manage left unchanged (D-11); chargeback leaves reserved credit and does not suspend (D-13, D-14); no debt or overrun record (D-15, D-16).

</code_context>

<specifics>
## Specific Ideas

No further references — open to standard approaches.

</specifics>

<deferred>
## Deferred Ideas

- TEN-06 (owner approves a customer's first campaign, Phase 4): with auto-manage on, the provider could start a campaign without that approval. Phase 4 must close this, for example by locking the switch until approval.
- Vercel Pro, 5-minute checks and a paid database: before the first paying customer.
- A capped paid test on the real provider account: needs the owner's spending limit.

</deferred>

---

*Phase: 02-server-domain-layer*
*Context gathered: 2026-12-01*
