'use strict';
/* Pattern celebration on landing (Matt, 2026-12-25 15:48,
 * device report on c61c064): after 84 − 6 = 78 — the
 * practice exercise following a Power of Ten — the pattern
 * step showed her landed heart·gem completing the third
 * unit of the pattern, and NO pattern celebration fired.
 * Root cause: presentWin consumed only the landed icon
 * from PP.landStash (the reward flight's face) and dropped
 * the completion milestone landStash reports, so a
 * completed icon pattern was credited and silently reset
 * with no celebration on any landing path. The fix holds
 * the milestone and renders the completed pattern dancing
 * at the pattern step that follows the win, for every
 * landing kind — the practice (transfer) landing included,
 * and the Power of Ten lesson too (Matt, 2026-12-25
 * 16:19, superseding the same-day scope limit that left
 * Power out; the Power pins live in
 * pattern-power.test.cjs).
 *
 * Pins:
 *  1. a pattern completed by a PRACTICE (transfer) landing
 *     celebrates at the following pattern step — the full
 *     completed sequence, kind 'completion' — and a pick
 *     clears it;
 *  2. the same celebration fires on an ordinary landing
 *     (the unified presentation; the ordinary win's own
 *     celebration is untouched);
 *  3. a practice landing that does NOT complete the
 *     pattern shows no celebration row.
 * Boots the real quest stack per TESTING.md. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const PP = require('./pattern-play.js');
const { seedQuest, installVirtualTime } =
  require('./quest-test-harness.cjs');
const { startSession, sessionOf, pickIcon } =
  require('./test-helpers/pattern-rework-helpers.cjs');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const H = 'celebrations/heart', G = 'celebrations/gem';

/* One heart·gem unit short of three repetitions, with the
 * completing gem stashed for the exercise being served. */
function seededPlay(stash) {
  const play = PP.createState();
  play.proposal = { core: [H, G], source: 'generated' };
  play.icons = [H, G, H, G, H];
  if (stash) {
    play.stash = stash;
    play.lastPickVisit = 'win:seed';
  }
  return JSON.parse(JSON.stringify(play));
}

/* Boot with a seeded ACTIVE exercise of any kind — the
 * shared helpers' boot serves ordinary exercises; a
 * practice (transfer) exercise is seeded the same way the
 * Power suites seed theirs, through seedSession's active
 * record (kind + obligation). */
function bootActive(quest, active, play) {
  const path = '/test/';
  const dom = new JSDOM(fs.readFileSync(quest + '-quest.html', 'utf8'), {
    url: 'https://example.org' + path + quest + '-quest.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true });
  const vt = installVirtualTime(w);
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {},
    speak: u => queueMicrotask(() => u.onend && u.onend()) };
  w.HTMLElement.prototype.animate = function () {
    return { finished: Promise.resolve() };
  };
  w.__questProfile = 'default';
  const session = startSession([], 0);
  session.patternPlay = play;
  seedQuest(w, { path, quest, range: { lower: 10, upper: 50 },
    independentAnswers: true, session, active });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(fs.readFileSync(filename, 'utf8'));
  }
  return { dom, w, d, vt, quest, close: () => dom.window.close() };
}

function celebrationRow(game) {
  return game.d.querySelector('.pattern-play-celebration');
}

/* Local drivers on this boot's own virtual clock (the
 * shared helpers' drivers run on their boot's clock). */
async function waitFor(game, predicate, label) {
  for (let i = 0; i < 12000; i++) {
    if (predicate()) return;
    await game.vt.advance(25);
  }
  assert.fail('did not reach expected state: ' + label);
}
async function solveByGuess(game) {
  const { d } = game;
  const a = Number(d.querySelector('#eq-a').textContent);
  const b = Number(d.querySelector('#eq-b').textContent);
  const answer = a + b;
  if (d.querySelector('#keypad-sheet').hidden) {
    await waitFor(game, () => !d.querySelector('#i-know').disabled,
      'I know ready');
    d.querySelector('#i-know').click();
  }
  for (const digit of String(answer)) {
    d.querySelector('.keypad-key[data-digit="' + digit + '"]').click();
  }
  d.querySelector('.keypad-key[data-digit="ok"]').click();
  await waitFor(game, () => d.body.dataset.phase === 'complete',
    'problem complete');
}
async function toPatternScreen(game) {
  await waitFor(game, () => {
    const r = game.d.querySelector('#review-next');
    return r && !r.hidden && !r.disabled;
  }, 'review Next ready');
  game.d.querySelector('#review-next').click();
  await waitFor(game, () =>
    game.d.body.classList.contains('pattern-entry') &&
    !!game.d.querySelector('.pattern-play-choice'),
    'pattern screen with palette');
}

(async () => {
  /* 1 — the device scenario: the practice (transfer)
   * exercise after a Power lesson delivers the completing
   * landing, and the celebration fires. */
  {
    const game = bootActive('addition',
      { kind: 'transfer', operation: 'addition', a: 6, b: 67,
        mode: 'normal',
        obligation: { kind: 'transfer', operation: 'addition',
          problem: { operation: 'addition', a: 6, b: 67 } } },
      seededPlay(G));
    try {
      await solveByGuess(game);
      eq(sessionOf(game).patternPlay.completedCycles, 1,
        'practice landing credits the pattern completion');
      await toPatternScreen(game);
      const row = celebrationRow(game);
      ok(row, 'pattern celebration fires after a practice landing');
      eq(row.dataset.kind, 'completion', 'celebration kind is completion');
      eq(row.dataset.reps, '3', 'celebration shows three repetitions');
      eq(row.querySelectorAll('.pattern-play-token').length, 6,
        'celebration row is the full completed pattern (unit x3)');
      eq([...row.querySelectorAll('.pattern-play-token')]
        .map(t => t.dataset.icon).join(','), [H, G, H, G, H, G].join(','),
        'celebration row is her completed heart,gem pattern');
      pickIcon(game, 'worlds/rocket');
      ok(!celebrationRow(game), 'a pick clears the celebration');
    } finally { game.close(); }
  }

  /* 2 — ordinary landing: the same celebration (the
   * presentation is unified; nothing about the ordinary
   * win's own celebration changes). */
  {
    const game = bootActive('addition',
      { kind: 'ordinary', operation: 'addition', a: 47, b: 26,
        mode: 'normal' },
      seededPlay(G));
    try {
      await solveByGuess(game);
      eq(sessionOf(game).patternPlay.completedCycles, 1,
        'ordinary landing credits the pattern completion');
      await toPatternScreen(game);
      const row = celebrationRow(game);
      ok(row, 'pattern celebration fires after an ordinary landing');
      eq(row.dataset.kind, 'completion',
        'ordinary celebration kind is completion');
      eq(row.querySelectorAll('.pattern-play-token').length, 6,
        'ordinary celebration row is the full completed pattern');
    } finally { game.close(); }
  }

  /* 3 — a practice landing that does not complete the
   * pattern: no celebration row. */
  {
    const play = PP.createState();
    play.proposal = { core: [H, G], source: 'generated' };
    play.icons = [H];
    play.stash = G;
    play.lastPickVisit = 'win:seed';
    const game = bootActive('addition',
      { kind: 'transfer', operation: 'addition', a: 6, b: 67,
        mode: 'normal',
        obligation: { kind: 'transfer', operation: 'addition',
          problem: { operation: 'addition', a: 6, b: 67 } } },
      JSON.parse(JSON.stringify(play)));
    try {
      await solveByGuess(game);
      eq(sessionOf(game).patternPlay.completedCycles, 0,
        'non-completing practice landing credits no completion');
      await toPatternScreen(game);
      ok(!celebrationRow(game),
        'no celebration row after a non-completing practice landing');
    } finally { game.close(); }
  }

  console.log('pattern-celebration.test.cjs: ' + checks + ' checks passed');
})().catch(e => { console.error(e); process.exit(1); });
