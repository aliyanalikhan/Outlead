# Phase 07 deferred items

Found while executing 07-01. All existed before this phase and were not changed.

- `scheduler.ts` claim: `FOR UPDATE SKIP LOCKED` runs in a transaction that commits without marking the lead, so the lock is gone before the send. Two ticks that overlap can send the same step twice, despite the comment saying they cannot.
- `inbox-sync.ts` `extractBouncedEmail` skips only the mailbox login address, not its alias. A bounce body that names the alias first would block the alias instead of the failed recipient.
- `test/integration/schema.test.ts` "is enabled on every public table" expects 21 tables; there are 27.
- `scripts/test-db.mjs` loads `.env.local` into the test run, so a local `OUTREACH_PROVIDER=internal` makes the provider-path cron and account script tests fail. `test/setup/env.ts` could pin it.
- The sidebar shows a lock on `Inbox` and `Sent` for an account without credit, although the internal pages open (seen in the 07-02 screenshots).
