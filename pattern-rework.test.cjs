'use strict';
/* Pattern Rework (2026-12-25) — engine-level integration for the
 * parts the model suite (pattern-play.test.cjs) cannot see: the
 * seasonal palette row, every-time appearance across parent
 * configurations, regrouping through a deferred pick, pattern
 * discovery credited on the pattern screen, and the final-
 * wireframe display (Matt, 2026-12-25): dashed patterns only
 * ever precede the solids, an empty circle waits where the
 * next pick lands, nothing renders after the newest pick,
 * and the one button under the pattern becomes a Redo arrow
 * (the held icon overlapping the arrow) while a redo is
 * pending — on the pattern screen and in the strip alike. */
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
      assert.equal(sessionOf(game).patternPlay.stash,
        'holidays/christmas/tree', 'a seasonal icon can be the pick');
      assert.deepEqual(sessionOf(game).patternPlay.icons, [],
        'the pick is stashed, not landed, at the pattern step');
      game.d.body.dataset.holiday = '';
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'next problem started');
      await solveByGuess(game);
      await toPatternScreen(game);
      assert.equal(game.d.querySelector('.pattern-play-tray.seasonal'), null,
        'the seasonal row leaves with the season');
      assert.deepEqual(sessionOf(game).patternPlay.icons,
        ['holidays/christmas/tree'],
        'the stashed icon landed when its exercise completed, ' +
        'and stays landed after the season ends');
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

  /* Regrouping through the stash: the pick counts NOTHING
   * at the pattern step; when the exercise it was chosen
   * for completes, the stashed symbol flies as that win's
   * +1 — and that arrival is what regroups four banked
   * into a five. */
  {
    const game = boot('addition', {
      session: startSession(['star', 'star', 'star'], 3) });
    try {
      await solveByGuess(game);
      await toPatternScreen(game);
      assert.equal(shelf(game).dataset.total, '4',
        'the first win counted itself, once');
      pickIcon(game, 'worlds/whale');
      assert.equal(sessionOf(game).patternPlay.stash, 'worlds/whale',
        'the whale is stashed for the next exercise');
      assert.equal(shelf(game).dataset.total, '4',
        'the stash counts nothing at the pattern step');
      assert.equal(sessionOf(game).collection.length, 4,
        'the collection is unchanged by the pick');
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'second problem started');
      await solveByGuess(game);
      await waitFor(() => shelf(game).dataset.fives === '1',
        'the landed stash\'s arrival regroups into a five');
      assert.equal(shelf(game).dataset.ones, '0');
      assert.equal(shelf(game).dataset.total, '5');
      assert.equal(sessionOf(game).collection.length, 5,
        'the collection holds five exactly once');
      assert.deepEqual(sessionOf(game).patternPlay.icons,
        ['worlds/whale'], 'the whale landed in the pattern');
    } finally { game.close(); }
  }

  /* Discovery on the pattern screen: following the proposed
   * pattern for one full repetition credits the discovery.
   * There is no banner row in the final wireframe — the
   * pattern itself is the display — so discovery is pinned
   * at the model state, and the screen must NOT grow any
   * celebration element. The Undo button is present but
   * hidden (space reserved) while no pick stands this visit. */
  {
    const game = boot('addition');
    try {
      await solveByGuess(game);
      await toPatternScreen(game);
      const undo = game.d.querySelector('.pattern-play-undo');
      assert(undo && undo.disabled,
        'Undo present but inert while the pattern is empty');
      const area = game.d.querySelector('.pattern-play');
      const core = area.dataset.proposal.split(',');
      /* Follow the pattern exactly: each visit, stash the
       * icon the area says comes next. The stash lands when
       * the following exercise completes, so the discovery
       * for one full repetition of the unit is credited at
       * the landing — one exercise after the last pick of
       * the repetition was chosen. */
      let discovered = false;
      for (let visit = 0; visit <= core.length && !discovered; visit++) {
        discovered =
          sessionOf(game).patternPlay.discoveredKeys.length > 0;
        if (discovered) break;
        const next = game.d.querySelector('.pattern-play').dataset.expectedNext;
        pickIcon(game, next);
        assert.equal(
          sessionOf(game).patternPlay.discoveredKeys.length, 0,
          'the pick alone discovers nothing — it is only stashed');
        clickNext(game);
        await waitFor(() => game.d.body.dataset.phase !== 'complete',
          'next problem started');
        await solveByGuess(game);
        await toPatternScreen(game);
      }
      assert(discovered,
        'first full repetition of the proposal is discovered ' +
        'when its last icon lands');
      assert.equal(sessionOf(game).patternPlay.completedCycles, 0,
        'discovery alone completes nothing');
      assert.equal(game.d.querySelector('.pattern-play-celebration'),
        null, 'no celebration banner row exists in the display');
    } finally { game.close(); }
  }

  /* The Redo button (final wireframe + stash): while a
   * redo is pending, the ONE button under the pattern
   * becomes the up-arrow with the undone icon composited
   * on it, labelled Redo — on the pattern screen and in
   * the strip alike. The slot the icon left stands as a
   * blank circle; no ghost sits in the row. Under the
   * stash, the button's first job is the stash itself:
   * Undo at the pattern step sets the chosen symbol aside
   * (Redo-arrow with THAT symbol), and mid-exercise the
   * strip Undo cancels the pending stash the same way. */
  {
    const game = boot('addition');
    try {
      await solveByGuess(game);
      await toPatternScreen(game);
      const core = game.d.querySelector('.pattern-play').dataset.proposal.split(',');
      pickIcon(game, core[0]);
      assert.equal(sessionOf(game).patternPlay.stash, core[0],
        'the pick is stashed for the next exercise');
      /* Undo at the pattern step sets the stash aside: the
       * circle stands blank and the button becomes the
       * Redo arrow carrying the stashed symbol. */
      game.d.querySelector('.pattern-play-undo').click();
      assert.equal(sessionOf(game).patternPlay.stash, null,
        'the stash is set aside');
      assert.equal(sessionOf(game).patternPlay.stashHeld, core[0],
        'the set-aside symbol is held for the Redo button');
      assert.equal(game.d.querySelector('.pattern-play-redo'), null,
        'no ghost sits in the pattern row after an undo');
      assert.equal(slotCount(game), 1,
        'the blank circle stands where the symbol was');
      const screenBtn = game.d.querySelector('.pattern-play-undo');
      assert.equal(screenBtn.dataset.mode, 'redo',
        'the pattern-screen button is in Redo mode');
      assert.equal(screenBtn.querySelector('.pattern-play-undo-label')
        .textContent, 'Redo', 'the button says Redo');
      assert(screenBtn.querySelector('.pattern-play-redo-icon'),
        'the button carries the held icon on its arrow');
      assert(/^Put back the .+ piece$/.test(
        screenBtn.getAttribute('aria-label') || ''),
        'the button names the piece it puts back');
      /* Redo restores the stash; the palette hides again. */
      screenBtn.click();
      assert.equal(sessionOf(game).patternPlay.stash, core[0],
        'Redo restores the stash');
      assert.equal(game.d.querySelector('.pattern-play-choice'), null,
        'the palette hides again behind the restored stash');
      /* Into the exercise: the stash rides inside the circle
       * at the end of the strip's row (the pending state),
       * and the strip Undo cancels it — button flips to the
       * same Redo arrow, circle stands blank. */
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'second problem started');
      await waitFor(() => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        'the pending circle rides the strip');
      const pending = game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending');
      assert(pending, 'the pending circle rides the strip');
      assert(pending.querySelector('.pattern-play-pending-icon'),
        'the stashed symbol sits inside the circle');
      assert.deepEqual(
        dashedIcons(game, '#quest-pattern-strip .pattern-play-sequence'),
        [core[0], core[1], core[0], core[1]],
        'the strip shows the given pattern preceding, twice');
      assert.deepEqual(
        solidIcons(game, '#quest-pattern-strip .pattern-play-sequence'),
        [], 'nothing has landed yet — the solids are empty');
      const stripBtn = game.d.querySelector(
        '#quest-pattern-strip .pattern-play-undo');
      assert(stripBtn && stripBtn.dataset.mode === 'undo',
        'the strip button offers Undo while the stash stands');
      stripBtn.click();
      assert.equal(sessionOf(game).patternPlay.stashHeld, core[0],
        'the strip Undo cancels the stash');
      const stripRedo = game.d.querySelector(
        '#quest-pattern-strip .pattern-play-undo');
      assert.equal(stripRedo.dataset.mode, 'redo',
        'the strip button flips to the Redo arrow');
      assert.equal(slotCount(game,
        '#quest-pattern-strip .pattern-play-sequence'), 1,
        'the cancelled stash leaves its circle blank on the strip');
      assert.equal(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'), null,
        'the pending icon is gone from the circle');
      /* Redo on the strip restores the pending stash... */
      stripRedo.click();
      assert.equal(sessionOf(game).patternPlay.stash, core[0],
        'the strip Redo restores the stash');
      assert(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        'the symbol is back inside the circle');
      /* ...and completing the exercise lands it. */
      await solveByGuess(game);
      await toPatternScreen(game);
      assert.deepEqual(sessionOf(game).patternPlay.icons, [core[0]],
        'the stash landed when its exercise completed');
      assert.equal(sessionOf(game).patternPlay.stash, null,
        'the stash is consumed by the landing');
    } finally { game.close(); }
  }

  /* The landed redo on the strip (seeded): an icon undone
   * from the landed pattern is held the same way during an
   * exercise — blank circle at the end of the strip's row,
   * Redo arrow beneath it, and the strip Redo puts the
   * landed icon back. */
  {
    const play = PP.createState();
    play.proposal = { core: ['celebrations/star', 'celebrations/heart'],
      source: 'generated' };
    PP.place(play, 'celebrations/star', () => 0.42, 'strip:1');
    PP.place(play, 'celebrations/heart', () => 0.42, 'strip:2');
    PP.undo(play);
    assert.equal(play.redoIcon, 'celebrations/heart',
      'the seeded state holds a landed redo');
    const session = startSession([], 0);
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = boot('addition', { session });
    try {
      const stripBtn = game.d.querySelector(
        '#quest-pattern-strip .pattern-play-undo');
      assert(stripBtn && stripBtn.dataset.mode === 'redo',
        'the strip button is the Redo arrow for a landed redo');
      assert.equal(slotCount(game,
        '#quest-pattern-strip .pattern-play-sequence'), 1,
        'the blank circle stands on the strip too');
      stripBtn.click();
      assert.deepEqual(sessionOf(game).patternPlay.icons,
        ['celebrations/star', 'celebrations/heart'],
        'the strip Redo restores the landed icon');
    } finally { game.close(); }
  }

  /* Choosing again after Undo (Matt, 2026-12-25): undoing
   * the visit's pick returns to the choosing state — palette
   * live AND the Redo arrow offered — and picking a
   * DIFFERENT icon discards the held redo and stands in its
   * place; the palette then hides again behind the new pick. */
  {
    const game = bootEntry('addition');
    try {
      await toEntryScreen(game);
      const core = game.d.querySelector('.pattern-play')
        .dataset.proposal.split(',');
      pickIcon(game, core[0]);
      await waitFor(() => game.d.querySelector('.pattern-play')
        .dataset.pickUsed === 'true', 'the first pick stands');
      assert.equal(game.d.querySelector('.pattern-play-choice'), null,
        'no palette renders once the pick stands');
      game.d.querySelector('.pattern-play-undo').click();
      assert.equal(sessionOf(game).patternPlay.stashHeld, core[0],
        'the set-aside pick is held for the Redo arrow');
      assert.equal(sessionOf(game).patternPlay.stash, null,
        'no stash stands while it is set aside');
      const choices = [...game.d.querySelectorAll('.pattern-play-choice')];
      assert.equal(choices.length, PP.PALETTE.length,
        'the palette re-renders in the choosing state');
      assert(choices.every(b => !b.disabled),
        'the re-rendered palette is live');
      assert.equal(game.d.querySelector('.pattern-play-undo')
        .dataset.mode, 'redo',
        'the Redo arrow is offered alongside the palette');
      const other = PP.PALETTE.find(i => i !== core[0]);
      pickIcon(game, other);
      await waitFor(() => game.d.querySelector('.pattern-play')
        .dataset.pickUsed === 'true', 'the replacement pick stands');
      assert.equal(sessionOf(game).patternPlay.stash, other,
        'the different icon is stashed in the undone pick\'s place');
      assert.deepEqual(sessionOf(game).patternPlay.icons, [],
        'nothing has landed — the replacement is a stash too');
      assert.equal(sessionOf(game).patternPlay.stashHeld, null,
        'the held redo is discarded by the new pick');
      assert.equal(game.d.querySelector('.pattern-play-undo')
        .dataset.mode, 'undo', 'the button is Undo again');
      assert.equal(game.d.querySelector('.pattern-play-choice'), null,
        'the palette hides again behind the replacement pick');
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
        '.pattern-play-token:not(.pattern-play-ghost)' +
        ':not(.pattern-play-slot)')];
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
      assert.equal(sessionOf(game).patternPlay.stash,
        choices[0].dataset.icon,
        'the entry pick is stashed for the first exercise');
      assert.equal(sessionOf(game).patternPlay.icons.length, 0,
        'the entry pick landed nothing yet');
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

  /* Undo visibility, redo-arrival half: a redo pending on
   * arrival (undone in the previous exercise) makes the
   * button visible from the start of the visit — in Redo
   * mode, with the blank circle standing in the row. */
  {
    const play = PP.createState();
    PP.ensureProposal(play, cycleRand());
    PP.place(play, play.proposal.core[0], cycleRand(), 'redo:1');
    PP.place(play, play.proposal.core[1], cycleRand(), 'redo:2');
    PP.undo(play);
    assert(play.redoIcon, 'the seeded state holds a redo');
    const session = startSession([], 0);
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = bootEntry('addition', { session });
    try {
      await toEntryScreen(game);
      const undoRow = game.d.querySelector('.pattern-play-undo-row');
      const undoBtn = game.d.querySelector('.pattern-play-undo');
      assert.equal(undoRow.dataset.undoVisible, 'true',
        'the button is visible on arrival when a redo is pending');
      assert.notEqual(undoBtn.style.visibility, 'hidden',
        'the arrival button is not hidden');
      assert.equal(undoBtn.dataset.mode, 'redo',
        'the arrival button is the Redo arrow');
      assert.equal(slotCount(game), 1,
        'the blank circle stands where the icon was');
      assert.equal(game.d.querySelector('.pattern-play-redo'), null,
        'no ghost renders in the pattern row');
    } finally { game.close(); }
  }

  /* The preceding (Matt, 2026-12-25, final wireframe):
   * picks CONTINUE the pattern — they land after it, solid,
   * and nothing is ever rendered after them. The given
   * pattern stands dashed and intact BEFORE the pick,
   * however the pick lands, so the child judges the pick
   * backwards against the pattern behind it. A correct pick
   * wears the green ring; a wrong pick stays plain.
   * First/deviating pick: the given unit twice, dashed,
   * then his lone solid — enlarged, ringless, last. */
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
      assert.deepEqual(tokenKinds(game), [
        'dashed:' + core[0], 'dashed:' + core[1],
        'dashed:' + core[0], 'dashed:' + core[1],
        'solid:' + dev],
        'the given pattern precedes intact; the pick stands ' +
        'after it; nothing follows the pick');
      /* Scoped to the solid token: when the generated
       * core's second element IS the deviating pick, an
       * unscoped [data-icon] query returns the dashed
       * token of that icon first (the preceding precedes),
       * which is not the newest — the flake this fixes. */
      const pick = game.d.querySelector(
        '.pattern-play-sequence .pattern-play-token[data-icon="' +
        dev + '"]:not(.pattern-play-ghost)');
      assert(pick.classList.contains('pattern-play-newest'),
        'the pick is the enlarged newest');
      assert(!pick.classList.contains('pattern-play-correct'),
        'a wrong pick wears no ring');
      assert.equal(slotCount(game), 0,
        'no empty circle remains once the visit pick is spent');
    } finally { game.close(); }
  }

  /* A correct pick wears the ring — and only while it is
   * the newest: at the next visit the same icon stands at
   * normal size, ring gone, with a fresh circle after it. */
  {
    const game = bootEntry('addition');
    try {
      await toEntryScreen(game);
      const core = game.d.querySelector('.pattern-play')
        .dataset.proposal.split(',');
      pickIcon(game, core[0]);
      await waitFor(() => game.d.querySelector('.pattern-play')
        .dataset.pickUsed === 'true', 'the correct pick landed');
      const pick = game.d.querySelector(
        '.pattern-play-sequence .pattern-play-token.pattern-play-newest');
      assert(pick && pick.dataset.icon === core[0] &&
        pick.classList.contains('pattern-play-correct'),
        'the correct pick wears the green ring');
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'first problem started');
      await solveByGuess(game);
      await toPatternScreen(game);
      assert.deepEqual(tokenKinds(game), [
        'dashed:' + core[0], 'dashed:' + core[1],
        'dashed:' + core[0], 'dashed:' + core[1],
        'solid:' + core[0], 'slot'],
        'next visit: the earlier pick stands plain at normal ' +
        'size and a fresh circle waits after it');
      const earlier = game.d.querySelector(
        '.pattern-play-sequence .pattern-play-token[data-icon="' +
        core[0] + '"]:not(.pattern-play-ghost)');
      assert(!earlier.classList.contains('pattern-play-newest') &&
        !earlier.classList.contains('pattern-play-correct'),
        'the ring and the enlargement belong to the newest only');
    } finally { game.close(); }
  }

  /* Established pattern + a wrong pick: the wrong icon sits
   * solid and plain after the intact preceding — the given
   * unit twice, or the child's OWN adopted unit once. */
  for (const [core, placed, expectedDashed, label] of [
    [['celebrations/star', 'celebrations/heart'],
      ['celebrations/star', 'celebrations/heart', 'celebrations/star'],
      ['celebrations/star', 'celebrations/heart',
        'celebrations/star', 'celebrations/heart'],
      'the generated unit'],
    [['celebrations/heart', 'celebrations/star'],
      ['celebrations/heart', 'celebrations/star', 'celebrations/heart'],
      ['celebrations/heart', 'celebrations/star'],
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
      assert.deepEqual(dashedIcons(game), expectedDashed,
        'after a wrong pick, ' + label + ' still precedes, intact');
      assert.deepEqual(solidIcons(game),
        placed.concat('worlds/flame'),
        'the wrong pick stands solid after ' + label);
      const flame = game.d.querySelector(
        '.pattern-play-sequence .pattern-play-token[data-icon="worlds/flame"]');
      assert(flame && !flame.classList.contains('pattern-play-correct'),
        'the wrong pick wears no ring against ' + label);
    } finally { game.close(); }
  }

  /* Exploring: nothing is adopted below the detection bar
   * (pinned at model level), but the DISPLAY reads her
   * placements: once they imply a unit of at least two
   * different types, one dashed copy of the shortest-unit
   * reading precedes her solids. A single placed icon is
   * preceded by nothing — a lone element is element 1 of a
   * possible pattern, not a pattern. */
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
      assert.deepEqual(dashedIcons(game),
        ['celebrations/gem', 'celebrations/gem', 'celebrations/star'],
        'exploring arrival: her AAB reading precedes her solids');
      pickIcon(game, 'celebrations/star');
      await waitFor(() => game.d.querySelector('.pattern-play')
        .dataset.pickUsed === 'true', 'the exploring pick landed');
      assert.equal(sessionOf(game).patternPlay.exploring, true,
        'the pick adopts nothing (detection bar unchanged)');
      assert.equal(sessionOf(game).patternPlay.proposal, null,
        'no unit is adopted below the bar');
      assert.deepEqual(dashedIcons(game),
        ['celebrations/gem', 'celebrations/gem',
          'celebrations/star', 'celebrations/star'],
        'the display reading updates as her placements grow');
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
      assert.deepEqual(dashedIcons(game), [],
        'a single exploring icon is preceded by nothing');
      assert.deepEqual(tokenKinds(game), ['solid:worlds/rocket', 'slot'],
        'the lone element stands with its circle after it');
    } finally { game.close(); }
  }

  /* Redo pending: the given pattern still precedes, the
   * undone icon's circle stands blank after the solids,
   * and the button below is the Redo arrow — putting the
   * icon back is an informed choice, judged against the
   * pattern behind the circle. */
  {
    const play = PP.createState();
    play.proposal = { core: ['celebrations/star', 'celebrations/heart'],
      source: 'generated' };
    PP.place(play, 'celebrations/star', cycleRand(), 'proc:1');
    PP.place(play, 'celebrations/heart', cycleRand(), 'proc:2');
    PP.undo(play);
    assert(play.redoIcon, 'the seeded state holds a redo');
    const session = startSession([], 0);
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = bootEntry('addition', { session });
    try {
      await toEntryScreen(game);
      assert.deepEqual(tokenKinds(game), [
        'dashed:celebrations/star', 'dashed:celebrations/heart',
        'dashed:celebrations/star', 'dashed:celebrations/heart',
        'solid:celebrations/star', 'slot'],
        'given ×2 precede; the remaining solid stands; the ' +
        'circle is blank; nothing after it');
      assert.equal(game.d.querySelector('.pattern-play-undo')
        .dataset.mode, 'redo', 'the button offers the put-back');
    } finally { game.close(); }
  }

  /* Moved on (Matt, 2026-12-25; timing per decision B):
   * a deviation is only a STASH while its exercise runs —
   * the given pattern still stands behind it and nothing
   * has settled. The settle happens at LANDING: when the
   * exercise completes, the deviating icon lands and drops
   * the given pattern for good, standing as element 1 of
   * a possible pattern of the child's own. At the next
   * pattern step there is no proposal, nothing dashed
   * precedes the lone element, and an empty circle waits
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
        .dataset.pickUsed === 'true', 'the deviating pick stands');
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'first problem started');
      const pending = sessionOf(game).patternPlay;
      assert.equal(pending.stash, dev,
        'the deviating symbol is still only a stash mid-exercise');
      assert(pending.proposal,
        'the given pattern still stands — nothing settles at Next');
      assert.deepEqual(pending.icons, [],
        'nothing has landed yet');
      await solveByGuess(game);
      const settled = sessionOf(game).patternPlay;
      assert.equal(settled.proposal, null,
        'the given pattern is dropped when the stash lands');
      assert.equal(settled.exploring, true,
        'the child is exploring after the drop');
      assert.deepEqual(settled.icons, [dev],
        'the deviating icon stands as element 1');
      await toPatternScreen(game);
      assert.equal(game.d.querySelector('.pattern-play')
        .dataset.proposal, undefined,
        'no proposal is showing at the next pattern step');
      assert.deepEqual(dashedIcons(game), [],
        'nothing dashed precedes the lone moved-on element');
      assert.deepEqual(tokenKinds(game), ['solid:' + dev, 'slot'],
        'the lone element stands with only its circle after it');
    } finally { game.close(); }
  }

  /* The Redo face geometry (Matt, 2026-12-25, art-directed
   * per-icon placement table): the button composites the
   * held icon's own SVG live over the up-arrow SVG — never
   * a baked image — at the table's size/centre/offset/
   * rotation for that icon, with the default placement for
   * icons outside the table (seasonal). Pinned here from
   * the rendered inline geometry, including the arrowhead
   * invariant: the icon's box never reaches the arrowhead
   * band (top 47% of the face). */
  for (const [icon, size, centre, rot] of [
    ['worlds/rocket', '48.7%', '73.5%', 'rotate(0deg)'],
    ['celebrations/star', '50%', '74.5%', 'rotate(-6deg)'],
    ['worlds/dolphin', '52.7%', '74.5%', 'rotate(-4deg)'],
    ['holidays/christmas/tree', '49%', '75%', 'rotate(0deg)']
  ]) {
    const play = PP.createState();
    play.proposal = { core: ['celebrations/star', 'celebrations/heart'],
      source: 'generated' };
    PP.place(play, icon, () => 0.42, 'geom:1');
    PP.undo(play);
    assert.equal(play.redoIcon, icon, 'the seeded redo holds ' + icon);
    const session = startSession([], 0);
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = boot('addition', { session });
    try {
      if (icon.indexOf('holidays/') === 0) {
        /* Seasonal sprites are lazy subsets: the production
         * loader (holiday-effects.js) registers the subset
         * from the file's own sprite and names when the
         * season activates. Mirror that registration here —
         * a seasonal redo can only exist in a session where
         * the season (and so the subset) is live. */
        const src = fs.readFileSync(
          'little-treasures-holiday-christmas.js', 'utf8');
        const sprite = JSON.parse(
          src.match(/var SPRITE = ("(?:[^"\\]|\\.)*");/)[1]);
        const names = JSON.parse(
          src.match(/var NAMES = (\[[^\]]*\]);/)[1]);
        game.w.LittleTreasures.register(
          'holiday-christmas', sprite, names);
      }
      await solveByGuess(game);
      await toPatternScreen(game);
      const face = game.d.querySelector('.pattern-play-redo-icon');
      assert(face, 'the Redo face renders for ' + icon);
      assert.equal(face.style.width, size, icon + ': table size');
      assert.equal(face.style.height, size, icon + ': table size');
      assert.equal(face.style.top, centre, icon + ': table centre');
      assert(face.style.transform.indexOf(rot) !== -1,
        icon + ': table rotation in ' + face.style.transform);
      assert(face.querySelector('svg.pattern-play-redo-glyph'),
        icon + ': the held icon is a live SVG layer, not an image');
      const topEdge = parseFloat(centre) - parseFloat(size) / 2;
      assert(topEdge >= 47,
        icon + ': the icon box clears the arrowhead band ' +
        '(top edge at ' + topEdge + '% of the face height)');
    } finally { game.close(); }
  }

  /* The flown symbol IS the stash (Matt, 2026-12-25, 13:33):
   * at the completion of the exercise the stash was chosen
   * for, the symbol that flies out of the answer to the
   * top-right +1 is her chosen symbol — wearing the win's
   * own stamp identity (dataset) and its 1 badge, exactly
   * the indications it always carried; only the face is
   * hers. Rects are stubbed so the flight element exists
   * in the headless DOM (reduced motion shows it in place). */
  {
    const game = bootEntry('addition');
    try {
      await toEntryScreen(game);
      pickIcon(game, 'worlds/dolphin');
      assert.equal(sessionOf(game).patternPlay.stash, 'worlds/dolphin',
        'the dolphin is stashed for the first exercise');
      game.w.HTMLElement.prototype.getBoundingClientRect = function () {
        return { left: 100, top: 100, width: 40, height: 40,
          right: 140, bottom: 140, x: 100, y: 100 };
      };
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'first problem started');
      const [a, b] = operands(game);
      if (game.d.querySelector('#keypad-sheet').hidden) {
        await waitFor(() => !game.d.querySelector('#i-know').disabled,
          'I know ready');
        game.d.querySelector('#i-know').click();
      }
      for (const digit of String(a + b)) {
        game.d.querySelector('.keypad-key[data-digit="' + digit + '"]')
          .click();
      }
      game.d.querySelector('.keypad-key[data-digit="ok"]').click();
      let flight = null;
      for (let i = 0; i < 1200 && !flight; i++) {
        const el = game.d.querySelector('.reward-one-flight');
        if (el) {
          flight = { stamp: el.dataset.stamp,
            face: el.querySelector('.reward-one-stamp')
              ? el.querySelector('.reward-one-stamp').innerHTML : '',
            badge: el.querySelector('.reward-one-badge')
              ? el.querySelector('.reward-one-badge').textContent : '' };
        }
        if (!flight) await game.vt.advance(25);
      }
      assert(flight, 'the win\'s +1 flight happened');
      assert(flight.face.includes('lt-worlds-dolphin'),
        'the flown face is the stashed dolphin, not the ' +
        'exercise\'s own symbol');
      assert.notEqual(flight.stamp, 'worlds/dolphin',
        'the flight keeps the win\'s own stamp identity');
      assert.equal(flight.badge, '1', 'the 1 badge still rides it');
      await toPatternScreen(game);
      assert.deepEqual(sessionOf(game).patternPlay.icons,
        ['worlds/dolphin'], 'the dolphin landed in the pattern');
    } finally { game.close(); }
  }

  /* A pattern completed by an ORDINARY landing (the Power
   * counterpart lives in power-flight-freeze.test.cjs): the
   * seeded row is one heart from three repetitions of
   * star,heart, and the stash is that heart — completing
   * the ordinary exercise lands it, and the completion is
   * assessed and credited at the landing. */
  {
    const session = startSession([], 0);
    const play = PP.createState();
    play.proposal = { core: ['celebrations/star', 'celebrations/heart'],
      source: 'generated' };
    play.icons = ['celebrations/star', 'celebrations/heart',
      'celebrations/star', 'celebrations/heart', 'celebrations/star'];
    play.stash = 'celebrations/heart';
    play.lastPickVisit = 'win:seed';
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = boot('addition', { session });
    try {
      await solveByGuess(game);
      assert.equal(sessionOf(game).patternPlay.completedCycles, 1,
        'the ordinary landing completed the pattern and ' +
        'credited the cycle');
      assert.equal(sessionOf(game).patternPlay.stash, null,
        'the completing stash is consumed');
    } finally { game.close(); }
  }

  console.log('Pattern Rework integration passed: seasonal row, ' +
    'every-time appearance (small range, independent off), ' +
    'regroup-through-stash, discovery credited at landing ' +
    'with no banner row, hidden-until-pick Undo, the Redo ' +
    'button (screen and strip, stash cancel/restore, landed ' +
    'redo, per-icon face geometry), the entry-visit palette ' +
    'regression (fresh entry, legacy entry visit key, ' +
    'redo-pending arrival), the dashed preceding (deviation, ' +
    'correct-pick ring and its lapse, own unit, exploring ' +
    'readings), the deviation drop at landing, the stashed ' +
    'symbol flying as the win\'s +1 face, and a pattern ' +
    'completion credited at an ordinary landing.');
})().catch(error => { console.error(error); process.exit(1); });
