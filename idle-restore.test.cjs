'use strict';
/* Idle restore: a game that merely sits idle must come back as it
 * was left. Two mechanisms restarted it:
 *  1. release-check.js healed /test/ gameplay on return to a stale
 *     tab even after interaction — a deploy landing while the game
 *     sat idle reloaded it mid-exercise (pinned in
 *     release-check.test.cjs: no page reloads after interaction,
 *     in any environment).
 *  2. The moves made within an exercise lived only in memory, so
 *     ANY reload (browser discarding an idle tab, a crash) resumed
 *     the persisted exercise at its first state.
 * Board progress now persists in sessionStorage by exercise id
 * (same session lifetime as the journey: a brand-new session —
 * the app completely closed and reopened — starts fresh, which
 * is correct), and a resume replays the moves silently over the
 * fresh solution. Explore's quantities/operation persist the
 * same way. This suite boots each game, plays, snapshots the
 * storage exactly as a reload would find it, boots a fresh window
 * on that storage, and asserts the board is where the child left
 * it — same exercise, same quantities, no duplicated wins. */
/* Boot, storage, counters and quest driving are single-source in
 * test-helpers/base.cjs (shared with durable-restore.test.cjs);
 * this suite declares only what is its own: boardKeys. Coverage
 * declaration (twin-parity-registry scenarios return-mid-win and
 * restore-mid-exercise): this suite drives both quest operations
 * through the shared boots — the addition quest via bootAddition
 * and the cancellation quest via bootCancellation — plus Explore
 * via bootExplore. */
const { read, flush, createCounters, dumpStorage, sessionOf,
  bootAddition, bootCancellation, bootExplore,
  driveTo, settleQuest, quantities } = require('./test-helpers/base.cjs');
const counters = createCounters();
const { ok, eq } = counters;

function boardKeys(snap) {
  return Object.keys(snap.session).filter(k => k.includes('mathachoo:board:'));
}

(async () => {
  /* Addition: play one move of 10 on 47 + 26, reload in-session. */
  {
    const t1 = bootAddition(47, 26, null);
    await settleQuest(t1);
    let q = quantities(t1);
    eq(q.left, 47, 'addition boot: left starts at 47');
    eq(q.right, 26, 'addition boot: right starts at 26');
    const btn = [...t1.w.document.querySelectorAll('.choice-btn')]
      .find(b => b.dataset.choiceK === '10');
    ok(btn, 'addition: a 10 move is offered');
    btn.click();
    await driveTo(t1, 'ready');
    q = quantities(t1);
    eq(q.left, 57, 'addition after move: left 57');
    eq(q.right, 16, 'addition after move: right 16');
    const snap = dumpStorage(t1.w);
    eq(boardKeys(snap).length, 1, 'addition: exactly one board record persisted');
    eq(JSON.parse(snap.session[boardKeys(snap)[0]]).moves.join(','), '10',
      'addition: board record holds the played move');
    const winsBefore = sessionOf(snap).wins;
    const collectionBefore = sessionOf(snap).collection.length;
    t1.close();

    const t2 = bootAddition(47, 26, snap);
    await settleQuest(t2);
    q = quantities(t2);
    eq(q.eqA, '47', 'addition restored: same exercise (47)');
    eq(q.eqB, '26', 'addition restored: same exercise (26)');
    eq(q.left, 57, 'addition restored: left is where the child left it (57)');
    eq(q.right, 16, 'addition restored: right is where the child left it (16)');
    eq(q.leftObjs, 57, 'addition restored: left objects match');
    eq(q.rightObjs, 16, 'addition restored: right objects match');
    const snap2 = dumpStorage(t2.w);
    eq(sessionOf(snap2).wins, winsBefore, 'addition restored: no duplicated win');
    eq(sessionOf(snap2).collection.length, collectionBefore,
      'addition restored: no duplicated reward');
    t2.close();

    /* A brand-new session (no carried storage) starts fresh. */
    const t3 = bootAddition(47, 26, null);
    await settleQuest(t3);
    q = quantities(t3);
    eq(q.left, 47, 'addition new session: fresh start (47)');
    eq(q.right, 26, 'addition new session: fresh start (26)');
    t3.close();
  }

  /* Addition: a completed exercise leaves no board record and
   * does not resurrect on reload. */
  {
    const t1 = bootAddition(12, 3, null);
    await settleQuest(t1);
    for (let i = 0; i < 6; i++) {
      const phase = t1.w.document.body.dataset.phase;
      if (phase === 'complete') break;
      const btn = [...t1.w.document.querySelectorAll('.choice-btn')]
        .find(b => b.dataset.choiceK === '1');
      if (!btn) break;
      btn.click();
      await driveTo(t1, null).catch(() => {});
    }
    await driveTo(t1, 'complete', 180000).catch(() => {});
    const snap = dumpStorage(t1.w);
    eq(boardKeys(snap).length, 0, 'addition solved: board record cleared');
    t1.close();
    const t2 = bootAddition(12, 3, snap);
    await settleQuest(t2);
    eq(boardKeys(dumpStorage(t2.w)).length, 0,
      'addition solved: reload does not resurrect a board record');
    t2.close();
  }

  /* Subtraction: play the guided 10 move on 47 - 26, reload. */
  {
    const t1 = bootCancellation(47, 26, null);
    await settleQuest(t1);
    let q = quantities(t1);
    eq(q.left, 47, 'subtraction boot: left 47');
    eq(q.right, 26, 'subtraction boot: right 26');
    t1.w.document.querySelector('.choice-btn').click();
    await settleQuest(t1);
    q = quantities(t1);
    eq(q.left, 37, 'subtraction after move: left 37');
    eq(q.right, 16, 'subtraction after move: right 16');
    const snap = dumpStorage(t1.w);
    eq(boardKeys(snap).length, 1, 'subtraction: board record persisted');
    eq(JSON.parse(snap.session[boardKeys(snap)[0]]).moves.join(','), '10',
      'subtraction: board record holds the played move');
    const winsBefore = sessionOf(snap).wins;
    t1.close();

    const t2 = bootCancellation(47, 26, snap);
    await settleQuest(t2);
    q = quantities(t2);
    eq(q.eqA, '47', 'subtraction restored: same exercise (47)');
    eq(q.eqB, '26', 'subtraction restored: same exercise (26)');
    eq(q.left, 37, 'subtraction restored: left 37');
    eq(q.right, 16, 'subtraction restored: right 16');
    eq(sessionOf(dumpStorage(t2.w)).wins, winsBefore,
      'subtraction restored: no duplicated win');
    t2.close();
  }

  /* Explore: starting inventory on first entry; a saved session
   * state (as persistExplore writes after a move) restores. */
  {
    const controller = read('free-play-controller.js');
    ok((controller.match(/persistExplore\(\)/g) || []).length >= 3,
      'explore: persistExplore is defined and called after moves and operation changes');
    const t1 = bootExplore(null);
    await flush();
    eq(t1.d.querySelector('#left-num').textContent, '10', 'explore first entry: left 10');
    eq(t1.d.querySelector('#right-num').textContent, '5', 'explore first entry: right 5');
    const key = 'mathachoo:explore:' +
      t1.w.QuestProfiles.storageKeyFor('/test/free-play.html') + ':default';
    const snap = { session: {}, local: dumpStorage(t1.w).local };
    snap.session[key] = JSON.stringify({ left: 14, right: 2, operation: 'addition' });
    t1.close();
    const t2 = bootExplore(snap);
    await flush();
    eq(t2.d.querySelector('#left-num').textContent, '14', 'explore restored: left 14');
    eq(t2.d.querySelector('#right-num').textContent, '2', 'explore restored: right 2');
    t2.close();
  }

  console.log(`Idle restore: in-session reload restores the same exercise, moves, and rewards in both Solve operations and Explore; new sessions start fresh; completed exercises do not resurrect — ${counters.checks} checks passed.`);
})().catch(err => { console.error(err); process.exit(1); });
