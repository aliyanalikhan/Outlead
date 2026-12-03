---
status: complete
---
# Summary

- `src/components/sample/sample-app.tsx`: the design's markup and sample data, converted once to React.
- Shown to accounts with no credit and no project on Overview, Campaigns, Inbox, Sent and four setup pages;
  `/app/sample` shows it to any signed-in user. Accounts with their own data keep the working pages.
- Marked "Sample data". Only view switching, tabs, filters and the slider react; other buttons do nothing.
- Changed from the file: free-credit and add-card wording, plan badge, addresses moved to .example,
  email price 0.045, balance shows the real credit, account menu added so users can log out.
- Browser specs updated to match.

shortcut: the sample is unchecked TypeScript with inline styles; replace it page by page when the real
pages need those elements.

tsc, eslint, next build and four test files passed. Playwright specs and other integration tests not run.
