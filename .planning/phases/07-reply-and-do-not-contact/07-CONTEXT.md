# Phase 7: Reply and Do Not Contact - Context

**Gathered:** 2026-12-21
**Status:** Ready for planning

<domain>
## Phase Boundary

In `OUTREACH_PROVIDER=internal` mode, a customer answers a lead from `/app/inbox` and manages blocked emails and domains at `/app/suppression`. Requirements RPLY-01..03, SUPP-01. Explee paths stay intact. No attachments, cc or AI drafts. Customer-facing text names no vendor.
</domain>

<decisions>
## Implementation Decisions

### Who can be replied to
- **D-01:** Any lead already emailed can be messaged, including silent leads in the Sent tab. Never a lead that unsubscribed, bounced or is on the do-not-contact list (server refuses).
- **D-02:** A manual message to a silent lead stops their automated sequence.
- **D-03:** A silent lead stays under Sent after a manual message. "Replied" means the lead wrote back and the user answered; a new message from the lead moves them back to "Needs reply".

### Sending account limits
- **D-04:** A manual reply always sends, even at the daily warmup cap, and counts toward today's total.
- **D-05:** The reply goes only from the account that contacted the lead. A paused account can still send replies. If it is broken or removed, refuse, name the account and link to Sending accounts. No picking another account.

### Removing blocks
- **D-06:** Only manually added entries can be removed. Bounce and unsubscribe entries are permanent.
- **D-07:** Removing a block never restarts a stopped sequence.

### Do-not-contact screen
- **D-08:** One list of emails and domains with reason and date added. One box above it takes many lines and detects email vs domain. No named lists and no tabs in internal mode.

### Claude's Discretion
Empty states, error copy, paging of the block list, how "answered" is stored.
</decisions>

<canonical_refs>
## Canonical References

- `.planning/ROADMAP.md` (Phase 7 goal and success criteria)
- `.planning/REQUIREMENTS.md` (RPLY-01..03, SUPP-01, out of scope)

No external specs.
</canonical_refs>

<code_context>
## Existing Code Insights

- `src/app/app/inbox/page.tsx`: internal branch renders the thread read-only; no reply box.
- `src/components/inbox/thread-controls.tsx` `ReplyForm` and `src/server/inbox/actions.ts` `sendReplyAction`: provider path only (numeric campaignId, gateway `sendReply`).
- `src/app/app/suppression/page.tsx` + `suppression-form.tsx` + `src/server/suppression/actions.ts`: provider path only (named lists).
- `src/server/internal/service.ts`: `addInternalSuppression`, `listInternalSuppression`, `listInternalInbox` (need_reply = status `replied`; replied = `replied|unsubscribed`), `getInternalLeadWithMessages`. No remove function.
- `src/server/internal/mailer.ts` `sendViaMailbox` already takes `inReplyTo` and `references`.
- `src/server/internal/scheduler.ts`: `isSuppressed`; a suppressed lead is marked `unsubscribed` even when the entry is manual or bounce; outbound messages record `fromEmail: mailbox.email` although the mail is sent from `mailbox.fromEmail` alias when set (conflicts with success criterion 2).
- `src/server/internal/inbox-sync.ts`: inbound matches by In-Reply-To, then sender email, and sets status `replied`; bounces and unsubscribes write suppression entries.
</code_context>

<specifics>
## Specific Ideas

None.
</specifics>

<deferred>
## Deferred Ideas

None.
</deferred>
