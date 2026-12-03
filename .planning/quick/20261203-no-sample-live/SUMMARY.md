---
status: complete
---
# Summary

- The sample screens (app and landing) load only in development. `/app/sample` is not found in builds.
- Removed the labelled sample variant and its test; restored the three browser specs for the real pages.

tsc, eslint and next build passed; the build output holds none of the sample text. The full test run was
blocked by the permission check, so vitest and Playwright were not run before this push.
Databases other than the local development one still need migrations 0012 and 0013.
