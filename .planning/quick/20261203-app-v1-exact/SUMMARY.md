---
status: complete
---
# Summary

- The sample now shows for any active account without a project. "New campaign" opens `/app?real=1`, the real setup form.
- Local development renders the design word for word; builds use the labelled version (no $30 offer, .example addresses).
- Added the design file's own styles and its box sizing. Screenshots of eight views against the file at 1360x900
  differ by 0.00-0.04% of pixels.

shortcut: two generated copies of the sample; keep one once the design's offer and copy are settled.

tsc, eslint, next build and three test files passed. Playwright specs and other integration tests not run.
The signed-in app was not viewed with a real session.
