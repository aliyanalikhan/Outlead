# Phase 2: Server Domain Layer - Pattern Map

**Mapped:** 2026-12-01 (from the working tree; line numbers include uncommitted edits)
**Files analyzed:** 31 new or modified
**Analogs found:** 30 / 31 (modified files are their own analog)

Precedence: `02-CONTEXT.md` D-17..D-21 override the research body. In particular **D-21: do not force `auto_reply_enabled: false`** (research Pattern 2 still says to).

Base note: the outreach code, migration 0009 and tests are uncommitted. Run tests and commit them before branching work (research pitfall 10).

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `src/server/billing/rebalance.ts` (new) | service | CRUD (locked tx) | `src/server/outreach/service.ts` `settle()`; `billing/credits.ts` | role + flow |
| `src/server/billing/charge.ts` | service | request-response | self; `jobs/queue.ts` for status rows | self |
| `src/server/billing/credits.ts` | service | event-driven | self | self |
| `src/server/billing/events.ts` | service | event-driven | self | self |
| `src/app/api/webhooks/paddle/route.ts` | route | event-driven | self; `waitUntil` in `src/lib/auth.ts` | self |
| `src/server/outreach/service.ts` | service | CRUD + batch | self | self |
| `src/server/outreach/actions.ts` | controller (server action) | request-response | self; `leads/actions.ts` | exact |
| `src/server/leads/actions.ts` | controller | request-response | self (busy/rate errors) | self |
| `src/server/gateway/index.ts` (new) | middleware/service | request-response | `outreach/service.ts` `listCampaigns`/`projectFor`; `leads/service.ts` | role-match |
| `src/server/explee/client.ts` | utility | request-response | self | self |
| `src/server/reconcile.ts` (new) | service | batch | `syncOutreach` + `outreach_spend` upsert | role-match |
| `src/server/jobs/run.ts` (add `email.credit`, `runDueJobs`) | service | event-driven | self; loop in cron route | exact |
| `src/app/api/cron/tick/route.ts` | route | batch | self | self |
| `src/lib/email-templates.ts` (credit message) | utility | transform | `resetEmailMessage` | exact |
| `src/lib/auth.ts` (export base URL) | config | - | self | self |
| `src/db/app-schema.ts` | model | CRUD | self (`outreachSpend`, `jobs`) | exact |
| `drizzle/0010_*.sql` + `meta/` (generated, plus backfill) | migration | batch | `drizzle/0009_outreach.sql` | exact |
| `scripts/account.mjs` (new) | utility (CLI) | batch | `scripts/test-db.mjs`, `scripts/migrate.mjs` | role-match |
| `src/app/app/campaigns/page.tsx` | component | request-response | self | self |
| `src/components/outreach/forms.tsx` (auto-manage switch, chosen value) | component | request-response | `BudgetForm` | exact |
| `src/app/app/billing/page.tsx` | component | request-response | self | self |
| `src/app/(marketing)/pricing/page.tsx` | component | request-response | `billing/page.tsx` wallet read | exact |
| suspended notice (`src/app/app/layout.tsx` or per page) | component | request-response | `FormAlert` in campaigns page | exact |
| `test/integration/gateway.test.ts` (new) | test | request-response | `outreach.test.ts` fake provider | role-match |
| `test/integration/leaks.test.ts` (new) | test | request-response | `usage.test.ts`; mocks in `billing.test.ts` | role-match |
| `test/integration/account-script.test.ts` (new, may merge) | test | batch | `jobs.test.ts` (cron call) | role-match |
| `test/integration/{billing,outreach,usage,schema,jobs}.test.ts` | test | - | self | self |
| `test/e2e/bundle.spec.ts` (new) | test | file-I/O | `test/e2e/errors.spec.ts` (partial) | partial |
| `playwright.config.ts` (canary key) | config | - | self (`EXPLEE_API_KEY: ""`) | self |

## Pattern Assignments

### `src/server/billing/rebalance.ts` (new)

**Analogs:** `credits.ts` lines 10-31, `outreach/service.ts` lines 42-46 and 148-218.

Two private `lockWallet`s exist today. Replace both with one exported here (also used by `charge.ts`, F14).

```ts
// credits.ts 10-17
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function lockWallet(tx: Tx, accountId: string) {
  await tx.insert(wallets).values({ accountId }).onConflictDoNothing();
  const [wallet] = await tx.select().from(wallets).where(eq(wallets.accountId, accountId)).for("update");
  return wallet;
}
// service.ts 42-46: lock first, then read status
const [account] = await tx.select().from(accounts).where(eq(accounts.id, accountId));
return { wallet, active: account.status === "active" };
```

Reservation math to move out of `settle()` (service.ts 193-216):
```ts
const otherHeld = wallet.heldMicros - project.holdMicros;   // never touch other requests' holds
const recent = loweredAt !== null && now.getTime() < releaseAt(loweredAt);
const hold = Math.min(free, recent ? Math.max(target(budget), left) : target(budget));
await tx.update(wallets)
  .set({ balanceMicros: balance, heldMicros: otherHeld + hold, updatedAt: sql`now()` })  // one statement
  .where(eq(wallets.accountId, accountId));
```
Move `priced`, `HOLD_DAYS`, `releaseAt` (service.ts 13, 26, 33-34) to wherever avoids a billing/outreach import cycle. `markup()` (service.ts 27) calls `priceOf`, which uses `db`: read it before opening the transaction (`setDailyBudget` line 95 already does).

Ledger writes go through `post()` (credits.ts 20-31): insert with `onConflictDoNothing` on `idempotencyKey`, move balance only if inserted. Note `post()` updates balance alone, so a debit larger than `balance - held` trips the check; update held first or write both together.

### `src/server/billing/charge.ts` (holds table)

Keep the `withCharge(accountId, action, holdMicros, run)` signature (lines 35-40); `leads/service.ts` 98 and 123 call it. Keep the error split (55-63):
```ts
try { outcome = await run(); }
catch (error) {
  if (error instanceof ProviderError && !error.maybeCharged) await release(accountId, holdMicros);
  else console.error(`Credit held for review: ...`);   // hold row stays 'open'; expired after 24 h (D-18)
  throw error;
}
```
Replace the single-statement hold (42-53) with tx: lock wallet, check status, check `balance - held`, count open holds, insert hold. `usage.test.ts` 63-70 asserts only one of two concurrent calls spends the last credit; keep it. Capture ledger shape is at 78-87 (`entryType: "capture"`, `refType: "usage"`, key becomes `hold:{id}`). "Busy" error: sibling of `InsufficientCredits` (line 7), and both `leads/actions.ts` `message()` (20-24) and `outreach/actions.ts` 23-29 must map it.

### `src/server/billing/credits.ts` (adjustments, debt, suspend)

Existing structure to extend (lines 64-124): status and action filter, find the top-up by `refType`/`refId`/`entryType`, throw to make Paddle retry when out of order, lock, dedupe, compute, post.
```ts
if (!topup) {
  if (data.subscriptionId) return;
  throw new Error(`Adjustment ${data.id}: purchase ${data.transactionId} is not recorded yet`);
}
const wallet = await lockWallet(tx, topup.accountId);
```
Dedupe moves from the ledger key (85-87) to `credit_returns` PK (F7). BigInt share math (95-98) stays, on pre-tax basis (F4: `paidMinor` at line 59 becomes `total - tax`; compare with `totals.subtotal`). The `shortcut:` at line 108 is removed by D-15. `creditPurchase` (34-61): call rebalance after `post()`; return the account id.

### `billing/events.ts` and Paddle webhook route

`route()` (events.ts 65-82) returns the handler result, so `handlePaddleEvent` (88-97) can return the account id from inside the transaction. Route (paddle/route.ts 28): after `await handlePaddleEvent(...)`, `waitUntil(...)` the push and `runDueJobs`; add `export const maxDuration`. `waitUntil` import: `import { waitUntil } from "@vercel/functions";` (`src/lib/auth.ts` line 2). No HTTP inside the transaction.

### `src/server/outreach/service.ts`

- Ownership rule (line 36-40): `projectFor(accountId)`, upstream ids never from client.
- Refusals: `throw new OutreachError("safe copy")` (18-19, 109).
- `patchBudget` (48-49) is the template for an autopilot PATCH: `explee(path, body, "PATCH")`.
- Upsert for running totals (164-170) is the template for the new `charged_micros`/`absorbed_micros` columns.
- Per-row try/catch with `failed++` and a final throw (240-267) stays. Usage read at 237 must no longer gate rebalance/push (F11).
- 404 to `failed` mapping (244-251) stays.
- `pushProject()` replaces direct `patchBudget` calls at 90, 134, 260 and the revert at 135-142. The research snippet's `projectById` does not exist; write the select. Create (line 90) also patches autopilot off, with the same `.catch(console.error)`.
- `stoppedForCredit` is read in `campaigns/page.tsx` 89 and `outreach.test.ts` 180; update both if derived as `daily < chosen`.
- `listCampaigns` (272-292) may move into or be reused by the gateway.

### `src/server/gateway/index.ts` (new)

**Header and double-filter pattern** (service.ts 1, 282-285):
```ts
import "server-only";
...
}>(`/autogtm/campaigns?project_id=${Number(project.expleeProjectId)}`);
// Filtered again here: another customer's campaign must never be shown.
return campaigns.filter((c) => c.project_id === project.expleeProjectId)
```
**Named-field output mapping** (leads/service.ts 106-113): build a new object per item, never spread provider data.
**404 handling:** `error instanceof ProviderError && error.status === 404` (service.ts 246) becomes the single `NotFound`.
**Rate limit:** `hit(key, max, windowSec)` returns boolean (`server/rate-limit.ts` 6-16).
**Validation:** zod as in `leads/actions.ts` 14-18.
The test asserts `Object.keys(gateway)`, so export only guarded operations (plus nothing that is not in the test table; error classes count as keys).

### `src/server/explee/client.ts`

Edit lines 25-34 only:
```ts
response = await fetch(BASE + path, { method, headers: {...}, body: JSON.stringify(body),
  signal: AbortSignal.timeout(50_000) });          // add redirect: "error"
} catch (error) {
  throw new ProviderError(`${path}: ${error instanceof Error ? error.name : "network error"}`, true);
}
```
Keep logging `error.name` only. Add the `new URL(url).href !== url` guard before the try, throwing `ProviderError(..., false)`.

### `src/server/jobs/run.ts` and cron route

Handler entry (run.ts 8-23): `"kind": async (payload) => { const {..} = payload as {..}; }`, at-least-once and idempotent. Enqueue inside the locked tx: `enqueue("email.credit", { accountId, level }, {}, tx)` (queue.ts 17-27).

Move to `runDueJobs(stopAt)` (route.ts 19-28):
```ts
while (Date.now() < stopAt) {
  const batch = await claimJobs(10);
  if (batch.length === 0) break;
  for (const job of batch) { await runJob(job); ran++; }
}
```
Route keeps auth (13-16, `safeEqual` bearer), money first (18, `.catch` and log), then stale holds and reconciliation each with the same `.catch`, then jobs, `pruneExpiredCounters`, `Response.json({ ran })`. `jobs.test.ts` and `webhooks.test.ts` call this route; check their expectations.

### `src/server/reconcile.ts` (new)

Model on `syncOutreach` (service.ts 224-268): one usage read, per-row try/catch. Usage type at line 23: `{ date, projects: { project_id: string; spend_usd }[] }`; match with `String(expleeProjectId)` and `Math.round(spent * 1_000_000)` (157-158). Upsert with `onConflictDoUpdate` (164-170). Sums come back as strings: `sql<string>\`sum(...)\`` then `Number()` (credits.ts 89-93).

### `src/lib/email-templates.ts` (credit email)

`linkMessage` (lines 55-75 of the file) is private in the same file. Copy `resetEmailMessage` (91-103):
```ts
export function resetEmailMessage(user: Recipient, url: string) {
  return linkMessage(user, { subject, heading, body, button, reason }, url);
}
```
Send with `sendEmail` (`src/lib/email.ts` 11), which throws on failure so the job retries. Base URL logic is `src/lib/auth.ts` 15-20 (`const baseURL`, not exported).

### `src/db/app-schema.ts` and migration

Money helpers (22-23): `micros("x_micros")`, `ts("x_at")`. Table template (66-76 and 139-159): `pgTable(name, cols, (t) => [check(...), primaryKey(...), index(...)]).enableRLS()`. Constraint naming: `<table>_<what>_chk` / `_nonneg`. `accountId` FK as at 45-47. Generate with `npm run db:generate`; hand-add the `chosen_budget_usd` backfill after a `--> statement-breakpoint`. `drizzle/meta/_journal.json` is modified and `0009` untracked. Raise `toHaveLength(16)` in `test/integration/schema.test.ts` 121 (19 with three new tables). `truncateAll` picks up new tables automatically.

### `scripts/account.mjs` (new)

Plain ESM, `pg` only (app TS imports `server-only` and path aliases). Main-guard so Vitest can import the SQL function (test-db.mjs 40-48):
```js
// Not import.meta: Playwright compiles this file to CommonJS when the config imports it.
if (/[\\/]test-db\.mjs$/.test(process.argv[1] ?? "")) {
  check().catch((error) => { console.error(...); process.exit(1); });
}
```
Connection and cleanup: `migrate.mjs` 22-39 (`DATABASE_URL_UNPOOLED ?? DATABASE_URL`, `try/finally pool.end()`). Transaction: `select ... from wallets where account_id = $1 for update` before updating `accounts.status`. Then call the cron route with `Authorization: Bearer $CRON_SECRET`. `APP_URL` is a new variable (no existing use in code); planner may reuse `BETTER_AUTH_URL`. Print per D-20 that restore resumes sending.

### Server actions and UI

Action wrapper (outreach/actions.ts 14-33): `requireUser`, `ensureAccount`, `hit`, try, map `OutreachError`/`InsufficientCredits`, `console.error`, `revalidatePath` in `finally`. Add `setAutoManageAction` beside `setBudgetAction` (42-46); validate FormData first, then `run(value, ...)`. Creation caps (F10) go on `createProjectAction` (35-40).

Form (components/outreach/forms.tsx, `BudgetForm`): `useActionState(action, {})`, `FormAlert`, `Field`, `fieldProps`, `SubmitButton pending label busy`. A checkbox component exists at `src/components/ui/checkbox.tsx`.

Campaigns page: `BudgetForm current=` (line 114) and "Per day" (line 79) must distinguish chosen from in-effect budget; replace copy at 89-91 and 104-107. Usage-read cap goes by lines 39-42.

Suspended state: `FormAlert message=...` (page.tsx 69). Billing page reads wallet at line 26; also read `accounts.status` and render `TopUp` (line 55) conditionally. **Do not just omit `accountId`:** `TopUp` then shows "Create an account to top up" (top-up.tsx 81-89). Same on pricing page line 18. The billing portal button stays (D-08).

### Tests

**Fake provider** (`outreach.test.ts` 21-53): a `typeof fetch` that splits on `/public/api/v1`, records `${method} ${path}` in `calls`, returns `Response.json`; installed with `vi.stubGlobal("fetch", provider)`, removed with `vi.unstubAllGlobals()`. The gateway fake must serve any id. `newAccount()` (55-62), `fund`/`wallet` helpers (76-84), `price_book` insert (70-72, needed after every `truncateAll`).

**Session mocks for running actions** (`billing.test.ts`): `vi.hoisted` plus `vi.mock("@/server/session", ...)` and `vi.mock("next/navigation", ...)`; add `vi.mock("next/cache", ...)`.

**Paddle events** (`billing.test.ts`): `event()`, `sign()`, `deliver()` helpers. The `adjustment()` fixture sends only `totals: { total }` and needs `subtotal`; the purchase fixture needs `tax` (F4).

**Existing tests that change:** `outreach.test.ts` 174-186 (stop becomes shrink: balance 34, upstream 9), 205-213, 215-222 (suspended refuses all writes); `billing.test.ts` "takes only what is left after spending or holds" and reversal cases; `usage.test.ts` 79-85 (assert hold rows).

**Cron call** (`jobs.test.ts` `tick()` helper): construct a `Request` and call `GET` directly; set and delete `process.env.CRON_SECRET`.

## Shared Patterns

| Pattern | Source | Apply to |
|---|---|---|
| Wallet row `FOR UPDATE` is the first lock; status read after it | `outreach/service.ts` 42-46 | rebalance, charge, credits, settle, script |
| `type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]` | `credits.ts` 10 | every function taking `tx` |
| Whole micro-USD, difference of running totals | `billing/charge.ts` 22-23, `service.ts` 161-162 | all money code |
| Idempotent ledger insert, key `<source>:<type>:<id>` | `credits.ts` 20-31, `service.ts` 183-190 | debt rows, hold captures |
| `import "server-only";` first line | every `src/server/**` module (not actions, which use `"use server"`; not `auth.ts`/`email*.ts`) | new server modules |
| Safe error class for customers, generic fallback, log message only | `outreach/actions.ts` 20-29 | actions, gateway |
| `ProviderError.maybeCharged` decides release vs keep | `explee/client.ts` 6-14 | charge, push, gateway |
| Known limit as `// shortcut: <limit>, <upgrade>` | `service.ts` 11-12, 221 | fixed-window limits, sync deadline |

## No Analog Found

| File | Role | Flow | Note |
|---|---|---|---|
| `test/e2e/bundle.spec.ts` | test | file-I/O | No spec scans build output. Use `test`/`expect` from `./helpers` and `request` as in `errors.spec.ts`; scan `.next/static/**` per research Testing Approach. |

Also without precedent: a test that walks `src` for the route allowlist and client-import rule (research "No pass-through"); plain `node:fs` in Vitest.

## Metadata

**Search scope:** `src/server`, `src/app`, `src/db`, `src/lib`, `src/components`, `scripts`, `test`, `drizzle`. No `.env` files read.
**Not read in full:** `webhooks.test.ts`, `jobs.test.ts` (head only), `billing.test.ts` lines 91-149.
**Pattern extraction date:** 2026-12-01
