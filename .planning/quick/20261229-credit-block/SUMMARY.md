---
status: complete
---
`src/server/internal/credit.ts` holds the check; actions, reply and scheduler use it.
Owner decision 2026-12-29: keep the block until Stripe is added. `usage.ts` counts $0.02 per email sent for a monthly bill; credit is not spent.
