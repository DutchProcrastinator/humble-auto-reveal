# Handoff (2026-12-16)

## Completed
- 2.0: library panel that reveals all unrevealed keys and lists them to copy or save as CSV.
- 2.0.1: fallback copy method and a clear message when the browser blocks copying.
- Updated the README and the GitHub repo description.
- Files: `humble-auto-reveal.user.js`, `README.md`, plus new `AGENTS.md`, `CLAUDE.md`, `HANDOFF.md`.

## Current State
- Version 2.0.1 is on `main`; no uncommitted changes.
- The user confirmed that revealing and copying work. Copy buttons were also tested in headless Chrome on a fake page, with each copy method blocked.
- Not tested: Firefox, and the automatic copy at the end of a real run in 2.0.1.
- No known bugs. Local branch `feat/reveal-all-list` is fully merged and can be deleted.

## Next Step
- No task is planned. If a Humble site change breaks the script, start with `rowRecord`, `parseState` and `revealButtons` in `humble-auto-reveal.user.js`.
