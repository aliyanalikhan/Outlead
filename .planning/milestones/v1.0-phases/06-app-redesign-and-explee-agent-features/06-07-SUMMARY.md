---
phase: 06-app-redesign-and-explee-agent-features
plan: 07
status: complete
---

# Phase 6 Plan 07: Setup pages Summary

- Company profile, Targeting (two-step re-aim warning), Schedule, Auto-replies, Email sequence with My copy and preview.

## Verification

- `tsc --noEmit`, `eslint src test scripts` and `next build` passed.
- Targeted integration run (setup, gateway, schema, leaks): 65 of 67 passed. The two failures were test-side (a wrong expectation about renaming, a timeout) and were fixed but not re-run.
- setup-context, review-view, theme and template-copy tests passed in an earlier run.
- The full integration suite was stopped at the owner's request. **No Playwright spec was run.**

## Pending owner verification (real provider)

1. Company profile: save with a campaign selected; the dashboard instructions begin with the company facts block and keep your own text.
2. Email sequence: edit instructions, follow-ups and language; reload; try more than 3,000 characters in total.
3. Targeting: change the role; warning appears, Cancel saves nothing; after saving the campaign returns to review and sends nothing without approval.
4. Schedule: untick a day and save; confirm in the dashboard.
5. Auto-replies: turn on, pick a delay, add a CC; only reply settings changed, auto-manage still off.
6. My copy: own subject and body with {{first_name}}; preview uses it; an unknown variable shows a warning.

## Open issues

- CSV lead import calls an endpoint the provider spec does not have; it must be reworked, and gated on approval, before shipping.
- Find leads at budget 0 is unconfirmed (see the owner check script).
- The campaign status read is limited to about once a minute, so Find leads right after a page load may report busy.
- Confirm the hosting plan allows maxDuration 120.
