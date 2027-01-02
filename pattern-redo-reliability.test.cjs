'use strict';
/* Pattern Redo Reliability — the cancelled-stash paths
 * into the strip return's Redo face, split from
 * pattern-undo-return.test.cjs at the size cap (the
 * pattern-strip-face split precedent). The contract
 * (Matt, 2026-12-30): whenever the current exercise's
 * pattern slot is unresolved, the strip offers the
 * return — Undo while a stash stands, Redo while the
 * slot is empty — with only four exclusions (Power
 * challenge, inverse pair, presentation/review, a
 * landed redo held). Matt's device report caught the
 * Redo missing on every UNDO path into an empty slot:
 * undoing a pick leaves a cancelled stash (stashHeld)
 * behind, and that state was classified as a settled
 * "held piece", so the resumed exercise offered neither
 * face. These scenarios pin the reported sequence and
 * both neighbouring paths into the cancelled-stash
 * state, on both twin quests, including the repeat
 * offer after an empty return — the return is never
 * rationed: the pick/undo/redo loop is exploration and
 * self-limiting (Matt, 2026-12-30). The last block pins
 * the window's other edge (Matt, 2026-12-30, build
 * 603475c): the return closes at COMPLETION — a slot
 * settled by a win, pick or no pick, earns neither face
 * in the celebration, because the shared gates' journey
 * branch once kept it live on a subject page and the
 * return-resume soft-locked a completed exercise.
 * Run: NODE_PATH=<jsdom> node pattern-redo-reliability.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const PP = require('./pattern-play.js');
const { RANGES, startSession, boot, bootEntry, toEntryScreen,
  sessionOf, solveByGuess, toPatternScreen, pickIcon,
  clickNext, slotCount, waitFor } =
  require('./test-helpers/pattern-rework-helpers.cjs');
const hostHelpers = require('./test-helpers/solve-pattern-suite-helpers.cjs');

const OCTOPUS = 'worlds/octopus', HEART = 'celebrations/heart',
  FLAME = 'worlds/flame', STAR = 'celebrations/star';

/* A mid-exercise session in the screenshot's shape: the
 * given octopus·heart pattern stands, and the flame is
 * the standing stash for the exercise in progress. */
function fatFingerSession() {
  const play = PP.createState();
  play.proposal = { core: [OCTOPUS, HEART], source: 'generated' };
  play.stash = FLAME;
  const session = startSession([], 0);
  session.patternPlay = JSON.parse(JSON.stringify(play));
  return session;
}
function stripUndo(game) {
  return game.d.querySelector('#quest-pattern-strip .pattern-play-undo');
}
function activeOf(game) {
  const journey = sessionOf(game).journey;
  return journey && journey.active;
}

/* ---- the completed-slot block's Count drive ----
 * The Count page booted over a MIXED Solve session: an
 * arithmetic exercise stands active in the shared
 * journey (left standing when the player moved to
 * Counting), a pattern proposal waiting. The seed lands
 * in sessionStorage after profiles.js (for the storage
 * key) and before every other script, exactly where a
 * real mixed session's record would sit. */
const countHtml = fs.readFileSync(
  path.join(__dirname, 'count-quest.html'), 'utf8');
const countScripts = ['profiles.js', 'word-quest-settings.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js',
  'pattern-play.js', 'little-treasures-registry.js',
  'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js',
  'count-quest-pattern.js', 'word-quest-celebration.js',
  'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js',
  'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js',
  'solve-session.js', 'solve-stage.js', 'count-prompt.js', 'count-quest.js',
  /* The page's seasonal stack, in its page order (2026-12-31):
   * the pattern palette's atomic-reveal gate settles on the
   * loader's marker, so a boot without the loader would leave
   * the palette waiting on a season that can never settle. */
  'seasonal-calendar.js', 'holiday-engine.js', 'holiday-effects.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
function bootMixedCount() {
  const dom = new JSDOM(countHtml, {
    url: 'https://mathachoo.com/test/count-quest.html' +
      '#v=1&kind=counting&scenario=fresh',
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.scrollTo = () => {};
  let seed = 987654321;
  dom.window.Math.random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const w = dom.window;
  w.eval(countScripts[0]);
  const key = 'counting-worlds:' +
    w.QuestProfiles.storageKeyFor(w.location.pathname) + ':default';
  const play = PP.createState();
  play.proposal = { core: [OCTOPUS, HEART], source: 'generated' };
  play.proposalCount = 1;
  w.sessionStorage.setItem(key, JSON.stringify({
    wins: 1, collection: [], patternPlay: play,
    journey: { sessionId: 'seed-session', nextId: 3,
      active: { id: 'seed-session:2', kind: 'ordinary',
        operation: 'addition', a: 5, b: 5 },
      obligation: null, reservation: null, presentation: null,
      reservationOperation: null } }));
  for (const src of countScripts.slice(1)) w.eval(src);
  return dom;
}
function countValue(dom) {
  const lines = dom.window.CountingQuest.rotationText().split('\n');
  const last = lines.find((l) => l.startsWith('last played: '));
  return last ? last.split(': ')[1] : null;
}
function completeCount(dom) {
  const doc = dom.window.document;
  const value = countValue(dom);
  assert(value && value !== '—', 'completed slot: an encounter is in play');
  for (const d of String(value)) {
    doc.querySelector('#digit-pad [data-digit="' + d + '"]:not(:disabled)')
      .click();
  }
  const okKey = doc.querySelector('#digit-pad [data-action="ok"]:not(:disabled)');
  if (okKey) okKey.click();
  assert.equal(doc.getElementById('celebrate-banner').hidden, false,
    'completed slot: the completion presents its party (' + value + ')');
}
function pickCountExpected(dom) {
  const doc = dom.window.document;
  const icon = dom.window.PatternPlay.analyze(
    hostHelpers.sessionState(dom).patternPlay).expectedNext;
  const btn = [...doc.querySelectorAll('.pattern-play-choice')]
    .find((b) => b.dataset.icon === icon);
  assert(btn, 'completed slot: the palette offers the continuation');
  btn.click();
  return icon;
}

(async () => {
  /* Matt's device sequence, exactly (2026-12-30): a
   * pick stands; she returns and selects SOMETHING ELSE;
   * she undoes that; she leaves the visit without
   * selecting anything — and the resumed exercise must
   * offer Redo, because its slot is empty. The undo left
   * a cancelled stash behind (stashHeld), and that state
   * once swallowed the return: neither face showed. The
   * full loop: strip Undo, a different pick, the step
   * Undo, Next, strip Redo, the put-back, Next, and the
   * restored pick landing exactly once at the win. */
  {
    const game = boot('addition', { range: RANGES.easy,
      session: fatFingerSession(), problem: { a: 5, b: 5 } });
    try {
      await waitFor(() => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        'the pending stash rides the strip');
      const activeBefore = activeOf(game);
      stripUndo(game).click();
      await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
        game.d.querySelector('.pattern-play-choice'),
        'the return visit opens with its palette');
      assert.equal(sessionOf(game).patternPlay.stashHeld, FLAME,
        'the flame is held after the strip Undo');
      pickIcon(game, STAR);
      let play = sessionOf(game).patternPlay;
      assert.equal(play.stash, STAR, 'the star is the new pick');
      assert.equal(play.stashHeld, null,
        'picking differently discards the held flame');
      game.d.querySelector('.pattern-play-undo').click();
      play = sessionOf(game).patternPlay;
      assert.equal(play.stash, null, 'the step Undo clears the star');
      assert.equal(play.stashHeld, STAR,
        'the star is now the cancelled stash');
      clickNext(game);
      await waitFor(() => !game.d.body.classList.contains('pattern-entry'),
        'the exercise surface is back');
      assert.deepEqual(
        [Number(game.d.querySelector('#eq-a').textContent),
         Number(game.d.querySelector('#eq-b').textContent)],
        [5, 5], 'the same problem is re-presented');
      assert.equal(activeOf(game).id, activeBefore.id,
        'the resumed exercise is the same journey exercise');
      assert.equal(sessionOf(game).wins, 0, 'still no win counted');
      assert.equal(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'), null,
        'no pending piece rides the strip — the slot is empty');
      const redo = stripUndo(game);
      assert(redo, 'the strip offers the return for the ' +
        'undo-emptied slot — the cancelled stash must not swallow it');
      assert.equal(redo.dataset.mode, 'redo',
        'the undo-emptied slot\u2019s button is the Redo face');
      assert.equal(redo.querySelector('.pattern-play-undo-label')
        .textContent, 'Redo', 'the button says Redo');
      assert.equal(sessionOf(game).patternPlay.stashHeld, STAR,
        'the cancelled stash still stands behind the Redo');

      /* Back once more: the visit opens holding the star,
       * its own button the put-back. Restore it, resume,
       * and the star lands at the win — once. */
      redo.click();
      await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
        game.d.querySelector('.pattern-play-choice'),
        'the second return visit opens');
      const stepBtn = game.d.querySelector('.pattern-play-undo');
      assert.equal(stepBtn.dataset.mode, 'redo',
        'the visit button is the put-back for the held star');
      assert(stepBtn.querySelector('.pattern-play-redo-icon'),
        'the put-back carries the star on it');
      stepBtn.click();
      assert.equal(sessionOf(game).patternPlay.stash, STAR,
        'the put-back restores the star as the stash');
      assert.equal(sessionOf(game).patternPlay.stashHeld, null,
        'nothing stays held after the put-back');
      clickNext(game);
      await waitFor(() => !game.d.body.classList.contains('pattern-entry'),
        'the exercise surface is back');
      await waitFor(() => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        'the restored stash rides the strip');
      const undoNow = stripUndo(game);
      assert(undoNow && undoNow.dataset.mode === 'undo',
        'with the pick restored, the seat carries the Undo face');
      await solveByGuess(game);
      await toPatternScreen(game);
      assert.deepEqual(sessionOf(game).patternPlay.icons, [STAR],
        'the restored pick landed at the win');
      assert.equal(sessionOf(game).wins, 1, 'the win counted once');
      assert.equal(sessionOf(game).collection.length, 1,
        'one prize for the one win');
    } finally { game.close(); }
  }

  /* Cancellation: Matt's sequence in the twin — strip
   * Undo, a different pick, the step Undo, Next, and the
   * Redo standing on the resumed 13 − 5. */
  {
    const game = boot('cancellation', { range: RANGES.easy,
      session: fatFingerSession(), problem: { a: 13, b: 5 } });
    try {
      await waitFor(() => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        'the pending stash rides the strip');
      stripUndo(game).click();
      await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
        game.d.querySelector('.pattern-play-choice'),
        'the return visit opens');
      pickIcon(game, STAR);
      game.d.querySelector('.pattern-play-undo').click();
      assert.equal(sessionOf(game).patternPlay.stashHeld, STAR,
        'the star is the cancelled stash after the step Undo');
      clickNext(game);
      await waitFor(() => !game.d.body.classList.contains('pattern-entry'),
        'the exercise surface is back');
      assert.deepEqual(
        [Number(game.d.querySelector('#eq-a').textContent),
         Number(game.d.querySelector('#eq-b').textContent)],
        [13, 5], 'the same problem is re-presented');
      const redo = stripUndo(game);
      assert(redo && redo.dataset.mode === 'redo',
        'the twin strip offers Redo for the undo-emptied slot');
    } finally { game.close(); }
  }

  /* The neighbouring path into the same state: return
   * and leave the visit empty IMMEDIATELY — no pick, no
   * undo inside it. The strip Undo set the stash aside
   * on the way in, so the resumed exercise stands in the
   * cancelled-stash state and must offer Redo too. */
  {
    const game = boot('addition', { range: RANGES.easy,
      session: fatFingerSession(), problem: { a: 5, b: 5 } });
    try {
      await waitFor(() => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        'the pending stash rides the strip');
      stripUndo(game).click();
      await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
        game.d.querySelector('.pattern-play-choice'),
        'the return visit opens');
      clickNext(game);
      await waitFor(() => !game.d.body.classList.contains('pattern-entry'),
        'the exercise surface is back');
      assert.equal(sessionOf(game).patternPlay.stashHeld, FLAME,
        'the flame is still the cancelled stash');
      assert.equal(sessionOf(game).patternPlay.stash, null,
        'no stash stands');
      const redo = stripUndo(game);
      assert(redo && redo.dataset.mode === 'redo',
        'leaving a return visit empty still earns the Redo');
    } finally { game.close(); }
  }

  /* The other neighbouring path: pick and undo within
   * the SAME (entry) visit, then proceed with nothing
   * selected. The exercise that follows stands in the
   * cancelled-stash state, so its strip offers Redo —
   * and offers it AGAIN after a return that also leaves
   * empty: the return is never rationed (Matt,
   * 2026-12-30: the pick/undo/redo loop is exploration
   * and self-limiting; reliability, not rationing). */
  {
    const game = bootEntry('addition', {});
    try {
      await toEntryScreen(game);
      pickIcon(game, STAR);
      assert.equal(sessionOf(game).patternPlay.stash, STAR,
        'the entry pick stands');
      game.d.querySelector('.pattern-play-undo').click();
      assert.equal(sessionOf(game).patternPlay.stashHeld, STAR,
        'the step Undo holds the cancelled stash');
      clickNext(game);
      await waitFor(() => !game.d.body.classList.contains('pattern-entry'),
        'the first exercise stands');
      await waitFor(() => slotCount(game,
        '#quest-pattern-strip .pattern-play-sequence') === 1,
        'the blank circle rides the strip');
      assert.equal(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'), null,
        'the held circle stands blank');
      let redo = stripUndo(game);
      assert(redo && redo.dataset.mode === 'redo',
        'a cancelled stash at the entry visit still earns the Redo');
      redo.click();
      await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
        game.d.querySelector('.pattern-play-choice'),
        'the return visit opens');
      assert.equal(sessionOf(game).patternPlay.stashHeld, STAR,
        'the visit opens holding the cancelled stash');
      clickNext(game);
      await waitFor(() => !game.d.body.classList.contains('pattern-entry'),
        'the exercise surface is back');
      redo = stripUndo(game);
      assert(redo && redo.dataset.mode === 'redo',
        'the Redo is offered again after an empty return — never rationed');
      redo.click();
      await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
        game.d.querySelector('.pattern-play-choice'),
        'the second return visit opens');
      game.d.querySelector('.pattern-play-undo').click();
      assert.equal(sessionOf(game).patternPlay.stash, STAR,
        'the put-back restores the star');
      clickNext(game);
      await waitFor(() => !game.d.body.classList.contains('pattern-entry'),
        'the exercise surface is back');
      await waitFor(() => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        'the restored stash rides the strip');
      const undoNow = stripUndo(game);
      assert(undoNow && undoNow.dataset.mode === 'undo',
        'with the pick restored, the seat carries the Undo face');
    } finally { game.close(); }
  }

  /* The completed slot (Matt, 2026-12-30, build
   * 603475c, screenshot-confirmed): on a subject page in
   * a MIXED Solve session — an arithmetic exercise left
   * standing in the shared journey — a Count exercise
   * completed and celebrated with its slot EMPTY, and
   * the strip still offered Redo beside Continue: the
   * gates' journey branch passed on the arithmetic
   * state, which says nothing about this page's own
   * exercise, so neither the host's completion nor the
   * settled slot closed the window. Taking it resumed
   * the completed exercise with no Continue anywhere
   * and the pad greyed on its submitted answer — a
   * soft-lock. The window now closes at completion
   * inside the shared gates (patternSlotSettled), on
   * every page: this block drives the reported sequence
   * and pins both faces absent at the party, Continue
   * unaffected, and the pre-completion contract intact
   * on the same drive. */
  {
    const dom = bootMixedCount();
    const doc = dom.window.document;
    const next = doc.getElementById('new-mystery');
    const stripReturn = () =>
      doc.querySelector('.pattern-play-undo[data-surface="strip"]');
    completeCount(dom);
    assert.equal(hostHelpers.ledgerTotal(dom), 1,
      'completed slot: win 1 counts');
    assert.equal(stripReturn(), null,
      'completed slot: no return stands in win 1\u2019s celebration ' +
      'for the settled slot — neither face');
    assert(!next.hidden && !next.disabled,
      'completed slot: Continue stands at the party, unaffected');
    next.click();
    assert(doc.body.classList.contains('pattern-entry'),
      'completed slot: the pattern step still follows the win');
    next.click();
    assert(!doc.body.classList.contains('pattern-entry'),
      'completed slot: the visit is left behind, unpicked');
    const redoUp = stripReturn();
    assert(redoUp && redoUp.dataset.mode === 'redo',
      'pre-completion: the empty slot still earns its Redo — ' +
      'the reliability contract is untouched');
    completeCount(dom);
    assert.equal(hostHelpers.ledgerTotal(dom), 2,
      'completed slot: win 2 counts');
    assert.equal(stripReturn(), null,
      'completed slot: the Redo is gone at win 2\u2019s party — ' +
      'the slot settled empty (the reported state)');
    assert(!next.hidden && !next.disabled,
      'completed slot: Continue still stands');
    /* Play continues normally: the next visit's pick
     * lands at its win. */
    next.click();
    pickCountExpected(dom);
    next.click();
    completeCount(dom);
    assert.equal(hostHelpers.sessionState(dom).patternPlay.icons.length, 1,
      'completed slot: the next exercise\u2019s pick lands at its win');
    assert.equal(stripReturn(), null,
      'completed slot: no return at win 3\u2019s party either');
    /* The Undo face closes too: a standing pick's
     * exercise completes, and its party offers no Undo. */
    next.click();
    pickCountExpected(dom);
    next.click();
    const undoUp = stripReturn();
    assert(undoUp && undoUp.dataset.mode === 'undo',
      'pre-completion: the standing pick earns its Undo');
    completeCount(dom);
    assert.equal(stripReturn(), null,
      'completed slot: the Undo is gone at the party — ' +
      'both faces close at completion');
    dom.window.close();
  }

  console.log('pattern-redo-reliability.test.cjs: all scenarios passed');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
