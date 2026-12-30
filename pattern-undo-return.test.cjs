'use strict';
/* Pattern Strip Return (2026-12-27; made symmetric
 * 2026-12-30) — the escape from the exercise page back
 * to the pattern visit. A kid who mis-taps a pattern
 * pick sees it standing in its circle on the exercise
 * page (the stash) and cannot fix it there — the strip's
 * edits were removed on 2026-12-25 because in-place
 * editing mid-exercise was unstable. The return visit is
 * the narrow amendment: the strip carries ONE control,
 * the pattern step's own return button, immediately to
 * the right of the slot's circle. It never edits in
 * place — it re-opens the pattern visit for the SAME
 * exercise, so the pattern page is exactly as it was on
 * the first visit (blank circle, whole palette live).
 * Proceeding resumes the same active exercise through
 * the existing required-exercise resume: same problem,
 * same journey identity, no win counted, nothing landed,
 * no scheduler advance from the round trip.
 *
 * The return is SYMMETRIC (Matt, 2026-12-30, superseding
 * the 2026-12-26 ruling that the no-stash case shows no
 * button): while a stash stands the button is the Undo
 * face — it sets the stash aside, and the visit's own
 * button wears Redo carrying the set-aside piece. While
 * NO stash stands — she continued past the visit without
 * picking, the circle empty — the same seat carries the
 * Redo face, and the visit opens with nothing held so
 * she can MAKE the pick; an accidental Continue costs no
 * more than a made pick costs. One gates function serves
 * both faces, so wherever one is excluded (Power
 * challenge, inverse pair, presentation/review, a piece
 * held) the other is too. These scenarios pin both
 * loops on both twin quests, the held-state exclusions,
 * and the gate parity. A final block pins the buttons'
 * hit-testing through the real CSS cascade: the jsdom
 * clicks above bypass pointer-events, which is how the
 * strip's inherited `pointer-events: none` shipped dead
 * on device (af4d4a5) with every scenario green. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const PP = require('./pattern-play.js');
const { RANGES, startSession, boot, bootEntry, toEntryScreen,
  sessionOf, shelf, solveByGuess, toPatternScreen, pickIcon,
  clickNext, dashedIcons, slotCount, waitFor } =
  require('./test-helpers/pattern-rework-helpers.cjs');

const OCTOPUS = 'worlds/octopus', HEART = 'celebrations/heart',
  FLAME = 'worlds/flame', STAR = 'celebrations/star';

/* A mid-exercise session in the screenshot's shape: the
 * given octopus·heart pattern stands, and the flame —
 * the fat-fingered pick — is the standing stash for the
 * exercise in progress. */
function fatFingerSession() {
  const play = PP.createState();
  play.proposal = { core: [OCTOPUS, HEART], source: 'generated' };
  play.stash = FLAME;
  const session = startSession([], 0);
  session.patternPlay = JSON.parse(JSON.stringify(play));
  return session;
}
/* A mid-exercise session whose pattern visit was left
 * without a pick: the proposal stands, nothing has
 * landed, nothing is stashed or held — the slot is
 * unresolved and its circle stands empty. */
function emptySlotSession() {
  const play = PP.createState();
  play.proposal = { core: [OCTOPUS, HEART], source: 'generated' };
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

(async () => {
  /* Addition, the screenshot itself (5 + 5): the full
   * round trip — strip Undo, Redo put-back, Undo again,
   * a different pick, Next back to the same problem, and
   * the corrected pick landing exactly once at the win. */
  {
    const game = boot('addition', { range: RANGES.easy,
      session: fatFingerSession(), problem: { a: 5, b: 5 } });
    try {
      await waitFor(() => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        'the pending stash rides the strip');
      const pending = game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending');
      assert(pending.querySelector('.pattern-play-pending-icon'),
        'the stashed symbol sits inside the strip circle');
      assert.equal(sessionOf(game).patternPlay.stash, FLAME,
        'the flame is the standing stash');
      assert.deepEqual(
        dashedIcons(game, '#quest-pattern-strip .pattern-play-sequence'),
        [OCTOPUS, HEART, OCTOPUS, HEART],
        'the given pattern precedes on the strip, twice, intact');
      const undo = stripUndo(game);
      assert(undo, 'the strip carries the Undo button');
      assert.equal(undo.dataset.surface, 'strip',
        'the strip button is marked as the strip surface');
      assert.equal(undo.dataset.mode, 'undo',
        'the strip button is in Undo mode — never Redo');
      assert(undo.classList.contains('pattern-play-undo'),
        'the strip button is the pattern step button (same class)');
      assert.equal(undo.querySelector('.pattern-play-undo-label')
        .textContent, 'Undo', 'the strip button says Undo');
      assert.equal(undo.parentElement, game.d.querySelector(
        '#quest-pattern-strip .pattern-play-sequence'),
        'the strip button sits in the pattern row itself');
      assert.equal(pending.compareDocumentPosition(undo) &
        game.d.defaultView.Node.DOCUMENT_POSITION_FOLLOWING,
        game.d.defaultView.Node.DOCUMENT_POSITION_FOLLOWING,
        'the strip Undo sits to the right of the stash circle');
      assert.equal(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-controls'), null,
        'still no control row on the exercise page');
      const activeBefore = activeOf(game);
      assert(activeBefore && activeBefore.a === 5 && activeBefore.b === 5,
        'the 5 + 5 exercise is the journey active exercise');

      /* Tap: back one page, to the pattern visit as it
       * first appeared after the pick. */
      undo.click();
      await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
        game.d.querySelector('.pattern-play-choice'),
        'the return visit opens with its palette');
      let play = sessionOf(game).patternPlay;
      assert.equal(play.stash, null, 'the stash is set aside');
      assert.equal(play.stashHeld, FLAME,
        'the flame is held for the Redo arrow');
      assert.deepEqual(play.icons, [], 'nothing has landed');
      const redoBtn = game.d.querySelector('.pattern-play-undo');
      assert.equal(redoBtn.dataset.mode, 'redo',
        'the visit button is the Redo arrow, as on a first visit');
      assert.equal(redoBtn.querySelector('.pattern-play-undo-label')
        .textContent, 'Redo', 'the visit button says Redo');
      assert(redoBtn.querySelector('.pattern-play-redo-icon'),
        'the Redo arrow carries the flame on it');
      const choices = [...game.d.querySelectorAll('.pattern-play-choice')];
      assert.equal(choices.length, PP.PALETTE.length,
        'the whole palette is offered again');
      assert(choices.every(b => !b.disabled),
        'every palette option is live again');
      assert.equal(sessionOf(game).wins, 0,
        'the round trip has counted no win');
      assert.equal(sessionOf(game).collection.length, 0,
        'the counter is untouched by going back');

      /* Redo: the flame stands again, the palette hides —
       * the visit is back to its post-pick state. */
      redoBtn.click();
      play = sessionOf(game).patternPlay;
      assert.equal(play.stash, FLAME, 'Redo restores the flame');
      assert.equal(play.stashHeld, null, 'nothing stays held');
      assert.equal(game.d.querySelector('.pattern-play-choice'), null,
        'the palette hides again behind the restored stash');
      assert.equal(game.d.querySelector('.pattern-play-undo')
        .dataset.mode, 'undo', 'the button is Undo again');

      /* Undo once more at the step, then pick differently:
       * the held flame is discarded, the star stands. */
      game.d.querySelector('.pattern-play-undo').click();
      assert.equal(sessionOf(game).patternPlay.stashHeld, FLAME,
        'the flame is held again after the step Undo');
      pickIcon(game, STAR);
      play = sessionOf(game).patternPlay;
      assert.equal(play.stash, STAR, 'the star is the new stash');
      assert.equal(play.stashHeld, null,
        'picking differently discards the held flame for good');

      /* Next: the SAME 5 + 5 resumes — same journey
       * identity, no new problem drawn, nothing counted. */
      clickNext(game);
      await waitFor(() => !game.d.body.classList.contains('pattern-entry'),
        'the exercise surface is back');
      assert.deepEqual(
        [Number(game.d.querySelector('#eq-a').textContent),
         Number(game.d.querySelector('#eq-b').textContent)],
        [5, 5], 'the same problem is re-presented');
      const activeAfter = activeOf(game);
      assert.equal(activeAfter.id, activeBefore.id,
        'the resumed exercise is the same journey exercise');
      assert.equal(sessionOf(game).wins, 0, 'still no win counted');
      assert.equal(sessionOf(game).collection.length, 0,
        'the counter is still untouched');
      assert.deepEqual(sessionOf(game).patternPlay.icons, [],
        'nothing landed during the round trip');
      assert.equal(sessionOf(game).patternPlay.stash, STAR,
        'the corrected pick stands for the resumed exercise');
      await waitFor(() => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        'the corrected stash rides the strip');
      assert(stripUndo(game), 'the strip Undo is offered again');

      /* Completing the resumed exercise lands the star,
       * once: one win, one prize, one landed icon. */
      await solveByGuess(game);
      await toPatternScreen(game);
      assert.deepEqual(sessionOf(game).patternPlay.icons, [STAR],
        'the corrected pick landed at the win');
      assert.equal(sessionOf(game).wins, 1, 'the win counted once');
      assert.equal(sessionOf(game).collection.length, 1,
        'one prize for the one win');
    } finally { game.close(); }
  }

  /* Cancellation: the same loop in the twin — strip
   * Undo, Redo, Next back to the same 13 − 5, then the
   * flame lands at its win. */
  {
    const game = boot('cancellation', { range: RANGES.easy,
      session: fatFingerSession(), problem: { a: 13, b: 5 } });
    try {
      await waitFor(() => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        'the pending stash rides the strip');
      const undo = stripUndo(game);
      assert(undo && undo.dataset.mode === 'undo',
        'the twin strip carries the Undo button');
      const activeBefore = activeOf(game);
      undo.click();
      await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
        game.d.querySelector('.pattern-play-choice'),
        'the return visit opens');
      assert.equal(sessionOf(game).patternPlay.stashHeld, FLAME,
        'the flame is held for Redo');
      game.d.querySelector('.pattern-play-undo').click();
      assert.equal(sessionOf(game).patternPlay.stash, FLAME,
        'Redo restores the flame');
      clickNext(game);
      await waitFor(() => !game.d.body.classList.contains('pattern-entry'),
        'the exercise surface is back');
      assert.deepEqual(
        [Number(game.d.querySelector('#eq-a').textContent),
         Number(game.d.querySelector('#eq-b').textContent)],
        [13, 5], 'the same problem is re-presented');
      assert.equal(activeOf(game).id, activeBefore.id,
        'the resumed exercise is the same journey exercise');
      assert.equal(sessionOf(game).wins, 0, 'no win counted');
      await solveByGuess(game);
      await toPatternScreen(game);
      assert.deepEqual(sessionOf(game).patternPlay.icons, [FLAME],
        'the restored flame landed at the win');
      assert.equal(sessionOf(game).wins, 1, 'the win counted once');
    } finally { game.close(); }
  }

  /* The empty slot (Matt, 2026-12-30): no stash stands —
   * she continued past this exercise's pattern visit
   * without picking — so the SAME seat carries the Redo
   * face, and tapping it re-opens the visit with nothing
   * held, exactly as the first visit opened. The full
   * loop on addition: strip Redo, make the pick, Next
   * back to the same problem, the pick landing exactly
   * once at the win. (This block replaces the 2026-12-26
   * pin "no standing stash: no strip Undo" — the empty
   * slot with NO button is now the failure it guards
   * against.) */
  {
    const game = boot('addition', { range: RANGES.easy,
      session: emptySlotSession(), problem: { a: 5, b: 5 } });
    try {
      await waitFor(() => stripUndo(game),
        'the strip carries the return for the empty slot');
      const strip = game.d.querySelector('#quest-pattern-strip');
      assert.equal(strip.hidden, false,
        'the strip stands for the unresolved slot');
      assert.equal(slotCount(game,
        '#quest-pattern-strip .pattern-play-sequence'), 1,
        'the empty circle stands on the strip');
      assert.equal(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'), null,
        'no pending piece rides the empty circle');
      assert.deepEqual(
        dashedIcons(game, '#quest-pattern-strip .pattern-play-sequence'),
        [OCTOPUS, HEART, OCTOPUS, HEART],
        'the given pattern precedes on the strip, twice, intact');
      const redo = stripUndo(game);
      assert.equal(redo.dataset.surface, 'strip',
        'the Redo button is marked as the strip surface');
      assert.equal(redo.dataset.mode, 'redo',
        'the empty slot\u2019s button is in Redo mode — never Undo');
      assert(redo.classList.contains('pattern-play-undo'),
        'the Redo button is the pattern return button (same class)');
      assert.equal(redo.querySelector('.pattern-play-undo-label')
        .textContent, 'Redo', 'the empty slot\u2019s button says Redo');
      assert.equal(redo.getAttribute('aria-label'),
        'Redo: go back and choose the pattern piece for this exercise',
        'its name says plainly that it makes the pattern pick');
      assert(redo.querySelector('.pattern-play-redo-face'),
        'the Redo face is the up-arrow');
      assert.equal(redo.querySelector('.pattern-play-redo-icon'), null,
        'no held piece is composited on the arrow — there is none');
      assert.equal(redo.querySelector('.pattern-play-mitten'), null,
        'the Undo mitten does not ride the Redo face');
      const slot = game.d.querySelector(
        '#quest-pattern-strip .pattern-play-slot');
      assert.equal(slot.compareDocumentPosition(redo) &
        game.d.defaultView.Node.DOCUMENT_POSITION_FOLLOWING,
        game.d.defaultView.Node.DOCUMENT_POSITION_FOLLOWING,
        'the strip Redo sits to the right of the empty circle');
      assert.equal(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-controls'), null,
        'still no control row on the exercise page');
      const activeBefore = activeOf(game);
      assert(activeBefore && activeBefore.a === 5 && activeBefore.b === 5,
        'the 5 + 5 exercise is the journey active exercise');

      /* Tap: back one page, to the pattern visit as it
       * first appeared — nothing held, because no pick
       * was ever made to set aside. */
      redo.click();
      await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
        game.d.querySelector('.pattern-play-choice'),
        'the return visit opens with its palette');
      let play = sessionOf(game).patternPlay;
      assert.equal(play.stash, null, 'no stash stands');
      assert.equal(play.stashHeld, null,
        'nothing is held — this is a first visit, not a put-back');
      assert.equal(play.redoIcon, null, 'no redo is held either');
      assert.deepEqual(play.icons, [], 'nothing has landed');
      const stepBtn = game.d.querySelector('.pattern-play-undo');
      assert.equal(stepBtn.style.visibility, 'hidden',
        'the visit\u2019s own button hides — there is nothing to undo yet');
      assert.equal(stepBtn.disabled, true,
        'the visit\u2019s own button is inert until a pick');
      const choices = [...game.d.querySelectorAll('.pattern-play-choice')];
      assert.equal(choices.length, PP.PALETTE.length,
        'the whole palette is offered');
      assert(choices.every(b => !b.disabled),
        'every palette option is live');
      assert.equal(sessionOf(game).wins, 0,
        'the round trip has counted no win');
      assert.equal(sessionOf(game).collection.length, 0,
        'the counter is untouched by going back');

      /* Make the pick the first visit never made. */
      pickIcon(game, STAR);
      play = sessionOf(game).patternPlay;
      assert.equal(play.stash, STAR, 'the star is the new stash');
      assert.equal(play.stashHeld, null, 'nothing was held to discard');

      /* Next: the SAME 5 + 5 resumes — and the strip now
       * shows the OTHER face of the return, the Undo,
       * because a stash stands. The two faces are one
       * button in one seat, never both at once. */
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
      assert.deepEqual(sessionOf(game).patternPlay.icons, [],
        'nothing landed during the round trip');
      await waitFor(() => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        'the made pick rides the strip');
      const undoNow = stripUndo(game);
      assert(undoNow && undoNow.dataset.mode === 'undo',
        'with the pick made, the seat carries the Undo face');

      /* Completing the resumed exercise lands the star,
       * once: one win, one prize, one landed icon. */
      await solveByGuess(game);
      await toPatternScreen(game);
      assert.deepEqual(sessionOf(game).patternPlay.icons, [STAR],
        'the made pick landed at the win');
      assert.equal(sessionOf(game).wins, 1, 'the win counted once');
      assert.equal(sessionOf(game).collection.length, 1,
        'one prize for the one win');
    } finally { game.close(); }
  }

  /* Cancellation: the empty-slot loop in the twin —
   * strip Redo, make the pick, Next back to the same
   * 13 − 5, then the pick lands at its win. */
  {
    const game = boot('cancellation', { range: RANGES.easy,
      session: emptySlotSession(), problem: { a: 13, b: 5 } });
    try {
      await waitFor(() => stripUndo(game),
        'the twin strip carries the return for the empty slot');
      const redo = stripUndo(game);
      assert(redo && redo.dataset.mode === 'redo',
        'the twin strip carries the Redo button for the empty slot');
      const activeBefore = activeOf(game);
      redo.click();
      await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
        game.d.querySelector('.pattern-play-choice'),
        'the return visit opens');
      assert.equal(sessionOf(game).patternPlay.stashHeld, null,
        'nothing is held on the twin either');
      pickIcon(game, FLAME);
      assert.equal(sessionOf(game).patternPlay.stash, FLAME,
        'the flame is the made pick');
      clickNext(game);
      await waitFor(() => !game.d.body.classList.contains('pattern-entry'),
        'the exercise surface is back');
      assert.deepEqual(
        [Number(game.d.querySelector('#eq-a').textContent),
         Number(game.d.querySelector('#eq-b').textContent)],
        [13, 5], 'the same problem is re-presented');
      assert.equal(activeOf(game).id, activeBefore.id,
        'the resumed exercise is the same journey exercise');
      assert.equal(sessionOf(game).wins, 0, 'no win counted');
      await solveByGuess(game);
      await toPatternScreen(game);
      assert.deepEqual(sessionOf(game).patternPlay.icons, [FLAME],
        'the made pick landed at the win');
      assert.equal(sessionOf(game).wins, 1, 'the win counted once');
    } finally { game.close(); }
  }

  /* A held piece earns NO strip button of either face:
   * the slot is not unresolved, it is spoken for — the
   * put-back waits for the next pattern step, exactly as
   * it did before the return went symmetric. Two held
   * shapes: the cancelled stash (she picked at the entry
   * visit, undid it there, and proceeded) and the landed
   * redo. Redo showing in either state fails here. */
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
      assert.equal(stripUndo(game), null,
        'a held stash earns no strip button — neither face');
      assert.equal(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'), null,
        'the held circle stands blank');
      assert.equal(sessionOf(game).patternPlay.stashHeld, STAR,
        'the stash stays held for the next pattern step');
    } finally { game.close(); }
  }
  {
    const play = PP.createState();
    play.proposal = { core: [STAR, HEART, 'celebrations/gem'],
      source: 'generated' };
    PP.place(play, STAR, () => 0.42, 'held:1');
    PP.place(play, HEART, () => 0.42, 'held:2');
    PP.undo(play);
    assert.equal(play.redoIcon, HEART, 'the seed holds a landed redo');
    const session = startSession([], 0);
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = boot('addition', { session });
    try {
      assert.equal(stripUndo(game), null,
        'a held redo alone earns no strip button — neither face');
      assert.equal(sessionOf(game).patternPlay.redoIcon, HEART,
        'the redo stays held for the next pattern step');
      assert.deepEqual(sessionOf(game).patternPlay.icons, [STAR],
        'the landed row is untouched');
    } finally { game.close(); }
  }

  /* Gate parity (Matt, 2026-12-30: wherever Undo is
   * excluded, Redo is excluded): both faces' availability
   * is decided by the ONE gates function, and the journey
   * branch of those gates carries the declared exclusions
   * — no return inside an inverse pair, none while a Power
   * challenge owns the screen, none while a presentation
   * or a review is pending. This pin is construction-level
   * on purpose: those states live inside the Power module
   * and the journey record's inverse flag, which the
   * harness cannot seed from outside (the same reason the
   * Undo's own exclusions were never behaviourally seeded),
   * so the guarantee is that there is exactly one place
   * the gates are written and both faces read it — a
   * second, diverging gates copy fails here. The
   * behaviourally reachable exclusions (a piece held, a
   * visit already open) are pinned by the blocks above. */
  {
    const src = fs.readFileSync(path.join(__dirname, 'power-of-ten.js'),
      'utf8');
    const bodyOf = (name) => {
      const m = new RegExp('function ' + name + '\\(\\) \\{([\\s\\S]*?)' +
        '\\n    \\}').exec(src);
      assert(m, name + ' exists in power-of-ten.js');
      return m[1];
    };
    const gates = bodyOf('patternReturnGatesOpen');
    assert(gates.includes('patternJourneyReturnable()'),
      'the gates read the journey branch');
    assert(gates.includes('hooks.hostPatternReturnAvailable'),
      'the gates read the host branch');
    const journey = bodyOf('patternJourneyReturnable');
    for (const exclusion of ['active.inverse', 'InverseQuest',
        '!challenge', 'journey.presentation', 'reviewPending()']) {
      assert(journey.includes(exclusion),
        'the journey gates exclude: ' + exclusion);
    }
    assert(bodyOf('patternReturnVisitAvailable')
        .includes('patternReturnGatesOpen()'),
      'the Undo face reads the one gates function');
    assert(bodyOf('patternRedoReturnAvailable')
        .includes('patternReturnGatesOpen()'),
      'the Redo face reads the SAME gates function — parity by construction');
    assert(bodyOf('patternRedoReturnAvailable').includes('!play.stash') &&
      bodyOf('patternRedoReturnAvailable').includes('!play.stashHeld') &&
      bodyOf('patternRedoReturnAvailable').includes('!play.redoIcon'),
      'the Redo face requires the slot genuinely unresolved: ' +
      'no stash, nothing held');
  }

  /* ---- Hit-testing pin: the strip return must actually
   * TAKE taps — BOTH faces (Matt's device verdict,
   * 2026-12-27 04:58, build af4d4a5: the button rendered,
   * looked live, and did nothing). The scenarios above
   * click the button in jsdom, which dispatches straight
   * to the element and bypasses CSS hit-testing — so they
   * all passed while the strip's old display-only rule,
   *   .pattern-strip { pointer-events: none }
   * (from when the strip carried no controls, 2026-12-25),
   * inherited down through the shelf to the button and every
   * real tap fell through it. This block applies each page's
   * own linked sheets, in link order, to the booted DOM and
   * reads the RESOLVED pointer-events of the real rendered
   * elements: the strip stays none, its display-only
   * sequence stays none, and the return button — alone —
   * resolves auto. (Holiday pack sheets, appended at runtime
   * when a season is live, declare no pointer-events for
   * these elements.) Verified both directions: on the
   * pre-fix tree the button resolves none here while every
   * scenario above still passes. */
  for (const quest of ['addition', 'cancellation']) {
    const game = boot(quest, { range: RANGES.easy,
      session: fatFingerSession(),
      problem: quest === 'addition' ? { a: 5, b: 5 } : { a: 13, b: 5 } });
    try {
      await waitFor(() => game.d.querySelector(
        '#quest-pattern-strip .pattern-play-pending'),
        'the pending stash rides the strip');
      for (const link of game.d.querySelectorAll('link[rel="stylesheet"]')) {
        const style = game.d.createElement('style');
        style.textContent = fs.readFileSync(
          link.getAttribute('href').split('?')[0], 'utf8');
        game.d.head.appendChild(style);
      }
      const computed = el => game.w.getComputedStyle(el).pointerEvents;
      const strip = game.d.querySelector('#quest-pattern-strip');
      assert.equal(computed(strip), 'none',
        quest + ': the strip container stays display-only');
      assert.equal(computed(game.d.querySelector(
        '#quest-pattern-strip .pattern-play-sequence')), 'none',
        quest + ': the strip pattern sequence stays display-only' +
        ' — only the button re-enables');
      assert.equal(computed(stripUndo(game)), 'auto',
        quest + ': the strip Undo button takes taps — resolved ' +
        'pointer-events auto, not the none inherited from ' +
        '.pattern-strip (the af4d4a5 device failure)');

      /* ---- Strip face pin (Matt, 2026-12-27, contender 3):
       * the strip Undo is the smallest recommended size —
       * a 64×36 white pill in a 76×44 tap area, slate word,
       * neutral rim, raised ledge — while the pattern
       * step's own Undo keeps its original 84×44 face.
       * (Device verdict on 0aab667: the step-sized berry
       * face on the strip pulled the eye off the lanes.) */
      const undoBtn = stripUndo(game);
      const btnCs = game.w.getComputedStyle(undoBtn);
      assert.equal(btnCs.width, '64px',
        quest + ': strip Undo visual pill is 64px wide');
      assert.equal(btnCs.height, '36px',
        quest + ': strip Undo visual pill is 36px high');
      assert.equal(btnCs.backgroundColor, 'rgb(255, 255, 255)',
        quest + ': strip Undo face is flat pure white');
      assert.equal(btnCs.borderColor, 'rgb(161, 173, 177)',
        quest + ': strip Undo rim is the neutral --pc-rim ' +
        '(#a1adb1), not the themed berry rim');
      assert.notEqual(btnCs.boxShadow, 'none',
        quest + ': strip Undo keeps its raised ledge');
      assert(btnCs.boxShadow.includes('rgb(102, 119, 125)'),
        quest + ': strip Undo ledge is the --pc-raised-small ' +
        'ledge colour (#66777d)');
      const labelCs = game.w.getComputedStyle(
        undoBtn.querySelector('.pattern-play-undo-label'));
      assert.equal(labelCs.color, 'rgb(47, 62, 80)',
        quest + ': strip Undo word is slate --op-ink ' +
        '(#2F3E50), not berry/purple');
      assert.equal(labelCs.fontSize, '14px',
        quest + ': strip Undo word is 14px');
      assert.equal(labelCs.fontWeight, '800',
        quest + ': strip Undo word is 800 weight');
      /* The tap target: the ::before hit area extends the
       * pill 6px each side and 4px top/bottom, and it
       * hit-tests as part of the button (pointer-events
       * auto), so the effective target is 76×44 around the
       * 64×36 pill even though the pill shrank. The
       * declared insets are placed against the padding
       * box, so the border (2px each side) comes off the
       * pill before the insets add back on. */
      const hitCs = game.w.getComputedStyle(undoBtn, '::before');
      assert.equal(hitCs.position, 'absolute',
        quest + ': strip Undo hit area is the ::before layer');
      assert.equal(hitCs.pointerEvents, 'auto',
        quest + ': strip Undo hit area takes taps at its edges');
      const borderW = parseInt(btnCs.borderLeftWidth, 10) +
        parseInt(btnCs.borderRightWidth, 10);
      const borderH = parseInt(btnCs.borderTopWidth, 10) +
        parseInt(btnCs.borderBottomWidth, 10);
      const tapW = parseInt(btnCs.width, 10) - borderW -
        parseInt(hitCs.left, 10) - parseInt(hitCs.right, 10);
      const tapH = parseInt(btnCs.height, 10) - borderH -
        parseInt(hitCs.top, 10) - parseInt(hitCs.bottom, 10);
      assert(tapW >= 76 && tapH >= 44,
        quest + ': strip Undo tap target is at least 76×44 ' +
        '(measured ' + tapW + '×' + tapH + ')');

      /* The pattern step's own button is untouched by the
       * strip variant: tap the strip Undo through to the
       * return visit and read the step button (Redo face)
       * in the same cascade — original min-width and
       * height, themed rim and all. */
      undoBtn.click();
      await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
        game.d.querySelector('.pattern-play-undo'),
        'the return visit opens for the step-face check');
      const stepCs = game.w.getComputedStyle(
        game.d.querySelector('.pattern-play-undo'));
      assert.equal(stepCs.minWidth, '84px',
        quest + ': the pattern-step Undo keeps its 84px face');
      assert.equal(stepCs.height, '44px',
        quest + ': the pattern-step Undo keeps its 44px height');
    } finally { game.close(); }

    /* The Redo face in the same cascade (2026-12-30): the
     * empty slot's button takes taps exactly as the Undo
     * does, and wears the SAME strip face — the 64×36
     * white pill, neutral rim, raised ledge, slate word —
     * with its arrow artwork sized on the strip at the
     * mitten's 15px measure. One seat, one face, two
     * words: a Redo that resolved none, or rendered at a
     * different measure, fails here. */
    const redoGame = boot(quest, { range: RANGES.easy,
      session: emptySlotSession(),
      problem: quest === 'addition' ? { a: 5, b: 5 } : { a: 13, b: 5 } });
    try {
      await waitFor(() => stripUndo(redoGame),
        'the empty slot\u2019s Redo rides the strip');
      for (const link of redoGame.d.querySelectorAll(
          'link[rel="stylesheet"]')) {
        const style = redoGame.d.createElement('style');
        style.textContent = fs.readFileSync(
          link.getAttribute('href').split('?')[0], 'utf8');
        redoGame.d.head.appendChild(style);
      }
      const computed = el => redoGame.w.getComputedStyle(el).pointerEvents;
      assert.equal(computed(redoGame.d.querySelector(
        '#quest-pattern-strip')), 'none',
        quest + ': the strip container stays display-only (Redo)');
      assert.equal(computed(redoGame.d.querySelector(
        '#quest-pattern-strip .pattern-play-sequence')), 'none',
        quest + ': the strip pattern sequence stays display-only (Redo)');
      const redoBtn = stripUndo(redoGame);
      assert.equal(redoBtn.dataset.mode, 'redo',
        quest + ': the cascaded button is the Redo face');
      assert.equal(computed(redoBtn), 'auto',
        quest + ': the strip Redo button takes taps — resolved ' +
        'pointer-events auto, not the inherited none');
      const btnCs = redoGame.w.getComputedStyle(redoBtn);
      assert.equal(btnCs.width, '64px',
        quest + ': strip Redo visual pill is 64px wide, as the Undo');
      assert.equal(btnCs.height, '36px',
        quest + ': strip Redo visual pill is 36px high, as the Undo');
      assert.equal(btnCs.backgroundColor, 'rgb(255, 255, 255)',
        quest + ': strip Redo face is flat pure white');
      assert.equal(btnCs.borderColor, 'rgb(161, 173, 177)',
        quest + ': strip Redo rim is the neutral --pc-rim');
      assert(btnCs.boxShadow.includes('rgb(102, 119, 125)'),
        quest + ': strip Redo keeps the raised ledge');
      const labelCs = redoGame.w.getComputedStyle(
        redoBtn.querySelector('.pattern-play-undo-label'));
      assert.equal(labelCs.color, 'rgb(47, 62, 80)',
        quest + ': strip Redo word is slate --op-ink');
      assert.equal(labelCs.fontSize, '14px',
        quest + ': strip Redo word is 14px');
      assert.equal(labelCs.fontWeight, '800',
        quest + ': strip Redo word is 800 weight');
      const faceCs = redoGame.w.getComputedStyle(
        redoBtn.querySelector('.pattern-play-redo-face'));
      assert.equal(faceCs.width, '15px',
        quest + ': strip Redo arrow box is the mitten\u2019s 15px measure');
      const arrowCs = redoGame.w.getComputedStyle(
        redoBtn.querySelector('.pattern-play-arrow'));
      assert.equal(arrowCs.width, '15px',
        quest + ': strip Redo arrow is 15px, as the mitten is');
      const hitCs = redoGame.w.getComputedStyle(redoBtn, '::before');
      assert.equal(hitCs.pointerEvents, 'auto',
        quest + ': strip Redo hit area takes taps at its edges');
      const borderW = parseInt(btnCs.borderLeftWidth, 10) +
        parseInt(btnCs.borderRightWidth, 10);
      const borderH = parseInt(btnCs.borderTopWidth, 10) +
        parseInt(btnCs.borderBottomWidth, 10);
      const tapW = parseInt(btnCs.width, 10) - borderW -
        parseInt(hitCs.left, 10) - parseInt(hitCs.right, 10);
      const tapH = parseInt(btnCs.height, 10) - borderH -
        parseInt(hitCs.top, 10) - parseInt(hitCs.bottom, 10);
      assert(tapW >= 76 && tapH >= 44,
        quest + ': strip Redo tap target is at least 76×44 ' +
        '(measured ' + tapW + '×' + tapH + ')');
    } finally { redoGame.close(); }
  }

  console.log('pattern-undo-return.test.cjs: all scenarios passed');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
