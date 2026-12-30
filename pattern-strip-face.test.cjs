'use strict';
/* Pattern Strip Face — the return button's hit-testing and
 * face metrics through the real CSS cascade, split from
 * pattern-undo-return.test.cjs at the size cap (the
 * power-song split precedent). The behavioural loops for
 * both faces of the strip return live in that suite; this
 * one pins what jsdom clicks cannot see: the resolved
 * pointer-events and the resolved face of the button as
 * rendered, for the Undo face (a stash standing) and the
 * Redo face (the slot unresolved) alike.
 * Run: NODE_PATH=<jsdom> node pattern-strip-face.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const PP = require('./pattern-play.js');
const { RANGES, startSession, boot, waitFor } =
  require('./test-helpers/pattern-rework-helpers.cjs');

const OCTOPUS = 'worlds/octopus', HEART = 'celebrations/heart',
  FLAME = 'worlds/flame';

/* The fat-finger shape: the given octopus·heart pattern
 * stands, and the flame is the standing stash. */
function fatFingerSession() {
  const play = PP.createState();
  play.proposal = { core: [OCTOPUS, HEART], source: 'generated' };
  play.stash = FLAME;
  const session = startSession([], 0);
  session.patternPlay = JSON.parse(JSON.stringify(play));
  return session;
}
/* The unresolved slot: the proposal stands, nothing has
 * landed, nothing is stashed or held. */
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

(async () => {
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


  console.log('pattern-strip-face.test.cjs: all scenarios passed');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
