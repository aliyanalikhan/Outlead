---
status: complete
---
# New campaign button

Button on the Overview and Campaigns tables opens `/app/campaigns/new` (name, plus optional role, place, offer).
`createCampaign` in the gateway calls the provider's Create campaign for the caller's own project, 5 per hour, with a retry key.

Checked: type-check, lint, gateway tests. Not checked: the look in a browser, a real provider call.
