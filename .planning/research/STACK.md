> **Override, 2026-12-01:** the database is **Neon through the Vercel Marketplace**, not Supabase. `DATABASE_URL` is the pooled connection, `DATABASE_URL_UNPOOLED` the direct one (migrations and tests). No CA certificate file. Ignore the Supabase-specific setup below; the PLAN files are current.

# Stack Research

**Domain:** Multi-tenant B2B lead-gen / AI outreach SaaS, built as a white-label front end over the Explee Public API (subscription plus a prepaid usage wallet)
**Researched:** 2026-11-30
**Confidence:** HIGH for versions (read from the npm registry today). MEDIUM-HIGH for choices (checked against official docs). The Paddle policy fit is a MEDIUM risk; see the warning below.

## Stack in one paragraph

Next.js 16.4 (App Router, Node runtime) on Vercel Pro. Supabase is used **only as managed Postgres**, reached through `pg` + Drizzle ORM. Better Auth handles login and stores its tables in our own schema. Paddle Billing covers the $200/mo subscription (overlay checkout) and credit packs (one-time prices). A Paddle-signed webhook writes to a double-entry wallet ledger in Postgres. The Explee API is called from one server-only typed client generated from the OpenAPI spec (`openapi-typescript` + `openapi-fetch`). Async Explee tasks are tracked in a Postgres table: the UI polls while the user waits, and a 1-minute Vercel Cron sweeper finishes the rest. Explee reply/hot-lead webhooks are verified with `node:crypto`. The UI is shadcn/ui + Tailwind 4. No Redis, no queue vendor, no second auth vendor.

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended | Confidence |
|------------|---------|---------|-----------------|------------|
| Next.js | 16.4.6 | App framework (App Router, Route Handlers, Server Actions) | Owner's choice. 16.x renamed `middleware.ts` to **`proxy.ts`**, and it now runs on the **Node runtime by default**, so auth checks in the proxy can use Node libraries. Server Actions plus Route Handlers cover every endpoint, so no separate API server is needed. | HIGH |
| React | 19.3.1 | UI | Ships with Next 16. `useActionState` makes form libraries unnecessary for v1. | HIGH |
| TypeScript | the version `create-next-app@16.4` installs (npm `latest` is 7.0.2) | Types | TS 7 is the native Go compiler and has **no JS compiler API until 7.1**. If you use TS 7, set `experimental.useTypeScriptCli: true` in `next.config.ts`, or `next build` stops at type-check. On 6.x/5.x no flag is needed. | MEDIUM |
| PostgreSQL on Supabase | Postgres 17 (Supabase managed), **Pro plan** for production | Primary DB: tenants, project mapping, wallet ledger, jobs, webhook inbox | Owner's choice. Use it as plain Postgres. Supabase's value-adds (RLS, client-side queries, Supabase Auth) don't fit here: every Explee call must go through our server with tenant checks anyway. Free projects pause when idle and have no backups, so they're unacceptable for a database that holds money. | HIGH |
| Drizzle ORM | drizzle-orm 0.45.4 / drizzle-kit 0.31.11 | Schema, migrations, queries | SQL-first. Wallet debits need `db.transaction()` + `SELECT ... FOR UPDATE`, and job sweeping needs `FOR UPDATE SKIP LOCKED`. Both are first-class in Drizzle. No engine binary, tiny cold start, and Better Auth has a native Drizzle adapter. **Stay on the `latest` tag (0.45.x).** 1.0 is at `rc.6`; upgrade once it is stable. | HIGH |
| `pg` (node-postgres) | 8.23.1 | Postgres driver | Vercel's documented Fluid-compute pattern is a module-scope `pg.Pool` passed to `attachDatabasePool()` from `@vercel/functions`. It doesn't use named prepared statements, so it is safe on Supabase's **transaction pooler (port 6543)**. | HIGH |
| Better Auth | 1.7.29 | Email+password (with verification), Google OAuth, sessions, admin role | The default for new Next.js apps. The Auth.js team handed Auth.js/NextAuth to Better Auth (Sept 2025), and Vercel has since acquired Better Auth. User, session and account tables live in **our** Drizzle schema, so `user.id` can be a real FK from `accounts`, `wallet_ledger` and `explee_projects`. The `admin` plugin covers the owner dashboard role. | HIGH |
| Paddle Billing | `@paddle/paddle-node-sdk` 3.12.0 (server), `@paddle/paddle-js` 1.6.6 (browser) | $200/mo subscription, credit-pack top-ups, customer portal, refunds | Owner's choice (merchant of record, works for a Pakistan-based seller). I checked the SDK tarball: it has `webhooks.unmarshal(rawBody, secret, signature)` (verifies the `paddle-signature` header), `transactions.create`, `subscriptions.createOneTimeCharge` (charges the saved card, so auto top-up needs no checkout), and `customerPortalSessions.create`. | HIGH (API), MEDIUM (policy) |
| Vercel (Pro) | n/a | Hosting, Cron, Fluid compute | Owner's choice. **Pro is required**: Hobby is non-commercial and limits cron to once per day. Pro allows a 1-minute cron with per-minute precision. | HIGH |

### Supporting Libraries

| Library | Version | Purpose | When to Use | Confidence |
|---------|---------|---------|-------------|------------|
| `openapi-typescript` (dev) | 7.13.0 | Generates `explee.d.ts` from `.planning/reference/explee-openapi.json` (OpenAPI 3.1.0, 92 paths, 159 schemas) | Run as an npm script (`gen:explee`). Re-run when Explee changes the spec. Types only, so zero runtime cost. | HIGH (tool), MEDIUM (not test-run on this spec) |
| `openapi-fetch` | 0.17.0 | ~6 KB typed `fetch` wrapper over those types | The single Explee client in `lib/explee.ts` (with `import "server-only"`). Its middleware hook injects `X-API-Key`, an `Idempotency-Key` on creates and imports, logging and 429/503 `Retry-After` handling. | HIGH |
| `@vercel/functions` | 3.12.0 | `attachDatabasePool`, `waitUntil` | DB pool lifecycle. Also `waitUntil` for after-response work, e.g. writing a usage row after returning results. | HIGH |
| `zod` | 4.6.7 | Runtime validation | Every Server Action and Route Handler input, the Paddle `customData` shape, Explee webhook bodies, and `env.ts` (parse `process.env` once, so `@t3-oss/env` isn't needed). | HIGH |
| `tailwindcss` | 4.3.5 | Styling | Brought in by shadcn. CSS-first config, no `tailwind.config.js`. | HIGH |
| `shadcn` (CLI) | 4.23.1 | Copies UI components into `components/ui` | Not a runtime dependency. You own the code, which suits a custom "Outlead" brand. Pick the Radix base unless you have a reason to use Base UI. | HIGH |
| `@tanstack/react-table` | 9.3.1 | Lead, inbox and campaign tables (sort, select, paginate) | **v9 changed the API** (`useTable` + `features`). Many shadcn "data-table" snippets online are still v8. Follow TanStack's `lib-shadcn-base` example, or import from `@tanstack/react-table/legacy`. | MEDIUM |
| `lucide-react` | 1.84.0 | Icons | shadcn default. | HIGH |
| `sonner` | 2.0.8 | Toasts | shadcn's toast component. | HIGH |
| `papaparse` | 5.7.1 | CSV parse (lead import, up to 30k rows, in the browser) and `unparse` (export) | One library for both directions. Parse the import client-side, validate with zod, send JSON to a Server Action. For export, **prefix cells that start with `= + - @` with `'`** (CSV formula injection), because lead data comes from third parties. | HIGH |
| `resend` | 6.41.0 | Transactional email | Better Auth verification and reset emails, low-wallet and "campaign paused for review" alerts. Supabase's built-in SMTP is irrelevant because we don't use Supabase Auth. | HIGH |
| `@sentry/nextjs` | 11.21.0 | Error and performance monitoring | Add it in the billing phase. Silent failures in webhooks and the wallet are the expensive kind. Optional before then. | MEDIUM |

### Development Tools

| Tool | Version | Purpose | Notes |
|------|---------|---------|-------|
| drizzle-kit | 0.31.11 | `generate` / `migrate` | Point it at the **direct or session connection (port 5432)**, not the 6543 transaction pooler, because migrations need session features. Commit the SQL migrations. |
| Vitest | 5.1.2 | Unit tests | Must cover: wallet ledger math (reserve, settle, refund), the tenant-ownership guard, Paddle and Explee signature checks, and the CSV escaper. |
| Playwright | 1.65.1 | E2E | One happy path: signup, Paddle sandbox checkout, top-up, search, enrich, export. |
| Paddle Sandbox + webhook simulator | n/a | Billing without real money | Use separate sandbox and live API keys and webhook secrets in env. Never commit them. |
| A tunnel (e.g. `ngrok` / `cloudflared`) or Vercel preview URLs | n/a | Receive Paddle and Explee webhooks locally | A preview deployment with sandbox keys is the simplest option. |

## Installation

```bash
npx create-next-app@16.4.6 outlead --ts --app --tailwind --eslint --src-dir
cd outlead

# Core runtime
npm install drizzle-orm@0.45.4 pg@8.23.1 @vercel/functions@3.12.0 better-auth@1.7.29 \
  @paddle/paddle-node-sdk@3.12.0 @paddle/paddle-js@1.6.6 openapi-fetch@0.17.0 zod@4.6.7

# UI / features
npx shadcn@4.23.1 init
npm install @tanstack/react-table@9.3.1 papaparse@5.7.1 resend@6.41.0
# lucide-react and sonner arrive via shadcn components

# Dev
npm install -D drizzle-kit@0.31.11 @types/pg openapi-typescript@7.13.0 @types/papaparse \
  vitest@5.1.2 @playwright/test@1.65.1

# Generate the Explee types (package.json script)
#   "gen:explee": "openapi-typescript .planning/reference/explee-openapi.json -o src/lib/explee.d.ts"
```

Env vars (names only, values never committed): `DATABASE_URL` (6543 pooler), `DATABASE_URL_DIRECT` (5432), `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID/SECRET`, `EXPLEE_API_KEY`, `EXPLEE_WEBHOOK_SECRET` (per webhook, store in DB), `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN`, `NEXT_PUBLIC_PADDLE_ENV`, `RESEND_API_KEY`, `CRON_SECRET`.

## How each concern is solved (prescriptive)

### 1. Explee proxy and tenant isolation
- One module, `lib/explee.ts`, `import "server-only"`, created with `createClient<paths>({ baseUrl: "https://api.explee.com" })`. Its middleware adds `X-API-Key` from env. The browser never sees the key or Explee URLs.
- Every customer action goes through `requireTenant()`, which loads the session, checks the subscription is active and loads the customer's `explee_project_id`s. Any `project_id`, `campaign_id` or `person_id` coming from the client is checked against our mapping tables **before** Explee is called. Explee returns 404 for other orgs' ids but not for other *customers'* ids: they all share one org.
- Per-project Explee keys (`key.project_ids`): the public API has no key-management endpoint (the spec only references the dashboard page). Treat our DB ownership check as the only isolation layer.

### 2. Billing: subscription and wallet
- **Subscription**: Paddle.js overlay checkout with `customData: { userId }`. The webhook upserts `subscriptions` from `subscription.created|activated|updated|past_due|paused|canceled`. Access is gated on `status in (active, trialing)` (and `past_due` if you choose a grace period).
- **Top-ups**: credit-pack products with **one-time prices** (e.g. $50/$100/$250), bought through the overlay checkout. Or use `subscriptions.createOneTimeCharge` for one-click and auto top-up against the saved card. Credit the wallet **only on `transaction.completed`**, keyed on Paddle `transaction_id`. Debit on `adjustment.created` (refund or chargeback).
- **Webhook route**: `export const runtime = "nodejs"`. Read `await req.text()` (the raw body is required) and call `paddle.webhooks.unmarshal(body, secret, req.headers.get("paddle-signature"))`. Insert the event into `webhook_events(provider, event_id UNIQUE)` first, so a retry is a no-op. Process it in the same DB transaction.
- **Wallet**: an append-only `wallet_ledger` (bigint **micro-USD**, because the markup produces fractions of a cent), with the balance derived or cached in `wallets` under `FOR UPDATE`. A billable action does: reserve (hold the estimated cost), call Explee, then settle to actual or release. Async jobs keep their hold until the sweeper settles them. This is the "never exceed the wallet" hard stop.
- **Reconciliation**: a daily cron pulls Explee `billing/usage` and `billing/activity` and compares them with ledger debits for the admin view.

### 3. Background work: async Explee tasks and webhooks
- **Async tasks** (batch email enrich, find-and-enrich, campaign import): insert a row into `explee_tasks(task_id, kind, tenant_id, hold_id, status, next_poll_at)` when the task is submitted.
  - **Poll on read**: while the user is on the page, the UI polls our route every 3-5 s, and the route checks Explee when `next_poll_at` has passed.
  - **Sweeper**: Vercel Cron `* * * * *` hits `/api/cron/sweep` (checks `Authorization: Bearer ${CRON_SECRET}`). It claims due rows with `FOR UPDATE SKIP LOCKED`, polls Explee, stores results, and settles the wallet hold.
  - This needs zero new dependencies and keeps billing state in one database.
- **Explee webhooks** (`reply.received`, `hot_lead.received`, `lead.erased`, `meeting.*`): one webhook per customer project, created via `POST /autogtm/webhooks` when the project is created. Store the returned `secret` per webhook row. Verify `X-Explee-Signature: t=<unix>,v1=<hex>` = HMAC-SHA256(secret, `"<t>.<raw body>"`) with `node:crypto` (`timingSafeEqual`, and reject old `t`). Dedupe on `delivery_id`. Explee retries 5xx/408/429 for at least 6 hours. **Webhooks need Explee's Standard plan (403 otherwise).** The account is on the free plan today.
- **Fallback until the plan is upgraded**: the sweeper polls `GET /autogtm/projects/{id}/inbox/changes` (cursor) and the org-wide `GET /autogtm/hot-leads?since=`. That polling costs one request per project per run against the 10k/hour org limit, so polling breaks down at roughly 100+ active projects. Upgrade the Explee plan before that point.
- **When to upgrade to Vercel Workflows** (`workflow` 5.8.0, GA on Vercel; `'use workflow'` / `'use step'` / `sleep`): only when a flow becomes multi-step and must survive deploys, e.g. create campaign, wait for review, notify, auto-approve. Not needed for v1.

### 4. UI
- shadcn/ui components (Button, Input, Dialog, Sheet, Table, Tabs, Badge, Card, Command, Sonner), rebranded with CSS variables. Server Components fetch data. Mutations are Server Actions with `useActionState`. Use a small `usePoll(url, ms)` hook for task and inbox refresh, not TanStack Query.
- Paddle.js loads only on the billing pages (`initializePaddle({ environment, token })`).

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Better Auth | Supabase Auth (`@supabase/ssr` 0.12.7) | If you also wanted Supabase RLS and browser-side Supabase queries. Here all data access is server-side Drizzle, so Supabase Auth only adds a second user table in `auth.*` and cookie-refresh plumbing. |
| Better Auth | Clerk | If you want hosted UI, MFA and orgs with no auth code, and accept per-MAU pricing plus another vendor holding your users. Not worth it for one user per account. |
| Drizzle | Prisma (7.10 stable; 8.0 is in RC) | If the team already knows Prisma. Prisma 7+ dropped the Rust engine, but its row-locking ledger code still ends up in `$queryRaw`, and the 8.0 RC churn is a risk. |
| `pg` + attachDatabasePool | `postgres` (postgres.js 4.2.0) | Fine on a direct or session connection. Through Supabase's transaction pooler it needs `prepare: false`, and pipelining has reported hang and mismatch issues. v4 is also brand new. |
| Supabase (Postgres only) | Neon via Vercel Marketplace | Equivalent for this design (branching per preview is nice). Choose it if you want one bill through Vercel. The schema and driver stay the same. |
| Postgres jobs table + Vercel Cron | Inngest 4.27 / Trigger.dev 4.8 | When you need per-key concurrency and throttling (e.g. strict 4-concurrent heavy reads per tenant), fan-out over thousands of tasks, or a run dashboard. Each is another vendor account and webhook surface. |
| Vercel Cron Jobs (legacy, per-minute on Pro) | Vercel Schedules (`@vercel/schedules`, **beta**) | After Schedules is GA. It replaces Cron Jobs but fires within a 1-15 min jitter window, which is too loose for a 1-minute poller. |
| `openapi-typescript` + `openapi-fetch` | `@hey-api/openapi-ts` 0.99 / Orval 8.50 | If you wanted generated React Query hooks or a full SDK class. We call Explee only from the server, so types plus a thin fetch is enough. Hey-api is still pre-1.0. |
| Paddle one-time credit packs, balance tracked in our DB | Paddle native usage-based billing | It is early access/beta and works as a subscription allowance. It doesn't give a prepaid hard stop. Revisit later. |
| papaparse | Hand-rolled CSV writer | Fine for export only (about 10 lines). The 30k-row import with quoted fields justifies the library, and one library for both directions is simpler. |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `@supabase/supabase-js` for app data, or RLS as the tenant boundary | A second data path. RLS doesn't protect Explee calls, which are the real tenant boundary. Using the service-role key in many places is a leak risk. | Drizzle over `pg`, server-only, with `requireTenant()` |
| NextAuth / Auth.js v5 | In maintenance under the Better Auth team; new projects are told to start with Better Auth. | Better Auth |
| `middleware.ts` / Edge runtime for auth or webhooks | Deprecated in Next 16 (renamed to `proxy.ts`). Edge can't use `pg` or the Paddle SDK, and a parsed body breaks signature checks. | `proxy.ts` (Node) for redirects only. Route Handlers with `runtime = "nodejs"` and `req.text()` for webhooks. |
| Paddle Classic SDKs, or reading a "Paddle" tutorial from before 2024 | Classic is a different API (alerts, `passthrough`, vendor IDs). | Paddle **Billing** (`pri_`/`ctm_`/`sub_`/`txn_` ids, `customData`, `paddle-signature`) |
| Crediting the wallet from the checkout success callback in the browser | It can be spoofed and fires before payment settles. | Credit only on the verified `transaction.completed` webhook |
| Floats or `numeric` math in JS for money | Rounding drift on markup. | bigint micro-USD in the DB, integer math in TS |
| Redis / BullMQ / Upstash in v1 | No long-running worker on Vercel. Adds infrastructure for a queue Postgres already gives us. | Postgres `explee_tasks` + `SKIP LOCKED` + Cron |
| TanStack Query, react-hook-form, next-safe-action, axios, t3-env | Each duplicates something Next 16, React 19, zod or `fetch` already does here. | RSC + Server Actions + `useActionState` + zod + `openapi-fetch` |
| Stripe / Lemon Squeezy | Stripe isn't available to the seller. Lemon Squeezy is Stripe-owned and has the same MoR policy constraints. | Paddle |
| Calling Explee from the browser or Server Components without the guard | It leaks the key or exposes another tenant's data. | Only through the guarded server client |

## Stack Patterns by Variant

**If Paddle rejects the business during domain review (see the warning below):**
- Keep the architecture. Swap only the billing adapter (webhook route plus checkout button) for another MoR that accepts outbound-sales tools (e.g. Polar, or a US LLC + Stripe later).
- So keep all Paddle calls in `lib/billing/*` and have the ledger record a provider-neutral `external_ref`.

**If Explee webhooks stay unavailable (free plan):**
- Run the inbox and hot-lead sync from the 1-minute sweeper. Rate-limit it to stay under ~50% of the 10k/hour org budget, which leaves room for customer searches.
- Because of that rate limit, budget an Explee plan upgrade before scaling to roughly 100 active customers.

**If async task volume grows (thousands of concurrent enrich jobs):**
- Move the poller to Vercel Workflows or Inngest for per-tenant concurrency keys, and keep the Postgres task table as the billing source of truth.

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| next@16.4.6 | react@19.3.x | Installed together by create-next-app. |
| next@16.4.6 | typescript@7.x | Only with `experimental.useTypeScriptCli: true`. Otherwise use TS 6.x/5.x. |
| better-auth@1.7.x | drizzle-orm@0.45.x | Use the Drizzle adapter, `provider: "pg"`. Generate the auth schema with the Better Auth CLI, then migrate with drizzle-kit. Check the adapter's compatibility before moving to Drizzle 1.0. |
| drizzle-orm@0.45.4 | drizzle-kit@0.31.11 | Upgrade them as a pair. Don't mix with 1.0.0-rc packages. |
| drizzle-orm (node-postgres) | Supabase transaction pooler :6543 | OK with `pg` (unnamed statements). drizzle-kit must use :5432. |
| @tanstack/react-table@9 | shadcn data-table docs | The docs may show the v8 API. Use the v9 `useTable` + `features`, or the `/legacy` import. |
| @paddle/paddle-node-sdk@3.12 | Node runtime only | Not for Edge. Signature verification needs the raw body string. |

## RISK WARNING: Paddle acceptable-use fit (feeds PITFALLS / Phase 0)

Paddle's AUP (updated 13 April 2026) prohibits:
- **"Virtual currency or stored value, including but not limited to store credit"**
- **"Mass Marketing Products, including but not limited to SMS marketing"**
- **"Telemarketing"**
- **"resale of any product without a valid reseller certificate"**

Paddle's own developer docs *do* endorse "sell prepaid credits as one-time products and track the balance in your app." Mitigations:
- Call them **non-refundable, non-transferable usage credits** for Outlead software features, never a "wallet" or "balance" with cash value.
- Position Outlead as AI sales software, not a bulk-email service.
- **Get Paddle domain/website approval before building billing.**
- Confirm reseller and white-label terms with Explee in writing.

Seller payouts to Pakistan were not verified (Paddle has a Pakistan billing page). Confirm them during Paddle onboarding.

## Sources

- npm registry `dist-tags` / `latest`, fetched 2026-11-30, for every version above. HIGH.
- `@paddle/paddle-node-sdk@3.12.0` tarball, inspected directly: `webhooks.unmarshal`, `isSignatureValid`, `paddle-signature` header, `subscriptions.createOneTimeCharge` (`/subscriptions/{id}/charge`), `customerPortalSessions`, event names (`transaction.completed`, `adjustment.created`, `subscription.*`). HIGH.
- `.planning/reference/explee-openapi.json`: OpenAPI 3.1.0. Webhook events, `X-Explee-Signature` HMAC scheme, 6-hour retry, Standard-plan requirement, no async-task-completion webhook (tasks must be polled). HIGH.
- https://developer.paddle.com/get-started/how-paddle-works/ai-companies: credit packs as one-time products, balance tracked in app, UBB in early access. HIGH.
- https://paddle.com/support/aup/: prohibited categories (stored value, mass marketing, telemarketing, resale), last updated 13 April 2026. HIGH.
- https://vercel.com/docs/cron-jobs/usage-and-pricing: Hobby daily-only, Pro per-minute; Cron Jobs marked legacy. HIGH.
- https://vercel.com/docs/schedules: Schedules beta, 1-15 min jitter. HIGH.
- https://vercel.com/docs/workflows: `workflow` package, `'use workflow'`/`'use step'`, sleep, no beta label. MEDIUM-HIGH.
- https://vercel.com/kb/guide/efficiently-manage-database-connection-pools-with-fluid-compute: `attachDatabasePool` with `pg`. HIGH.
- https://supabase.com/docs/guides/database/drizzle and the Supabase prepared-statements KB: transaction pooler port 6543, postgres.js needs `prepare: false`. HIGH.
- https://nextjs.org/docs/app/api-reference/config/next-config-js/useTypeScriptCli and https://nextjs.org/docs/app/guides/upgrading/version-16: TS 7 needs the CLI flag; `proxy.ts` on Node runtime. HIGH.
- https://better-auth.com/blog/authjs-joins-better-auth and https://better-auth.com/blog/better-auth-joins-vercel: Auth.js stewardship, Vercel acquisition. HIGH.
- https://tanstack.com/table/latest/docs/framework/react/guide/migrating: v9 API changes, `lib-shadcn-base` example. HIGH.
- Not verified: running `openapi-typescript` against this exact spec (the sandbox blocked `npx`). Do it in Phase 1 setup. Explee per-project key creation via API: not found in the spec.

---
*Stack research for: white-label B2B lead-gen/outreach SaaS over Explee API*
*Researched: 2026-11-30*
