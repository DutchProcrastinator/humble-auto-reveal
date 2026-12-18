// ==UserScript==
// @name         Humble Bundle - Auto Reveal Key
// @namespace    http://tampermonkey.net/
// @version      2.1.2
// @icon         https://www.google.com/s2/favicons?sz=64&domain=humblebundle.com
// @license      GPL-3.0-or-later
// @description  Reveals all not-yet-revealed keys in your Humble Bundle library in one go and gives you a list to copy.
// @match        https://www.humblebundle.com/*
// @grant        none
// @noframes
// @updateURL    https://raw.githubusercontent.com/DutchProcrastinator/humble-auto-reveal/main/humble-auto-reveal.user.js
// @downloadURL  https://raw.githubusercontent.com/DutchProcrastinator/humble-auto-reveal/main/humble-auto-reveal.user.js
// ==/UserScript==

(function () {
    'use strict';

    const LIBRARY = '/home/library';
    const CONTENT = '/home/library/content/';
    const ROWS = `main a[href^="${CONTENT}"]`;
    const DELAY_MS = 1500; // pause between games
    const MAX_FAILS_IN_A_ROW = 3;
    const EMPTY_MS = 8000; // how long a loaded library page must stay without games to count as empty
    const STORE = 'tm-humble-reveal-results';
    const AUTO = 'tm-humble-reveal-auto';

    const log = (...args) => console.log('[humble-auto-reveal]', ...args);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    async function waitFor(fn, timeout, step = 250) {
        const end = Date.now() + timeout;
        for (;;) {
            const value = await fn();
            if (value) return value;
            if (Date.now() >= end) return null;
            await sleep(step);
        }
    }

    // ---------- Reading the site ----------

    // Each library row gets its full key record as a React prop. That is more
    // reliable than the "Please reveal your key" banner, which Humble only
    // shows for keys that have an expiry date.
    function rowRecord(link) {
        const id = rowId(link);
        const fiberKey = Object.keys(link).find((k) => k.startsWith('__reactFiber$'));
        let fiber = fiberKey && link[fiberKey];
        for (let hops = 0; fiber && hops < 12; hops++, fiber = fiber.return) {
            const props = fiber.memoizedProps;
            if (!props || typeof props !== 'object') continue;
            const candidates = [props, ...Object.values(props), ...Object.values(props.alert?.props || {})];
            const hit = candidates.find((c) => c && typeof c === 'object' && c.redemptionData && c.id === id);
            if (hit) return hit;
        }
        return null;
    }

    const rowId = (link) => link.getAttribute('href').split('/').pop().split('?')[0];
    const idsIn = (doc) => [...doc.querySelectorAll(ROWS)].map(rowId);

    function unrevealedIn(doc) {
        const found = [];
        for (const link of doc.querySelectorAll(ROWS)) {
            const id = rowId(link);
            const rec = rowRecord(link);
            if (rec) {
                if (rec.redeemedAt || rec.redemptionData.keyFormatted) continue;
                if (!rec.redeemable || rec.expired || rec.giftStatus === 'gifted') continue;
                // "Keyless" items are redeemed straight to a linked account; there is no key to list.
                if (/keyless/i.test(rec.keyIntegrationId || '')) continue;
                found.push({ id, title: rec.title, bundle: rec.subTitle || '', platform: rec.type || '' });
            } else if (/reveal your key/i.test(link.parentElement.textContent)) {
                const text = [...link.querySelectorAll('.truncate')].map((e) => e.textContent.trim());
                found.push({ id, title: text[0] || link.textContent.trim(), bundle: text[1] || '', platform: '' });
            }
        }
        return found;
    }

    // Ask the server for a game's current state. Loading this never reveals anything.
    async function keyState(id) {
        const res = await fetch(CONTENT + id, { headers: { RSC: '1' }, cache: 'no-store' });
        if (!res.ok) throw new Error(`Humble returned HTTP ${res.status}`);
        return parseState(await res.text(), id);
    }

    function parseState(text, id) {
        const marker = `"id":"${id}"`;
        for (let at = text.indexOf(marker); at >= 0; at = text.indexOf(marker, at + 1)) {
            const part = text.slice(at, at + 4000);
            const key = part.match(/"redemptionData":\{[^}]*?"keyFormatted":(null|"(?:[^"\\]|\\.)*")/);
            const date = part.match(/"redeemedAt":(null|"[^"]*")/);
            if (!key || !date) continue;
            const value = (raw) => {
                const v = JSON.parse(raw);
                if (!v || v === '$undefined') return null;
                return v.startsWith('$$') ? v.slice(1) : v; // "$" is escaped as "$$"
            };
            return { key: value(key[1]), redeemedAt: value(date[1]) };
        }
        return null;
    }

    async function withFrame(url, fn) {
        const frame = document.createElement('iframe');
        frame.style.cssText = 'position:fixed;left:-3000px;top:0;width:1200px;height:900px;border:0;';
        frame.src = url;
        document.body.append(frame);
        try {
            return await fn(() => frame.contentDocument);
        } finally {
            frame.remove();
        }
    }

    const isHydrated = (el) => Object.keys(el).some((k) => k.startsWith('__reactProps$'));

    function revealButtons(doc) {
        const main = doc?.querySelector('main#main-content') || doc?.querySelector('main');
        if (!main) return [];
        return [...main.querySelectorAll('button:not([disabled])')]
            .filter((b) => b.textContent.trim() === 'Reveal');
    }

    // Returns all game ids on a library page plus the unrevealed games among them.
    // No ids means the page loaded fine but is empty, so it is past the last page.
    async function scanPage(page) {
        return withFrame(`${LIBRARY}?page=${page}`, async (doc) => {
            let emptySince = 0;
            const ready = await waitFor(() => {
                const link = doc()?.querySelector(ROWS);
                if (link) return isHydrated(link) && 'rows';
                // Only call a page empty once it has finished loading and stays without games.
                const main = doc()?.querySelector('main');
                const loaded = main && doc().readyState === 'complete'
                    && doc().location.pathname.replace(/\/$/, '') === LIBRARY
                    && [main, ...main.querySelectorAll('*')].some(isHydrated);
                if (!loaded) { emptySince = 0; return null; }
                emptySince ||= Date.now();
                return Date.now() - emptySince >= EMPTY_MS && 'empty';
            }, 30000);
            if (!ready) throw new Error(`page ${page} did not load`);
            if (ready === 'empty') return { ids: [], games: [] };
            await sleep(500);
            return { ids: idsIn(doc()), games: unrevealedIn(doc()) };
        });
    }

    // Returns the key, or null if the game turned out to be revealed already.
    async function revealOne(game) {
        const before = await keyState(game.id);
        if (!before) throw new Error('could not read this game’s page');
        if (before.key || before.redeemedAt) return null;

        return withFrame(CONTENT + game.id, async (doc) => {
            const buttons = await waitFor(() => {
                const found = revealButtons(doc());
                return found.length && found.every(isHydrated) && found;
            }, 20000);
            if (!buttons) throw new Error('no Reveal button found');
            if (buttons.length > 1) throw new Error('more than one key on this page, open it yourself');
            const dialogs = () => [...(doc()?.querySelectorAll('[role="dialog"], [role="alertdialog"]') || [])];
            const unrelated = new Set(dialogs()); // e.g. a promo popup that was already open
            buttons[0].click();

            let problem = null;
            let dialogSince = 0;
            const key = await waitFor(async () => {
                const state = await keyState(game.id).catch(() => null);
                if (state?.key) return state.key;
                const dialog = dialogs().find((d) => !unrelated.has(d));
                if (!dialog) return null;
                // Give the reveal a few more seconds before treating the dialog as an error.
                dialogSince ||= Date.now();
                if (Date.now() - dialogSince < 5000) return null;
                problem = dialog.textContent.trim().slice(0, 160) || 'Humble showed an error';
                return 'stop';
            }, 30000, 1000);
            if (problem) throw new Error(problem);
            if (!key) throw new Error('clicked Reveal but no key appeared, check the game’s page');
            return key;
        });
    }

    // ---------- Saved results ----------

    function loadRun() {
        try {
            const run = JSON.parse(localStorage.getItem(STORE));
            if (Array.isArray(run?.items)) return run;
        } catch { /* fall through to an empty list */ }
        return { finished: true, items: [] };
    }
    const saveRun = (run) => localStorage.setItem(STORE, JSON.stringify(run));

    // ---------- Panel ----------

    function h(tag, props = {}, ...children) {
        const el = Object.assign(document.createElement(tag), props);
        el.append(...children);
        return el;
    }

    const CSS = `
        * { box-sizing: border-box; font: 14px/1.4 system-ui, sans-serif; }
        button { background: #7c3aed; color: #fff; border: 0; border-radius: 6px; padding: 7px 12px; cursor: pointer; font-weight: 600; }
        button.alt { background: #374151; }
        button:disabled { opacity: .5; cursor: default; }
        .open { position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; padding: 11px 16px; box-shadow: 0 4px 14px #0008; }
        .panel { position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; width: 460px; max-width: calc(100vw - 40px);
                 max-height: 80vh; overflow: auto; background: #1f2937; color: #f3f4f6; border-radius: 10px; padding: 14px; box-shadow: 0 6px 24px #000a; }
        .bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 8px 0; }
        .head { display: flex; justify-content: space-between; align-items: center; }
        .head b { font-size: 16px; }
        .list { max-height: 260px; overflow: auto; border: 1px solid #374151; border-radius: 6px; padding: 4px 8px; }
        .list label { display: flex; gap: 8px; padding: 4px 0; align-items: baseline; }
        small { color: #9ca3af; font-size: 12px; }
        textarea { width: 100%; height: 170px; background: #111827; color: #f3f4f6; border: 1px solid #374151; border-radius: 6px; padding: 8px; font-family: monospace; }
        .status { margin: 8px 0; }
        .ask { border: 1px solid #f59e0b; border-radius: 6px; padding: 8px 10px; }
        .errors { color: #fca5a5; }
        .errors a { color: inherit; }
        [hidden] { display: none !important; }
    `;

    function buildUi() {
        const host = h('div', { id: 'tm-humble-reveal' });
        const root = host.attachShadow({ mode: 'open' });

        const openBtn = h('button', { className: 'open', textContent: 'Reveal all keys' });
        const closeBtn = h('button', { className: 'alt', textContent: '✕', title: 'Close' });
        const status = h('div', { className: 'status' });
        const list = h('div', { className: 'list' });
        const allBtn = h('button', { className: 'alt', textContent: 'All / none' });
        const moreBtn = h('button', { className: 'alt', textContent: 'Scan 5 more pages' });
        const scanAllBtn = h('button', { className: 'alt', textContent: 'Scan all pages' });
        const goBtn = h('button');
        const stopBtn = h('button', { className: 'alt', textContent: 'Stop', hidden: true });
        const askText = h('div');
        const yesBtn = h('button', { textContent: 'Yes, reveal' });
        const noBtn = h('button', { className: 'alt', textContent: 'Cancel' });
        const ask = h('div', { className: 'ask', hidden: true }, askText, h('div', { className: 'bar' }, yesBtn, noBtn));
        const errors = h('div', { className: 'errors' });
        const output = h('textarea', { readOnly: true, spellcheck: false });
        const copyBtn = h('button', { textContent: 'Copy list' });
        const keysBtn = h('button', { className: 'alt', textContent: 'Copy keys only' });
        const csvBtn = h('button', { className: 'alt', textContent: 'Save CSV' });
        const clearBtn = h('button', { className: 'alt', textContent: 'Clear' });
        const results = h('div', {}, output, h('div', { className: 'bar' }, copyBtn, keysBtn, csvBtn, clearBtn));
        const autoBox = h('input', { type: 'checkbox', checked: localStorage.getItem(AUTO) === '1' });
        const panel = h('div', { className: 'panel', hidden: true },
            h('div', { className: 'head' }, h('b', { textContent: 'Unrevealed keys' }), closeBtn),
            status, list,
            h('div', { className: 'bar' }, goBtn, stopBtn, allBtn, moreBtn, scanAllBtn),
            ask, errors, results,
            h('label', {}, autoBox, h('small', { textContent: ' Also reveal automatically when I open a single game’s page' })));
        root.append(h('style', { textContent: CSS }), openBtn, panel);

        let games = [];
        const picked = new Set();
        let seen = new Set(); // ids of all games on the scanned pages, to notice the end of the library
        let lastPage = 1;
        let busy = false;
        let stopping = false;

        const asText = () => loadRun().items.map((i) => `${i.title} – ${i.key}`).join('\n');

        function render() {
            ask.hidden = true; // any change to the selection cancels a pending question
            list.replaceChildren(...games.map((g) => {
                const box = h('input', { type: 'checkbox', checked: picked.has(g.id), disabled: busy });
                box.addEventListener('change', () => {
                    if (box.checked) picked.add(g.id); else picked.delete(g.id);
                    render();
                });
                return h('label', {}, box, h('span', {}, g.title, ' ',
                    h('small', { textContent: [g.bundle, g.platform].filter(Boolean).join(' · ') })));
            }));
            list.hidden = !games.length;
            goBtn.textContent = `Reveal ${picked.size} key${picked.size === 1 ? '' : 's'}`;
            goBtn.disabled = busy || !picked.size;
            allBtn.disabled = moreBtn.disabled = scanAllBtn.disabled = clearBtn.disabled = busy;
            stopBtn.hidden = !busy;
            output.value = asText();
            results.hidden = !output.value;
        }

        function addGames(found) {
            for (const g of found) {
                if (games.some((x) => x.id === g.id)) continue;
                games.push(g);
                picked.add(g.id);
            }
        }

        function setBusy(value) {
            busy = value;
            if (value) stopping = false;
            render();
        }

        const summary = () => `${games.length} unrevealed key${games.length === 1 ? '' : 's'} found (scanned up to page ${lastPage}).`;

        // Older copy method. Needs a recent click, but works where the clipboard API is blocked.
        function copyViaSelection(text) {
            const temp = h('textarea', { value: text, readOnly: true });
            temp.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;';
            root.append(temp);
            try {
                temp.focus({ preventScroll: true });
                temp.select();
                return document.execCommand('copy');
            } catch {
                return false;
            } finally {
                temp.remove();
            }
        }

        // The clipboard API can refuse, but also wait forever on a permission prompt.
        async function copyViaApi(text) {
            try {
                return await Promise.race([
                    navigator.clipboard.writeText(text).then(() => true),
                    sleep(2000).then(() => false),
                ]);
            } catch {
                return false;
            }
        }

        async function copy(text, btn) {
            if (copyViaSelection(text) || await copyViaApi(text)) {
                btn.dataset.label ||= btn.textContent;
                btn.textContent = 'Copied!';
                setTimeout(() => { btn.textContent = btn.dataset.label; }, 1500);
                return true;
            }
            // Leave exactly the requested text selected, ready for Ctrl+C.
            output.value = text;
            output.focus();
            output.select();
            return false;
        }

        async function copyClicked(text, btn) {
            if (!await copy(text, btn)) status.textContent = 'Your browser blocked copying. The text is selected: press Ctrl+C.';
        }

        openBtn.addEventListener('click', async () => {
            openBtn.hidden = true;
            panel.hidden = false;
            if (busy) return;
            games = [];
            picked.clear();
            errors.replaceChildren();
            lastPage = parseInt(new URLSearchParams(location.search).get('page'), 10) || 1;
            setBusy(true);
            status.textContent = 'Reading this page…';
            // Right after a page load the rows may be missing or not hydrated yet,
            // and counting then finds no unrevealed keys.
            const ready = await waitFor(() => {
                const rows = [...document.querySelectorAll(ROWS)];
                return rows.length && rows.every(isHydrated);
            }, 15000);
            if (ready) await sleep(500); // let any remaining rows render
            seen = new Set(idsIn(document));
            const found = unrevealedIn(document);
            const rows = [...document.querySelectorAll(ROWS)];
            log(`page ${lastPage}: ${rows.length} rows, ${rows.filter(isHydrated).length} hydrated,`
                + ` ${rows.filter((r) => rowRecord(r)).length} with key record, ${found.length} unrevealed`);
            addGames(found);
            setBusy(false);
            status.textContent = summary() + (ready ? '' : ' This page may not have finished loading; close and reopen the panel to count again.');
        });

        closeBtn.addEventListener('click', () => {
            panel.hidden = true;
            openBtn.hidden = false;
        });

        allBtn.addEventListener('click', () => {
            if (picked.size === games.length) picked.clear();
            else games.forEach((g) => picked.add(g.id));
            render();
        });

        // Scans the pages after lastPage, until the limit, Stop, or the end of the library.
        async function scan(limit) {
            setBusy(true);
            let note = '';
            try {
                for (let i = 0; i < limit && !stopping; i++) {
                    const page = lastPage + 1;
                    status.textContent = `Scanning page ${page}… ${games.length} unrevealed found so far.`;
                    const { ids, games: found } = await scanPage(page);
                    log(`page ${page}: ${ids.length} games, ${found.length} unrevealed`);
                    if (!ids.length && page === 1) throw new Error('page 1 shows no games');
                    // Past the last page, a site may show nothing or repeat a page.
                    if (ids.every((id) => seen.has(id))) {
                        note = ' That was the last page.';
                        break;
                    }
                    ids.forEach((id) => seen.add(id));
                    addGames(found);
                    lastPage = page;
                    render();
                }
                if (stopping && !note) note = ' Stopped before the end.';
            } catch (e) {
                note = ` Stopped early, not all pages were scanned: ${e.message}.`;
            }
            status.textContent = summary() + note;
            setBusy(false);
        }

        moreBtn.addEventListener('click', () => scan(5));

        // Always from page 1, because the panel may have been opened on a later page.
        scanAllBtn.addEventListener('click', () => {
            seen = new Set();
            lastPage = 0;
            scan(Infinity);
        });

        stopBtn.addEventListener('click', () => {
            stopping = true;
            status.textContent = 'Stopping after this one…';
        });

        // Asked inside the panel, because some browsers suppress confirm() popups.
        goBtn.addEventListener('click', () => {
            askText.textContent = `Reveal ${picked.size} key${picked.size === 1 ? '' : 's'}? This can't be undone: a revealed key can no longer be sent as a Humble gift link.`;
            ask.hidden = false;
        });
        noBtn.addEventListener('click', () => { ask.hidden = true; });

        yesBtn.addEventListener('click', async () => {
            if (busy) return;
            const queue = games.filter((g) => picked.has(g.id));

            // Keep the keys of an interrupted run; start fresh after a finished one.
            const run = loadRun();
            if (run.finished) run.items = [];
            run.finished = false;
            saveRun(run);
            errors.replaceChildren();
            setBusy(true);

            let done = 0;
            let skipped = 0;
            let failed = 0;
            let failsInARow = 0;
            let gaveUp = false;
            for (const [index, game] of queue.entries()) {
                if (stopping) break;
                status.textContent = `Revealing ${index + 1} of ${queue.length}: ${game.title}`;
                try {
                    const key = await revealOne(game);
                    if (key) {
                        run.items.push({ ...game, key, at: new Date().toISOString() });
                        saveRun(run);
                        done++;
                    } else {
                        skipped++;
                    }
                    failsInARow = 0;
                    games = games.filter((g) => g.id !== game.id);
                    picked.delete(game.id);
                } catch (e) {
                    log(`reveal failed for ${game.title} (${game.id}):`, e.message);
                    failed++;
                    failsInARow++;
                    errors.append(h('div', {},
                        h('a', { href: CONTENT + game.id, target: '_blank', textContent: game.title }), `: ${e.message}`));
                    if (failsInARow >= MAX_FAILS_IN_A_ROW) { gaveUp = true; break; }
                }
                render();
                if (index < queue.length - 1) await sleep(DELAY_MS);
            }

            run.finished = !stopping && !gaveUp;
            saveRun(run);
            const parts = [`${run.finished ? 'Done' : 'Stopped'}: ${done} revealed`];
            if (skipped) parts.push(`${skipped} already revealed, skipped`);
            if (failed) parts.push(`${failed} failed`);
            if (gaveUp) parts.push(`stopped after ${MAX_FAILS_IN_A_ROW} failures in a row`);
            setBusy(false);
            if (done) parts.push(await copy(asText(), copyBtn) ? 'list copied' : 'click "Copy list" to copy the keys');
            status.textContent = parts.join(', ') + '.';
        });

        copyBtn.addEventListener('click', () => copyClicked(asText(), copyBtn));
        keysBtn.addEventListener('click', () => copyClicked(loadRun().items.map((i) => i.key).join('\n'), keysBtn));
        csvBtn.addEventListener('click', () => {
            const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
            const rows = [['Game', 'Key', 'Platform', 'Bundle', 'Revealed at'],
                ...loadRun().items.map((i) => [i.title, i.key, i.platform, i.bundle, i.at])];
            const blob = new Blob(['﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' });
            const url = URL.createObjectURL(blob);
            h('a', { href: url, download: `humble-keys-${new Date().toISOString().slice(0, 10)}.csv` }).click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
        clearBtn.addEventListener('click', () => {
            localStorage.removeItem(STORE);
            render();
        });
        autoBox.addEventListener('change', () => localStorage.setItem(AUTO, autoBox.checked ? '1' : '0'));

        // Reloading mid-run would interrupt it (revealed keys are saved either way).
        window.addEventListener('beforeunload', (e) => { if (busy) e.preventDefault(); });

        render();
        return { host, isBusy: () => busy };
    }

    // ---------- Start ----------

    let ui = null;
    let autoTried = null;

    // Humble switches pages without reloading, so keep checking where we are.
    function tick() {
        const path = location.pathname.replace(/\/$/, '');
        const onLibrary = path === LIBRARY;
        if (onLibrary && !ui) ui = buildUi();
        if (ui) {
            if (!ui.host.isConnected) document.documentElement.append(ui.host);
            ui.host.style.display = onLibrary || ui.isBusy() ? '' : 'none';
        }

        if (!path.startsWith(CONTENT)) {
            autoTried = null;
        } else if (localStorage.getItem(AUTO) === '1' && autoTried !== path && !ui?.isBusy()) {
            const [button] = revealButtons(document);
            if (button && isHydrated(button)) {
                autoTried = path;
                button.click();
            }
        }
    }

    tick();
    setInterval(tick, 500);
})();
