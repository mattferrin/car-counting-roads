'use strict';
/* Power of Ten — resume at the anchor (device defect,
 * Matt, 2026-12-31): on a Fire tablet, a 65 + 7 lesson was
 * left mid-lesson after question 1 (board on the anchor:
 * 70 across, 2 left; board record {"moves":[5]}). The
 * return restored the board faithfully — but the Power
 * panel restarted at question 1. Re-answering the distance
 * (5) asked the layout to move 5 cars from a source holding
 * 2: AdditionLayout's identity guard threw "Invalid
 * surviving identity" as an unhandled rejection inside
 * advance(), and the lesson froze mid-beat — no choices,
 * no ten highlight, nothing tappable.
 *
 * The rule this suite pins: panel and board always agree
 * about which question is next. When a Power lesson starts
 * over a board restored at stepIndex 1, the panel starts
 * at question 2 (start's atAnchor): part 1 filled with the
 * distance, its marker earned, the remainder equation
 * disclosed, question 2 presented over the restored board.
 * Driven on both operations through the exact device
 * sequence: answer question 1, snapshot the storage (the
 * tab-discarded return), reboot, finish the lesson. The
 * harness's error capture fails this suite on any runtime
 * error, the thrown guard included. */
const assert = require('node:assert/strict');
let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

const drive = require('./test-helpers/power-lesson-drive.cjs');
drive.bindOk(ok);
const base = require('./test-helpers/base.cjs');
const { bootQuest } = base;
const { seedQuest } = require('./quest-test-harness.cjs');
const PV = require('./pattern-victories.js');
const { settle, startLesson, tapAnswer, panelOf, choicesOf } = drive;

function bootResumed(page, op, problem, snap) {
  return bootQuest({
    page, url: 'https://example.org/test/' + page,
    matchMediaMatches: true,
    viewport: { width: 390, height: 844 },
    audio: 'canonical',
    setup(w) {
      Object.defineProperty(w.document, 'hidden', { value: false, configurable: true });
      for (const id of ['left-grid', 'right-grid']) {
        const el = w.document.getElementById(id);
        if (el) Object.defineProperty(el, 'clientWidth', { value: 250, configurable: true });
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

async function driveResume(page, op, problem, anchorLeft, anchorRight) {
  const plan = drive.bootPowerQuest ? null : null;
  const t1 = drive.bootPowerQuest(page, op, problem);
  t1.w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  t1.w.scrollTo = () => {};
  const seen1 = [];
  let spec;
  try {
    await startLesson(t1, seen1, op);
    const a = Number(t1.d.querySelector('.power-ten-base').textContent);
    const b = Number(t1.d.querySelector('.power-ten-operand').textContent);
    spec = t1.w.PowerOfTen.plan(op, a, b);
    ok(spec && spec.anchor > 10, op + ': the resume drive anchors past the first ten');
    await tapAnswer(t1, seen1, spec.distance,
      { slot: 'question1:' + op, reached: op + ': the first piece starts' });
    await settle(t1, seen1, () => choicesOf(t1).length > 0 &&
        panelOf(t1).dataset.stage === '1', op + ': the second question presents');
    const snap = base.dumpStorage(t1.w);
    const all = Object.assign({}, snap.session, snap.local);
    const boardKey = Object.keys(all).find((k) => k.includes('mathachoo:board:') && !k.includes('durable'));
    ok(!!boardKey && JSON.parse(all[boardKey]).moves.join(',') === String(spec.distance),
      op + ': the board record holds exactly question 1\'s move');
    var snapshot = snap;
  } finally { t1.close(); }

  const t2 = bootResumed(page, op, problem, snapshot);
  t2.w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  t2.w.scrollTo = () => {};
  const seen2 = [];
  try {
    await settle(t2, seen2, () => {
      const p = panelOf(t2);
      return p && !p.hidden && choicesOf(t2).length > 0;
    }, op + ': the resumed lesson presents its question');
    ok(panelOf(t2).dataset.stage === '1',
      op + ': the resumed panel starts at question 2, not question 1');
    const left = t2.d.querySelectorAll('#left-grid .obj').length;
    const right = t2.d.querySelectorAll('#right-grid .obj').length;
    ok(left === anchorLeft && right === anchorRight,
      op + ': the restored board still sits on the anchor (' + left + '/' + right + ')');
    const part0 = panelOf(t2).querySelector('[data-part="0"]');
    ok(!!part0 && part0.textContent === String(spec.distance),
      op + ': part 1 stands filled with the distance already played');
    ok(choicesOf(t2).some((c) => Number(c.dataset.value) === spec.remainder),
      op + ': question 2 offers the remainder');
    await tapAnswer(t2, seen2, spec.remainder,
      { slot: 'question2:' + op, reached: op + ': the second piece starts' });
    await settle(t2, seen2, () => panelOf(t2).classList.contains('power-ten-complete'),
      op + ': the resumed lesson completes');
    ok(true, op + ': no identity throw anywhere in the resumed lesson');
  } finally { t2.close(); }
}

(async () => {
  /* 65 + 7: the device case. After question 1 the destination
   * holds the anchor (70) and the source the remainder (2). */
  await driveResume('addition-quest.html', 'addition',
    { operation: 'addition', a: 65, b: 7 }, 70, 2);
  /* 25 − 6: the mirror. After question 1 the left grid holds
   * the anchor (20) and the right grid the one subtrahend
   * partner not yet paired (1); the taken 5 sit in the
   * corridor in a live lesson (a restored board does not
   * rebuild them — the panel's question-2 lines tolerate
   * their absence, pinned by this drive completing). */
  await driveResume('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 25, b: 6 }, 20, 1);
  console.log('power-resume: ' + checks + ' checks passed — a Power lesson resumed over a board holding question 1\'s move starts at question 2 and completes, on both operations');
})().catch((e) => { console.error(e); process.exit(1); });
