---
phase: 07-reply-and-do-not-contact
reviewed: 2026-12-21T13:17:23Z
depth: standard
files_reviewed: 31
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
  - src/server/internal/ai.ts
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
  warning: 17
  info: 7
  total: 25
status: issues_found
---

# Phase 7: Code Review Report (re-review after gap plan 07-06)

**Reviewed:** 2026-12-21T13:17:23Z
**Depth:** standard
**Files Reviewed:** 31
**Status:** issues_found

## Summary

The three targeted findings are fixed for the cases they described. The WR-12 fix introduces one regression (CR-06): an opt-out typed below a quote in an HTML-only reply is now lost.

| Earlier finding | Verdict | Evidence |
|---|---|---|
| CR-05 sync never advances | Fixed | Position is saved after each handled message, and reading starts at the account's first use. A single message that cannot be recorded still holds the mailbox (WR-17). |
| WR-12 false unsubscribes | The three cases are fixed | Blockquotes and our sent subjects are removed, phrases match whole words. Signature and footer text still counts (WR-12, narrowed). Introduces CR-06. |
| WR-13 errored mailbox / one bad recipient | Mostly fixed | Errored mailboxes are synced, connection failures self-heal, a `5.1.x`/`5.2.x` refusal bounces only the lead. Other refusals can still error every mailbox (WR-13, narrowed), and 4xx refusals can stall a campaign (WR-16). |

This round covered the diff `774cf35..HEAD` under `src` and `test` (six files) and the code it calls. The other files are unchanged since the last review, and their findings are carried over.

The 18 unit tests pass. The integration tests were not run, because the test harness loads `.env.local`. CR-06 was reproduced by running the current functions on sample messages, and compared with `774cf35`.

Finding IDs are kept. New ones are CR-06, WR-16 and WR-17.

## Critical Issues

### CR-06: An opt-out typed below the quote in an HTML reply is now ignored (introduced by 07-06)

**File:** `src/server/internal/inbox-sync.ts:39-52, 100-107, 217`
**Issue:** `dropBlockquotes` removes the quote and leaves no `>` line, so `stripQuoted` takes its "cut at the attribution" path. Real clients put "On ... wrote:" above the blockquote, so everything after it is thrown away, including what the lead typed below or between the quotes.

For `<div>On Mon, ... Me wrote:<br></div><blockquote>Hi Pat.</blockquote><div>Please unsubscribe me</div>`, the lead's own words come out as `""` and the tag is `interested`. No do-not-contact entry is added, so later campaigns email them again. At `774cf35` the same single-line HTML was tagged `unsubscribe`. This also breaks the 07-06 must-have "an opt-out the lead typed, above or below a quote, still blocks".

The test `keeps what is typed below the quote` passes only because its sample has no attribution line.
**Fix:** Leave a quote marker where the blockquote was, so only the attribution line is removed:
```ts
// in dropBlockquotes
return part[1] === "/" ? "\n" : "\n>\n";
```
On a scratch copy this returns the typed line for top-posted, bottom-posted and interleaved replies. A blockquote in a signature would then keep quoted history that has no blockquote of its own, so emit the marker only when the text before it ends in an attribution if that matters. Add the attribution line to the test.

## Warnings

### WR-01: A sent reply can be reported as failed, inviting a second send (open)

**File:** `src/server/internal/reply.ts:92-135`
**Issue:** After SMTP succeeds, a failure in the transaction or in `markMailboxSent` reaches `runAction`, which says "Something went wrong. Please try again". Retrying emails the lead again. An SMTP timeout after the server accepted the message says "wasn't sent". There is no duplicate guard, so two tabs both send.
**Fix:** Catch post-send errors and say the message was sent and must not be resent. Do not let `markMailboxSent` fail the action. Refuse an identical body to the same lead within a short window, checked under a row lock. Word the SMTP error "We couldn't confirm your message was sent".

### WR-02: Subject and In-Reply-To come from whatever message sorts last (open)

**File:** `src/server/internal/reply.ts:85-90`; `src/server/internal/inbox-sync.ts:219-220`
**Issue:** If the latest inbound is an auto-reply, the subject becomes `Re: Automatic reply: ...`, which breaks the thread in Gmail. Inbound `sentAt` is the sender's `Date` header, so a skewed clock can pin an old or future message as "latest".
**Fix:** Take the subject from the first outbound message. Cap inbound `sentAt` at `now`, and skip out-of-office messages when choosing `inReplyTo`.

### WR-03: The reply can go to a different person than the one shown as writing (open)

**File:** `src/server/internal/reply.ts:95`; `src/components/inbox/internal-thread.tsx:77, 103`
**Issue:** A colleague or alias replying in-thread is attached to the lead and shown by address. The reply still goes to `lead.email`, and the composer shows only "From".
**Fix:** Show "To {lead.email}" in the composer and warn when the latest inbound `fromEmail` differs.

### WR-04: Rotation can make the reply come from an account the lead did not write to (open)

**File:** `src/server/internal/reply.ts:49-56`; `src/server/internal/scheduler.ts:81`
**Issue:** Follow-ups use whichever mailbox is least recently used. If step 1 went from A, step 2 from B, and the lead answered step 1 to A, the manual reply goes from B.
**Fix:** Prefer the `mailboxId` of the latest inbound message, then the last outbound. Better, make follow-ups stick to `assignedMailboxId`.

### WR-05: A reply stops the sequence in one campaign only (open)

**File:** `src/server/internal/inbox-sync.ts:189-198, 245-256`; `src/server/internal/reply.ts:126`
**Issue:** Leads are unique per campaign and email. When the same person is in two campaigns, an incoming or manual reply clears `nextSendAt` on one row and the other keeps sending follow-ups.
**Fix:** Stop every `campaign_leads` row with the same `accountId` and lowercased email.

### WR-06: Block, then remove, can resume a sequence that looked stopped (open)

**File:** `src/server/internal/suppression.ts:66-91`; `src/server/internal/scheduler.ts:121-132`
**Issue:** A lead is stopped only when a tick claims it: one per campaign per tick, and only when due. Removing a domain block before then resumes the untouched leads, though the dialog says stopped follow-ups stay stopped. The tests run a tick before removing, so they miss this.
**Fix:** In `blockEntries`, set matching `pending` and `contacted` leads of this account to `completed` with `nextSendAt: null` in the same transaction as the insert.

### WR-07: A block or pause added during personalization is ignored (open)

**File:** `src/server/internal/scheduler.ts:121, 188-196`
**Issue:** Suppression is checked before the model call, which can take 45 s across three providers. The later check looks only at the lead's `status` and `nextSendAt`, which a new do-not-contact entry or campaign pause does not change.
**Fix:** Run `suppressionHits` and re-read campaign and account status next to that final check, just before `sendViaMailbox`.

### WR-08: A repeated Message-ID across accounts drops the second customer's copy (open)

**File:** `src/db/app-schema.ts:478`; `src/server/internal/inbox-sync.ts:242`
**Issue:** `message_id` is unique across all accounts. If one email reaches two accounts, the second insert is skipped: that customer never sees it and `answeredAt` is not cleared.
**Fix:** Make the index unique on `(account_id, message_id)` and target both columns in `onConflictDoNothing`.

### WR-09: Old opt-outs can still be removed or missed, and old false ones stay (open)

**File:** `drizzle/0016_answered_at.sql`
**Issue:** The old code inserted unsubscribe entries with `onConflictDoNothing`, so an earlier manual entry kept reason `manual` and can be removed. Opt-outs sent from another address never blocked `lead.email`. False unsubscribes created by the old quoted-text bug are permanent with no repair.
**Fix:** Backfill an `unsubscribe` entry for every lead with `lead_tag = 'unsubscribe'`, updating `manual` rows. Before that, re-run the current stripping plus the heuristic over stored inbound messages and clear the false ones.

### WR-10: Weak bounce detection creates permanent blocks (open)

**File:** `src/server/internal/inbox-sync.ts:17-36, 159-168`
**Issue:** A matching subject alone ("undeliverable", "returned mail") makes any message a bounce, and the first address in its body is blocked for good. Only the login address is excluded, so an alias can be blocked while the failed recipient keeps receiving follow-ups.
**Fix:** Require a mailer-daemon or postmaster sender, exclude `sendingAddress(mailbox)`, and block only an address this account has sent to.

### WR-11: Encoded bodies hide opt-outs (open, existed before this phase)

**File:** `src/server/internal/inbox-sync.ts:58-76`
**Issue:** Base64 bodies are never decoded. A base64 "please unsubscribe me" is stored as gibberish, tagged `interested` and no block is added. HTML entities are not decoded either, so `remove&nbsp;me` does not match.
**Fix:** Parse MIME with `mailparser` before classifying and storing.

### WR-12: Signature and footer text can still unsubscribe a lead permanently (narrowed)

**File:** `src/server/internal/ai.ts:165-169`; `src/server/internal/inbox-sync.ts:217`
**Issue:** The whole unquoted body counts as the lead's words. "Tuesday works" followed by a signature line "To unsubscribe from our newsletter click here" is tagged `unsubscribe`, which cannot be undone. A passing mention ("our unsubscribe rate") does the same.
**Fix:** Cut at the `-- ` signature delimiter before classifying, and ignore "unsubscribe" inside footer phrasing such as "to unsubscribe ... click".

### WR-13: One lead can still error every mailbox (narrowed)

**File:** `src/server/internal/scheduler.ts:34-42, 101, 253-269`
**Issue:** `refusedRecipient` returns `null` for `5.3.x`, `5.4.x` and `5.7.x` refusals at `RCPT TO` (for example "554 5.7.1 Recipient address rejected: Access denied"), a `551` or `554` with no enhanced status, and any content rejection at `DATA`. Each errors the mailbox with no self-heal and leaves the lead due. A non-null `nextSendAt` sorts before the nulls, so after the 15-minute lease the same lead is claimed first with the next mailbox, until all are errored.

The same `catch` also covers the post-send transaction, so a database error after a successful send marks the mailbox errored.
**Fix:** Push the failed lead back on every failure so it cannot walk through the mailboxes (this also fixes WR-16), and give the send its own `try`.
```ts
if (refused !== "for_good") {
  await db
    .update(campaignLeads)
    .set({ nextSendAt: new Date(now.getTime() + 24 * 60 * 60 * 1000) })
    .where(and(eq(campaignLeads.id, lead.id), eq(campaignLeads.nextSendAt, lead.nextSendAt!)));
}
```

### WR-14: Broken mailboxes still delay other customers' opt-out processing (open)

**File:** `src/server/internal/inbox-sync.ts:353-362`; `src/app/api/cron/tick/route.ts:40`
**Issue:** The queue is shared by all accounts and read one at a time. Each unreachable host costs about 10 s of a 25 s window on its turn. Errored mailboxes now stay in the queue too (every 15 minutes, for ever). A failing paused mailbox shows no error, only "Last checked", so its owner does not know replies are unread.
**Fix:** Sync a few mailboxes concurrently, back off failing ones, and store `lastError` for paused mailboxes without changing `status`.

### WR-15: The internal tick and sync are abandoned without `waitUntil` (open)

**File:** `src/app/api/cron/tick/route.ts:40-47` (outside the listed files)
**Issue:** `within` rejects but the work carries on, and the route then returns. Only the provider path calls `waitUntil`. A send abandoned between SMTP accepting and the message being stored can be suspended, and the lead is emailed again after the 15-minute lease.
**Fix:** As on the provider path:
```ts
const tick = runInternalSendTick();
waitUntil(tick.catch(() => {}));
await within(started + 45_000, tick).catch(/* unchanged */);
```

### WR-16: Recipients refused with 4xx can stop a campaign from sending anything else

**File:** `src/server/internal/scheduler.ts:101, 262-263`
**Issue:** A 4xx at `RCPT TO` changes nothing, so the lead is retried after every 15-minute lease with no limit, ahead of all new leads, and only one lead is claimed per campaign per tick. If ticks are 15 minutes or more apart, one such lead is claimed every time. At 10-minute ticks, two are enough. Postfix answers a mistyped domain with `450 4.1.2 Domain not found`, so this is reachable with a custom SMTP server.
**Fix:** Back the lead off (the snippet in WR-13), and give up after a few attempts.

### WR-17: One message that cannot be recorded holds its mailbox for ever, reported as a connection failure

**File:** `src/server/internal/inbox-sync.ts:159-167, 223-257, 296-298, 323-325`
**Issue:** A throw from `handleMessage` keeps the position before that message. When the cause is the message itself, every run fails there and no later reply or opt-out is read. Inputs that reach the database unchecked (not run against a database here):
- A bounce address or `Message-ID` over about 2.7 KB exceeds the btree index row limit. The bounce case needs no matching lead, only a subject containing "undeliverable".
- A `Date` header with year 20000 becomes `+020000-...`, which Postgres refuses.

The `catch` also prefixes `CONNECTION_FAILED` to every error, so the user sees "Connection failed: Failed query: ..." with SQL in it. A paused mailbox shows nothing.
**Fix:** Bound the values and keep the prefix for IMAP errors only.
```ts
if (!failedAddr || failedAddr.length > 254) return null;
const messageId = (env?.messageId || `<imap-${mailbox.id}-${msg.uid}>`).slice(0, 998);
const msgDate = parsedDate <= now ? parsedDate : now; // NaN fails the comparison too
```

## Info

### IN-01: Sent page stops at 100 leads (open)

**File:** `src/app/app/sent/page.tsx:38, 57`
**Issue:** No pager, and the date shown is `repliedAt` even after a newer manual message.
**Fix:** Add `Pager` and show the newer date.

### IN-02: An unsubscribe after an answer disappears from "Replied" (open)

**File:** `src/server/internal/inbox-sync.ts:254`
**Issue:** A new message clears `answeredAt`, and status `unsubscribed` keeps the lead out of "Needs reply".
**Fix:** Keep `answeredAt` when the new message is an unsubscribe.

### IN-03: Text typed while sending is erased (open)

**File:** `src/components/inbox/thread-controls.tsx:34, 46`
**Issue:** The textarea stays editable during the send and is cleared afterwards.
**Fix:** Add `readOnly={pending}` to the textarea.

### IN-04: Domain blocks do not cover subdomains (open)

**File:** `src/server/internal/suppression.ts:12-27`
**Issue:** Blocking `rival.com` still allows `x@mail.rival.com`.
**Fix:** Match parent domains too, or say the match is exact.

### IN-05: Leads with a rejected address are completed with no reason shown (open)

**File:** `src/server/internal/scheduler.ts:114-119`; `src/server/internal/enrich.ts:33-35`
**Issue:** `z.email()` also rejects some real addresses (`a&b@x.com`, punycode top-level domains). Queued leads like these become `completed` silently.
**Fix:** Record a reason on the lead.

### IN-06: Overlapping ticks can exceed the warmup cap and send gap (open)

**File:** `src/server/internal/scheduler.ts:81`
**Issue:** The lease stops duplicate sends to one lead, but two ticks can still pick the same mailbox for different leads.
**Fix:** Claim the mailbox with a conditional update on `lastSentAt`.

### IN-07: Mail server host and port are unrestricted (open, existed before this phase)

**File:** `src/server/internal/actions.ts:37-40`
**Issue:** A user can point SMTP or IMAP at any host and port, and Test returns the raw error, which allows probing from the server.
**Fix:** Allow only ports 465, 587, 143 and 993, and reject private addresses.

---

_Reviewed: 2026-12-21T13:17:23Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
