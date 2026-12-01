---
phase: 01-platform-foundation
plan: 01
status: complete
completed: 2026-12-01
requirements-completed: []
---

# Plan 01-01 Summary: sign-up tracer and UI foundation

A visitor can sign up with the legal checkbox, open the verification link (file mail sink), land signed in under `/app` and stay signed in after reload. The server rejects sign-up without the current policy version. Theme tokens, logo, icon, toaster, 404 and error pages are in place.

Commits: `4d6c5eb` (sign-up path), then the theme commit.

## Verification

- `npm run build`, `npx eslint .`, `npx tsc --noEmit`: pass.
- `npx playwright test test/e2e/errors.spec.ts test/e2e/tracer.spec.ts`: 4 passed.
- Not checked: how the pages look in a browser (no visual check), a real email send, anything on a Vercel deployment.

## Installed versions

next 16.4.6, react / react-dom 19.3.0, better-auth 1.7.29, drizzle-orm 0.45.4, pg 8.23.1, @vercel/functions 3.12.0, resend 6.41.0, zod 4.6.7, server-only 0.0.1, drizzle-kit 0.31.11, @types/pg 8.23.1, @types/node 24.19.4, vitest 5.1.2, @playwright/test 1.65.1. UI: radix-ui 1.8.1, lucide-react 1.85.0, sonner 2.0.8, class-variance-authority 0.7.1, clsx 2.1.1, tailwind-merge 3.7.2, tw-animate-css 1.4.0. From create-next-app: tailwindcss and @tailwindcss/turbopack 4.3.3, eslint 9, eslint-config-next 16.4.6, typescript 5, @types/react 19.

## Auth facts for later plans

- Schema export names: `user`, `session`, `auth_account`, `verification`, `rateLimit` (table `rate_limit`). Ids are uuid.
- The auth CLI resolved the `@/` imports; no path changes needed.
- Client error handling reads `error.status`, `error.code`, `error.message` (research A1). It type-checks; no failing response has been exercised in a browser yet.

## Database mode

One database per test run (`CREATE DATABASE` over the unpooled Neon connection works). `test/e2e/global-teardown.ts` drops it afterwards. No single-database fallback needed. The dev database is in `us-east-1`; its Vercel name is `neon-pink-lever`.

**Plan 02:** test setups must set both `DATABASE_URL` and `DATABASE_URL_UNPOOLED` to the per-run database. `migrate.mjs` prefers the unpooled one, which `.env.local` points at the shared dev database.

## Deviations

- Removed `cacheComponents` and `partialPrefetching` from the scaffolded `next.config.ts`; the plan's session-reading pages assume the standard rendering model.
- `@types/node` raised to 24 (owner approved) to resolve the vitest peer conflict.
- shadcn added `cn` and `shadcn` as dependencies, neither approved. Replaced with `clsx` + `tailwind-merge`, and copied `shadcn/dist/tailwind.css` to `src/app/shadcn.css`. Future `shadcn add` runs will import from `cn` again: change those imports to `@/lib/utils`.
- Kept the `dark` custom variant (plan said remove): without it, `dark:` utilities would follow the OS colour scheme. The `.dark` token block is gone.
- Added: `pool.on("error")` handler, e2e database teardown, `src/components/brand/status-screen.tsx`; rewrote `use-mobile.ts` to pass lint.
- `scripts/test-db.mjs` detects direct execution by file name (Playwright compiles it to CommonJS).
- No `postcss.config.mjs`: the scaffold uses the Turbopack Tailwind loader.

## Open owner items

The permission settings block Claude from writing env files:
- `.env.example` created by the owner and committed.
- `.env.local` lacks `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `EMAIL_FROM`, `DEMO_INBOX`, `MAIL_SINK` (needed for `npm run dev`; tests supply their own).
- The dev database password was pasted into a chat; reset it, and never reuse it for production.

AUTH-01, AUTH-02, AUTH-04 and COMP-03 stay open until the later plans add login, legal pages and real email.
