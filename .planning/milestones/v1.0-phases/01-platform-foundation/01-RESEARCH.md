> **Override, 2026-12-01:** the database is **Neon through the Vercel Marketplace**, not Supabase. `DATABASE_URL` is the pooled connection, `DATABASE_URL_UNPOOLED` the direct one (migrations and tests). No CA certificate file. Ignore the Supabase-specific setup below; the PLAN files are current.

# Phase 1: Platform Foundation - Research

**Researched:** 2026-11-30
**Domain:** Next.js 16 + Better Auth 1.7 (email/password) + Drizzle 0.45 on Supabase Postgres + Vercel Cron job queue + idempotent webhook inbox + Resend
**Confidence:** HIGH for library APIs (read from the published 1.7.29 / 0.45.4 tarballs this session). MEDIUM for Supabase TLS details and Resend DNS record names, because those come from dashboards.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
Copied verbatim from 01-CONTEXT.md `## Implementation Decisions`:

**Look & feel**
- **D-01:** Clean, light SaaS style: white backgrounds, generous spacing, data-friendly, in the vein of Linear/Attio light mode. No dark mode in v1.
- **D-02:** The brand accent is emerald/green. It drives the shadcn theme tokens.
- **D-03:** The logged-in app uses a **left sidebar** with Leads, Campaigns, Inbox, Analytics, Billing and Settings. In Phase 1 these items show empty or locked states.
- **D-04:** Logo: Claude creates a simple text wordmark "Outlead" plus a simple emerald icon (SVG). The owner may replace it later.
- **D-05:** The design must not copy Explee's branding, layout or text (project constraint).

**Landing page (public, at `/`)**
- **D-06:** It is a full marketing landing page with these sections: Hero; How it works, in 3 steps: enter domain → AI finds leads and writes emails → replies and meetings; Features grid: lead search & enrichment, AI campaigns, unified inbox & hot leads, analytics; A "Book a demo" section in the slot a pricing section would normally take; FAQ: credits, deliverability, data sources, compliance; Testimonials/logos
- **D-07:** **No prices are shown publicly.** The primary call to action is "Book a demo", with "Sign up" as the secondary one.
- **D-08:** Testimonials/logos use clearly marked placeholders. Never make up reviews, customer names or company logos.
- **D-09:** Claude drafts all landing copy in Outlead's voice and the owner edits it. Avoid unverifiable claims; Explee's database figures may be described generically ("hundreds of millions of B2B contacts") and must not name Explee.
- **D-10:** "Book a demo" is a **contact form** (name, email, company, website, message), with spam protection (honeypot + rate limit). Submissions are emailed via Resend to **business@designkhan.com**.

**Signup & login**
- **D-11:** Signup fields: name, company name, email, password, plus a required checkbox accepting Terms, Privacy and AUP. The acceptance timestamp and policy version are stored.
- **D-12:** Email verification is **required** before any app access. Unverified users see a "check your inbox" screen with a resend option (rate-limited).
- **D-13:** After verification and login, the user lands on the app shell (sidebar) with a clear "Subscribe to unlock Outlead" banner and empty states. The subscribe button itself is wired up in Phase 3, so in Phase 1 it can link to a placeholder.
- **D-14:** Standard security, no 2FA in v1: passwords of at least 8 characters, checked against leaked-password lists (Better Auth `haveIBeenPwned` plugin or equivalent); a temporary lockout or rate limit after repeated failed logins; httpOnly secure session cookies.

**Domain & emails**
- **D-15:** The app domain is **`outlead.designkhan.com`**, a subdomain of the owner's domain. The free Vercel URL is used until DNS is set up.
- **D-16:** Transactional emails come from **`no-reply@outlead.designkhan.com`** via Resend. The owner adds the SPF/DKIM DNS records for the subdomain, which keeps sending reputation separate from designkhan.com.
- **D-17:** Emails are simple and branded: Outlead logo, emerald button and short text. Covers verification, password reset and the demo-request notification.

**Legal pages**
- **D-18:** Claude drafts the Terms of Service, Privacy Policy and Acceptable Use Policy in plain English for a B2B lead-data + AI cold-email SaaS, covering GDPR (EU/UK customers are in scope) and CAN-SPAM. The pages say they should be reviewed by a lawyer before launch.
- **D-19:** The legal operator / footer name is **Design Khan**. The postal address is a **placeholder** (CAN-SPAM requires one before sending), clearly marked TODO.
- **D-20:** The refund policy is that **usage credits are non-refundable once purchased**. The subscription can be cancelled anytime and ends at the end of the billing period.
- **D-21:** The AUP bans: spam and purchased/scraped email lists; illegal or high-risk offers (gambling, adult, crypto schemes, weapons, drugs, deceptive financial offers); impersonation and phishing; and ignoring opt-outs or do-not-contact requests. Violations allow immediate suspension.

### Claude's Discretion
- Exact shade of emerald, typography (a modern sans such as Inter or Geist), icon set (lucide), and the illustrations on the landing page.
- The empty-state design for each locked sidebar section.
- Schema details beyond the roadmap's required tables, and the job-runner and webhook-inbox implementation, following research/ARCHITECTURE.md and STACK.md.

### Deferred Ideas (OUT OF SCOPE)
- Public pricing page: the owner chose "Book a demo" for now and may revisit later.
- 2FA: not in v1.
- Dark mode: not in v1.
- Real testimonials and customer logos: added once real customers agree.
- Lawyer review of the legal drafts and the real postal address: owner action before launch.

(The UI-SPEC `01-UI-SPEC.md` is approved and is the visual/copy contract; the planner must honor it except for the adjustments listed below, which the auth library forces.)
</user_constraints>

## Summary

Every library in the project STACK.md still has the same `latest` version on npm today. I downloaded the Better Auth 1.7.29, drizzle-orm 0.45.4, @vercel/functions 3.12.0, resend 6.41.0 and create-next-app 16.4.6 tarballs and read their source. Better Auth already covers almost all of AUTH-01..04 and D-14 through config:
- `requireEmailVerification`
- `haveIBeenPwned` (fails closed)
- database-backed rate limiting
- `user.additionalFields`, including a **zod `validator`** that can enforce "terms accepted at version X" on the server without a custom hook
- `revokeSessionsOnPasswordReset`
- `autoSignInAfterVerification`

The planner needs to know four things about Better Auth up front:
1. **Rate limiting only runs on HTTP requests through `/api/auth/*`.** It lives in the router's `onRequest`. Auth forms must call the Better Auth **client** (`authClient.signUp.email(...)`). A Server Action that calls `auth.api.*` skips rate limiting entirely.
2. **`requireEmailVerification: true` means unverified users never have a session.** Sign-up returns `token: null`, so the `/verify-email` screen works logged out. This changes three small details in the approved UI-SPEC (see "UI-SPEC adjustments").
3. **Duplicate-email sign-up returns a fake success** (email-enumeration protection), so the UI-SPEC copy "An account with this email already exists" can never appear.
4. **The `@better-auth/cli` package is deprecated.** Generate the schema with `npx auth@1.7.29 generate`.

Two notes on scaffolding:
- create-next-app 16.4.6 pins `typescript: "^5"`, which resolves to 5.9.3. That settles the open TS 7 question in STACK.md: no `useTypeScriptCli` flag is needed.
- The `server-only` package **throws** outside the `react-server` condition. Keep it out of `src/lib/auth.ts` and `src/db/index.ts`, because the auth CLI and Vitest load those files. Put it in `src/server/*` and alias it to `empty.js` in Vitest.

The backend foundation is plain SQL:
- A `jobs` table claimed with one `UPDATE ... WHERE id IN (SELECT ... FOR UPDATE SKIP LOCKED) RETURNING` statement plus a time lease (`locked_until`). Vercel's docs say cron delivery can be **duplicated or missed** and is never retried. The lease and SKIP LOCKED together cover both cases.
- A `webhook_events` table with `UNIQUE(provider, event_id)`, written with `INSERT ... ON CONFLICT DO NOTHING RETURNING`. The raw body is stored as `text` and a processing job is enqueued in the same transaction.
- Money is `bigint` micro-USD with `CHECK (held_micros >= 0)` and `CHECK (balance_micros - held_micros >= 0)`.
- Demo-form rate limiting is one atomic `INSERT ... ON CONFLICT DO UPDATE ... RETURNING count` on a small counters table. No Redis.

**Primary recommendation:**
- Run auth through Better Auth's HTTP handler with the client SDK and database rate-limit storage.
- Run everything else as Server Actions and Route Handlers over one module-scope `pg.Pool` on the Supabase transaction pooler (6543).
- Run migrations with drizzle-kit over the **session pooler (5432 on the pooler host)**, because Supabase's direct host is IPv6-only and Windows home networks often lack IPv6.
- Test against a local Docker `postgres:17`. Docker Desktop is installed, but its daemon isn't running.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Sign-up / login / reset / verify (AUTH-01..04) | API / Backend (Better Auth handler `/api/auth/*`) | Browser (client SDK forms) | Rate limits, HIBP, origin/CSRF checks and token handling only run inside the handler |
| Terms acceptance + version (COMP-03) | API / Backend (Better Auth `additionalFields` validator) | Database (NOT NULL columns) | The client checkbox is UX only. The server rejects a missing or wrong version |
| Route protection `/app/*` | Frontend Server (DAL `requireUser()` in each page) | Proxy (`proxy.ts`, optimistic cookie check) | Next.js docs: the proxy is optimistic only, and layouts don't re-render on navigation |
| Logout | Browser (`authClient.signOut()`) | API (session row deleted) | |
| Legal pages, landing page | Frontend Server (static RSC) | CDN | No data, so pre-rendered |
| Demo contact form | API / Backend (Server Action) | Database (rate-limit counter), Resend | Honeypot, zod validation, rate limit and email all run on the server |
| Transactional email | API / Backend (`sendEmail()`) | Resend | Key stays server-side |
| Job queue | Database (`jobs`, SKIP LOCKED) | API (cron route) | Concurrency safety belongs to the DB, not app code |
| Cron tick | API (`/api/cron/tick`, CRON_SECRET) | Vercel Cron | |
| Webhook inbox | API (`/api/webhooks/[provider]`) | Database (`webhook_events` UNIQUE) | Idempotency is enforced by a unique constraint |
| Ledger non-negative | Database (CHECK constraints) | — | Must hold across concurrent serverless instances |

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| AUTH-01 | User can sign up with email and password | Better Auth `emailAndPassword` + `additionalFields` (company, termsVersion, termsAcceptedAt), `minPasswordLength: 8`, `haveIBeenPwned`, DB rate limit (Patterns 1-2) |
| AUTH-02 | User receives email verification after signup | `requireEmailVerification` + `sendOnSignUp` + `sendVerificationEmail` via Resend; `expiresIn: 86400` (24 h per UI-SPEC); `autoSignInAfterVerification`; error redirect `?error=TOKEN_EXPIRED` (Pattern 2, 7) |
| AUTH-03 | User can reset password via email link | `sendResetPassword`, `resetPasswordTokenExpiresIn: 3600`, `revokeSessionsOnPasswordReset: true`, client `requestPasswordReset` + `resetPassword`; bad token redirects `?error=INVALID_TOKEN` (Pattern 2) |
| AUTH-04 | Session persists across refresh; logout from any page | DB sessions, httpOnly cookie, `session.expiresIn`/`updateAge` rolling; DAL `getSession()` per page; `authClient.signOut()` in the sidebar user menu (Pattern 3) |
| COMP-03 | Terms, Privacy, AUP pages; signup requires accepting them | Static legal routes + `POLICY_VERSION` constant shared by the pages and the server-side `validator: z.literal(POLICY_VERSION)` on `termsVersion` (Pattern 2) |

Roadmap success criteria 3-4 (no requirement ID, but they gate the phase): schema tables with a non-negative CHECK (Pattern 4), the cron/jobs no-double-run guarantee (Pattern 5), and the exactly-once webhook store (Pattern 6).
</phase_requirements>

## Project Constraints (from CLAUDE.md)

`./.claude/CLAUDE.md` is generated from PROJECT.md and STACK.md. These are the directives the plan must follow:
- Next.js (TypeScript, App Router) + Postgres (Supabase) on Vercel. Supabase is used **only as Postgres** via Drizzle + `pg`. No `@supabase/supabase-js` for app data and no RLS as the tenant boundary.
- Better Auth, not Supabase Auth, NextAuth or Clerk.
- `proxy.ts` (Node), not `middleware.ts`. Webhooks use Route Handlers with `runtime = "nodejs"` and `req.text()`.
- Money is bigint micro-USD with integer math. No floats or `numeric` math in JS.
- No Redis/BullMQ/Upstash, TanStack Query, react-hook-form, next-safe-action, axios or t3-env. Use RSC + Server Actions + `useActionState` + zod.
- Secrets go only in env vars and are never committed (`.gitignore` already excludes `.env*`).
- The Explee key stays server-only. It's not used in this phase.
- GSD workflow: edits go through GSD commands (the executor runs under `/gsd-execute-phase`).

## Standard Stack

### Core (versions checked against the npm registry 2026-11-30)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| next | 16.4.6 | App Router, proxy.ts, Route Handlers, Server Actions | Owner's choice [VERIFIED: npm registry] |
| typescript | 5.9.3 (via create-next-app `"^5"`) | Types | create-next-app 16.4.6 dist contains `typescript:"^5"` [VERIFIED: create-next-app@16.4.6 tarball]. No TS 7 flag needed |
| better-auth | 1.7.29 | Email/password, verification, reset, sessions, rate limit, HIBP | Peer deps accept `drizzle-orm "^0.45.2 \|\| >=1.0.0-rc.1 <2.0.0"`, `next "^14.0.0 \|\| ^15.0.0 \|\| ^16.0.0"`, `pg "^8.0.0"`, `vitest "... \|\| ^5.0.0"` [VERIFIED: better-auth@1.7.29 package.json] |
| auth (CLI) | 1.7.29 | `npx auth@1.7.29 generate` schema generator | `@better-auth/cli` is marked "Package no longer supported" on npm. The Better Auth docs use `npx auth@latest generate` [CITED: better-auth.com/docs/concepts/cli] |
| drizzle-orm / drizzle-kit | 0.45.4 / 0.31.11 | Schema, migrations, `check()`, `.for("update",{skipLocked:true})`, `.enableRLS()` | [VERIFIED: drizzle-orm@0.45.4 pg-core d.ts] |
| pg / @types/pg | 8.23.1 | Driver, safe on the transaction pooler (unnamed statements) | [VERIFIED: npm registry] |
| @vercel/functions | 3.12.0 | `attachDatabasePool`, `waitUntil`, `ipAddress` | Root export includes `attachDatabasePool` and `waitUntil` [VERIFIED: tarball index.d.ts] |
| resend | 6.41.0 | Email | `emails.send(payload, { idempotencyKey })` returns `{ data, error }` and **does not throw** [VERIFIED: tarball index.d.mts] |
| zod | 4.6.7 | Validation (forms, env, Better Auth field validators) | Better Auth itself depends on `zod ^4.5.4` [VERIFIED] |
| tailwindcss / shadcn CLI | 4.3.5 / 4.23.1 | UI | Per UI-SPEC [VERIFIED: npm registry] |
| server-only | 0.0.1 | Marker that throws in client bundles | Exports `"react-server": "./empty.js", "default": "./index.js"`. index.js throws [VERIFIED: tarball] |

### Dev / test
| Library | Version | Purpose |
|---------|---------|---------|
| vitest | 5.1.2 | Unit + DB integration tests |
| @playwright/test | 1.65.1 | E2E (signup → verify → app → logout → reset) |
| Docker image `postgres:17` | — | Local/CI test database (matches Supabase Postgres 17 per STACK.md) |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Docker Postgres for tests | PGlite (in-process WASM) | Single connection, so it **cannot** prove SKIP LOCKED under parallel claims. Rejected for the job tests |
| Docker Postgres | A second (free) Supabase "outlead-dev" project | No Docker needed and it tests the real pooler, but it's slower, needs the network and a free project pauses when idle. Good fallback, and recommended anyway for **preview deployments** |
| Own Postgres counter for the demo form | Better Auth's `rateLimit` table | Better Auth's limiter only covers its own endpoints. Our 15-line counter is simpler than a custom plugin |
| `testcontainers` 12.2.2 | plain `docker run` + `TEST_DATABASE_URL` | Testcontainers adds a dependency. One long-lived container is enough here |
| Better Auth `admin` plugin now | Add it in Phase 5 | Adds `role/banned/...` columns and requires `customSyntheticUser` for enumeration-safe sign-up. Not needed in Phase 1, so **defer** |
| `dotenv` | Node 24 built-in `process.loadEnvFile()` | No dependency. Use it in `drizzle.config.ts` and the Vitest setup |

**Installation (after `npx create-next-app@16.4.6 . --ts --app --tailwind --eslint --src-dir --use-npm`):**
```bash
npm install better-auth@1.7.29 drizzle-orm@0.45.4 pg@8.23.1 @vercel/functions@3.12.0 resend@6.41.0 zod@4.6.7 server-only@0.0.1
npm install -D drizzle-kit@0.31.11 @types/pg vitest@5.1.2 @playwright/test@1.65.1
npx shadcn@4.23.1 init -b radix -y      # then: npx shadcn@4.23.1 add button input label checkbox textarea card alert badge accordion sheet sidebar dropdown-menu avatar separator sonner
npx auth@1.7.29 generate --config src/lib/auth.ts --output src/db/auth-schema.ts --yes
```
Notes:
- The create-next-app flag list includes `--agents-md` and `--react-compiler`. Leave both at their defaults unless the planner decides otherwise.
- shadcn's `init` has no documented base-color flag. UI-SPEC overrides every token anyway. If needed, run `npx shadcn@4.23.1 migrate base-color --to zinc --yes` [CITED: ui.shadcn.com/docs/cli].

## Package Legitimacy Audit

Run with `gsd-tools query package-legitimacy check --ecosystem npm ...` on 2026-11-30. None of these packages has a `postinstall` script (`npm view <pkg> scripts.postinstall` returned empty for next, better-auth, drizzle-orm, pg, resend, shadcn and auth).

| Package | Registry | Latest published | Downloads/wk | Source Repo | Verdict | Disposition |
|---------|----------|------------------|-------------|-------------|---------|-------------|
| next | npm | 2026-11-09 | 82.8M | github.com/vercel/next.js | SUS (too-new) | Approved: the "too-new" flag is about the latest *version's* age. Pin exactly |
| better-auth | npm | 2026-11-28 | 19.0M | github.com/better-auth/better-auth | SUS (too-new) | Approved, pin 1.7.29 |
| auth (Better Auth CLI) | npm | 2026-11-28 | — | github.com/better-auth/better-auth | SUS (too-new) | Approved: official per Better Auth docs. Run with `npx auth@1.7.29` (not installed) |
| drizzle-orm | npm | 2026-10-08 | 45.3M | github.com/drizzle-team/drizzle-orm | OK | Approved |
| drizzle-kit | npm | 2026-09-21 | 38.0M | github.com/drizzle-team/drizzle-orm | OK | Approved |
| pg | npm | 2026-09-30 | 96.9M | github.com/brianc/node-postgres | OK | Approved |
| @types/pg | npm | — | — | DefinitelyTyped | OK | Approved |
| @vercel/functions | npm | 2026-11-27 | 12.3M | vercel | SUS (too-new) | Approved, pin 3.12.0 |
| resend | npm | 2026-11-27 | 16.0M | resend | SUS (too-new) | Approved, pin 6.41.0 |
| zod | npm | 2026-10-12 | 433.7M | colinhacks/zod | OK | Approved |
| vitest | npm | 2026-11-25 | 177.7M | vitest-dev/vitest | SUS (too-new) | Approved, pin 5.1.2 |
| @playwright/test | npm | 2026-11-13 | 130.5M | microsoft/playwright | SUS (too-new) | Approved, pin 1.65.1 |
| shadcn | npm | — | — | shadcn-ui/ui | SUS (too-new) | Approved: CLI only, run via `npx shadcn@4.23.1` |
| server-only | npm | — | — | none in package.json (React's marker package; homepage reactjs.org) | SUS (no-repository) | Approved: referenced by the Next.js auth guide ("React's server-only package") |

**Packages removed due to [SLOP] verdict:** none.
**Packages flagged [SUS]:** next, better-auth, auth, @vercel/functions, resend, vitest, @playwright/test, shadcn (all "too-new" latest version, with very high download counts and official repos), and server-only (no repository field). **Planner:** add one `checkpoint:human-verify` before the first `npm install`, confirming the exact pinned versions above, rather than one checkpoint per package.

## Architecture Patterns

### System Architecture Diagram

```
Browser ──(auth forms: authClient.*)──▶ /api/auth/[...all] ──▶ Better Auth
   │                                        │  rate limit (DB) → origin check → HIBP (signup/reset)
   │                                        ├─▶ Postgres: user / session / auth_account / verification / rate_limit
   │                                        └─▶ sendEmail() ──▶ Resend ──▶ inbox (verify / reset link)
   │                                                     link → /api/auth/verify-email?token&callbackURL=/verify-email/result
   │
   ├──(GET /app/*)──▶ proxy.ts: session cookie present? ──no──▶ 302 /login?next=
   │                        │yes
   │                        ▼
   │                  page RSC → requireUser() (DAL: auth.api.getSession, DB) ──none──▶ /login?reason=expired
   │                        ▼
   │                  app shell + subscribe banner (no data in Phase 1)
   │
   ├──(demo form Server Action)──▶ zod + honeypot ──▶ request_counters (atomic upsert) ──▶ Resend → business@designkhan.com
   │
Vercel Cron (* * * * *) ──GET /api/cron/tick (Bearer CRON_SECRET)──▶ claimJobs(): UPDATE…WHERE id IN (SELECT…FOR UPDATE SKIP LOCKED) RETURNING
                                                                   └─▶ run handler → done | retry(run_at+backoff) | dead; prune counters
Provider ──POST /api/webhooks/[provider] (raw body)──▶ verify signature ──▶ tx{ INSERT webhook_events ON CONFLICT DO NOTHING RETURNING id;
                                                                                if new: INSERT jobs(kind='webhook.process') } ──▶ 200
```

### Recommended Project Structure
```
src/
├── app/
│   ├── (marketing)/            # layout (header/footer), page.tsx (landing), terms/, privacy/, acceptable-use/
│   ├── (auth)/                 # layout (centered card), login/, signup/, verify-email/, verify-email/result/, forgot-password/, reset-password/
│   ├── app/                    # URL /app/*: layout (sidebar), page.tsx → redirect('/app/leads'), leads/ campaigns/ inbox/ analytics/ billing/ settings/
│   ├── api/auth/[...all]/route.ts
│   ├── api/cron/tick/route.ts
│   ├── api/webhooks/[provider]/route.ts
│   ├── icon.svg  not-found.tsx  error.tsx
├── components/ui/              # shadcn output
├── components/{brand,marketing,auth,app-shell}/
├── content/legal/              # terms.tsx privacy.tsx acceptable-use.tsx version.ts (POLICY_VERSION)
├── db/                         # index.ts (pool+drizzle), auth-schema.ts (GENERATED), app-schema.ts, schema.ts (re-exports both)
├── lib/                        # auth.ts (NO server-only), auth-client.ts, html.ts (escape), utils.ts (shadcn cn)
├── server/                     # 'server-only': session.ts (DAL), email/, jobs/, webhooks/, rate-limit.ts, demo-action.ts
├── env.ts                      # zod-parsed process.env
└── proxy.ts
drizzle/                        # generated SQL migrations (committed)
test/                           # vitest integration (DB), e2e/ (playwright)
vercel.json  drizzle.config.ts  vitest.config.ts  playwright.config.ts
```

### Pattern 1: DB pool + Drizzle on the Supabase transaction pooler
```ts
// src/db/index.ts — no 'server-only' here (the auth CLI imports this through auth.ts)
import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

const pool = new Pool({ connectionString: process.env.DATABASE_URL, idleTimeoutMillis: 5_000, max: 10 });
attachDatabasePool(pool);                       // Vercel KB: short idle timeout, never max=1
export const db = drizzle({ client: pool, schema });
export { pool };
```
- Vercel guidance: "Use a relatively short idle timeout (e.g., 5 seconds)", "Avoid max pool size of 1" [CITED: vercel.com/kb/guide/efficiently-manage-database-connection-pools-with-fluid-compute].
- Supabase: transaction mode on port 6543 is meant for serverless and "doesn't support prepared statements" [CITED: supabase.com/docs/guides/database/connecting-to-postgres]. Never call Drizzle `.prepare("name")`.

### Pattern 2: Better Auth config (covers AUTH-01..03, COMP-03, D-14)
```ts
// src/lib/auth.ts — keep free of 'server-only' (npx auth generate loads it)
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { haveIBeenPwned } from "better-auth/plugins";
import { waitUntil } from "@vercel/functions";
import { z } from "zod";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { POLICY_VERSION } from "@/content/legal/version";
import { sendEmail, verifyEmailMessage, resetEmailMessage } from "@/lib/email"; // email helpers must also avoid 'server-only'

export const auth = betterAuth({
  appName: "Outlead",
  baseURL: process.env.BETTER_AUTH_URL,           // falls back to BETTER_AUTH_URL env automatically if omitted
  database: drizzleAdapter(db, { provider: "pg", schema, transaction: true }), // transaction default is false
  advanced: {
    database: { generateId: "uuid" },             // uuid PKs so app tables can FK user.id
    backgroundTasks: { handler: waitUntil },      // email sends run after the response (removes timing side channel)
  },
  account: { modelName: "auth_account" },         // avoid confusion with our tenant table `accounts`
  user: {
    additionalFields: {
      company:         { type: "string", required: true, input: true,  validator: { input: z.string().trim().min(1).max(200) } },
      termsVersion:    { type: "string", required: true, input: true,  validator: { input: z.literal(POLICY_VERSION) } },
      termsAcceptedAt: { type: "date",   required: true, input: false, defaultValue: () => new Date() },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: 60 * 60,         // 1 h (UI-SPEC copy)
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => sendEmail(resetEmailMessage(user, url)),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,                           // unverified login attempt re-sends (still rate-limited)
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,                      // 24 h (UI-SPEC copy); library default is 3600
    sendVerificationEmail: async ({ user, url }) => sendEmail(verifyEmailMessage(user, url)),
  },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 }, // rolling 30 days (discretion; default 7d)
  rateLimit: {
    enabled: process.env.AUTH_RATE_LIMIT !== "off", // default is production-only; "off" only in local e2e
    storage: "database",                          // memory is per serverless instance = useless on Vercel
    customRules: {
      "/sign-in/email": { window: 15 * 60, max: 10 },
      "/sign-up/email": { window: 60 * 60, max: 10 },
      "/send-verification-email": { window: 60 * 60, max: 5 },
      "/request-password-reset": { window: 60 * 60, max: 5 },
    },
  },
  disabledPaths: ["/update-user", "/change-email", "/delete-user"], // nothing uses them in Phase 1; Settings is read-only
  plugins: [
    haveIBeenPwned({
      customPasswordCompromisedMessage: "This password has appeared in a known data breach. Please choose a different one.",
      enabled: process.env.HIBP !== "off",        // tests only
    }),
    nextCookies(),                                // must be LAST
  ],
});
```
What I checked in the 1.7.29 source:
- **Field validator, input:false and required.** `parseInputData` runs `field.validator.input["~standard"].validate(...)` and throws `VALIDATION_ERROR` on issues. For `input: false` with a `defaultValue`, it ignores the client value and uses the default. It throws `MISSING_FIELD` for a missing `required` field on create. Unknown body keys are ignored [VERIFIED: better-auth@1.7.29 dist/db/schema.mjs lines 65-112].
- **The validator must be synchronous.** An async result throws `ASYNC_VALIDATION_NOT_SUPPORTED` [VERIFIED: same file, line 88].
- **Default special rate limits:** `path.startsWith("/sign-in") || path.startsWith("/sign-up") || path.startsWith("/change-password") || path.startsWith("/change-email")` → `window: 10, max: 3`. `path === "/request-password-reset" || path === "/send-verification-email" || path.startsWith("/forget-password") ...` → `window: 60, max: 3`. `customRules` override these [VERIFIED: dist/api/rate-limiter/index.mjs lines 305-319, 263-278].
- **The rate limit runs only in the HTTP router's `onRequest`** (`dist/api/index.mjs` line 175: `const rateLimitResponse = await onRequestRateLimit(currentRequest, ctx);`). Direct `auth.api.*` calls skip it [VERIFIED].
- **The rate-limit key is IP + path** (`createRateLimitKey(ip ?? NO_TRUSTED_IP_KEY, path)`). The default IP header is `["x-forwarded-for"]`. In dev/test it falls back to `127.0.0.1`. The 429 body is `{"message":"Too many requests. Please try again later."}` with an `X-Retry-After` header [VERIFIED: rate-limiter index.mjs + @better-auth/core src/utils/ip.ts].
- **Vercel overwrites `x-forwarded-for`** and doesn't forward client-supplied IPs, so the default IP header is trustworthy on Vercel [CITED: vercel.com/docs/headers/request-headers].
- **HIBP checks these paths by default:** `["/sign-up/email","/change-password","/reset-password",...]`. It sends only the first 5 SHA-1 hex characters with `Add-Padding: true`. On any HIBP failure it **throws 500** ("Failed to check password. Please try again later."), so sign-up fails closed while HIBP is down. The error code is `PASSWORD_COMPROMISED` [VERIFIED: dist/plugins/haveibeenpwned/index.mjs].
- **Email sends:** sign-up sends the verification email through `queueAfterTransactionHook` + `runInBackgroundOrAwait`. A send error is **logged, not thrown**, which matches UI-SPEC: "Signup still creates the account" [VERIFIED: dist/api/routes/sign-up.mjs lines 247-261].
- **Link formats:**
  - Verify: `${baseURL}/verify-email?token=…&callbackURL=…`. On error it redirects to `callbackURL?error=<CODE>`, where CODE is `TOKEN_EXPIRED`, `INVALID_TOKEN` or `USER_NOT_FOUND` [VERIFIED: dist/api/routes/email-verification.mjs lines 167-181, 277].
  - Reset: `${baseURL}/reset-password/${token}?callbackURL=…`. A bad or expired token redirects with `error: "INVALID_TOKEN"` [VERIFIED: dist/api/routes/password.mjs lines 86-132].
- **Error codes** (verbatim from `@better-auth/core` src/error/codes.ts lines 26-39): `INVALID_EMAIL_OR_PASSWORD: "Invalid email or password"`, `INVALID_TOKEN: "Invalid token"`, `TOKEN_EXPIRED: "Token expired"`, `EMAIL_NOT_VERIFIED: "Email not verified"`, `PASSWORD_TOO_SHORT: "Password too short"`, `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "User already exists. Use another email."` [VERIFIED].

**Client mapping (auth forms are client components):**
```ts
// src/lib/auth-client.ts
import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";
import type { auth } from "./auth";
export const authClient = createAuthClient({ plugins: [inferAdditionalFields<typeof auth>()] });

// signup submit
const { error } = await authClient.signUp.email({
  name, email, password, company, termsVersion: POLICY_VERSION,   // send only when the checkbox is ticked
  callbackURL: "/verify-email/result",
});
// error?.status === 429 → "Too many failed attempts…" ; error?.code === "PASSWORD_COMPROMISED" → breached copy
// success → router.push(`/verify-email?email=${encodeURIComponent(email)}`)
// login: error?.code === "EMAIL_NOT_VERIFIED" (403) → router.push(`/verify-email?email=…`); "INVALID_EMAIL_OR_PASSWORD" → "Incorrect email or password."
// forgot: authClient.requestPasswordReset({ email, redirectTo: "/reset-password" }) → always show neutral "sent" state
// reset page: ?token=… → authClient.resetPassword({ newPassword, token }); ?error=INVALID_TOKEN → expired state
// resend: authClient.sendVerificationEmail({ email, callbackURL: "/verify-email/result" })
// logout: await authClient.signOut(); router.push("/login"); toast("You're logged out.")
```
The error object shape (`error.code`, `error.status`) is [ASSUMED] from Better Auth's better-fetch client. Check the first form against a real response.

### Pattern 3: Route protection (proxy = optimistic, DAL = real)
```ts
// src/proxy.ts — cookie presence only; import nothing server-only, no DB
import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
export function proxy(req: NextRequest) {
  if (!getSessionCookie(req)) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
}
export const config = { matcher: ["/app/:path*"] };

// src/server/session.ts
import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionCookie } from "better-auth/cookies";
import { auth } from "@/lib/auth";

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));
export async function requireUser() {
  const s = await getSession();
  if (!s) redirect(getSessionCookie(await headers()) ? "/login?reason=expired" : "/login");
  return s.user; // emailVerified is guaranteed by requireEmailVerification
}
```
- `getSessionCookie` "only checks for the existence of a session cookie; it does not validate it" [CITED: better-auth.com/docs/integrations/next]. The cookie names it checks are `better-auth.session_token`, optionally with the `__Secure-` prefix [VERIFIED: dist/cookies/index.mjs lines 264-273].
- Next.js: "since Proxy runs on every route … only read the session from the cookie" and "be cautious when doing checks in Layouts as these don't re-render on navigation" [CITED: nextjs.org/docs/app/guides/authentication].
- Proxy "defaults to using the Node.js runtime", and setting `runtime` in proxy "will throw an error" [CITED: nextjs.org/docs/app/api-reference/file-conventions/proxy].

**Rule:** every `/app/*` `page.tsx` and every Server Action calls `requireUser()`. The layout may *read* the user (sidebar name/email) but isn't the security boundary. `/login` and `/signup` redirect a logged-in user to `/app` **in the page using `getSession()`**, never in the proxy (see Pitfall 3).

### Pattern 4: App schema (tenancy, ledger, price book, jobs, webhooks, counters)
```ts
// src/db/app-schema.ts
import { sql } from "drizzle-orm";
import { pgTable, uuid, text, timestamp, bigint, bigserial, integer, jsonb, check, primaryKey, unique, index } from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

const micros = (name: string) => bigint(name, { mode: "number" }); // exact up to 9e15 micro-USD (~$9B)
const ts = (name: string) => timestamp(name, { withTimezone: true });

export const accounts = pgTable("accounts", {                       // tenant anchor; 1 user = 1 account in v1
  id: uuid("id").primaryKey().defaultRandom(),
  ownerUserId: uuid("owner_user_id").notNull().unique().references(() => user.id, { onDelete: "restrict" }),
  status: text("status").notNull().default("active"),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [check("accounts_status_chk", sql`${t.status} in ('active','suspended')`)]).enableRLS();

export const expleeProjects = pgTable("explee_projects", {         // tenancy map (filled in Phase 4)
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").notNull().references(() => accounts.id),
  expleeProjectId: integer("explee_project_id").unique(),          // null until Explee returns it
  domain: text("domain").notNull().unique(),
  status: text("status").notNull().default("creating"),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [check("explee_projects_status_chk", sql`${t.status} in ('creating','ready','failed','suspended')`),
           index("explee_projects_account_idx").on(t.accountId)]).enableRLS();

export const wallets = pgTable("wallets", {
  accountId: uuid("account_id").primaryKey().references(() => accounts.id),
  balanceMicros: micros("balance_micros").notNull().default(0),
  heldMicros: micros("held_micros").notNull().default(0),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [check("wallets_held_nonneg", sql`${t.heldMicros} >= 0`),
           check("wallets_available_nonneg", sql`${t.balanceMicros} - ${t.heldMicros} >= 0`)]).enableRLS();

export const walletLedger = pgTable("wallet_ledger", {             // append-only
  id: bigserial("id", { mode: "number" }).primaryKey(),
  accountId: uuid("account_id").notNull().references(() => accounts.id),
  entryType: text("entry_type").notNull(),
  amountMicros: micros("amount_micros").notNull(),                   // signed
  idempotencyKey: text("idempotency_key").notNull().unique(),
  refType: text("ref_type"), refId: text("ref_id"), createdBy: text("created_by"),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [check("wallet_ledger_type_chk", sql`${t.entryType} in ('topup','capture','refund','chargeback','adjustment','promo')`),
           check("wallet_ledger_nonzero", sql`${t.amountMicros} <> 0`),
           index("wallet_ledger_account_idx").on(t.accountId, t.createdAt)]).enableRLS();

export const priceBook = pgTable("price_book", {
  action: text("action").notNull(),
  effectiveFrom: ts("effective_from").notNull(),
  expleeUnitCostMicros: micros("explee_unit_cost_micros").notNull(),
  markupBps: integer("markup_bps").notNull(),
  customerUnitPriceMicros: micros("customer_unit_price_micros").notNull(),
}, (t) => [primaryKey({ columns: [t.action, t.effectiveFrom] }),
           check("price_book_nonneg", sql`${t.expleeUnitCostMicros} >= 0 and ${t.markupBps} >= 0 and ${t.customerUnitPriceMicros} >= 0`)]).enableRLS();

export const jobs = pgTable("jobs", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  kind: text("kind").notNull(),
  payload: jsonb("payload").notNull().default({}),
  status: text("status").notNull().default("queued"),
  runAt: ts("run_at").notNull().defaultNow(),
  lockedUntil: ts("locked_until"),
  attempts: integer("attempts").notNull().default(0),
  maxAttempts: integer("max_attempts").notNull().default(5),
  lastError: text("last_error"),
  dedupeKey: text("dedupe_key").unique(),                           // NULLs never conflict
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [check("jobs_status_chk", sql`${t.status} in ('queued','running','done','dead')`),
           index("jobs_due_idx").on(t.status, t.runAt)]).enableRLS();

export const webhookEvents = pgTable("webhook_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  provider: text("provider").notNull(),
  eventId: text("event_id").notNull(),
  rawBody: text("raw_body").notNull(),                              // text, not jsonb: keep exact bytes for re-verification
  receivedAt: ts("received_at").notNull().defaultNow(),
  processedAt: ts("processed_at"),
  error: text("error"),
}, (t) => [unique("webhook_events_provider_event_uq").on(t.provider, t.eventId)]).enableRLS();

export const requestCounters = pgTable("request_counters", {       // app rate limits (demo form)
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  expiresAt: ts("expires_at").notNull(),
}).enableRLS();
```
- `check(name, sql)` and the array-returning extra-config form exist in 0.45.4: `extraConfig?: (self) => PgTableExtraConfigValue[]`, `export declare function check(name: string, value: SQL): CheckBuilder;`, `enableRLS: () => ...` [VERIFIED: drizzle-orm@0.45.4 pg-core/table.d.ts:12-25, checks.d.ts:18].
- **Why `.enableRLS()` with no policies:** Supabase exposes the `public` schema through its Data API. With RLS on and no policies, the `anon`/`authenticated` roles get nothing, while our `postgres` table-owner connection is unaffected. Belt-and-braces alongside disabling the Data API (owner action). [ASSUMED: owner-bypass is standard Postgres behavior; confirm in the Supabase security advisor after migrating.]
- **Append-only ledger:** add a custom migration (`npx drizzle-kit generate --custom --name ledger_append_only`) with a `BEFORE UPDATE OR DELETE ON wallet_ledger` trigger that raises. That's 6 lines of SQL and protects money from code bugs (discretion; recommended).
- The tenant `accounts` row (plus a `wallets` row at 0) is created in `databaseHooks.user.create.after` with `onConflictDoNothing()`. `requireAccount()` in the DAL repeats the same idempotent insert when the select returns nothing, so a failed hook can't strand a user.
- **Integer type for `explee_project_id`** follows ARCHITECTURE.md (`exProjectId: number`) [ASSUMED].

### Pattern 5: Job runner (no double-run under parallel ticks)
```ts
// src/server/jobs/queue.ts
import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { jobs } from "@/db/schema";

export async function enqueue(kind: string, payload: unknown, o: { runAt?: Date; dedupeKey?: string } = {}, tx: any = db) {
  await tx.insert(jobs).values({ kind, payload, runAt: o.runAt, dedupeKey: o.dedupeKey }).onConflictDoNothing({ target: jobs.dedupeKey });
}

// One statement = one transaction on the pooler. The lease makes claimed rows invisible to later ticks;
// SKIP LOCKED makes rows locked by an in-flight concurrent claim invisible right now.
export async function claimJobs(limit = 10, leaseSec = 300) {
  const r = await db.execute(sql`
    update jobs set status = 'running', locked_until = now() + make_interval(secs => ${leaseSec}),
                    attempts = attempts + 1, updated_at = now()
    where id in (
      select id from jobs
      where (status = 'queued' and run_at <= now()) or (status = 'running' and locked_until < now())
      order by run_at
      limit ${limit}
      for update skip locked)
    returning id, kind, payload, attempts, max_attempts`);
  return r.rows as { id: number; kind: string; payload: unknown; attempts: number; max_attempts: number }[];
}
// after the handler: success → status='done', locked_until=null
// failure → attempts >= max_attempts ? 'dead' : status='queued', run_at = now() + least(2^attempts, 60) minutes, last_error
```
```ts
// src/app/api/cron/tick/route.ts
export const dynamic = "force-dynamic";
export const maxDuration = 60;                    // lease (300 s) > maxDuration → a live claim is never re-claimed
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${process.env.CRON_SECRET}`))
    return new Response("Unauthorized", { status: 401 });
  const stopAt = Date.now() + 45_000;
  let ran = 0;
  while (Date.now() < stopAt) {
    const batch = await claimJobs(10);
    if (!batch.length) break;
    for (const j of batch) { await runJob(j); ran++; }   // runJob catches and records errors per job
  }
  await pruneRequestCounters();                         // delete expired counter rows
  return Response.json({ ran });
}
```
`vercel.json`: `{ "crons": [{ "path": "/api/cron/tick", "schedule": "* * * * *" }] }`

What the sources say:
- **Postgres:** "With SKIP LOCKED, any selected rows that cannot be immediately locked are skipped … can be used to avoid lock contention with multiple consumers accessing a queue-like table" [CITED: postgresql.org/docs/17/sql-select.html].
- **Vercel cron delivery:**
  - Vercel sends `Authorization: Bearer <CRON_SECRET>`.
  - "Vercel will not retry an invocation if a cron job fails."
  - Delivery "can also occasionally invoke the same scheduled run more than once", and a run can be missed.
  - "Cron jobs run only on production deployments."
  - "Cron jobs do not follow redirects."
  - Add `export const dynamic = 'force-dynamic'`.
  - Pro allows per-minute schedules [CITED: vercel.com/docs/cron-jobs/manage-cron-jobs].
- **Handler contract:** at-least-once. A lease that expires after a crash re-runs the job, so every handler must be idempotent. Phase 1 handlers:
  - `webhook.process`: marks `processed_at`. Phase 2 dispatches per provider.
  - an optional `noop` for tests.

### Pattern 6: Webhook inbox (exactly-once store)
```ts
// src/app/api/webhooks/[provider]/route.ts
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const adapter = webhookProviders()[provider];            // Phase 1: only 'test' when WEBHOOK_TEST_SECRET is set
  if (!adapter) return new Response("Not found", { status: 404 });
  const raw = await req.text();                             // raw body BEFORE any parsing
  const v = adapter.verify(raw, req.headers);               // → { eventId } | null
  if (!v) return new Response("Invalid signature", { status: 401 });
  const isNew = await storeWebhookEvent(provider, v.eventId, raw);
  return Response.json({ received: true, duplicate: !isNew }); // 200 for duplicates too, so the sender stops retrying
}

// src/server/webhooks/store.ts
export async function storeWebhookEvent(provider: string, eventId: string, rawBody: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(webhookEvents).values({ provider, eventId, rawBody })
      .onConflictDoNothing({ target: [webhookEvents.provider, webhookEvents.eventId] })
      .returning({ id: webhookEvents.id });
    if (row) await enqueue("webhook.process", { id: row.id }, { dedupeKey: `webhook:${row.id}` }, tx);
    return !!row;
  });
}

// src/server/webhooks/hmac.ts — Explee's scheme, reused in Phase 2; also the Phase 1 'test' provider
import { createHmac, timingSafeEqual } from "node:crypto";
export function verifyTimestampedHmac(header: string | null, raw: string, secret: string, toleranceSec = 300) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => { const i = p.indexOf("="); return [p.slice(0, i), p.slice(i + 1)]; }));
  const t = Number(parts.t);
  if (!parts.t || !Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const expected = createHmac("sha256", secret).update(`${parts.t}.${raw}`).digest();
  const given = Buffer.from(parts.v1 ?? "", "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
```
- Explee's spec says: "Each request carries `X-Explee-Signature: t=<unix>,v1=<hex>`: HMAC-SHA256 with this secret over `\"<t>.<raw body>\"`" [VERIFIED: .planning/reference/explee-openapi.json, `CreatedWebhook.secret` description].
- The Phase 1 `test` provider uses header `x-outlead-signature` in the same format, with the event id taken from the verified JSON body's `id`.
- The endpoint returns 404 for every provider when `WEBHOOK_TEST_SECRET` is unset, i.e. in production.

### Pattern 7: Email (Resend) + demo form
```ts
// src/lib/email.ts  (no 'server-only' because auth.ts imports it; never import from client code)
import { Resend } from "resend";
let client: Resend | undefined;
export async function sendEmail(m: { to: string; subject: string; html: string; text: string; replyTo?: string }) {
  if (process.env.MAIL_SINK === "file" && process.env.VERCEL_ENV !== "production") return writeToMailDir(m); // e2e only
  client ??= new Resend(process.env.RESEND_API_KEY);     // lazy: missing key must not crash module load (CLI/tests)
  const { error } = await client.emails.send({ from: process.env.EMAIL_FROM!, ...m });
  if (error) throw new Error(`Email send failed: ${error.name}`);   // Resend returns errors, it does not throw
}
```
Demo Server Action (`src/server/demo-action.ts`, `"use server"`) runs in this order:
1. zod parse of FormData, using the UI-SPEC limits (message ≤ 2000, website accepted with or without `https://`).
2. If the honeypot field is filled, return `{ ok: true }` and send nothing.
3. `hit("demo:ip:" + ip, 5, 600)` and `hit("demo:all", 100, 86400)`. Over the limit returns the UI-SPEC "Too many requests…" copy.
4. `sendEmail({ to: DEMO_INBOX, replyTo: email, ... })` with every user value HTML-escaped.
5. On a throw, return the UI-SPEC server-failure copy and keep the entered values.

IP comes from `(await headers()).get("x-forwarded-for")`, which Vercel overwrites.
```ts
// src/server/rate-limit.ts — atomic fixed window, one statement
export async function hit(key: string, max: number, windowSec: number) {
  const r = await db.execute(sql`
    insert into request_counters (key, count, expires_at) values (${key}, 1, now() + make_interval(secs => ${windowSec}))
    on conflict (key) do update set
      count = case when request_counters.expires_at <= now() then 1 else request_counters.count + 1 end,
      expires_at = case when request_counters.expires_at <= now() then excluded.expires_at else request_counters.expires_at end
    returning count`);
  return (r.rows[0] as { count: number }).count <= max;
}
```

### Pattern 8: Migrations
```ts
// drizzle.config.ts
import { defineConfig } from "drizzle-kit";
try { process.loadEnvFile(".env.local"); } catch {}       // Node ≥20.12 built-in; no dotenv
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL_DIRECT! }, // Supabase SESSION pooler :5432 (IPv4) — not 6543
});
```
The flow:
1. `npx auth@1.7.29 generate ...` regenerates `src/db/auth-schema.ts` after any auth config change that touches the schema.
2. `npx drizzle-kit generate` writes the SQL.
3. Review and commit the SQL.
4. `npx drizzle-kit migrate` applies it.

Run migrations **from the dev machine or CI, never in the Vercel build**, so a preview build can't migrate production.

Supabase connection types:
- "Direct connections are on IPv6, or on IPv4 if the project has the IPv4 add-on."
- The shared pooler is IPv4-only.
- Session mode is the alternative "when you connect from an IPv4-only network".
- Pooled usernames are `postgres.[PROJECT-REF]` [CITED: supabase.com/docs/guides/database/connecting-to-postgres].

### Anti-Patterns to Avoid
- **Auth Server Actions calling `auth.api.signInEmail`:** this skips Better Auth's rate limiter (D-14). Use the client SDK.
- **`/login` → `/app` redirect in the proxy based on cookie presence:** this loops with an expired cookie (Pitfall 3).
- **Auth check only in `app/app/layout.tsx`:** layouts don't re-run on client navigation, and Server Actions bypass them.
- **`import "server-only"` in `src/lib/auth.ts` / `src/db/index.ts` / `src/lib/email.ts`:** it breaks `npx auth generate` and Vitest.
- **`jsonb` for the raw webhook body:** jsonb re-orders keys and drops whitespace, which breaks re-verification.
- **Session-level Postgres features on the 6543 pooler** (`LISTEN/NOTIFY`, `SET` without `LOCAL`, `pg_advisory_lock`): use only transaction-scoped equivalents.
- **Enabling Better Auth `crossSubDomainCookies`:** it would share the session cookie with designkhan.com. Leave cookies host-only.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Password hashing, sessions, verify/reset tokens | Custom JWT/cookie auth | Better Auth (scrypt, DB sessions, signed tokens) | Token expiry, enumeration-safe responses and constant-time paths are already handled |
| Leaked-password check | Calling the HIBP range API yourself | `haveIBeenPwned()` plugin | k-anonymity + padding, fails closed |
| Login throttling | In-memory counters | Better Auth `rateLimit.storage: "database"` | Memory resets per serverless instance |
| Queue | Redis/BullMQ | Postgres `jobs` + SKIP LOCKED + lease | One DB, transactional enqueue with the webhook insert |
| Webhook dedupe | "SELECT then INSERT" | `UNIQUE(provider,event_id)` + `ON CONFLICT DO NOTHING RETURNING` | Race-free |
| Non-negative balance | App-level `if (balance >= x)` | DB `CHECK` constraints | Races across instances |
| Cookie-name parsing in the proxy | Reading cookie names yourself | `getSessionCookie()` from `better-auth/cookies` | Handles the `__Secure-` prefix |
| Signature compare | `===` on hex strings | `crypto.timingSafeEqual` on Buffers | Timing side channel |

**Key insight:** Better Auth and Postgres constraints already give the guarantees this phase must prove. The executor's job is configuration and SQL, not new mechanisms. The only custom security code is about 15 lines of HMAC verify plus the counter upsert.

## UI-SPEC adjustments forced by the auth library (planner must apply; owner may want to see)

1. **`/verify-email` works logged out.** With `requireEmailVerification`, there's no session before verification. The page reads `?email=` and its resend button calls `authClient.sendVerificationEmail({ email })`. Replace the "Log out" link with "Back to log in", and make "Wrong email? Sign up again" a plain link to `/signup` (there's nothing to log out of).
2. **"Email already used" copy can't be shown.** Sign-up with an existing email returns the same success response (`shouldReturnGenericDuplicateResponse` when `requireEmailVerification` [VERIFIED: sign-up.mjs line 155]), so the user lands on `/verify-email` either way. That is correct security behavior (no account enumeration). An optional `onExistingUserSignUp` email ("someone tried to sign up with your address, log in or reset") is **deferred** unless the owner wants it.
3. **"Unverified user hits /app → /verify-email" becomes moot.** An unverified user can't log in: login returns 403 `EMAIL_NOT_VERIFIED`, and with `sendOnSignIn: true` a new link goes out. The login form then routes to `/verify-email?email=…`.
4. **Verify result route:** `callbackURL` is `/verify-email/result`. With no `error` param, the user is verified and auto-signed-in, so redirect to `/app` and show the "Email verified. Welcome to Outlead." toast. With `?error=TOKEN_EXPIRED|INVALID_TOKEN|USER_NOT_FOUND`, show the UI-SPEC "This link has expired" state.

## Common Pitfalls

### Pitfall 1: Rate limits silently off
**What goes wrong:** Auth is implemented as Server Actions that call `auth.api.*`, so brute force is unthrottled.
**Why:** `onRequestRateLimit` runs only in the router's `onRequest`.
**How to avoid:** Use client SDK forms. Add a Vitest/Playwright check that the 11th `/api/auth/sign-in/email` POST within 15 min returns 429.
**Warning sign:** No `rate_limit` rows appear in the DB after login attempts.

### Pitfall 2: `server-only` crashes tooling
**What goes wrong:** `npx auth generate` or Vitest throws "This module cannot be imported from a Client Component module."
**How to avoid:** Keep `server-only` out of auth.ts, db/index.ts and lib/email.ts. In `vitest.config.ts`, set `resolve.alias: { "server-only": <path to node_modules/server-only/empty.js>, "@": <src> }`.

### Pitfall 3: Redirect loop with an expired cookie
**What goes wrong:** The proxy sends cookie holders from `/login` to `/app`, then the DAL finds no session and sends them back to `/login`, forever.
**How to avoid:** The proxy only handles `/app/*` when there's no cookie. Do logged-in redirects away from `/login` and `/signup` in those pages using the real `getSession()`.

### Pitfall 4: Open redirect via `?next=`
**How to avoid:** After login, accept `next` only if it starts with `/` and not `//`. Otherwise use `/app`.

### Pitfall 5: Rate limits break local E2E
**What goes wrong:** Playwright runs `next start` (production mode, so rate limiting is on), many sign-ups come from one IP, and the run hits 429.
**How to avoid:** Set `AUTH_RATE_LIMIT=off` and `HIBP=off` only in the Playwright `webServer.env`. Keep one dedicated test with limits on.

### Pitfall 6: Supabase Data API exposes `public` tables
**What goes wrong:** Supabase auto-exposes `public` via its REST API. Tables without RLS are flagged by the security advisor and are readable by anyone holding the anon key.
**How to avoid:** The owner disables the Data API (or removes `public` from the exposed schemas). In addition, call `.enableRLS()` on every app table and enable RLS on the Better Auth tables in a custom migration (`alter table "user" enable row level security;` etc.). [ASSUMED: exact dashboard location; confirm in Supabase settings.]

### Pitfall 7: Wrong port for migrations, or IPv6
**What goes wrong:** drizzle-kit on 6543 fails on session features. The direct host `db.<ref>.supabase.co` is IPv6-only, and Windows home ISPs often lack IPv6, so it times out.
**How to avoid:** Set `DATABASE_URL_DIRECT` to the **session pooler** string (`postgres.<ref>@aws-N-<region>.pooler.supabase.com:5432`).

### Pitfall 8: TLS errors from `pg` against Supabase
**What goes wrong:** `sslmode=require` in the URL can make recent `pg` versions verify the full chain and fail with `SELF_SIGNED_CERT_IN_CHAIN`.
**How to avoid:** Download the Supabase CA cert (Database settings) and pass `ssl: { ca }`. Don't disable verification in production. [ASSUMED: verify on the first real connection; this is a common report, not confirmed this session.]

### Pitfall 9: Resend sandbox
**What goes wrong:** Until `outlead.designkhan.com` is verified in Resend, real sign-ups get no verification email.
**How to avoid:** Owner DNS work is a hard dependency for the deploy checkpoint. Use `MAIL_SINK=file` locally. Resend-hosted test domains only deliver to the account owner [ASSUMED].

### Pitfall 10: Preview deployments vs. production data and origins
**What goes wrong:**
- Previews sharing the production `DATABASE_URL` write test users into production.
- The Better Auth origin check fails because `BETTER_AUTH_URL` doesn't match the preview host.
- Cron doesn't run on previews at all.

**How to avoid:**
- Give Preview its own env set: a dev Supabase project and `BETTER_AUTH_URL` unset.
- Build `baseURL` from `BETTER_AUTH_URL ?? https://${VERCEL_BRANCH_URL ?? VERCEL_URL}`.
- Add both preview hosts to `trustedOrigins`.
- Test cron by calling the route by hand with the Bearer header.

### Pitfall 11: Region latency
**What goes wrong:** Vercel functions default to a US-East region. A Supabase project in another region adds roughly 100-200 ms to every query, which hurts auth pages.
**How to avoid:** Create Supabase in the AWS region that matches the Vercel function region (for example us-east-1 ↔ iad1), or set the Vercel function region to match. [ASSUMED: default region; check the project settings.]

### Pitfall 12: HIBP outage blocks sign-up
**What goes wrong:** The plugin throws 500 when the HIBP API errors.
**How to avoid:** Accept it (fail closed is safer) and map it to the generic "Something went wrong…" copy. Don't silently skip.

### Pitfall 13: Windows shell differences
**What goes wrong:** `FOO=1 npm run x` doesn't work in PowerShell or cmd. CRLF line endings churn generated files.
**How to avoid:** Put env in `.env.local` / `.env.test` and Playwright `webServer.env`. Add `.gitattributes` with `* text=auto eol=lf`.

### Pitfall 14: Policy version drift
**What goes wrong:** The legal pages show one version while the signup validator expects another.
**How to avoid:** Use one `POLICY_VERSION` constant (e.g. `"2026-11-30"`) imported by the legal pages' meta line, the signup form and the Better Auth validator. Re-accepting after a version bump is out of scope for Phase 1. Note it for later.

## Code Examples
The patterns above are the code examples. Two more fragments:

```ts
// HTML escape for email templates (5 replacements; user values only)
export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
```
```ts
// Ledger CHECK test (Vitest, real Postgres) — proves success criterion 3
await expect(db.execute(sql`update wallets set held_micros = balance_micros + 1 where account_id = ${id}`))
  .rejects.toMatchObject({ code: "23514" });   // check_violation
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `middleware.ts` (Edge default) | `proxy.ts`, Node runtime by default, no `runtime` option | Next.js 16.0.0 | Don't create middleware.ts [CITED: Next proxy docs version history] |
| `npx @better-auth/cli generate` | `npx auth@latest generate` | Before 1.7 (old package deprecated) | Old tutorials point to a dead package |
| Better Auth `forgetPassword` | `requestPasswordReset` (`/request-password-reset`) | 1.x | Use the current client method name |
| Rate-limit custom storage `get/set` | `consume(key, rule)` atomic | 1.7 | Only matters if writing custom storage (we don't) |
| `pgTable(..., t => ({...}))` object extra config | array form `t => [check(), index()]` | Drizzle 0.36+ | The object form is deprecated overloads |

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | everything | ✓ | v24.22.3 | — |
| npm | install | ✓ | 11.19.1 | — |
| git | commits | ✓ | 2.50.1.windows.1 | — |
| Vercel CLI | deploy/env | ✓ | 65.5.0 | Dashboard |
| Docker CLI | test Postgres | ✓ (CLI 29.9.3) | **daemon not running** | Owner starts Docker Desktop; or use a free Supabase "outlead-dev" project as `TEST_DATABASE_URL` (job-concurrency test still works over the pooler) |
| psql | ad-hoc SQL | ✗ | — | Supabase SQL editor, or `node -e` with pg |
| Supabase CLI | not needed | ✗ | — | Not required (Supabase used as plain Postgres) |
| Vercel Pro / Supabase Pro accounts | deploy, 1-min cron | owner (GATE-04) | — | Blocks the deploy checkpoint only |
| Resend account + verified domain | real emails | owner | — | `MAIL_SINK=file` for local/e2e |

**Missing with no fallback (blocks only the final deploy task):** Vercel Pro project, Supabase Pro project, Resend domain verification, DNS records.
**Missing with fallback:** Docker daemon (start Docker Desktop, or use the Supabase dev project); psql (not needed).

## Owner Manual Actions (put these in a `checkpoint:human-action` task before deploy)

1. **Vercel:** Pro team + project linked to the repo. Add domain `outlead.designkhan.com` and create the DNS record Vercel shows (usually a CNAME at `outlead`). Keep Deployment Protection on Preview.
2. **Supabase:** Pro project for production, in a region matching Vercel functions. Optionally a free project for dev/preview.
   - Copy the **Transaction pooler (6543)** URL into `DATABASE_URL`.
   - Copy the **Session pooler (5432)** URL into `DATABASE_URL_DIRECT`.
   - Disable the Data API (or un-expose `public`).
   - Download the CA cert if TLS verification needs it.
3. **Resend:** create an account and add the domain `outlead.designkhan.com`.
   - Copy the generated SPF (TXT/MX on the `send`-style return-path host) and DKIM (TXT) records exactly into designkhan.com's DNS. If the DNS host is Cloudflare, turn off proxying on any CNAME.
   - Add DMARC: TXT `_dmarc.outlead.designkhan.com` = `v=DMARC1; p=none;` [ASSUMED standard value].
   - Wait for verification (often about 15 min, up to 72 h [CITED: resend.com/docs/add-a-domain]).
   - Create a **sending-only** API key restricted to that domain.
4. **Env vars** (Vercel: separate Production and Preview values; local: `.env.local`, never committed):

   | Var | Notes |
   |-----|-------|
   | `DATABASE_URL` | 6543 transaction pooler |
   | `DATABASE_URL_DIRECT` | 5432 session pooler, local/CI only |
   | `BETTER_AUTH_SECRET` | `openssl rand -base64 32`; different per environment |
   | `BETTER_AUTH_URL` | `https://outlead.designkhan.com`, or the vercel.app prod URL until DNS is ready; unset on Preview |
   | `RESEND_API_KEY` | |
   | `EMAIL_FROM` | `Outlead <no-reply@outlead.designkhan.com>` |
   | `DEMO_INBOX` | `business@designkhan.com` |
   | `CRON_SECRET` | ≥16 letters and digits, no spaces (Vercel requirement) |
   | `WEBHOOK_TEST_SECRET` | dev/preview only, never Production |

5. **Local:** start Docker Desktop, then run `docker run -d --name outlead-pg -e POSTGRES_PASSWORD=postgres -p 54329:5432 postgres:17`.
6. **Before launch:** the real postal address and the lawyer review (already deferred).

## Testing Approach

`workflow.nyquist_validation` is `false`, so there's no formal Validation Architecture section. The orchestrator asked for a test approach, so here it is.

- **Vitest 5.1.2, `environment: "node"`, `fileParallelism: false` for DB suites.** A `globalSetup` runs `migrate(drizzle(pool), { migrationsFolder: "drizzle" })` (from `drizzle-orm/node-postgres/migrator`) against `TEST_DATABASE_URL`, then truncates app tables between files. Aliases: `server-only` → `empty.js`, `@` → `src`. Tests:
  - **Jobs:** insert 50 jobs; run `Promise.all([claimJobs(50), claimJobs(50)])` on separate pool connections; assert the two results don't overlap and together cover all 50. Also check that an expired lease is re-claimed and a live lease isn't. (Success criterion 4a.)
  - **Webhooks:** call the route's `POST` with the same signed body 3× (including concurrently via `Promise.all`); assert 1 `webhook_events` row and 1 `jobs` row, and all responses 200. Also: bad signature → 401, stale `t` → 401, unknown provider → 404. (Success criterion 4b.)
  - **Ledger:** CHECK violations return `23514`; a duplicate `idempotency_key` returns `23505`; if the append-only trigger is added, UPDATE/DELETE on `wallet_ledger` raises. (Success criterion 3.)
  - **Counter limiter:** the 6th hit in the window returns false, and 20 concurrent hits produce exactly `max` allowed.
  - **HMAC:** valid, tampered body, wrong secret and wrong length.
  - **Auth server rules:** use Better Auth's `testUtils` plugin (`better-auth/plugins`, "Prefer including it in a test-only auth instance" [VERIFIED: dist/plugins/test-utils/index.d.mts]) or call `auth.handler(new Request(...))`. Check: sign-up without `termsVersion` → 400; wrong version → 400; password of 7 chars → 400; sign-up via the handler 11× → 429.
- **Playwright 1.65.1:** `webServer: { command: "npm run build && npm run start", env: { MAIL_SINK: "file", AUTH_RATE_LIMIT: "off", HIBP: "off", DATABASE_URL: <test db>, BETTER_AUTH_URL: "http://localhost:3000" } }`. Flows:
  - Sign-up blocked with the box unticked.
  - Sign-up, read the newest mail file, open the verify link, land on `/app/leads` with the banner, reload and still be logged in, log out, `/app` redirects to `/login`.
  - Forgot password, mail file, reset, log in with the new password; the old session is revoked.
  - Legal pages render with the version line.
  - Demo form: the honeypot shows success and writes no mail file; a valid submit writes 1 mail file with `replyTo`.
- **Manual (deploy checkpoint):** a real verification email arrives from `no-reply@outlead.designkhan.com` and passes SPF/DKIM (Gmail "Show original"); the Vercel Cron tab shows a 200 for `/api/cron/tick` each minute; 375 px visual checks from UI-SPEC.
- **Commands:** `npx vitest run` (quick), `npx vitest run && npx playwright test` (full).

## Security Domain (ASVS L1, `security_enforcement: true`)

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Better Auth scrypt, min 8 / max 128, HIBP, DB rate limit (sign-in 10/15 min/IP), enumeration-safe sign-up and reset |
| V3 Session Management | yes | DB sessions, httpOnly + Secure (prod) cookies, host-only cookie, rolling expiry, revoke on password reset, server-side logout |
| V4 Access Control | yes | DAL `requireUser()` in every page and action; the proxy is optimistic only; cron Bearer secret; webhook signature |
| V5 Input Validation | yes | zod for the demo form; Better Auth field validators; HTML-escape in emails; raw-body verify before parse |
| V6 Cryptography | yes | `node:crypto` HMAC-SHA256 + `timingSafeEqual`; no hand-rolled hashing |
| V7 Errors/Logging | yes | Generic user copy; never log passwords, tokens or full email bodies |
| V13 API | yes | Better Auth origin/CSRF checks; Next Server Actions origin check; 404 for unknown webhook providers |

### Known Threat Patterns
| Pattern | STRIDE | Mitigation |
|---------|--------|------------|
| Credential stuffing / brute force | Spoofing | DB rate limit + HIBP (and later 2FA, which is deferred) |
| Account enumeration | Info disclosure | Generic sign-up/reset responses; 500 ms floor on resend (built in) |
| Webhook forgery/replay | Tampering | HMAC + timestamp tolerance + UNIQUE(provider,event_id) |
| Cron endpoint abuse | Elevation | Bearer `CRON_SECRET`, constant-time compare, 401 when the secret is unset |
| Demo-form spam / email-quota drain | DoS | Honeypot + per-IP and global counters |
| Header/HTML injection in notification email | Tampering | Escape all user values; user email only in `replyTo`, never in `from` |
| Open redirect via `next` | Spoofing | Same-origin path check |
| Supabase REST exposure | Info disclosure | Disable the Data API + RLS on with no policies |

## Suggested Plan Shape (coarse granularity)

1. **Scaffold + DB:** create-next-app, deps (behind the human-verify checkpoint), env.ts, db pool, Better Auth config, `npx auth generate`, app-schema, migrations, Vitest + Docker test DB, ledger/RLS/append-only custom migration, schema tests.
2. **Backend infra:** jobs queue + cron route + vercel.json; webhook route + store + HMAC + test provider; counter limiter; concurrency, idempotency and limiter tests.
3. **Auth UI:** auth layout + 6 screens with client SDK, error mapping and the UI-SPEC adjustments; DAL + proxy; email templates + sendEmail + mail sink; Playwright auth flows.
4. **Public + shell:** shadcn init + tokens, brand mark, landing (all sections), demo action, legal pages + POLICY_VERSION, app shell sidebar + empty states + banner, not-found/error.
5. **Deploy checkpoint (human-action):** owner accounts, DNS, env; run migrations; verify a real email and cron logs.

Plans 2 and 3/4 can run in parallel after plan 1.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Better Auth client errors expose `error.code` and `error.status` | Pattern 2 | Error-to-copy mapping needs a small adjustment |
| A2 | The Postgres table owner (`postgres`) bypasses RLS when no policies exist, so `.enableRLS()` doesn't break app queries | Pattern 4, Pitfall 6 | App queries return empty sets. Test right after the first migration |
| A3 | `explee_project_id` fits a Postgres `integer` | Pattern 4 | Change to bigint in Phase 4, which is a cheap migration |
| A4 | `pg` + Supabase TLS may need the CA cert (`SELF_SIGNED_CERT_IN_CHAIN`) | Pitfall 8 | A connection error on first deploy, fixed with an env var |
| A5 | Resend only delivers to the account owner until a domain is verified | Pitfall 9 | Verification emails can't be tested in production before DNS is done |
| A6 | DMARC value `v=DMARC1; p=none;` as the starting record | Owner actions | Low; the owner can tighten it later |
| A7 | Vercel's default function region is US-East | Pitfall 11 | Latency only |
| A8 | Supabase lets the owner disable the Data API in project settings | Pitfall 6 | Fall back to RLS-only, which is already in the plan |

## Open Questions (RESOLVED)

1. **Send an "account already exists" email on duplicate sign-up?**
   - What we know: the UI-SPEC copy for a duplicate email can't appear. `onExistingUserSignUp` can email the real owner.
   - Recommendation: skip it in Phase 1 (one fewer template). Confirm with the owner when they review the UI-SPEC adjustments.
   - **RESOLVED:** No duplicate-signup email in Phase 1; identical success response (no enumeration).
2. **Session length:** library default 7 days vs. the recommended 30-day rolling session.
   - Recommendation: 30 days. B2B users log in weekly. This is the owner's call if they care.
   - **RESOLVED:** Rolling 30-day session.
3. **A separate Supabase project for previews/dev?**
   - Recommendation: yes, a free tier project. Production data must not mix with preview test sign-ups.
   - **RESOLVED:** Yes — free Supabase project for dev/preview, Supabase Pro for production.

## Sources

### Primary (HIGH confidence)
- better-auth@1.7.29, @better-auth/core@1.7.29 and @better-auth/drizzle-adapter@1.7.29 npm tarballs, source read directly: init-options.ts (emailAndPassword, emailVerification, session, rateLimit, advanced), rate-limiter, sign-up / email-verification / password routes, haveibeenpwned plugin, cookies, next-js integration, error codes, db/schema.mjs field parsing, drizzle adapter config, test-utils plugin
- drizzle-orm@0.45.4 pg-core d.ts (check, enableRLS, bigint modes, LockConfig skipLocked); @vercel/functions@3.12.0 (attachDatabasePool, waitUntil, ipAddress); resend@6.41.0 (emails.send, replyTo, idempotencyKey, Response type); create-next-app@16.4.6 (typescript "^5", flags); server-only@0.0.1
- npm registry: versions and dist-tags; `@better-auth/cli` deprecation notice; postinstall checks
- https://www.better-auth.com/docs/concepts/cli and /docs/integrations/next
- https://nextjs.org/docs/app/api-reference/file-conventions/proxy and /docs/app/guides/authentication
- https://vercel.com/docs/cron-jobs/manage-cron-jobs and https://vercel.com/docs/headers/request-headers
- https://supabase.com/docs/guides/database/connecting-to-postgres
- https://www.postgresql.org/docs/17/sql-select.html (SKIP LOCKED)
- `.planning/reference/explee-openapi.json` (X-Explee-Signature scheme)

### Secondary (MEDIUM confidence)
- https://vercel.com/kb/guide/efficiently-manage-database-connection-pools-with-fluid-compute
- https://ui.shadcn.com/docs/cli
- https://resend.com/docs/dashboard/domains/introduction and /docs/add-a-domain (record values are generated per domain in the dashboard)

### Tertiary (LOW confidence)
- Supabase TLS CA behavior with recent `pg`, Resend sandbox recipient limits and the DMARC starting value (training knowledge, marked [ASSUMED])

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. Versions come from the registry and APIs come from the tarballs.
- Architecture: HIGH. The patterns are standard and backed by Postgres, Vercel and Next docs. The SQL wasn't executed here because the Docker daemon is off, so the first Vitest run is the proof.
- Pitfalls: HIGH for Better Auth, proxy and cron items (from source and docs). MEDIUM for Supabase TLS, region and Data API items.

**Research date:** 2026-11-30
**Valid until:** 2026-12-30. Better Auth ships patch releases weekly. Re-check `npm view better-auth version` before installing.
