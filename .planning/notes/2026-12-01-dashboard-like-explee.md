# Owner request 2026-12-01: app setup like the reference product

Source: two owner screenshots (not stored). Build with Outlead's own design and wording.
API support below is judged from endpoint names and summaries in the live spec; request and
response fields are not yet checked.

## Screens in the screenshots

Sidebar: MAILBOX (Inbox, Sent). SETUP (Project docs, Channels, Email sequence, LinkedIn sequence,
Auto-replies, Sending schedule, Targeting, Integrations, Suppress list).

Project home (titled with the customer's domain): four cards with charts (Sent, Delivered, Hot
leads, Spent) with campaign and period filters; payment/top-up card; channels and daily budget
slider with balance and Top up; campaigns table (name, state, channels, sent, reply rate, hot
leads, cost per lead, spent, daily cap, row menu, totals) with New campaign, Stop all, Active /
All / Archived; "managed campaigns" toggle.

## API support (paths under /public/api/v1/autogtm)

| Screen | Endpoints | Support |
|---|---|---|
| Project | projects (GET/POST), sender-name, mailboxes | yes |
| Performance cards | projects/{id}/analytics, billing/usage | likely; check "delivered" exists |
| Campaign table, new, start, stop, archive | campaigns, import, approve, start, stop, archive, status, analytics | yes |
| Daily budget | projects/{id}/budget, campaigns/{id}/budget, monthly-cap | yes |
| Managed toggle | projects/{id}/autopilot | likely |
| Inbox, reply, status, notes | inbox, reply, status, note, hot-leads | yes |
| Sent | campaigns/{id}/leads | likely |
| Email sequence | campaigns and projects my-copy, preview | first email; follow-ups unchecked |
| Targeting | campaigns/{id} GET/PATCH | likely |
| Suppress list | suppress-list/people, companies | yes |
| Integrations | webhooks | webhooks only (Standard plan) |
| Channels | budget endpoints | email only |
| LinkedIn sequence | none found | no |
| Sending schedule, Project docs, Auto-replies | none found by name | unconfirmed |

## Order

1. Project from domain (tenant mapping in explee_projects) and campaign list.
2. Money first: daily budget reserved as a wallet hold before it is set upstream; actual spend
   captured from billing/usage at cost + 20%; stop campaigns when credit runs out.
   No campaign start button before this works.
3. Performance cards, campaign actions, new campaign.
4. Inbox and Sent.
5. Targeting, email sequence, suppress list.

## Owner decision, 2026-12-01

Build only what the API provides. No LinkedIn (no sidebar item, channel row or table badge).
Leave out any other screen that turns out to have no endpoint; do not add placeholders for it.

## Constraints

Check every campaign, person and project id against the account's mapping before calling.
Never name the provider to customers.
