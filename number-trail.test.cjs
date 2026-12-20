'use strict';
/* One counting trail per move: each accepted mathematical move retires
 * the previous move's trail in both lanes and starts fresh at the
 * pre-move quantities. All denomination segments of one move stay in
 * that move's trail; the completed trail persists until the next move.
 * Real source modules with a minimal DOM double for the view lifecycle,
 * plus source-contract checks that every controller begins the move
 * before geometry/directions and hidden (countPlan=null) paths are
 * untouched. Browser integration (real clicks, layout shift) is
 * verified separately with screenshots. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const V = require('./counting-presentation.js');
const P = require('./counting-plan.js');
const M = require('./free-play-state.js');

class Node {
  constructor(doc) {
    this.ownerDocument = doc; this.dataset = {}; this.style = {};
    this.children = []; this.parentNode = null;
    this.classList = { add() {}, remove() {}, toggle() {} };
  }
  setAttribute() {}
  appendChild(n) {
    if (n.parentNode) n.parentNode.removeChild(n);
    this.children.push(n); n.parentNode = this; return n;
  }
  removeChild(n) {
    this.children = this.children.filter(x => x !== n);
    n.parentNode = null; return n;
  }
  set innerHTML(v) { for (const n of this.children) n.parentNode = null; this.children = []; }
  get offsetWidth() { return 1; }
}
const doc = { createElement() { return new Node(doc); } };
const view = () => V.createView({ board: new Node(doc) });

let assertions = 0, moves = 0, beats = 0;
function eq(a, b, why) { assertions++; assert.deepEqual(a, b, why); }
function step(v, p, apply) {
  v.beginMove(p);
  eq(v.snapshot().endpoints, [p.start], 'fresh origin at pre-move quantities');
  eq(v.snapshot().brackets, [], 'fresh brackets');
  v.setDirections(p);
  for (const seg of p.segments) {
    v.revealInitial(seg, p);
    for (const b of seg.beats) { if (apply) apply(b); v.revealBeat(b); beats++; }
  }
  v.finish();
  const snap = v.snapshot();
  eq(snap.endpoints, [p.start, ...p.beats.map(b => b.after)],
    'only this move\u2019s endpoints remain');
  eq(snap.brackets.reduce((n, b) => n + b.label, 0), p.amount,
    'brackets sum to this move only');
  eq(snap.endpoints.at(-1), p.end, 'final quantity');
  moves++;
}

/* Solve plans: consecutive moves in both operations, mixed
 * denominations (17 crosses a ten boundary). */
for (const operation of ['addition', 'subtraction']) {
  for (const amount of [1, 5, 10, 17, 39]) {
    const v = view(); let a = 80, b = 60; v.reset(a, b);
    for (const n of [amount, 1, 5]) {
      if (n > Math.min(a, b)) continue;
      const p = P.plan({ operation, left: a, right: b, amount: n, destSide: 'left' });
      step(v, p); a = p.end.left; b = p.end.right;
    }
  }
}

/* Explore: all six road actions in both operations; an invalid move
 * retains the completed trail; operation switch resets as before. */
for (const operation of ['addition', 'subtraction']) {
  for (const kind of Object.keys(M.vectors)) {
    const v = view(); let s = M.create(50, 50, 100, operation); v.reset(50, 50);
    for (const n of [17, 5, 1]) {
      const p = M.plan(s, kind, n, P); if (!p) continue;
      step(v, p, b => { s = M.applyBeat(s, b); });
      eq([s.left.length, s.right.length], [p.end.left, p.end.right],
        'Explore actual state');
    }
    const prior = v.snapshot();
    eq(M.plan(s, kind, 101, P), null, 'invalid move rejected');
    eq(v.snapshot(), prior, 'invalid/blocked move retains trail');
    const other = operation === 'addition' ? 'subtraction' : 'addition';
    s = M.change(s, other); v.reset(s.left.length, s.right.length);
    eq(v.snapshot().endpoints,
      [{ left: s.left.length, right: s.right.length }],
      'operation switch reset unchanged');
  }
}

/* Defensive first-segment reset (caller omitted beginMove), hidden
 * sync, and speech continuation preservation. */
{
  const v = view(); v.reset(10, 46);
  const p = P.planMovement({ operation: 'addition', left: 10, right: 46, amount: 5, direction: { left: 0, right: -1 } });
  step(v, p);
  const q = P.planMovement({ operation: 'addition', left: 10, right: 41, amount: 3, direction: { left: 0, right: -1 } });
  v.setDirections(q); v.revealInitial(q.segments[0], q);
  eq(v.snapshot().endpoints, [q.start], 'fallback first segment retires old trail');
  q.beats.forEach(b => v.revealBeat(b));
  eq(v.snapshot().endpoints, [q.start, ...q.beats.map(b => b.after)],
    'fallback leaves no stale endpoints');
  v.sync(10, 35);
  eq(v.snapshot().endpoints, [{ left: 10, right: 35 }],
    'hidden/noncounting sync unchanged');
  eq(P.speech(q, p.continuation)[0].kind, 'beat',
    'speech continuation untouched');
}

/* Screenshot reproduction: enter 46, then remove 5 — the second trail
 * is 46->41 with a single bracket of 5, not the cumulative history. */
{
  const shot = view(); let s = M.create(10, 0, 100, 'addition'); shot.reset(10, 0);
  for (const [kind, n] of [['enterRight', 46], ['leaveRight', 5]]) {
    const plan = M.plan(s, kind, n, P);
    step(shot, plan, b => { s = M.applyBeat(s, b); });
  }
  eq(shot.snapshot().endpoints.map(e => e.right), [46, 45, 44, 43, 42, 41],
    'screenshot trace');
  eq(shot.snapshot().brackets.map(b => b.label), [5], 'screenshot bracket');
}

/* Controller wiring: beginMove runs on the accepted visible move,
 * before geometry/focus/directions; hidden countPlan=null paths do
 * not call it. */
{
  const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
  const add = read('addition-quest.js');
  const can = read('cancellation-quest.js');
  const free = read('free-play-controller.js');
  assert.ok(add.includes('if (countPlan) ensureCountingView().beginMove(countPlan);'),
    'addition Solve begins a fresh trail only for visible moves'); assertions++;
  assert.ok(can.includes('if (countPlan) ensureCountingView().beginMove(countPlan);'),
    'subtraction Solve begins a fresh trail only for visible moves'); assertions++;
  assert.ok(add.indexOf('beginMove(countPlan)') <
    add.indexOf('window.AdditionLayout.plan(solution, stepIndex + 1)'),
    'addition beginMove precedes geometry planning'); assertions++;
  assert.ok(can.indexOf('beginMove(countPlan)') < can.indexOf('focusMeeting();'),
    'subtraction beginMove precedes focus/geometry'); assertions++;
  assert.ok(free.includes('B.view.beginMove(plan);B.view.setDirections(plan'),
    'Explore begins the move before setDirections'); assertions++;
}

console.log(`Number trail passed: ${moves} moves, ${beats} beats, ${assertions} assertions (fresh trail per accepted move, segments together, invalid retains, hidden/speech untouched).`);
