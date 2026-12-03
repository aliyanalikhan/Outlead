---
status: complete
---
# Summary

- Reverted 4213c1b (the other design), keeping the shared thread view and daily spend query.
- Left sidebar with campaign list, credit card and account; breadcrumb top bar with Help.
- Overview: greeting, range switch, action banner, number cards, spend chart, daily budget, campaigns table.
- Campaign: status pill, stage cards, Setup / Leads / Funnel tabs, status card.
- Inbox and Sent: list, opened conversation and lead card side by side.
- Setup stays as separate pages in a centred column.
- Left out (no backend or data): search, plan badge, New campaign, agent log and chat, inbox rate,
  sparklines and sent/replies chart (spend shown), cost and spend per campaign, per-country schedule.

tsc, eslint, next build and the open-thread, theme and template-copy tests passed. Other integration tests
and Playwright specs not run. Signed-in pages not viewed with real account data.
