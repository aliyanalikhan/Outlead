> **Decision, 2026-12-01:** pricing is **pay as you go only** (one-time usage-credit packs). The $200/month platform fee is billed to the client outside the app; in the app, credits pay for every paid API service at cost plus 20% (price_book), and rates are not shown. This replaces the subscription wording below.

# Outlead

## What This Is

Outlead is a subscription SaaS web app for B2B lead generation and AI outbound outreach. Customers sign up, enter their company domain, find and enrich leads, and let an AI agent run personalized email campaigns, then handle replies and hot leads in one inbox. All data, AI email writing and sending come from the Explee Public API, which runs behind Outlead's own brand. The workflow is similar to explee.com, with Outlead's own name, design and pricing.

## Current Milestone: v1.1 Internal Outreach Usability

**Goal:** A customer can run internal campaigns end to end from the app: work replies, manage leads and suppression, and manage sending accounts.

**Target features:**
- Reply from the inbox through the assigned sending account, logged with the thread
- Suppression and leads views for the internal pipeline
- Search and pagination on the campaign lead table (3K-10K+ leads)
- Edit a sending account without re-entering its app password

**Context:** Since v1.0, an internal pipeline (`src/server/internal/`, `OUTREACH_PROVIDER=internal`) replaced Explee as the live provider. The Explee code stays on disk so it can be re-enabled. It was built outside GSD, so it has no phase records. v1.0 is archived unfinished.

**Constraints:** 100% white-label UI (no vendor or provider names in customer-facing text).

## Core Value

A paying customer can go from "enter my domain" to an AI campaign sending emails and replies landing in their inbox, with every action billed correctly against their own wallet and never against another customer.

## Business Context

- **Customer**: B2B companies and agencies that want outbound leads and meetings without running their own outreach stack
- **Revenue model**: $200/month platform subscription + prepaid usage wallet (emails, lookups, AI agent) priced with a markup over Explee's cost (Explee charges $0.04/email)
- **Success metric**: Number of active paying subscribers, and a positive margin on usage (wallet revenue > Explee spend)
- **Strategy notes**: The owner is based in Pakistan, so payments run through Paddle (merchant of record)

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] Customer can sign up, log in and subscribe at $200/month through Paddle; access is gated on an active subscription
- [ ] Customer can top up a prepaid usage wallet through Paddle; every billable action checks the balance first and deducts from it
- [ ] Customer can search companies and people (natural language + filters) and see results
- [ ] Customer can enrich contacts (email by name, phone by LinkedIn URL, batch and find-and-enrich jobs), save leads to lists and export CSV
- [ ] Customer can create an outreach project for their domain and AI campaigns inside it (Explee drafts the offer, targeting and emails)
- [ ] Customer can review and edit campaign targeting and copy, preview the first email, approve the lead list, and start, stop or archive campaigns
- [ ] Customer can import their own lead list into a new campaign
- [ ] Customer can set daily budgets and sending schedule, within their wallet balance
- [ ] Customer can read inbox threads, reply (with attachments), set lead status and notes, and see a hot-leads feed
- [ ] Customer can see campaign and project analytics, plus their wallet balance and spend history
- [ ] Customer can manage suppression lists (do-not-contact people and companies)
- [ ] Admin (owner) can see all customers, subscriptions, wallet balances, usage versus Explee cost, and the master Explee balance

### Out of Scope

- Team members / invites per workspace — v1 is one user per account; may come later
- Bring-your-own Explee key — wallet model chosen; may be added later as an option
- Own data/email infrastructure — Explee provides data, AI and sending; we don't rebuild them
- Copying Explee's branding, design or text — Outlead uses its own brand
- Stripe — not directly available for Pakistan-based sellers; revisit if a US LLC is formed
- Native mobile apps — web first

## Context

- **Explee Public API** (base `https://api.explee.com/public/api/v1`, header `X-API-Key`). Full spec saved at `.planning/reference/explee-openapi.json`; the workflow guide is at `.planning/reference/explee-api-guide.md`. There are 92 endpoints: Search, Enrich/Contact, async Tasks, Billing, Outreach (projects, campaigns, inbox, budgets, autopilot, analytics, suppression, webhooks, mailboxes/domains), Dedup and Account.
- **Hierarchy**: Organization (= the one API key) → Project (one per domain) → Campaign → Leads/Inbox. Campaign status flow: discovery → searching → review → (approve) → outreach → listening (stopped).
- **Multi-tenancy**: every customer shares the owner's single Explee organization. Isolation must be enforced in Outlead's database by mapping customer → Explee project_id(s) and checking ownership on every proxied call. Explee keys can be scoped to project_ids (`key.project_ids`); this is worth using if keys can be created per project.
- **Auto-manage (autopilot)**: while it's ON, `start` and per-campaign budgets return 409. Outlead must control this setting, because spend must stay within the wallet.
- **Limits**: 10k requests/hour, 150 concurrent (4 for heavy reads), 90s timeout. Some calls are async (batch enrich, find-and-enrich, import) and need polling or webhooks.
- **Current Explee account state (2026-11-30)**: free plan, 184 data credits, $1.84 outreach balance, `send_status: no_card`. The owner must add a card or top up on Explee before real sending. There is one existing project (designkhan.com).
- **Billing truth**: Explee exposes `billing/usage` (spend by day) and `billing/activity`. Use these to reconcile what customers were charged against what Explee charged.

## Constraints

- **Tech stack**: Next.js (TypeScript, App Router) + Postgres (Neon via the Vercel Marketplace), deployed on Vercel — the owner's choice
- **Security**: the Explee API key stays on the server only (env var) and never reaches the browser; all Explee calls go through Outlead's server with tenant checks
- **Payments**: Paddle (subscriptions + one-off wallet top-ups) — owner is in Pakistan
- **Dependencies**: All lead-gen and outreach features depend on Explee API availability and its terms of use; reselling under a different brand should be confirmed with Explee
- **Cost**: the owner prepays Explee, so customer usage must never exceed the customer's wallet balance (hard stop)

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Build on Explee API instead of own data/sending | All lead-gen + outreach functionality available via one key | — Pending |
| Subscription SaaS for customers, own brand "Outlead" | Owner sells to customers monthly | — Pending |
| $200/mo + prepaid wallet with markup | Flat fee + usage keeps margin positive; prevents heavy users costing more than they pay | — Pending |
| Paddle for payments | Stripe not directly available in Pakistan; Paddle is merchant of record | — Pending |
| One user per account (v1) | Simplicity | — Pending |
| Next.js + Postgres | Common, one-language stack for SaaS | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-21, milestone v1.1 started*
