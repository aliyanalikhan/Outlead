# Pitfalls Research

**Domain:** White-label B2B lead-gen + AI cold-email SaaS that resells one shared Explee Public API organization, billed through Paddle (merchant of record) by a Pakistan-based owner
**Researched:** 2026-11-30
**Confidence:** HIGH for Explee API behavior (read from the official OpenAPI spec in `.planning/reference/`); MEDIUM for Paddle policy (Paddle's own help pages, but policies change and approval is case-by-case); LOW for Explee ToS (not publicly reachable: explee.com returns 403 to fetchers, and no legal page is linked from llms.txt), Pakistan tax specifics, and CAN-SPAM 2026 penalty figure.

> Phase names below are suggestions (P0 Pre-build validation, P1 Foundation/tenancy, P2 Billing & wallet, P3 Search & enrich, P4 Outreach campaigns, P5 Inbox & webhooks, P6 Compliance & suppression, P7 Admin & reconciliation, P8 Launch hardening). The roadmapper can rename them; the dependency order matters more than the names.

## Critical Pitfalls

### Pitfall 1: Building before Paddle approves the business (and finding out it is "mass marketing" or "stored value")

**What goes wrong:**
The whole revenue model depends on Paddle. Paddle's prohibited list (help page "What am I not allowed to sell on Paddle") includes, verbatim: "Mass Marketing Products, including but not limited to SMS marketing and Message App marketing", "Virtual currency or stored value, including but not limited to store credit, gift cards, vouchers", "Reseller Products", "resale of any product without a valid reseller certificate", and anything that "Contravenes the requirements for the provision of consent under the EU General Data Protection Regulation (GDPR)". An AI cold-email tool with a "prepaid wallet" that resells another vendor's service touches four of these at once. Email is not named, but a reviewer can reasonably file cold email under mass marketing. Rejection after the product is built leaves no way to get paid (Stripe is not available to a Pakistan seller).

**Why it happens:**
Founders treat payment setup as a late "integration" task. Paddle reviews the live domain (domain review, then business, then identity verification) and decides by category.

**How to avoid:**
- Apply to Paddle in P0, before writing billing code, with a live marketing site: real pricing page, terms, privacy policy, refund policy, legal name that exactly matches the Paddle account (third-party reports say a mismatch between the site's legal entity and the account holder is a common rejection cause).
- Position the product as "AI sales prospecting and outreach software" (a SaaS tool the customer operates), not "email blasting" or "lead lists".
- Never use the words "wallet", "balance top-up" or "store credit" in Paddle-facing copy. Sell **usage credit packs as one-time products** — Paddle's own AI-companies developer page says "sell prepaid credits as one-time products and track the balance in your app". Credits: no cash value, not transferable, not withdrawable, consumed only by in-app usage.
- Ask Paddle support in writing, before launch, whether this exact model (subscription + credit packs for an outbound email tool) is approved. Keep the email.
- Have a fallback merchant of record researched (others in this space: Lemon Squeezy, Polar, FastSpring, Freemius, 2Checkout/Verifone) — check each one's AUP for the same categories.

**Warning signs:** Domain review takes longer than a week, or asks "do you send emails on behalf of customers?"; requests for "more information about your product". Paddle can close an account later on a complaint, so approval is not permanent.

**Phase to address:** P0 (approval), P2 (credit-pack framing in the product).

---

### Pitfall 2: One abusive customer gets the owner's single Explee organization banned — taking every customer down

**What goes wrong:**
All tenants share one Explee organization, one API key, one balance, and Explee's **shared mailboxes** (spec: "Emails go out from Explee's shared mailboxes ... A shared mailbox is picked per lead at send time"). A spammer, a phisher, or a customer impersonating another company sends through Outlead; complaints land on Explee; Explee suspends the org. Every Outlead customer's campaigns stop at once, and the owner may lose prepaid funds.

**Why it happens:**
Self-serve signup + card payment is treated as enough vetting. In outbound tools, it is not.

**How to avoid:**
- **Verify domain ownership** before creating an Explee project (DNS TXT record or a link emailed to an address at that domain). Otherwise anyone can type `stripe.com` and send outreach as Stripe. Explee's own checks only reject free-mail/public-company domains and domains "several other organizations already use".
- Manual owner approval of each customer's **first campaign launch** (read offer + preview email) in v1. Cheap at small scale, and it also catches bad copy before it hits the shared sender pool.
- Acceptable use policy in Outlead's terms: banned offers (crypto, adult, gambling, loans, pharma, "get rich" schemes), no purchased lists in imports, customer is the legal sender.
- Per-tenant **kill switch**: one admin action sets the tenant's project budget to 0 (`PATCH /autogtm/projects/{id}/budget` `{"daily_budget_usd":0}` — "0 pauses all sending") and stops all campaigns.
- Monitor per tenant from `GET /autogtm/campaigns/{id}/leads` (bounced / unsubscribed) and `emails/performance`: auto-pause a tenant above a bounce or unsubscribe threshold.
- Ask Explee (P0) whether they offer separate organizations or sub-accounts per client. That reduces the blast radius to one tenant.

**Warning signs:** A new customer's first campaign has a high unsubscribe or "not interested" rate; offers that promise income; imported lists with role addresses (info@, sales@); Explee support emails about complaints.

**Phase to address:** P0 (ask Explee), P1 (domain verification at onboarding), P4 (launch approval, kill switch), P7 (abuse monitoring).

---

### Pitfall 3: Cross-tenant data leaks through org-wide Explee endpoints and unchecked IDs

**What goes wrong:**
Explee isolates **organizations**, not Outlead customers. Inside the one org, every id is reachable. Spec: "A miss on any id returns 404 (never reveals whether it exists in another account)" — another account means another Explee org, not another Outlead tenant. Concrete leak paths found in the spec:
- `GET /autogtm/hot-leads` without `project_id` returns "Every hot lead across your organization".
- `GET /autogtm/campaigns` without `project_id`, `GET /autogtm/projects`, `GET /tasks`, `GET /autogtm/erased-leads`, `GET /autogtm/billing*` are all org-wide.
- Any route that forwards a browser-supplied `campaign_id`, `person_id`, `task_id`, `attachment_id`, or dedup `list_id` to Explee is an IDOR: customer A changes the number in the URL and reads, replies to, stops or archives customer B's campaign.
- Dedup lists are org-level: passing someone else's `exclude_lists` id both leaks (results change) and lets one tenant exploit another's ledger.
- `POST /autogtm/projects` returns `project_exists` (409) with `detail` naming the existing project id when the domain already exists in the org. If onboarding "helpfully" attaches to that id, a second customer who types the same domain gets the first customer's project, inbox and leads.

**Why it happens:**
The proxy is written as a thin pass-through ("the key is on the server, so it's secure"). Supabase server code usually runs with the service-role key, which bypasses Row Level Security, so DB policies don't save you either.

**How to avoid:**
- Single server-side Explee client module; no route calls `fetch(api.explee.com)` directly.
- Every Explee call goes through a resolver that loads the resource from Outlead's DB **scoped to the session's tenant** (`campaigns where id = $1 and tenant_id = $2`) and only then calls Explee. Tenant-owned table rows for: projects, campaigns, async tasks, dedup lists, suppress lists, webhooks, attachments uploaded.
- Never call an org-wide list endpoint on behalf of a customer without forcing `project_id` from the tenant's own mapping. Ban org-wide endpoints from customer code paths entirely (admin only).
- Treat `project_exists` 409 as "domain already taken — contact support", never as a project to adopt.
- One automated test per proxied route: tenant B requesting tenant A's id gets 404 and Explee is never called.
- Explee keys expose `key.project_ids` on `/me`, but there is no API to create keys; per-project keys would be manual. Don't plan around it; use it only as optional defense in depth.

**Warning signs:** Any route handler that reads an id from params and calls Explee in under 3 lines; a customer reporting a lead or campaign they don't recognize; `hot-leads` calls in logs without `project_id`.

**Phase to address:** P1 (client module + ownership resolver + IDOR test harness); re-verified in every later phase.

---

### Pitfall 4: Suppress lists default to every project — one customer's do-not-contact list silently blocks (and reveals data to) all others

**What goes wrong:**
Spec: a suppress list applies to "all projects of your organization by default, or only the ones you name in `project_ids`". If Outlead posts a customer's list without `project_ids`, customer A's competitor/customer list blocks customer B's outreach. List names are also org-global: a taken name comes back with a "(2)" suffix instead of merging, so two customers both naming a list "customers" collide. Narrowing a list later "re-opens sending to the projects it no longer covers".

**How to avoid:**
- Always send `project_ids: [<tenant's project ids>]` on `POST /autogtm/suppress-list/people|companies`. Never `null`. When a tenant adds a new project, PATCH their lists to include it.
- Namespace list names server-side (`t{tenant_id}-{user label}`) and store the returned name (it may carry a suffix).
- Each POST creates a new list (re-sync = new list), so track lists in the DB and delete old ones.
- Matching is exact: `acme.com` does not cover `eu.acme.com`, and `jane+x@` is a different person. Show this in the UI so customers don't think they're protected when they aren't.
- Suppression of unsubscribes is per-org at Explee? Unclear — verify in P6 whether an unsubscribe from customer A's campaign blocks that person for customer B (good for compliance, surprising for B).

**Warning signs:** A customer's campaign shows fewer sends than leads with no explanation; list names in Explee ending in "(2)".

**Phase to address:** P6 (suppression), with a P1 ownership table for lists.

---

### Pitfall 5: Wallet goes negative because Explee costs land after the fact and the "hard stop" is a balance check

**What goes wrong:**
The requirement is "customer usage must never exceed the wallet". But outreach spend is not a per-request charge Outlead can intercept: Explee sends emails over time within a daily budget, and you only learn the spend from `billing/usage` (per UTC day, split by `project_id`) or campaign/project analytics (`spend_usd`). Each follow-up is another billed email; LinkedIn touches count as emails. A customer with $3 left and a $30/day project budget overspends by up to $27 before your next poll — and the owner has already paid Explee. Explee's outreach is postpaid: `billing/balance` "can be negative if the org is carrying postpaid debt".
Explee's own `monthly-cap` cannot help per customer: its range is 500–1,000,000 USD.

**Why it happens:**
Builders model all usage like a synchronous API call: check balance → call → deduct.

**How to avoid (hold-then-settle):**
- Use a ledger with **holds**. For outreach: at UTC day start (and whenever the budget changes), reserve the tenant's full daily project budget from the wallet. Only enable sending if available balance ≥ daily budget. Settle against actual `spend_usd` from analytics / `billing/usage`, and release the unused hold after the UTC day closes.
- Set the Explee project daily budget = min(customer's chosen budget, available wallet ÷ markup). Recompute and PATCH on every top-up, settlement, and budget edit.
- Poll spend every 10–15 minutes; when available balance falls below one day's budget, PATCH project budget to 0. The worst-case overrun is bounded by the hold, which was already taken.
- Campaign budgets are 1–1000 USD/day (minimum $1), so the minimum workable wallet is about one day of the smallest budget plus markup. Enforce a minimum credit-pack size.
- Treat negative balance as a supported state (refunds/chargebacks, reconciliation drift): negative → all campaigns stopped, no new billable actions, banner to top up.

**Warning signs:** Sum of tenant debits per project ≠ Explee `billing/usage` per project; any tenant ever showing a negative balance without a refund event; Explee `billing/balance` falling faster than wallet debits.

**Phase to address:** P2 (ledger + holds design), P4 (budget sync), P7 (reconciliation job).

---

### Pitfall 6: Race conditions double-spend the wallet (and double-credit top-ups)

**What goes wrong:**
Two concurrent searches both read balance $10, both pass a $8 check, both run → −$6. Paddle retries a `transaction.completed` webhook and the top-up is credited twice. Crediting on the checkout success redirect lets a customer reload the page for free credits.

**How to avoid:**
- Atomic debit/hold in one statement: `UPDATE wallets SET available = available - $1 WHERE tenant_id = $2 AND available >= $1 RETURNING available` (no row = insufficient). Or an append-only ledger with a per-tenant row lock (`SELECT ... FOR UPDATE`). Never read-then-write in application code.
- Every ledger entry carries a unique idempotency key (Paddle `event_id` / transaction id, Explee `task_id`, Outlead request id) with a UNIQUE constraint.
- Credit wallets only from verified Paddle webhooks (signature checked), never from the client redirect.
- Paddle webhooks can arrive out of order; process by `occurred_at` and fetch current state from the Paddle API when in doubt.

**Warning signs:** Duplicate `paddle_event_id` errors in logs (good — the constraint works); balances that don't equal the sum of the ledger.

**Phase to address:** P2. Add a property test: 50 parallel debits against a small balance never go below zero.

---

### Pitfall 7: Data/enrich costs are only known after the call — and Explee's free zone is shared by all tenants

**What goes wrong:**
- People search: 1.0 credit per person after the first 10 + 0.1 per criterion; companies 0.5 + 0.1; people-by-domains 1 credit per person; email enrich 1.5 (basic) / 5 (premium) only when found; phone 15 / 30 only when found. The exact charge depends on how many results come back.
- "First 10 results are free" is a **per-organization** free zone (by plan: free 50/day ... pro 750/day + 25/min). Once any tenant uses it up, "its whole page is billed". If Outlead prices assuming "first 10 free", the owner eats that cost after the free zone runs out.
- "A positive credit balance is required for every request, free results included (an organization at 0 credits gets a 402)". When the owner's Explee data balance hits 0, **every tenant's search fails**.

**How to avoid:**
- Before each call, compute the worst case (`page_size × (rate + 0.1 × criteria)`, or `contacts × preset price`) and place a hold. Settle with the real count (`meta.credits_charged` on async results). find-and-enrich already holds the worst case at Explee ("Worst-case credits are held up front"); mirror it.
- Price every result as billable. Treat Explee's free zone as owner margin, not customer pricing.
- Map Explee 402 / `billing_pause` to "service temporarily unavailable" for the customer, alert the owner, and never debit the customer for it. Don't show "your wallet is empty" when it's the owner's Explee balance that's empty.
- Use `/dedup/*` lists per tenant (tracked in DB) so tenants aren't charged twice for people they already have.

**Warning signs:** Admin margin report shows data spend > data revenue; 402s in logs while tenant wallets are positive.

**Phase to address:** P3 (holds for data), P7 (owner balance alerts).

---

### Pitfall 8: Async jobs orphaned by serverless functions (charges with no results, results with no charge)

**What goes wrong:**
Batch enrich, find-and-enrich, campaign import, and project creation (1–2 min, `creating` → `ready`/`failed`) are async. A Vercel function that submits and then polls in a loop dies at its time limit, on a deploy, or when the user closes the tab. The task finishes at Explee and charges the owner, but Outlead never records the result or the debit. Retrying the POST without an `Idempotency-Key` creates a second import or campaign.

**How to avoid:**
- Persist `{tenant_id, task_id, kind, hold_id, status}` **before** returning to the client. Poll from a scheduled worker (Vercel Cron on Pro, or a queue such as Upstash QStash / Inngest), not from the request.
- Send `Idempotency-Key` on `POST /autogtm/campaigns`, `/campaigns/import`, and suppress-list POSTs (24-hour dedup window per spec). Store the key with the job.
- Project creation is not deduplicated for `no_website` calls; list projects before retrying. Max 5 projects `creating` at once per org (`creation_in_progress` 429) — queue signups.
- Find-and-enrich `failed` or timed-out → "credits released": release the hold too.

**Warning signs:** Tasks in `GET /tasks` that don't exist in Outlead's DB; holds older than 1 hour still open.

**Phase to address:** P1 (job table + worker pattern), P3 and P4 (use it).

---

### Pitfall 9: Autopilot and the review state silently take spending and sending out of Outlead's control

**What goes wrong:**
- With autopilot (Auto-manage campaigns) ON, Explee's agent starts campaigns, splits budgets, and **auto-approves review lists after 12 hours**. `start` and per-campaign budgets return 409. A customer (or Explee's default on new projects) leaving it on means Outlead's budget logic is bypassed.
- `auto_reply_enabled` on the same settings endpoint makes an AI answer leads under the customer's name. If unmanaged, a customer discovers AI replies they never approved.
- Re-aiming drops leads: a real change to `name`, `offer`, `customer_problem`, `target_role`, `target_geography`, `target_company_size`, `positive_criteria`, `negative_criteria`, or `example_clients` drops all uncontacted leads and re-searches. Each change restarts a ~5-minute wait. A running campaign then moves to `review` (`status_reason: re_search_from_outreach`) and **sends nothing until `approve`**. A UI that autosaves each field fires a PATCH per keystroke and keeps resetting the search.
- Imported campaigns (`targeting_editable: false`) return 409 on geography/company size.

**How to avoid:**
- On project creation and on a periodic sweep: `PATCH /autogtm/projects/{id}/autopilot` `{"autopilot_enabled": false}` and verify with GET. Expose auto-reply as an explicit, default-off customer setting.
- Campaign editor: one explicit Save with a diff; warn "Changing targeting will drop N uncontacted leads and pause sending for review". `language` and `schedule` can save freely (they re-aim nothing). Don't send unchanged fields (sending the current value back is not a change, but keep the payload minimal).
- Model every status and `status_reason` in the UI (`review` needs approve; `listening` with `budget_pause`, `billing_pause`, `lead_pool_exhausted`, `sending_completed`, `monthly_cap_reached`; `error`). Push a "needs your approval" notification for `review`.
- Handle 409 by refetching state and showing the reason, not by retrying.

**Warning signs:** Campaigns stuck in `review` for days; support tickets "my campaign stopped sending"; any project with `autopilot_enabled: true`.

**Phase to address:** P4.

---

### Pitfall 10: Subscription lapse doesn't stop sending

**What goes wrong:**
Access is gated on an active subscription, but campaigns run at Explee, not in Outlead's UI. A customer whose $200 subscription goes `past_due` or `canceled` keeps sending (and spending held wallet funds or owner credit). Paddle dunning can keep a subscription `past_due` for days.

**How to avoid:** On `subscription.past_due` / `canceled` / `paused` webhooks: set the tenant's project budgets to 0 and stop campaigns; keep inbox reading available for a grace period so replies aren't lost; resume on `active`. Same switch as the abuse kill switch.

**Phase to address:** P2 (webhook handling) + P4 (budget switch).

---

### Pitfall 11: Refunds and chargebacks after the money is already spent at Explee

**What goes wrong:**
Paddle is the merchant of record and handles refunds. Its refund policy says Paddle "may, at its sole discretion, issue a refund if a request is submitted within 14 days", and its buyer terms give consumers a 14-day right to cancel. A customer tops up $500, sends $500 of emails, then gets a refund or files a chargeback. The owner has paid Explee and lost the revenue.

**How to avoid:**
- State in terms and at checkout that credit packs are consumed on use and that used credits are non-refundable; sell to businesses (collect company name / VAT ID at checkout) so consumer cancellation rights are less likely to apply.
- Handle Paddle `adjustment.*` (refund/chargeback) webhooks: debit the wallet by the refunded amount; if it goes negative, stop campaigns and lock billable actions.
- Release held but unspent credit first (refund what wasn't used).
- Keep markup high enough to absorb a refund rate, Paddle fees (Paddle's standard pricing is about 5% + $0.50 per transaction — verify current rate), and payout fees.

**Phase to address:** P2.

---

### Pitfall 12: Cash-flow gap — owner prepays Explee, Paddle pays monthly

**What goes wrong:**
Paddle help center: "Sellers cannot withdraw their balance on demand since there is a monthly payout schedule"; balances above the threshold convert on the 1st and are paid "by the 15th"; minimum threshold $100. A customer top-up on Dec 2 reaches the owner's account around Jan 15, but Explee must be funded now. Growth makes this worse: more customers = bigger float.

**How to avoid:**
- Budget a float of at least ~45 days of expected Explee spend. Admin dashboard shows "Explee funds needed vs Paddle balance pending".
- Optionally cap new-tenant daily budgets until the float exists.
- Payout methods are wire transfer or Payoneer (USD). Payoneer's Pakistan guidance says wire receiving is for company accounts; individual accounts lack it. Decide sole proprietor vs SECP-registered company early, because it affects Paddle business verification and payout route. Pakistani IT export remittance tax treatment (PSEB registration) — LOW confidence, confirm with a local accountant.
- Explee needs a card for postpaid outreach (`send_status: no_card` today). Pakistani cards often have low international limits; test the card on Explee in P0.

**Phase to address:** P0 (accounts, card, entity), P7 (float dashboard).

---

### Pitfall 13: Cold-email compliance treated as Explee's problem

**What goes wrong:**
Under CAN-SPAM, the company whose product is promoted and anyone who "initiates" or procures the message can be liable; penalties are per email (about $53,088 after the FTC's January 2025 inflation adjustment; a 2026 adjustment may exist — LOW confidence on the exact number). GDPR applies to EU contacts (legitimate interest needs a documented balancing test, notice, and an easy objection path); UK PECR, Canada's CASL, and Germany's UWG are stricter for B2B cold email. Outlead also **stores** personal data (saved lead lists, exports, inbox copies) and so becomes a controller/processor in its own right.

**How to avoid:**
- Terms make the customer the sender and responsible for lawful basis; AUP bans purchased lists and sensitive offers; DPA available to customers; Explee listed as a sub-processor in Outlead's privacy policy.
- Verify in P0 what Explee adds to each email: unsubscribe link/header, physical postal address (CAN-SPAM requires a valid postal address of the sender). If Explee doesn't include the customer's address, collect it at onboarding and put it in the copy brief or ask Explee.
- Honor erasure: subscribe to the `lead.erased` webhook and poll `GET /autogtm/erased-leads` (cursor). Delete or anonymize matching rows in Outlead (saved lists, CSV export history, inbox cache) by `person_id`/`lead_id` — Explee says the person's details "are already gone", so match on stored ids.
- Never let the customer reply to an unsubscribed contact (Explee returns 403; surface it clearly). Expose suppression (P6) as a first-class feature.
- Geo controls: offer to exclude EU/UK/Canada targeting by default or show a compliance notice when chosen.

**Warning signs:** Outlead lacks a DPA or sub-processor list at launch; erased-leads cursor never advanced; exports retained forever.

**Phase to address:** P0 (verify Explee footer/unsubscribe), P6 (suppression, erasure pipeline, legal pages), P8 (legal review).

---

### Pitfall 14: Reselling Explee without written permission, and leaking the Explee brand

**What goes wrong:**
Explee's ToS could not be retrieved (site blocks fetchers; no legal link in llms.txt). Many API terms limit use to "internal business purposes", not resale. Explee's docs do describe agencies with "one project per client", which is a good sign but is not resale or white-label permission. If Explee objects, they can revoke the key with no notice. Separately, the white label leaks: attachment downloads are Explee signed URLs; `domain-suggestions` returns an `order_url` that "opens the app's order form"; error messages reference `explee.com/app-auto-gtm/billing`; replies are "recorded under your organization's owner identity". Customers who discover Explee can buy the same product directly at Explee's price.

**How to avoid:**
- P0: email Explee (or `POST /feedback`) and get written confirmation that white-label resale is allowed, ideally a reseller/partner agreement with notice periods, pricing guarantees, and data-processing terms. This is a go/no-go gate.
- Proxy attachment downloads through Outlead (fetch signed URL server-side, stream to the browser); never return `order_url`; rewrite every Explee error into Outlead copy; strip Explee URLs from all payloads passed to the browser.
- Compete on workflow and support, not on hiding the vendor; assume customers may find out.

**Phase to address:** P0 (permission), P1 (response sanitizing in the client module), P5 (attachment proxy).

---

### Pitfall 15: Noisy neighbor on org-wide rate limits

**What goes wrong:**
All limits are per organization, shared by all tenants: 10,000 requests/hour, 150 concurrent, **4 concurrent heavy reads**, 90s timeout, free zone 25/min, 100 campaign creates/hour, 200 attachment uploads/hour per key, 3 concurrent brief moderation checks (fourth = 429), 20 sender-name saves per 10 minutes, domain lookups limited per hour. Per-tenant polling eats this fast: 100 tenants polling `inbox/changes` every minute = 6,000 requests/hour before anyone searches. Serverless instances can't share an in-memory limiter.

**How to avoid:**
- Webhooks first: register `reply.received` and `hot_lead.received` per project (max 20 webhooks per project). Poll `inbox/changes` only as a slow backstop (every 15–30 min, using the stored cursor).
- Global limiter in a shared store (Postgres advisory locks or Redis/Upstash): token bucket for 10k/h, semaphore for 150 and for heavy reads (spec doesn't list which endpoints are "heavy" — assume search, analytics, leads lists, exports, and confirm with Explee).
- Per-tenant fair-share quota so one tenant's bulk enrich can't starve everyone.
- Honor `Retry-After` on 429/503. Cache analytics (they change slowly) for a few minutes.

**Warning signs:** 429s across unrelated tenants at the same time; heavy-read 429 bursts during dashboard loads.

**Phase to address:** P1 (limiter), P5 (webhooks over polling).

---

### Pitfall 16: Vercel function limits and Hobby-plan terms

**What goes wrong:**
Explee calls can take up to 90s; copy brief PATCHes take "10–30 seconds, up to about 85". Under Fluid compute, Vercel's default function duration is 300s on Hobby and Pro (Pro max 800s), so a single call fits, but a submit-then-poll loop does not, and client-side fetches/proxies may time out first. Vercel's Hobby plan is for non-commercial use, and Hobby cron runs only daily — not enough for spend polling.

**How to avoid:** Deploy on Vercel Pro. Set `maxDuration` explicitly on routes that call slow Explee endpoints. Turn long operations (brief moderation, imports, project creation, batch enrich) into jobs with a status endpoint the UI polls. Abort Explee calls at ~85s so you can return a clean error before 90s.

**Phase to address:** P1.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Thin pass-through proxy (`/api/explee/[...path]`) | Every feature "works" on day one | Cross-tenant IDOR on every endpoint | Never |
| Store only `balance` column, no ledger | Simple | Can't reconcile, can't explain disputes, can't handle refunds | Never — ledger from day one |
| Poll Explee for everything instead of webhooks | No public endpoint / signature work | Burns the shared 10k/h budget | Only before the first 5–10 tenants |
| Manual first-campaign approval by owner | Abuse control without ML | Doesn't scale past ~50 launches/week | MVP; replace with automated scoring later |
| Use Explee spend numbers directly as customer charge (×markup), daily | Simple settlement | Daily lag; needs holds to stay safe | Acceptable if holds bound the overrun |
| One Explee org for all tenants | Only option today | Shared ban, shared limits, shared free zone | Until Explee offers sub-orgs/partner accounts |
| Hard-code Explee prices ($0.04/email, credit rates) in code | Fast | Explee price change silently kills margin | Never — config table + reconciliation alert |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| Explee projects | Attaching to the project id returned by `project_exists` 409 | Treat as conflict; domains are unique per org, so two tenants can't share a domain — support case |
| Explee projects | Creating projects before the org has ever paid | `POST /autogtm/projects` returns 402 `payment_required` until the org has paid once — top up Explee in P0 |
| Explee sender name | Setting it to the customer's company name | Must be a real person's first + last name (`sender_name_rejected`); Starter plan returns 403 `sender_name_not_in_plan`; only applies to new conversations and only on mailboxes whose address fits the name |
| Explee balances | Watching one balance | Two pools: data credits (`/billing/balance`, can go negative) and outreach (`/autogtm/billing`, check `send_status == ok`). Alert on both |
| Explee hot-leads | Using `became_hot_at` as an insert key | Upsert on `person_id` (a lead can come back with a newer `became_hot_at`) |
| Explee inbox | Assuming lead emails are visible | "A contact's email is hidden until they reply" — don't promise campaign lead exports with emails |
| Explee replies | Unlimited replies | Only to leads who replied and aren't unsubscribed (403), max 3 replies per inbound message (429) |
| Explee webhooks | Trusting the payload | Verify signature with the per-webhook secret (store encrypted per project), dedupe on `delivery_id`, map `project_id` → tenant, ignore `test: true` in production logic |
| Explee import | One import per "add leads" click into an existing campaign | Each import creates a NEW campaign; up to 30,000 leads; read `result.skipped` / `deduped` and `…/rows` to show per-lead outcome |
| Explee errors | Showing raw Explee errors | Rewrite: they contain Explee URLs and internal codes |
| Paddle | Crediting wallet on checkout success page | Credit only on verified `transaction.completed` webhook, idempotent on event id |
| Paddle | Small credit packs | Fixed $0.50 fee per transaction; set a minimum pack (e.g. $50–100) |
| Paddle | Ignoring `past_due` | Stop campaigns; don't wait for `canceled` |
| Supabase | Server routes using service-role key and assuming RLS protects data | Service role bypasses RLS; enforce `tenant_id` in every query (or use per-request user JWT clients) |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Per-tenant inbox polling every minute | Org-wide 429s | Webhooks + slow cursor backstop | ~100 tenants |
| Dashboard loading analytics for every campaign live | Heavy-read 429 (4 concurrent) | Cache analytics 5–15 min in Postgres; one project-analytics call returns all campaigns | ~5 simultaneous dashboard users |
| Synchronous brief moderation in the save request | 30–85s spinners, 429 at 4th concurrent save org-wide | Job + status polling; queue per org | 4 tenants editing copy at once |
| Onboarding burst | `creation_in_progress` 429 | Queue project creation, max 5 in flight | 6 signups within ~2 minutes |
| Spend reconciliation fetching full history | Slow cron, timeouts | `billing/usage?days=2` incremental | Months of data |

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Explee key in a `NEXT_PUBLIC_` env var or returned in an error | Full org takeover: send as any tenant, drain balance | Server-only env var; never log request headers; secret scanning in CI |
| No domain-ownership check on onboarding | Impersonation outreach under another company's brand; Explee ban; legal liability | DNS TXT or email-at-domain verification |
| Forwarding browser ids to Explee | Cross-tenant read/write | Tenant-scoped resolver for every id |
| Webhook endpoint without signature check | Forged replies/hot leads, fake erasures | Verify per-webhook secret; reject unknown `project_id` |
| Attachment signed URLs passed to the browser | Brand leak; links shareable for 5 min | Server-side proxy stream |
| Admin pages guarded only by hidden routes | Owner data (all tenants, Explee balance) exposed | Role check server-side |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Campaign silently in `review` after a targeting edit | "It stopped sending" | Banner + email: "New lead list ready — approve to resume" |
| Pricing shown "per lead" while Explee bills per email | Bills higher than expected (follow-ups are separate emails) | Price per email sent; show sequence length × leads estimate |
| Daily budget shown in local time | Confusion at day boundaries | Show UTC day and next reset time (Explee days and monthly caps are UTC) |
| "Insufficient balance" when the owner's Explee balance is empty | Customer tops up, still fails | Distinct "service paused" state; alert owner |
| Autosave on targeting fields | Leads dropped repeatedly, search keeps restarting | Explicit save with impact warning |
| Spend lag (Explee reports minutes later) | Balance "jumps" | Show held vs settled amounts |

## "Looks Done But Isn't" Checklist

- [ ] **Tenant isolation:** every proxied route has a cross-tenant 404 test — verify tenant B can't read/act on tenant A's campaign, person, task, list, attachment
- [ ] **Hot leads / campaigns lists:** always called with the tenant's `project_id` — grep for calls without it
- [ ] **Suppress lists:** always posted with `project_ids` — verify in Explee that no Outlead list has `project_ids: null`
- [ ] **Wallet:** 50 parallel debits never go negative; replayed Paddle webhook credits once
- [ ] **Outreach budget:** a tenant with $X available can never have an Explee project budget above $X ÷ markup; budget recomputed after top-up, settlement, refund
- [ ] **Autopilot:** every tenant project has `autopilot_enabled: false` (sweep job verifies)
- [ ] **Subscription lapse:** `past_due` sets budget 0 within minutes — test with Paddle sandbox
- [ ] **Refund:** a refunded top-up debits the wallet and stops campaigns if negative
- [ ] **Async jobs:** kill the function mid-poll; the worker still records results and settles the hold
- [ ] **Erasure:** a `lead.erased` event removes the person from saved lists and exports
- [ ] **Reconciliation:** daily per-project Outlead debits vs Explee `billing/usage` within tolerance, alert otherwise
- [ ] **White label:** no `explee.com` string in any browser-bound payload or email Outlead controls
- [ ] **Explee account:** paid plan (custom sender name, larger free zone), card on file, `send_status: ok`

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Paddle rejection | HIGH | Appeal by replying to the review email with clarified positioning; switch to fallback MoR; worst case form a foreign entity (e.g. US LLC) to access Stripe |
| Explee org suspended | HIGH | Stop all campaigns, contact Explee with abuse controls evidence, identify and ban tenant; communicate outage to customers; this is why P0 asks for sub-orgs |
| Cross-tenant leak found | HIGH | Disable affected route, audit logs for cross-tenant access, notify affected customers (GDPR breach rules may apply: 72 hours) |
| Wallet negative / overspend | LOW–MEDIUM | Stop campaigns, invoice or deduct from next top-up, fix hold sizing |
| Reconciliation drift | MEDIUM | Re-settle from `billing/usage` per project per day; ledger correction entries, never edits |
| Explee outage | MEDIUM | Status banner, queue writes, serve cached analytics/inbox; nothing to fail over to (single vendor) |
| Explee price change | MEDIUM | Prices in config; update markup; notify customers per terms |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| 1 Paddle approval / AUP | P0, P2 | Written Paddle approval before P2 starts |
| 2 Shared-org ban by abuse | P0, P1, P4, P7 | Domain verification required; kill switch tested; abuse thresholds alert |
| 3 Cross-tenant leaks | P1 (+ every phase) | Cross-tenant test per route passes in CI |
| 4 Suppress list scope | P6 | No list with null `project_ids` |
| 5 After-the-fact spend | P2, P4, P7 | Overrun bounded by hold in a forced test |
| 6 Wallet races | P2 | Parallel debit test, webhook replay test |
| 7 Data cost / free zone / owner 402 | P3, P7 | Margin report ≥ target; 402 shown as service pause |
| 8 Orphaned async jobs | P1, P3, P4 | Kill-mid-poll test |
| 9 Autopilot / review / re-aim | P4 | Sweep job; review notification; edit warning |
| 10 Subscription lapse | P2, P4 | Sandbox `past_due` stops sending |
| 11 Refunds/chargebacks | P2 | Sandbox refund debits wallet |
| 12 Cash-flow / payouts | P0, P7 | Float dashboard; Payoneer/wire set up |
| 13 Compliance / GDPR erasure | P0, P6, P8 | Erasure test; legal pages; Explee footer verified |
| 14 Resale permission / brand leak | P0, P1, P5 | Written Explee permission; no Explee strings to browser |
| 15 Noisy neighbor limits | P1, P5 | Shared limiter; webhooks live |
| 16 Vercel limits | P1 | Pro plan; jobs for >60s ops |

## Sources

- Explee OpenAPI spec (local copy `.planning/reference/explee-openapi.json`, endpoint descriptions for `/me`, `/billing/balance`, `/autogtm/billing*`, `/autogtm/projects`, `/sender-name`, `/monthly-cap`, `/autopilot`, `/mailboxes`, `/hot-leads`, `/erased-leads`, `/webhooks`, `/suppress-list/*`, `/dedup/*`, search and enrich pricing) — HIGH
- Explee workflow guide `.planning/reference/explee-api-guide.md` and https://api.explee.com/public/api/llms.txt (no ToS/legal links found) — HIGH for API behavior, gap for ToS
- Paddle — What am I not allowed to sell: https://www.paddle.com/help/start/intro-to-paddle/what-am-i-not-allowed-to-sell-on-paddle — MEDIUM
- Paddle — AI companies (credit packs as one-time products): https://developer.paddle.com/get-started/how-paddle-works/ai-companies — MEDIUM
- Paddle — When and how do I get paid: https://www.paddle.com/help/manage/get-paid/when-and-how-do-i-get-paid — MEDIUM
- Paddle — Refund policy: https://paddle.com/legal/refund-policy and buyer terms https://www.paddle.com/legal/checkout-buyer-terms-2022 — MEDIUM
- Paddle — Account verification / domain review: https://www.paddle.com/help/start/account-verification/what-is-account-verification ; third-party rejection write-up https://dev.to/pavelbuild/paddle-rejected-my-saas-3-times-heres-what-they-check-that-isnt-in-their-docs-5dnn — LOW
- Payoneer Pakistan wire/account types: https://www.payoneer.com/resources/how-to-use-payoneer/pk-self-onboard/ — LOW
- Vercel function duration limits: https://vercel.com/docs/functions/configuring-functions/duration and https://vercel.com/changelog/higher-defaults-and-limits-for-vercel-functions-running-fluid-compute — MEDIUM
- CAN-SPAM penalty (FTC 2025 inflation adjustment, secondary sources): https://prospeo.io/s/can-spam-penalties-per-email — LOW
- GDPR / PECR / CASL B2B cold-email rules — general domain knowledge, not re-verified this session — LOW/MEDIUM

---
*Pitfalls research for: white-label Explee reseller (lead-gen + AI cold email) on Paddle*
*Researched: 2026-11-30*
