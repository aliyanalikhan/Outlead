> **Override, 2026-12-01:** the database is **Neon through the Vercel Marketplace**, not Supabase. `DATABASE_URL` is the pooled connection, `DATABASE_URL_UNPOOLED` the direct one (migrations and tests). No CA certificate file. Ignore the Supabase-specific setup below; the PLAN files are current.

# Phase 1: Platform Foundation - Context

**Gathered:** 2026-11-30
**Status:** Ready for planning

<domain>
## Phase Boundary

This phase delivers the deployed Outlead app at `outlead.designkhan.com`:

- a public marketing landing page with a "Book a demo" contact form;
- public Terms, Privacy and Acceptable Use pages;
- email/password signup that requires accepting the legal pages and a verified email;
- password reset, persistent sessions and logout;
- an empty logged-in app shell (left sidebar) with a "Subscribe to unlock" prompt.

It also lays the backend foundations every later layer uses: the Postgres schema (accounts, tenancy map, ledger with a balance ≥ 0 CHECK, price book, jobs, webhook events), a 1-minute cron job runner that never runs the same job twice, and an idempotent webhook inbox.

Requirements: AUTH-01..04, COMP-03.

Not in this phase: Paddle checkout and subscription logic (Phase 3 UI, Phase 2 webhooks), any Explee calls (Phase 2+), and the real screens behind the sidebar items.

**Scope note:** the owner chose a full landing page and a demo contact form in this phase, beyond the roadmap's minimal public pages. Treat them as in scope.

</domain>

<decisions>
## Implementation Decisions

### Look & feel
- **D-01:** Clean, light SaaS style: white backgrounds, generous spacing, data-friendly, in the vein of Linear/Attio light mode. No dark mode in v1.
- **D-02:** The brand accent is emerald/green. It drives the shadcn theme tokens.
- **D-03:** The logged-in app uses a **left sidebar** with Leads, Campaigns, Inbox, Analytics, Billing and Settings. In Phase 1 these items show empty or locked states.
- **D-04:** Logo: Claude creates a simple text wordmark "Outlead" plus a simple emerald icon (SVG). The owner may replace it later.
- **D-05:** The design must not copy Explee's branding, layout or text (project constraint).

### Landing page (public, at `/`)
- **D-06:** It is a full marketing landing page with these sections:
  - Hero
  - How it works, in 3 steps: enter domain → AI finds leads and writes emails → replies and meetings
  - Features grid: lead search & enrichment, AI campaigns, unified inbox & hot leads, analytics
  - A "Book a demo" section in the slot a pricing section would normally take
  - FAQ: credits, deliverability, data sources, compliance
  - Testimonials/logos
- **D-07:** **No prices are shown publicly.** The primary call to action is "Book a demo", with "Sign up" as the secondary one.
- **D-08:** Testimonials/logos use clearly marked placeholders. Never make up reviews, customer names or company logos.
- **D-09:** Claude drafts all landing copy in Outlead's voice and the owner edits it. Avoid unverifiable claims; Explee's database figures may be described generically ("hundreds of millions of B2B contacts") and must not name Explee.
- **D-10:** "Book a demo" is a **contact form** (name, email, company, website, message), with spam protection (honeypot + rate limit). Submissions are emailed via Resend to **business@designkhan.com**.

### Signup & login
- **D-11:** Signup fields: name, company name, email, password, plus a required checkbox accepting Terms, Privacy and AUP. The acceptance timestamp and policy version are stored.
- **D-12:** Email verification is **required** before any app access. Unverified users see a "check your inbox" screen with a resend option (rate-limited).
- **D-13:** After verification and login, the user lands on the app shell (sidebar) with a clear "Subscribe to unlock Outlead" banner and empty states. The subscribe button itself is wired up in Phase 3, so in Phase 1 it can link to a placeholder.
- **D-14:** Standard security, no 2FA in v1:
  - passwords of at least 8 characters, checked against leaked-password lists (Better Auth `haveIBeenPwned` plugin or equivalent);
  - a temporary lockout or rate limit after repeated failed logins;
  - httpOnly secure session cookies.

### Domain & emails
- **D-15:** The app domain is **`outlead.designkhan.com`**, a subdomain of the owner's domain. The free Vercel URL is used until DNS is set up.
- **D-16:** Transactional emails come from **`no-reply@outlead.designkhan.com`** via Resend. The owner adds the SPF/DKIM DNS records for the subdomain, which keeps sending reputation separate from designkhan.com.
- **D-17:** Emails are simple and branded: Outlead logo, emerald button and short text. Covers verification, password reset and the demo-request notification.

### Legal pages
- **D-18:** Claude drafts the Terms of Service, Privacy Policy and Acceptable Use Policy in plain English for a B2B lead-data + AI cold-email SaaS, covering GDPR (EU/UK customers are in scope) and CAN-SPAM. The pages say they should be reviewed by a lawyer before launch.
- **D-19:** The legal operator / footer name is **Design Khan**. The postal address is a **placeholder** (CAN-SPAM requires one before sending), clearly marked TODO.
- **D-20:** The refund policy is that **usage credits are non-refundable once purchased**. The subscription can be cancelled anytime and ends at the end of the billing period.
- **D-21:** The AUP bans: spam and purchased/scraped email lists; illegal or high-risk offers (gambling, adult, crypto schemes, weapons, drugs, deceptive financial offers); impersonation and phishing; and ignoring opt-outs or do-not-contact requests. Violations allow immediate suspension.

### Claude's Discretion
- Exact shade of emerald, typography (a modern sans such as Inter or Geist), icon set (lucide), and the illustrations on the landing page.
- The empty-state design for each locked sidebar section.
- Schema details beyond the roadmap's required tables, and the job-runner and webhook-inbox implementation, following research/ARCHITECTURE.md and STACK.md.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project scope & requirements
- `.planning/PROJECT.md` — product, business model, constraints (no Explee branding, key server-only)
- `.planning/REQUIREMENTS.md` — AUTH-01..04, COMP-03 (and the related WAL/TEN tables whose schema starts here)
- `.planning/ROADMAP.md` §Phase 1 — goal and success criteria (schema tables, cron no-double-run, idempotent webhook store)

### Technical research
- `.planning/research/SUMMARY.md` — consolidated decisions (Next.js 16, Supabase Postgres via Drizzle + pg, Better Auth, Resend, Vercel Pro cron)
- `.planning/research/STACK.md` — exact versions and version traps (proxy.ts, TS7 flag, TanStack v9, pooler ports)
- `.planning/research/ARCHITECTURE.md` — data model (~20 tables, micro-dollar integers), job runner (`FOR UPDATE SKIP LOCKED`), webhook ingress (raw body, idempotent store)
- `.planning/research/PITFALLS.md` — security/tenancy pitfalls relevant to the schema foundations

### External API (context only — no Explee calls in this phase)
- `.planning/reference/explee-api-guide.md` — Explee workflow guide
- `.planning/reference/explee-openapi.json` — full Explee spec

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- None. This is a greenfield repo (only `.planning/`, `.claude/CLAUDE.md` and `.gitignore` exist).

### Established Patterns
- `.gitignore` already excludes `.env*` and `node_modules/`. Secrets (Explee key, DB URL, Resend key, auth secret) go only in env vars.

### Integration Points
- Phase 2 builds the Explee gateway, wallet and webhooks on this schema, job runner and webhook inbox.
- Phase 3 wires the "Subscribe to unlock" banner to Paddle checkout.

</code_context>

<specifics>
## Specific Ideas

- The landing page flow mirrors the product idea: "enter your domain → AI researches your market, finds prospects, writes emails → you get replies and meetings". Use Outlead's own wording, not Explee's.
- Demo requests go to business@designkhan.com.

</specifics>

<deferred>
## Deferred Ideas

- Public pricing page: the owner chose "Book a demo" for now and may revisit later.
- 2FA: not in v1.
- Dark mode: not in v1.
- Real testimonials and customer logos: added once real customers agree.
- Lawyer review of the legal drafts and the real postal address: owner action before launch.

</deferred>

---

*Phase: 01-platform-foundation*
*Context gathered: 2026-11-30*
