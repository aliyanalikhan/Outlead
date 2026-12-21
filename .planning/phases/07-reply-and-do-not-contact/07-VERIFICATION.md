---
phase: 07-reply-and-do-not-contact
verified: 2026-12-21T13:25:56Z
status: human_needed
score: 17/20 must-haves verified
behavior_unverified: 3
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 9/14
  gaps_closed:
    - "Replies and opt-outs are read from every connected account (CR-05)"
    - "A reply whose only opt-out phrase is in quoted text adds no do-not-contact entry (WR-12, HTML-only replies)"
  gaps_remaining: []
  regressions: []
behavior_unverified_items:
  - truth: "A reply sent from the inbox arrives at the lead in the same thread, from the sending account that contacted them"
    test: "Reply from a real connected sending account to a test lead you control; repeat for a lead whose latest message is an auto-reply"
    expected: "It arrives in the same conversation, from the address the composer showed"
    why_human: "Tests mock the mailer; only headers and account choice are proven"
  - truth: "A draft survives the 60-second refresh and never carries to another lead"
    test: "Type a draft, wait over 60 s, then open another lead"
    expected: "Draft is still there after the refresh; the other lead's box is empty"
    why_human: "The browser spec that exercised it was temporary and is not in the repo"
  - truth: "While sending, the button shows 'Sending…', is disabled and the keyboard shortcut is ignored; success clears the box and shows 'Sent.'"
    test: "Send a real reply and press Ctrl+Enter repeatedly while it is in flight"
    expected: "One email only, then an empty box and 'Sent.'"
    why_human: "No successful send was run in a browser"
human_verification:
  - test: "Real reply from a connected sending account (see behavior_unverified_items)"
    expected: "Same thread, correct sender; row moves from Needs reply to Replied; a new message from the lead moves it back"
    why_human: "No real email has been sent"
  - test: "Open /app/suppression in internal mode: add emails, domains and one bad line; remove one entry; check 1440px and 375px"
    expected: "Bad line stays in the box, confirm prompt text is right, Saving… label shows, unsubscribe and bounce rows read Permanent, layout matches the design's setup pages"
    why_human: "07-03-SUMMARY records the screen was not opened in a browser"
  - test: "Owner compares the inbox conversation screen with the design at 1440px"
    expected: "Matches apart from the UI-SPEC deviations and those listed in 07-02-SUMMARY.md"
    why_human: "Design fidelity is the owner's call"
  - test: "Open the provider-mode inbox, Sent page and single conversation page"
    expected: "Reply, blocked notice and lead status form work as before"
    why_human: "Layout was rebuilt and only type-checked, linted and built"
  - test: "Apply drizzle/0016_answered_at.sql to production before deploying"
    expected: "campaign_leads.answered_at and outreach_messages.mailbox_email both exist"
    why_human: "Verifier does not query or migrate shared databases"
  - test: "Owner decides whether WR-11 (base64 mail shown raw, its opt-out missed), WR-17 (one bad message stops a mailbox) and WR-01 (sent reply reported as failed) are fixed before shipping"
    expected: "A fix plan, or a written acceptance"
    why_human: "None breaks a stated success criterion in the normal path; the risk is the owner's to accept"
  - test: "Review the judgment-tier prohibitions (table below)"
    expected: "Owner agrees with each verdict"
    why_human: "Judgment-tier verdicts from an LLM are not authoritative (unverified-prohibition: human review recommended)"
---

# Phase 7: Reply and Do Not Contact Verification Report

**Phase Goal:** A customer can answer a lead from the app and control who is never contacted
**Verified:** 2026-12-21T13:25:56Z
**Status:** human_needed
**Re-verification:** Yes, after gap plan 07-06 and fix 9c0a94f (CR-06)

Both gaps are closed and CR-06 is fixed. No open review finding fails a success criterion in the normal path. What is left needs a person: a real send, three screens, the production migration and a decision on a few warnings.

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1: reply arrives in the same thread, from the contacting account | PRESENT_BEHAVIOR_UNVERIFIED | `reply.ts` uses the account of the latest outbound message and sets In-Reply-To and References; no real send. See WR-02 |
| 2 | SC2: reply shows its sender address, lead moves to Replied, a new message moves it back | VERIFIED | `answeredAt` set in `reply.ts`, cleared in `inbox-sync.ts` only for a newly stored message; test |
| 3 | SC3: server refuses a reply to an unsubscribed, bounced or blocked lead | VERIFIED | `getReplyState` runs inside `sendInternalReply` |
| 4 | SC4: add and remove blocks, unsubscribes not removable, own entries only | VERIFIED | `removeBlocked` filters id, account and reason manual; `listBlocked` filters account |
| 5 | A cell that is not one bare address is never emailed or replied to | VERIFIED | `isOneAddress` in `scheduler.ts` and `reply.ts`; test |
| 6 | Imports store only one bare address | VERIFIED | Unchanged since last verification; CSV unit test |
| 7 | Overlapping ticks send a due follow-up once | VERIFIED | Lease in the locking transaction; overlap test |
| 8 | A reply made while a tick holds a lead still stops the sequence | VERIFIED | Re-check plus conditional update; two tests |
| 9 | A failing mailbox goes to the back of the queue; IMAP is bounded; a paused account is never changed by a failed check or send | VERIFIED | `lastSyncedAt` written before connecting; timeouts; `markMailboxError` changes only active rows; tests |
| 10 | A quoted-only opt-out adds no block, HTML included, and the stored message keeps the quote | VERIFIED | `dropBlockquotes` plus `stripQuoted`; unit and integration tests; verifier's own Gmail-style sample |
| 11 | A typed opt-out above, below or between quotes, or the subject unsubscribe, still blocks | VERIFIED | CR-06 fixed (below). Holds for text the app can read; base64 is not decoded (WR-11) |
| 12 | Replies and opt-outs are read from every connected account; a large mailbox gets further every run | VERIFIED | `lastImapUid` saved after each handled message; test "keeps its place". See WR-17 |
| 13 | Draft survives the refresh and does not carry to another lead | PRESENT_BEHAVIOR_UNVERIFIED | Keyed by lead; no committed test |
| 14 | Sending state and shortcut guard; success clears the box | PRESENT_BEHAVIOR_UNVERIFIED | Code in `thread-controls.tsx`; never exercised |
| 15 | Mail from before the account was first used changes nothing | VERIFIED | `internalDate < cutoff` returns first; test |
| 16 | Replies that arrived while a removed account was disconnected are read after reconnecting | VERIFIED | `usedSince` takes the first outbound send; test |
| 17 | Our own subject coming back, and words that only contain an opt-out phrase, add no entry | VERIFIED | Sent subjects removed, whole-word pattern; integration and unit tests |
| 18 | An errored account is still read, at most every 15 minutes | VERIFIED | Query in `syncAllInternalInboxes`; test |
| 19 | A refused recipient stops that lead and leaves the account active | VERIFIED | `refusedRecipient`; nodemailer does set `command: "RCPT TO"`. Policy refusals (5.7.1) still blame the account, as 07-06 Task 3 specifies (WR-13) |
| 20 | A connection failure is undone by the next good check; sign-in and limit errors stay | VERIFIED | `CONNECTION_FAILED` prefix and conditional success update; two tests |

**Score:** 17/20 (3 present, behavior-unverified; 0 failed)

The other 07-01 to 07-03 frontmatter truths passed the first verification and their code is unchanged. The two `backstop` truths still rest on `test-results/phase-07/app-send-failed.png` and `app-375-long-draft.png` (files present, not reopened).

### CR-06 fix (commit 9c0a94f)

An opening blockquote tag now leaves a `>` line, so `stripQuoted` removes only the attribution line instead of cutting everything after it. Run by the verifier against the real functions:

| Sample | Tag |
|--------|-----|
| Gmail HTML, quote only (opt-out phrase inside the quote) | not unsubscribe |
| Gmail HTML, opt-out typed above the quote | unsubscribe |
| Gmail HTML, opt-out typed below attribution and quote | unsubscribe |
| Interleaved between two quotes | unsubscribe |
| Apple Mail, attribution inside the blockquote | not unsubscribe |
| Quote first, "remove me" typed after | unsubscribe |

The new unit case covers the attribution line the earlier test lacked. Unit tests: 19/19.

### Open review findings against the must-haves

| Finding | Breaks a must-have or success criterion? | Verdict |
|---------|------------------------------------------|---------|
| WR-02 subject taken from the latest message | Edge only: if that message is an auto-reply, the subject becomes `Re: Automatic reply: …`, and a mail client that threads by subject starts a new conversation (SC1). Matches the 07-01 threading rule | WARNING, check in the real send |
| WR-17 one unrecordable message holds its mailbox | Edge only: needs a crafted or malformed message (oversized address or Message-ID, impossible date). Then truth 12 fails for that mailbox. Read in code; not run against a database | WARNING, small fix, recommended |
| WR-11 base64 bodies not decoded | No success criterion. Such a lead message shows as gibberish and its opt-out adds no block (reproduced). Any reply still stops that campaign's sequence, but a later campaign can email them | WARNING, the largest hole in "who is never contacted" |
| WR-12 signature or footer text | No: not quoted text. Can block, permanently, a lead who did not opt out (reproduced) | WARNING |
| WR-13 policy refusal errors every mailbox | No: the plan defines which refusals are the recipient's | WARNING |
| WR-01 sent reply reported as failed | No stated truth; can email a lead twice | WARNING |
| WR-05 a reply stops one campaign only | No stated truth | WARNING |
| WR-06 block then remove resumes unclaimed leads | No: those sequences were never stopped | WARNING |
| WR-07 block added during personalization | No stated truth; one email can go out in a window of under a minute | WARNING |
| WR-09 old manual entries stay removable | No: data from before the phase | WARNING |
| WR-10 weak bounce detection | No stated truth; can add a permanent block | WARNING |
| WR-03, WR-04, WR-08, WR-14, WR-15, WR-16, IN-01 to IN-07 | No | WARNING or info |

Nothing here is scheduled in Phase 8, so nothing is deferred.

### Required Artifacts and Key Links

`verify.artifacts`: 20/20 across the six plans. `verify.key-links`: the three misses were checked by reading and are wired: `lastImapUid: msg.uid` and `stripQuoted(extractPlainText(` are present in `inbox-sync.ts` (the tool double-escapes the patterns), and the 07-05 `classifyReply` pattern is superseded by 07-06.

### Data-Flow Trace

| Artifact | Source | Status |
|----------|--------|--------|
| Inbox list and count | `listInternalInbox` queries leads and messages by account | FLOWING |
| Thread and lead card | `getInternalLeadWithMessages` | FLOWING |
| Block list | `listBlocked` | FLOWING |

### Behavioral Spot-Checks

| Check | Result |
|-------|--------|
| `tsc`, eslint, unit tests, 60 integration tests, `next build` after 07-06 | pass (orchestrator, not repeated) |
| `tsc`, eslint, 19 unit tests, 29 internal-sync tests after 9c0a94f | pass (orchestrator) |
| Unit tests, run by the verifier | 19/19 pass |
| Opt-out samples through `extractPlainText`, `stripQuoted`, `heuristicClassifyReply` | CR-06 table above; base64 and signature footer reproduce WR-11 and WR-12 |

No probes are declared for this phase. No email was sent.

### Requirements Coverage

All four IDs appear in PLAN frontmatter and in REQUIREMENTS.md. No orphaned IDs.

| Requirement | Plans | Status |
|-------------|-------|--------|
| RPLY-01 | 07-01, 07-02, 07-04, 07-06 | NEEDS HUMAN (real send) |
| RPLY-02 | 07-01, 07-02, 07-05, 07-06 | SATISFIED |
| RPLY-03 | 07-01, 07-02, 07-04, 07-05, 07-06 | SATISFIED |
| SUPP-01 | 07-03, 07-04, 07-05, 07-06 | SATISFIED in code; screen needs a look |

REQUIREMENTS.md still shows all four as "Gaps Found".

### Prohibitions (judgment tier, non-authoritative)

| Prohibition | Verdict |
|-------------|---------|
| No send without an explicit user send (no retry, no drafted reply) | Holds |
| No reply from a different account when the contacting one is removed or in error | Holds |
| Recorded sender equals the address the recipient saw | Holds in code |
| A user block is never labelled unsubscribed | Holds |
| No override for unsubscribed or bounced leads | Holds |
| No vendor names; no dead controls from the design | Holds |
| No user action makes a system entry removable | Holds; old manual rows stay removable (WR-09) |
| Removing a block restarts no stopped sequence | Holds; see WR-06 |

### Anti-Patterns Found

No TBD, FIXME, XXX, TODO or HACK markers in the files changed by 07-06 and 9c0a94f. The one `shortcut:` comment (`scheduler.ts`) is intentional.

### Human Verification Required

See `human_verification` in the frontmatter: seven items.

### Gaps Summary

None. If WR-11 and WR-17 are to be fixed, one small plan covers both: parse MIME before classifying and storing, and bound the address, Message-ID and date before they reach the database.

---

_Verifier: Claude (gsd-verifier)_
