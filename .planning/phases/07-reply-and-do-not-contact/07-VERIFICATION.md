---
phase: 07-reply-and-do-not-contact
verified: 2026-12-21T11:30:00Z
status: gaps_found
score: 3/8 must-haves verified
behavior_unverified: 3
overrides_applied: 0
gaps:
  - truth: "A blocked, unsubscribed or bounced address is never emailed (phase goal: control who is never contacted)"
    status: failed
    reason: "The scheduler matches the whole lead.email cell against do-not-contact entries, and nodemailer splits that cell into several recipients. 'a@acme.com; boss@rival.com' is mailed to both although rival.com is blocked. 'Name <boss@rival.com>' also misses a rival.com domain block. The single-address check exists only in reply.ts (CR-03)."
    artifacts:
      - path: "src/server/internal/scheduler.ts"
        issue: "No single-address check before suppressionHits and sendViaMailbox (lines 80, 159)"
      - path: "src/server/internal/discover.ts"
        issue: "parseCsvLeads accepts any cell containing @ (lines 111-114)"
    missing:
      - "Share the one-address check from reply.ts and apply it in the scheduler before the suppression lookup, and at import"
      - "Test: a multi-address lead with a blocked domain is not sent"
  - truth: "Replies, bounces and opt-outs keep being read for every account after paused accounts joined inbox sync"
    status: partial
    reason: "A failing paused mailbox is not marked error and its lastSyncedAt is never updated, so it sorts first on every tick. ImapFlow has no timeouts set (library default 90 s, route maxDuration 60 s), so one paused account with an unreachable IMAP host can stop sync for all customers. Introduced by commit 3a9fa2e (CR-02). Established by reading the code, not reproduced."
    artifacts:
      - path: "src/server/internal/inbox-sync.ts"
        issue: "Catch block does not move a failed mailbox to the back of the queue; no connection timeouts"
    missing:
      - "Record the attempt time on failure (lastSyncedAt, or a new attempt column)"
      - "Set connectionTimeout, greetingTimeout and socketTimeout on ImapFlow"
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
    why_human: "The screen has never been opened in a browser"
  - test: "Owner compares the inbox conversation screen with the design at 1440px"
    expected: "Matches apart from the UI-SPEC deviations and those listed in 07-02-SUMMARY.md"
    why_human: "Design fidelity is the owner's call"
  - test: "Open the provider-mode inbox, Sent page and single conversation page"
    expected: "Reply, blocked notice and lead status form work as before"
    why_human: "Layout was rebuilt and only type-checked and linted"
  - test: "Confirm migration 0016 columns in the development database; apply 0016 to production before deploying"
    expected: "campaign_leads.answered_at and outreach_messages.mailbox_email both exist"
    why_human: "Verifier does not query or migrate shared databases"
  - test: "Review the judgment-tier prohibitions (table below)"
    expected: "Owner agrees with each verdict"
    why_human: "Judgment-tier verdicts from an LLM are not authoritative (unverified-prohibition: human review recommended)"
---

# Phase 7: Reply and Do Not Contact Verification Report

**Phase Goal:** A customer can answer a lead from the app and control who is never contacted
**Status:** gaps_found
**Re-verification:** No, initial verification

The four roadmap success criteria hold in code on the normal path (the first still needs a real send). The status is gaps_found because of two conditional defects: one lets a blocked address be emailed, and one added by this phase can stop inbox sync for every account.

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1: reply arrives in the same thread, from the contacting account | PRESENT_BEHAVIOR_UNVERIFIED | `reply.ts` picks the account of the latest outbound message and sets In-Reply-To and References; tests pass; no real send |
| 2 | SC2: reply shows its sender address, lead moves to Replied, a new message moves it back | VERIFIED | `answeredAt` set in `reply.ts`, cleared in `inbox-sync.ts` only for a newly stored message; `internal-thread.tsx` renders `fromEmail`; reply and sync tests pass |
| 3 | SC3: server refuses a reply to an unsubscribed, bounced or blocked lead | VERIFIED | `getReplyState` runs inside `sendInternalReply` at send time; refusal tests pass |
| 4 | SC4: add and remove blocks, unsubscribes not removable, own entries only | VERIFIED | `removeBlocked` filters id, account and reason manual; `listBlocked` filters account; suppression tests pass. Screen not opened |
| 5 | A blocked, unsubscribed or bounced address is never emailed | FAILED | Gap 1 |
| 6 | Inbox sync keeps running for every account | FAILED | Gap 2 |
| 7 | Draft survives the refresh and does not carry to another lead | PRESENT_BEHAVIOR_UNVERIFIED | Keyed by `open` and lead id; no committed test |
| 8 | Sending state and shortcut guard; success clears the box | PRESENT_BEHAVIOR_UNVERIFIED | Code present in `thread-controls.tsx`; never exercised |

**Score:** 3/8 (3 present, behavior-unverified; 2 failed)

The other PLAN frontmatter truths (tabs, order, 50 per page, refusal order and wording, daily cap and paused behaviour, claimed follow-up dropped, parsing limits, nav item, empty states) were checked against the code and, where they are server behaviour, the passing tests. The two `backstop` truths (error keeps the draft; long draft does not scroll sideways at 375px) are accepted on `test-results/phase-07/app-send-failed.png` and `app-375-long-draft.png`.

### Judgment of the 07-REVIEW critical findings

| Finding | Breaks a success criterion? | Verdict |
|---------|-----------------------------|---------|
| CR-01 quoted text read as an opt-out | Not with the default templates, which contain no opt-out phrase. It does if the user's template or reply has one ("reply unsubscribe to opt out"): the lead's next answer is marked unsubscribed, permanently, and SC2 "moves it back" fails for that lead. The classifier and body extraction predate the phase | WARNING, fix soon |
| CR-02 broken paused mailbox starves sync | Not on the normal path; under its condition it breaks SC2 and opt-out handling for all accounts. Introduced by this phase | BLOCKER (gap 2) |
| CR-03 multi-address cell | Not SC1-SC4 (the reply path refuses it). Breaks the goal "control who is never contacted". Needs a CSV with a website or domain column so the MX check passes. Older than this phase | BLOCKER (gap 1) |
| CR-04 overlapping ticks double-send | No. Older than this phase, recorded in `deferred-items.md`; both schedules fire at 03:00 | WARNING |

If the owner accepts either gap, add an `overrides:` entry (must_have, reason, accepted_by, accepted_at) to this file.

### Required Artifacts and Key Links

`verify.artifacts`: 10/10 pass. `verify.key-links`: 8/8 pass. Wiring confirmed by reading: reply action to `sendInternalReply` to `sendViaMailbox`; inbox page to `getReplyState`, `InternalThread`, `ReplyForm`; suppression page and actions to `listBlocked`, `blockEntries`, `removeBlocked`; cron route to inbox sync and send tick.

### Data-Flow Trace

| Artifact | Source | Status |
|----------|--------|--------|
| Inbox list and count | `listInternalInbox` queries `campaign_leads` and `outreach_messages` by account | FLOWING |
| Thread and lead card | `getInternalLeadWithMessages` | FLOWING |
| Block list | `listBlocked` | FLOWING |

### Behavioral Spot-Checks

| Check | Result |
|-------|--------|
| Four phase integration files (reply, sync, suppression, inbox) | 40/40 pass |
| Unit tests | 10/10 pass |
| `npx tsc --noEmit`, `npx eslint src test` | clean |
| nodemailer `addressparser` on `a@acme.com; boss@rival.com` | two recipients, confirms gap 1 |

Not run: full `npm test`, `next build`, e2e suite. No probes are declared for this phase.

### Requirements Coverage

| Requirement | Plans | Status |
|-------------|-------|--------|
| RPLY-01 | 07-01, 07-02 | NEEDS HUMAN (real send) |
| RPLY-02 | 07-01, 07-02 | SATISFIED |
| RPLY-03 | 07-01, 07-02 | SATISFIED |
| SUPP-01 | 07-03 | SATISFIED in code; screen needs a look |

No orphaned IDs. REQUIREMENTS.md already marks all four Complete, which is early for RPLY-01.

### Prohibitions (judgment tier, non-authoritative)

| Prohibition | Verdict |
|-------------|---------|
| No send without an explicit user send (no retry, no drafted reply) | Holds |
| No reply from a different account when the contacting one is removed or in error | Holds |
| Recorded sender equals the address the recipient saw | Holds in code; a mail provider rewriting an unconfigured alias would be external |
| A user block is never labelled unsubscribed | Holds |
| No override for unsubscribed or bounced leads | Holds |
| No vendor names; no dead controls from the design | Holds |
| No user action makes a system entry removable | Holds; old manual rows from before the phase stay removable (WR-09) |
| Removing a block restarts no stopped sequence | Holds; leads not yet claimed by a tick were never stopped and will resume (WR-06) |

### Anti-Patterns Found

No TBD, FIXME, XXX, TODO or placeholder markers in the phase's source and test files.

Review warnings worth attention (not gaps): WR-01 (a sent reply can be reported as failed, so it is sent twice), WR-02 (if the latest message is an auto-reply the subject becomes "Re: Automatic reply: ...", which can break SC1 threading for that lead), WR-05 (a reply stops the sequence in one campaign only), WR-06, WR-07 (block added during personalization is ignored for that send).

---

_Verifier: Claude (gsd-verifier)_
