'use strict';
/* Shared harness for the Solve Pattern Host suites
 * (word-quest-pattern.test.cjs, count-quest-pattern.test.cjs):
 * both boot a subject page over the shared Solve session and
 * read the same three surfaces — the stored session, the
 * shared victory ledger and the shared counter chip — so
 * those readers live here once, not once per suite. */
const { JSDOM } = require('jsdom');

/* Boot a page with a varying seeded RNG: a constant stub
 * starves the pattern proposal generator (it must draw two
 * distinct symbols). */
function makeBoot(html, scripts, options) {
  return function boot(url) {
    const dom = new JSDOM(html, { url, runScripts: 'dangerously',
      pretendToBeVisual: !!(options && options.pretendToBeVisual) });
    /* jsdom's window.scrollTo exists but reports Not
     * implemented; the quest framing calls it (guarded by
     * typeof), and the error-capture harness fails the suite
     * on the captured jsdomError. Stub it — a real browser
     * scrolls fine (the power-song-story precedent). */
    dom.window.scrollTo = () => {};
    let seed = 987654321;
    dom.window.Math.random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (const src of scripts) dom.window.eval(src);
    return dom;
  };
}

function sessionState(dom) {
  const w = dom.window;
  const key = 'counting-worlds:' +
    w.QuestProfiles.storageKeyFor(w.location.pathname) + ':default';
  const raw = w.sessionStorage.getItem(key);
  return raw ? JSON.parse(raw) : null;
}
function ledgerTotal(dom) {
  return dom.window.PatternVictories
    .totals(sessionState(dom).pattern).total;
}
function chipLabel(dom) {
  const chip = dom.window.document.querySelector('.victory-chip');
  return chip ? chip.getAttribute('aria-label') : null;
}

module.exports = { makeBoot, sessionState, ledgerTotal, chipLabel };
