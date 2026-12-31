'use strict';
/* FLOOR DISCARD/RESTORE — Explore (floor-fire-hd8-v1, 2026-12-31).
 *
 * The Explore half of the standard discard cases (the quest and
 * Power cases live in floor-discard.test.cjs): start a counting
 * move on the board, discard the page mid-count the way Fire/Silk
 * discards a backgrounded page (session wiped, durable mirror
 * alone survives), reboot, and the board must come back
 * consistent — the two sides' totals conserved, no runtime error
 * (the runner's error capture fails this suite on any) — and a
 * fresh move must still play to completion. A mid-count discard
 * may legitimately restore to the move's start or its landed end;
 * what it may never do is lose or duplicate units, or strand the
 * board mid-animation. */
const assert = require('node:assert/strict');
const { bootExplore, dumpStorage, wiped, flush } =
  require('./test-helpers/base.cjs');

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

function totals(t) {
  const s = t.w.FreePlayView.snapshot();
  return { left: s.state.left.length, right: s.state.right.length, busy: s.busy };
}
async function driveMove(t, maxSteps = 400) {
  for (let i = 0; i < maxSteps; i++) {
    await t.vt.advance(50); await flush();
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
    if (!t.w.FreePlayView.snapshot().busy && i > 10) return;
  }
  throw new Error('move did not settle within bounded virtual time');
}

(async () => {
  const t1 = bootExplore(null);
  await flush();
  const before = totals(t1);
  eq(before.left + before.right, 15, 'Explore boots at 10 + 5');
  /* Start a move and let only part of its counting run. */
  t1.d.querySelector('[data-action="down"]').click(); await flush();
  for (let i = 0; i < 6; i++) {
    await t1.vt.advance(50); await flush();
    const u = t1.pending.shift(); if (u) u.onend();
    await flush();
  }
  const snap = dumpStorage(t1.w);
  t1.close();

  /* --- the discard: session gone, mirror alone ---
   * Explore mirrors its board at move settle, so a mid-count
   * discard restores the last settled board (here the boot
   * board) — never a half-counted one. */
  const t2 = bootExplore(wiped(snap));
  await flush();
  const restored = totals(t2);
  eq(restored.left + restored.right, before.left + before.right,
    'Explore: no unit is lost or duplicated by the discard');
  eq(restored.left, before.left, 'Explore: restored to the last settled board (left)');
  eq(restored.right, before.right, 'Explore: restored to the last settled board (right)');
  ok(!restored.busy, 'Explore: the restored board is not stranded mid-count');
  /* And the board still plays: the same move now completes and
   * lands exactly where it was headed before the discard. */
  t2.d.querySelector('[data-action="down"]').click(); await flush();
  await driveMove(t2);
  const after = totals(t2);
  eq(after.left, 8, 'Explore: the post-restore move lands exactly (left 8)');
  eq(after.right, 7, 'Explore: the post-restore move lands exactly (right 7)');
  eq(t2.d.querySelector('.equation').getAttribute('aria-label'),
    '8 plus 7 equals 15', 'Explore: the equation agrees after restore');
  t2.close();

  console.log('floor-discard-explore: ' + checks + ' checks passed — ' +
    'Explore survives a mid-count discard with its board conserved ' +
    'and still playable');
})().catch((e) => { console.error(e); process.exit(1); });
