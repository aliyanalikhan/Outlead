---
phase: 01-platform-foundation
plan: 04
status: complete
completed: 2026-12-01
requirements-completed: []
---

# Plan 01-04 Summary: landing page and demo requests

`/` has every section with the UI-SPEC copy, a session-aware header, a footer linking the legal pages, and a "Book a demo" form that emails the owner with Reply-To, protected by a honeypot and per-address and daily limits.

**All landing copy is a draft for the owner to edit (D-09).**

## Verification

- `npx vitest run`: 32 passed. `npx playwright test`: 40 passed. `tsc` and `eslint` pass.
- Landing page looked at by eye in full-page captures (desktop and 375 px).
- Not checked: a real email through Resend (file sink only), 768 px layout.

## Claims the owner should confirm before launch

"Hundreds of millions of B2B contacts", managed sending with daily limits, cost shown before any paid action, and analytics with credit spend describe features that are not built yet or depend on the data partner.

## Deviations

- Removed the unused starter images in `public/`.
- Added `nav-links.ts`; message line breaks are normalised so the 2,000 limit matches the browser's count.

## Known limit

- The 100-per-day demo cap is global: a flood from many addresses blocks real requests for the rest of the day.
