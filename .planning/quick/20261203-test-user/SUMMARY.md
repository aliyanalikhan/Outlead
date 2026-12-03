---
status: complete
---
# Summary

`scripts/create-test-user.mjs` creates a verified user with a random password in `.test-login.txt` (ignored).
No credit, no admin role, no login bypass in the app. The owner runs it; not run against a database here.

`--sql` mode added: Vercel hides the live database address, so the owner pastes `.test-user.sql` into the database console.
