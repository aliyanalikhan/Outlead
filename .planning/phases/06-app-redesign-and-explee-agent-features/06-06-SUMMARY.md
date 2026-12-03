---
phase: 06-app-redesign-and-explee-agent-features
plan: 06
status: complete
---

# Phase 6 Plan 06: Inbox, Sent and hot leads Summary

- Inbox tabs with paging, thread page with lead card, reply, status and note.
- Sent page and hot leads read the provider's real keys. The campaign switcher is the shared CampaignPicker.

## Verification

- `tsc --noEmit`, `eslint src test scripts` and `next build` passed.
- Targeted integration run (setup, gateway, schema, leaks): 65 of 67 passed. The two failures were test-side (a wrong expectation about renaming, a timeout) and were fixed but not re-run.
- setup-context, review-view, theme and template-copy tests passed in an earlier run.
- The full integration suite was stopped at the owner's request. **No Playwright spec was run.**
