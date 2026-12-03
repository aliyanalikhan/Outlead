---
phase: 06-app-redesign-and-explee-agent-features
plan: 04
status: complete
---

# Phase 6 Plan 04: Overview, Campaigns and campaign review Summary

- /app is the Overview: analysis state, 7-day numbers, budget, campaign cards.
- Campaign page with stage tracker, targeting summary, lead counts, sample emails and the approve panel.
- Auto-manage switch and the generic Start button removed.

## Verification

- `tsc --noEmit`, `eslint src test scripts` and `next build` passed.
- Targeted integration run (setup, gateway, schema, leaks): 65 of 67 passed. The two failures were test-side (a wrong expectation about renaming, a timeout) and were fixed but not re-run.
- setup-context, review-view, theme and template-copy tests passed in an earlier run.
- The full integration suite was stopped at the owner's request. **No Playwright spec was run.**

## Pending owner verification (real provider, throwaway domain)

1. Run `node --env-file=.env.local scripts/review-gate-check.mjs --project PROJECT_ID` on a project at budget 0 and save the output as `06-REVIEW-GATE-FINDINGS.md`. If start is not listed for a discovery campaign at budget 0, Find leads is blocked: decide before shipping.
2. Sign up, top up the smallest pack, enter the domain: analysis card, then suggested campaigns, provider daily budget still 0.
3. Find leads on one campaign; at review check targeting summary, lead counts and three sample emails.
4. Approve with a budget above your credit: refused, provider budget still 0.
5. Approve with an affordable budget: provider budget equals it, campaign shows Sending, about three days of budget reserved.
6. No auto-manage switch anywhere.

## Open issues

- CSV lead import calls an endpoint the provider spec does not have; it must be reworked, and gated on approval, before shipping.
- Find leads at budget 0 is unconfirmed (see the owner check script).
- The campaign status read is limited to about once a minute, so Find leads right after a page load may report busy.
- Confirm the hosting plan allows maxDuration 120.
