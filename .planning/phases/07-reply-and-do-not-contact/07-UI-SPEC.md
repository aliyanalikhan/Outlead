---
phase: 7
slug: reply-and-do-not-contact
status: approved
reviewed_at: 2026-12-21
shadcn_initialized: true
preset: "radix-nova, neutral base, css variables, lucide (components.json)"
created: 2026-12-21
---

# Phase 7 — UI Design Contract

> Visual and interaction contract for Reply and Do Not Contact (RPLY-01..03, SUPP-01).
> Applies to `OUTREACH_PROVIDER=internal`. Customer-facing text names no vendor or provider.

---

## Design Source and Coverage

| Surface | Covered by `Outleas website redesign/Outlead App v1.dc.html`? | Rule |
|---------|----------------------------------------------------------------|------|
| Inbox (list, thread, lead card, composer) | Yes (`v.conv` block, `box.inbox` / `box.sent`) | Reproduce the design. Deviations are only those in the table below |
| Do not contact | No (no design file has it) | Compose from the design's setup pages (`v.settings` block): 860px column, title + subtitle, bordered cards, tinted footer strip |

`Outlead App.dc.html` and `Outlead.dc.html` are not the source for these screens. The `uploads/*.png` files are dark-theme reference screenshots of another product; do not copy them.

### Deviations from the design file

| Design element | This phase | Reason |
|----------------|------------|--------|
| `Attach`, `Cc` in composer footer | Removed | Out of scope (REQUIREMENTS.md) |
| `Booking link` in composer footer | Removed | No requirement. A button that does nothing is not shipped |
| Composer footer left side | Shows `From {address}` | RPLY-01/02: user must see the sending address |
| `Search name, company, email` box, `All campaigns` filter | Removed | No requirement; lead search is Phase 8 |
| `Needs reply` dropdown | Tab pills `Needs reply` / `Replied` / `Sent` (existing) | Existing app pattern, three states |
| `Mark as hot`, `Not interested` in thread header | Removed | No requirement |
| Thread title `{company} × {lead company}` | Lead name | Existing app pattern |
| `Auto-reply drafted` divider | Same divider style, used for the follow-up warning | No auto-reply in internal mode |
| Grays `#8a8a8a` / `#9a9a9a`, green `#0b8a5a` | `--muted-foreground` `#5c5c58`, `#0a7f53` | Existing app tokens (contrast) |
| Date `Oct 11 · 08:01` | `formatWhen()` (`Oct 11, 08:01 UTC`) | App-wide format |
| Lead facts `Location`, `Company size` | Shown only if data exists | Internal leads do not store them |
| Sidebar SETUP list | Adds `Do not contact` | The page has no link today |

**Visual check:** open the design file and the app at 1440px wide, screenshot both (conversation screen), compare before reporting done.

---

## Design System

| Property | Value |
|----------|-------|
| Tool | shadcn (already initialised) |
| Preset | radix-nova, neutral base (`components.json`) |
| Component library | radix |
| Icon library | lucide-react |
| Font | Geist (`--font-sans`), Geist Mono (`--font-mono`) |

No new dependency and no new shadcn component.

### Component inventory

| Component | Action |
|-----------|--------|
| `inbox/conversations.tsx` `Conversations` | Reuse for internal inbox. Generalise `open` to a string id and the thread to a passed-in node; `empty` accepts a node |
| `inbox/thread-view.tsx` `ThreadView` | Reuse for message cards, composer slot, lead card. Restyle to the values below (also changes the look of the non-internal path; behaviour unchanged) |
| `inbox/thread-controls.tsx` `ReplyForm` | Reuse with the internal action and lead id. `LeadStatusForm` is not rendered in internal mode |
| `ui/textarea`, `ui/button`, `ui/badge`, `ui/pager`, `auth-ui` `FormAlert`, `useSave` | Reuse as is |
| `outreach/forms.tsx` `AutoRefresh` | Keep, 60s |
| `suppression/suppression-form.tsx` | Keep the existing form for the non-internal path; internal mode renders its own box (no list type, no list name) |
| `app-shell/nav-items.ts` | Add `{ slug: "suppression", label: "Do not contact", href: "/app/suppression", icon: Ban, group: "setup" }`, not locked. This also fixes the top-bar breadcrumb, which shows `App` today |

---

## Spacing Scale

New spacing uses only these values:

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | Icon gaps, inline padding |
| sm | 8px | Compact element spacing |
| md | 16px | Default element spacing |
| lg | 24px | Section padding, gap between cards |
| xl | 32px | Layout gaps |
| 2xl | 48px | Major section breaks |
| 3xl | 64px | Page bottom padding |

Exceptions (inherited from the design file, only on the elements it draws, because the owner requires exact reproduction):

| Element | Value |
|---------|-------|
| List column header | padding 12px, gap 8px |
| List row | padding 12px 14px; snippet indented 14px |
| Thread header | padding 14px 22px |
| Thread body | padding 22px; gap 18px between messages |
| Message card | padding 16px 18px; header margin-bottom 10px |
| Composer | margin 0 18px 18px; text padding 12px 14px; footer padding 8px 10px; button padding 6px 14px |
| Lead card | padding 18px; fact row padding 10px 0 |
| Settings-style card | header/body padding 18px 20px; footer strip 12px 20px |

---

## Typography

| Role | Size | Weight | Line Height |
|------|------|--------|-------------|
| Meta (mono: dates, counts) | 11px | 400 | 1.5 |
| Secondary (snippets, message header, lead facts, helpers) | 12.5px | 400 | 1.5 |
| Body (app default) | 13.5px | 400 | 1.5; message body 1.65 |
| Heading (list title, thread title, lead name, card title) | 15px | 600 | 1.2 |

Contract weights: 400 and 600.

Inherited exceptions (already in the design file or shared components, do not spread them further): weight 500 on list names, buttons and fact values; empty-state heading 16px/500; `PageTitle` 30px (34px from `md`) on Do not contact; 16px textarea text below `md` (existing `Textarea`, stops iOS zoom).

---

## Color

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `#fafaf9` (`--background`) | Page background |
| Secondary (30%) | `#ffffff` (`--card`), sidebar `#f5f5f3` | Cards, list, thread, sidebar |
| Accent (10%) | `#0a0a0a` (`--primary` in `.app-theme`) | See reserved list |
| Status green | `#0a7f53` | Hot-lead dot in the list. Semantic only, never buttons |
| Destructive | `#b42318` (`--destructive`) | Error alerts and field errors only |

Accent reserved for: `Send` button, `Block entries` button, composer 1px border, active tab pill, 2px inset bar on the selected list row, focus ring.

Design surface tints (hex, not tokens): `#eeeeec` inner dividers and message card borders; `#fbfbfa` inbound message card, lead card column, card footer strips, selected row.

Refusal notices are neutral (`FormAlert neutral`), not red: nothing failed.

---

## Screen Contract: Inbox `/app/inbox` (internal)

### Layout

One bordered card (radius 10px, min-height 560px), grid `300px | 1fr`, the thread area split `1fr | 250px`. No page-level `PageTitle`; the `<h1>` "Inbox" sits in the list column header with the total count (mono) to its right. Under it: tab pills, with the `Hot leads` link at the right. Below `lg`: list only; opening a row shows the thread with a `Close` link.

**Focal point:** the composer (the only black-bordered element).

### List

| Item part | Content |
|-----------|---------|
| Dot (6px) | `#0a7f53` when the lead is tagged hot (plus `sr-only` "Hot"); otherwise empty, space kept |
| Name | First + last name, else company, else email. One line, truncated |
| Date | Latest message time, mono |
| Snippet | First line of the lead's latest reply. Silent lead: `{company} · no reply yet`. `Bounced` / `Unsubscribed` when that applies |

| Tab | Holds | Order |
|-----|-------|-------|
| `Needs reply` (default) | Lead wrote back and is not yet answered. Manually blocked leads leave this tab (they stay in `Sent` and return if unblocked); leads whose sending account was removed or is in error stay | Newest reply first |
| `Replied` | Lead wrote back and the user answered (D-03) | Newest activity first |
| `Sent` | Every emailed lead, any status, including silent, bounced, unsubscribed | Newest send first |

- 50 per page with `Pager` (`?tab=&offset=&open=`). The current 100-row cap with no paging is removed, because D-01 lets any emailed lead be messaged.
- Unsubscribed leads are no longer listed under `Replied` (they were not answered); they are in `Sent`.
- No row is auto-selected. With no `open`, the thread area reads `No conversation selected`. This keeps the thread from jumping to another lead after a send removes the row from `Needs reply`.
- `Hot leads` page links drop `tab=replied` (`/app/inbox?open={id}`).

### Thread

Header: lead name (15px/600). Messages oldest first, each a radius-10 card with a 1px `#eeeeec` border.

| Direction | Background | Header left | Header right |
|-----------|------------|-------------|--------------|
| Outbound | white | **{address it was sent from}** `to {lead email}` (muted) | date, mono |
| Inbound | `#fbfbfa` | **{lead name}** `{from address}` (muted) | date, mono |

- No `Sent` / `Reply` badges, no green left border.
- Body: `whitespace-pre-wrap`, `break-words`, line-height 1.65. Subject shown as existing, above the body.
- `{address it was sent from}` is the address the recipient actually saw: the alias when the account has one (RPLY-02, success criterion 2). `scheduler.ts` records the login address today; new records must store the alias.

### Lead card (250px, `#fbfbfa`)

40px initials circle (mono), name (15px/600), `{job title} at {company}` (muted; omit missing parts), then label/value rows:

| Label | Value |
|-------|-------|
| Status | `Needs reply`, `Replied`, `Waiting`, `Sequence finished`, `Bounced`, `Unsubscribed` |
| Campaign | campaign name |
| Email | email, `break-all` |
| Website | only if present |
| Follow-ups | `{sent} of {total} sent`; append ` · stopped` when steps remain but none is scheduled |

### Composer

Design structure: 1px `#0a0a0a` border, radius 10px; borderless textarea (min-height 48px, grows with content, `maxLength` 10000, `sr-only` label "Reply"); footer separated by 1px `#eeeeec`.

- Placeholder: `Write your reply…`
- Footer left: `From {sending address}` (12.5px muted, `break-all`). No account picker (D-05).
- Footer right: black button, radius 6px: `Send` + `⌘↵` (mono 11px, 60% opacity), `aria-label="Send reply"`.
- `⌘+Enter` and `Ctrl+Enter` submit. Plain `Enter` makes a new line.
- No subject field. No confirmation step.
- Shown for every emailed lead not refused below, including silent leads under `Sent` (D-01).
- Daily cap reached or account paused: composer is unchanged, no warning (D-04, D-05).

**Follow-up warning** (D-02): when follow-ups are scheduled for the lead, show above the composer, as the design's centred divider line: `Sending this stops the scheduled follow-ups for this lead.`

**States**

| State | Behaviour |
|-------|-----------|
| Sending | Button disabled with spinner, label `Sending…`; shortcut ignored while pending |
| Sent | Textarea clears, message appears in the thread, neutral status `Sent.`; thread stays open |
| Failed | Red alert above the footer; typed text is kept |
| Auto refresh | Draft survives the 60s refresh; draft never carries to another lead (key by lead id) |

### Refusals (RPLY-03, D-05)

The composer is replaced by one neutral notice. The server refuses with the same sentence, so a block added after the page loaded appears as the action error. First match wins:

| Order | Condition | Notice |
|-------|-----------|--------|
| 1 | Unsubscribed | `This contact unsubscribed, so you can't reply.` |
| 2 | Bounced | `Emails to this address bounce, so you can't reply.` |
| 3 | Email or domain blocked manually | `{email or domain} is on your do-not-contact list, so you can't reply.` + link `View do-not-contact list` |
| 4 | Contacting account removed | `{address} contacted this lead and was removed. Connect it again to reply.` + link `Sending accounts` (`/app/mailboxes`) |
| 5 | Contacting account in error | `We can't send from {address} right now. Fix it, then reply.` + link `Sending accounts` |

- The reason comes from the block entry or the real event. A lead stopped only by a manual block is never labelled "Unsubscribed" (`scheduler.ts` marks it so today), and can be messaged again once the block is removed. Its sequence stays stopped (D-07).
- Assumption for rule 4: reconnecting the same address restores replying. The match is on the address, not on another account.

---

## Screen Contract: Do not contact `/app/suppression` (internal)

Centred column, max-width 860px. `PageTitle` `Do not contact`, subtitle `We never email these addresses or domains.` Two cards, 24px apart, radius 10px, white. No tabs, no named lists (D-08).

**Focal point:** the add box.

### Card 1: add

- Textarea, label `Emails or domains`, 4 rows, mono, placeholder two lines: `name@example.com` / `competitor.com`.
- Footer strip: left `One per line, up to 1,000. Unsubscribes and bounces are added for you.`; right button `Block entries` (busy `Saving…`).
- Detection per line: `@` inside → email. Otherwise domain; strip `http(s)://`, `www.`, a leading `@` and any path; it needs a dot. Trim, lowercase.
- Result is a neutral status, with only the parts that apply: `Added {n}. {m} already on the list.`
- Invalid lines stay in the textarea and an error reads `{k} line(s) aren't an email or domain. Fix them and try again.` Valid lines are still added. When all lines are valid the textarea clears.
- More than 1,000 lines: nothing is saved; error `You can add up to 1,000 lines at a time. Remove some and try again.`
- Empty submit: error `Add at least one email or domain.`

### Card 2: list

Header `Blocked` with the count (mono). One row per entry, newest first, separated by `#f3f3f1`:

| Column | Content |
|--------|---------|
| Value | email or domain, mono, `break-all` |
| Reason | pill (1px border, 12.5px): `Added by you`, `Unsubscribed`, `Bounced` |
| Date | date added, mono, muted |
| Action | `Added by you`: ghost small button `Remove` (`aria-label="Remove {value}"`). Others: muted text `Permanent` |

- 50 per page with `Pager`. Below `md`, rows wrap: value on the first line, the rest on the second.
- Remove confirmation: native `confirm()`, then delete and revalidate. No undo.
- The server rejects removal of bounce and unsubscribe entries and of another account's entries (D-06).
- An unsubscribe or bounce for an address already added by hand must change that entry's reason, so it becomes permanent. Today `onConflictDoNothing` keeps it removable.

---

## Copywriting Contract

| Element | Copy |
|---------|------|
| Primary CTA | Inbox: `Send` (design label; accessible name `Send reply`). Do not contact: `Block entries` |
| Empty state heading, Needs reply | `You're all caught up` |
| Empty state body, Needs reply | `Replies waiting for your answer appear here. Answering clears them.` + button `See who replied →` (opens `Sent`, as in the design) |
| Empty state, Replied | `No answered conversations yet` / `Conversations move here after you answer them.` |
| Empty state, Sent | `No emails sent yet` / `Emails appear here once a campaign starts sending.` + link `Go to Sending accounts` |
| Empty state, do not contact | `Nothing is blocked yet` / `Add emails or domains above.` |
| Thread not selected | `No conversation selected` |
| Thread load failure | `We couldn't load this conversation. Please refresh in a moment.` |
| Empty message | `Write a message first.` |
| Send failure | `Your message wasn't sent from {address}. Check it in Sending accounts and try again.` (never show raw mail server text) |
| Suspended account | `Your account is suspended. Contact support.` |
| Add failure | `We couldn't save these entries. Please try again in a moment.` |
| Remove failure | `We couldn't remove this entry. Please try again in a moment.` |
| Destructive confirmation | Remove: `Remove {value} from do not contact? You will be able to email it again. Follow-ups that were stopped stay stopped.` |

Refusal notices are listed under the inbox screen contract.

---

## UI Considerations

Applicable state considerations resolved: 13 covered, 2 backstop, 0 unresolved

| Category | Element(s) | Status | Resolution / Reason |
|----------|------------|--------|---------------------|
| empty | conversation list | ✅ covered | Each tab shows its own documented empty copy |
| empty | block list | ✅ covered | Shows `Nothing is blocked yet`; the add box stays usable |
| empty | composer, add box | ✅ covered | Empty submit is refused (`required` and server check) |
| loading | composer, add box | ✅ covered | Submit button is disabled with a busy label; no double send |
| loading | list, thread | ✅ covered | Server-rendered; no skeleton, previous view stays until the new one arrives |
| error | composer | 🧪 backstop | A refused or failed send keeps the typed text and shows the documented message |
| error | list, thread, block list | ✅ covered | Thread failure shows its alert; a page read failure falls to `app/error.tsx` |
| populated | list, thread, block list | ✅ covered | As in the screen contracts above |
| partial | lead card, list row | ✅ covered | Missing name, title, company or website is omitted or falls back to email; no empty labels |
| partial | add box | ✅ covered | Mixed valid and invalid lines: valid added, invalid kept and counted |
| overflow | list, thread, block list | ✅ covered | 50 per page; names and snippets truncate; long threads scroll the page |
| zero-one-many | conversation list, block list | ✅ covered | 0 shows empty state; 1 and many share the row layout; `Pager` appears only past 50 |
| long-text | message body, addresses, block values | ✅ covered | Bodies wrap with `break-words`; addresses and values use `break-all` |
| long-text | nav label | ✅ covered | `Do not contact` fits the 232px sidebar |
| long-text | composer | 🧪 backstop | A 10,000-character draft grows the box without horizontal overflow at 375px width |

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | none added (existing `alert`, `badge`, `button`, `textarea`) | not required |

No third-party registries (`components.json` `registries` is empty).

---

## Checker Sign-Off

- [x] Dimension 1 Copywriting: PASS (checker flags noted)
- [x] Dimension 2 Visuals: PASS
- [x] Dimension 3 Color: PASS
- [x] Dimension 4 Typography: PASS (checker flags noted)
- [x] Dimension 5 Spacing: PASS
- [x] Dimension 6 Registry Safety: PASS

**Approval:** approved 2026-12-21. Owner confirmed the design deviations and the `Needs reply` rule.
