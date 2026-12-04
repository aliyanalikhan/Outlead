---
status: complete
---
# Summary

/app/admin has an add/remove-credit form per customer (up to $10,000, reason required, reserved credit cannot be removed)
and a markup form per priced action. `updateMarkup` now reads the provider cost from the current price row.

`test/integration/admin.test.ts` passes; `tsc --noEmit` passes. Forms not checked in a browser.
Done inline, without planner or executor agents.
