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
const { seedQuest, seedSession, installVirtualTime } = require('./quest-test-harness.cjs');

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
/* The proceeding ghosts on the pattern screen: ghost tokens in
 * the sequence that are not the held redo ghost. (On an empty
 * pattern these are the arrival example units instead.) */
function proceedingIcons(game) {
  return [...game.d.querySelectorAll(
    '.pattern-play-sequence .pattern-play-token.pattern-play-ghost' +
    ':not(.pattern-play-redo)')].map(t => t.dataset.icon);
}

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
      /* Deliberate scope (Matt's brief, 2026-12-25): the
       * proceeding rule binds the PATTERN SCREEN. The strip
       * keeps its established rendering — a run's continuation,
       * nothing in the deviation/exploring/ghost-pending
       * states — because the strip is in-flow above the
       * equation bar and an extra wrapped ghost unit there
       * would shift the exercise layout mid-problem. The full
       * proceeding waits one Next away on the pattern screen. */
      assert.equal(game.d.querySelectorAll(
        '#quest-pattern-strip .pattern-play-token.pattern-play-ghost' +
        ':not(.pattern-play-redo)').length, 0,
        'the strip shows no proceeding past the held ghost (pinned scope)');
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

  /* Regression (device report, 2026-12-25): entering a game
   * fresh showed the proposed pattern with ONLY Next — no
   * palette. entryOpportunity rendered the pattern area before
   * enterPatternView added the pattern-entry class, so the
   * visit read as inactive and no controls ever rendered, and
   * nothing re-rendered afterwards. The invariant: a pattern
   * step with a pick due ALWAYS shows the palette. The same
   * screen pins the Undo visibility rule: hidden (space
   * reserved) until a pick is made in this visit. */
  {
    const game = bootEntry('addition');
    try {
      await toEntryScreen(game);
      const choices = [...game.d.querySelectorAll('.pattern-play-choice')];
      assert.equal(choices.length, PP.PALETTE.length,
        'the entry pattern step shows the whole palette');
      assert(choices.every(b => !b.disabled),
        'the entry palette is live, not spent');
      assert(game.d.querySelector('.pattern-play').dataset.proposal,
        'the proposed pattern is showing');
      assert(!game.d.querySelector('#new-mystery').hidden,
        'Next is showing alongside the palette');
      const undoRow = game.d.querySelector('.pattern-play-undo-row');
      const undoBtn = game.d.querySelector('.pattern-play-undo');
      assert(undoRow && undoBtn, 'the Undo row is rendered on arrival');
      assert.equal(undoRow.dataset.undoVisible, 'false',
        'Undo is not yet visible before a pick in this visit');
      assert.equal(undoBtn.style.visibility, 'hidden',
        'Undo is visibility-hidden before the pick');
      assert.notEqual(undoBtn.style.display, 'none',
        'the hidden Undo still occupies its row (space reserved)');
      pickIcon(game, choices[0].dataset.icon);
      const rowAfter = game.d.querySelector('.pattern-play-undo-row');
      const btnAfter = game.d.querySelector('.pattern-play-undo');
      assert.equal(rowAfter.dataset.undoVisible, 'true',
        'Undo appears once the pick is made');
      assert.notEqual(btnAfter.style.visibility, 'hidden',
        'the appeared Undo is visible');
      assert(!btnAfter.disabled, 'the appeared Undo is live');
      assert.equal(sessionOf(game).patternPlay.icons.length, 1,
        'the entry pick placed exactly one icon');
    } finally { game.close(); }
  }

  /* Regression, second half of the same report: the entry
   * visit key used to be the constant 'entry', so a persisted
   * lastPickVisit from an earlier entry visit in the same
   * session collided with the next one and its palette opened
   * already spent. A pre-fix state carrying that exact key
   * must still get a live palette on the next entry. */
  {
    const play = PP.createState();
    PP.ensureProposal(play, cycleRand());
    PP.place(play, play.proposal.core[0], cycleRand(), 'entry');
    assert.equal(play.lastPickVisit, 'entry',
      'the seeded state carries the legacy constant visit key');
    const session = startSession([], 0);
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = bootEntry('addition', { session });
    try {
      await toEntryScreen(game);
      const choices = [...game.d.querySelectorAll('.pattern-play-choice')];
      assert.equal(choices.length, PP.PALETTE.length,
        'the palette renders on the repeat entry visit');
      assert(choices.every(b => !b.disabled),
        'no visit-key collision: the new entry pick is unspent');
      assert.equal(game.d.querySelector('.pattern-play').dataset.pickUsed,
        'false', 'the visit is not treated as already picked');
    } finally { game.close(); }
  }

  /* Undo visibility, ghost-arrival half: a ghost pending on
   * arrival (undone in the previous exercise) makes the Undo
   * visible from the start of the visit. */
  {
    const play = PP.createState();
    PP.ensureProposal(play, cycleRand());
    PP.place(play, play.proposal.core[0], cycleRand(), 'ghost:1');
    PP.place(play, play.proposal.core[1], cycleRand(), 'ghost:2');
    PP.undo(play);
    assert(play.redoIcon, 'the seeded state holds a ghost');
    const session = startSession([], 0);
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = bootEntry('addition', { session });
    try {
      await toEntryScreen(game);
      const undoRow = game.d.querySelector('.pattern-play-undo-row');
      const undoBtn = game.d.querySelector('.pattern-play-undo');
      assert.equal(undoRow.dataset.undoVisible, 'true',
        'Undo is visible on arrival when a ghost is pending');
      assert.notEqual(undoBtn.style.visibility, 'hidden',
        'the arrival Undo is not hidden');
      assert(game.d.querySelector('.pattern-play-redo'),
        'the pending ghost renders in the pattern row');
    } finally { game.close(); }
  }

  /* The proceeding (Matt, 2026-12-25, corrected model):
   * whenever Undo is offered on the pattern screen, the
   * given pattern's REMAINING slots proceed past the placed
   * icons — slot-continuous from the pick's own slot, never
   * a unit restarted after their icon — so the child can
   * see whether the pick fits or violates the pattern
   * BEFORE deciding to undo. First/deviating pick: a lone
   * solid icon in slot 1, and the proceeding is the slots
   * after his (core[1], then the second occurrence). */
  {
    const game = bootEntry('addition');
    try {
      await toEntryScreen(game);
      const core = game.d.querySelector('.pattern-play')
        .dataset.proposal.split(',');
      const dev = PP.PALETTE.find(i => i !== core[0]);
      pickIcon(game, dev);
      await waitFor(() => game.d.querySelector('.pattern-play')
        .dataset.pickUsed === 'true', 'the entry pick landed');
      assert.equal(game.d.querySelector('.pattern-play-undo-row')
        .dataset.undoVisible, 'true', 'Undo is offered after the pick');
      assert.deepEqual(proceedingIcons(game),
        [core[1], core[0], core[1]],
        'slot-1 deviation: the slots after his proceed, no restart');
    } finally { game.close(); }
  }

  /* Established pattern + a wrong pick: the wrong icon sits
   * solid against the original proceeding ghosts. The same
   * holds against the child's OWN adopted unit. */
  for (const [core, placed, label] of [
    [['celebrations/star', 'celebrations/heart'],
      ['celebrations/star', 'celebrations/heart', 'celebrations/star'],
      'the generated unit'],
    [['celebrations/heart', 'celebrations/star'],
      ['celebrations/heart', 'celebrations/star', 'celebrations/heart'],
      'their own unit']
  ]) {
    const play = PP.createState();
    play.proposal = { core, source: label === 'their own unit'
      ? 'adapted' : 'generated' };
    if (label === 'their own unit') play.path = 'own';
    play.icons = placed.slice();
    const session = startSession([], 0);
    session.patternPlay = play;
    const game = bootEntry('addition', { session });
    try {
      await toEntryScreen(game);
      pickIcon(game, 'worlds/flame');
      await waitFor(() => game.d.querySelector('.pattern-play')
        .dataset.pickUsed === 'true', 'the wrong pick landed');
      assert.deepEqual(proceedingIcons(game), core,
        'after a wrong pick, ' + label + ' still proceeds');
    } finally { game.close(); }
  }

  /* Exploring: no unit is adopted and NOTHING proceeds —
   * no early proposal from a relaxed reading of the child's
   * placements, and a single placed icon proposes nothing
   * (a lone element is element 1 of a possible pattern, not
   * a pattern). The detection bar governs display too: a
   * self-built pattern is proposed only once their own
   * placements repeat a unit of at least two types to the
   * bar (pinned at model level in pattern-play.test.cjs). */
  {
    const play = PP.createState();
    play.proposal = { core: ['celebrations/star', 'celebrations/heart'],
      source: 'generated' };
    PP.place(play, 'celebrations/gem', () => 0.42, 'proc:1');
    PP.place(play, 'celebrations/gem', () => 0.42, 'proc:2');
    PP.place(play, 'celebrations/star', () => 0.42, 'proc:3');
    assert.equal(play.exploring, true, 'exploring seeded');
    const session = startSession([], 0);
    session.patternPlay = play;
    const game = bootEntry('addition', { session });
    try {
      await toEntryScreen(game);
      assert.deepEqual(proceedingIcons(game), [],
        'exploring arrival: nothing proceeds');
      pickIcon(game, 'celebrations/star');
      await waitFor(() => game.d.querySelector('.pattern-play')
        .dataset.pickUsed === 'true', 'the exploring pick landed');
      assert.equal(sessionOf(game).patternPlay.exploring, true,
        'the pick adopts nothing (detection bar unchanged)');
      assert.deepEqual(proceedingIcons(game), [],
        'exploring: still nothing proceeds after the pick');
      assert.equal(game.d.querySelector('.pattern-play-undo-row')
        .dataset.undoVisible, 'true',
        'Undo is offered after the pick');
    } finally { game.close(); }
  }
  {
    const play = PP.createState();
    play.icons = ['worlds/rocket'];
    play.exploring = true;
    play.deviationRun = 2;
    const session = startSession([], 0);
    session.patternPlay = play;
    const game = bootEntry('addition', { session });
    try {
      await toEntryScreen(game);
      assert.deepEqual(proceedingIcons(game), [],
        'a single exploring icon proceeds as nothing');
    } finally { game.close(); }
  }

  /* Ghost pending: the proceeding stays visible PAST the
   * ghost, so putting it back is an informed choice too. */
  {
    const play = PP.createState();
    play.proposal = { core: ['celebrations/star', 'celebrations/heart'],
      source: 'generated' };
    PP.place(play, 'celebrations/star', cycleRand(), 'proc:1');
    PP.place(play, 'celebrations/heart', cycleRand(), 'proc:2');
    PP.undo(play);
    assert(play.redoIcon, 'the seeded state holds a ghost');
    const session = startSession([], 0);
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = bootEntry('addition', { session });
    try {
      await toEntryScreen(game);
      const ghost = game.d.querySelector('.pattern-play-redo');
      assert(ghost, 'the pending ghost renders in its slot');
      assert.deepEqual(proceedingIcons(game),
        ['celebrations/star', 'celebrations/heart'],
        'the unit proceeds past the pending ghost');
      const firstGhost = game.d.querySelector(
        '.pattern-play-sequence .pattern-play-token.pattern-play-ghost' +
        ':not(.pattern-play-redo)');
      assert(ghost.compareDocumentPosition(firstGhost) &
        game.d.defaultView.Node.DOCUMENT_POSITION_FOLLOWING,
        'the proceeding ghosts come after the held ghost');
    } finally { game.close(); }
  }

  /* Moved on (Matt, 2026-12-25): a deviation that stands
   * when the visit ends drops the given pattern for good.
   * The deviating icon stays placed as element 1 of a
   * possible pattern of the child's own, and at the next
   * pattern step there is no proposal and nothing proceeds
   * after it. */
  {
    const game = bootEntry('addition');
    try {
      await toEntryScreen(game);
      const core = game.d.querySelector('.pattern-play')
        .dataset.proposal.split(',');
      const dev = PP.PALETTE.find(i => i !== core[0]);
      pickIcon(game, dev);
      await waitFor(() => game.d.querySelector('.pattern-play')
        .dataset.pickUsed === 'true', 'the deviating pick landed');
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'first problem started');
      const settled = sessionOf(game).patternPlay;
      assert.equal(settled.proposal, null,
        'the given pattern is dropped when the visit ends');
      assert.equal(settled.exploring, true,
        'the child is exploring after the drop');
      assert.deepEqual(settled.icons, [dev],
        'the deviating icon stands as element 1');
      await solveByGuess(game);
      await toPatternScreen(game);
      assert.equal(game.d.querySelector('.pattern-play')
        .dataset.proposal, undefined,
        'no proposal is showing at the next pattern step');
      assert.deepEqual(proceedingIcons(game), [],
        'nothing proceeds after the lone moved-on element');
      const solids = [...game.d.querySelectorAll(
        '.pattern-play-sequence .pattern-play-token' +
        ':not(.pattern-play-ghost)')];
      assert.deepEqual(solids.map(t => t.dataset.icon), [dev],
        'the lone deviating icon stands alone on the screen');
    } finally { game.close(); }
  }

  console.log('Pattern Rework integration passed: seasonal row, ' +
    'every-time appearance (small range, independent off), ' +
    'regroup-through-pick, discovery celebration, flat Undo on ' +
    'empty, ghost redo persistence and pick-clears-redo, the ' +
    'entry-visit palette regression (fresh entry, legacy entry ' +
    'visit key, ghost-pending arrival), the slot-continuous ' +
    'proceeding (deviation, own unit, ghost-pending), exploring ' +
    'silence, and the deviation-then-Next pattern drop.');
})().catch(error => { console.error(error); process.exit(1); });
