# Phase 6 coverage: requirements, sources and provider API

> Full coverage by default. Opt-outs are explicit, reasoned decisions.
> Placeholders: {pr} project id, {c} campaign id, {p} person id, {a} attachment id.
> Decision words: INTEGRATE = built or fixed in this phase; CARRY = already integrated in an earlier phase and left as is; OPT-OUT = not built, with the reason.
> Paths are under /public/api/v1 in .planning/reference/explee-openapi.json (92 paths, checked 2026-12-02).

## 1. Requirements introduced by this phase

The roadmap listed no requirement IDs for Phase 6. These are derived from the phase goal and the locked decisions.

| ID | Requirement | Plans |
|---|---|---|
| UI6-01 | The app and the public pages use the light theme with Geist and Geist Mono; the design template is a visual reference only | 06-01, 06-05 |
| UI6-02 | The app shell has the grouped sidebar (Overview, Leads, Campaigns, Inbox, Sent, Analytics, Setup group, Billing, Settings), a top bar with available credit and a Top up link, and locks that follow the account | 06-01 |
| UI6-03 | Overview shows real figures only (analysis state, seven-day KPIs, budget card with an emails-a-day estimate from the price book, campaign cards) | 06-04 |
| UI6-04 | Landing, pricing, welcome, legal and auth pages match the template look with unchanged copy and no promotional template text | 06-05 |
| AGT6-01 | After the customer enters a domain the app shows the analysis state (creating, then ready) and the suggested campaigns | 06-04 |
| AGT6-02 | Review before sending: budget stays 0 until Approve; Approve and Resume go through the Phase 2 wallet hold and spend governor; refused when credit cannot cover the budget; review panel with targeting, lead counts, sample emails, deadline | 06-02, 06-04 |
| AGT6-03 | Customers cannot switch auto-manage on, so nothing auto-starts or auto-approves | 06-02, 06-04 |
| AGT6-04 | Company profile stored in Postgres and folded into the campaign instructions within 3,000 characters | 06-03, 06-07 |
| AGT6-05 | Targeting fields editable with a re-aim warning before saving, enforced on the server | 06-03, 06-07 |
| AGT6-06 | Sending schedule (send days) editable | 06-03, 06-07 |
| AGT6-07 | Auto-replies: enabled, delay, CC addresses | 06-03, 06-07 |
| AGT6-08 | Email sequence: instructions, follow-up instructions, language, My copy with preview | 06-03, 06-07 |
| AGT6-09 | Inbox (three tabs, thread, reply, status, note) and Sent views in the new shell | 06-06 |
| AGT6-10 | Every gateway read or write the phase touches matches the verified provider shape, with a cross-tenant test per export | 06-02, 06-03, 06-06 |
| AGT6-11 | Default shared mailboxes only: no domain, mailbox or sender-name screen | 06-07 (constraint) |

## 2. Multi-source coverage audit

### GOAL (Phase 6 goal: restyle the signed-in app and public pages from the template, and connect the outreach-agent features the app does not expose yet, with Phase 2 money rules untouched)

| Goal item | Covered by |
|---|---|
| Visual redesign of app and public pages | 06-01, 06-05 |
| Business analysis result and suggested campaigns | 06-04 |
| Review before sending | 06-02, 06-04 |
| Setup pages wired to the provider | 06-03, 06-07 |
| Inbox and Sent in the new shell | 06-06 |
| Default shared mailboxes only | 06-07 (no such screens) |
| Money rules untouched | 06-02 (reuses setDailyBudget, rebalance, spend governor; prohibition tests) |

### REQ: see section 1; every ID appears in at least one plan's requirements field.

### RESEARCH (no 06-RESEARCH.md exists; the provider findings verified for this phase are written into the plan contexts)

| Finding | Covered by |
|---|---|
| Campaign statuses discovery, review, outreach, listening, error, archived and the start, approve flow | 06-02 (approve and start rules), 06-04 (stage tracker) |
| The provider auto-approves a review after 12 hours only when auto-manage is on | 06-02 (customers cannot turn it on), 06-04 (deadline shown as none unless on) |
| Budget 0 pauses all sending | 06-02 (the gate) |
| Whether start from discovery is allowed at budget 0 is not settled by the spec | 06-02 (reads allowed_actions, never assumes), live check script, 06-04 human-check |
| A stopped review resumes without another approve | 06-02 (resume needs an approval record) |
| Campaign PATCH limits, 90 second content check, 409 targeting_editable | 06-03 |
| My copy modes, source, variables, warnings | 06-03, 06-07 |
| Autopilot fields; auto-reply fields are separate from auto-manage | 06-03 (never writes autopilot_enabled) |
| Existing gateway reads were written against guessed shapes (inbox items, sent_at, PATCH on thread, hot_leads, /autogtm/analytics, /campaigns/{c}/preview, a campaign PATCH with fields that do not exist) | 06-02, 06-03, 06-06 |
| Webhooks need the Standard plan; keep polling | not changed (CTX-07) |

### CONTEXT (06-CONTEXT.md; the file has no numbered decisions, so these IDs are assigned here)

| ID | Decision | Covered by |
|---|---|---|
| CTX-01 | Template is visual only: no pricing, free credit, per-email price, testimonial, metric copy; prices unchanged | 06-01, 06-04, 06-05 (copy test) |
| CTX-02 | Light theme, Geist and Geist Mono, template tokens | 06-01, 06-05 |
| CTX-03 | Stack unchanged, no new UI libraries | all plans (prohibition) |
| CTX-04 | All provider calls through the gateway with the tenant check first; key never in the browser | 06-02, 06-03, 06-06 (cross-tenant cases, leaks tests) |
| CTX-05 | Budget 0 until Approve, then set budget and approve or start; show the deadline; verify statuses and the effect of budget 0 | 06-02, 06-04 |
| CTX-06 | Wallet hold and spend governor gate Approve and Start; refuse when the wallet cannot cover the budget | 06-02 |
| CTX-07 | Provider billing facts (402, payment_required, Standard plan webhooks) and the polling fallback | no change; sync untouched |
| CTX-08 | Company profile in Postgres, folded into instructions, 3,000 characters, labelled as limited | 06-03, 06-07 |
| CTX-09 | Targeting fields and the warning before saving | 06-03, 06-07 |
| CTX-10 | Instructions, follow-up instructions, language, schedule, My copy, auto-reply fields | 06-03, 06-07 |
| CTX-11 | Phase 4 and 5 features keep working and their tests pass | every plan runs the existing suites; 06-02 narrows only the start action and the settings form that could not work against the provider |
| S-01 | Nav groups Overview, Campaigns, Inbox, Sent, Setup (five pages), Billing; top bar with balance and top-up | 06-01 |
| S-02 | No chat-with-the-agent panel and no placeholders for missing endpoints | 06-04, 06-07 (prohibitions) |
| S-03 | Dashboard daily budget control with estimated emails per day from the price book | 06-04 |
| SC-1 to SC-6 | The six scope items in the phase boundary | same mapping as the GOAL table |
| Deferred | LinkedIn, referral program, own domains and mailboxes, project-docs uploads, global kill switch, GDPR erasure wiring | not planned anywhere (checked: no plan builds them) |

## 3. Provider API coverage (autogtm paths; search, enrich, dedup, me and feedback paths have no Phase 6 change)

| capability | decision | plan or reason |
|---|---|---|
| GET autogtm/projects | CARRY | Phase 2 |
| POST autogtm/projects | CARRY | 06-02 passes reviewFirst so new projects are gated |
| GET autogtm/projects/{pr} | CARRY | sync reads status; the analysis state in 06-04 uses the stored status |
| GET autogtm/projects/{pr}/sender-name | OPT-OUT | not in the phase list |
| PUT autogtm/projects/{pr}/sender-name | OPT-OUT | needs a provider plan Outlead does not buy |
| GET autogtm/projects/{pr}/monthly-cap | OPT-OUT | the daily budget is the spend lever |
| PUT autogtm/projects/{pr}/monthly-cap | OPT-OUT | same |
| GET autogtm/campaigns | CARRY | the tenant check list |
| POST autogtm/campaigns | OPT-OUT | campaigns come from the analysis; creating one by hand is not in this phase |
| GET autogtm/campaigns/{c} | INTEGRATE | 06-02 getCampaign and getCampaignReview |
| PATCH autogtm/campaigns/{c} | INTEGRATE | 06-03 updateCampaign |
| GET autogtm/campaigns/{c}/my-copy | INTEGRATE | 06-03 getMyCopy, page in 06-07 |
| PATCH autogtm/campaigns/{c}/my-copy | INTEGRATE | 06-03 updateMyCopy |
| PUT autogtm/campaigns/{c}/my-copy/source | INTEGRATE | 06-03 setMyCopySource |
| GET autogtm/campaigns/{c}/my-copy/preview | INTEGRATE | 06-02 previewCampaignEmail (fixes the wrong path), shown in 06-04 and 06-07 |
| GET autogtm/projects/{pr}/my-copy | OPT-OUT | the shared project copy is shown through each campaign's own read; no separate editor |
| PATCH autogtm/projects/{pr}/my-copy | OPT-OUT | same |
| POST autogtm/campaigns/{c}/approve | INTEGRATE | 06-02 approveCampaign, only through approveWithBudget |
| POST autogtm/campaigns/import | OPT-OUT | CSV import is not Phase 6. Open issue: the existing import code calls a path that is not in the spec, and a corrected import starts sending without review, so it must be gated before it is fixed |
| GET autogtm/campaigns/import/{task_id} | OPT-OUT | same |
| GET autogtm/campaigns/import/{task_id}/rows | OPT-OUT | same |
| GET autogtm/hot-leads | INTEGRATE | 06-06 (fixes the response key) |
| GET autogtm/erased-leads | OPT-OUT | erasure wiring is deferred |
| GET autogtm/campaigns/{c}/leads | INTEGRATE | 06-06 Sent page (fixes the shape and adds paging) |
| GET autogtm/projects/{pr}/inbox | INTEGRATE | 06-06 (fixes the shape, adds tabs and paging) |
| GET autogtm/projects/{pr}/inbox/changes | OPT-OUT | the polling fallback is unchanged |
| GET autogtm/campaigns/{c}/inbox | OPT-OUT | the project inbox with a campaign filter covers it |
| GET autogtm/campaigns/{c}/inbox/changes | OPT-OUT | same as above |
| GET autogtm/campaigns/{c}/inbox/{p} | INTEGRATE | 06-06 (fixes message time and type) |
| GET autogtm/campaigns/{c}/inbox/{p}/attachments/{a} | CARRY | download route unchanged |
| POST autogtm/campaigns/{c}/attachments | OPT-OUT | reply attachments are not in this phase |
| POST autogtm/campaigns/{c}/inbox/{p}/reply | CARRY | 06-06 keeps the reply form |
| GET autogtm/campaigns/{c}/inbox/{p}/note | OPT-OUT | the note arrives with the thread read |
| POST autogtm/campaigns/{c}/inbox/{p}/note | INTEGRATE | 06-06 updateLead (replaces a PATCH that does not exist) |
| POST autogtm/campaigns/{c}/inbox/{p}/status | INTEGRATE | 06-06 updateLead |
| POST autogtm/campaigns/{c}/inbox/{p}/mark-replied | OPT-OUT | not in this phase |
| GET autogtm/projects/{pr}/budget | OPT-OUT | the budget is read from the project |
| PATCH autogtm/projects/{pr}/budget | CARRY | only through setDailyBudget and the governor; 06-02 keeps it at 0 until Approve |
| PATCH autogtm/campaigns/{c}/budget | OPT-OUT | changes the project total, so it belongs to the governor |
| POST autogtm/campaigns/{c}/stop | CARRY | Pause |
| POST autogtm/campaigns/{c}/start | INTEGRATE | 06-02 startSearch and resumeCampaign only; no generic start remains |
| POST autogtm/campaigns/{c}/archive | CARRY | 06-04 controls |
| POST autogtm/campaigns/{c}/unarchive | CARRY | 06-04 controls |
| GET autogtm/campaigns/{c}/analytics | OPT-OUT | the project analytics read covers it |
| GET autogtm/projects/{pr}/analytics | INTEGRATE | 06-02 getCampaignAnalytics (fixes the wrong path and shape) |
| GET autogtm/campaigns/{c}/emails/performance | OPT-OUT | variant tables are not shown |
| GET autogtm/campaigns/{c}/status | INTEGRATE | 06-02 getCampaignStatus; Find leads and the review state use it |
| GET and POST autogtm/suppress-list/people and companies, and GET by name | CARRY | Phase 5 |
| PATCH and DELETE autogtm/suppress-list/* | OPT-OUT | unchanged from Phase 2 |
| GET, POST, DELETE autogtm/webhooks | OPT-OUT | need a plan Outlead does not buy; polling stays |
| GET autogtm/projects/{pr}/domain-suggestions | OPT-OUT | own domains are out of scope |
| GET autogtm/projects/{pr}/domain-availability | OPT-OUT | same |
| GET autogtm/projects/{pr}/mailboxes | OPT-OUT | default shared mailboxes only, nothing to show or order |
| GET autogtm/projects/{pr}/autopilot | INTEGRATE | 06-03 getAutoReply; the sync keeps reading autopilot_enabled |
| PATCH autogtm/projects/{pr}/autopilot | INTEGRATE | 06-03 updateAutoReply writes only the three auto-reply fields; auto-manage stays with the Phase 2 writer, off |
| GET autogtm/billing | CARRY | Phase 2 |
| GET autogtm/billing/usage | CARRY | Phase 2 |
| GET autogtm/billing/activity | OPT-OUT | unchanged from Phase 2 |

## 4. Open items for the owner (also in the planning report)

1. The provider approves a review after 12 hours only when auto-manage is on. Outlead keeps it off, so there is no deadline unless an old project has it on; the review page says nothing is sent until approved.
2. The Auto-replies page controls the AI auto-reply (auto_reply_enabled, delay, CC). The provider's auto-manage switch (autopilot_enabled) is not exposed, because it would start and approve campaigns without review.
3. Whether Find leads works at project budget 0 must be confirmed on a real project (scripts/review-gate-check.mjs, read-only, run by the owner). If the provider refuses, the review flow's first step needs an owner decision.
4. The existing gateway code for inbox, thread, leads, hot leads, analytics, preview and campaign update did not match the provider's real responses. Phase 6 corrects the ones its screens use. The CSV import code still calls a path that does not exist.
5. The sender-name write needs a provider plan Outlead does not have, so it is not built.
6. Pages with the 90 second content check set maxDuration to 120 seconds; confirm the hosting plan allows it.
