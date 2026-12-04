---
status: complete
date: 2026-12-04
---

# Onboarding feedback: summary

- Overview shows an onboarding card until a company profile is saved: what the analysis found per campaign, a link to edit targeting, and the business questions prefilled from the first campaign.
- Company profile page is prefilled the same way while nothing is saved.
- Starting a lead search first writes the saved profile into that campaign's instructions (provider content check, up to 90 s; a refusal stops the search with a message).
- Pause, resume and archive/unarchive are in the campaign table. The API has no campaign delete.
- Overview points to "find leads" while every campaign is still before the search.
- Email sequence error: fewer provider calls per load, and refused or failed reads are now logged. Cause not confirmed against live.

## Checks
Type check and lint pass. Integration tests: 24 files / 212 tests passed in the full run; setup.test.ts 10/10 after fixing its new test.

Not run: Playwright, a browser check, deploy.
