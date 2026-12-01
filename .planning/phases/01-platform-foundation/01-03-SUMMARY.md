---
phase: 01-platform-foundation
plan: 03
status: complete
completed: 2026-12-01
requirements-completed: []
---

# Plan 01-03 Summary: sign-in screens and branded emails

Sign-up, log in, check-inbox with resend, verification result, forgot and reset password follow the UI-SPEC with the plan's four adjustments. Verification and reset emails use the branded layout.

## Verification

- `npx playwright test`: 20 passed (16 auth cases, tracer, 404). `tsc` and `eslint` pass.
- Screens captured at 375 px: sign-up, log in and check-inbox looked at by eye; no horizontal overflow on all five.
- Not checked: emails in a real mail client, keyboard focus styling by eye.

## For later plans

- Client error shape confirmed (A1): `error.status` and `error.code` as assumed.
- Shared form pieces: `src/components/auth/auth-ui.tsx` (`AuthCard`, `Field`, `fieldProps`, `FormAlert`, `SubmitButton`, `focusFirstError`, `LINK`).
- Button default and input are now 40 px / 16 px globally (UI-SPEC).
- `mailsFor` added to the e2e helpers.

## Deviations

- `src/lib/auth.ts` changed (not listed in the plan): every verification link is rewritten to land on `/verify-email/result`. Passing `callbackURL` on sign-in would make the client redirect by itself and bypass `safeNextPath`.
- `safeNextPath` also resolves the URL, which rejects tab/newline and dot-segment tricks.
- Added `auth-ui.tsx`, `expired-link.tsx`, and two e2e cases (path guard, 375 px).

AUTH-01 to AUTH-04 and COMP-03 stay open: logout (Plan 05), legal pages (Plan 04) and real email (Plans 06-07) remain.
