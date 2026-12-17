# Handoff (2026-12-17)

## Completed
- 2.1.1: added `@icon` (Humble Bundle favicon via Google's favicon service).
- Earlier: 2.1.0 "Scan all pages" button; 2.0 library panel that reveals all unrevealed keys and lists them to copy or save as CSV.
- Added `TASKS.md` and `DECISIONS.md`; cold-start rule in `AGENTS.md`.
- Files: `humble-auto-reveal.user.js`, `AGENTS.md`, `HANDOFF.md`, `TASKS.md`, `DECISIONS.md`.

## Current State
- Version 2.1.1 is on `main`; no uncommitted changes. `node --check` passes.
- Not tested: Firefox, and the automatic copy at the end of a real run.
- No known bugs.

## Next Step
- No task is planned. If a Humble site change breaks the script, start with `rowRecord`, `parseState` and `revealButtons` in `humble-auto-reveal.user.js`.
