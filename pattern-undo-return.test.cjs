'use strict';
/* Pattern Undo Return (2026-12-27) — the fat-finger
 * escape Matt approved from the wireframe: a kid who
 * mis-taps a pattern pick sees it standing in its circle
 * on the exercise page (the stash) and cannot fix it
 * there — the strip's edits were removed on 2026-12-25
 * because in-place editing mid-exercise was unstable.
 * The return visit is the narrow amendment: the strip
 * carries ONE control, the pattern step's own Undo
 * button, immediately to the right of the stash circle.
 * It never edits in place — it sets the stash aside and
 * re-opens the pattern visit for the SAME exercise, so
 * the pattern page is exactly as it was on the first
 * visit (blank circle, whole palette live, the button
 * in Redo mode carrying the set-aside piece). Proceeding
 * resumes the same active exercise through the existing
 * required-exercise resume: same problem, same journey
 * identity, no win counted, nothing landed, no scheduler
 * advance from the round trip. These scenarios pin that
 * whole loop on both twin quests. A final block pins the
 * button's hit-testing through the real CSS cascade: the
 * jsdom clicks above bypass pointer-events, which is how
 * the strip's inherited `pointer-events: none` shipped
 * dead on device (af4d4a5) with every scenario green. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const PP = require('./pattern-play.js');
const { RANGES, startSession, boot, sessionOf, shelf,
  solveByGuess, toPatternScreen, pickIcon, clickNext,
  dashedIcons, waitFor } =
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

  /* No standing stash: no strip Undo. A held landed
   * redo alone (blank circle on the strip) gets no
   * button either — the strip never offers a Redo; that
   * put-back still waits for the next pattern step. */
  {
    const play = PP.createState();
    play.proposal = { core: [STAR, HEART], source: 'generated' };
    const session = startSession([], 0);
    session.patternPlay = JSON.parse(JSON.stringify(play));
    const game = boot('addition', { session });
    try {
      assert.equal(stripUndo(game), null,
        'no stash standing: no strip Undo');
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
        'a held redo alone earns no strip button');
      assert.equal(sessionOf(game).patternPlay.redoIcon, HEART,
        'the redo stays held for the next pattern step');
      assert.deepEqual(sessionOf(game).patternPlay.icons, [STAR],
        'the landed row is untouched');
    } finally { game.close(); }
  }

  /* ---- Hit-testing pin: the strip Undo must actually TAKE
   * taps (Matt's device verdict, 2026-12-27 04:58, build
   * af4d4a5: the button rendered, looked live, and did
   * nothing). The scenarios above click the button in jsdom,
   * which dispatches straight to the element and bypasses
   * CSS hit-testing — so they all passed while the strip's
   * old display-only rule,
   *   .pattern-strip { pointer-events: none }
   * (from when the strip carried no controls, 2026-12-25),
   * inherited down through the shelf to the button and every
   * real tap fell through it. This block applies each page's
   * own linked sheets, in link order, to the booted DOM and
   * reads the RESOLVED pointer-events of the real rendered
   * elements: the strip stays none, its display-only
   * sequence stays none, and the Undo button — alone —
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
  }

  console.log('pattern-undo-return.test.cjs: all scenarios passed');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
