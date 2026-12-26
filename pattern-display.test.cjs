'use strict';
/* Pattern Display (2026-12-25) — the final-wireframe
 * display scenarios of the Pattern Rework, at engine
 * level: the dashed preceding (given, own, and emerging
 * readings), the correct-pick ring and its lapse, the
 * deviation drop at landing, the Redo face geometry, the
 * stashed symbol flying as the win's +1 face, and a
 * pattern completion credited at an ordinary landing.
 * Split out of pattern-rework.test.cjs by cohesion in
 * PR #132; the shared drivers live in
 * test-helpers/pattern-rework-helpers.cjs. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const PP = require('./pattern-play.js');
const { startSession, boot, bootEntry, cycleRand,
  toEntryScreen, sessionOf, operands, solveByGuess,
  toPatternScreen, pickIcon, clickNext, dashedIcons,
  solidIcons, slotCount, tokenKinds, waitFor } =
  require('./test-helpers/pattern-rework-helpers.cjs');

(async () => {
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

  /* The device report (Matt, 2026-12-25 16:05, c61c064):
   * at the entry surface, continuing her OWN adopted
   * heart·gem pattern, the first pick — the phase-correct
   * heart — stood enlarged with NO green ring, while a
   * later cycle's given-pattern pick ringed. The ring
   * fact was gated to the given-pattern path; her own
   * unit never ringed. The ring now answers one question
   * on every surface: is the newest pick the phase-correct
   * continuation of the pattern behind it? */
  {
    const H = 'celebrations/heart', G = 'celebrations/gem';
    const session = startSession([], 0);
    const play = PP.createState();
    play.proposal = { core: [H, G], source: 'adapted' };
    play.path = 'own';
    play.icons = [H, G];
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = bootEntry('addition', { session });
    try {
      await toEntryScreen(game);
      pickIcon(game, H);
      await waitFor(() => game.d.querySelector('.pattern-play')
        .dataset.pickUsed === 'true', 'the entry pick landed');
      const pick = game.d.querySelector(
        '.pattern-play-sequence .pattern-play-token.pattern-play-newest');
      assert(pick && pick.dataset.icon === H &&
        pick.classList.contains('pattern-play-correct'),
        'first pick on the entry surface, continuing her own ' +
        'pattern: the green ring is present');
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
    play.proposal = { core: ['celebrations/star', 'celebrations/heart',
        'celebrations/gem'],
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
        'dashed:celebrations/gem',
        'dashed:celebrations/star', 'dashed:celebrations/heart',
        'dashed:celebrations/gem',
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
   * seeded row holds the star of her first repetition of
   * star,heart, and the stash is the heart that completes
   * the repetition — completing the ordinary exercise lands
   * it, and the completion is assessed and credited at the
   * landing. */
  {
    const session = startSession([], 0);
    const play = PP.createState();
    play.proposal = { core: ['celebrations/star', 'celebrations/heart'],
      source: 'generated' };
    play.icons = ['celebrations/star'];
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

  /* One preceding for the same state, on BOTH surfaces
   * (Matt, 2026-12-25 19:36, device report on 4220294):
   * her own emerging rocket·flame·car — rocket and flame
   * landed, the car stashed at the pattern step — read as
   * the whole unit on the step but only the pair
   * rocket·flame on the exercise strip, because the
   * strip's reading dropped the stashed element from the
   * sequence. PP.preceding is the one computation and it
   * reads the displayed sequence (placements plus the
   * standing stash); the strip differs from the step only
   * by its ruled extra, the pending circle. */
  {
    const R = 'worlds/rocket', F = 'worlds/flame', C = 'worlds/car';
    const play = PP.createState();
    play.exploring = true; play.deviationRun = 2;
    play.icons = [R, F];
    const session = startSession([], 0);
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = boot('addition', { session });
    try {
      await solveByGuess(game);
      await toPatternScreen(game);
      pickIcon(game, C);
      await waitFor(() => game.d.querySelector('.pattern-play')
        .dataset.pickUsed === 'true', 'the car is stashed');
      assert.deepEqual(dashedIcons(game), [R, F, C],
        'pattern step: the whole unit she formed precedes, dashed');
      assert.deepEqual(tokenKinds(game), [
        'dashed:' + R, 'dashed:' + F, 'dashed:' + C,
        'solid:' + R, 'solid:' + F, 'solid:' + C],
        'pattern step: her placements and the stashed car ' +
        'stand solid after the preceding');
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'the exercise started');
      await waitFor(() => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        'the pending circle rides the strip');
      assert.deepEqual(
        dashedIcons(game, '#quest-pattern-strip .pattern-play-sequence'),
        [R, F, C],
        'strip: the SAME preceding as the pattern step — all ' +
        'three, not the pair the stash was dropped from');
      assert.deepEqual(
        solidIcons(game, '#quest-pattern-strip .pattern-play-sequence'),
        [R, F], 'strip: only the landed icons stand solid');
      assert.equal(game.d.querySelector('#quest-pattern-strip .pattern-play')
        .dataset.stash, C,
        'strip: the car rides in the pending circle');
    } finally { game.close(); }
  }

  /* The same consistency mid-repetition (AB): one star
   * landed, the heart stashed. The displayed pair precedes
   * on the step AND on the strip — before the unification
   * the strip showed no preceding at all, because its
   * reading saw only the lone landed star. */
  {
    const S = 'celebrations/star', H = 'celebrations/heart';
    const play = PP.createState();
    play.exploring = true; play.deviationRun = 2;
    play.icons = [S];
    const session = startSession([], 0);
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = boot('addition', { session });
    try {
      await solveByGuess(game);
      await toPatternScreen(game);
      pickIcon(game, H);
      await waitFor(() => game.d.querySelector('.pattern-play')
        .dataset.pickUsed === 'true', 'the heart is stashed');
      assert.deepEqual(dashedIcons(game), [S, H],
        'pattern step: the displayed pair precedes, dashed');
      assert.deepEqual(tokenKinds(game), [
        'dashed:' + S, 'dashed:' + H, 'solid:' + S, 'solid:' + H],
        'pattern step: the landed star and the stashed ' +
        'heart stand solid after the preceding');
      clickNext(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'the exercise started');
      await waitFor(() => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        'the pending circle rides the strip');
      assert.deepEqual(
        dashedIcons(game, '#quest-pattern-strip .pattern-play-sequence'),
        [S, H],
        'strip: the SAME preceding as the pattern step — ' +
        'the pair, not nothing');
      assert.deepEqual(
        solidIcons(game, '#quest-pattern-strip .pattern-play-sequence'),
        [S], 'strip: only the landed star stands solid');
      assert.equal(game.d.querySelector('#quest-pattern-strip .pattern-play')
        .dataset.stash, H,
        'strip: the heart rides in the pending circle');
    } finally { game.close(); }
  }

  console.log('Pattern Display integration passed: the ' +
    'dashed preceding (deviation, correct-pick ring and ' +
    'its lapse, own unit, exploring readings), the ' +
    'deviation drop at landing, the Redo face geometry, ' +
    'the stashed symbol flying as the win\'s +1 face, ' +
    'a pattern completion credited at an ordinary landing, ' +
    'and one preceding for the same state on the pattern ' +
    'step and the exercise strip alike.');
})().catch(error => { console.error(error); process.exit(1); });
