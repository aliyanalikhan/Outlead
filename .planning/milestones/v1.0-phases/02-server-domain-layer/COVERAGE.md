# API Coverage: outreach and lead-data provider, and Paddle

> Full coverage by default. Opt-outs are explicit, reasoned decisions.
> Phase 2 builds the server layer. INTEGRATE means used by code that exists after this phase (some already built before it, some only by the free live check).
> Placeholders: {pr} project id, {c} campaign id, {p} person id, {a} attachment id.

## Provider API (paths under /public/api/v1, from the saved OpenAPI spec)

| capability | decision | reason |
|---|---|---|
| POST search/people | INTEGRATE | |
| POST enrich/email | INTEGRATE | |
| POST search/companies | OPT-OUT | lead search screens are Phase 3 (LEAD-01) |
| POST search/companies-by-domains | OPT-OUT | Phase 3 (LEAD-03) |
| POST search/people-by-domains | OPT-OUT | Phase 3 (LEAD-03) |
| POST search/nl-to-filters | OPT-OUT | Phase 3 plain-English search |
| POST enrich/phone | OPT-OUT | Phase 3 (LEAD-07) |
| POST enrich/email/batch | OPT-OUT | Phase 3 background jobs (LEAD-05) |
| GET enrich/email/batch/{task_id} | OPT-OUT | Phase 3 background jobs (LEAD-05) |
| POST find-and-enrich | OPT-OUT | Phase 3 (LEAD-06) |
| GET find-and-enrich/{task_id} | OPT-OUT | Phase 3 (LEAD-06) |
| GET tasks | OPT-OUT | Phase 3 task tracking |
| GET billing/balance | OPT-OUT | master balance view is Phase 5 (ADM-03) |
| GET autogtm/projects | INTEGRATE | |
| POST autogtm/projects | INTEGRATE | |
| GET autogtm/projects/{pr} | INTEGRATE | |
| GET autogtm/projects/{pr}/sender-name | OPT-OUT | Phase 4 (CAMP-10) |
| PUT autogtm/projects/{pr}/sender-name | OPT-OUT | Phase 4 (CAMP-10) |
| GET autogtm/projects/{pr}/monthly-cap | OPT-OUT | the daily budget is the spend lever |
| PUT autogtm/projects/{pr}/monthly-cap | OPT-OUT | the daily budget is the spend lever |
| GET autogtm/projects/{pr}/budget | OPT-OUT | the budget is read from the project read |
| PATCH autogtm/projects/{pr}/budget | INTEGRATE | |
| GET autogtm/projects/{pr}/autopilot | INTEGRATE | |
| PATCH autogtm/projects/{pr}/autopilot | INTEGRATE | |
| GET autogtm/projects/{pr}/inbox | INTEGRATE | |
| GET autogtm/projects/{pr}/inbox/changes | OPT-OUT | inbox sync is Phase 4 (INBX-08) |
| GET autogtm/projects/{pr}/analytics | OPT-OUT | Phase 5 analytics (ANLY-02) |
| GET autogtm/projects/{pr}/my-copy | OPT-OUT | email brief editing is Phase 4 (CAMP-03) |
| PATCH autogtm/projects/{pr}/my-copy | OPT-OUT | email brief editing is Phase 4 (CAMP-03) |
| GET autogtm/projects/{pr}/domain-suggestions | OPT-OUT | sending domain orders are v2 (DOM-01) |
| GET autogtm/projects/{pr}/domain-availability | OPT-OUT | sending domain orders are v2 (DOM-01) |
| GET autogtm/projects/{pr}/mailboxes | OPT-OUT | sending domain orders are v2 (DOM-01) |
| GET autogtm/campaigns | INTEGRATE | |
| POST autogtm/campaigns | OPT-OUT | Phase 4 (CAMP-02) |
| GET autogtm/campaigns/{c} | OPT-OUT | Phase 4 campaign detail (CAMP-03) |
| PATCH autogtm/campaigns/{c} | OPT-OUT | Phase 4 (CAMP-03, CAMP-08) |
| GET autogtm/campaigns/{c}/my-copy | OPT-OUT | Phase 4 email briefs (CAMP-03) |
| PATCH autogtm/campaigns/{c}/my-copy | OPT-OUT | Phase 4 email briefs (CAMP-03) |
| PUT autogtm/campaigns/{c}/my-copy/source | OPT-OUT | Phase 4 email briefs (CAMP-03) |
| GET autogtm/campaigns/{c}/my-copy/preview | OPT-OUT | Phase 4 (CAMP-04) |
| POST autogtm/campaigns/{c}/approve | OPT-OUT | Phase 4 (CAMP-05), only through the governor |
| PATCH autogtm/campaigns/{c}/budget | OPT-OUT | Phase 4, changes the project total so it needs the governor |
| POST autogtm/campaigns/{c}/start | OPT-OUT | Phase 4 (CAMP-06), only through the governor |
| POST autogtm/campaigns/{c}/stop | OPT-OUT | Phase 4 (CAMP-06); budget 0 is the stop used now |
| POST autogtm/campaigns/{c}/archive | OPT-OUT | Phase 4 (CAMP-06) |
| POST autogtm/campaigns/{c}/unarchive | OPT-OUT | Phase 4 (CAMP-06) |
| GET autogtm/campaigns/{c}/status | OPT-OUT | Phase 4 plain-English status (CAMP-09) |
| GET autogtm/campaigns/{c}/analytics | OPT-OUT | Phase 5 (ANLY-01) |
| GET autogtm/campaigns/{c}/emails/performance | OPT-OUT | Phase 5 (ANLY-03) |
| POST autogtm/campaigns/import | OPT-OUT | Phase 4 (CAMP-07) |
| GET autogtm/campaigns/import/{task_id} | OPT-OUT | Phase 4 (CAMP-07) |
| GET autogtm/campaigns/import/{task_id}/rows | OPT-OUT | Phase 4 (CAMP-07) |
| GET autogtm/campaigns/{c}/leads | INTEGRATE | |
| GET autogtm/campaigns/{c}/inbox | OPT-OUT | the project inbox with a campaign filter covers it |
| GET autogtm/campaigns/{c}/inbox/changes | OPT-OUT | inbox sync is Phase 4 (INBX-08) |
| GET autogtm/campaigns/{c}/inbox/{p} | INTEGRATE | |
| GET autogtm/campaigns/{c}/inbox/{p}/attachments/{a} | OPT-OUT | download route is Phase 4 (INBX-04); only metadata is exposed now |
| POST autogtm/campaigns/{c}/attachments | OPT-OUT | reply attachments are Phase 4 (INBX-03) |
| POST autogtm/campaigns/{c}/inbox/{p}/reply | INTEGRATE | |
| GET autogtm/campaigns/{c}/inbox/{p}/note | OPT-OUT | the note arrives with the thread read; editing is Phase 4 |
| POST autogtm/campaigns/{c}/inbox/{p}/note | OPT-OUT | Phase 4 (INBX-05) |
| POST autogtm/campaigns/{c}/inbox/{p}/status | OPT-OUT | Phase 4 (INBX-05) |
| POST autogtm/campaigns/{c}/inbox/{p}/mark-replied | OPT-OUT | Phase 4 inbox |
| GET autogtm/hot-leads | INTEGRATE | |
| GET autogtm/erased-leads | OPT-OUT | erasure is Phase 5 (COMP-02) |
| GET autogtm/suppress-list/people | INTEGRATE | |
| POST autogtm/suppress-list/people | INTEGRATE | |
| GET autogtm/suppress-list/people/{list_name} | INTEGRATE | |
| PATCH autogtm/suppress-list/people/{list_name} | OPT-OUT | never exposed: a scope change can apply a list to every customer |
| DELETE autogtm/suppress-list/people/{list_name} | OPT-OUT | removal arrives with do-not-contact screens in Phase 4 (COMP-01) |
| GET autogtm/suppress-list/companies | INTEGRATE | |
| POST autogtm/suppress-list/companies | INTEGRATE | |
| GET autogtm/suppress-list/companies/{list_name} | INTEGRATE | |
| PATCH autogtm/suppress-list/companies/{list_name} | OPT-OUT | never exposed: a scope change can apply a list to every customer |
| DELETE autogtm/suppress-list/companies/{list_name} | OPT-OUT | removal arrives with do-not-contact screens in Phase 4 (COMP-01) |
| GET autogtm/webhooks | OPT-OUT | provider webhooks are Phase 4 |
| POST autogtm/webhooks | OPT-OUT | provider webhooks are Phase 4 and need a paid plan |
| GET autogtm/webhooks/{webhook_id} | OPT-OUT | provider webhooks are Phase 4 |
| DELETE autogtm/webhooks/{webhook_id} | OPT-OUT | provider webhooks are Phase 4 |
| GET autogtm/billing | INTEGRATE | |
| GET autogtm/billing/usage | INTEGRATE | |
| GET autogtm/billing/activity | OPT-OUT | lists recent deposits only, cannot reconcile customer spend |
| GET me | INTEGRATE | |
| POST feedback | OPT-OUT | not needed |
| GET dedup/people | OPT-OUT | not needed yet |
| POST dedup/people | OPT-OUT | not needed yet |
| GET dedup/people/{list_id} | OPT-OUT | not needed yet |
| DELETE dedup/people/{list_id} | OPT-OUT | not needed yet |
| GET dedup/companies | OPT-OUT | not needed yet |
| POST dedup/companies | OPT-OUT | not needed yet |
| GET dedup/companies/{list_id} | OPT-OUT | not needed yet |
| DELETE dedup/companies/{list_id} | OPT-OUT | not needed yet |

## Paddle Billing

| capability | decision | reason |
|---|---|---|
| webhook signature verification | INTEGRATE | |
| event transaction.completed | INTEGRATE | |
| events adjustment.created and adjustment.updated | INTEGRATE | |
| adjustment action refund | INTEGRATE | |
| adjustment action chargeback and chargeback_reverse | INTEGRATE | |
| adjustment action chargeback_warning and its reverse | INTEGRATE | |
| adjustment action credit and credit_reverse | OPT-OUT | assumed to return no money for card-paid packs |
| events customer.created and customer.updated | INTEGRATE | |
| subscription events mirror | INTEGRATE | |
| checkout overlay with customData | INTEGRATE | |
| customer portal sessions | INTEGRATE | |
| create adjustments through the API | OPT-OUT | the owner issues refunds in the Paddle dashboard |
| create transactions through the API | OPT-OUT | checkout opens with price ids in the browser |
| one-time charge against a saved card | OPT-OUT | auto top-up is Phase 3 (WAL-05) |
