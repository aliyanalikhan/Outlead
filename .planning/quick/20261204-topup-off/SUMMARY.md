---
status: complete
---
# Summary

Online top-up is off (`TOPUP_ENABLED = false` in `src/content/pricing.ts`) until Paddle verifies the account.
Billing shows the balance and a contact line; the owner adds credit in /app/admin. Set the flag to true to restore.

`tsc --noEmit` passes; billing page checked locally. Playwright specs updated, not run.
