'use strict';
/* Power Strip, Empty Slot (Matt's device report, 2026-12-31,
 * Drop 5 play on build 445b602): on the Power of Ten page
 * entered directly (state link, pattern step skipped — no
 * pick made, nothing landed, no proposal even ensured), the
 * pattern bar at the top rendered as a long pale box with
 * NOTHING in it: no empty circle, no button, no icons. The
 * same bar on sibling pages entered the same way (Super,
 * ordinary exercises, the subject hosts) shows its
 * nothing-selected state — the empty circle, with the Redo
 * return beside it where a return may run.
 *
 * Root cause, pinned here: the strip's sequence was built
 * by a chain of state branches in renderPatternPlayArea,
 * and the unresolved slot's branch required the Redo
 * return's availability — whose gates deliberately
 * exclude a Power challenge (no return visit while a
 * Power lesson owns the screen — its panel is not a board
 * exercise). On Power every earlier branch also failed in
 * this state (no stash, no held redo, no cancelled stash),
 * so the sequence rendered EMPTY — while the shelf stayed
 * seated in the strip (earned at the draw's clear(), under
 * the pre-challenge gates) and the shelf's own :has guard
 * counts an empty pattern area as content. A present-but-
 * blank box. Worse, the seat (shelfToStrip) read the raw
 * play fields and the return predicate for itself, so
 * "what earns the strip" and "what renders in it" were
 * two readings of the same facts that could drift — and
 * here, did.
 *
 * The fix gives the strip ONE derived state
 * (patternStripState in power-of-ten.js, over the one
 * gates computation patternStripGates): which slot
 * stands, which return face sits beside it, and whether
 * the state earns the strip its seat. The renderer
 * transcribes that state, the seat reads its hasContent,
 * and both return handlers read its face — there is no
 * second place where any of the three questions is
 * answered. Inside the gates, display and return differ
 * in exactly one clause (the Power challenge): the slot's
 * DISPLAY is not the return, so when the challenge alone
 * closes the return, the blank circle still rides the
 * strip, buttonless — exactly as it does for a cancelled
 * stash while a presentation owns the screen. The return
 * faces stay excluded on Power (pattern-undo-return
 * .test.cjs pins that parity, now as a property of the
 * one derivation); what changes is that the slot no
 * longer vanishes with them, and the seat can no longer
 * revoke — or keep — a strip the render disagrees with.
 *
 * Pins (addition quest, the screenshot's own page):
 *  A. Fresh pattern state (no proposal, no pick): the
 *     lesson strip stands, holding exactly the one empty
 *     circle and no button — at landing AND after question
 *     1 is answered (the screenshot's mid-lesson state);
 *     at the lesson's completion the slot leaves the strip
 *     with the win (the shelf goes home to the banner).
 *  B. Proposal standing, visit skipped: the given pattern's
 *     dashed preceding rides as before, the empty circle
 *     stands after it, still no button.
 *  C. A standing stash on Power is unchanged: its pending
 *     circle rides, and NEITHER return face shows (the
 *     Power exclusion itself is not weakened).
 * Boots the real addition-quest stack through the shared
 * boot in test-helpers/addition-power-boot.cjs (one source
 * with pattern-power.test.cjs). */
const assert = require('node:assert/strict');
const PP = require('./pattern-play.js');
const { bootAdditionPowerQuest, drivePowerLesson } =
  require('./test-helpers/addition-power-boot.cjs');
const boot = bootAdditionPowerQuest;
const drive = drivePowerLesson;
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

const H = 'celebrations/heart', G = 'celebrations/gem';

function stripOf(t) { return t.d.querySelector('#quest-pattern-strip'); }
function slotOf(t) {
  return t.d.querySelectorAll('#quest-pattern-strip .pattern-play-slot');
}
function pendingOf(t) {
  return t.d.querySelector('#quest-pattern-strip .pattern-play-pending');
}
function stripButtonOf(t) {
  return t.d.querySelector('#quest-pattern-strip .pattern-play-undo');
}

/* Start the seeded Power obligation's lesson (9 + 7, the
 * screenshot's shape) and return once question 1 stands. */
async function startLesson(t) {
  const d = t.d;
  await drive(t, () => {
    const b = d.querySelector('#new-mystery');
    return b && !b.hidden && !b.disabled && b.dataset.powerNext === 'true';
  }, 'Power continuation offered');
  d.querySelector('#new-mystery').click(); await flush();
  await drive(t, () =>
    d.querySelector('#eq-a').textContent === '9' &&
    !!d.querySelector('.power-ten'), 'Power lesson started');
  const choice = k =>
    d.querySelector('.power-ten-choices button[data-value="' + k + '"]');
  await drive(t, () => choice('1'), 'distance choice offered');
  return choice;
}

function powerSession(play) {
  return session => {
    session.journey.obligation = { kind: 'power',
      operation: 'addition',
      problem: { operation: 'addition', a: 9, b: 7 } };
    session.patternPlay = JSON.parse(JSON.stringify(play));
  };
}

(async () => {
  /* A — the screenshot itself: fresh pattern state, the
   * pattern step skipped entirely. The strip must hold the
   * one empty circle, buttonless, at landing and again
   * after question 1 (9 + 1 = 10) is answered. */
  {
    const t = boot(powerSession(PP.createState()));
    const d = t.d;
    try {
      const choice = await startLesson(t);
      eq(stripOf(t).hidden, false, 'A: the strip stands for the lesson');
      ok(t.d.querySelector('#quest-pattern-strip .victory-shelf'),
        'A: the shelf sits in the strip, not the banner');
      eq(slotOf(t).length, 1,
        'A: exactly one empty circle rides the strip at landing');
      eq(pendingOf(t), null, 'A: the circle holds no pending piece');
      eq(slotOf(t)[0].textContent.trim(), '',
        'A: the circle is empty — no icon inside it');
      eq(stripButtonOf(t), null,
        'A: no return button on Power — neither Undo nor Redo');
      const seq = t.d.querySelector(
        '#quest-pattern-strip .pattern-play-sequence');
      eq(seq.childElementCount, 1,
        'A: the sequence is the circle alone — never an empty row');
      /* Question 1 answered: the screenshot's own moment. */
      choice('1').click(); await flush();
      await drive(t, () => choice('6'), 'remainder choice offered');
      eq(stripOf(t).hidden, false,
        'A: the strip still stands after question 1');
      eq(slotOf(t).length, 1,
        'A: the empty circle still rides after question 1');
      eq(stripButtonOf(t), null,
        'A: still no return button after question 1');
      /* Finish the lesson: the slot settles with the win
       * and leaves the strip — the shelf goes home to the
       * banner for the celebration. */
      choice('6').click(); await flush();
      await drive(t, () => d.body.dataset.phase === 'complete',
        'lesson completes', 60000);
      await drive(t, () =>
        !!d.querySelector('#celebrate-banner.show, ' +
          '#celebrate-banner .qc-stage') ||
        stripOf(t).hidden,
        'win presentation seats the shelf home', 60000);
      eq(slotOf(t).length, 0,
        'A: no unresolved circle rides the strip after the win');
    } finally { t.close(); }
  }

  /* B — a proposal stands (the pattern exists, its visit
   * was simply skipped): the dashed preceding rides as it
   * always did on Power, and the empty circle stands after
   * it, buttonless. */
  {
    const play = PP.createState();
    play.proposal = { core: [H, G], source: 'generated' };
    const t = boot(powerSession(play));
    try {
      await startLesson(t);
      eq(stripOf(t).hidden, false, 'B: the strip stands for the lesson');
      eq(t.d.querySelectorAll(
        '#quest-pattern-strip .pattern-play-ghost').length, 4,
        'B: the given pattern precedes on the strip, twice, intact');
      eq(slotOf(t).length, 1,
        'B: the empty circle stands after the preceding');
      eq(pendingOf(t), null, 'B: no pending piece in the circle');
      eq(stripButtonOf(t), null,
        'B: no return button on Power — neither Undo nor Redo');
    } finally { t.close(); }
  }

  /* C — a standing stash on Power is the pre-existing
   * display: the pending circle rides with the pick inside
   * it, and the Power challenge still earns NEITHER return
   * face (the exclusion this fix must not weaken). */
  {
    const play = PP.createState();
    play.proposal = { core: [H, G], source: 'generated' };
    play.stash = 'worlds/rocket';
    play.lastPickVisit = 'win:seed';
    const t = boot(powerSession(play));
    try {
      await startLesson(t);
      const pending = pendingOf(t);
      ok(pending, 'C: the stash rides the lesson strip in its circle');
      ok(pending.innerHTML.includes('rocket'),
        'C: the pending stash is her picked rocket');
      eq(stripButtonOf(t), null,
        'C: no strip Undo on Power — the return stays excluded');
    } finally { t.close(); }
  }

  console.log('pattern-power-strip.test.cjs: ' + checks + ' checks passed');
})().catch(e => { console.error(e); process.exit(1); });
