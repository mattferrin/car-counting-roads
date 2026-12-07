/* Unified grouping model — tests.
 * Run:  node grouping.test.cjs
 * Covers every section-10 case at the model level: the paired
 * compose/decompose cases (3+2=5, 7+3=10, 9+1=10, 30+20=50, 49+1=50,
 * 80+20=100, 99+1=100 and their reverses), whole-group transfers
 * needing no decomposition, transfers crossing no boundary,
 * multi-boundary 99<->100, unaffected hundreds, reversibility,
 * conservation, and numeric steps at the correct unit scale.
 */
'use strict';
const assert = require('node:assert/strict');
const G = require('./grouping');

let checked = 0;
function ids(n) { return Array.from({ length: n }, (_, i) => i); }

/* --- decompose ---------------------------------------------------------- */
assert.deepEqual(G.decompose(99),
  [{ size: 50, count: 1 }, { size: 10, count: 4 }, { size: 5, count: 1 }, { size: 1, count: 4 }]);
assert.deepEqual(G.decompose(100), [{ size: 100, count: 1 }]);
assert.deepEqual(G.decompose(0), []);
assert.deepEqual(G.decompose(5), [{ size: 5, count: 1 }]);
assert.deepEqual(G.decompose(7), [{ size: 5, count: 1 }, { size: 1, count: 2 }]);
assert.deepEqual(G.decompose(10), [{ size: 10, count: 1 }]);
assert.deepEqual(G.decompose(49),
  [{ size: 10, count: 4 }, { size: 5, count: 1 }, { size: 1, count: 4 }]);
assert.deepEqual(G.decompose(50), [{ size: 50, count: 1 }]);
assert.deepEqual(G.decompose(200), [{ size: 100, count: 2 }]);
assert.deepEqual(G.decompose(3), [{ size: 1, count: 3 }]);
assert.throws(() => G.decompose(-1), /whole number/);
assert.throws(() => G.decompose(1.5), /whole number/);
assert.throws(() => G.decompose('99'), /whole number/);
checked++;

/* --- groupsFor: tree shape ---------------------------------------------- */
{
  const t = G.groupsFor(0, []);
  assert.deepEqual(t, { size: 0, level: 0, ids: [], children: [], complete: false });
  const five = G.groupsFor(5, ids(5));
  assert.equal(five.size, 5);
  assert.equal(five.level, 1);
  assert.equal(five.complete, true);
  assert.equal(five.children.length, 1);
  assert.equal(five.children[0].size, 5);
  assert.equal(five.children[0].complete, true);
  assert.equal(five.children[0].children.length, 5);
  assert(five.children[0].children.every(c => c.size === 1 && c.children === null && c.complete === true));
  assert.deepEqual(five.children[0].children.map(c => c.ids[0]), [0, 1, 2, 3, 4]);
  // A partial five: the remainder rides as one incomplete group.
  const three = G.groupsFor(3, ids(3));
  assert.equal(three.complete, false);
  assert.equal(three.children.length, 1);
  assert.equal(three.children[0].size, 5);
  assert.equal(three.children[0].complete, false);
  assert.deepEqual(three.children[0].ids, [0, 1, 2]);
  assert.equal(three.children[0].children.length, 3);
  const ten = G.groupsFor(10, ids(10));
  assert.equal(ten.complete, true);
  assert.equal(ten.children.length, 1);
  assert.equal(ten.children[0].size, 10);
  assert.deepEqual(ten.children[0].children.map(c => c.size), [5, 5]);
  assert(ten.children[0].children.every(c => c.complete));
  const seven = G.groupsFor(7, ids(7));
  assert.equal(seven.complete, false);
  assert.equal(seven.children.length, 2);
  assert.deepEqual(seven.children.map(c => [c.size, c.complete]), [[5, true], [5, false]]);
  assert.deepEqual(seven.children[1].ids, [5, 6]);
  // A hundred nests fifty -> ten -> five -> one.
  const hundred = G.groupsFor(100, ids(100));
  assert.equal(hundred.complete, true);
  assert.equal(hundred.children.length, 1);
  const h = hundred.children[0];
  assert.equal(h.size, 100);
  assert.deepEqual(h.children.map(c => c.size), [50, 50]);
  assert.deepEqual(h.children[0].children.map(c => c.size), [10, 10, 10, 10, 10]);
  assert.deepEqual(h.children[0].children[0].children.map(c => c.size), [5, 5]);
  // 110: a hundred plus a ten; the root is not one single group.
  const t110 = G.groupsFor(110, ids(110));
  assert.equal(t110.complete, false);
  assert.deepEqual(t110.children.map(c => c.size), [100, 10]);
  assert.throws(() => G.groupsFor(3, [0, 1]), /length n/);
  assert.throws(() => G.groupsFor(3, [0, 1, 1]), /unique ids/);
  assert.throws(() => G.groupsFor(-1, []), /whole number/);
  checked++;
}

/* --- groupsFor: conservation (every id exactly once, total kept) -------- */
function leafIds(node, out) {
  if (node.size === 1) { out.push(node.ids[0]); return; }
  node.children.forEach(c => leafIds(c, out));
}
function assertPartition(n) {
  const t = G.groupsFor(n, ids(n));
  const leaves = [];
  t.children.forEach(c => leafIds(c, leaves));
  assert.equal(leaves.length, n, `leaf count ${n}`);
  assert.deepEqual([...leaves].sort((a, b) => a - b), ids(n), `partition ${n}`);
  assert.deepEqual(t.ids, ids(n), `root ids ${n}`);
  // Every internal node's ids are exactly its leaves, in order.
  (function check(node) {
    if (node.size === 1) return;
    const got = [];
    node.children.forEach(c => leafIds(c, got));
    assert.deepEqual(got, node.ids, `node ids ${node.size} at ${n}`);
    node.children.forEach(check);
  })(t);
}
for (let n = 0; n <= 200; n++) assertPartition(n);
for (const n of [3, 5, 7, 9, 10, 29, 30, 49, 50, 80, 99, 100, 110, 160, 200]) assertPartition(n);
checked++;

/* --- groupMembership ------------------------------------------------------ */
{
  const m100 = G.groupMembership(100, ids(100));
  assert(Object.values(m100).every(v => JSON.stringify(v) === '[5,10,50,100]'),
    'every id in a hundred is inside [5,10,50,100]');
  // Unaffected hundreds: ids 0..99 keep membership [5,10,50,100]
  // across 100 -> 110 when they are the first 100 ids.
  const m110 = G.groupMembership(110, ids(110));
  for (let i = 0; i < 100; i++) {
    assert.deepEqual(m110[i], [5, 10, 50, 100], `id ${i} keeps its hundred membership at 110`);
  }
  for (let i = 100; i < 110; i++) assert.deepEqual(m110[i], [5, 10], `id ${i} is in the new ten at 110`);
  const m7 = G.groupMembership(7, ids(7));
  for (let i = 0; i < 7; i++) assert.deepEqual(m7[i], [5], `id ${i} is in a five at 7`);
  const m99 = G.groupMembership(99, ids(99));
  assert.deepEqual(m99[0], [5, 10, 50], 'id 0 at 99 is in a ten inside the fifty');
  assert.deepEqual(m99[49], [5, 10, 50], 'id 49 at 99 is the last id of the fifty');
  assert.deepEqual(m99[50], [5, 10], 'id 50 at 99 is in a ten outside the fifty');
  assert.deepEqual(m99[90], [5], 'id 90 at 99 is in the standalone five');
  assert.deepEqual(m99[95], [5], 'id 95 at 99 is in the partial five only');
  assert.deepEqual(G.groupMembership(0, []), {});
  checked++;
}

/* --- Boundary events: every section-10 paired case ---------------------- */
function assertPair(before, after, composeBoundaries, decomposeBoundaries) {
  assert.deepEqual(G.completedBoundaries(before, after), composeBoundaries,
    `completed ${before}->${after}`);
  assert.deepEqual(G.openedBoundaries(after, before), decomposeBoundaries,
    `opened ${after}->${before}`);
  assert.deepEqual(G.diff(before, after),
    { direction: composeBoundaries.length ? 'compose' : 'none', boundaries: composeBoundaries, from: before, to: after },
    `diff ${before}->${after}`);
  assert.deepEqual(G.diff(after, before),
    { direction: decomposeBoundaries.length ? 'decompose' : 'none', boundaries: decomposeBoundaries, from: after, to: before },
    `diff ${after}->${before}`);
  checked++;
}
// 3+2=5 & 5-2=3
assertPair(3, 5, [5], [5]);
// 7+3=10 & 10-3=7 — the five at 5 was already complete, so only [10].
assertPair(7, 10, [10], [10]);
// 9+1=10 & 10-1=9
assertPair(9, 10, [10], [10]);
// 30+20=50 & 50-20=30
assertPair(30, 50, [50], [50]);
// 49+1=50 & 50-1=49
assertPair(49, 50, [50], [50]);
// 80+20=100 & 100-20=80 — the hundred completes, so the cascade reports.
assertPair(80, 100, [50, 100], [100, 50]);
// 99+1=100 & 100-1=99 — multi-boundary: the whole cascade, both ways.
assertPair(99, 100, [5, 10, 50, 100], [100, 50, 10, 5]);
// Whole-group transfers needing no decomposition.
assert.deepEqual(G.diff(40, 50).boundaries, [50]);
assert.equal(G.diff(40, 50).direction, 'compose');
assert.deepEqual(G.diff(60, 50).boundaries, [50]);
assert.equal(G.diff(60, 50).direction, 'decompose');
// Transfers crossing no boundary: no event, but the steps still step.
assert.deepEqual(G.diff(12, 14), { direction: 'none', boundaries: [], from: 12, to: 14 });
assert.deepEqual(G.diff(12, 12), { direction: 'none', boundaries: [], from: 12, to: 12 });
// Single-boundary spot checks.
assert.deepEqual(G.completedBoundaries(29, 30), [10]);
assert.deepEqual(G.openedBoundaries(30, 29), [10]);
assert.deepEqual(G.completedBoundaries(0, 5), [5]);
assert.deepEqual(G.openedBoundaries(5, 0), [5]);
assert.deepEqual(G.completedBoundaries(0, 100), [5, 10, 50, 100]);
assert.deepEqual(G.openedBoundaries(100, 0), [100, 50, 10, 5]);
assert.deepEqual(G.completedBoundaries(10, 7), []);
assert.deepEqual(G.openedBoundaries(7, 10), []);
assert.throws(() => G.completedBoundaries(-1, 5), /whole number/);
assert.throws(() => G.diff(3.5, 5), /whole number/);
checked++;

/* --- Reversibility -------------------------------------------------------- */
for (const size of G.HIERARCHY) {
  assert.deepEqual(G.intermediateStates(size, 'decompose'),
    G.intermediateStates(size, 'compose').slice().reverse(),
    `intermediateStates reverse exactly at ${size}`);
  const compose = G.boundaryTransform(size, 'compose');
  const decompose = G.boundaryTransform(size, 'decompose');
  assert.deepEqual(compose.frames.map(f => f.progress), [0, 0.25, 0.5, 0.75, 1]);
  assert.deepEqual(compose.frames.map(f => f.phase),
    ['open', 'forming', 'forming', 'forming', 'closed']);
  assert.deepEqual(decompose.frames, compose.frames.slice().reverse(),
    `boundaryTransform frames reverse exactly at ${size}`);
  assert.deepEqual(decompose.frames.map(f => f.progress), [1, 0.75, 0.5, 0.25, 0]);
  assert.equal(compose.size, size);
  assert.equal(compose.direction, 'compose');
  assert.equal(decompose.direction, 'decompose');
  assert.deepEqual(G.intermediateStates(size, 'compose'), [0, 0.25, 0.5, 0.75, 1]);
}
assert.throws(() => G.boundaryTransform(20, 'compose'), /boundary size/);
assert.throws(() => G.boundaryTransform(10, 'sideways'), /direction/);
assert.throws(() => G.intermediateStates(7, 'compose'), /boundary size/);
checked++;

/* --- numericSteps at the correct unit scale ------------------------------- */
assert.deepEqual(G.numericSteps(3, 5, 1),
  [{ from: 3, to: 4, unit: 1 }, { from: 4, to: 5, unit: 1 }]);
assert.deepEqual(G.numericSteps(30, 50, 10),
  [{ from: 30, to: 40, unit: 10 }, { from: 40, to: 50, unit: 10 }]);
assert.deepEqual(G.numericSteps(50, 100, 50), [{ from: 50, to: 100, unit: 50 }]);
assert.deepEqual(G.numericSteps(5, 3, 1),
  [{ from: 5, to: 4, unit: 1 }, { from: 4, to: 3, unit: 1 }]);
assert.deepEqual(G.numericSteps(50, 30, 10),
  [{ from: 50, to: 40, unit: 10 }, { from: 40, to: 30, unit: 10 }]);
assert.deepEqual(G.numericSteps(5, 5, 1), []);
assert.deepEqual(G.numericSteps(100, 99, 1), [{ from: 100, to: 99, unit: 1 }]);
// 50 as one 50-step, never 50 ones.
assert.equal(G.numericSteps(50, 100, 50).length, 1);
assert.equal(G.numericSteps(0, 100, 50).length, 2);
assert.equal(G.numericSteps(0, 100, 10).length, 10);
assert.deepEqual(G.composeNumeric(3, 2, 1), G.numericSteps(3, 5, 1));
assert.deepEqual(G.decomposeNumeric(5, 2, 1), G.numericSteps(5, 3, 1));
assert.deepEqual(G.composeNumeric(30, 20, 10), G.numericSteps(30, 50, 10));
assert.deepEqual(G.decomposeNumeric(100, 20, 10), G.numericSteps(100, 80, 10));
assert.throws(() => G.numericSteps(3, 5, 10), /divisible by unit/);
assert.throws(() => G.numericSteps(3, 5, 0), /whole unit/);
assert.throws(() => G.decomposeNumeric(3, 5, 1), /whole number/);
checked++;

/* --- compositionEvent: genuine events from group-count changes --------- */
/* Every brief example, both directions, plus the cases endpoint
 * divisibility gets wrong and the whole-group transfers it must drop. */
function assertEvent(before, after, amount, direction, boundaries) {
  assert.deepEqual(G.compositionEvent(before, after, amount),
    { direction: direction, boundaries: boundaries, from: before, to: after },
    `compositionEvent ${before}->${after} by ${amount}`);
  checked++;
}
assertEvent(3, 5, 2, 'compose', [5]);
assertEvent(5, 3, 2, 'decompose', [5]);
assertEvent(7, 10, 3, 'compose', [10]);
assertEvent(10, 7, 3, 'decompose', [10]);
assertEvent(9, 10, 1, 'compose', [10]);
assertEvent(10, 9, 1, 'decompose', [10]);
assertEvent(30, 50, 20, 'compose', [50]);
assertEvent(50, 30, 20, 'decompose', [50]);
assertEvent(40, 50, 10, 'compose', [50]);
assertEvent(50, 40, 10, 'decompose', [50]);
assertEvent(49, 50, 1, 'compose', [50]);
assertEvent(50, 49, 1, 'decompose', [50]);
assertEvent(80, 100, 20, 'compose', [50, 100]);
assertEvent(100, 80, 20, 'decompose', [100, 50]);
assertEvent(90, 100, 10, 'compose', [50, 100]);
assertEvent(100, 90, 10, 'decompose', [100, 50]);
assertEvent(99, 100, 1, 'compose', [5, 10, 50, 100]);
assertEvent(100, 99, 1, 'decompose', [100, 50, 10, 5]);
// Endpoint divisibility misses these; the group-count rule catches them:
// a ten forms mid-move (8 -> 12 by 4), a fifty is crossed without
// landing on it (45 -> 60 by 15).
assertEvent(8, 12, 4, 'compose', [10]);
assertEvent(12, 8, 4, 'decompose', [10]);
assertEvent(45, 60, 15, 'compose', [50]);
assertEvent(60, 45, 15, 'decompose', [50]);
// Whole-group transfers: nothing genuinely composes or opens.
assertEvent(60, 50, 10, 'none', []);
assertEvent(50, 60, 10, 'none', []);
assertEvent(100, 200, 100, 'none', []);
assertEvent(200, 100, 100, 'none', []);
assertEvent(0, 5, 5, 'none', []);
assertEvent(0, 100, 100, 'none', []);
assertEvent(12, 14, 2, 'none', []);
assertEvent(14, 12, 2, 'none', []);
assertEvent(13, 10, 3, 'none', []);
assertEvent(7, 5, 2, 'none', []);
assertEvent(15, 10, 5, 'none', []);
assertEvent(36, 40, 4, 'compose', [10]);
assertEvent(84, 104, 20, 'compose', [50, 100]);
assertEvent(25, 22, 3, 'decompose', [5]);
assertEvent(41, 45, 4, 'compose', [5]);
// A 5-move carries a whole five, so the five at 15 is the arriving
// group itself, not a composition — the Addition Quest still gives
// it the half-ten landing mark via the legacy fallback (a fresh
// five forming from arriving ones), but the model says 'none'.
assertEvent(10, 15, 5, 'none', []);
assertEvent(12, 12, 2, 'none', []);
assert.throws(() => G.compositionEvent(3, 5, 0), /amount/);
assert.throws(() => G.compositionEvent(-1, 5, 2), /whole number/);

/* --- stageFrames / stageAt: one ladder, both directions ------------------ */
for (const size of G.HIERARCHY) {
  const composeStages = G.stageFrames(size, 'compose');
  const decomposeStages = G.stageFrames(size, 'decompose');
  assert.deepEqual(composeStages.map(f => f.progress), [0, 0.25, 0.5, 0.75, 1]);
  assert.deepEqual(composeStages.map(f => f.stage),
    ['approach', 'approach', 'pause', 'fuse', 'settle'],
    `compose stages at ${size}`);
  // Decompose is the same ladder reversed: same progress values in
  // reverse order, stage names mirrored (fuse <-> separate,
  // approach <-> depart, pause/settle shared).
  assert.deepEqual(decomposeStages.map(f => f.progress), [1, 0.75, 0.5, 0.25, 0]);
  assert.deepEqual(decomposeStages.map(f => f.stage),
    ['settle', 'separate', 'pause', 'depart', 'depart'],
    `decompose stages at ${size}`);
  assert.deepEqual(G.boundaryTransform(size, 'compose').stages, composeStages,
    `boundaryTransform carries the compose stages at ${size}`);
  assert.deepEqual(G.boundaryTransform(size, 'decompose').stages, decomposeStages,
    `boundaryTransform carries the decompose stages at ${size}`);
  // The pause is the one shared waypoint: both directions hold at 0.5.
  assert.equal(G.stageAt(0.5, 'compose'), 'pause');
  assert.equal(G.stageAt(0.5, 'decompose'), 'pause');
  assert.equal(G.stageAt(0, 'compose'), 'approach');
  assert.equal(G.stageAt(0.25, 'compose'), 'approach');
  assert.equal(G.stageAt(0.75, 'compose'), 'fuse');
  assert.equal(G.stageAt(1, 'compose'), 'settle');
  assert.equal(G.stageAt(1, 'decompose'), 'settle');
  assert.equal(G.stageAt(0.75, 'decompose'), 'separate');
  assert.equal(G.stageAt(0.25, 'decompose'), 'depart');
  assert.equal(G.stageAt(0, 'decompose'), 'depart');
}
assert.throws(() => G.stageFrames(20, 'compose'), /boundary size/);
assert.throws(() => G.stageFrames(10, 'sideways'), /direction/);
assert.throws(() => G.stageAt(1.5, 'compose'), /progress/);
assert.throws(() => G.stageAt(0.5, 'sideways'), /direction/);
checked++;

/* --- isComplete ----------------------------------------------------------- */
assert.equal(G.isComplete(5, 5), true);
assert.equal(G.isComplete(10, 5), true);
assert.equal(G.isComplete(10, 10), true);
assert.equal(G.isComplete(100, 100), true);
assert.equal(G.isComplete(99, 100), false);
assert.equal(G.isComplete(0, 5), false);
assert.equal(G.isComplete(7, 5), false);
assert.equal(G.isComplete(50, 50), true);
assert.throws(() => G.isComplete(10, 0), /whole size/);
checked++;

console.log(`Grouping: ${checked} sections verified — decompose, tree shape, ` +
  `conservation 0..200, membership, all section-10 boundary pairs, ` +
  `reversibility, numeric steps at unit scale, isComplete.`);
