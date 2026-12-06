/* Addition Quest — layout tests.
 * Run:  node addition-layout.test.cjs
 * Exhaustive over every a, b in 0..100 and every state: counts, unique
 * slots, identity continuity (survivors keep ids, moved ids change
 * sides, nothing is duplicated or lost), plus the named behaviours:
 *  - the grid has a fixed R = floor(total/10)+1 rows, and the ones row
 *    is bottom-anchored at y = R-1 in BOTH pools at every state, so a
 *    one-move starts and ends on the same bottom row;
 *  - a ten-move appends the moved row AFTER the destination's existing
 *    complete ten-rows (insert at floor(destCount/10)*10), so it lands
 *    just above the ones row (the lowest ten row) and the destination's
 *    existing tens keep their list positions — a hundred already there
 *    (its first 100 ids) does not move — while the destination's ones
 *    stay put on the bottom row;
 *  - one-move regrouping 69 -> 70 completes a new ten row just above
 *    the ones row, and the source's top row is what leaves on a
 *    ten-move.
 */
'use strict';
const assert = require('node:assert/strict');
const E = require('./addition-engine');
const L = require('./addition-layout');

let states = 0;
for (let a = 0; a <= 100; a++) for (let b = 0; b <= 100; b++) {
  const solution = E.solve(a, b);
  const R = Math.floor(solution.total / 10) + 1;
  let previous = null;
  solution.states.forEach((state, i) => {
    const p = L.plan(solution, i);
    assert.equal(p.rows, R, `fixed rows ${R} at step ${i} of ${a}+${b}`);
    const allIds = p.left.map(o => o.id).concat(p.right.map(o => o.id));
    for (const side of ['left', 'right']) {
      assert.equal(p[side].length, state[side], `count ${side} at step ${i} of ${a}+${b}`);
      assert.equal(new Set(p[side].map(o => `${o.x},${o.y}`)).size, state[side], `unique slots ${side} at step ${i} of ${a}+${b}`);
      assert(p[side].every(o => o.x >= 0 && o.x < 10 && o.y >= 0 && o.y < R), `slots in grid ${side} at step ${i} of ${a}+${b}`);
      // Canonical grid: complete tens rows stack from the top (y = 0),
      // the ones row is anchored to the bottom (y = R-1) in both pools.
      const tenCount = Math.floor(state[side] / 10) * 10;
      p[side].forEach((o, j) => {
        if (j < tenCount) assert.deepEqual([o.x, o.y], [j % 10, Math.floor(j / 10)], `tens slot ${side} at step ${i} of ${a}+${b}`);
        else assert.deepEqual([o.x, o.y], [j - tenCount, R - 1], `ones slot ${side} at step ${i} of ${a}+${b}`);
      });
      // The ones row is the bottom row whenever ones exist.
      if (state[side] % 10 > 0) {
        assert(p[side].slice(tenCount).every(o => o.y === R - 1),
          `ones on bottom row ${side} at step ${i} of ${a}+${b}`);
      }
    }
    // Conservation of identity: every original id appears exactly once.
    assert.equal(new Set(allIds).size, a + b, `no duplicated ids at step ${i} of ${a}+${b}`);
    assert.equal(Math.min(...allIds, 0), 0, `ids start at 0 at step ${i} of ${a}+${b}`);
    assert.equal(Math.max(...allIds, -1), a + b - 1, `ids end at ${a + b - 1} at step ${i} of ${a}+${b}`);
    assert.equal(p.left.length + p.right.length, a + b, `total objects conserved at step ${i} of ${a}+${b}`);
    if (previous) {
      const amount = solution.moves[i - 1];
      const moved = L.movingIds(solution, i - 1);
      assert.equal(moved.length, amount, `moving count at step ${i} of ${a}+${b}`);
      const src = solution.sourceSide, dst = solution.destSide;
      const prevSrcIds = previous[src].map(o => o.id);
      const prevDstIds = previous[dst].map(o => o.id);
      const nextSrcIds = p[src].map(o => o.id);
      const nextDstIds = p[dst].map(o => o.id);
      assert.deepEqual(nextSrcIds, prevSrcIds.filter(id => !moved.includes(id)), `source loses exactly the moved ids at step ${i} of ${a}+${b}`);
      assert(nextDstIds.length === prevDstIds.length + moved.length, `dest gains the moved ids at step ${i} of ${a}+${b}`);
      moved.forEach(id => assert(nextDstIds.includes(id), `moved id ${id} is in dest at step ${i} of ${a}+${b}`));
      if (amount === 10) {
        assert.deepEqual(moved, prevSrcIds.slice(0, 10), `ten-move takes the source top row at step ${i} of ${a}+${b}`);
        // The moved row appends after the destination's existing
        // complete ten-rows (insert at floor(prevLen/10)*10): it lands
        // just above the ones row, the destination's existing tens keep
        // their list positions, and its ones stay on the bottom row.
        const insertAt = Math.floor(prevDstIds.length / 10) * 10;
        assert.deepEqual(nextDstIds.slice(insertAt, insertAt + 10), moved, `ten appends after the dest tens at step ${i} of ${a}+${b}`);
        assert.deepEqual(nextDstIds.slice(0, insertAt), prevDstIds.slice(0, insertAt), `dest existing tens keep their places at step ${i} of ${a}+${b}`);
        assert.deepEqual(nextDstIds.slice(insertAt + 10), prevDstIds.slice(insertAt), `dest ones keep their order at step ${i} of ${a}+${b}`);
        assert.deepEqual(p[dst].filter(o => o.y === R - 1).map(o => o.id),
          previous[dst].filter(o => o.y === R - 1).map(o => o.id),
          `dest ones stay put on a ten-move at step ${i} of ${a}+${b}`);
      } else {
        assert.deepEqual(moved, prevSrcIds.slice(-1), `one-move takes the source last object at step ${i} of ${a}+${b}`);
        assert.equal(nextDstIds[nextDstIds.length - 1], moved[0], `one-move appends to dest ones at step ${i} of ${a}+${b}`);
        // A one-move starts and ends on the same bottom row — except
        // when it regroups: completing a ten lifts the moved one (with
        // the other nine) into the new ten row just above the ones row.
        const from = previous[src].find(o => o.id === moved[0]);
        const to = p[dst].find(o => o.id === moved[0]);
        assert.equal(from.y, R - 1, `one-move starts on the bottom row at step ${i} of ${a}+${b}`);
        if (previous[dst].length % 10 === 9) {
          assert.equal(to.y, R - 2, `regrouping one-move ends in the new ten row at step ${i} of ${a}+${b}`);
          assert.equal(to.x, 9, `regrouping one-move completes the ten row at step ${i} of ${a}+${b}`);
        } else {
          assert.equal(to.y, R - 1, `one-move ends on the bottom row at step ${i} of ${a}+${b}`);
          assert.equal(to.x, previous[dst].length % 10, `one-move lands in the next free ones square at step ${i} of ${a}+${b}`);
        }
      }
    }
    previous = p; states++;
  });
}

// --- Named behaviours -------------------------------------------------------
// 47+26 (R = 8): the first ten-move appends the moved row after the large
// side's existing tens, so it lands just above the ones row (the lowest
// ten row, y = 4); the large side's existing tens keep their slots and
// its ones stay on the bottom row (y = 7). The source's ones stay on the
// bottom row once its tens are gone.
{
  const s = E.solve(47, 26);
  const before = L.plan(s, 0), after = L.plan(s, 1);
  assert.deepEqual(after.left.slice(0, 40).map(o => [o.id, o.x, o.y]),
    before.left.slice(0, 40).map(o => [o.id, o.x, o.y]),
    'existing tens keep their slots on a ten-move');
  assert.deepEqual(after.left.slice(40, 50).map(o => [o.x, o.y]),
    [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4]]);
  assert.deepEqual(after.left.slice(50).map(o => [o.x, o.y]),
    [[0, 7], [1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]]);
  assert.deepEqual(L.movingIds(s, 0), [47, 48, 49, 50, 51, 52, 53, 54, 55, 56]);
  assert.deepEqual(L.movingIds(s, 2), [72]);
  assert(L.plan(s, 2).right.every(o => o.y === 7), 'source ones sit on the bottom row once its tens are gone');
  assert.deepEqual(L.plan(s, 8).right, []);
  assert.equal(L.plan(s, 8).left.length, 73);
}
// 69+4 regroup (R = 8): the fourth one-move completes a new ten row just
// above the ones row (y = 6); the tens above it shift up one row.
{
  const s = E.solve(69, 4);
  const at69 = L.plan(s, 0);
  assert.equal(at69.left.filter(o => o.y === 7).length, 9);
  const at70 = L.plan(s, 1);
  assert.equal(at70.left.length, 70);
  assert.equal(at70.left.filter(o => o.y === 6).length, 10);
  assert.equal(at70.left.filter(o => o.y === 7).length, 0);
  assert.equal(at70.left.filter(o => o.y === 0).length, 10, 'top tens row unchanged by the regroup');
  assert.equal(L.plan(s, 4).left.length, 73);
}
// 4+69 regroup in the other direction: the destination is the right pool.
{
  const s = E.solve(4, 69);
  assert.equal(s.destSide, 'right');
  const at70 = L.plan(s, 1);
  assert.equal(at70.right.length, 70);
  assert.equal(at70.right.filter(o => o.y === 6).length, 10);
  assert.deepEqual(L.movingIds(s, 0), [3]);
}
// 26+47: source is the left pool; its top row leaves, right pool grows.
// The moved ten appends after the right pool's existing tens (lowest ten
// row, y = 4); the right pool's existing tens keep their slots.
{
  const s = E.solve(26, 47);
  assert.deepEqual(L.movingIds(s, 0), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const before = L.plan(s, 0), after = L.plan(s, 1);
  assert.equal(after.left.length, 16);
  assert.equal(after.right.length, 57);
  assert.deepEqual(after.right.slice(0, 40).map(o => [o.id, o.x, o.y]),
    before.right.slice(0, 40).map(o => [o.id, o.x, o.y]),
    'existing tens keep their slots on a ten-move');
  assert.deepEqual(after.right.slice(40, 50).map(o => [o.x, o.y]),
    [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4]]);
  assert.deepEqual(after.right.slice(50).map(o => [o.x, o.y]),
    [[0, 7], [1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]]);
  assert(L.plan(s, 2).left.every(o => o.y === 7), 'source ones sit on the bottom row once its tens are gone');
}
// Equal case: 30+30, source is the right pool.
{
  const s = E.solve(30, 30);
  assert.deepEqual(L.movingIds(s, 0), [30, 31, 32, 33, 34, 35, 36, 37, 38, 39]);
  assert.equal(L.plan(s, 3).left.length, 60);
  assert.equal(L.plan(s, 3).right.length, 0);
}
// Invalid identities throw.
{
  const bad = E.solve(5, 5);
  bad.states[1] = { left: 99, right: -89, moved: 10 };
  assert.throws(() => L.plan(bad, 1), /Invalid surviving identity/);
  assert.throws(() => L.plan(bad, 99), /Invalid surviving identity/);
  assert.equal(L.movingIds(bad, 99).length, 0);
}

// --- Arbitrary-k moves (strategic mode) ------------------------------------
// The UI rewrites solution.moves/states with the child's chosen k, so the
// layout must handle any k the offer rule can produce — not just the
// engine's 1 and 10. Build synthetic solutions the way the UI does
// (source = smaller side, ties to the right; each move subtracts k from
// the source and adds it to the destination) and verify the same
// invariants at every step: exactly k ids move, identity is conserved,
// the tens part comes off the source's top and lands just above the
// destination's ones row, the ones part comes off the source's bottom
// and appends to the destination's ones row.
function buildSolution(a, b, moves) {
  const sourceSide = a < b ? 'left' : 'right';
  const destSide = sourceSide === 'left' ? 'right' : 'left';
  const states = [{ left: a, right: b }];
  for (const k of moves) {
    const prev = states[states.length - 1];
    const next = { left: prev.left, right: prev.right };
    next[sourceSide] -= k; next[destSide] += k;
    states.push(next);
  }
  return { a, b, total: a + b, sourceSide, destSide, small: Math.min(a, b), moves, states };
}
function assertStrategicWalk(a, b, moves, what) {
  const s = buildSolution(a, b, moves);
  const R = Math.floor(s.total / 10) + 1;
  let previous = null;
  s.states.forEach((state, i) => {
    const p = L.plan(s, i);
    assert.equal(p.rows, R, `fixed rows ${R} at step ${i} of ${what}`);
    const allIds = p.left.map(o => o.id).concat(p.right.map(o => o.id));
    assert.equal(new Set(allIds).size, a + b, `no duplicated ids at step ${i} of ${what}`);
    assert.equal(p.left.length + p.right.length, a + b, `total conserved at step ${i} of ${what}`);
    for (const side of ['left', 'right']) {
      assert.equal(p[side].length, state[side], `count ${side} at step ${i} of ${what}`);
      assert.equal(new Set(p[side].map(o => `${o.x},${o.y}`)).size, state[side], `unique slots ${side} at step ${i} of ${what}`);
      const tenCount = Math.floor(state[side] / 10) * 10;
      p[side].forEach((o, j) => {
        if (j < tenCount) assert.deepEqual([o.x, o.y], [j % 10, Math.floor(j / 10)], `tens slot ${side} at step ${i} of ${what}`);
        else assert.deepEqual([o.x, o.y], [j - tenCount, R - 1], `ones slot ${side} at step ${i} of ${what}`);
      });
    }
    if (previous) {
      const k = s.moves[i - 1];
      const moved = L.movingIds(s, i - 1);
      assert.equal(moved.length, k, `moving count == ${k} at step ${i} of ${what}`);
      const src = s.sourceSide, dst = s.destSide;
      const prevSrcIds = previous[src].map(o => o.id);
      const prevDstIds = previous[dst].map(o => o.id);
      const nextSrcIds = p[src].map(o => o.id);
      const nextDstIds = p[dst].map(o => o.id);
      assert.deepEqual(nextSrcIds, prevSrcIds.filter(id => !moved.includes(id)), `source loses exactly the moved ids at step ${i} of ${what}`);
      assert.equal(nextDstIds.length, prevDstIds.length + moved.length, `dest gains the moved ids at step ${i} of ${what}`);
      moved.forEach(id => assert(nextDstIds.includes(id), `moved id ${id} is in dest at step ${i} of ${what}`));
      // Tens-first / ones-last split: the tens part is the source's
      // first 10*floor(k/10) ids and appends after the destination's
      // existing complete ten-rows (insert at floor(prevLen/10)*10);
      // the ones part is the source's last k%10 ids and appends to the
      // destination's ones row.
      const tensPart = 10 * Math.floor(k / 10), onesPart = k - tensPart;
      assert.deepEqual(moved.slice(0, tensPart), prevSrcIds.slice(0, tensPart), `tens part off the source top at step ${i} of ${what}`);
      assert.deepEqual(moved.slice(tensPart), prevSrcIds.slice(-onesPart || prevSrcIds.length), `ones part off the source bottom at step ${i} of ${what}`);
      if (tensPart > 0) {
        const insertAt = Math.floor(prevDstIds.length / 10) * 10;
        assert.deepEqual(nextDstIds.slice(insertAt, insertAt + tensPart), moved.slice(0, tensPart), `tens part lands just above the dest ones at step ${i} of ${what}`);
        assert.deepEqual(nextDstIds.slice(0, insertAt), prevDstIds.slice(0, insertAt), `dest existing tens keep their places at step ${i} of ${what}`);
        assert.deepEqual(nextDstIds.slice(insertAt + tensPart, nextDstIds.length - onesPart), prevDstIds.slice(insertAt), `dest ones keep their order at step ${i} of ${what}`);
      }
      if (onesPart > 0) assert.deepEqual(nextDstIds.slice(-onesPart), moved.slice(tensPart), `ones part appends to dest ones at step ${i} of ${what}`);
    }
    previous = p; states++;
  });
  return s;
}
// TOP path 35+45 = [30, 5]: a three-tens move, then a five.
{
  const s = assertStrategicWalk(35, 45, [30, 5], '35+45 TOP [30,5]');
  assert.deepEqual(L.movingIds(s, 0), Array.from({ length: 30 }, (_, i) => i), '30-move takes the source top three rows');
  assert.equal(L.plan(s, 2).left.length, 0, '35+45 solved: source empty');
  assert.equal(L.plan(s, 2).right.length, 80, '35+45 solved: destination holds all 80');
}
// Always-1 long path: 35 ones on 35+45. The layout must survive a path
// far longer than the engine's own moves list, and the destination's
// ones regroup into tens as they fill (45 -> 50 regroups on move 5).
{
  const s = assertStrategicWalk(35, 45, Array(35).fill(1), '35+45 always-1 x35');
  const at50 = L.plan(s, 5);
  assert.equal(at50.right.length, 50, 'after five ones the destination holds 50');
  assert.equal(at50.right.filter(o => o.y === 8).length, 0, 'no ones row left once the destination regroups to 50');
  assert.equal(at50.right.filter(o => o.y === 4).length, 10, 'the regroup completes a new ten row (the lowest tens row)');
  assert.equal(L.plan(s, 35).right.length, 80, 'always-1 path ends solved');
}
// FINISH flying 100 objects: 100+100 in a single move.
{
  const s = assertStrategicWalk(100, 100, [100], '100+100 FINISH 100');
  assert.equal(L.movingIds(s, 0).length, 100, 'FINISH 100 moves exactly 100 ids');
  assert.deepEqual(L.movingIds(s, 0), Array.from({ length: 100 }, (_, i) => 100 + i), 'FINISH 100 takes the whole source pool');
  assert.equal(L.plan(s, 1).left.length, 200, 'destination holds all 200 after FINISH 100');
  assert.equal(L.plan(s, 1).right.length, 0, 'source is empty after FINISH 100');
  assert.equal(L.plan(s, 1).rows, 21, 'R = floor(200/10)+1 rows for the 200 total');
}
// A k that splits tens and ones with a regroup in the ones part:
// 47+26, move 17 (one ten + seven ones) while the destination holds 47
// (seven ones): the first one completes the ten, the rest append.
{
  const s = assertStrategicWalk(47, 26, [17, 9], '47+26 [17,9]');
  const after = L.plan(s, 1);
  // Destination 47 (7 ones) + 17 = 64 (6 tens + 4 ones): the first
  // three moved ones join the seven existing ones to complete the new
  // lowest tens row (y = 5), the third one completing it at x = 9.
  const movedOnes = L.movingIds(s, 0).slice(10);
  assert.equal(movedOnes.length, 7, 'the ones part of 17 is seven ids');
  const completing = after.left.find(o => o.id === movedOnes[2]);
  assert.equal(completing.y, 5, 'the regrouping one lands in the new ten row');
  assert.equal(completing.x, 9, 'the regrouping one completes the ten row');
  const rest = movedOnes.slice(3).map(id => after.left.find(o => o.id === id));
  assert(rest.every(o => o.y === 7), 'the remaining ones append to the ones row');
}
// TOP walks from the policy module, end to end through the layout:
// 100+87 and 47+26 (Medium) must plan cleanly at every step.
{
  const AM = require('./addition-moves');
  for (const [a, b] of [[100, 87], [47, 26]]) {
    const moves = [];
    let st = { left: a, right: b, sourceSide: a < b ? 'left' : 'right' };
    while (st[st.sourceSide] > 0) {
      const k = AM.topMove(st).k;
      moves.push(k);
      const next = { left: st.left, right: st.right, sourceSide: st.sourceSide };
      next[st.sourceSide] -= k;
      next[st.sourceSide === 'left' ? 'right' : 'left'] += k;
      st = next;
    }
    assert(moves.length > 0, `TOP walk exists for ${a}+${b}`);
    assertStrategicWalk(a, b, moves, `${a}+${b} TOP ${JSON.stringify(moves)}`);
  }
}
// Invalid amounts throw in plan and return [] from movingIds.
{
  const bad = buildSolution(35, 45, [0]);
  assert.throws(() => L.plan(bad, 1), /Invalid surviving identity/);
  assert.equal(L.movingIds(bad, 0).length, 0);
  const tooBig = buildSolution(35, 45, [36]);
  assert.throws(() => L.plan(tooBig, 1), /Invalid surviving identity/);
  assert.equal(L.movingIds(tooBig, 0).length, 0);
}

// --- Hundred stability: appending tens must not move the hundred --------
// The destination's existing hundred is the first 100 ids of its list in
// plan order. Incoming tens append after the existing complete ten-rows,
// so those 100 ids keep identical (x, y) before and after the move —
// checked in both directions (the 160->140 and 110->90 pairs are the
// same states as 140->160 and 90->110 viewed backwards).
function assertHundredStable(a, b, moves, what, keep) {
  const s = buildSolution(a, b, moves);
  const dst = s.destSide;
  const before = L.plan(s, 0)[dst], after = L.plan(s, moves.length)[dst];
  // The same (x, y) pairs in both directions: the check reads identically
  // forwards (before -> after) and backwards (after -> before).
  assert.deepEqual(after.slice(0, keep).map(o => [o.id, o.x, o.y]),
    before.slice(0, keep).map(o => [o.id, o.x, o.y]),
    `first ${keep} dest ids keep coords in ${what}`);
  assert.deepEqual(L.orderedLists(s, moves.length)[dst].slice(0, Math.min(100, before.length)),
    L.orderedLists(s, 0)[dst].slice(0, Math.min(100, before.length)),
    `first ${Math.min(100, before.length)} dest ids keep list order in ${what}`);
}
{
  // 100 -> 110: the hundred (ids 0..99) does not move; the new ten lands
  // at indices 100..109, the lowest ten row (y = 10, R = 12).
  const s = buildSolution(100, 10, [10]);
  assertHundredStable(100, 10, [10], '100->110', 100);
  assert.deepEqual(L.plan(s, 1).left.slice(100).map(o => [o.x, o.y]),
    [[0, 10], [1, 10], [2, 10], [3, 10], [4, 10], [5, 10], [6, 10], [7, 10], [8, 10], [9, 10]]);
  assert.equal(L.plan(s, 0).left.filter(o => o.y === 10).length, 0, 'no lowest ten row before the move');
  // 140 -> 160 (and viewed backwards, 160 -> 140): the first 140 ids —
  // the hundred plus the next four tens — all keep their coords; the two
  // new tens land at indices 140..159 (y = 14, 15).
  assertHundredStable(140, 20, [20], '140->160', 140);
  const s160 = buildSolution(140, 20, [20]);
  assert.deepEqual(L.plan(s160, 1).left.slice(140, 150).map(o => [o.x, o.y]),
    [[0, 14], [1, 14], [2, 14], [3, 14], [4, 14], [5, 14], [6, 14], [7, 14], [8, 14], [9, 14]]);
  assert.deepEqual(L.plan(s160, 1).left.slice(150).map(o => [o.x, o.y]),
    [[0, 15], [1, 15], [2, 15], [3, 15], [4, 15], [5, 15], [6, 15], [7, 15], [8, 15], [9, 15]]);
  // 110 -> 90 (the 90 -> 110 pair viewed backwards): the 90 ids present
  // in both states keep their coords; the new ten lands at indices
  // 90..99 (y = 9, R = 12).
  const s90 = buildSolution(90, 20, [20]);
  assertHundredStable(90, 20, [20], '90->110', 90);
  assert.deepEqual(L.plan(s90, 1).left.slice(90, 100).map(o => [o.x, o.y]),
    [[0, 9], [1, 9], [2, 9], [3, 9], [4, 9], [5, 9], [6, 9], [7, 9], [8, 9], [9, 9]]);
  assert.deepEqual(L.plan(s90, 1).left.slice(100).map(o => [o.x, o.y]),
    [[0, 10], [1, 10], [2, 10], [3, 10], [4, 10], [5, 10], [6, 10], [7, 10], [8, 10], [9, 10]]);
  assert.deepEqual(L.plan(s90, 1).left.slice(0, 90).map(o => [o.id, o.x, o.y]),
    L.plan(s90, 0).left.map(o => [o.id, o.x, o.y]),
    'first 90 dest ids keep coords in 110->90');
}

console.log(`Layout: ${states} states verified; counts, identity, bottom-anchored ones, ten-after-tens insertion, regrouping and both directions passed.`);
