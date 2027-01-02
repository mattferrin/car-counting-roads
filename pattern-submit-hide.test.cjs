'use strict';
/* Pattern return hides at the submit (Matt, 2026-12-31).
 *
 * Playing Drop 1 (Super Mystery, addition), Matt submitted
 * his answer and could still SEE the pattern strip's return
 * button — "that undo button shouldn't be visible when I've
 * already submitted my answer; I can't click it anyway
 * successfully, and it's moving on to the celebration."
 * He confirmed the pre-submit route itself (Peek, and the
 * pattern Undo/Redo return) is good and must not change.
 *
 * The control is the strip's ONE return button (class
 * pattern-play-undo, surface 'strip'), wearing Redo when the
 * slot is unresolved with nothing stashed and Undo beside a
 * standing stash. It rendered off patternSlotSettled, which
 * was only set at the WIN PRESENTATION — so between a
 * completing submit and the presentation (the Super chest
 * beat, the answer flight, the auto-demo, the subject
 * pages' praise chains) the button stood visible but
 * already unusable. Hide, don't disable: the slot now
 * settles AT the submit, through the shared doors every
 * subject already funnels through —
 *   Solve twins: QuestPrediction.onCorrectGuess (a correct
 *     guess, Super included) and WinSequence
 *     .commitSolvedExercise (a solving move's commit), both
 *     calling the host's settlePatternSlot;
 *   Subject pages: SolveParty.celebrateCommitted's new
 *     onCommit dep, wired on Count/Word/Shapes to the Solve
 *     Pattern Host's noteCommitted, the same host door.
 * The win doors (presentWin / settleSharedWin) still count
 * and land the win; settlePatternSlot only closes the
 * return window and re-renders the surface.
 *
 * Pins: the reported case itself (Super, addition) with the
 * button gone in the SAME synchronous beat as the submit
 * click — before any celebration timing runs, which is what
 * distinguishes the submit door from the old presentation
 * door; the stash face on cancellation's ordinary guess;
 * the move-solved exercise; the two shared doors at unit
 * level; and the subject-page wiring. Pre-submit presence
 * is asserted in every page scenario: the return must still
 * stand, and work, until the submit. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const PP = require('./pattern-play.js');
const { seedQuest, installVirtualTime } =
  require('./quest-test-harness.cjs');
const { RANGES, startSession } =
  require('./test-helpers/pattern-rework-helpers.cjs');
const WinSequence = require('./win-sequence.js');

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };

let activeVt = null;
async function waitFor(predicate, label) {
  for (let i = 0; i < 12000; i++) {
    if (predicate()) return;
    await activeVt.advance(25);
  }
  assert.fail('did not reach expected state: ' + (label || ''));
}

/* The pattern-undo-return seeders, verbatim shapes: a
 * standing stash (Undo face) and an unresolved empty slot
 * (Redo face), over a given octopus·heart pattern. */
const OCTOPUS = 'worlds/octopus', HEART = 'celebrations/heart',
  FLAME = 'worlds/flame';
function seededSession(withStash) {
  const play = PP.createState();
  play.proposal = { core: [OCTOPUS, HEART], source: 'generated' };
  if (withStash) play.stash = FLAME;
  const session = startSession([], 0);
  session.patternPlay = JSON.parse(JSON.stringify(play));
  return session;
}

/* The pattern-rework boot, with the exercise mode as a
 * parameter so a committed Super exercise can be seeded. */
function boot(quest, opts) {
  const pathPrefix = '/test/';
  const dom = new JSDOM(read(quest + '-quest.html'), {
    url: 'https://example.org' + pathPrefix + quest + '-quest.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true });
  /* jsdom's scrollTo only reports Not implemented; the
   * quest framing calls it legitimately (the solve-pattern
   * harness precedent) — stub it, as a browser scrolls. */
  w.scrollTo = () => {};
  const vt = installVirtualTime(w); activeVt = vt;
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {},
    speak: u => queueMicrotask(() => u.onend && u.onend()) };
  w.HTMLElement.prototype.animate = function () {
    return { finished: Promise.resolve() };
  };
  w.__questProfile = 'default';
  seedQuest(w, { path: pathPrefix, quest, range: opts.range || RANGES.medium,
    independentAnswers: true, session: opts.session,
    active: { operation: quest, a: opts.problem.a, b: opts.problem.b,
      mode: opts.mode || 'normal' } });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(read(filename));
  }
  return { dom, w, d, vt, quest, close: () => dom.window.close() };
}

function stripButton(game) {
  return game.d.querySelector('#quest-pattern-strip .pattern-play-undo');
}
function enterGuess(game, answer) {
  const d = game.d;
  for (const digit of String(answer)) {
    d.querySelector('.keypad-key[data-digit="' + digit + '"]').click();
  }
  d.querySelector('.keypad-key[data-digit="ok"]').click();
}

(async () => {
  /* S1 — the reported case: Super Mystery, addition, the
   * Redo face standing. It is there before the submit
   * (Matt confirmed that route good), and it is GONE in the
   * same beat as the correct submit — while the chest beat
   * has not run and the phase is not yet complete, so only
   * the submit door can have removed it. */
  {
    const game = boot('addition', { mode: 'super',
      problem: { a: 12, b: 7 }, range: RANGES.easy,
      session: seededSession(false) });
    try {
      await waitFor(() => game.d.querySelector('#super-promise') &&
        !game.d.querySelector('#super-promise').hidden,
        'the Super promise screen');
      const redo = stripButton(game);
      ok(redo, 'S1: the strip return stands before the submit');
      eq(redo.dataset.mode, 'redo', 'S1: it is the Redo face');
      eq(redo.dataset.surface, 'strip', 'S1: it is the strip surface');
      game.d.querySelector('#super-promise-go').click();
      await waitFor(() => {
        const sheet = game.d.querySelector('#keypad-sheet');
        return sheet && (sheet.open || !sheet.hidden);
      }, 'the Super keypad opens');
      enterGuess(game, 19);
      eq(stripButton(game), null,
        'S1: no strip return in the DOM at the submit beat');
      ok(game.d.body.dataset.phase !== 'complete',
        'S1: the submit beat precedes the celebration ' +
        '(phase ' + game.d.body.dataset.phase + ') — the ' +
        'presentation door cannot be what removed it');
      await waitFor(() => game.d.body.dataset.phase === 'complete',
        'the Super exercise completes');
      eq(stripButton(game), null,
        'S1: still no strip return through the celebration');
    } finally { game.close(); }
  }

  /* S2 — the Undo face: cancellation, a standing stash, an
   * ordinary correct guess. Same submit-beat removal. */
  {
    const game = boot('cancellation', { mode: 'normal',
      problem: { a: 44, b: 27 }, session: seededSession(true) });
    try {
      await waitFor(() => stripButton(game), 'the strip Undo stands');
      eq(stripButton(game).dataset.mode, 'undo',
        'S2: the standing stash wears the Undo face');
      await waitFor(() => !game.d.querySelector('#i-know').disabled,
        'I know ready');
      game.d.querySelector('#i-know').click();
      enterGuess(game, 17);
      eq(stripButton(game), null,
        'S2: no strip return in the DOM at the submit beat');
      await waitFor(() => game.d.body.dataset.phase === 'complete',
        'the exercise completes');
      eq(stripButton(game), null,
        'S2: still no strip return through the celebration');
    } finally { game.close(); }
  }

  /* S3 — solved by moves (no guess at all): the commit
   * door removes the return, and the pattern step still
   * follows the win as it always has. */
  {
    const game = boot('addition', { mode: 'normal',
      problem: { a: 5, b: 5 }, range: RANGES.easy,
      session: seededSession(false) });
    try {
      await waitFor(() => stripButton(game), 'the strip Redo stands');
      const d = game.d;
      for (let i = 0; i < 60 && d.body.dataset.phase !== 'complete'; i++) {
        await waitFor(() =>
          d.querySelectorAll('.choice-btn:not(:disabled)').length ||
          d.body.dataset.phase === 'complete', 'a move is available');
        const available = [...d.querySelectorAll('.choice-btn:not(:disabled)')];
        if (available.length) available.at(-1).click();
      }
      eq(d.body.dataset.phase, 'complete', 'S3: solved by moves');
      eq(stripButton(game), null,
        'S3: no strip return once the solving move commits');
    } finally { game.close(); }
  }

  /* S4 — the empty shell (Matt's pentagon report,
   * 2027-01-01, root-caused by the Shapes build): a first
   * exercise whose pattern row is still EMPTY (no
   * proposal yet, no icons, no stash) — pre-submit the
   * strip carries the blank slot; at the correct submit
   * the slot settles, the strip state collapses to none,
   * and the shelf must then be CONTENT OR NOTHING. The
   * defect stood a visible empty cream strip for the
   * whole praise + chant window (~5.7s) because a
   * contentless pattern-active area was appended anyway
   * and the shelf's CSS guard keys on the area's
   * presence, not its content. Sampled at every beat
   * from the submit through the celebration: the strip
   * never carries a pattern area with an empty
   * sequence. */
  {
    const emptyRow = startSession([], 0);
    emptyRow.patternPlay = JSON.parse(JSON.stringify(PP.createState()));
    const game = boot('addition', { mode: 'normal',
      problem: { a: 12, b: 7 }, range: RANGES.easy,
      session: emptyRow });
    try {
      const stripSeq = () => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-sequence');
      await waitFor(() => stripSeq() && stripSeq().childElementCount > 0,
        'the strip carries the blank slot before the submit');
      await waitFor(() => !game.d.querySelector('#i-know').disabled,
        'I know ready');
      game.d.querySelector('#i-know').click();
      enterGuess(game, 19);
      for (let beat = 0; beat < 64; beat++) {
        const seq = stripSeq();
        ok(!seq || seq.childElementCount > 0,
          'S4: the strip is content or nothing at beat ' + beat +
          ' after the submit (phase ' +
          game.d.body.dataset.phase + ')');
        if (game.d.body.dataset.phase === 'complete' && beat > 24) break;
        await game.vt.advance(150);
      }
      await waitFor(() => game.d.body.dataset.phase === 'complete',
        'the exercise completes');
    } finally { game.close(); }
  }

  /* U1 — the commit door itself: WinSequence settles the
   * slot exactly when it commits, and only then. */
  {
    let settles = 0, commits = 0, committed = null;
    const ws = WinSequence.create({
      powerTen: () => ({ commitExercise: () => { commits++; return { id: 'w' }; },
        settlePatternSlot: () => { settles++; } }),
      exercise: () => ({ id: 'e', operation: 'addition' }),
      solution: () => ({ a: 5, b: 5 }),
      committedWin: () => committed,
      setCommittedWin: (win) => { committed = win; },
      prediction: () => null,
      stateShape: { isSolved: (st) => !!st.solved,
        answerOf: () => 10, remainingOf: () => 0 }
    });
    ws.commitSolvedExercise({ solved: false });
    eq(commits, 0, 'U1: an unsolved state commits nothing');
    eq(settles, 0, 'U1: an unsolved state settles nothing');
    ws.commitSolvedExercise({ solved: true });
    eq(commits, 1, 'U1: the solved state commits once');
    eq(settles, 1, 'U1: the commit settles the pattern slot');
    ws.commitSolvedExercise({ solved: true });
    eq(settles, 1, 'U1: an already-committed win settles nothing more');
    /* A host without the door (an older double) must not
     * break the commit. */
    const bare = WinSequence.create({
      powerTen: () => ({ commitExercise: () => ({ id: 'w' }) }),
      exercise: () => ({ id: 'e', operation: 'addition' }),
      solution: () => ({ a: 5, b: 5 }),
      committedWin: () => null, setCommittedWin: () => {},
      prediction: () => null,
      stateShape: { isSolved: () => true,
        answerOf: () => 10, remainingOf: () => 0 }
    });
    bare.commitSolvedExercise({});
    ok(true, 'U1: a powerTen without settlePatternSlot still commits');
  }

  /* U2 — the subject-page door: SolveParty fires onCommit
   * at the commit, BEFORE the praise chain — the praise
   * seconds are exactly the window Matt saw the button
   * through on the arithmetic pages. */
  {
    const dom = new JSDOM('<!doctype html><body></body>',
      { url: 'https://localhost/', runScripts: 'dangerously',
        pretendToBeVisual: true });
    const win = dom.window, doc = win.document;
    win.scrollTo = () => {};
    win.eval(read('theme-bundle-cars.js'));
    win.eval(read('theme-bundle-mermaids.js'));
    win.eval(read('theme-bundle-shared.js'));
    win.eval(read('theme-runtime.js'));
    win.eval(read('quest-celebration.js'));
    win.WordQuestCelebration = { create: () => ({
      present() {}, cancel() {}, cancelAudio() {}, scopeExercise() {}
    }) };
    win.eval(read('solve-party.js'));
    const order = [];
    const sp = win.SolveParty.create({
      banner: doc.createElement('div'), cheer: doc.createElement('div'),
      next: doc.createElement('button'),
      soundOn: () => false, stopSpeech: () => {},
      onCommit: () => { order.push('commit'); } });
    sp.celebrateCommitted({ exerciseId: 'u2',
      praise: (done) => { order.push('praise'); done(false); },
      present: () => { order.push('present'); } });
    eq(order[0], 'commit',
      'U2: onCommit fires at the commit, before praise/present');
    const plain = win.SolveParty.create({
      banner: doc.createElement('div'), cheer: doc.createElement('div'),
      next: doc.createElement('button'),
      soundOn: () => false, stopSpeech: () => {} });
    plain.celebrateCommitted({ exerciseId: 'u2b',
      praise: (done) => done(false), present: () => {} });
    ok(true, 'U2: a page without onCommit still celebrates');
    dom.window.close();
  }

  /* W — the wiring: the host door exists on the shared
   * host, and every subject page routes its committed
   * answers through it; the pattern host's own door
   * settles and re-renders at the submit. */
  {
    const host = read('solve-pattern-host.js');
    ok(host.includes('noteCommitted: function ()') &&
       host.includes('host.settlePatternSlot()'),
      'W: the Solve Pattern Host exposes noteCommitted over settlePatternSlot');
    for (const page of ['count-quest.js', 'word-quest.js', 'shape-quest.js']) {
      ok(read(page).includes(
        'onCommit: function () { if (patternHost) patternHost.noteCommitted(); }'),
        'W: ' + page + ' wires SolveParty onCommit to its pattern host');
    }
    const pot = read('power-of-ten.js');
    ok(/settlePatternSlot: function \(\) \{\s*patternSlotSettled = true;\s*renderPatternSurface\(\);/
      .test(pot),
      'W: settlePatternSlot settles the slot and re-renders the surface');
    ok(read('quest-prediction.js').includes('powerTen.settlePatternSlot()'),
      'W: the prediction submit door calls settlePatternSlot');
    ok(read('win-sequence.js').includes('powerTen.settlePatternSlot()'),
      'W: the commit door calls settlePatternSlot');
  }

  console.log('pattern-submit-hide: ' + checks + ' checks passed');
})().catch((err) => { console.error(err); process.exit(1); });
