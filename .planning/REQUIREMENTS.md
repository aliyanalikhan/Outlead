> **Decision, 2026-12-01:** pricing is **pay as you go only** (one-time usage-credit packs). The $200/month platform fee is billed to the client outside the app; in the app, credits pay for every paid API service at cost plus 20% (price_book), and rates are not shown. This replaces the subscription wording below.

# Requirements: Outlead

**Defined:** 2026-11-30
**Core Value:** A paying customer can go from "enter my domain" to an AI campaign sending emails and replies landing in their inbox, with every action billed correctly against their own wallet and never against another customer.

## Prerequisites (owner actions, not code)

These gate the build. They are tracked here so the roadmap can depend on them.

- [ ] **GATE-01**: Paddle approves Outlead in writing (subscription + one-time "usage credit packs" for AI sales software)
- [ ] **GATE-02**: Explee confirms in writing that white-label resale under the Outlead brand is allowed
- [ ] **GATE-03**: Explee account upgraded (Standard plan for webhooks and custom sender name), card on file, at least one payment made (removes 402 on project creation)
- [ ] **GATE-04**: Vercel Pro and paid Neon database plan set up; payout route (Payoneer/wire, sole trader vs company) decided
- [ ] **GATE-05**: Explee API key rotated (the current key was shared in chat) and stored only in server env vars

## v1 Requirements

### Authentication

- [ ] **AUTH-01**: User can sign up with email and password
- [ ] **AUTH-02**: User receives email verification after signup
- [ ] **AUTH-03**: User can reset password via email link
- [ ] **AUTH-04**: User session persists across browser refresh, and the user can log out from any page

### Subscription

- [ ] **SUB-01**: User can subscribe to the $200/month plan through Paddle checkout
- [ ] **SUB-02**: App features are locked until the subscription is active; past_due or cancelled locks them again and pauses all sending
- [ ] **SUB-03**: User can manage payment method, invoices and cancellation via the Paddle customer portal

### Wallet (usage credits)

- [ ] **WAL-01**: User can buy usage credit packs through Paddle; credits are added only after a verified payment webhook (never twice for the same payment)
- [ ] **WAL-02**: User can see their credit balance, held amount and full transaction history (top-ups, charges, refunds)
- [ ] **WAL-03**: Every billable action (search, enrich, email sending) reserves credits first and is refused when the balance can't cover it; the balance never goes below zero
- [ ] **WAL-04**: Usage is charged at Outlead prices (owner-configurable markup over Explee cost)
- [ ] **WAL-05**: User can enable auto top-up (charge the saved card for a chosen pack when the balance drops below a threshold)
- [ ] **WAL-06**: User receives a low-balance email before credits run out
- [ ] **WAL-07**: Paddle refunds and chargebacks remove the corresponding credits

### Tenancy & Security

- [ ] **TEN-01**: A customer can never see or act on another customer's projects, campaigns, leads, lists, tasks, inbox or attachments (every call is ownership-checked on the server; tested with cross-customer tests)
- [ ] **TEN-02**: The Explee API key is used only on the server and never appears in the browser, responses, logs or errors
- [ ] **TEN-03**: No Explee branding, links or raw error text reaches customers (attachments and links go through Outlead)
- [ ] **TEN-04**: Shared Explee rate limits are spread fairly so one customer can't block others
- [ ] **TEN-05**: A customer must prove they own their domain (DNS TXT record or a verification email at that domain) before an outreach workspace is created for it
- [ ] **TEN-06**: A customer's first campaign waits for owner approval before it can send; the owner approves or rejects it with a reason

### Lead Search & Enrichment

- [ ] **LEAD-01**: User can search companies with a plain-English query and/or filters and see paginated results
- [ ] **LEAD-02**: User can search people (decision makers) with a plain-English query and/or filters
- [ ] **LEAD-03**: User can paste a list of company domains and get the matching companies and people
- [ ] **LEAD-04**: User can find a person's email by name + company
- [ ] **LEAD-05**: User can find emails for a whole uploaded list (batch) and see progress until done
- [ ] **LEAD-06**: User can run "find people + emails" for target companies as a background job and get the results when done
- [ ] **LEAD-07**: User can find a phone number from a LinkedIn URL
- [ ] **LEAD-08**: User sees the credit cost before running any paid search or enrichment

### Lead Lists

- [ ] **LIST-01**: User can save search and enrichment results into named lead lists
- [ ] **LIST-02**: User can view, rename, delete and remove leads from their lists
- [ ] **LIST-03**: User can export a list to CSV
- [ ] **LIST-04**: User can turn a saved list into a new outreach campaign in one click

### Outreach Campaigns

- [ ] **CAMP-01**: User can enter their company domain to set up their outreach workspace (one domain per customer, unique across Outlead)
- [ ] **CAMP-02**: User can create a campaign by name; the AI drafts the offer, target role, geography, company size, criteria and example clients
- [ ] **CAMP-03**: User can view and edit a campaign's targeting and email briefs, with a warning that re-targeting drops uncontacted leads
- [ ] **CAMP-04**: User can preview the first email before launching
- [ ] **CAMP-05**: User can start lead search, see lead counts and sample leads in review, and approve the list to start sending
- [ ] **CAMP-06**: User can stop, restart, archive and unarchive campaigns
- [ ] **CAMP-07**: User can import their own leads from CSV into a new campaign and see which rows were imported or skipped
- [ ] **CAMP-08**: User can set the campaign's send days and daily budget
- [ ] **CAMP-09**: User sees a plain-English campaign status (searching, in review, sending, paused, and why it isn't sending)
- [ ] **CAMP-10**: User can set a custom sender name
- [ ] **CAMP-11**: User can turn on AI auto-reply for incoming replies

### Spend Control

- [ ] **SPEND-01**: Email sending spend is held to what the customer's credits can cover; sending pauses automatically when credits run out and resumes after a top-up
- [ ] **SPEND-02**: Actual Explee spend is captured per customer during the day and reconciled nightly
- [ ] **SPEND-03**: Explee's own auto-manage stays off for customer projects (Outlead controls start and budgets)

### Inbox & Hot Leads

- [ ] **INBX-01**: User can see all conversations across their campaigns, filterable by "needs reply" and by campaign
- [ ] **INBX-02**: User can read a full thread with the enriched lead profile
- [ ] **INBX-03**: User can reply in a thread, with cc and attachments
- [ ] **INBX-04**: User can download attachments sent by leads
- [ ] **INBX-05**: User can set a lead's status and a private note
- [ ] **INBX-06**: User can see a hot-leads feed (who, company, why hot, when)
- [ ] **INBX-07**: User receives an email when a lead becomes hot
- [ ] **INBX-08**: New replies appear without a manual refresh (within a few minutes)

### Compliance

- [ ] **COMP-01**: User can add people and companies to their own do-not-contact lists, which affect only their campaigns
- [ ] **COMP-02**: GDPR erasure requests are honored: erased leads are removed from Outlead's stored data
- [ ] **COMP-03**: The app has Terms, Privacy Policy and Acceptable Use pages; signup requires accepting them

### Analytics

- [ ] **ANLY-01**: User can see campaign analytics (emails sent, replies, reply rate, hot leads, spend) for today, 7d, 30d and all time
- [ ] **ANLY-02**: User can see project-wide totals with a per-campaign breakdown
- [ ] **ANLY-03**: User can see A/B results for first-email variants
- [ ] **ANLY-04**: Spend shown to customers is their Outlead-priced spend, not Explee's cost

### Admin (owner)

- [ ] **ADM-01**: Owner can see all customers with subscription status, credit balance and usage
- [ ] **ADM-02**: Owner can see margin: customer charges vs Explee cost, per customer and in total, with reconciliation differences flagged
- [ ] **ADM-03**: Owner can see the master Explee balance and sending status, with an alert when it runs low
- [ ] **ADM-04**: Owner can pause any customer (kill switch) and make audited credit adjustments
- [ ] **ADM-05**: Owner can set prices (markup per email and per data credit, credit pack sizes)

## v2 Requirements

- **TEAM-01**: Workspace owner can invite teammates
- **AGCY-01**: Agency customer can manage multiple domains/projects
- **TRIAL-01**: Free trial before the first $200 payment
- **CRM-01**: Outbound webhooks / Zapier for pushing hot leads to a CRM
- **DOM-01**: Customer can order dedicated sending domains and mailboxes
- **AUTO-01**: Explee auto-manage mode as an opt-in

## Out of Scope

| Feature | Reason |
|---------|--------|
| Customers connecting their own mailbox/SMTP | Explee provides the sending; the API doesn't support own mailboxes |
| Bring-your-own Explee key | Wallet model chosen |
| Row-by-row lead review before approval | The API only gives counts and sample leads before approval |
| Open/click tracking, links in emails | Not supported by Explee |
| Multichannel (LinkedIn, calls), built-in CRM | Not in the API; scope creep |
| Unlimited plans or postpaid usage | Owner prepays Explee; margin risk |
| Copying Explee's branding/design/text | Outlead is its own brand |
| Stripe | Not directly available for Pakistan-based sellers |
| Native mobile apps | Web first |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| GATE-01 | Phase 0 | Pending |
| GATE-02 | Phase 0 | Pending |
| GATE-03 | Phase 0 | Pending |
| GATE-04 | Phase 0 | Pending |
| GATE-05 | Phase 0 | Pending |
| AUTH-01 | Phase 1 | Pending |
| AUTH-02 | Phase 1 | Pending |
| AUTH-03 | Phase 1 | Pending |
| AUTH-04 | Phase 1 | Pending |
| SUB-01 | Phase 3 | Pending |
| SUB-02 | Phase 2 | Pending |
| SUB-03 | Phase 3 | Pending |
| WAL-01 | Phase 2 | Pending |
| WAL-02 | Phase 3 | Pending |
| WAL-03 | Phase 2 | Pending |
| WAL-04 | Phase 2 | Pending |
| WAL-05 | Phase 3 | Pending |
| WAL-06 | Phase 2 | Pending |
| WAL-07 | Phase 2 | Pending |
| TEN-01 | Phase 2 | Pending |
| TEN-02 | Phase 2 | Pending |
| TEN-03 | Phase 2 | Pending |
| TEN-04 | Phase 2 | Pending |
| LEAD-01 | Phase 3 | Pending |
| LEAD-02 | Phase 3 | Pending |
| LEAD-03 | Phase 3 | Pending |
| LEAD-04 | Phase 3 | Pending |
| LEAD-05 | Phase 3 | Pending |
| LEAD-06 | Phase 3 | Pending |
| LEAD-07 | Phase 3 | Pending |
| LEAD-08 | Phase 3 | Pending |
| LIST-01 | Phase 3 | Pending |
| LIST-02 | Phase 3 | Pending |
| LIST-03 | Phase 3 | Pending |
| LIST-04 | Phase 4 | Pending |
| CAMP-01 | Phase 4 | Pending |
| CAMP-02 | Phase 4 | Pending |
| CAMP-03 | Phase 4 | Pending |
| CAMP-04 | Phase 4 | Pending |
| CAMP-05 | Phase 4 | Pending |
| CAMP-06 | Phase 4 | Pending |
| CAMP-07 | Phase 4 | Pending |
| CAMP-08 | Phase 4 | Pending |
| CAMP-09 | Phase 4 | Pending |
| CAMP-10 | Phase 4 | Pending |
| CAMP-11 | Phase 4 | Pending |
| SPEND-01 | Phase 2 | Pending |
| SPEND-02 | Phase 2 | Pending |
| SPEND-03 | Phase 2 | Pending |
| INBX-01 | Phase 4 | Pending |
| INBX-02 | Phase 4 | Pending |
| INBX-03 | Phase 4 | Pending |
| INBX-04 | Phase 4 | Pending |
| INBX-05 | Phase 4 | Pending |
| INBX-06 | Phase 4 | Pending |
| INBX-07 | Phase 4 | Pending |
| INBX-08 | Phase 4 | Pending |
| COMP-01 | Phase 4 | Pending |
| TEN-05 | Phase 4 | Pending |
| TEN-06 | Phase 4 | Pending |
| COMP-02 | Phase 5 | Pending |
| COMP-03 | Phase 1 | Pending |
| ANLY-01 | Phase 5 | Pending |
| ANLY-02 | Phase 5 | Pending |
| ANLY-03 | Phase 5 | Pending |
| ANLY-04 | Phase 5 | Pending |
| ADM-01 | Phase 5 | Pending |
| ADM-02 | Phase 5 | Pending |
| ADM-03 | Phase 5 | Pending |
| ADM-04 | Phase 5 | Pending |
| ADM-05 | Phase 5 | Pending |

**Coverage:**
- v1 requirements: 66 total (plus 5 owner prerequisites)
- Mapped to phases: 66/66 v1 requirements; 5/5 prerequisites mapped to Phase 0 (owner gate)
- Unmapped: 0

---
*Requirements defined: 2026-11-30*
*Last updated: 2026-11-30 after roadmap approval (added TEN-05, TEN-06 abuse protection)*
