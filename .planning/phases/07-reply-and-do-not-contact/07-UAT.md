---
status: testing
phase: 07-reply-and-do-not-contact
source: [07-VERIFICATION.md]
started: 2026-12-21
updated: 2026-12-21
---

## Current Test

number: 1
name: Real reply from a connected sending account, including a thread whose latest message is an auto-reply
expected: |
  One email only, in the same conversation, from the shown address; row moves from Needs reply to Replied; a new message from the lead moves it back
awaiting: user response

## Tests

### 1. Real reply from a connected sending account, including a thread whose latest message is an auto-reply
expected: One email only, in the same conversation, from the shown address; row moves from Needs reply to Replied; a new message from the lead moves it back
result: [pending]

### 2. Draft, sending state and success state in the reply box
expected: Draft survives the 60-second refresh and never carries to another lead; button shows 'Sending…' and ignores repeat presses; then an empty box and 'Sent.'
result: [pending]

### 3. /app/suppression in internal mode at 1440px and 375px: add emails, domains and one bad line, remove one entry
expected: Bad line stays in the box; unsubscribe and bounce rows read Permanent; layout matches the design's setup pages
result: [pending]

### 4. Compare the inbox conversation screen with the design at 1440px
expected: Matches apart from the listed deviations
result: [pending]

### 5. Provider-mode inbox, Sent page and single conversation page
expected: Reply, blocked notice and lead status form work as before
result: [pending]

### 6. Apply drizzle/0016_answered_at.sql to production before deploying
expected: campaign_leads.answered_at and outreach_messages.mailbox_email exist
result: [pending]

### 7. Decide on WR-11, WR-17 and WR-01 from 07-REVIEW.md
expected: A fix plan, or a written acceptance
result: [pending]

### 8. Review the judgment-tier prohibitions in 07-VERIFICATION.md
expected: Owner agrees with each verdict
result: [pending]

### 9. Import leads from a dataset, search and the finder
expected: Only cells holding one bare email address are stored as a lead's email
result: [pending]

### 10. Sending accounts page label
expected: The recorded sync time is labelled 'Last checked'
result: [pending]

## Summary

total: 10
passed: 0
issues: 0
pending: 10
skipped: 0
blocked: 0

## Gaps
