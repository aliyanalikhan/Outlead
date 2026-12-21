---
phase: 07-reply-and-do-not-contact
reviewed: 2026-12-21T07:30:00Z
depth: standard
files_reviewed: 30
files_reviewed_list:
  - drizzle/0016_answered_at.sql
  - src/app/app/hot-leads/page.tsx
  - src/app/app/sent/page.tsx
  - src/app/app/inbox/page.tsx
  - src/app/app/inbox/[campaignId]/[personId]/page.tsx
  - src/app/app/mailboxes/page.tsx
  - src/app/app/suppression/page.tsx
  - src/components/app-shell/nav-items.ts
  - src/components/inbox/conversations.tsx
  - src/components/inbox/internal-thread.tsx
  - src/components/inbox/thread-controls.tsx
  - src/components/inbox/thread-view.tsx
  - src/components/suppression/blocklist.tsx
  - src/db/app-schema.ts
  - src/server/internal/actions.ts
  - src/server/internal/discover.ts
  - src/server/internal/enrich.ts
  - src/server/internal/inbox-sync.ts
  - src/server/internal/mailboxes.ts
  - src/server/internal/mailer.ts
  - src/server/internal/reply.ts
  - src/server/internal/scheduler.ts
  - src/server/internal/service.ts
  - src/server/internal/suppression.ts
  - test/integration/internal-inbox.test.ts
  - test/integration/internal-reply.test.ts
  - test/integration/internal-suppression.test.ts
  - test/integration/internal-sync.test.ts
  - test/setup/internal.ts
  - test/unit/internal-pipeline.test.ts
findings:
  critical: 1
  warning: 15
  info: 7
  total: 23
status: issues_found
---

# Phase 7: Code Review Report (re-review after gap plans 07-04 and 07-05)

**Reviewed:** 2026-12-21T07:30:00Z
**Depth:** standard
**Files Reviewed:** 30
**Status:** issues_found

## Summary

The four earlier blockers are fixed for the cases they described. CR-01 and CR-02 leave narrower problems behind (WR-12, WR-14). One blocker was found that the earlier review missed: inbox sync saves its position only after reading the whole mailbox. All earlier warnings and info items are still open.

| Earlier finding | Verdict | Evidence |
|---|---|---|
| CR-01 quoted text unsubscribes a lead | Fixed for `text/plain` replies | `stripQuoted` runs before `classifyReply`. HTML-only replies still keep the quote (WR-12). |
| CR-02 broken mailbox starves the sync queue | Fixed | `lastSyncedAt` is written before connecting, and IMAP has 10/10/15 s timeouts. ImapFlow 2.15.1 re-arms the socket timer while a fetched row is being processed, so slow classification does not trip it. Delay across accounts remains (WR-14). |
| CR-03 one cell sends to several recipients | Fixed | `isOneAddress` is applied in the scheduler, in `reply.ts` and on every `campaignLeads` insert path. |
| CR-04 overlapping ticks send a step twice | Fixed | The 15-minute lease on `nextSendAt` is written inside the locking transaction and the claim filter excludes it. |

Tests were read, not run. The classification cases in WR-12 were reproduced by running `extractPlainText`, `stripQuoted` and `heuristicClassifyReply` on sample messages.

Finding IDs from the earlier review are kept. New ones are CR-05, WR-12 to WR-15 and IN-05 to IN-07.

## Critical Issues

### CR-05: A mailbox that cannot be read in one run never advances, so its new replies and opt-outs are never processed (existed before this phase)

**File:** `src/server/internal/inbox-sync.ts:107-115, 222-225`
**Issue:** `lastImapUid` is saved only after the whole fetch loop finishes. A newly added mailbox starts at 0, so the first run fetches `1:*` with full message source. If that does not finish before the function is stopped (60 s), nothing is saved and the next run starts again at UID 1. A mailbox too large to read in that time never gets past its oldest messages. New replies, bounces and unsubscribes are never read while the scheduler keeps sending. The 07-04/07-05 changes do not address this.

The same full-history read also treats mail from before the account was connected as campaign replies: an old message from a lead's address marks the lead `replied` before the first email, and old bounce notices add permanent blocks.
**Fix:** Start a new mailbox at its current end, and save progress per message.
```ts
// lastImapUid === 0: skip history
const box = client.mailbox;
if (mailbox.lastImapUid === 0 && box) {
  await db.update(mailboxes).set({ lastImapUid: box.uidNext - 1 }).where(eq(mailboxes.id, mailbox.id));
  // nothing to fetch on this run
}
// in the loop, after a message is fully handled (including suppression inserts)
await db.update(mailboxes).set({ lastImapUid: msg.uid }).where(eq(mailboxes.id, mailbox.id));
```
Every `continue` path must record progress too. If replies that arrived before the first sync matter, use an IMAP `since: mailbox.createdAt` search instead of jumping to `uidNext`.

## Warnings

### WR-01: A sent reply can be reported as failed, inviting a second send (open)

**File:** `src/server/internal/reply.ts:92-135`
**Issue:** After SMTP succeeds, a failure in the transaction or in `markMailboxSent` reaches `runAction`, which says "Something went wrong. Please try again". Retrying emails the lead again. An SMTP timeout after the server accepted the message says "wasn't sent". There is no duplicate guard, so two tabs both send.
**Fix:** Catch post-send errors and say the message was sent and must not be resent. Do not let `markMailboxSent` fail the action. Refuse an identical body to the same lead within a short window, checked under a row lock. Word the SMTP error "We couldn't confirm your message was sent".

### WR-02: Subject and In-Reply-To come from whatever message sorts last (open)

**File:** `src/server/internal/reply.ts:85-90`; `src/server/internal/inbox-sync.ts:169-170`
**Issue:** If the latest inbound is an auto-reply, the subject becomes `Re: Automatic reply: ...`, which breaks the thread in Gmail. Inbound `sentAt` is the sender's `Date` header, so a skewed clock can pin an old or future message as "latest".
**Fix:** Take the subject from the first outbound message. Cap inbound `sentAt` at `now`, and skip out-of-office messages when choosing `inReplyTo`.

### WR-03: The reply can go to a different person than the one shown as writing (open)

**File:** `src/server/internal/reply.ts:95`; `src/components/inbox/internal-thread.tsx:77, 103`
**Issue:** A colleague or alias replying in-thread is attached to the lead and shown by address. The reply still goes to `lead.email`, and the composer shows only "From".
**Fix:** Show "To {lead.email}" in the composer and warn when the latest inbound `fromEmail` differs.

### WR-04: Rotation can make the reply come from an account the lead did not write to (open)

**File:** `src/server/internal/reply.ts:49-56`; `src/server/internal/scheduler.ts:59`
**Issue:** Follow-ups use whichever mailbox is least recently used. If step 1 went from A, step 2 from B, and the lead answered step 1 to A, the manual reply goes from B.
**Fix:** Prefer the `mailboxId` of the latest inbound message, then the last outbound. Better, make follow-ups stick to `assignedMailboxId`.

### WR-05: A reply stops the sequence in one campaign only (open)

**File:** `src/server/internal/inbox-sync.ts:156-164, 195-206`; `src/server/internal/reply.ts:126`
**Issue:** Leads are unique per campaign and email. When the same person is in two campaigns, an incoming or manual reply clears `nextSendAt` on one row and the other keeps sending follow-ups.
**Fix:** Stop every `campaign_leads` row with the same `accountId` and lowercased email.

### WR-06: Block, then remove, can resume a sequence that looked stopped (open)

**File:** `src/server/internal/suppression.ts:66-91`; `src/server/internal/scheduler.ts:99-110`
**Issue:** A lead is stopped only when a tick claims it: one per campaign per tick, and only when due. Removing a domain block before then resumes the untouched leads, though the dialog says stopped follow-ups stay stopped. The tests run a tick before removing, so they miss this.
**Fix:** In `blockEntries`, set matching `pending` and `contacted` leads of this account to `completed` with `nextSendAt: null` in the same transaction as the insert.

### WR-07: A block or pause added during personalization is ignored (open)

**File:** `src/server/internal/scheduler.ts:99, 166-174`
**Issue:** Suppression is checked before the model call, which can take 45 s across three providers. The later check looks only at the lead's `status` and `nextSendAt`, which a new do-not-contact entry or campaign pause does not change.
**Fix:** Run `suppressionHits` and re-read campaign and account status next to that final check, just before `sendViaMailbox`.

### WR-08: A repeated Message-ID across accounts drops the second customer's copy (open)

**File:** `src/db/app-schema.ts:478`; `src/server/internal/inbox-sync.ts:192`
**Issue:** `message_id` is unique across all accounts. If one email reaches two accounts, the second insert is skipped: that customer never sees it and `answeredAt` is not cleared.
**Fix:** Make the index unique on `(account_id, message_id)` and target both columns in `onConflictDoNothing`.

### WR-09: Old opt-outs can still be removed or missed, and old false ones stay (open)

**File:** `drizzle/0016_answered_at.sql`
**Issue:** The old code inserted unsubscribe entries with `onConflictDoNothing`, so an earlier manual entry kept reason `manual` and can be removed. Opt-outs sent from another address never blocked `lead.email`. False unsubscribes created by the old quoted-text bug are permanent with no repair.
**Fix:** Backfill an `unsubscribe` entry for every lead with `lead_tag = 'unsubscribe'`, updating `manual` rows. Before that, re-run `stripQuoted` plus the heuristic over stored inbound messages and clear the false ones.

### WR-10: Weak bounce detection creates permanent blocks (open)

**File:** `src/server/internal/inbox-sync.ts:14-33, 124-135`
**Issue:** A matching subject alone ("undeliverable", "returned mail") makes any message a bounce, and the first address in its body is blocked for good. Only the login address is excluded, so an alias can be blocked while the failed recipient keeps receiving follow-ups.
**Fix:** Require a mailer-daemon or postmaster sender, exclude `sendingAddress(mailbox)`, and block only an address this account has sent to.

### WR-11: Encoded bodies hide opt-outs (open, existed before this phase)

**File:** `src/server/internal/inbox-sync.ts:36-49`
**Issue:** Base64 bodies are never decoded. A base64 "please unsubscribe me" is stored as gibberish, tagged `interested` and no block is added.
**Fix:** Parse MIME with `mailparser` before classifying and storing.

### WR-12: Permanent false unsubscribes are still possible (remainder of CR-01)

**File:** `src/server/internal/inbox-sync.ts:36-49, 73-81, 167`; `src/server/internal/ai.ts:165-169`
**Issue:** Three reproduced cases, each tagged `unsubscribe` with no way to undo it:
1. HTML-only reply: tags become spaces, so "On ... wrote:" is not on its own line and there is no `>`. The quoted "Reply unsubscribe to opt out" is kept.
2. The subject is not stripped. "Re: Cut your unsubscribe rate" (our own subject) with body "Tuesday works".
3. The phrases have no word boundaries. "Can your tool remove metadata?" matches `remove me`.

Each needs particular wording, so this is rated below CR-01.
**Fix:**
```ts
const OPT_OUT = /\b(unsubscribe|remove me|stop emailing|take me off|do not contact|opt out)\b/;
// inbox-sync: a "Re:" subject is our own text
classifyReply(/^\s*re:/i.test(subject) ? "" : subject, stripQuoted(bodyText));
```
For HTML, turn `<blockquote>...</blockquote>` into nothing and block-level tags into newlines before stripping tags (`mailparser`, as in WR-11, helps here).

### WR-13: An errored mailbox stops reading replies, and one bad recipient can error every mailbox

**File:** `src/server/internal/scheduler.ts:231-233`; `src/server/internal/inbox-sync.ts:230, 245`
**Issue:** Any send failure, including a server rejecting one recipient, marks the mailbox `error`. So does any IMAP failure on an active mailbox, and the new 10 s and 15 s timeouts make a short network fault enough. Errored mailboxes are never synced until someone clicks Test. Unsubscribes sent to them go unread while the account's other mailboxes keep emailing. The failing lead is never marked: after the lease it is retried with the next mailbox, ahead of all new leads (its non-null `nextSendAt` sorts before the nulls).
**Fix:** Mark the mailbox `error` only for authentication or connection failures. On a recipient rejection, mark the lead `bounced` or count attempts. Keep syncing errored mailboxes and clear the error when a sync succeeds.

### WR-14: Broken mailboxes still delay other customers' opt-out processing (remainder of CR-02)

**File:** `src/server/internal/inbox-sync.ts:252-262`; `src/app/api/cron/tick/route.ts:40`
**Issue:** The queue is shared by all accounts and read one at a time. Each unreachable host costs about 10 s of a 25 s window on every turn, and a paused one is retried for ever. Enough of them push healthy mailboxes back by many ticks while sending continues. A failing paused mailbox also shows no error, only "Last checked", so its owner does not know replies are unread.
**Fix:** Sync a few mailboxes concurrently, back off failing ones, and store `lastError` for paused mailboxes without changing `status`.

### WR-15: The internal tick and sync are abandoned without `waitUntil`

**File:** `src/app/api/cron/tick/route.ts:40-47` (outside the listed files)
**Issue:** `within` rejects but the work carries on, and the route then returns. Only the provider path calls `waitUntil`. A send abandoned between SMTP accepting and the message being stored can be suspended, and the lead is emailed again after the 15-minute lease.
**Fix:** As on the provider path:
```ts
const tick = runInternalSendTick();
waitUntil(tick.catch(() => {}));
await within(started + 45_000, tick).catch(/* unchanged */);
```

## Info

### IN-01: Sent page stops at 100 leads (open)

**File:** `src/app/app/sent/page.tsx:38, 57`
**Issue:** No pager, and the date shown is `repliedAt` even after a newer manual message.
**Fix:** Add `Pager` and show the newer date.

### IN-02: An unsubscribe after an answer disappears from "Replied" (open)

**File:** `src/server/internal/inbox-sync.ts:204`
**Issue:** A new message clears `answeredAt`, and status `unsubscribed` keeps the lead out of "Needs reply".
**Fix:** Keep `answeredAt` when the new message is an unsubscribe.

### IN-03: Text typed while sending is erased (open)

**File:** `src/components/inbox/thread-controls.tsx:34, 46`
**Fix:** Add `readOnly={pending}` to the textarea.

### IN-04: Domain blocks do not cover subdomains (open)

**File:** `src/server/internal/suppression.ts:12-27`
**Issue:** Blocking `rival.com` still allows `x@mail.rival.com`.
**Fix:** Match parent domains too, or say the match is exact.

### IN-05: Leads with a rejected address are completed with no reason shown

**File:** `src/server/internal/scheduler.ts:93-97`; `src/server/internal/enrich.ts:33-35`
**Issue:** `z.email()` also rejects some real addresses (`a&b@x.com`, punycode top-level domains). Queued leads like these become `completed` silently.
**Fix:** Record a reason on the lead.

### IN-06: Overlapping ticks can exceed the warmup cap and send gap

**File:** `src/server/internal/scheduler.ts:59`
**Issue:** The lease stops duplicate sends to one lead, but two ticks can still pick the same mailbox for different leads.
**Fix:** Claim the mailbox with a conditional update on `lastSentAt`.

### IN-07: Mail server host and port are unrestricted (existed before this phase)

**File:** `src/server/internal/actions.ts:37-40`
**Issue:** A user can point SMTP or IMAP at any host and port, and Test returns the raw error, which allows probing from the server.
**Fix:** Allow only ports 465, 587, 143 and 993, and reject private addresses.

---

_Reviewed: 2026-12-21T07:30:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
