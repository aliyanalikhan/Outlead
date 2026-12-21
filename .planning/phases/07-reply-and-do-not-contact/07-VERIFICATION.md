---
phase: 07-reply-and-do-not-contact
verified: 2026-12-21T07:33:00Z
status: gaps_found
score: 9/14 must-haves verified
behavior_unverified: 3
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 3/8
  gaps_closed:
    - "A blocked, unsubscribed or bounced address is never emailed through a multi-address cell (CR-03)"
    - "A failing paused mailbox no longer holds up inbox sync for other accounts (CR-02)"
  gaps_remaining: []
  regressions: []
gaps:
  - truth: "Replies and opt-outs are read from every connected account (goal: answer a lead and control who is never contacted; SC2)"
    status: failed
    reason: "lastImapUid is saved only after the whole fetch loop (inbox-sync.ts line 224). A new mailbox starts at 0 and reads its entire INBOX with full source. If that does not finish inside one function run (maxDuration 60 s), no progress is saved and the next run starts again at UID 1, so new replies and unsubscribes never arrive while the scheduler keeps sending (CR-05). Existed before this phase. Established by reading the code; the mailbox size at which it happens was not measured."
    artifacts:
      - path: "src/server/internal/inbox-sync.ts"
        issue: "Progress saved once, after the loop; first sync reads all history (lines 107-115, 222-225)"
      - path: "src/server/internal/inbox-sync.ts"
        issue: "Lead is matched by sender address with no date or 'was emailed' condition, so mail from before the account was connected marks a lead replied and can add permanent blocks (lines 160-167)"
    missing:
      - "Start a new mailbox at its current end (uidNext - 1), or search since mailboxes.created_at"
      - "Save lastImapUid after each handled message, including every continue path"
      - "Test: a sync that fails on the second message keeps the progress of the first"
  - truth: "A reply whose only opt-out phrase is in quoted text adds no do-not-contact entry and the lead can still be answered (07-05, CR-01, D-06)"
    status: partial
    reason: "Holds for plain-text quoting. Fails for an HTML-only reply: tags become spaces, so the quoted 'Reply unsubscribe to opt out' is classified as the lead's words and adds a permanent block (WR-12). Reproduced. Needs both an opt-out phrase in our email and an HTML-only reply. The same classifier also reads our own 'Re:' subject and 'remove metadata' as opt-outs."
    artifacts:
      - path: "src/server/internal/inbox-sync.ts"
        issue: "extractPlainText keeps HTML blockquotes and no line breaks (lines 36-49)"
      - path: "src/server/internal/ai.ts"
        issue: "Opt-out phrases have no word boundaries; the Re: subject is classified (lines 165-168)"
    missing:
      - "Drop <blockquote> content and turn block tags into newlines before stripping tags"
      - "Add word boundaries; ignore a 'Re:' subject but keep other subjects (List-Unsubscribe mail has subject 'unsubscribe')"
behavior_unverified_items:
  - truth: "A reply sent from the inbox arrives at the lead in the same thread, from the sending account that contacted them"
    test: "Reply from a real connected sending account to a test lead you control"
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
    expected: "Same thread, correct sender; row moves from Needs reply to Replied; answering again from the lead moves it back"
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
  - test: "Review the judgment-tier prohibitions (table below)"
    expected: "Owner agrees with each verdict"
    why_human: "Judgment-tier verdicts from an LLM are not authoritative (unverified-prohibition: human review recommended)"
---

# Phase 7: Reply and Do Not Contact Verification Report

**Phase Goal:** A customer can answer a lead from the app and control who is never contacted
**Verified:** 2026-12-21T07:33:00Z
**Status:** gaps_found
**Re-verification:** Yes, after gap plans 07-04 and 07-05

Both earlier gaps are closed. Two gaps remain: inbox sync can fail to ever read a large mailbox (CR-05, older than the phase, missed by the first verification), and one 07-05 must-have is false for HTML-only replies.

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1: reply arrives in the same thread, from the contacting account | PRESENT_BEHAVIOR_UNVERIFIED | `reply.ts` picks the account of the latest outbound message and sets In-Reply-To and References; no real send |
| 2 | SC2: reply shows its sender address, lead moves to Replied, a new message moves it back | VERIFIED | `answeredAt` set in `reply.ts`, cleared in `inbox-sync.ts` only for a newly stored message; tests pass. Depends on truth 12 for the message being read |
| 3 | SC3: server refuses a reply to an unsubscribed, bounced or blocked lead | VERIFIED | `getReplyState` runs inside `sendInternalReply` |
| 4 | SC4: add and remove blocks, unsubscribes not removable, own entries only | VERIFIED | `removeBlocked` filters id, account and reason manual; `listBlocked` filters account |
| 5 | A cell that is not one bare address is never emailed or replied to | VERIFIED | `isOneAddress` in `scheduler.ts` line 93 before the block lookup, and in `reply.ts` line 83; test "never emails a cell that is not one bare address" |
| 6 | CSV, dataset, search and finder imports store only one bare address | VERIFIED | `parseCsvLeads` and all four `campaignLeads` inserts in `service.ts` check it; CSV unit test |
| 7 | Overlapping ticks send a due follow-up once | VERIFIED | 15-minute lease written in the locking transaction; overlap test |
| 8 | A reply made while a tick holds a lead still stops the sequence | VERIFIED | Status and `nextSendAt` re-check plus conditional update; two tests |
| 9 | A failing or hanging mailbox goes to the back of the queue; IMAP is bounded; paused stays paused | VERIFIED | `lastSyncedAt` written before connecting; 10/10/15 s timeouts and an `error` handler; two tests. The mailboxes page reads "Last checked" |
| 10 | A quoted-only opt-out phrase adds no block | FAILED | Gap 2 (HTML-only replies) |
| 11 | A typed opt-out above or below quotes still blocks; the stored message keeps its quotes | VERIFIED | `stripQuoted` unit test; stored body asserted. Base64 bodies are not decoded (WR-11, declared out of scope) |
| 12 | Replies and opt-outs are read from every connected account | FAILED | Gap 1 |
| 13 | Draft survives the refresh and does not carry to another lead | PRESENT_BEHAVIOR_UNVERIFIED | Keyed by `open` and lead id; no committed test |
| 14 | Sending state and shortcut guard; success clears the box | PRESENT_BEHAVIOR_UNVERIFIED | Code in `thread-controls.tsx`; never exercised |

**Score:** 9/14 (3 present, behavior-unverified; 2 failed)

The other 07-01 to 07-03 frontmatter truths passed the first verification. Their code is unchanged since then apart from the lines above, and artifacts still exist. The two `backstop` truths still rest on `test-results/phase-07/app-send-failed.png` and `app-375-long-draft.png` (files present, not reopened).

### Judgment of the new 07-REVIEW findings

| Finding | Breaks a must-have or success criterion? | Verdict |
|---------|------------------------------------------|---------|
| CR-05 a large mailbox never advances | Yes, for that account: replies never reach the inbox and opt-outs are never applied, which breaks the goal and SC2 | BLOCKER (gap 1) |
| WR-12 false unsubscribes | Yes: the 07-05 quoted-text truth, for HTML-only replies | BLOCKER (gap 2), narrow |
| WR-13 errored mailbox is not synced; one bad recipient errors a mailbox | No stated truth. Opt-outs sent to an errored account go unread while other accounts keep emailing. The error is visible and Test clears it | WARNING, fix soon |
| WR-14 broken mailboxes delay others | No: delay, not a stall | WARNING |
| WR-15 internal tick abandoned without `waitUntil` | No: truth 7 covers overlap and holds. An abandoned send can be repeated after the lease | WARNING, cheap to fix |

CR-05 and WR-13 share a file and a theme (opt-outs not read); one plan can cover CR-05, WR-12 and WR-13.

If the owner accepts a gap, add an entry to this file's frontmatter. Example for gap 2, which 07-05-SUMMARY already names as a limit:

```yaml
overrides:
  - must_have: "A reply whose only opt-out phrase is in quoted text adds no do-not-contact entry and the lead can still be answered"
    reason: "Plain-text quoting is covered; HTML-only replies are rare and the default templates have no opt-out phrase"
    accepted_by: "{name}"
    accepted_at: "{ISO timestamp}"
```

Neither gap is scheduled in Phase 8, so nothing is deferred.

### Required Artifacts and Key Links

`verify.artifacts`: 15/15 pass across the five plans. `verify.key-links`: 12/13 pass; the one miss is `inbox-sync.ts` to the column `mailboxes.last_synced_at`, which the tool cannot resolve as a file. Confirmed by reading (`syncAllInternalInboxes` updates `lastSyncedAt` before syncing).

### Data-Flow Trace

| Artifact | Source | Status |
|----------|--------|--------|
| Inbox list and count | `listInternalInbox` queries leads and messages by account | FLOWING, except under gap 1 where inbound rows are never written |
| Thread and lead card | `getInternalLeadWithMessages` | FLOWING |
| Block list | `listBlocked` | FLOWING |

### Behavioral Spot-Checks

| Check | Result |
|-------|--------|
| `tsc --noEmit`, 44 integration tests (sync, reply, suppression, inbox), `next build` | pass (run by the orchestrator, not repeated) |
| Unit tests, run by the verifier | 12/12 pass |
| `extractPlainText`, `stripQuoted`, `heuristicClassifyReply` on sample replies | HTML-only quoted opt-out, own `Re:` subject and "remove metadata" all return `unsubscribe`; plain-quoted control returns `interested`; base64 opt-out returns `interested` |

No probes are declared for this phase. No email was sent.

### Requirements Coverage

| Requirement | Plans | Status |
|-------------|-------|--------|
| RPLY-01 | 07-01, 07-02, 07-04 | NEEDS HUMAN (real send) |
| RPLY-02 | 07-01, 07-02, 07-05 | BLOCKED by gap 1 for large mailboxes; otherwise satisfied |
| RPLY-03 | 07-01, 07-02, 07-04, 07-05 | SATISFIED for refusals; gap 2 can refuse a lead who did not opt out |
| SUPP-01 | 07-03, 07-04, 07-05 | SATISFIED in code; screen needs a look |

No orphaned IDs. REQUIREMENTS.md shows all four as "Gaps Found", unchecked.

### Prohibitions (judgment tier, non-authoritative)

| Prohibition | Verdict |
|-------------|---------|
| No send without an explicit user send (no retry, no drafted reply) | Holds |
| No reply from a different account when the contacting one is removed or in error | Holds |
| Recorded sender equals the address the recipient saw | Holds in code |
| A user block is never labelled unsubscribed | Holds |
| No override for unsubscribed or bounced leads | Holds |
| No vendor names; no dead controls from the design | Holds |
| No user action makes a system entry removable | Holds; old manual rows from before the phase stay removable (WR-09) |
| Removing a block restarts no stopped sequence | Holds; leads not yet claimed by a tick were never stopped and will resume (WR-06) |

### Anti-Patterns Found

No TBD, FIXME, XXX, TODO or HACK markers in the files changed by 07-04 and 07-05. The one `shortcut:` comment (`scheduler.ts`, failed or cut-off send after the lease) is intentional.

Earlier review warnings WR-01 to WR-11 remain open and are not gaps. WR-01 (a sent reply reported as failed, so sent twice), WR-05 (a reply stops one campaign only) and WR-07 (block added during personalization ignored) matter most.

---

_Verifier: Claude (gsd-verifier)_
