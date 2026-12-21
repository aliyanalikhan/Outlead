---
phase: 07-reply-and-do-not-contact
reviewed: 2026-12-21T06:15:27Z
depth: standard
files_reviewed: 26
files_reviewed_list:
  - drizzle/0016_answered_at.sql
  - src/app/app/hot-leads/page.tsx
  - src/app/app/sent/page.tsx
  - src/app/app/inbox/page.tsx
  - src/app/app/inbox/[campaignId]/[personId]/page.tsx
  - src/app/app/suppression/page.tsx
  - src/components/app-shell/nav-items.ts
  - src/components/inbox/conversations.tsx
  - src/components/inbox/internal-thread.tsx
  - src/components/inbox/thread-controls.tsx
  - src/components/inbox/thread-view.tsx
  - src/components/suppression/blocklist.tsx
  - src/db/app-schema.ts
  - src/server/internal/actions.ts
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
findings:
  critical: 4
  warning: 11
  info: 4
  total: 19
status: issues_found
---

# Phase 7: Code Review Report

**Reviewed:** 2026-12-21T06:15:27Z
**Depth:** standard
**Files Reviewed:** 26
**Status:** issues_found

## Summary

The new reads and writes (thread, inbox list, reply, block, remove) are scoped by account; I found no way for one customer to read or change another's data through the Phase 7 screens or actions. The problems are elsewhere:

- A quoted footer can turn an interested reply into a permanent, unremovable unsubscribe.
- A broken paused mailbox can hold up inbox sync, including opt-out processing, for other customers.
- The scheduler can still email blocked addresses through a multi-address cell, and can send a step twice.

Tests were read but not run.

## Critical Issues

### CR-01: Quoted text is classified as the lead's own words, causing a permanent false unsubscribe

**File:** `src/server/internal/inbox-sync.ts:47-60, 146-147, 186-192` (with `src/server/internal/ai.ts`, `heuristicClassifyReply`)
**Issue:** `extractPlainText` keeps the quoted original. The heuristic matches `unsubscribe|stop emailing|opt out|remove me|do not contact` anywhere in subject or body, and returns before the model is asked. If our email or manual reply contains such a phrase (for example "reply unsubscribe to opt out"), a reply of "Sounds great, Tuesday works" that quotes it is tagged `unsubscribe`. Both addresses then get an `unsubscribe` entry, which D-06 makes permanent, and the composer refuses. Phase 7 adds free-text outbound messages and the permanence, so the false match now has no way back.
**Fix:** Classify only the new text; keep the full body for display.
```ts
export function stripQuoted(text: string) {
  const cut = text.search(/^(On [\s\S]{0,200}?wrote:\s*$|-{2,}\s*Original Message|_{10,}|From: .+\n(Sent|Date): )/m);
  return (cut < 0 ? text : text.slice(0, cut)).replace(/^>.*$/gm, "").trim();
}
const classification = await classifyReply(subject, stripQuoted(bodyText));
```
Add a test with a quoted opt-out footer.

### CR-02: A broken paused mailbox stays first in the sync queue and can starve every account

**File:** `src/server/internal/inbox-sync.ts:207-213, 225-229`; `src/app/api/cron/tick/route.ts:40`
**Issue:** Paused mailboxes are now synced, and a failing one is not marked `error`. Nothing updates its `lastSyncedAt`, so `asc nulls first` puts it at the head of the single global queue on every tick, for ever. The queue is sequential, shared by all accounts, and waited on for 25 s; `ImapFlow` gets no timeouts. A few paused mailboxes with revoked app passwords, or one with an unreachable `imapHost` (user-settable), can use up the window. Other customers' replies, bounces and unsubscribes then go unprocessed while the scheduler keeps sending.
**Fix:** Move a failed mailbox to the back of the queue whatever its status, and bound the connection.
```ts
} catch (err) {
  await db.update(mailboxes).set({ lastSyncedAt: now }).where(eq(mailboxes.id, mailbox.id));
  if (mailbox.status !== "paused") await markMailboxError(mailbox.id, msg);
  throw err;
}
// new ImapFlow({ ..., connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000 })
```
If `lastSyncedAt` is shown to users as "last synced", add a `lastAttemptedAt` column and order by that.

### CR-03: The scheduler sends one cell to several recipients, bypassing do-not-contact

**File:** `src/server/internal/scheduler.ts:80, 159-160` (the check exists only at `src/server/internal/reply.ts:74`)
**Issue:** `parseCsvLeads` accepts any cell containing `@`. With a website column, the MX check uses the website domain, so `a@acme.com; boss@rival.com` can be imported (Hunter may reject it only on imports of 25 rows or fewer). `suppressionHits` treats the whole string as one address, so neither address nor domain entries match. Nodemailer then splits on `;` or `,` and emails both (confirmed with `nodemailer/lib/addressparser`). Unsubscribed, bounced and blocked addresses can be emailed this way. Such a lead can still be queued from earlier imports.
**Fix:** Share the single-address check from `reply.ts` and apply it at send time and at import.
```ts
export const isOneAddress = (s: string) => /^[^\s@,;<>]+@[^\s@,;<>]+$/.test(s);
// scheduler, before suppressionHits
if (!isOneAddress(lead.email)) {
  await db.update(campaignLeads).set({ status: "completed", nextSendAt: null }).where(eq(campaignLeads.id, lead.id));
  skipped++;
  continue;
}
```

### CR-04: Overlapping ticks send the same step twice (existed before this phase)

**File:** `src/server/internal/scheduler.ts:59-77`
**Issue:** The `FOR UPDATE SKIP LOCKED` transaction commits without writing anything, so the lock is gone before the send. The new re-read at lines 148-156 compares `status` and `nextSendAt`, which both ticks see unchanged. Overlap is possible: `vercel.json` runs the tick at `0 3 * * *` and `.github/workflows/outreach-tick.yml` runs it every 10 minutes, including 03:00. It is listed in `deferred-items.md`; the code comment still says it cannot happen.
**Fix:** Lease the lead inside the claiming transaction and compare against the leased value afterwards.
```ts
const lease = new Date(now.getTime() + 15 * 60_000);
const [lead] = await db.transaction(async (tx) => {
  const [row] = await tx.select()/* unchanged */.for("update", { skipLocked: true });
  if (!row) return [];
  return tx.update(campaignLeads).set({ nextSendAt: lease }).where(eq(campaignLeads.id, row.id)).returning();
});
```
The existing `or(isNull, lte(nextSendAt, now))` filter then excludes leased rows.

## Warnings

### WR-01: A sent reply can be reported as failed, inviting a second send

**File:** `src/server/internal/reply.ts:103-134`
**Issue:** After SMTP succeeds, a failure in the transaction or in `markMailboxSent` (outside it) reaches `runAction`, which says "Something went wrong. Please try again". Retrying emails the lead again. If the transaction failed, the sent message is also unrecorded and follow-ups stay scheduled. An SMTP socket timeout after the server accepted the message says "wasn't sent". The server has no duplicate guard, so two tabs both send.
**Fix:** Catch post-send errors and say the message was sent and must not be resent; do not let `markMailboxSent` fail the action. Refuse an identical body to the same lead within a short window, checked under a row lock. Word the SMTP error "We couldn't confirm your message was sent".

### WR-02: Subject and In-Reply-To come from whatever message sorts last

**File:** `src/server/internal/reply.ts:76-83`
**Issue:** If the latest inbound is an auto-reply, the subject becomes `Re: Automatic reply: ...`, which breaks the thread in Gmail. Inbound `sentAt` is the sender's `Date` header (`inbox-sync.ts:148-149`), so a skewed clock can pin an old or future message as "latest".
**Fix:** Take the subject from the first outbound message (`Re: ${first.subject}`). Cap inbound `sentAt` at `now`, and skip out-of-office messages when choosing `inReplyTo`.

### WR-03: The reply can go to a different person than the one shown as writing

**File:** `src/server/internal/reply.ts:94`; `src/components/inbox/internal-thread.tsx:74-85`
**Issue:** A colleague or alias replying in-thread is attached to the lead, and the card shows their address. The reply still goes to `lead.email`, and the composer shows only "From", so the user thinks they are answering the writer.
**Fix:** Show "To {lead.email}" in the composer, and warn when the latest inbound `fromEmail` differs.

### WR-04: Rotation can make the reply come from an account the lead did not write to

**File:** `src/server/internal/reply.ts:46-54`; `src/server/internal/scheduler.ts:56`
**Issue:** Follow-ups use whichever mailbox is least recently used, not `assignedMailboxId`. If step 1 went from A, step 2 from B, and the lead answered step 1 to A, the manual reply goes from B.
**Fix:** Prefer the `mailboxId` of the latest inbound message, then fall back to the last outbound. Better, make follow-ups stick to `assignedMailboxId`.

### WR-05: A reply stops the sequence in one campaign only

**File:** `src/server/internal/inbox-sync.ts:120-143, 174-184`; `src/server/internal/reply.ts:125`
**Issue:** Leads are unique per campaign and email. When the same person is in two campaigns, an incoming or manual reply clears `nextSendAt` on one row. The other keeps sending automated follow-ups to someone already in conversation (D-02).
**Fix:** Clear the schedule, and mark non-replied rows so they are not claimed, for every `campaign_leads` row with the same `accountId` and lowercased email.

### WR-06: Block, then remove, can resume a sequence that looked stopped (D-07)

**File:** `src/server/internal/suppression.ts:82-112`; `src/server/internal/scheduler.ts:80-92`
**Issue:** A lead is stopped only when a tick claims it: one per campaign per tick, and only when due. Removing a domain block before then resumes the untouched leads, though the dialog says stopped follow-ups stay stopped. The test calls the tick before removing, so it misses this.
**Fix:** In `blockEntries`, set matching `pending` and `contacted` leads of this account to `completed` with `nextSendAt: null` in the same transaction as the insert.

### WR-07: A block or pause added during personalization is ignored

**File:** `src/server/internal/scheduler.ts:80, 147-156`
**Issue:** Suppression is checked before the model call, which can take up to 45 s across three providers. The later re-read looks only at the lead's `status` and `nextSendAt`, which a new do-not-contact entry or campaign pause does not change.
**Fix:** Move `suppressionHits` (and re-read campaign and account status) next to the final re-check, just before `sendViaMailbox`.

### WR-08: A repeated Message-ID across accounts drops the second customer's copy

**File:** `src/db/app-schema.ts` (`outreach_messages.message_id` unique); `src/server/internal/inbox-sync.ts:171-183`
**Issue:** The uniqueness is global. If one email reaches two accounts (the same inbox connected twice, or one message addressed to two customers), the second insert is skipped. That customer never sees the message, and `answeredAt` is not cleared, so the lead does not return to "Needs reply".
**Fix:** Make the index unique on `(account_id, message_id)` and target both columns in `onConflictDoNothing`.

### WR-09: Old opt-outs can still be removed or missed

**File:** `drizzle/0016_answered_at.sql`
**Issue:** The old code inserted unsubscribe entries with `onConflictDoNothing`, so an earlier manual entry kept reason `manual`. It can now be removed, and other campaigns can email that person. Old opt-outs sent from another address also never blocked `lead.email`.
**Fix:** Backfill in the migration: upsert an `unsubscribe` entry for the lead email of every lead with `lead_tag = 'unsubscribe'`, updating any `manual` row.

### WR-10: Weak bounce detection now creates permanent blocks

**File:** `src/server/internal/inbox-sync.ts:19-42, 103-113`
**Issue:** A matching subject alone ("undeliverable", "returned mail") makes any message a bounce, and the first address in its body is blocked and cannot be removed. Only the login is excluded, so an alias can be blocked while the failed recipient keeps receiving follow-ups.
**Fix:** Require a mailer-daemon or postmaster sender, exclude `sendingAddress(mailbox)`, and block only an address this account has actually sent to.

### WR-11: Encoded bodies hide opt-outs (existed before this phase)

**File:** `src/server/internal/inbox-sync.ts:47-60`
**Issue:** Base64 bodies are never decoded, and quoted-printable only has soft line breaks removed. A base64 "please unsubscribe me" is stored as gibberish and no block is added.
**Fix:** Parse MIME with a proper parser (`mailparser`) before classifying and storing.

## Info

### IN-01: Sent page stops at 100 leads

**File:** `src/app/app/sent/page.tsx:38`
**Issue:** No pager, although `hasMore` is returned; the date shown is `repliedAt` even after a newer manual message.
**Fix:** Add `Pager` and show the newer of the two dates.

### IN-02: An unsubscribe after an answer disappears from "Replied"

**File:** `src/server/internal/inbox-sync.ts:182`; `src/server/internal/service.ts:716-720`
**Issue:** A new message clears `answeredAt`, and status `unsubscribed` keeps the lead out of "Needs reply", so it is visible only under "Sent".
**Fix:** Keep `answeredAt` when the new message is an unsubscribe.

### IN-03: Text typed while sending is erased

**File:** `src/components/inbox/thread-controls.tsx:35-39`
**Issue:** The textarea stays editable during the send, and success calls `setBody("")`.
**Fix:** Add `readOnly={pending}`, as `BlockForm` does.

### IN-04: Domain blocks do not cover subdomains

**File:** `src/server/internal/suppression.ts:9-26`
**Issue:** Blocking `rival.com` still allows `x@mail.rival.com`; the page says "We never email these addresses or domains".
**Fix:** Match parent domains too (and in the `blocked` subquery), or say the match is exact.

---

_Reviewed: 2026-12-21T06:15:27Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
