'use strict';
/* Shared drivers for the Pattern Rework integration suites
 * (pattern-rework.test.cjs, pattern-display.test.cjs): the
 * jsdom quest boots (mid-session and fresh-entry), the
 * session seeders, the solve drivers, and the pattern-row
 * token readers. One source, so the two suites can never
 * drift apart. Virtual time is module state: whichever
 * boot ran last owns the clock waitFor advances. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const PV = require('../pattern-victories.js');
const { seedQuest, seedSession, installVirtualTime } =
  require('../quest-test-harness.cjs');

let activeVt = null;
async function waitFor(predicate, label) {
  for (let i = 0; i < 12000; i++) {
    if (predicate()) return;
    await activeVt.advance(25);
  }
  assert.fail('did not reach expected state: ' + (label || ''));
}
const RANGES = { easy: { lower: 2, upper: 20 }, medium: { lower: 10, upper: 50 } };
function startSession(collection, wins) {
  const pattern = PV.createState();
  for (const stamp of collection || []) {
    PV.recordWin(pattern, { stamp, eligible: false }, {});
  }
  return { wins: wins || 0, powerCount: 0, dueIn: 99, interval: 6,
    pending: false, sincePower: 99,
    collection: PV.collectedEvents(pattern).map(e => e.stamp), pattern };
}
function boot(quest, options) {
  const opts = options || {};
  const path = '/test/';
  const dom = new JSDOM(fs.readFileSync(quest + '-quest.html', 'utf8'), {
    url: 'https://example.org' + path + quest + '-quest.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true });
  const vt = installVirtualTime(w); activeVt = vt;
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {},
    speak: u => queueMicrotask(() => u.onend && u.onend()) };
  w.HTMLElement.prototype.animate = function () {
    return { finished: Promise.resolve() };
  };
  w.__questProfile = 'default';
  const problem = opts.problem ||
    (quest === 'addition' ? { a: 47, b: 26 } : { a: 44, b: 27 });
  seedQuest(w, { path, quest, range: opts.range || RANGES.medium,
    independentAnswers: opts.independentAnswers !== false,
    session: opts.session || startSession([], 0),
    active: { operation: quest, a: problem.a, b: problem.b, mode: 'normal' } });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(fs.readFileSync(filename, 'utf8'));
  }
  return { dom, w, d, vt, quest, close: () => dom.window.close() };
}
/* Fresh-entry boot: parent config only (or a prepared session
 * with no committed exercise), so the game opens on the entry
 * pattern visit — the screen Matt hit on the live site. */
function bootEntry(quest, options) {
  const opts = options || {};
  const path = '/test/';
  const dom = new JSDOM(fs.readFileSync(quest + '-quest.html', 'utf8'), {
    url: 'https://example.org' + path + quest + '-quest.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true });
  const vt = installVirtualTime(w); activeVt = vt;
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {},
    speak: u => queueMicrotask(() => u.onend && u.onend()) };
  w.HTMLElement.prototype.animate = function () {
    return { finished: Promise.resolve() };
  };
  w.__questProfile = 'default';
  if (opts.session) seedSession(w, { path, session: opts.session });
  else seedQuest(w, { path, quest, range: opts.range || RANGES.medium,
    independentAnswers: opts.independentAnswers !== false });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(fs.readFileSync(filename, 'utf8'));
  }
  return { dom, w, d, vt, quest, close: () => dom.window.close() };
}
/* A random source that cycles distinct values, so generated
 * proposals get distinct symbols (a constant rand can only
 * ever draw one). */
function cycleRand() {
  const vals = [0.13, 0.87, 0.42, 0.68, 0.25, 0.95];
  let i = 0;
  return () => vals[i++ % vals.length];
}
async function toEntryScreen(game) {
  await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
    game.d.querySelector('.pattern-play'), 'entry pattern screen');
}
function sessionOf(game) {
  return JSON.parse(game.w.sessionStorage.getItem(
    'counting-worlds:quest-profile:/test/:default'));
}
function shelf(game) { return game.d.querySelector('.victory-shelf'); }
function operands(game) {
  return [Number(game.d.querySelector('#eq-a').textContent),
    Number(game.d.querySelector('#eq-b').textContent)];
}
async function solveByGuess(game) {
  const { d } = game;
  const [a, b] = operands(game);
  const answer = game.quest === 'addition' ? a + b : a - b;
  if (d.querySelector('#keypad-sheet').hidden) {
    await waitFor(() => !d.querySelector('#i-know').disabled, 'I know ready');
    d.querySelector('#i-know').click();
  }
  for (const digit of String(answer)) {
    d.querySelector('.keypad-key[data-digit="' + digit + '"]').click();
  }
  d.querySelector('.keypad-key[data-digit="ok"]').click();
  await waitFor(() => d.body.dataset.phase === 'complete', 'problem complete');
}
async function solveByMoves(game) {
  const { d } = game;
  for (let i = 0; i < 60 && d.body.dataset.phase !== 'complete'; i++) {
    await waitFor(() =>
      d.querySelectorAll('.choice-btn:not(:disabled)').length ||
      d.body.dataset.phase === 'complete', 'move available');
    const available = [...d.querySelectorAll('.choice-btn:not(:disabled)')];
    if (available.length) available.at(-1).click();
  }
  assert.equal(d.body.dataset.phase, 'complete', 'solved by moves');
}
async function toPatternScreen(game) {
  /* One post-win screen (2027-01-02): the win screen IS
   * the pattern screen — the palette stands on it when
   * the child taps the standing review Next; there is no
   * ferry to a second screen, and nothing lands it
   * automatically (nothing auto-continues, 2027-01-02). */
  await waitFor(() => {
    const next = game.d.querySelector('#review-next');
    return !!next && !next.hidden && !next.disabled;
  }, 'the review Next stands on the win screen');
  game.d.querySelector('#review-next').click();
  await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
    game.d.querySelector('.pattern-play-choice'), 'pattern screen with palette');
}
function pickIcon(game, icon) {
  const button = game.d.querySelector(
    '.pattern-play-choice[data-icon="' + icon + '"]');
  assert(button, 'palette offers ' + icon);
  button.click();
}
function clickNext(game) { game.d.querySelector('#new-mystery').click(); }
/* The dashed icons in a pattern sequence, in order: under
 * the final wireframe these are only ever the PRECEDING
 * pattern (the given unit ×2, or one copy of her own or
 * emerging unit) — nothing dashed ever sits after a solid. */
function dashedIcons(game, scope) {
  return [...game.d.querySelectorAll(
    (scope || '.pattern-play-sequence') +
    ' .pattern-play-token.pattern-play-ghost')].map(t => t.dataset.icon);
}
function solidIcons(game, scope) {
  return [...game.d.querySelectorAll(
    (scope || '.pattern-play-sequence') +
    ' .pattern-play-token:not(.pattern-play-ghost)' +
    ':not(.pattern-play-slot)')].map(t => t.dataset.icon);
}
function slotCount(game, scope) {
  return game.d.querySelectorAll(
    (scope || '.pattern-play-sequence') + ' .pattern-play-slot').length;
}
/* Every token of a sequence in document order, tagged by
 * kind — the wireframe's global rule made checkable: dashed
 * first, then solids, then at most one blank circle, and
 * NOTHING after the newest pick or the circle. */
function tokenKinds(game, scope) {
  return [...game.d.querySelectorAll(
    (scope || '.pattern-play-sequence') + ' .pattern-play-token')]
    .map(t => t.classList.contains('pattern-play-slot') ? 'slot'
      : t.classList.contains('pattern-play-ghost')
        ? 'dashed:' + t.dataset.icon
        : 'solid:' + t.dataset.icon);
}


module.exports = {
  RANGES, startSession, boot, bootEntry, cycleRand,
  toEntryScreen, sessionOf, shelf, operands, solveByGuess,
  solveByMoves, toPatternScreen, pickIcon, clickNext,
  dashedIcons, solidIcons, slotCount, tokenKinds, waitFor
};
