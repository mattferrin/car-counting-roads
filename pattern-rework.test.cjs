'use strict';
/* Pattern Rework (2026-12-25) — engine-level integration
 * for the parts the model suites cannot see: the seasonal
 * palette row, every-time appearance across parent
 * configurations, regrouping through the stash, pattern
 * completion credited on the pattern screen, the Redo
 * button (pattern screen only — the exercise strip
 * carries no in-place controls, Matt 2026-12-25 15:43;
 * its single navigate-back Undo arrived 2026-12-27 and
 * is pinned in pattern-undo-return.test.cjs), choosing again
 * after Undo, and the entry-visit regressions from the
 * device report.
 * The final-wireframe display scenarios live in
 * pattern-display.test.cjs (split by cohesion in PR #132);
 * the shared drivers live in
 * test-helpers/pattern-rework-helpers.cjs. */
const assert = require('node:assert/strict');
const PP = require('./pattern-play.js');
const { RANGES, startSession, boot, bootEntry, cycleRand,
  toEntryScreen, sessionOf, shelf, solveByGuess,
  solveByMoves, toPatternScreen, pickIcon, clickNext,
  dashedIcons, solidIcons, slotCount, waitFor } =
  require('./test-helpers/pattern-rework-helpers.cjs');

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

  /* Completion on the pattern screen: following the proposed
   * pattern for one full repetition completes it — the
   * displayed pattern (the given unit twice ahead of her
   * picks, plus the repetition she placed) is whole at three
   * repetitions (Matt's credit rule; device reports
   * 2026-12-25: this exact play produced no completion, and
   * so no celebration, under the earlier three-own-
   * repetitions bar). There is no banner row in the final
   * wireframe — the celebration lives at the completing win
   * itself (pattern-celebration.test.cjs) — so completion is
   * pinned here at the model state, and the pattern screen
   * must NOT grow any celebration element. The Undo button
   * is present but hidden (space reserved) while no pick
   * stands this visit. */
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
       * the following exercise completes, so the completion
       * for one full repetition of the unit is credited at
       * the landing — one exercise after the last pick of
       * the repetition was chosen. */
      let completed = false;
      for (let visit = 0; visit <= core.length && !completed; visit++) {
        completed =
          sessionOf(game).patternPlay.completedCycles > 0;
        if (completed) break;
        const next = game.d.querySelector('.pattern-play').dataset.expectedNext;
        pickIcon(game, next);
        assert.equal(
          sessionOf(game).patternPlay.completedCycles, 0,
          'the pick alone completes nothing — it is only stashed');
        clickNext(game);
        await waitFor(() => game.d.body.dataset.phase !== 'complete',
          'next problem started');
        await solveByGuess(game);
        await toPatternScreen(game);
      }
      assert(completed,
        'first full repetition of the proposal completes it ' +
        'when its last icon lands');
      assert.equal(game.d.querySelector('.pattern-play-celebration'),
        null, 'no celebration banner row exists in the display');
    } finally { game.close(); }
  }

  /* The Redo button (final wireframe + stash): while a
   * redo is pending, the ONE button under the pattern
   * becomes the up-arrow with the undone icon composited
   * on it, labelled Redo — at the pattern step only. The
   * slot the icon left stands as a blank circle; no ghost
   * sits in the row. Under the stash, the button's first
   * job is the stash itself: Undo at the pattern step sets
   * the chosen symbol aside (Redo-arrow with THAT symbol).
   * Mid-exercise there is NO button at all (Matt,
   * 2026-12-25 15:43): the strip is display-only, the
   * stash cannot be cancelled there, and it lands when
   * its exercise completes. */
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
       * at the end of the strip's row (the pending state).
       * The strip carries no control row and no in-place
       * editing (Matt, 2026-12-25 15:43) — but since
       * 2026-12-27 it carries the ONE fat-finger control:
       * the same Undo button as the pattern step, to the
       * right of the stash circle, whose only action is to
       * go back to the pattern step (see
       * pattern-undo-return.test.cjs). The stash itself
       * still cannot be cancelled mid-exercise: it stands,
       * committed, until its exercise completes or the
       * child takes the trip back. */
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
      const stripUndo = game.d.querySelector(
        '#quest-pattern-strip .pattern-play-undo');
      assert(stripUndo && stripUndo.dataset.surface === 'strip' &&
        stripUndo.dataset.mode === 'undo',
        'the strip Undo rides the exercise page, in Undo mode');
      assert.equal(stripUndo.parentElement,
        game.d.querySelector('#quest-pattern-strip .pattern-play-sequence'),
        'the strip Undo sits in the pattern row itself');
      assert.equal(pending.compareDocumentPosition(stripUndo) &
        game.d.defaultView.Node.DOCUMENT_POSITION_FOLLOWING,
        game.d.defaultView.Node.DOCUMENT_POSITION_FOLLOWING,
        'the strip Undo sits to the right of the stash circle');
      assert.equal(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-controls'), null,
        'no control row on the exercise page — the palette ' +
        'and the Redo live only at the pattern step');
      assert.equal(sessionOf(game).patternPlay.stash, core[0],
        'the stash stands, committed, mid-exercise');
      assert.equal(sessionOf(game).patternPlay.stashHeld, null,
        'nothing is held — the stash was not cancelled');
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
   * from the landed pattern is still held during an
   * exercise — its blank circle stands at the end of the
   * strip's row, display-only — but there is NO Redo arrow
   * beneath it any more (Matt, 2026-12-25 15:43): the
   * put-back waits for the next pattern step, and the
   * landed row is untouched mid-exercise. */
  {
    const play = PP.createState();
    play.proposal = { core: ['celebrations/star', 'celebrations/heart',
        'celebrations/gem'],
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
      assert.equal(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-undo'), null,
        'no Redo button on the exercise page');
      assert.equal(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-controls'), null,
        'no control row on the exercise page');
      assert.equal(slotCount(game,
        '#quest-pattern-strip .pattern-play-sequence'), 1,
        'the blank circle stands on the strip too');
      assert.deepEqual(sessionOf(game).patternPlay.icons,
        ['celebrations/star'],
        'the landed icon is NOT restored mid-exercise');
      assert.equal(sessionOf(game).patternPlay.redoIcon,
        'celebrations/heart',
        'the redo stays held for the next pattern step');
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
    play.level = 1;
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


  console.log('Pattern Rework integration passed: seasonal ' +
    'row, every-time appearance (small range, independent ' +
    'off), regroup-through-stash, completion credited at ' +
    'landing with no banner row, hidden-until-pick Undo, ' +
    'the Redo button (screen and strip, stash cancel/restore, ' +
    'landed redo), choosing again after Undo, and the ' +
    'entry-visit palette regression (fresh entry, legacy ' +
    'entry visit key, redo-pending arrival).');
})().catch(error => { console.error(error); process.exit(1); });
