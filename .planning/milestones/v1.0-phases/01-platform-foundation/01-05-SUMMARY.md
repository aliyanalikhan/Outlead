---
phase: 01-platform-foundation
plan: 05
status: complete
completed: 2026-12-01
requirements-completed: []
---

# Plan 01-05 Summary: legal pages and app shell

`/terms`, `/privacy` and `/acceptable-use` are public drafts carrying the shared policy version. `/app` has the six-item sidebar, locked empty states, subscribe banner, Billing and Settings, a phone navigation sheet, and logout from every page.

## Verification

- `npx playwright test`: 33 passed. `tsc` and `eslint` pass.
- Leads page looked at by eye on desktop and 375 px.

## For the pre-launch lawyer review

Placeholders left visible:
- `[Postal address to be added]`: Terms (Who we are), Privacy (Who is responsible), AUP (Report abuse), email footer.
- `[Governing law to be confirmed]`: Terms (Governing law and contact).

Statements the owner and lawyer must confirm are true, none verified:
- Privacy: standard contractual clauses (or another mechanism) cover international transfers.
- Privacy: no fixed retention periods are stated.
- Privacy: whether Design Khan is controller or processor for business contact data is not stated.
- Terms: 18+ and business use only; liability capped at 12 months of fees; credits have no cash value.
- Privacy: one cookie only. Revisit if analytics or checkout scripts add more.

## Deviations

- Removed the sidebar's state cookie and Ctrl+B shortcut from the shadcn component (desktop sidebar is always open; the Privacy Policy lists one cookie).
- Added `page-title.tsx`; logout shows an error instead of "logged out" if the sign-out request fails.

AUTH-04 and COMP-03 are re-checked on production in Plan 07.
