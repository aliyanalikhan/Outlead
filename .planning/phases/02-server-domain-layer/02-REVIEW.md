---
phase: 02-server-domain-layer
reviewed: 2026-12-02T00:00:00Z
depth: standard
files_reviewed: 37
files_reviewed_list:
  - .github/workflows/test.yml
  - playwright.config.ts
  - scripts/account.mjs
  - scripts/provider-check.mjs
  - src/app/(marketing)/pricing/page.tsx
  - src/app/api/cron/tick/route.ts
  - src/app/api/webhooks/paddle/route.ts
  - src/app/app/billing/page.tsx
  - src/app/app/campaigns/page.tsx
  - src/app/app/layout.tsx
  - src/components/outreach/forms.tsx
  - src/lib/auth.ts
  - src/lib/email-templates.ts
  - src/server/billing/charge.ts
  - src/server/billing/credits.ts
  - src/server/billing/rebalance.ts
  - src/server/explee/client.ts
  - src/server/gateway/errors.ts
  - src/server/gateway/index.ts
  - src/server/gateway/limits.ts
  - src/server/jobs/run.ts
  - src/server/leads/actions.ts
  - src/server/leads/service.ts
  - src/server/outreach/actions.ts
  - src/server/outreach/service.ts
  - src/server/reconcile.ts
  - test/e2e/bundle.spec.ts
  - test/integration/account-script.test.ts
  - test/integration/alerts.test.ts
  - test/integration/billing.test.ts
  - test/integration/fairness.test.ts
  - test/integration/gateway.test.ts
  - test/integration/leaks.test.ts
  - test/integration/outreach.test.ts
  - test/integration/provider-check.test.ts
  - test/integration/reconcile.test.ts
  - test/integration/usage.test.ts
findings:
  critical: 1
  warning: 9
  info: 8
  total: 18
status: issues_found
---

# Phase 02: Code Review Report

**Reviewed:** 2026-12-02
**Depth:** standard
**Files Reviewed:** 37
**Status:** issues_found

## Summary

I traced the wallet, hold, refund and chargeback paths (`credits.ts`, `charge.ts`, `rebalance.ts`, `outreach/service.ts`), the gateway tenant checks, the Explee client, the Paddle webhook route and the cron tick. The core money design is sound. Every wallet mutation runs under `lockWallet` as the first lock. Ledger and balance change in one transaction, and the `wallets_available_nonneg` check backs the hold arithmetic. I could not construct a way for customer A to reach customer B's data through the gateway. Every id is checked against our own mapping or re-filtered against the provider's `project_id` and `outlead-<id>-` prefixes. The Explee key stays server-side, and the `ProviderError` messages that reach callers carry only the path and the status.

I found one money-loss defect. A paid top-up whose price id is not in `PACKS` is dropped silently, and Paddle is told 200. The remaining problems are robustness gaps in the spend governor, the shared provider limits, the checkout trust boundary and the tests.

I read `test/integration/billing.test.ts`, `outreach.test.ts` and `usage.test.ts` only for structure. I did not review their assertions line by line. I did not read `top-up.tsx`, `events.ts` or the `paddle` helpers beyond the lines that touch `customData`.

## Structural Findings (fallow)

No structural findings were provided for this review.

## Narrative Findings (AI reviewer)

## Critical Issues

### CR-01: A paid top-up with an unrecognised price id is dropped silently

**File:** `src/server/billing/credits.ts:28-32` (data: `src/content/pricing.ts:16-23`)
**Issue:** `creditPurchase` sums credit only for items whose `price.id` is in `PACKS`. If the sum is 0 it does `return;`. There is no log, no error and no alert. `handlePaddleEvent` has already stored the event, so the webhook answers 200 and Paddle never retries.

A customer who paid is credited nothing in these cases:
- The live Paddle catalog has different price ids. `pricing.ts` says "sandbox and live IDs differ", yet it holds one hard-coded id set.
- A pack is re-created in Paddle.
- A pack is added in Paddle before the deploy.

The loss is invisible until the customer complains. `applyAdjustment` also treats the purchase as "no credit granted" and ignores later refunds. That is correct for subscriptions but wrong here.

**Fix:**
```ts
if (!micros) {
  // A subscription payment never grants credit. Anything else that was paid must be visible.
  if (!data.subscriptionId && Number(data.details?.totals?.total ?? 0) > 0) {
    throw new Error(`Transaction ${data.id} was paid but none of its prices is a known pack`);
  }
  return;
}
```
Throwing gives a 500, so Paddle retries and Sentry or logs show it. Also load the pack ids per `PADDLE_ENVIRONMENT`, or from env, so live and sandbox ids cannot be mixed.

## Warnings

### WR-01: Holds stay open for 24 hours on any 5xx, timeout or post-charge failure

**File:** `src/server/billing/charge.ts:68-77`, `src/server/leads/service.ts:36-50`
**Issue:** Only `ProviderError && !maybeCharged` releases the hold. `explee()` marks every 5xx, timeout and unreadable body as `maybeCharged`. So during a provider incident each customer retry locks `hold` micros for 24 hours. The `Busy` limit counts only holds created in the last 2 minutes. Stuck holds older than that are not counted, and they shrink `free` in `rebalance`. That lowers the campaign's effective budget, and a "budget lowered" alert can follow.

A non-`ProviderError` thrown after the provider replied has the same effect. Example: `response.people.map` on an undefined `people` runs after `creditsCharged` has the real charge. The charge is then never captured, and the hold expires uncaptured after 24 hours. The customer got nothing and was not billed, and the owner absorbs the provider charge.

**Fix:**
- Count all open holds (drop the 2-minute window), or cap open holds per account.
- Catch mapping errors inside `run()` and return the captured cost with an empty result: `(response.people ?? []).map(...)`.
- Settle `maybeCharged` holds from `credits_charged` when it is known.

### WR-02: Shared provider limits are consumed before the credit and suspension checks

**File:** `src/server/leads/service.ts:29,58`, `src/server/gateway/limits.ts:7-12`
**Issue:** `searchPeople` and `findEmail` call `guardProvider` before `withCharge`. `withCharge` is where `InsufficientCredits` and `AccountSuspended` are thrown. A free or zero-credit account, or a suspended one, therefore spends the shared counters `provider:customers:m` (120 per minute) and `provider:customers:h`. Each account can spend 30 per minute against that shared pool. Sign-up is open, rate-limited only per IP, so a handful of free accounts can exhaust the 120 per minute pool and give every paying customer `Busy`.

**Fix:** Run the credit and suspension check first. Call a cheap `assertCanSpend(accountId)` (the first half of `withCharge`'s transaction) before `guardProvider`. Alternatively, make the shared counters count only accounts that have ever had a top-up.

### WR-03: The governor's cadence cannot keep the 3-day reservation as accounts grow

**File:** `src/server/outreach/service.ts:367-369,412-417`, `vercel.json:4`
**Issue:** The cron runs once a day (`0 3 * * *`). A run starts no project after 30 s, and each project makes 2 to 4 provider calls in sequence. At roughly 0.5 to 1 s per call that is about 10 to 20 projects per run. Projects are ordered by `lastSyncedAt`, so there is no starvation. Once the project count exceeds about 3 times that capacity (roughly 30 to 60 projects), a project is synced less often than every `HOLD_DAYS` (3) days, and spend beyond the reservation is "absorbed" by the owner. That breaks the "usage must never exceed the wallet" constraint.

The code comment records this as a known shortcut. Nothing alerts when it starts to happen, and `vercel.json` still sets a daily schedule although the project is on Pro.

**Fix:**
- Move the cron to every 5 minutes (Pro).
- Emit an error (or fail the tick) whenever `skipped > 0` for 2 runs in a row, not only a thrown "incomplete".
- Process projects in parallel, a few at a time.

### WR-04: The account that receives credit is chosen by the browser

**File:** `src/server/billing/credits.ts:34-40` (client side: `src/components/billing/top-up.tsx:41`)
**Issue:** `customData.accountId` is passed to `Paddle.Checkout.open` from the page, so the buyer controls it. The comment says "A buyer who edits it can only give their own purchase away". That is not the whole risk. An attacker can buy credit for victim V's account (the id is a UUID, so it must be known), then refund or charge back. A refund drives debt onto V's wallet. A `chargeback` or `chargeback_warning` sets V's account to `suspended` and stops V's sending. Only the attacker's own payment is at stake, so this is cheap harassment.

**Fix:** Create the transaction on the server (`paddle.transactions.create` with `customData: { accountId }` taken from the session) and open the overlay with `transactionId`. Credit only if the Paddle customer is already linked to that account.

### WR-05: A refund of a top-up with no recorded paid amount removes the whole credit

**File:** `src/server/billing/credits.ts:51,156-158`
**Issue:** `paidMinor` is `Number(total ?? 0) - Number(tax ?? 0)`. If `details.totals` is ever missing it is 0, and `share` falls back to `topup.amountMicros`. Any partial refund, even $1 on a $100 pack, then removes the full pack (or turns it into debt). Negative values are not guarded either.

**Fix:** Throw in `creditPurchase` when the totals are missing, or store `null` and treat a null paid amount as "unknown, hold the adjustment for review" instead of "full amount". Also `Math.max(0, ...)` the subtraction.

### WR-06: `pushForAccount` stops at the first failure, and the repair cadence is a day

**File:** `src/server/outreach/service.ts:116-141`
**Issue:** `pushProject` and `patchAutopilot` run in one `try`. If the budget PATCH fails (a 5xx, say), autopilot is never turned off. A chargeback suspension arrives through the webhook, and `pushForAccount` is the only immediate path to the provider. After that failure the account can keep sending until the next cron run, which is up to 24 hours later.

**Fix:** Attempt the two calls independently. Retry with a short backoff. Enqueue a retry job (`enqueue("push.account", { accountId }, { runAt })`) on failure so the repair does not wait for the daily cron.

### WR-07: A ready project that the provider reports as 404 fails every sync forever

**File:** `src/server/outreach/service.ts:375-395`
**Issue:** On 404 the code fabricates `{ status: "failed", daily_budget_usd: undefined }`. It acts on that only when `row.status === "creating"`. For a ready project it falls through. `observed` is undefined and never equals `dailyBudgetUsd`, so every run calls `pushProject`. That PATCH gets a 404 too and throws, so `failed++`. `syncOutreach` then throws "incomplete" on every run for the life of that row. `scripts/account.mjs` `triggerRun` treats any `failed.includes("sync")` as a failure. One dead project therefore makes every `suspend` and `restore` command report "not confirmed", even for healthy accounts.

**Fix:** On a 404 for a non-creating project, mark it `failed` (or `suspended`) once and `continue`. In `triggerRun`, confirm the target account's state (`confirmed`) instead of the global `failed` list, or at least report which projects failed.

### WR-08: Cron and reconciliation failures are invisible to alerting

**File:** `src/app/api/cron/tick/route.ts:53`, `src/server/reconcile.ts:119-122`
**Issue:** The tick returns 200 even when `sync`, `holds` or `reconcile` failed. Vercel reports success, and failures go only to `console.error`. Reconciliation drift, which is the owner's only check on lost money, is also only logged. With a once-a-day cron a missed run goes unnoticed for a day.

**Fix:** Return 500 when `failed.length > 0`, or call an alert hook. Persist drift (a non-zero `ledger_gap` or `held_gap`) in a way the admin can query, and enqueue an owner email.

### WR-09: `account-script.test.ts` passes a Pool where the script needs one connection

**File:** `test/integration/account-script.test.ts:75,85,111,117`, `scripts/account.mjs:5-23`
**Issue:** `setStatus(pool, ...)` runs `begin`, `select ... for update`, `update` and `commit` on `pg.Pool`. Each `pool.query` can use a different connection. The `begin` can leave a pooled connection idle in a transaction, and the `commit` can hit another connection. Later `truncateAll()` and queries then share that open transaction or block on it, which makes this suite flaky. The test also does not exercise the lock or transaction that the script claims.

**Fix:** In the test, use `const client = await pool.connect()`, pass it to `setStatus`, and `release()` in a `finally`.

## Info

### IN-01: Dead code in `createProject`

**File:** `src/server/outreach/service.ts:144-158`
**Issue:** The first transaction returns the constant `true`, so `if (row)` is always true. It is a pre-check and rate-limit gate presented as a lookup.
**Fix:** Name it (`await assertFunded(accountId)`), drop `row`, and make the `if` unconditional.

### IN-02: Hard-coded minimum budget message

**File:** `src/server/outreach/service.ts:215`
**Issue:** "The smallest daily budget is $2." is correct only for the current 2000 bps markup. The maximum message on the next line is computed from the markup.
**Fix:** Compute it: `Math.ceil(priced(1, bps) / 1e6)`.

### IN-03: A placeholder postal address ships in every email

**File:** `src/lib/email-templates.ts:1,13`
**Issue:** `FOOTER` contains "[Postal address to be added]". The comment on line 1 ("Plans 03 and 04 depend on these four export names") is stale planning residue.
**Fix:** Fill in the address, or fail the build when the placeholder is present in production. Remove the comment.

### IN-04: The breach-check switch depends on `VERCEL_ENV`

**File:** `src/lib/auth.ts:30`
**Issue:** `HIBP=off` disables the check whenever `VERCEL_ENV !== "production"`. On a non-Vercel production host (`next start`), `VERCEL_ENV` is undefined, so the check can be disabled in production.
**Fix:** Use `NODE_ENV !== "production" && VERCEL_ENV !== "production"`.

### IN-05: The CI workflow has no `permissions` block and runs twice

**File:** `.github/workflows/test.yml:3-5`
**Issue:** It triggers on both `push` and `pull_request`, so two concurrent runs hit the same Neon server for every PR commit. It has no `permissions: contents: read`, and it passes a database secret to every run. The CI does not type-check or build.
**Fix:** Add `permissions: { contents: read }`. Restrict `push` to `main`. Add `npx tsc --noEmit` or `next build` as a step.

### IN-06: Small gateway and lead-action inconsistencies

**File:** `src/server/gateway/index.ts:13`, `src/server/leads/actions.ts:67-79`
**Issue:** `code()` accepts only `^[a-z_]{1,40}$`, so a status with a digit or hyphen becomes `null` without notice. `lookUpEmail` does not call `revalidatePath("/app/billing")`, so the balance is stale after a lookup, unlike `searchLeads`. Each `ownCampaign` check costs a full campaign list call plus the real call, so each of the two guard hits per operation halves the 30-per-minute allowance.
**Fix:** Allow `[a-z0-9_-]` in `code()`. Add the revalidate. Cache the campaign list per request or per minute.

### IN-07: Credit emails link to `baseURL`, which can be a deployment URL

**File:** `src/server/jobs/run.ts:34`, `src/lib/auth.ts:17-20`
**Issue:** If `BETTER_AUTH_URL` is unset on Vercel, `baseURL` is `VERCEL_BRANCH_URL` or `VERCEL_URL`, a per-deployment host. Credit-warning links can then point to a stale or protected deployment. `run.ts` also now imports the whole auth module (Better Auth, `db`) for one string.
**Fix:** Require `BETTER_AUTH_URL` in production. Export the URL from a small `@/lib/site` module.

### IN-08: Weak or noisy checks in `reconcile`

**File:** `src/server/reconcile.ts:34-36`, `test/integration/reconcile.test.ts:103-113`
**Issue:** Every provider project that is not ours (for example the owner's own projects in the shared org) logs `Reconciliation unknown provider project` on every run. The test titled "logs unknown provider project ids without writing upstream" asserts only that the provider was called once. It checks neither the log nor `upstream_micros`.
**Fix:** Log unknown projects once per run as an aggregate. In the test, spy on `console.error` and assert `upstream_micros === 0`.

---

_Reviewed: 2026-12-02_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
