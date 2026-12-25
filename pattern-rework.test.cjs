'use strict';
/* Pattern Rework (2026-12-25) — engine-level integration for the
 * parts the model suite (pattern-play.test.cjs) cannot see: the
 * seasonal palette row, every-time appearance across parent
 * configurations, regrouping through a deferred pick, the
 * discovery celebration on the pattern screen, and the Undo/Redo
 * amendments (Matt, 2026-12-25): redo clears on a new pick,
 * no celebration ever fires mid-exercise, the Undo mitten is
 * present but flat on an empty pattern, and the put-back is a
 * ghost in the pattern row — the button itself never changes. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const PV = require('./pattern-victories.js');
const PP = require('./pattern-play.js');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');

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
  await waitFor(() => {
    const r = game.d.querySelector('#review-next');
    return r && !r.hidden && !r.disabled;
  }, 'review Next ready');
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

(async () => {
  /* Seasonal row: an added row under the fixed core ten; core
   * positions never move; a placed seasonal icon stays placed
   * after the season ends. */
  {
    const game = boot('addition');
    try {
      await solveByGuess(game);
      game.d.body.dataset.holiday = 'christmas';
      await toPatternScreen(game);
      const core = [...game.d.querySelectorAll(
        '.pattern-play-tray:not(.seasonal) .pattern-play-choice')]
        .map(b => b.dataset.icon);
      assert.deepEqual(core, PP.PALETTE, 'core ten fixed, in order');
      const row = game.d.querySelector('.pattern-play-tray.seasonal');
      assert(row && row.dataset.season === 'christmas', 'seasonal row added');
      assert.deepEqual([...row.querySelectorAll('.pattern-play-choice')]
        .map(b => b.dataset.icon), PP.SEASONAL.christmas,
        'the christmas pack forms the added row');
      pickIcon(game, 'holidays/christmas/tree');
      assert.deepEqual(sessionOf(game).patternPlay.icons,
        ['holidays/christmas/tree'], 'a seasonal icon can be the pick');
      game.d.body.dataset.holiday = '';
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'next problem started');
      await solveByGuess(game);
      await toPatternScreen(game);
      assert.equal(game.d.querySelector('.pattern-play-tray.seasonal'), null,
        'the seasonal row leaves with the season');
      assert.deepEqual(sessionOf(game).patternPlay.icons,
        ['holidays/christmas/tree'], 'the placed icon stays placed');
      assert(game.d.querySelector(
        '.pattern-play-token[data-icon="holidays/christmas/tree"]'),
        'the placed seasonal icon still renders in the row');
    } finally { game.close(); }
  }

  /* Every time, every configuration: Aliya-range (2-20) with
   * independent answers OFF still gets the pattern screen after
   * every win — and never a Super across six wins. */
  {
    const game = boot('addition', { range: RANGES.easy,
      independentAnswers: false, problem: { a: 5, b: 3 } });
    try {
      for (let win = 1; win <= 6; win++) {
        assert(!game.d.body.classList.contains('super-hidden'),
          'independent answers off: exercise ' + win + ' is never a Super');
        await solveByMoves(game);
        await toPatternScreen(game);
        assert(game.d.querySelector('.pattern-play-choice'),
          'pattern screen follows win ' + win + ' in the small range');
        clickNext(game);
        await waitFor(() => game.d.body.dataset.phase !== 'complete',
          'exercise ' + (win + 1) + ' started');
      }
      assert.equal(sessionOf(game).wins, 6, 'six wins counted');
      assert.equal(sessionOf(game).collection.length, 6,
        'six prizes counted, one per win, no picks made');
    } finally { game.close(); }
  }

  /* Regrouping through the pick: four banked + this win's pick
   * regroups to a five on arrival. */
  {
    const game = boot('addition', {
      session: startSession(['star', 'star', 'star', 'star'], 4) });
    try {
      await solveByGuess(game);
      await toPatternScreen(game);
      pickIcon(game, 'worlds/whale');
      await waitFor(() => shelf(game).dataset.fives === '1',
        'the pick regroups into a five');
      assert.equal(shelf(game).dataset.ones, '0');
      assert.equal(shelf(game).dataset.total, '5');
      assert.equal(sessionOf(game).collection.length, 5,
        'the collection holds five exactly once');
    } finally { game.close(); }
  }

  /* Discovery on the pattern screen: following the ghost for
   * one full repetition of a two-icon proposal celebrates the
   * discovery; the Undo mitten sits flat on an empty pattern. */
  {
    const game = boot('addition');
    try {
      await solveByGuess(game);
      await toPatternScreen(game);
      const undo = game.d.querySelector('.pattern-play-undo');
      assert(undo && undo.disabled,
        'Undo present but flat while the pattern is empty');
      const area = game.d.querySelector('.pattern-play');
      const core = area.dataset.proposal.split(',');
      /* Follow the ghost exactly: each visit, pick the icon the
       * area says comes next. One full repetition of the unit
       * earns the discovery on the proposal path. */
      let celebration = null;
      for (let visit = 0; visit < core.length && !celebration; visit++) {
        const next = game.d.querySelector('.pattern-play').dataset.expectedNext;
        pickIcon(game, next);
        celebration = game.d.querySelector('.pattern-play-celebration');
        if (!celebration) {
          clickNext(game);
          await waitFor(() => game.d.body.dataset.phase !== 'complete',
            'next problem started');
          await solveByGuess(game);
          await toPatternScreen(game);
        }
      }
      assert(celebration && celebration.dataset.kind === 'discovery',
        'first full repetition of the proposal is discovered');
      assert.equal(celebration.dataset.path, 'proposal');
      assert.equal(celebration.dataset.reps, '1');
    } finally { game.close(); }
  }

  /* Ghost redo: a new pick clears the held ghost; no
   * celebration ever fires mid-exercise; the pending ghost
   * rides the pattern row into the strip — the Undo button
   * itself never flips, holds nothing, and never says
   * Put back. */
  {
    const game = boot('addition');
    try {
      await solveByGuess(game);
      await toPatternScreen(game);
      const core = game.d.querySelector('.pattern-play').dataset.proposal.split(',');
      pickIcon(game, core[0]);
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'second problem started');
      await solveByGuess(game);
      await toPatternScreen(game);
      pickIcon(game, core[1]);
      /* Discovery fired on the pattern screen (previous block);
       * undo the second icon here, then take Next: the ghost is
       * held into the exercise... */
      game.d.querySelector('.pattern-play-undo').click();
      assert.equal(sessionOf(game).patternPlay.redoIcon, core[1],
        'the undone icon is held as the redo');
      const screenGhost = game.d.querySelector('.pattern-play-redo');
      assert(screenGhost && screenGhost.dataset.icon === core[1],
        'the ghost sits in the pattern row on the pattern screen');
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'third problem started');
      assert.equal(sessionOf(game).patternPlay.redoIcon, core[1],
        'the redo survives the pattern-screen exit');
      const stripBtn = game.d.querySelector(
        '#quest-pattern-strip .pattern-play-undo');
      assert(stripBtn && stripBtn.dataset.mode === 'undo' &&
        stripBtn.dataset.icon === undefined &&
        stripBtn.querySelector('.pattern-play-undo-label')
          .textContent === 'Undo',
        'the strip button is still plain Undo during the exercise');
      const stripGhost = game.d.querySelector(
        '#quest-pattern-strip .pattern-play-redo');
      assert(stripGhost && stripGhost.dataset.icon === core[1],
        'the ghost rides the strip pattern row during the exercise');
      assert.equal(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-celebration'), null,
        'no pattern celebration rides the strip');
      /* ...and a fresh pick at the next pattern step clears it. */
      await solveByGuess(game);
      await toPatternScreen(game);
      pickIcon(game, core[1]);
      assert.equal(sessionOf(game).patternPlay.redoIcon, null,
        'a new pick clears the held redo');
      assert.equal(game.d.querySelector('.pattern-play-redo'), null,
        'the ghost is gone after the pick');
      assert.deepEqual(sessionOf(game).patternPlay.icons, [core[0], core[1]],
        'the sequence stands as picked');
    } finally { game.close(); }
  }

  /* Regression: an exploring sequence (no current unit) renders
   * every placed icon exactly once — the run prefix carries
   * them all, and no second flat pass may draw them again
   * (the sequence used to appear twice, two identical rows). */
  {
    const play = PP.createState();
    play.proposal = { core: ['celebrations/star', 'celebrations/heart'],
      source: 'generated' };
    PP.place(play, 'celebrations/gem', () => 0.42, 'explore:1');
    PP.place(play, 'celebrations/gem', () => 0.42, 'explore:2');
    PP.place(play, 'celebrations/star', () => 0.42, 'explore:3');
    assert.equal(play.exploring, true, 'two deviations explore');
    const session = startSession([], 0);
    session.patternPlay = play;
    const game = boot('addition', { session });
    try {
      await solveByGuess(game);
      await toPatternScreen(game);
      const solids = [...game.d.querySelectorAll(
        '.pattern-play-token:not(.pattern-play-ghost)')];
      assert.deepEqual(solids.map(t => t.dataset.icon),
        ['celebrations/gem', 'celebrations/gem', 'celebrations/star'],
        'each exploring icon renders exactly once');
    } finally { game.close(); }
  }

  console.log('Pattern Rework integration passed: seasonal row, ' +
    'every-time appearance (small range, independent off), ' +
    'regroup-through-pick, discovery celebration, flat Undo on ' +
    'empty, ghost redo persistence and pick-clears-redo.');
})().catch(error => { console.error(error); process.exit(1); });
