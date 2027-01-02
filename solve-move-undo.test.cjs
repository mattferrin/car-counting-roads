'use strict';
/* Solve move Undo (Matt, 2027-01-02 — play-found on the
 * subtraction page's 13 − 3: a tapped move applied and
 * there was no way back; "I've destabilized things
 * accidentally"). The rule this suite pins: a move is a
 * manipulation of the board, not an answer, so while an
 * exercise is in play every played move can be taken back
 * from the action line's Undo button — one move per tap,
 * back to the exercise's first state — and the reversal
 * is the same state the board persists, so a reload after
 * an undo resumes at the restored state. The button is
 * absent before the first move (nothing to reverse) and
 * once the exercise is solved (a win is committed).
 * Both Solve operations are driven through the shared
 * boots, as the twin controllers carry the same reversal. */
const { read, createCounters, dumpStorage,
  bootAddition, bootCancellation,
  driveTo, settleQuest, quantities } = require('./test-helpers/base.cjs');
const counters = createCounters();
const { ok, eq } = counters;

function boardKeys(snap) {
  return Object.keys(snap.session).filter(k => k.includes('mathachoo:board:'));
}
function undoBtn(t) {
  return t.d.querySelector('.route-step .route-undo');
}
function undoShown(t) {
  const b = undoBtn(t);
  return !!b && !b.hidden;
}

(async () => {
  /* The reported screen: 13 − 3 before any move — the
   * action line carries no Undo, because nothing has
   * changed yet. */
  {
    const t = bootCancellation(13, 3, null);
    await settleQuest(t);
    eq(undoShown(t), false,
      'subtraction 13-3: no Undo stands before the first move');
    t.close();
  }

  /* Subtraction: two guided moves on 47 − 26, then Undo
   * walks them back one at a time to the first state; the
   * persisted board record trims with each step and is
   * gone at the start; a fresh move plays cleanly after. */
  {
    const t = bootCancellation(47, 26, null);
    await settleQuest(t);
    eq(undoShown(t), false, 'subtraction: no Undo before a move');
    t.d.querySelector('.choice-btn').click();
    await driveTo(t, 'ready');
    let q = quantities(t);
    eq(q.left, 37, 'subtraction after move 1: left 37');
    eq(q.right, 16, 'subtraction after move 1: right 16');
    eq(undoShown(t), true, 'subtraction: Undo stands after a move');
    eq(undoBtn(t).textContent.includes('Undo'), true,
      'subtraction: the button is labelled Undo');
    t.d.querySelector('.choice-btn').click();
    await driveTo(t, 'ready');
    q = quantities(t);
    eq(q.left, 27, 'subtraction after move 2: left 27');
    eq(q.right, 6, 'subtraction after move 2: right 6');
    eq(JSON.parse(dumpStorage(t.w).session[boardKeys(dumpStorage(t.w))[0]])
      .moves.join(','), '10,10',
      'subtraction: board record holds both moves');

    undoBtn(t).click();
    await settleQuest(t);
    q = quantities(t);
    eq(q.left, 37, 'subtraction undo once: left back to 37');
    eq(q.right, 16, 'subtraction undo once: right back to 16');
    eq(undoShown(t), true, 'subtraction: one move still stands to reverse');
    eq(JSON.parse(dumpStorage(t.w).session[boardKeys(dumpStorage(t.w))[0]])
      .moves.join(','), '10',
      'subtraction: board record trimmed to the standing move');

    undoBtn(t).click();
    await settleQuest(t);
    q = quantities(t);
    eq(q.left, 47, 'subtraction undo twice: left back to 47');
    eq(q.right, 26, 'subtraction undo twice: right back to 26');
    eq(undoShown(t), false, 'subtraction: no Undo at the first state');
    eq(undoBtn(t), null,
      'subtraction: the Undo button leaves the document at the ' +
      'first state — never a hidden second pattern-play-undo');
    eq(boardKeys(dumpStorage(t.w)).length, 0,
      'subtraction: board record cleared at the first state');

    t.d.querySelector('.choice-btn').click();
    await driveTo(t, 'ready');
    q = quantities(t);
    eq(q.left, 37, 'subtraction: a fresh move plays after the undos');
    t.close();
  }

  /* Subtraction resumed mid-exercise (the reload case):
   * the restored board offers Undo immediately, and the
   * undo survives in the persisted record. */
  {
    const t1 = bootCancellation(47, 26, null);
    await settleQuest(t1);
    t1.d.querySelector('.choice-btn').click();
    await driveTo(t1, 'ready');
    const snap = dumpStorage(t1.w);
    t1.close();

    const t2 = bootCancellation(47, 26, snap);
    await settleQuest(t2);
    let q = quantities(t2);
    eq(q.left, 37, 'subtraction resumed: left 37');
    eq(undoShown(t2), true, 'subtraction resumed: Undo stands');
    undoBtn(t2).click();
    await settleQuest(t2);
    q = quantities(t2);
    eq(q.left, 47, 'subtraction resumed undo: left back to 47');
    eq(q.right, 26, 'subtraction resumed undo: right back to 26');
    eq(boardKeys(dumpStorage(t2.w)).length, 0,
      'subtraction resumed undo: board record cleared');
    t2.close();
  }

  /* Addition, the twin: the same reversal from the same
   * button — 47 + 26, one move of 10, undone. */
  {
    const t = bootAddition(47, 26, null);
    await settleQuest(t);
    eq(undoShown(t), false, 'addition: no Undo before a move');
    const btn = [...t.d.querySelectorAll('.choice-btn')]
      .find(b => b.dataset.choiceK === '10');
    ok(btn, 'addition: a 10 move is offered');
    btn.click();
    await driveTo(t, 'ready');
    let q = quantities(t);
    eq(q.left, 57, 'addition after move: left 57');
    eq(q.right, 16, 'addition after move: right 16');
    eq(undoShown(t), true, 'addition: Undo stands after a move');
    undoBtn(t).click();
    await settleQuest(t);
    q = quantities(t);
    eq(q.left, 47, 'addition undo: left back to 47');
    eq(q.right, 26, 'addition undo: right back to 26');
    eq(undoShown(t), false, 'addition: no Undo at the first state');
    eq(undoBtn(t), null,
      'addition: the Undo button leaves the document at the ' +
      'first state — never a hidden second pattern-play-undo');
    eq(boardKeys(dumpStorage(t.w)).length, 0,
      'addition: board record cleared by the undo');
    t.close();
  }

  /* The wiring is one source: the shared routes factory
   * creates and paints the button from the controllers'
   * undoMove dep, and both controllers define the
   * reversal. */
  {
    const routes = read('quest-solve-routes.js');
    ok(routes.includes('route-undo') && routes.includes('deps.undoMove()'),
      'routes factory creates the Undo button and calls the undoMove dep');
    ok(read('cancellation-quest.js').includes('function undoLastMove()'),
      'subtraction controller defines undoLastMove');
    ok(read('addition-quest.js').includes('function undoLastMove()'),
      'addition controller defines undoLastMove');
  }

  console.log(`Solve move Undo: a played move can always be taken back while the exercise is in play, in both Solve operations, live and after a resume — ${counters.checks} checks passed.`);
})().catch(err => { console.error(err); process.exit(1); });
