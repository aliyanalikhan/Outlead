---
status: complete
---
`src/server/internal/credit.ts` holds the check; actions, reply and scheduler use it. Test added in internal-sync.test.ts.
Not done: nothing is charged per use, so any positive balance unlocks the engine.
