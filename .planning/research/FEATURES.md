# Feature Research

**Domain:** B2B lead generation + AI outbound email SaaS, white-labelled over the Explee Public API (shared single Explee organization, multi-tenant in Outlead's own DB)
**Researched:** 2026-11-30
**Confidence:** HIGH for the API mapping (read straight from `explee-openapi.json`, 70 paths / 92 operations). MEDIUM for the competitor landscape (it comes mostly from vendor-written comparison blogs).

---

## How to read this document

Every feature is tagged with its **backing**:

- **[E]**: Explee does the work. Outlead adds a tenant-checked proxy and a UI.
- **[E+O]**: Explee gives the raw ability, but Outlead needs real logic around it (tenant scoping, wallet metering, storage, namespacing).
- **[O]**: Outlead-only code. Explee has nothing for it.

Endpoint paths are shown relative to `/public/api/v1`.

---

## Feature Landscape

### Table Stakes (Users Expect These)

Competitors (Apollo, Instantly, Smartlead, AI SDRs such as AiSDR and Artisan) all ship these. If one is missing, a $200/mo product feels broken.

#### A. Platform / business layer (all Outlead-owned)

| # | Feature | Why Expected | Complexity | Backing / Notes |
|---|---------|--------------|------------|-----------------|
| A1 | Sign up, log in, password reset, email verification | Basic SaaS | LOW | **[O]**. Use Supabase Auth or similar. One user per account (v1). |
| A2 | $200/mo subscription with access gated on active status | Business model | MEDIUM | **[O]**. Paddle Billing subscription plus webhooks (`subscription.created/updated/canceled/past_due`). Gate every app route and every proxied Explee call. |
| A3 | Prepaid usage wallet: top up, see balance, see ledger | Business model. Competitors bill by credits (Instantly, Apollo, AiSDR) | HIGH | **[O]**. Use an append-only ledger table (top-ups, holds, debits, refunds, adjustments). Paddle one-off transactions credit the wallet. This is the most important code Outlead writes. |
| A4 | Pre-flight balance check and hard stop on every billable action | Owner prepays Explee, so a customer must never overspend | HIGH | **[O]**. Data calls: reserve the worst-case cost, call Explee, then settle from `meta.credits_charged`, which is returned by `search/*`, `enrich/*` and `find-and-enrich/{task_id}`. Outreach (emails): Explee bills emails postpaid to the shared org and has no per-call cost, so Outlead must cap exposure with project budgets (see D-dependencies). |
| A5 | Spend history and usage breakdown for the customer | Credit-based tools always show this | MEDIUM | **[O]** UI over the ledger. For outreach, reconcile with `GET autogtm/billing/usage?days=` (splits spend by `project_id`) and `GET autogtm/campaigns/{id}/analytics` (`spend_usd`, `cost_per_lead_usd`). |
| A6 | Tenant isolation: a customer sees and acts only on their own projects, campaigns, leads and lists | Security, and the Core Value | HIGH | **[O]**. Map customer → `project_id[]` in Postgres and check ownership on every proxied call, including calls keyed only by `campaign_id` or `person_id` (resolve campaign → project first). The API has **no endpoint to mint keys**, so per-tenant scoped keys (`key.project_ids` from `GET me`) would have to be made by hand in the Explee app. Don't rely on them. |
| A7 | Owner admin console: customers, subscription state, wallet balances, usage vs Explee cost, master Explee balance | Owner needs to watch margin | MEDIUM | **[E+O]**. `GET me`, `GET billing/balance` (data credits, can go negative), `GET autogtm/billing` (`balance_usd`, `send_status`, `email_price_usd`, `spent_today_usd`), `GET autogtm/billing/usage`, `GET autogtm/billing/activity`. Margin = ledger revenue − Explee cost per project. |
| A8 | Onboarding: "enter your domain" → project created → suggested campaigns appear | The core flow in PROJECT.md, and the one-step "aha" that AI-SDR tools sell | MEDIUM | **[E+O]**. `POST autogtm/projects` (`domain`, or `no_website` with business/customer/geo) returns `status: creating`. Poll `GET autogtm/projects/{id}` every 15-30s until `ready`, then list campaigns. **Gotcha:** this returns 402 until the Explee org has paid at least once, and 409 `project_exists` if *any* tenant already owns that domain. Show "domain already in use" without leaking who owns it. |

#### B. Lead search & enrichment (data side, similar to Apollo or Instantly SuperSearch)

| # | Feature | Why Expected | Complexity | Backing / Notes |
|---|---------|--------------|------------|-----------------|
| B1 | Natural-language search box ("Founders of AI startups in Germany") | Every modern tool has an AI search bar | LOW | **[E]** `POST search/nl-to-filters` (free) turns text into filters, then run B2/B3. |
| B2 | Company search with filters (industry definition, geo, size, revenue, funding, tech stack, traffic, hiring, B2B/SaaS flags) | Apollo/Instantly parity | MEDIUM | **[E]** `POST search/companies`. Rich filter set: `definition`, `geo_*`, `size`, `revenue_annual`, `funding_last_round_*`, `technologies`, `traffic*`, `hiring_is`, `is_b2b/is_saas/is_ai`, `industry_nace_*`. Cost: 0.5 credits per company after the first 10. The filter UI is the bulk of the work. |
| B3 | People search by job title + company filters | Apollo parity | MEDIUM | **[E]** `POST search/people` (`people_filters.job_titles`, `geo`, `people_per_company_limit`, plus `company_filters`). Cost: 1.0 credit per person after the first 10. |
| B4 | Search by known domains ("upload a list of domains") | Common ABM workflow | LOW | **[E]** `POST search/companies-by-domains`, `POST search/people-by-domains`. |
| B5 | Find email by name + domain (single) | Core enrichment | LOW | **[E]** `POST enrich/email`. Presets `basic` 1.5 credits (~50%) and `premium` 5 credits (~78%). Charged only when an email is found. |
| B6 | Bulk email enrichment | Core enrichment | MEDIUM | **[E+O]** `POST enrich/email/batch` (≤100 per call, async) then `GET enrich/email/batch/{task_id}`. Outlead chunks big lists, polls, and holds/settles the wallet per chunk. |
| B7 | Find-and-enrich ("give me 200 VPs of Sales at German SaaS with verified emails") | The fastest path to a usable list, and what customers really want | MEDIUM | **[E+O]** `POST find-and-enrich` (≤500 per call, `next_cursor` for more, search free, pay per found email; Explee holds worst case and returns 402 if short) then `GET find-and-enrich/{task_id}` (`progress`, `eta_seconds`). Mirror the worst-case hold in the Outlead wallet. |
| B8 | Phone by LinkedIn URL | Apollo/ZoomInfo parity | LOW | **[E]** `POST enrich/phone`. Presets `basic_new` 15 credits and `premium` 30 credits, charged only when found. Expensive: price it clearly in the UI. |
| B9 | Saved lead lists (save search results / enriched contacts, rename, delete, view) | Every competitor has lists. Results you can't save feel lost | MEDIUM | **[O]**. **Explee has no saved-list storage.** Its `dedup/*` lists are exclusion lists, not lead lists. Store leads in Postgres per tenant. This also stops customers paying twice to re-run a search. |
| B10 | CSV export of a list | Universal expectation | LOW | **[O]**. Generate from Outlead's DB. (Explee's `GET autogtm/campaigns/{id}/leads` is a separate thing: contacted leads, and it returns 403 on plans without lead export.) |
| B11 | "Don't show me people I already have" in search | Apollo has "net new" filtering | MEDIUM | **[E+O]** `POST dedup/people`, `POST dedup/companies`, then pass `exclude_lists` to search/find-and-enrich (excluded people are not charged). **Dedup lists are org-wide, shared by all tenants.** Outlead must own the list-id → tenant mapping and only ever pass the caller's own list ids. |
| B12 | Async job tracker ("your enrichment is 60% done") | Long jobs need feedback | LOW | **[E+O]** `GET tasks` plus per-task GETs. Store task → tenant in the DB, because `GET tasks` is org-wide. |

#### C. AI campaigns (outreach side, similar to Instantly/Smartlead plus AI-SDR copy)

| # | Feature | Why Expected | Complexity | Backing / Notes |
|---|---------|--------------|------------|-----------------|
| C1 | Campaign list per project with status and the reason it is or isn't sending | Basic campaign management | LOW | **[E]** `GET autogtm/campaigns?project_id=`, `GET autogtm/campaigns/{id}/status` (`state`, `message`, `next_action`, `allowed_actions`; poll ≤1/min). Use `allowed_actions` to enable or disable buttons. Don't re-implement the state machine. |
| C2 | Create a campaign from a one-line name. AI drafts offer, problem, ICP, criteria, example clients | AI-SDR table stakes | LOW | **[E]** `POST autogtm/campaigns` (`project_id`, `name`, optional overrides). Free, 100/hour per org (shared across tenants). Send an `Idempotency-Key`. |
| C3 | Review and edit targeting (role, geo, size, positive/negative criteria, offer) | Users must trust what the AI targets | MEDIUM | **[E]** `GET` / `PATCH autogtm/campaigns/{id}`. **The UI must warn:** changing a search field drops uncontacted leads, re-searches after a ~5-minute debounce, and pauses a running campaign into `review`. Use a single Save, not autosave on every keystroke. |
| C4 | Edit email copy: AI brief (instructions / follow-up instructions / language) OR fixed "My copy" template with variables and spintax | Copy control is table stakes in Instantly/Smartlead | MEDIUM | **[E]** Briefs via `PATCH autogtm/campaigns/{id}` (moderated in-request, 10-85s, can 422/503/429). Templates via `GET/PATCH autogtm/campaigns/{id}/my-copy`, project default via `GET/PATCH autogtm/projects/{id}/my-copy`, toggle via `PUT .../my-copy/source`. Variables `{{first_name}}`, `{{company}}`, …, `{a|b}` spintax and `{{ai: …}}` lines. No links/HTML allowed. The UI needs long-running-save states and needs to show Explee's `errors`/`warnings`. |
| C5 | Preview the first email as leads get it | Users won't launch blind | LOW | **[E]** `GET autogtm/campaigns/{id}/my-copy/preview`. Shows 3 preview leads. Handle `render_later`, `no_leads_yet` and 429 (2 slots per org, **shared by all tenants**). |
| C6 | Approve lead list, start, stop, archive, unarchive | Lifecycle control | LOW | **[E]** `POST autogtm/campaigns/{id}/start\|stop\|approve\|archive\|unarchive`. **API limit:** you can't list the pending lead pool before approval. You only get counts (`leads_pool_pending/total/used` from analytics) and the 3 preview leads. "Approve list" in Outlead means "approve with counts + sample", not a row-by-row review. |
| C7 | Import own lead list (CSV) into a new campaign, with an optional brief | Instantly/Smartlead are built around this | MEDIUM | **[E+O]** `POST autogtm/campaigns/import` (≤30k leads; requires email, first/last name, company_domain, job_title; optional `linkedin_url`, `client_ref`) then `GET .../import/{task_id}` and `GET .../import/{task_id}/rows` for per-row outcomes. Outlead does the CSV parsing, column mapping and validation. It should also offer "send this saved list (B9) to a campaign". Each import creates a NEW campaign, so you can't append to one. |
| C8 | Sending schedule (days of week) | Universal | LOW | **[E]** `PATCH autogtm/campaigns/{id}` `{"schedule":{"days":[...]}}`. Days only, no time-of-day window in the API. Follow-up count and spacing are project-level and read-only via PATCH. |
| C9 | Daily budget per campaign / per project, bounded by wallet | Spend control, required by the business model | HIGH | **[E+O]** `PATCH autogtm/projects/{id}/budget` (`0` pauses all sending; works with autopilot on or off) and `PATCH autogtm/campaigns/{id}/budget` (USD 1-1000, needs autopilot OFF, else 409). Outlead clamps the customer's requested budget to the wallet. **Don't use** `PUT .../monthly-cap` as the wallet guard: its minimum is $500. |
| C10 | Campaign and project analytics: sent, replies, reply rate, hot leads, spend, cost per lead, per-step performance | Universal | LOW | **[E]** `GET autogtm/projects/{id}/analytics`, `GET autogtm/campaigns/{id}/analytics?period=today\|7d\|30d\|all`, `GET autogtm/campaigns/{id}/emails/performance` (per step plus first-email variant A/B). Note: `spend_usd` is Explee's cost, so the customer view must show the marked-up price from the Outlead ledger instead. |
| C11 | Suppression / do-not-contact lists (people by email, companies by domain) | Compliance, and keeping existing customers out | MEDIUM | **[E+O]** `POST/GET/PATCH/DELETE autogtm/suppress-list/people\|companies[/{list}]`. **Critical:** lists default to all projects in the org, so one tenant's DNC list would silently suppress leads for every tenant. Outlead must always send `project_ids` = the caller's projects, and must namespace list names (`t{tenantId}-{name}`), because names are global and collide with a `(2)` suffix. Never expose a list a tenant didn't create. |

#### D. Inbox & replies (similar to Instantly Unibox / Smartlead Master Inbox)

| # | Feature | Why Expected | Complexity | Backing / Notes |
|---|---------|--------------|------------|-----------------|
| D1 | Unified inbox with tabs: need reply / replied / sent, filterable by campaign | Unibox is table stakes | MEDIUM | **[E]** `GET autogtm/projects/{id}/inbox?tab=need_reply\|replied\|sent&campaign_id=`. For multi-project tenants, fan out across their projects. |
| D2 | Read a full thread with the lead's enriched profile and attachments | Universal | LOW | **[E]** `GET autogtm/campaigns/{cid}/inbox/{person_id}`. Attachments via `GET .../attachments/{attachment_id}` return a 5-minute signed URL. Proxy or redirect server-side, and never cache the URL. |
| D3 | Reply (with CC and attachments) | Universal | MEDIUM | **[E]** `POST autogtm/campaigns/{cid}/attachments` (multipart, ≤25MB, moderated, 200/h per key, **shared by all tenants**) then `POST .../inbox/{person_id}/reply` (`body_text`, `cc_emails`, `reply_all`, `attachment_ids`). Limits: you can only reply to leads who replied, at most 3 replies per inbound message, and not to unsubscribed leads. Use `can_reply` to gate the composer. |
| D4 | Lead status (Hot/Demo/Won/Lost/Unqualified) and notes; mark as replied | Lightweight CRM is standard | LOW | **[E]** `POST .../inbox/{person_id}/status`, `GET/POST .../note`, `POST .../mark-replied`. Custom stages can only be added in the Explee app, so v1 offers the five fixed stages only. |
| D5 | Hot-leads feed | Core Value ("hot leads in one inbox"); every AI-SDR sells "meetings, not emails" | LOW | **[E]** `GET autogtm/hot-leads?project_id=&since=` (`why_hot` verbatim reply, contact details). **Always** pass `project_id`, because the unfiltered feed is org-wide (all tenants). |
| D6 | Near-real-time new-reply updates | An inbox that needs a manual refresh feels dead | MEDIUM | **[E+O]** Use one `POST autogtm/webhooks` per project (≤20 per project; events `reply.received`, `hot_lead.received`, `lead.erased`) pointing at Outlead's endpoint. Verify the per-webhook secret and route by `project_id` → tenant. Fallback: poll `GET .../inbox/changes` (`since` then `cursor`). |
| D7 | Email notification to the customer on a hot lead | Users don't live in the app | LOW | **[O]** A transactional email triggered from the `hot_lead.received` webhook. |

### Differentiators (Competitive Advantage)

These line up with the Core Value: domain → AI campaign → replies in the inbox, with spend that can't run away. Most are cheap because Explee already does the hard part.

| # | Feature | Value Proposition | Complexity | Backing / Notes |
|---|---------|-------------------|------------|-----------------|
| X1 | **Domain-to-campaigns in under 3 minutes** (one input, AI builds offer, ICP, campaigns, copy) | Instantly/Smartlead make you bring leads, mailboxes and copy. Outlead is "done for you" at a self-serve price | LOW (given A8) | **[E]** `POST autogtm/projects` plus the suggested campaigns. The differentiation is in the onboarding UX polish, not new code. |
| X2 | **No mailbox/domain setup needed** (sends from managed shared mailboxes) | Mailbox setup and warm-up is the #1 pain in Instantly/Smartlead | LOW | **[E]** Shared mailboxes are the Explee default. `GET autogtm/projects/{id}/mailboxes` shows what sent. Present it as "managed sending infrastructure". |
| X3 | **Hard-capped, prepaid spend ("you can never be surprised by a bill")** | Credit tools are known for credits running out mid-campaign or surprise overages. A transparent wallet with automatic pause plus a "top up to resume" banner is a selling point | HIGH (the wallet engine, A3/A4/C9) | **[O]** Pause automatically by setting the project budget to `0` when the wallet hits its floor, and resume on top-up. Low-balance emails at thresholds. |
| X4 | **AI auto-reply** (AI answers replies on the customer's behalf, with a configurable delay and default CC) | Instantly sells its AI Reply Agent as a premium feature (5 credits per reply) | LOW | **[E]** `PATCH autogtm/projects/{id}/autopilot` with `auto_reply_enabled`, `auto_reply_delay_minutes` (0/30/60/120/240/480/1440) and `reply_cc_emails`. Explee bills replies at no cost, so this is pure margin or a "Pro" toggle. Default it OFF and add a clear consent toggle. |
| X5 | **Auto-manage mode** (AI starts campaigns and splits the budget) | "Set and forget" AI-SDR positioning | MEDIUM | **[E+O]** `PATCH .../autopilot {"autopilot_enabled": true}`. Safe for the wallet **only** because the project budget still applies in this mode, so Outlead keeps controlling `PATCH .../projects/{id}/budget`. While ON, per-campaign budget and `start` return 409, so hide those controls. |
| X6 | **"Why it's not sending" plain-English status + one-click fix** | Competitors leave users guessing about stalled campaigns | LOW | **[E]** `GET .../status` gives `message` and `next_action`. Map the Explee-account blockers (`no_payment_method`, `balance_empty`, `payment_failed`) to "Outlead is fixing this" and alert the admin. Never show the customer Explee billing text. |
| X7 | **First-email A/B variants with results** | Smartlead/Instantly have A/Z testing. Here it comes for free | LOW | **[E]** `{a\|b}` spintax in My copy plus `emails/performance.first_email_variants`. |
| X8 | **Saved list → campaign in one click** (search, enrich, launch with no CSV round-trip) | Joins the Apollo-style data side and the Instantly-style send side, which most tools split across products | MEDIUM | **[E+O]** B9 lists → `POST autogtm/campaigns/import`. Only leads with all five mandatory fields qualify, so show the skipped count before submitting. |
| X9 | **CRM / Zapier hand-off of hot leads** | Agencies want leads in HubSpot or Sheets | MEDIUM | **[O]** Outbound webhooks per tenant, re-emitted from Outlead (never give tenants Explee webhooks directly, because the payloads and the signing secret are Explee's). Defer to v1.x. |
| X10 | **Custom sender name** (the client's real person) | Agencies need emails signed as the client | LOW | **[E]** `PUT autogtm/projects/{id}/sender-name`. **Plan-gated:** returns 403 on the Explee Starter plan. Only applies to mailboxes whose address fits the name. Set expectations in the UI. |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Connect your own Gmail/Outlook/SMTP mailboxes (Instantly-style inbox rotation, warm-up) | Users coming from Instantly expect it | The API has no mailbox-connect endpoint. Only `GET .../mailboxes` (read) exists. Building your own sending infrastructure is explicitly out of scope | Sell managed shared sending (X2) as the feature |
| Ordering custom sending domains/mailboxes from inside Outlead | Deliverability-savvy users want dedicated domains | `domain-suggestions` / `domain-availability` only return an `order_url` into **Explee's own app**, where a person pays by card. That breaks white-labelling and puts the customer into an Explee checkout | v2 at the earliest, as an owner-assisted service: the admin orders on the customer's behalf and bills via Paddle |
| Row-by-row review/editing of the AI-found lead pool before approval | "I want to see every lead first" | No API endpoint exposes pending leads, only counts plus 3 preview leads. Faking it would mean running a separate paid search that doesn't match what Explee will send | Approve with counts plus sample preview, and steer picky users to the import flow (C7, B9 → campaign) |
| Fixed, word-for-word email body (no AI) | Some users distrust AI copy | Not possible with import briefs ("there is no way to send a fixed body"). My copy allows a template, but Explee still adds the sign-off and rejects links/HTML | Offer My copy templates (C4) and be honest about the limits |
| Links, tracking pixels, open-rate tracking, HTML emails | Standard in Instantly/Smartlead dashboards | My copy forbids links/domains/HTML. Explee analytics report sends, replies and hot leads, with no opens or clicks | Make replies and hot leads the success metric. Open rates are unreliable anyway, and the industry is dropping them |
| LinkedIn / multichannel sequences, calls, SMS | AI-SDR tools advertise "multichannel" | Not in the API (suppression stores `linkedin_url` "for the day outreach runs somewhere other than email") | Email only for v1. Revisit if Explee ships it |
| Built-in CRM (deals, pipeline boards, custom fields) | Feature creep from "lead status" | Duplicates HubSpot/Pipedrive. Explee only supports fixed statuses plus notes | Fixed statuses plus notes (D4), plus a CRM hand-off later (X9) |
| Team seats, roles, workspaces (v1) | Agencies ask | Multiplies tenant-isolation surface. Already out of scope | One user per account. Add it when agencies pay for it |
| Bring-your-own Explee key | Power users | Breaks the wallet margin model and leaks the vendor. Out of scope | Wallet only |
| Unlimited / flat "all-you-can-send" plan | Simpler pricing story | Owner prepays Explee per email ($0.04), so unlimited means unbounded loss | $200 platform fee plus metered wallet |
| Postpaid usage / invoicing customers after the fact | Enterprise buyers like net-30 | Owner carries the credit risk, and Explee charges up front | Prepaid wallet only, with auto top-up later (v1.x) |
| Exposing any Explee text, links, `order_url`, billing messages or error copy to customers | Easiest to pass through | Breaks the white label, and Explee billing errors (`no_card`, top-up links) confuse customers | Map every Explee error/state code to Outlead copy server-side |
| Using `monthly-cap` as the customer spend limit | Looks purpose-built | Minimum is $500/month, and it's a calendar-month UTC cap | Project daily budget clamped by the wallet (C9, X3) |

---

## Feature Dependencies

```
A1 Auth
 └─requires─> A2 Subscription (Paddle) ──gates──> everything below
                 └─requires─> A3 Wallet ledger
                                 └─requires─> A4 Pre-flight hold/settle
A6 Tenant map (customer → project_id[], list ids, task ids, webhook ids)
 └─required by─> EVERY [E]/[E+O] feature (B*, C*, D*)

A8 Onboarding (POST projects) ──requires──> A6, Explee org has paid once
 └─> C1 Campaign list ──> C2 Create ──> C3 Targeting ──> C4 Copy ──> C5 Preview ──> C6 Approve/Start
                                                                                     └─requires─> C9 Budget (clamped by A3)
C9 Budget ──requires──> A3 + A4, and autopilot OFF for per-campaign budgets
X5 Auto-manage ──conflicts──> per-campaign budget & start (409); still needs project-budget control

B1 NL search ──> B2/B3 search ──> B9 Saved lists ──> B10 CSV export
                                       └──> X8 List → campaign ──requires──> C7 Import
B5/B6/B7/B8 Enrich ──requires──> A4 (hold worst case, settle from meta.credits_charged)
B11 Exclude-owned ──requires──> B9 (source of "owned") + A6 (list-id ownership)

C6 running campaign ──> D1 Inbox ──> D2 Thread ──> D3 Reply ──> D4 Status/notes
D6 Webhooks ──enhances──> D1, D5, D7, X9
D5 Hot leads ──> D7 Email alert ──> X9 CRM hand-off
C11 Suppression ──requires──> A6 (always scope project_ids, namespace names)

A7 Admin ──requires──> A3 ledger + Explee billing endpoints
X3 Auto-pause on empty wallet ──requires──> A3, C9, a background job (cron)
```

### Dependency Notes

- **Everything Explee-backed requires A6 (tenant map).** The API key is one org, and several resources are org-global by default: suppression lists, dedup lists, hot-leads feed, `tasks`, `billing/*`, and project domains (409 `project_exists` across tenants). The tenant map and ownership check have to exist before the first proxied call ships.
- **Outreach requires the wallet engine (A3/A4) plus a budget clamp job.** Email spend is billed postpaid to the shared Explee org with no per-email event. The only levers are project/campaign daily budgets and project budget `0`. Outlead must (a) cap the daily budget at what the wallet can cover, (b) settle actual spend daily from `autogtm/billing/usage` (per `project_id`) or analytics `spend_usd`, and (c) set the budget to `0` on depletion. There is always up to one day of exposure. Mitigate it by holding one day's budget from the wallet up front.
- **Data features settle exactly.** `search/*`, `enrich/*` and `find-and-enrich` return `meta.credits_charged` (1 credit = $0.01), so the hold → call → settle flow is straightforward. The "first 10 results free" quota is shared across all tenants (per-org daily cap), so Outlead should charge for every result at a flat rate rather than pass "free" through.
- **C7 import enhances B9 lists:** saved lists only turn into outreach through import, which needs all five mandatory fields per lead. Enrichment (B6/B7) is what fills `email`.
- **X5 Auto-manage conflicts with C9 per-campaign budgets and manual `start`** (409). The UI must switch modes cleanly. Project budget control works in both modes, so the wallet clamp is unaffected.
- **C3 targeting edits conflict with "running smoothly":** a real change re-searches and pauses into `review`. Group edits in one save and show the consequence before saving.
- **Rate-limited slots are shared across tenants:** preview/My-copy saves (2 at a time), brief moderation (3 at a time), attachments (200/h), campaign creates (100/h), plus the 10k/h and 150-concurrent global limits (4 for heavy reads). Outlead needs a per-tenant queue/throttle so one customer can't starve the others.

---

## MVP Definition

### Launch With (v1)

- [ ] A1 Auth, A2 Paddle subscription gate: no revenue without it
- [ ] A3 Wallet ledger + Paddle top-ups, A4 hold/settle, X3 auto-pause at zero: the owner prepays Explee, and overspend is direct loss
- [ ] A6 Tenant map + ownership checks + namespacing (suppression/dedup names, `project_ids` always set): a cross-tenant leak is fatal
- [ ] A8 Domain onboarding → suggested campaigns (X1 comes for free)
- [ ] C1-C6 campaign lifecycle (list, create, edit targeting/copy, preview, approve/start/stop/archive) with C9 budget clamped to the wallet
- [ ] C7 Import CSV into a campaign
- [ ] C8 Schedule (days)
- [ ] D1-D5 Inbox, thread, reply with attachments, status/notes, hot-leads feed
- [ ] D6 Webhook ingestion (with polling fallback) + D7 hot-lead email alert
- [ ] C10 Analytics (with marked-up spend from the ledger, not Explee's `spend_usd`)
- [ ] C11 Suppression lists (tenant-scoped)
- [ ] B1-B3, B5, B7 Search (NL + filters) and enrichment (single + find-and-enrich), B9 saved lists, B10 CSV export
- [ ] A5 Customer spend history, A7 Owner admin console

### Add After Validation (v1.x)

- [ ] B6 Batch enrich by name (when users bring name lists without emails)
- [ ] B8 Phone enrichment (expensive; add when asked)
- [ ] B4 Search by domain list (agency ABM requests)
- [ ] B11 Exclude-owned in search (once users have big saved lists)
- [ ] X8 Saved list → campaign in one click (once B9 + C7 are stable)
- [ ] X4 AI auto-reply toggle (after reply volume proves value; consider making it a paid add-on)
- [ ] X5 Auto-manage mode (after the wallet clamp has been proven in production)
- [ ] X10 Custom sender name (requires the Explee plan above Starter)
- [ ] X7 A/B variant results view
- [ ] Wallet auto top-up (Paddle saved payment method) and low-balance emails
- [ ] X9 Outbound webhooks / Zapier for hot leads

### Future Consideration (v2+)

- [ ] Team seats/roles (when agencies pay for it)
- [ ] Multiple projects per account with agency client switching (supported by Explee; adds UI and tenant-map complexity)
- [ ] Owner-assisted dedicated domain/mailbox ordering (needs a manual ops flow, because Explee's `order_url` can't be white-labelled)
- [ ] GDPR erasure propagation into saved lists (`GET autogtm/erased-leads`, `lead.erased` webhook). Consider pulling this into v1 if selling into the EU
- [ ] Booking-page integration (`meeting.booked/moved/canceled` webhook events exist, but the booking page is configured only in the Explee app)

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| A1-A2 Auth + subscription | HIGH | MEDIUM | P1 |
| A3-A4 Wallet + hold/settle | HIGH | HIGH | P1 |
| A6 Tenant isolation | HIGH | HIGH | P1 |
| A8/X1 Domain onboarding | HIGH | MEDIUM | P1 |
| C1-C6 Campaign lifecycle | HIGH | MEDIUM | P1 |
| C9 Wallet-clamped budgets + X3 auto-pause | HIGH | HIGH | P1 |
| D1-D5 Inbox + hot leads | HIGH | MEDIUM | P1 |
| D6 Webhooks | MEDIUM | MEDIUM | P1 |
| C7 Import | HIGH | MEDIUM | P1 |
| C10 Analytics | MEDIUM | LOW | P1 |
| C11 Suppression | MEDIUM | MEDIUM | P1 |
| B1-B3 Search | HIGH | MEDIUM | P1 |
| B5/B7 Enrich + find-and-enrich | HIGH | MEDIUM | P1 |
| B9-B10 Lists + CSV | HIGH | MEDIUM | P1 |
| A5/A7 Spend history + admin | MEDIUM | MEDIUM | P1 |
| D7 Hot-lead email alert | MEDIUM | LOW | P1 |
| X4 AI auto-reply | MEDIUM | LOW | P2 |
| X5 Auto-manage | MEDIUM | MEDIUM | P2 |
| X8 List → campaign | MEDIUM | MEDIUM | P2 |
| B6/B8/B4/B11 Extra data tools | MEDIUM | LOW-MEDIUM | P2 |
| X10 Sender name | LOW | LOW | P2 |
| X9 CRM/Zapier | MEDIUM | MEDIUM | P3 |
| Team seats, multi-project agency UI | MEDIUM | HIGH | P3 |

---

## Competitor Feature Analysis

| Feature | Apollo | Instantly / Smartlead | AI SDRs (AiSDR, Artisan, 11x) | Outlead approach |
|---------|--------|-----------------------|-------------------------------|------------------|
| Lead database + search | Large DB, filters, per-seat + credits | Instantly SuperSearch (credit-billed); Smartlead data add-on | Bundled prospecting | Explee search + NL filters, metered per result from wallet |
| Email enrichment | Credits | Credits / waterfall | Bundled | `enrich/*`, `find-and-enrich`: pay only on found |
| Sending infrastructure | Connect own mailbox | Connect many mailboxes, warm-up, rotation (the core of the product) | Managed or BYO | Managed shared mailboxes, zero setup |
| Copy | AI-assisted templates | Templates, spintax, AI writer | Fully AI per lead | AI per lead from briefs, or My-copy templates with `{{ai:}}` lines |
| Unified inbox | Basic | Unibox / Master Inbox with AI labels | Yes | Explee inbox + hot-intent tabs + webhooks |
| AI reply agent | Limited | Instantly AI Reply Agent (5 credits per reply); Smartlead AI assistant | Core feature | Explee auto-reply toggle (X4) |
| Autonomous campaign management | No | Partial (Instantly AI agent) | Core feature | Auto-manage (X5), wallet-clamped |
| Pricing | $99/seat/mo (Professional, monthly) + credits | Flat plans + credits | $250/mo up to $45k/yr; credits pause campaigns when exhausted | $200/mo + prepaid wallet with hard cap and transparent auto-pause |

---

## Explee capability gaps that force Outlead code or UX compromises (summary)

1. **No key minting**, so tenant isolation lives entirely in Outlead's DB (A6).
2. **Org-global resources** (suppression, dedup, hot-leads, tasks, billing, domain uniqueness) need scoping and namespacing on every call.
3. **No saved lead lists**, so build them yourself (B9, B10).
4. **No per-email cost events for outreach**, so use budget-clamp plus daily reconciliation, with about one day of exposure (A4, C9, X3).
5. **No visibility of the pending lead pool before approval**, so approval works on counts plus a sample (C6).
6. **`monthly-cap` minimum $500**, so it can't be the wallet guard.
7. **Contacted-leads export (`campaigns/{id}/leads`) and custom sender name are Explee-plan-gated** (403). The owner's Explee plan determines whether these can ship. The current account is on the free plan.
8. **Project creation needs the Explee org to have paid at least once** (402). This blocks A8 until the owner tops up.
9. **Domain/mailbox ordering and booking-page setup are Explee-app-only**, so they can't be white-labelled.

## Sources

- `.planning/reference/explee-openapi.json`: endpoint descriptions and schemas (HIGH; primary source for every [E] mapping, limits, prices and gotchas above)
- `.planning/reference/explee-api-guide.md`: workflow guide (HIGH)
- [Instantly vs Apollo vs Smartlead comparison (Instantly blog)](https://instantly.ai/blog/instantly-vs-apollo-vs-smartlead-comparison/) (MEDIUM; vendor-authored)
- [Instantly AI Reply Agent vs Smartlead/Lemlist/Reply.io](https://www.instantly.ai/blog/instantly-ai-reply-agent-vs-smartlead-lemlist-reply-io/) (MEDIUM; vendor-authored)
- [Instantly vs Smartlead (ZoomInfo)](https://pipeline.zoominfo.com/sales/instantly-vs-smartlead) (MEDIUM)
- [Instantly vs Apollo (SmartReach)](https://smartreach.io/blog/instantly-vs-apollo/) (MEDIUM)
- [AiSDR pricing (ZoomInfo)](https://pipeline.zoominfo.com/sales/aisdr-pricing), [aisdr.com/pricing](https://aisdr.com/pricing) (MEDIUM; figures conflict between sources)
- [AI sales agent pricing models (Instantly)](https://instantly.ai/blog/ai-sales-agent-pricing-models/) (MEDIUM)

---
*Feature research for: B2B lead-gen + AI outbound SaaS on the Explee Public API*
*Researched: 2026-11-30*
