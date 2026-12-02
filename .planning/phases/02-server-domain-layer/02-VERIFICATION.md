---
phase: 02-server-domain-layer
verified: 2026-12-02T00:00:00Z
status: human_needed
score: 12/14 must-haves verified
behavior_unverified: 0
overrides_applied: 0
gaps: []
deferred:
  - truth: "Governor runs every 5 minutes (ROADMAP SC4)"
    addressed_in: "Before first paying customer (CONTEXT D-09, D-12)"
    evidence: "D-09: free hosting, one daily run plus a check on opening Campaigns, 3-day reservation; Vercel Pro 5-minute checks before the first paying customer"
  - truth: "Live negative tests on the real provider account (ROADMAP SC4)"
    addressed_in: "Owner-approved capped paid test (CONTEXT D-10)"
    evidence: "D-10: free calls only until the owner approves a spending limit"
  - truth: "Lists and tasks gateway operations (ROADMAP SC1)"
    addressed_in: "Phase 3"
    evidence: "CONTEXT discretion on gateway breadth: lists and tasks arrive in Phase 3"
human_verification:
  - test: "Run the free live provider check: node --env-file=.env.local scripts/provider-check.mjs"
    expected: "Only GETs plus budget 0 and autopilot off are sent; exits 0; the key is never printed"
    why_human: "Needs the real provider account and key (D-10). 02-08 Task 2 was deferred to the owner."
  - test: "Paddle sandbox: buy a pack, replay the webhook, refund, then chargeback; check /app/billing, /app/campaigns and /pricing while suspended"
    expected: "Credit added once; refund and chargeback remove it; suspended account sees the view-only notice and no top-up button"
    why_human: "Needs Paddle sandbox and a visual check. 02-08 Task 3 was deferred to the owner."
  - test: "Run the leak test on a fast database: npx vitest run test/integration/leaks.test.ts"
    expected: "Both tests pass. The long test must finish inside its 300 s limit"
    why_human: "It timed out at 300 s three times against the remote dev database (see Truth 3). Cannot tell a slow link from a defect without a faster run."
  - test: "Add a git remote and the DATABASE_URL_UNPOOLED secret, push, and watch .github/workflows/test.yml run"
    expected: "Lint and the integration suite pass in CI"
    why_human: "The repository has no remote, so the cross-tenant suite has never run in CI (ROADMAP SC1 says it runs in CI)."
  - test: "Decide on review finding CR-01 (unknown pack price id credits nothing and answers 200)"
    expected: "Either fix before any live purchase, or record an explicit override"
    why_human: "Judgement call. I did not find it breaks a stated must-have, but it loses a paying customer's money silently."
---

# Phase 2: Server Domain Layer Verification Report

**Phase Goal:** The server enforces every money and tenancy rule before any customer screen can trigger them. Every provider call goes through a tenant-guarded gateway, every billable action is held against the customer's own wallet, and outreach spend can never exceed what the wallet covers.
**Verified:** 2026-12-02
**Status:** human_needed
**Re-verification:** No, initial verification

CONTEXT decisions D-01 to D-21 override ROADMAP where they differ: pay as you go (SUB-02 replaced by D-05 to D-08), auto-manage switch (SPEND-03 replaced by D-11), governor cadence deferred (D-09), paid live tests deferred (D-10).

## Verification environment (read this first)

- Phase 2 code from plans 02-02 to 02-08 is **uncommitted** in the working tree (only the 02-01 work and a test commit are in git). Checked against the working tree.
- The tree was **changing while I verified**. Another session is building later-phase code in the same tree (`src/server/inbox`, `analytics`, `admin`, `suppression`, `compliance`, and extra gateway operations; `gateway/index.ts` grew from 395 to 527 lines). The 395-line version is what I read in full. A mid-run edit made `gateway.test.ts` fail once ("covers every gateway export"); it passed on rerun.
- The remote Neon dev database was very slow (single tests took 20 to 70 s). In the first full run 15 of 157 tests failed. 14 of them were 30 s timeouts, mid-edit races, or a deadlock cascade after a timeout. I reran them with a longer timeout. All pass except the one in Truth 3.
- `npx tsc --noEmit`: clean. `npm run lint`: 0 errors, 1 warning (unused `ProviderError` import in `gateway.test.ts`).

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Every provider operation goes through a gateway that checks the id against the caller's own rows (TEN-01) | VERIFIED | `src/server/gateway/index.ts`: `ownProject` loads from `projectFor(accountId)`, `ownCampaign` re-lists the caller's campaigns, hot leads filtered to own campaign ids, suppression lists carry `outlead-<id>-` prefix and `project_ids: [own]`. `gateway.test.ts` 24/24 pass, including a test that fails if any gateway export lacks a cross-tenant case. |
| 2 | No generic pass-through route; only the provider client file talks to the provider | VERIFIED | `leaks.test.ts` "route allowlist and server-only provider client imports" passes (4 routes only; all importers of `explee/client` are under `src/server/`). |
| 3 | The provider key never reaches responses, bundles, logs or errors (TEN-02) | UNCERTAIN | Static: key is read only in `explee/client.ts`; `ProviderError` messages carry only path and status; network errors keep only `error.name`. Independent scan of `.next/static` (42 files): no "explee" and no `EXPLEE_API_KEY`. But the dynamic test `leaks.test.ts` "never leaks the provider key..." **timed out at 300 s in all three of my runs** (once standalone). I could not see it pass. |
| 4 | No provider branding, raw error text or links reach customers (TEN-03) | UNCERTAIN | Same test as Truth 3. Static: action `message()` helpers and `GatewayError` return fixed Outlead copy; attachments return metadata only, no URL; `emails` template test passes ("without provider name"). |
| 5 | One customer cannot use up the shared provider limits (TEN-04) | VERIFIED | `limits.ts` caps per account (30/min, 600/h) and across customers (120/min, 8000/h, 2000/h left for the governor). `fairness.test.ts` 4/4 pass standalone (flood of 100 reads: exactly 30 served, 3 open holds, account B still served). Caveat: WR-02. |
| 6 | A verified top-up credits once, however often it is replayed (WAL-01) | VERIFIED | `credits.ts` `creditPurchase` writes a ledger row with `idempotencyKey paddle:topup:<id>`; `billing.test.ts` 21/21 pass ("credits a purchase once", "keeps ledger invariants under parallel purchase replay"). Caveat: CR-01. |
| 7 | Every billable call is held first and refused when credit cannot cover it; balance never below zero (WAL-03) | VERIFIED | `charge.ts` `withCharge`: wallet lock, active check, free-credit check, durable `holds` row, then capture or release. `usage.test.ts` 10/10 pass (last-credit race, hold released on refusal, kept when unclear, 24 h expiry, 3-open-hold cap). DB check `wallets_available_nonneg` backs it. |
| 8 | Usage is priced from the owner-set markup (WAL-04) | VERIFIED | `priceOf` / `customerMicros` (`price.ts`); `usage.test.ts` "takes the provider's charge plus the markup", `prices.test.ts` passes. |
| 9 | A low-credit email goes out once per crossing (WAL-06, D-03) | VERIFIED | `rebalance.ts` alert levels 1/2/3; `alerts.test.ts` 6/6 pass (once, re-arm, none for suspended, none for open data-call holds, plain wording). |
| 10 | Refunds and chargebacks remove credit; debt, suspension and reversal behave as D-13 to D-19 (WAL-07) | VERIFIED | `applyAdjustment` in `credits.ts`: proportional refunds, oldest-purchase-first, `debt_micros`, chargeback and warning suspend, reversal restores. `billing.test.ts` covers each path including warning then chargeback. |
| 11 | Credit alone unlocks paid actions; suspended account is view only; owner suspends and restores by script (SUB-02 as replaced by D-05 to D-08, D-20) | VERIFIED | `lockWallet` returns `active`; `withCharge`, budget writes, auto-manage, replies and suppression writes throw `AccountSuspended`; `sendReply` works at 0 credit (D-06). `scripts/account.mjs` suspend/restore/show, `account-script.test.ts` 4/4 pass. Layout, Billing and Pricing show the notice (code read; not seen in a browser, see human items). |
| 12 | Outreach spend is held to what credit covers: shrink, stop only below the smallest budget, restore after top-up (SPEND-01, D-01, D-02, D-04) | VERIFIED | `rebalance.ts` (effective budget = min(chosen, free / 3-day price), chosen kept separately), `outreach/service.ts`. `outreach.test.ts` 41/41 pass in the full run (shrink, stop, restore, never raises a customer-lowered budget, races, unconfirmed lowering, usage read failure). |
| 13 | Spend is captured from provider usage and reconciled nightly over 7 days; overruns are absorbed, never debt (SPEND-02, D-16) | VERIFIED | `capture()` in `outreach/service.ts` (difference of running totals, `absorbed_micros`), `reconcile.ts` with `reconciliations` table; `reconcile.test.ts` 6/6 pass; cron order holds, sync, reconcile, jobs. |
| 14 | Auto-manage starts off, is enforced upstream from the stored choice, and never touches AI auto-reply (SPEND-03, D-11, D-21) | VERIFIED | `createProject` sends `autopilot_enabled: false`; `patchAutopilot` sends only that key; sync and `pushForAccount` enforce `auto_manage && active`; `outreach.test.ts` "auto-manage" 4/4 pass. |

**Score:** 12/14 truths verified. Truths 3 and 4 are UNCERTAIN (dynamic leak test never completed).

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | 5-minute governor | Before first paying customer | D-09 |
| 2 | Paid live negative tests on the real account | Owner-approved capped test | D-10 |
| 3 | Lists and tasks gateway operations | Phase 3 | CONTEXT discretion note |

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `src/server/gateway/{index,limits,errors}.ts` | VERIFIED | Substantive, imported by leads, outreach and later-phase code |
| `src/server/billing/{charge,credits,rebalance,price}.ts` | VERIFIED | Wired from webhook route, leads, outreach |
| `src/server/outreach/service.ts` | VERIFIED | Wired from cron tick, actions, Campaigns page |
| `src/server/reconcile.ts` | VERIFIED | Called from `api/cron/tick/route.ts` |
| `scripts/account.mjs`, `scripts/provider-check.mjs` | VERIFIED | Tested; live run pending (human) |
| `drizzle/0010`, `0011` (holds, credit_returns, reconciliations, debt) | VERIFIED | `schema.test.ts` passes on a fresh database |
| `.github/workflows/test.yml` | ORPHANED | Exists, but the repo has no remote, so it has never run |
| `test/e2e/bundle.spec.ts` | PRESENT | Not run (Playwright). I did the same scan by hand on `.next/static`: clean. |

### Key Link Verification

| From | To | Status | Details |
|------|----|--------|---------|
| Paddle webhook route | `handlePaddleEvent` then `pushForAccount` (waitUntil) | WIRED | Signature checked on raw body; event stored once; push after commit |
| Cron tick | `expireStaleHolds`, `syncOutreach`, `reconcile`, `runDueJobs` | WIRED | `route.ts` |
| Leads actions | `guardProvider` then `withCharge` | WIRED | `leads/service.ts` |
| `rebalance` | `email.credit` job | WIRED | `jobs/run.ts` handler, `alerts.test.ts` |
| Suspension | upstream budget 0 and autopilot off | WIRED | `rebalance` effective 0 when inactive; sync pushes; `account.mjs` confirms |

### Requirements Coverage

All 13 IDs claimed by plans 02-01 to 02-08 are accounted for. REQUIREMENTS.md maps exactly these 13 to Phase 2, so there are no orphans.

| Requirement | Source plans | Status | Evidence |
|-------------|--------------|--------|----------|
| TEN-01 | 02-05, 02-08 | SATISFIED | Truth 1 |
| TEN-02 | 02-05 | NEEDS HUMAN | Truth 3 |
| TEN-03 | 02-05 | NEEDS HUMAN | Truth 4 |
| TEN-04 | 02-07 | SATISFIED | Truth 5 (WR-02 caveat) |
| WAL-01 | 02-01, 02-03, 02-08 | SATISFIED | Truth 6 (CR-01 caveat) |
| WAL-03 | 02-02, 02-03 | SATISFIED | Truth 7 |
| WAL-04 | 02-03 | SATISFIED | Truth 8 |
| WAL-06 | 02-04 | SATISFIED | Truth 9 |
| WAL-07 | 02-03, 02-08 | SATISFIED | Truth 10 |
| SUB-02 (as replaced) | 02-03, 02-05, 02-06 | SATISFIED | Truth 11 |
| SPEND-01 | 02-01, 02-02, 02-08 | SATISFIED | Truth 12 |
| SPEND-02 | 02-02, 02-04 | SATISFIED | Truth 13 |
| SPEND-03 (as replaced) | 02-02, 02-08 | SATISFIED | Truth 14 |

Bookkeeping: REQUIREMENTS.md still shows all 13 as `Pending` and unchecked. Update after sign-off. GATE-01 and GATE-02 correctly stay open (D-12).

### Code review findings (02-REVIEW.md) against the must-haves

| Finding | Breaks a must-have? | Judgement |
|---------|---------------------|-----------|
| CR-01 paid top-up with an unknown price id credits nothing, answers 200 | No, but close | WAL-01 as written (credit once, only after a verified payment) holds for known packs. `PACKS` holds one id set although `pricing.ts` says sandbox and live ids differ, so this will hit at go-live. `billing.test.ts` "grants nothing for other prices" locks in the silent behaviour. **Recommend fixing before any live purchase** (the review's 5-line fix, which must keep ignoring subscription payments). Put to the owner as a decision. |
| WR-01 holds stay open 24 h on 5xx or a mapping error | No | Money safe (hold is conservative, expires, owner absorbs provider cost per D-18). Reduces effective budget during incidents. |
| WR-02 shared limits spent before credit and suspension checks | Weakens TEN-04 only against many free accounts | Per-account cap (30/min) stops one customer; several zero-credit accounts could fill the 120/min pool. Fix before open sign-up traffic. |
| WR-03 daily cadence cannot keep the 3-day reservation beyond roughly 30 to 60 projects | No now | Accepted by D-09 for private testing. The 5-minute run is required before paying customers. |
| WR-04 `customData.accountId` chosen by the browser | No | Only the attacker's own payment is at stake; harassment risk (refund or chargeback suspends the named account). Create the transaction server side before going live. |
| WR-05 refund of a top-up with no recorded paid amount removes the whole credit | No | Needs Paddle to omit totals. Edge case. |
| WR-06 `pushForAccount` stops at the first failed call | No | Suspension push can wait for the next run (up to a day). Spend is bounded by the reservation and absorbed (D-16). |
| WR-07 a dead (404) ready project fails every sync | No | Operational: makes `account.mjs` report "not confirmed" for all accounts. |
| WR-08 cron answers 200 when parts failed | No | Failures are only logged. Add alerting before launch. |
| WR-09 account-script test uses a Pool for one transaction | No | Test quality; passed 4/4 here. |
| IN-01 to IN-08 | No | Notable before launch: IN-03 ships a "[Postal address to be added]" placeholder in every email. |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Types compile | `npx tsc --noEmit` | no output | PASS |
| Lint | `npm run lint` | 0 errors, 1 warning | PASS |
| Client bundle clean | grep `.next/static` for "explee" and `EXPLEE_API_KEY` | 0 hits in 42 files | PASS |
| Full integration suite, first run | `npx vitest run` | 142 pass, 15 fail (timeouts, one mid-edit race, one deadlock cascade) | see below |
| Rerun with 120 s timeout: billing, usage, gateway, account-script | `npx vitest run <4 files> --testTimeout=120000` | 59 of 59 pass | PASS |
| fairness alone | `npx vitest run test/integration/fairness.test.ts` | 4/4 pass | PASS |
| alerts, reconcile, provider-check | targeted run | 16/16 pass | PASS |
| leaks, long test | `npx vitest run test/integration/leaks.test.ts` | timed out at 300 s, 3 of 3 runs | UNCERTAIN |
| outreach, jobs, schema, others | full run | pass | PASS |

The 02-08 summary reported 148/151 passing and explained only two of the three failures. The leak test timing out is the likely third.

### Probe Execution

SKIPPED. No `probe-*.sh` scripts are declared by the plans.

### Anti-Patterns Found

No `TBD`, `FIXME`, `XXX` or `TODO` markers in `src`, `scripts` or `test`. The `shortcut:` comments are deliberate, documented limits (3-day reservation, sequential scans, fixed windows). Info: `[Postal address to be added]` in `src/lib/email-templates.ts` (IN-03).

### Human Verification Required

See the `human_verification` list in the frontmatter. In short: the free live provider check and the Paddle sandbox run (both deferred to the owner in 02-08), a leak-test run on a fast database, a first CI run (needs a git remote), and the CR-01 decision.

### Gaps Summary

No must-have is proven false. Twelve truths are verified by code reading and passing tests. Two (provider key and branding never leak) have strong static evidence and a clean bundle scan, but the dynamic leak test did not complete in this environment, so I cannot call them verified. The remaining items are owner-run live checks that CONTEXT D-10 defers on purpose. CR-01 is the one finding I would fix before go-live, and WR-02, WR-04 and WR-08 before opening sign-up. The Phase 2 code should be committed, because it is currently only in the working tree and is being edited alongside later-phase work.

---

_Verified: 2026-12-02_
_Verifier: Claude (gsd-verifier)_
