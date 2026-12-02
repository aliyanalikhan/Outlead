# Phase 6: App Redesign and Explee Agent Features - Context

**Gathered:** 2026-12-02
**Status:** Ready for planning
**Source:** Owner conversation (decisions below are final unless marked open)

<domain>
## Phase Boundary

Restyle the signed-in customer app and the marketing pages from the design template, and connect the Explee
outreach-agent features that the app does not expose yet. Money rules from Phase 2 stay untouched: every Explee call
goes through the tenant-guarded gateway, and spend is held against the customer's own wallet.

In scope:
1. Visual redesign (light theme, Geist font, new app shell and pages) using the template files as a **visual template only**.
2. Business analysis result: after the customer enters a domain, show the Explee project status (`creating` -> ready) and its suggested campaigns.
3. **Review before sending**: the customer reviews the suggested campaigns and leads and approves before anything sends.
4. Setup pages wired to Explee: company profile, targeting (structured fields), sending schedule, auto-replies (autopilot, delay, CC), email sequence/copy (instructions, follow-up instructions, language, "My copy" with preview).
5. Inbox and Sent views (conversations, reply, status) in the new shell.
6. Default (shared) Explee mailboxes only. No custom domain ordering in this phase.

Out of scope: LinkedIn channel and sequence, referral program, own domains and mailboxes ordering, any Explee plan purchase,
changing prices, new billing models, Paddle changes.
</domain>

<decisions>
## Locked Decisions

- **Design is a template, not a spec of promises.** Do NOT copy any pricing, free-credit, "four cents an email", "finding leads is free", testimonial, metric, or customer-name copy from the template. Use neutral placeholder-free real data from the app. **Prices stay exactly as in the price book** (email send $0.045, other services 20% markup). No free credit.
- Template files (read for layout, colors, components only): `Outleas website redesign/Outlead.dc.html` (landing), `Outlead App.dc.html` (app, latest), `Outlead App v1.dc.html` (older app). `support.js` is the design tool runtime, not app code. Screens of the Explee app itself for structure reference: `Outleas website redesign/uploads/*.png`.
- Template tokens seen: page background `#fafaf9` / app `#f5f5f3`, text `#0a0a0a`, accent green around `#0b8a5a`, fonts Geist and Geist Mono. Existing app is dark; the redesign is light.
- Stack unchanged: Next.js 16 App Router, Tailwind 4, shadcn/ui components in `src/components/ui`, Server Actions + Route Handlers, zod validation, no new UI libraries unless unavoidable.
- All Explee calls only through `src/server/gateway` (tenant ownership check first). The Explee key never reaches the browser.
- **Review before sending** design: Explee auto-approves a campaign lead list after about 12 hours (seen in its UI: "No feedback in 12 hours - auto-approved"). Outlead must not let sending start unreviewed: keep the project's Explee daily budget at **0** (`PATCH /autogtm/projects/{id}/budget` with 0 pauses all sending) until the customer presses Approve, then set the chosen budget and call the campaign `approve`/`start`. The review must be completable inside Explee's window; show the deadline. Confirm exact campaign statuses (`review`, `outreach`) and what a budget of 0 does to a campaign in `review` against the live spec and a real project before relying on it.
- Spend governor and wallet hold from Phase 2 must still gate Start/Approve. Approve/Start is refused if the wallet cannot cover the chosen daily budget.
- Explee billing facts: 1 credit = $0.01; every request needs a positive Explee balance (402 at 0); project creation needs the Explee org to have paid once (`payment_required` 402); webhooks need Standard plan (403 otherwise), so keep the existing polling fallback (inbox changes, hot-leads since). Outreach is postpaid to the card on the Explee account. Usage per project: `GET /autogtm/billing/usage`.
- Explee public API has NO project-docs/knowledge-base endpoint and no per-campaign follow-up sequence editor (follow-ups are project level). The **company profile / reply facts** page is stored by Outlead in Postgres and folded into the `instructions` text sent to Explee (3,000 character limit, content-moderated), clearly limited and labelled.
- Targeting fields (campaign PATCH): `target_role`, `target_geography`, `target_company_size`, `offer`, `customer_problem`, `positive_criteria`, `negative_criteria`, `example_clients`. Changing any of them re-aims the campaign and drops uncontacted leads: the UI must warn before saving.
- Email: `instructions`, `followup_instructions`, `language` (one of the API enum), `schedule` (send days), My copy (`mode`, `subject`, `body`, preview endpoint). Autopilot: `autopilot_enabled`, `auto_reply_enabled`, `auto_reply_delay_minutes`, `reply_cc_emails`.
- Existing Phase 4/5 features must keep working and passing tests: campaigns list/detail, start/pause/archive, CSV import, inbox, hot leads, suppression, analytics, admin, billing, Paddle webhooks.

## Claude's Discretion
- Component structure, file layout, how to split the work into plans and waves.
- Whether the landing page restyle ships in this phase's last plan; the app shell and Review-before-sending come first.
- Test strategy: integration tests against the mocked provider as in `test/integration/*`; the test DB is a remote Neon instance (slow, about 450 ms per query), so keep new tests lean.

## Deferred Ideas
- LinkedIn channel, referral program, own domains and mailboxes.
- Project-docs file uploads (not supported by Explee API).
- A global kill switch and wiring GDPR erasure into the webhook handler (found missing in the Phase 5 audit; separate follow-up).
</decisions>

<canonical_refs>
## Canonical References

- `.planning/reference/explee-openapi.json` - Explee API (92 paths). Autogtm endpoints: projects, campaigns (PATCH definition, my-copy, approve, start/stop), autopilot, budget, inbox, hot-leads, mailboxes, webhooks, billing.
- `Outleas website redesign/` - template HTML, screenshots (Explee app screens: Inbox, Sent, Project docs, Sending schedule, Targeting, Auto-replies, campaign page with agent chat).
- `src/server/gateway/` - tenant-guarded Explee gateway (all new Explee calls go here).
- `src/server/outreach/service.ts`, `src/server/outreach/actions.ts` - project/campaign logic, daily budget, auto-manage, sync.
- `src/components/outreach/`, `src/app/app/**` - current screens to restyle.
- `src/components/app-shell/`, `src/components/ui/` - shell and shadcn components.
- `src/content/pricing.ts`, `src/server/billing/*` - prices and wallet (do not change prices).
- `.planning/phases/02-server-domain-layer/`, `05-admin-analytics-and-hardening/` - earlier contracts and tests.
</canonical_refs>

<specifics>
## Specific Ideas
- App nav groups seen in the template: Overview, Campaigns, Inbox, Sent, SETUP (Company profile, Targeting, Schedule, Auto-replies, Email sequence), Billing. Top bar shows balance and a top-up link.
- Campaign page in the template: campaign settings on one side, lead table, "talk to the agent" side panel. The chat-with-agent panel is NOT in the Explee public API: do not build a fake chat. Use real controls instead.
- Dashboard shows a daily-budget control with estimated emails per day computed from the real price book.
</specifics>

---

*Phase: 06-app-redesign-and-explee-agent-features*
*Context gathered: 2026-12-02 from owner conversation*
