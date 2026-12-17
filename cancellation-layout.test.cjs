const assert = require('node:assert/strict');
const E = require('./cancellation-engine');
const L = require('./cancellation-layout');
let states = 0;
for (let a = 0; a <= 100; a++) for (let b = 0; b <= a; b++) {
  const solution = E.solve(a, b);
  let previous;
  solution.states.forEach((state, i) => {
    const p = L.plan(solution, i);
    for (const side of ['left', 'right']) {
      assert.equal(p[side].length, state[side]);
      assert.equal(new Set(p[side].map(o => `${o.x},${o.y}`)).size, state[side]);
      assert(p[side].every(o => o.x >= 0 && o.x < 10 && o.y >= 0));
      // Display order is id order: intact tens (lowest ids) first,
      // then the tail. The broken ten's ids sit between the intact
      // tens and the original ones, so the tail is always the
      // highest ids — which is what makes bottom-removal work.
      assert.deepEqual(p[side].map(o => o.id), [...p[side].map(o => o.id)].sort((x, y) => x - y));
      // Every positioned object is tagged with its physical group:
      // intact-ten members are 'ten', tail ones (including a broken
      // ten's objects) are 'one'.
      assert(p[side].every(o => o.group === 'ten' || o.group === 'one'));
      const tenRows = new Set(p[side].filter(o => o.group === 'ten').map(o => o.y));
      for (const y of tenRows) assert.equal(p[side].filter(o => o.y === y).length, 10, 'a ten row holds exactly ten');
      if (previous) {
        const amount = solution.moves[i - 1];
        const removed = L.removingIds(solution, i - 1)[side];
        assert.equal(removed.length, amount, 'removingIds removes exactly the move amount');
        assert.deepEqual(p[side].map(o => o.id),
          previous[side].map(o => o.id).filter(id => !removed.includes(id)),
          'survivors are the previous ids minus the removed ones');
        // Stability: on the LEFT side every survivor keeps its exact
        // (x, y), except the ones row re-anchoring directly below
        // the lowest remaining ten when the bottom ten leaves. A
        // survivor may move up at most one row, only if it is a
        // tail one, and it keeps its column. It never moves down,
        // sideways, or across a ten boundary. The RIGHT tail is
        // different by design: its ones sit on their matches in the
        // left tail (see the alignment check below), so they move
        // when the left tail's shape changes — but the right TENS
        // keep their exact slots, like the left's.
        const prevById = new Map(previous[side].map(o => [o.id, o]));
        for (const o of p[side]) {
          const before = prevById.get(o.id);
          assert(before, 'survivor was present before');
          if (side === 'right' && before.group === 'one') continue; // aligned to its match, not to its old slot
          assert(o.y <= before.y, 'no survivor moves down');
          assert(o.y >= before.y - 1, 'no survivor moves up more than one row (the ones-row re-anchor)');
          if (o.y === before.y - 1) {
            assert.equal(before.group, 'one', 'only a tail one re-anchors');
            assert.equal(o.x, before.x, 'a re-anchored one keeps its column');
          } else {
            assert.deepEqual([o.x, o.y], [before.x, before.y], 'unaffected survivors stay in their exact slot');
          }
        }
        // The removed ids are the bottom group: for a whole-group
        // move they are one (or more) complete bottom ten-rows; for
        // a one they are the tail's right end.
        if (amount >= 10 && amount % 10 === 0) {
          const rows = new Set(removed.map(id => prevById.get(id).y));
          assert.equal(rows.size, amount / 10, 'a whole-group cancel removes whole bottom rows');
          const maxY = Math.max(...previous[side].map(o => o.y));
          assert(rows.has(maxY - (previous[side].some(o => o.group === 'one') ? 1 : 0)) || rows.has(maxY),
            'the removed rows are the bottom ten rows');
        }
        if (amount === 1) {
          const lastPrev = previous[side][previous[side].length - 1];
          assert.equal(removed[0], lastPrev.id, 'a one cancels from the tail\'s right end');
        }
      }
    }
    assert.equal(p.left.length - p.right.length, a - b);
    if (state.right < 10) {
      const matches = p.left.slice(-state.right || p.left.length);
      assert.deepEqual(p.right.map(o => [o.x, o.y]), matches.map(o => [o.x, o.y]));
    }
    previous = p; states++;
  });
}
for (const [a, b] of [[78, 35], [59, 25], [42, 17], [999, 998], [999, 999], [999, 0]]) {
  const s = E.solve(a, b);
  s.states.forEach((st, i) => { const p = L.plan(s, i); assert.equal(p.left.length, st.left); assert.equal(p.right.length, st.right); });
}
const s = E.solve(78, 35), before = L.plan(s, 3, true), after = L.plan(s, 3);
assert(before.right.every(o => o.y === 0)); assert(after.right.every(o => o.y === 4));
assert.deepEqual(after.left.slice(-8).map(o => o.x), [0, 1, 2, 3, 4, 5, 6, 7]);
for (let i = 4; i <= 8; i++) assert.deepEqual(L.plan(s, i).left.slice(40, 43).map(o => [o.x, o.y]), [[0, 4], [1, 4], [2, 4]]);

// 41-17, the reported bug: the first 10-cancel removes the BOTTOM
// ten on each side (left ids 30-39, right ids 0-9); the three tens
// above keep their rows and the single one re-anchors one row up.
{
  const sol = E.solve(41, 17);
  assert.deepEqual(L.removingIds(sol, 0), { left: [30, 31, 32, 33, 34, 35, 36, 37, 38, 39], right: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] });
  const p0 = L.plan(sol, 0), p1 = L.plan(sol, 1);
  const byId0 = new Map(p0.left.map(o => [o.id, o]));
  for (const o of p1.left) {
    if (o.id < 30) assert.deepEqual([o.x, o.y], [byId0.get(o.id).x, byId0.get(o.id).y], `left id ${o.id} keeps its slot`);
    if (o.id === 40) assert.deepEqual([o.x, o.y], [0, 3], 'the single one re-anchors below the lowest remaining ten');
  }
  // The ones phase breaks the bottom remaining ten (ids 20-29):
  // the tail is those ten plus the original one, and it shrinks
  // from the right — after the first one-cancel the survivors are
  // ids 20-28 in the same slots, and the unmatched ones never move.
  const p2 = L.plan(sol, 2);
  assert.deepEqual(p1.left.filter(o => o.group === 'one').map(o => o.id), [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 40]);
  assert.deepEqual(L.removingIds(sol, 1), { left: [40], right: [16] });
  const byId1 = new Map(p1.left.map(o => [o.id, o]));
  for (const o of p2.left) assert.deepEqual([o.x, o.y], [byId1.get(o.id).x, byId1.get(o.id).y], `left id ${o.id} stays put through a one-cancel`);
  assert.deepEqual(p2.left.filter(o => o.group === 'one').map(o => o.id), [20, 21, 22, 23, 24, 25, 26, 27, 28, 29]);
  // Play 41-17 to the end: no survivor ever crosses a ten boundary.
  let prev = null;
  sol.states.forEach((st, i) => {
    const p = L.plan(sol, i);
    if (prev) {
      const prevById = new Map(prev.left.map(o => [o.id, o]));
      for (const o of p.left) {
        const b = prevById.get(o.id);
        assert(Math.floor(b.y) === Math.floor(o.y) || (b.group === 'one' && o.y === b.y - 1),
          `41-17 step ${i}: left id ${o.id} stays in its row or re-anchors one row`);
      }
    }
    prev = p;
  });
}
// 100-1: the bottom ten of the hundred breaks; the other nine tens
// keep their rows. 100-20: the bottom two tens leave intact.
{
  const s100 = E.solve(100, 1);
  assert.deepEqual(L.removingIds(s100, 0), { left: [99], right: [0] });
  const q0 = L.plan(s100, 0), q1 = L.plan(s100, 1);
  const qById = new Map(q0.left.map(o => [o.id, o]));
  for (const o of q1.left) {
    if (o.id < 90) assert.deepEqual([o.x, o.y], [qById.get(o.id).x, qById.get(o.id).y]);
  }
  assert.deepEqual(q1.left.filter(o => o.group === 'one').map(o => o.id), [90, 91, 92, 93, 94, 95, 96, 97, 98]);
  const s20 = E.solve(100, 20);
  assert.deepEqual(L.removingIds(s20, 0).left, [90, 91, 92, 93, 94, 95, 96, 97, 98, 99]);
  const r1 = L.plan(s20, 1);
  assert(r1.left.every(o => o.y <= 8), '100-20 leaves the top nine tens in place');
}
// 10-3: a ten breaks from the bottom; the tail shrinks from the
// right and the unmatched ones never move.
{
  const s103 = E.solve(10, 3);
  const t1 = L.plan(s103, 1);
  assert.deepEqual(t1.left.filter(o => o.group === 'one').map(o => o.id), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(L.removingIds(s103, 1).left, [8]);
  const t2 = L.plan(s103, 2);
  assert.deepEqual(t2.left.filter(o => o.group === 'one').map(o => o.id), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(t2.left.filter(o => o.group === 'one').map(o => [o.x, o.y]),
    t1.left.filter(o => o.group === 'one').slice(0, 8).map(o => [o.x, o.y]));
}
// 50-20: the bottom two tens leave; the top three tens stay.
{
  const s50 = E.solve(50, 20);
  assert.deepEqual(L.removingIds(s50, 0).left.slice(0, 10), [40, 41, 42, 43, 44, 45, 46, 47, 48, 49]);
  const u1 = L.plan(s50, 1);
  assert(u1.left.every(o => o.id < 40 && o.y <= 3));
}
// 99-1: same bottom-ten break as 100-1, one row up the hundred.
{
  const s99 = E.solve(99, 1);
  assert.deepEqual(L.removingIds(s99, 0), { left: [98], right: [0] });
  const v1 = L.plan(s99, 1);
  assert.deepEqual(v1.left.filter(o => o.group === 'one').map(o => o.id), [90, 91, 92, 93, 94, 95, 96, 97]);
}
// A hundred-cancel removes the bottom hundred, intact.
{
  const sH = E.solve(250, 100);
  assert.equal(L.removingIds(sH, 0).left.length, 100);
  assert.deepEqual(L.removingIds(sH, 0).left.slice(0, 10), [150, 151, 152, 153, 154, 155, 156, 157, 158, 159]);
  const w1 = L.plan(sH, 1);
  assert(w1.left.every(o => o.id < 150), 'the top hundred and the five tens above it survive a bottom-hundred cancel');
  assert(w1.left.filter(o => o.group === 'ten').length === 150, 'the surviving groups are still fifteen ten-rows');
}
// Beat order: denomination chunks are intact groups even in a
// mixed/borrow move, where display order slices across rows.
{
  const sol = { a: 44, b: 37, moves: [35],
    states: [{ left: 44, right: 37 }, { left: 9, right: 2 }] };
  const beat = L.removingBeatIds(sol, 0);
  assert.deepEqual(beat.left.slice(0, 10), [30,31,32,33,34,35,36,37,38,39]);
  assert.deepEqual(beat.left.slice(10, 20), [20,21,22,23,24,25,26,27,28,29]);
  assert.deepEqual(beat.left.slice(20, 30), [10,11,12,13,14,15,16,17,18,19]);
  assert.deepEqual(beat.left.slice(30), [40,41,42,43,9],
    'ones: tail segment, then the opened ten segment');
  assert.deepEqual([...beat.left].sort((x,y)=>x-y),
    [...L.removingIds(sol, 0).left].sort((x,y)=>x-y), 'same set as display order');
  assert.deepEqual(beat.right.slice(30), [32,33,34,35,36]);
  const borrow = { a: 43, b: 28, moves: [15],
    states: [{ left: 43, right: 28 }, { left: 28, right: 13 }] };
  assert.deepEqual(L.removingBeatIds(borrow, 0).left.slice(10), [40,41,42,28,29]);
}
console.log(`Layout: ${states} states verified; counts, identity, bottom-cancel stability, alignment, regrouping and 999 edge cases passed.`);
