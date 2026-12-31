'use strict';
/* FLOOR DISCARD/RESTORE — the standard simulated-discard cases
 * (floor-fire-hd8-v1, 2026-12-31).
 *
 * A discard is what Fire/Silk (and iOS) do to a backgrounded
 * page: the page is destroyed wholesale, sessionStorage with it;
 * only the durable localStorage mirror survives. Every resumable
 * flow gets a case here: play to a mid-flow checkpoint, wipe the
 * session (test-helpers/base.cjs `wiped`), reboot on the mirror
 * alone, and the flow must (a) resume at the same step with board
 * and panel in agreement, (b) finish to its normal end, (c) raise
 * no runtime error — the runner's error capture fails this suite
 * on any, which is what catches the freeze class below.
 *
 * Founding case (the tablet, 2026-12-31): a Power lesson,
 * 65 + 7, first question answered (5 moved, board at 70 across /
 * 2 left), page discarded mid-lesson. The board restored exactly;
 * the lesson panel restarted at question 1; re-answering "5"
 * tried to move 5 cars from a garage holding 2 and the board's
 * guard threw "Invalid surviving identity" — lesson frozen, no
 * choices, no ten highlight. The Power cases below drive that
 * exact sequence on both operations: on the pre-fix tree the
 * panel-stage assertion fails first; the resume fix (panel starts
 * at question 2 over the restored board) makes them pass.
 *
 * Ordinary Solve mid-move and the inverse pair are already
 * discard-covered by durable-restore.test.cjs and are not
 * duplicated here; Explore's case is floor-discard-explore.test.cjs.
 * The pattern step is deliberately NOT a case here: it is the
 * journey's idle boundary (the win has settled, the mirrors are
 * cleared by design), so a discard there is the fresh-start case
 * durable-restore's scenario C already pins — no resurrection, no
 * duplicated win. It is not a resumable flow. The Count / Word /
 * Shapes subject pages carry no durable exercise state at all
 * (their session plan is session-only by registry design): a
 * discard there is a fresh start, nothing strands, and there is
 * no resume path to pin — discard-safety for them is the absence
 * boots' clean-boot guarantee, not a case here.
 * Rule: a flow that gains a durable mirror or a resume path gains
 * its discard case in the same change. */
const assert = require('node:assert/strict');
const { bootQuest, dumpStorage, wiped, quantities, settleQuest,
  driveTo, flush, ADDITION_SCRIPTS } =
  require('./test-helpers/base.cjs');
const { seedQuest } = require('./quest-test-harness.cjs');
const drive = require('./test-helpers/power-lesson-drive.cjs');
const { bootPowerQuest, startLesson, tapAnswer, speakAtCompletion,
  panelOf, choicesOf } = drive;
const PV = require('./pattern-victories.js');

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
drive.bindOk(ok);

function durableKeys(snap, part) {
  return Object.keys(snap.local).filter((k) =>
    k.startsWith('mathachoo:durable:') && (!part || k.includes(part)));
}

/* Reboot a discarded Power page: same seed as bootPowerQuest,
 * but the storage is the wiped snapshot — session cleared after
 * seeding, so the page lives on the durable mirror alone. */
function rebootPower(page, op, problem, snap) {
  return bootQuest({
    page, url: 'https://example.org/test/' + page,
    matchMediaMatches: true,
    viewport: { width: 390, height: 844 },
    audio: 'canonical',
    setup(w) {
      Object.defineProperty(w.document, 'hidden',
        { value: false, configurable: true });
      for (const id of ['left-grid', 'right-grid']) {
        const el = w.document.getElementById(id);
        if (el) Object.defineProperty(el, 'clientWidth',
          { value: 250, configurable: true });
      }
      w.__questProfile = 'default';
    },
    seed(w) {
      const session = require('./quest-progression.js').freshSession(false);
      session.pattern = PV.createState();
      session.journey = { sessionId: 'seed', nextId: 10, active: null,
        obligation: { kind: 'power', operation: op, problem },
        reservation: null, presentation: null, reservationOperation: null };
      seedQuest(w, { path: '/test/', quest: op,
        range: { lower: 0, upper: 20 }, session });
    },
    storage: snap,
    scripts: { mode: 'document', exclude: ['release-check.js'] },
  });
}

async function powerDiscard(page, op, problem, landed) {
  const seen = [];
  const t1 = bootPowerQuest(page, op, problem);
  try {
    await startLesson(t1, seen, op);
    const plan = t1.w.PowerOfTen.plan(op, problem.a, problem.b);
    await tapAnswer(t1, seen, plan.distance,
      { slot: 'question1:' + op, reached: op + ': Q1 move lands' });
    await drive.settle(t1, seen, () =>
      choicesOf(t1).length > 0 && panelOf(t1).dataset.stage === '1',
      op + ': the second question presents');
    const q1 = quantities(t1);
    eq(q1.left, landed.left, op + ': board after Q1 (left)');
    eq(q1.right, landed.right, op + ': board after Q1 (right)');
    const snap = dumpStorage(t1.w);
    ok(durableKeys(snap).length > 0,
      op + ': the mid-lesson journey is mirrored durably');
    t1.close();

    /* --- the discard: session gone, mirror alone --- */
    const seen2 = [];
    const t2 = rebootPower(page, op, problem, wiped(snap));
    try {
      t2.d.body.dispatchEvent(
        new t2.w.MouseEvent('pointerdown', { bubbles: true }));
      await drive.settle(t2, seen2, () =>
        panelOf(t2) && !panelOf(t2).hidden && choicesOf(t2).length > 0,
        op + ': the restored lesson presents');
      eq(panelOf(t2).dataset.stage, '1',
        op + ': panel resumes at question 2 over the restored board ' +
        '(never restarted at question 1)');
      const q2 = quantities(t2);
      eq(q2.left, landed.left, op + ': restored board (left)');
      eq(q2.right, landed.right, op + ': restored board (right)');
      await tapAnswer(t2, seen2, plan.remainder,
        { slot: 'question2:' + op, reached: op + ': Q2 answer lands' });
      /* speakAtCompletion settles on the panel's
       * power-ten-complete state and its Speak button before
       * pressing it — that settle is the completion proof. */
      await speakAtCompletion(t2, seen2, op);
      ok(true, op + ': the discarded-then-restored lesson completes');
    } finally { t2.close(); }
    return plan;
  } finally { t1.close(); }
}

/* A committed Super Mystery exercise: its mode rides the
 * journey's active record, so the durable mirror carries it —
 * a discard mid-flow (here: promise accepted, answer dialog
 * open) must restore the exercise still Super and still hidden,
 * and the child must be able to finish it. The dialog itself is
 * not durable state; the restored step is the Super promise. */
function bootSuperQuest(snap) {
  return bootQuest({
    page: 'addition-quest.html',
    url: 'https://example.org/test/addition-quest.html',
    matchMediaMatches: true,
    viewport: { width: 390, height: 844 },
    audio: 'canonical',
    setup(w) {
      for (const id of ['left-grid', 'right-grid']) {
        const el = w.document.getElementById(id);
        if (el) Object.defineProperty(el, 'clientWidth',
          { value: 250, configurable: true });
      }
      w.__questProfile = 'default';
    },
    seed(w) {
      seedQuest(w, { path: '/test/', quest: 'addition',
        range: { lower: 10, upper: 50 }, independentAnswers: true,
        active: { operation: 'addition', a: 47, b: 26, mode: 'super' } });
    },
    storage: snap,
    scripts: { mode: 'list', list: ADDITION_SCRIPTS },
  });
}

async function superDiscard() {
  const t1 = bootSuperQuest(null);
  try {
    await settleQuest(t1);
    ok(t1.d.body.classList.contains('super-hidden'),
      'super: the committed Super exercise starts hidden');
    ok(!t1.d.querySelector('#super-promise').hidden,
      'super: the promise screen presents');
    t1.d.querySelector('#super-promise-go').click();
    for (let i = 0; i < 200 &&
      t1.d.querySelector('#keypad-sheet').hidden; i++) {
      await t1.vt.advance(100);
      const u = t1.pending.shift(); if (u) u.onend();
      await flush();
    }
    ok(!t1.d.querySelector('#keypad-sheet').hidden,
      'super: the answer dialog opens (the discard checkpoint)');
    const snap = dumpStorage(t1.w);
    ok(durableKeys(snap, 'counting-worlds:').length > 0,
      'super: the mid-flow journey is mirrored durably');
    t1.close();

    /* --- the discard: session gone, mirror alone --- */
    const t2 = bootSuperQuest(wiped(snap));
    try {
      await settleQuest(t2);
      ok(t2.d.body.classList.contains('super-hidden'),
        'super: the restored exercise is still Super and hidden');
      ok(!t2.d.querySelector('#super-promise').hidden,
        'super: the restored exercise resumes at its Super promise');
      t2.d.querySelector('#super-promise-go').click();
      for (let i = 0; i < 200 &&
        t2.d.querySelector('#keypad-sheet').hidden; i++) {
        await t2.vt.advance(100);
        const u = t2.pending.shift(); if (u) u.onend();
        await flush();
      }
      for (const ch of '73')
        t2.d.querySelector('.keypad-key[data-digit="' + ch + '"]').click();
      t2.d.querySelector('.keypad-key[data-digit="ok"]').click();
      await driveTo(t2, 'complete', 180000);
      ok(true, 'super: the discarded-then-restored Super exercise completes');
    } finally { t2.close(); }
  } finally { t1.close(); }
}

(async () => {
  /* The tablet's exact lesson shape, both operations. */
  await powerDiscard('addition-quest.html', 'addition',
    { operation: 'addition', a: 65, b: 7 }, { left: 70, right: 2 });
  await powerDiscard('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 72, b: 7 }, { left: 70, right: 5 });
  await superDiscard();

  console.log('floor-discard: ' + checks + ' checks passed — Power ' +
    'lessons (both operations) and a Super Mystery exercise resume ' +
    'from a simulated discard at the same step and finish clean');
})().catch((e) => { console.error(e); process.exit(1); });
