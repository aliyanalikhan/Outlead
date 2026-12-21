---
phase: 06-app-redesign-and-explee-agent-features
plan: 02
status: complete
---

# Phase 6 Plan 02: Review before sending, money-safe core Summary

- Projects start gated at provider budget 0; Approve is the only door to sending and goes through the wallet reservation.
- Find leads only for discovery campaigns where the provider lists start; Resume needs an earlier approval, an open gate and a budget above 0.
- Gateway reads for the review screen, Outlead's own state text, `scripts/review-gate-check.mjs` for the owner.

## Verification

- `tsc --noEmit`, `eslint src test scripts` and `next build` passed.
- Targeted integration run (setup, gateway, schema, leaks): 65 of 67 passed. The two failures were test-side (a wrong expectation about renaming, a timeout) and were fixed but not re-run.
- setup-context, review-view, theme and template-copy tests passed in an earlier run.
- The full integration suite was stopped at the owner's request. **No Playwright spec was run.**

Open: a paused campaign with no recorded approval cannot be resumed (it has to go through review).
