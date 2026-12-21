# Phase 7: Reply and Do Not Contact - Pattern Map

**Mapped:** 2026-12-21. Paths are under `src/` unless noted.
**Files:** 16 to modify or create, all with an in-repo analog.

## File Classification

| File | Role | Data flow | Analog | Match |
|---|---|---|---|---|
| `server/internal/service.ts` (inbox tabs and paging, send reply, refusal check, suppression add/list/remove) | service | CRUD | same file + `scheduler.ts` send block | exact |
| `server/internal/actions.ts` (reply, block, remove actions) | server action | request-response | same file, `server/outreach/run.ts` | exact |
| `server/internal/scheduler.ts` (alias in `fromEmail`, manual block is not "unsubscribed") | service | batch | self | exact |
| `server/internal/inbox-sync.ts` (reason upgrade on conflict, new inbound needs a reply again) | service | event-driven | self | exact |
| `server/internal/mailer.ts` (export sending-address helper) | utility | request-response | self L47 | exact |
| `db/app-schema.ts` + `drizzle/0016_*.sql` (only if "answered" is a column) | model/migration | CRUD | `campaignLeads.repliedAt` | exact |
| `app/app/inbox/page.tsx` | page | request-response | own provider branch L153-213 | exact |
| `components/inbox/conversations.tsx` | component | request-response | self | exact |
| `components/inbox/thread-view.tsx` | component | request-response | self | exact |
| `components/inbox/thread-controls.tsx` | component | request-response | `ReplyForm` | exact |
| `app/app/suppression/page.tsx` | page | CRUD | self + internal branch of `inbox/page.tsx` | role |
| `components/suppression/` (internal add box, Remove button) | component | CRUD | `suppression-form.tsx` | exact |
| `components/app-shell/nav-items.ts` | config | n/a | `mailboxes` entry | exact |
| `app/app/hot-leads/page.tsx` L33 (drop `tab=replied`) | page | n/a | self | exact |
| `app/app/sent/page.tsx` (caller of `listInternalInbox`) | page | CRUD | self L36-37 | exact |
| `test/integration/<internal-reply>.test.ts` (new, repo root) | test | CRUD | `test/integration/review-gate.test.ts` | role |

## Pattern Assignments

### `server/internal/actions.ts`

Imports and auth, L1-12 and L43-44:
```ts
"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ensureAccount } from "@/db/ensure-account";
import { requireUser } from "@/server/session";
...
const user = await requireUser();
const accountId = await ensureAccount(user.id);
```
`InternalActionState = { error?: string; ok?: string }` (L25). `useSave` expects `FormState` (`ok?: boolean`, from `server/outreach/run.ts`), so the reply action should return `FormState`.

`runAction(value, task, revalidate)` (`outreach/run.ts` L16-55) already gives auth, rate limit (10 per minute), safe error mapping, `AccountSuspended` copy and revalidation. Throw `OutreachError(sentence)` for refusals. Usage, `server/inbox/actions.ts` L38-42:
```ts
return runAction("", (accountId) => updateLead(...), [`/app/inbox/...`, "/app/inbox"]);
```
The internal path has no automatic suspended check (the gateway does it for providers; the scheduler joins `accounts.status`). The reply service must read `accounts.status` and throw `AccountSuspended` (`server/billing/rebalance.ts`).

Validate form ids with zod `.uuid()` and the body with a trim, non-empty and max 10000 check.

### `server/internal/service.ts`

**Tenant scoping** (L751-760): every read filters on `accountId`; keep this on the new send and remove functions.
```ts
.where(and(eq(campaignLeads.accountId, accountId), eq(campaignLeads.id, leadId)))
```
**Send a reply**: copy `scheduler.ts` L190-276.
```ts
const [prevMsg] = await db.select({ messageId: outreachMessages.messageId, referencesHeader: outreachMessages.referencesHeader })
  .from(outreachMessages).where(...).orderBy(desc(outreachMessages.sentAt)).limit(1);
const references = prevMsg ? [prevMsg.referencesHeader, prevMsg.messageId].filter(Boolean).join(" ") : null;
const { messageId } = await sendViaMailbox(mailbox, { to, subject, text, inReplyTo, references });
await tx.insert(outreachMessages).values({ accountId, campaignId, leadId, mailboxId, direction: "outbound",
  messageId, inReplyTo, referencesHeader, fromEmail, toEmail, subject, bodyText, sentAt });
```
Differences from the analog:
- Leave `stepNumber` null and omit `includeUnsubscribeHeader` unless wanted. Subject is `Re: ` plus the previous subject (so also select `subject`).
- Thread from the latest message of either direction, so the reply answers the lead's message.
- Call `markMailboxSent` with no cap or gap check (D-04). Do not use `pickReadyMailbox`. The analog calls it with `db` inside a transaction (L275); it is not part of the tx.
- Stop the sequence with `nextSendAt: null` (D-02). The claim query (L153-160) then never selects a `contacted` lead. A `pending` lead has not been emailed and cannot be replied to.
- **Which account:** take it from the latest outbound message (`mailboxId`, `fromEmail`), not `assignedMailboxId`. The scheduler picks any ready mailbox per step (L145) but keeps the first assignment (L268), and `onDelete: "set null"` erases both ids when an account is removed. To survive removal and reconnect, match `mailboxes.email` or `mailboxes.fromEmail` to the stored `fromEmail` within the account (old rows hold the login email).
- Refuse on `mailboxes.status === "error"`; `paused` sends (D-05). Never return `err.message` from the mail server.

**Refusal check** (shared by the page and the send): query as in `isSuppressed` (`scheduler.ts` L25-43) but select `kind, value, reason` without `limit(1)`, then apply the UI-SPEC order. Do not trust `status === "unsubscribed"`: older rows got it from manual blocks. A real unsubscribe is `leadTag === "unsubscribe"` or an entry with reason `unsubscribe`; a bounce is `status === "bounced"` or reason `bounce`.

**Suppression** (L687-707): extend `addInternalSuppression`. It returns nothing today; add `.returning()` to count `Added {n}. {m} already on the list.` and insert the lines in one statement (up to 1,000).
```ts
await db.insert(suppressionEntries).values({ accountId, kind, value: clean, reason }).onConflictDoNothing();
```
For bounce and unsubscribe use `onConflictDoUpdate` on target `[accountId, kind, value]` with `set: { reason }`; manual keeps do-nothing. Remove (new): delete where `id`, `accountId` and `reason = 'manual'` (D-06); copy the shape of `deleteMailbox` (`mailboxes.ts` L111-115). `normalizeDomain` in `./enrich` is the existing domain cleaner; check it covers the UI-SPEC detection rules before writing another.

**Inbox list** (L718-740): add offset and a `limit(LIMIT + 1)` for `hasMore`, plus a total count. Snippets need the latest inbound body per lead. `listInternalInbox(accountId, "sent")` is also used by `sent/page.tsx` L37, which expects an array and relies on the 100 cap: keep it compatible or update it.

**"Answered"** (discretion): suggested is one nullable `answeredAt` column on `campaignLeads`, set on manual send and set to null by the inbound update (`inbox-sync.ts` L173-181). Needs reply is `status='replied' and answeredAt is null`; Replied is `answeredAt is not null`. This avoids comparing against email header dates. Run `drizzle-kit generate`. Migration-free alternative: a subquery for an outbound row with `stepNumber is null` newer than the last inbound.

### `server/internal/scheduler.ts`
- L170-177: a manually blocked lead is set to `unsubscribed`. The status check constraint has no "blocked" value. Smallest fix: set only `nextSendAt: null` and `status: "completed"` when no unsubscribe or bounce applies (D-07 holds). The card then reads `Sequence finished`; confirm that is acceptable. A `pending` lead set this way has no `lastSentAt`, so it stays out of the inbox.
- L259: `fromEmail: mailbox.email` becomes `mailbox.fromEmail || mailbox.email` (same expression as `mailer.ts` L47; share it).

### `server/internal/inbox-sync.ts`
Two `insert(suppressionEntries)...onConflictDoNothing()` calls (L109-112 bounce, L185-188 unsubscribe) need the reason upgrade. Route them through `addInternalSuppression` (check for an import cycle). L173-181 must clear `answeredAt`.

### `app/app/inbox/page.tsx`
Replace the internal branch (L41-139) with `Conversations`, copying the provider branch L162-212: the `href()` builder, `AutoRefresh seconds={60}`, tab nav L178-192, `Pager`, `offset` parsing L153 and UUID check L43. Do not auto-select `leads[0]`. `TABS` and `LIMIT` are at L24-29.

### `components/inbox/conversations.tsx`
`open` is typed `{campaignId, personId}` (L38) and it renders `ThreadView` itself (L108). Generalise to `open: string | null` and `thread: ReactNode` with a title; keep `key={current}` so drafts do not cross leads. **Two other callers to update:** `app/app/inbox/page.tsx` (provider branch) and `app/app/sent/page.tsx` L105. `ThreadView` is also rendered by `app/app/inbox/[campaignId]/[personId]/page.tsx` L52.

### `components/inbox/thread-view.tsx` and `thread-controls.tsx`
Message card L177-202, composer slot L204-210, lead card `aside` L213-228. Reuse `FormAlert neutral` for refusals (L208).

`ReplyForm` pattern (L19-44):
```tsx
const [body, setBody] = useState("");
const { state, pending, form } = useSave(async (prev, data) => {
  const result = await sendReplyAction(prev, data);
  if (result.ok) setBody("");
  return result;
});
```
The typed text is kept on error already. It is bound to `sendReplyAction` and numeric `Target`, and renders `SaveRow`; the design footer needs its own markup, so pass the action and hidden fields in (or add a sibling component). For `⌘/Ctrl+Enter` use `e.currentTarget.form?.requestSubmit()` guarded by `!pending`; `useSave`'s `onSubmit` handles it.

### `app/app/suppression/page.tsx` and components
Page shell L129-139 (`requireUser`, `ensureAccount`, `PageTitle`, `metadata`); add the `if (isInternalProvider())` branch as `inbox/page.tsx` L41 does, before the gateway calls. Add box copies `suppression-form.tsx` L18-31:
```tsx
const [state, action, pending] = useActionState(addSuppressionAction, {});
<FormAlert message={state.error ?? ""} />
<SubmitButton pending={pending} label="Block entries" busy="Saving…" />
```
React resets an uncontrolled `<form action>` after submit, so the textarea must be controlled (as in `ReplyForm`) to keep invalid lines. No `confirm()` use exists in the repo; Remove is a small client form calling `confirm()` in `onSubmit`.

### `components/app-shell/nav-items.ts`
Add next to L144, importing `Ban` from `lucide-react`:
```ts
{ slug: "mailboxes", label: "Mailboxes", href: "/app/mailboxes", icon: Mail, group: "setup" },
```
`app-sidebar.tsx` and `top-bar.tsx` pick it up automatically. The item is not gated by provider, so it also shows in non-internal mode.

### Test
Real database. Copy `review-gate.test.ts`: `truncateAll()` from `test/setup/db`, `ensureAccount`, a raw `insert into "user"`, `vi.stubGlobal`. Mock `@/server/internal/mailer` with `vi.mock` so nothing is sent. Run with the default vitest config (`test/integration/**`). Cover: refusals, tenant isolation on reply and remove, remove rejected for bounce/unsubscribe, reason upgrade, sequence stopped.

## Shared Patterns

| Concern | Source | Apply to |
|---|---|---|
| Auth and tenant | `requireUser` + `ensureAccount`, then `accountId` in every `where` | all pages and actions |
| Safe errors | `server/outreach/run.ts` L27-49 | new actions |
| Paging | `components/ui/pager.tsx`: `offset, limit, hasMore, href` | inbox, block list |
| Dates | `formatWhen(date.toISOString())` from `@/lib/format` | all |
| Alerts | `FormAlert` (`neutral` for refusals and status) from `auth-ui` | both screens |
| Provider branch | `isInternalProvider()` | inbox, suppression; leave provider paths unchanged in behaviour |

## No Analog Found

None. `confirm()` and the `⌘+Enter` shortcut are new small behaviours.
