# Humble Bundle - Auto Reveal Key

A Tampermonkey userscript that reveals all **not-yet-revealed** keys in your Humble Bundle library in one go and gives you a list to copy. Made for the library redesign of late 2026, where every game has its own page.

## Usage

1. Open [your library](https://www.humblebundle.com/home/library) and click **Reveal all keys** (bottom right).
2. The panel lists the unrevealed games on the current page. Untick anything you want to keep as a gift. **Scan 5 more pages** also looks at older purchases, and **Scan all pages** goes through your whole library from page 1. Scanning never reveals anything, and **Stop** keeps what was found so far.
3. Click **Reveal N keys** and confirm. Keep the tab open while it runs.
4. The list (`Game – KEY`) is copied when it finishes, if your browser allows that without a click; otherwise click **Copy list**. You can also copy only the keys or save a CSV.

Revealing can't be undone: a revealed key can no longer be sent as a Humble gift link.

## Good to know

- Games that were already revealed are skipped and never listed.
- Items without a key (such as Battle.net or Epic games that are redeemed straight to a linked account) are skipped.
- Failed games are shown with a link to their page. The script stops after 3 failures in a row.
- Keys are saved in your browser as they are revealed, so an interrupted run loses nothing. They stay there until you start a new run after a finished one, or click **Clear**.
- The old behaviour, revealing as soon as you open a single game's page, is now off by default. Turn it on with the checkbox in the panel.
- The site must be in English, because the script looks for the **Reveal** button by its text.

## Installation

1. Install [Tampermonkey](https://www.tampermonkey.net/) in your browser.
2. Open [humble-auto-reveal.user.js](https://raw.githubusercontent.com/DutchProcrastinator/humble-auto-reveal/main/humble-auto-reveal.user.js) and click **Install**.

## License

GPL-3.0-or-later
