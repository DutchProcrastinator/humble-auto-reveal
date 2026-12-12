// ==UserScript==
// @name         Humble Bundle - Auto Reveal Key
// @namespace    http://tampermonkey.net/
// @version      1.1
// @license      GPL-3.0-or-later
// @description  Automatically clicks the "Reveal" button on Humble Bundle library key pages.
// @match        https://www.humblebundle.com/home/library/content/*
// @match        https://www.humblebundle.com/home/library*
// @grant        none
// @updateURL    https://raw.githubusercontent.com/DutchProcrastinator/humble-auto-reveal/main/humble-auto-reveal.user.js
// @downloadURL  https://raw.githubusercontent.com/DutchProcrastinator/humble-auto-reveal/main/humble-auto-reveal.user.js
// ==/UserScript==

(function () {
    'use strict';

    let retryTimer = null;

    function tryReveal() {
        if (!window.location.pathname.startsWith('/home/library/content/')) {
            return;
        }

        const main = document.querySelector('main#main-content');
        if (!main) return;

        const revealBtn = Array.from(
            main.querySelectorAll('button[type="button"]:not([disabled])')
        ).find((btn) => btn.textContent.trim() === 'Reveal');

        if (!revealBtn) {
            clearInterval(retryTimer);
            retryTimer = null;
            return;
        }

        revealBtn.click();
    }

    function scheduleReveal() {
        if (retryTimer) return;
        let attempts = 0;
        retryTimer = setInterval(() => {
            attempts++;
            tryReveal();
            if (attempts >= 20) {
                clearInterval(retryTimer);
                retryTimer = null;
            }
        }, 500);
    }

    scheduleReveal();

    const observer = new MutationObserver(() => {
        if (window.location.pathname.startsWith('/home/library/content/')) {
            scheduleReveal();
        }
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true,
    });
})();
