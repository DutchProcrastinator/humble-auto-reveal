# Handoff (2026-12-18)

## Completed
- 2.1.2: a run once reported no unrevealed keys and a retry worked. Probable cause: the panel counted before the library rows had loaded or hydrated. Opening the panel now waits up to 15 s for them.
- Added console logging (`[humble-auto-reveal]` prefix): row/record counts when the panel opens, per scanned page, and each failed reveal.
- Found from the user's console: in Firefox the automatic copy at the end of a run is denied (no recent click); the "click Copy list" fallback works.
- Files: `humble-auto-reveal.user.js`, `TASKS.md`, `AGENTS.md`, `HANDOFF.md`.

## Current State
- 2.1.2 pushed to `main`; working tree clean; `node --check` passes.
- The root cause is unconfirmed (the user doesn't remember the panel's message); the fix was not tested on a fake page.
- The user's page 1 still has 7 unrevealed keys (possibly kept as gifts on purpose).

## Next Step
- If the bug recurs, ask for the `[humble-auto-reveal]` console lines and check `unrevealedIn`/`rowRecord` (open) or `revealOne`/`keyState` ("already revealed, skipped") in `humble-auto-reveal.user.js`.
