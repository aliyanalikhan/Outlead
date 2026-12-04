# Owner feedback after first live website analysis (2026-12-04, user swagga, swaggatv.ai)

## Done, not committed or deployed
- Working animation on website analysis and lead search (`src/components/overview/working.tsx`).
- Removed the "Add credits" banner from Settings.

## Open
1. Onboarding asks nothing about the business (add questions before or after analysis).
2. After analysis, show what was found (offer, customer problem, target role, geography per campaign).
3. Company profile is empty: it is Outlead's own table and nothing fills it from the analysis. Prefill it.
4. Targeting is inaccurate: make review and editing of targeting part of onboarding.
5. Email sequence page shows "We couldn't load this just now". Cause unknown; no matching error in the last 10 min of live logs.
6. Pause / resume / archive are hard to find (campaign page only); add to the campaign list. Provider API has no campaign delete (verify in spec).
7. Overview shows no next step or progress after analysis (all campaigns "Find leads").
