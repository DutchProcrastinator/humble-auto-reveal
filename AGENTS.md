# humble-auto-reveal

Single-file Tampermonkey userscript (`humble-auto-reveal.user.js`) for the Humble Bundle library redesign of late 2026. No build step, no dependencies.

## Cold start
- Read `HANDOFF.md`, `TASKS.md` and `DECISIONS.md` before exploring or editing.

## Commands
- Syntax check: `node --check humble-auto-reveal.user.js`
- There is no test suite. Test UI changes on a local fake page served at `/home/library`, never by revealing real keys.

## Rules
- Bump `@version` on every script change. Pushing to `main` publishes it: `@updateURL`/`@downloadURL` point there.
- Revealing a key can't be undone. Never reveal without the user's confirmation in the panel; auto-reveal on a game's page stays off by default.
- Keep `@grant none`: the script reads React's internal properties on page elements, which a sandbox may hide.
- `@icon` uses Google's favicon service for humblebundle.com.
- License: GPL-3.0-or-later.

## How it works
- Library rows: the key record comes from React fiber props (`rowRecord`), because the "reveal your key" banner only shows for keys with an expiry date.
- Key state: fetch the game's page with the `RSC: 1` header and parse it (`keyState`, `parseState`). This never reveals anything.
- Reveal: load the game's page in an off-screen iframe, click its Reveal button, then poll `keyState` for the key. Buttons are found by their English text.
- Wait for React hydration (`isHydrated`) before clicking.
- Results are saved in localStorage after each key, so an interrupted run loses nothing.
- Copying tries `execCommand('copy')` first, then the clipboard API with a 2 s timeout (it can hang on a permission prompt), then selects the text for Ctrl+C.
- Use in-panel confirmation, not `confirm()`, which some browsers suppress.
- Opening the panel waits for library rows to be rendered and hydrated before counting; counting too early finds no keys.
- Log diagnostics with `log()` (console prefix `[humble-auto-reveal]`); never log keys.
