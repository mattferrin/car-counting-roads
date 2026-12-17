/* Flexible hierarchical movement — independent oracle tests.
 * Run: node flexible-hierarchical-moves.test.cjs
 *
 * The oracle below is written from the movement contract, not from
 * the modules' candidate tables: legality is brute-forced boundary
 * by boundary, landmark amounts are found by searching for the
 * nearest landing that satisfies each landmark definition, and
 * selection reserves one representative per priority tier before
 * filling. It is checked against addition-moves.js and
 * strategic-moves.js over every addition state with total <= 200,
 * every subtraction state with left <= 250, targeted states up to
 * 999, and every state reachable from the quest problem ranges.
 *
 * Contract: half-group landmarks (5, 50) are optional; full-group
 * boundaries (10, 100) require stopping. A ones-based move may not
 * skip a ten strictly between either operand's start and landing;
 * a tens-based move, evaluated on tens components with the ones
 * digit preserved, may not skip a hundred; whole-hundred moves are
 * exempt. Landing on or departing from a boundary is legal.
 * Choice priority: one; ones reaching a ten; one intact ten; the
 * whole hundreds component (subtraction, preserved); tens reaching
 * a hundred; legal finishing; optional five/fifty landmarks fill.
 * At most four buttons, deduplicated, ascending; ties smaller first.
 */
'use strict';
const assert = require('node:assert/strict');
const A = require('./addition-moves.js');
const S = require('./strategic-moves.js');

let checks = 0;
function check(actual, expected, label) { assert.equal(actual, expected, label); checks++; }
function ok(value, label) { assert.ok(value, label); checks++; }
function deep(actual, expected, label) { assert.deepEqual(actual, expected, label); checks++; }
function aks(l, r, config) { return A.selectMoves({ left: l, right: r }, config).offered.map(m => m.k); }
function sks(l, r, config) { return S.selectMoves({ left: l, right: r }, config).offered.map(m => m.k); }

/* --- Acceptance examples, verbatim from the brief --- */
deep(aks(14, 7), [1, 2, 6], '14+7 offers 1, 2, 6 (crossing five is optional)');
deep(aks(7, 14), [1, 2, 6], '7+14 mirrors 14+7');
ok(aks(41, 9).includes(4) && aks(41, 9).includes(9) && aks(41, 9).includes(1),
  '41+9 permits 4 and 9 alongside 1');
ok(aks(9, 41).includes(4) && aks(9, 41).includes(9) && aks(9, 41).includes(1),
  '9+41 mirrors 41+9');
deep(sks(14, 7), [1, 2, 4], '14-7 offers 1, 2, 4');
deep(sks(20, 8), [1, 3, 5, 8], '20-8 permits 1, 3, 5, 8 (legal finish among choices)');
ok(!sks(32, 27).includes(7), '32-27 prohibits 7 (skips 30)');
ok([2, 10, 20].every(k => sks(32, 27).includes(k)), '32-27 permits 2, 10 and 20');
ok(sks(40, 19).includes(9), '40-19 permits 9, visibly opening the left ten');
ok(aks(70, 40).includes(30), '70+40 permits 30, forming one hundred without a fifty stop');
ok(aks(40, 70).includes(30), '40+70 mirrors 70+40');
ok(aks(74, 37).includes(30), '74+37 permits 30, preserving the four destination ones');
ok(aks(37, 74).includes(30), '37+74 mirrors 74+37');
ok(!aks(90, 40).includes(20), '90+40 prohibits 20 (skips the hundred boundary)');
ok(!aks(40, 90).includes(20), '40+90 mirrors 90+40');

/* --- Boundary predicate literals (brute-force oracle helpers) --- */
function skipsTen(from, to) {
  const lo = Math.min(from, to), hi = Math.max(from, to);
  for (let b = Math.ceil((lo + 1) / 10) * 10; b < hi; b += 10) return true;
  return false;
}
function legalMove(k, pairs) {
  if (k % 100 === 0) return true;
  return pairs.every(([from, to]) => k % 10 === 0
    ? !skipsTen(Math.floor(from / 10), Math.floor(to / 10))
    : !skipsTen(from, to));
}
check(skipsTen(13, 17), false, '13 -> 17 crosses only the optional five');
check(skipsTen(13, 21), true, '13 -> 21 skips the mandatory ten at 20');
check(skipsTen(14, 20), false, 'landing on a ten is legal');
check(skipsTen(20, 14), false, 'departing a ten is legal');
check(skipsTen(20, 9), true, '20 -> 9 skips the ten at 10');
check(legalMove(30, [[70, 100], [40, 10]]), true, '70 -> 100 by tens crosses fifty, lands hundred');
check(legalMove(30, [[74, 104], [37, 7]]), true, '74 -> 104 preserves the ones digit');
check(legalMove(20, [[90, 110], [40, 20]]), false, '90 -> 110 skips the hundred');
check(legalMove(100, [[100, 200], [100, 0]]), true, 'whole hundred is exempt');
check(legalMove(9, [[40, 31], [19, 10]]), true, '40-19 moving 9 opens the ten, lands the right on 10');

/* --- Independent oracle: landmark search + tier selection --- */
/* Smallest k in 1..limit, stepping by `step`, whose landing for
 * `value` moved by `dir` (+1 up / -1 down) satisfies `lands`. */
function nearestAmount(value, dir, step, limit, lands) {
  for (let k = step; k <= limit; k += step) {
    const landing = value + dir * k;
    if (landing < 0) return 0;
    if (lands(landing)) return k;
  }
  return 0;
}
function oracleSelect(candidates, remaining, pairsFor, maxChoices) {
  const byK = new Map();
  for (const [k, priority] of candidates) {
    if (k < 1 || k > remaining) continue;
    if (!legalMove(k, pairsFor(k))) continue;
    if (!byK.has(k) || priority < byK.get(k)) byK.set(k, priority);
  }
  const all = [...byK.entries()].map(([k, priority]) => ({ k, priority }));
  const chosen = [];
  const take = move => {
    if (move && !chosen.includes(move.k) && chosen.length < maxChoices) chosen.push(move.k);
  };
  for (const tier of [1, 2, 3, 3.5, 4, 5]) {
    take(all.filter(m => m.priority === tier).sort((a, b) => a.k - b.k)[0]);
  }
  for (const move of all.sort((a, b) => a.priority - b.priority || a.k - b.k)) take(move);
  return chosen.sort((a, b) => a - b);
}
function oracleAddition(left, right, maxChoices = 4) {
  const source = Math.min(left, right), dest = Math.max(left, right);
  if (source === 0) return [];
  const candidates = [
    [1, 1],
    [dest % 10 === 0 ? 0 : nearestAmount(dest, 1, 1, 9, v => v % 10 === 0), 2],
    [source % 10 === 0 ? 0 : nearestAmount(source, -1, 1, 9, v => v % 10 === 0), 2],
    [10, 3],
    [nearestAmount(dest, 1, 10, 100, v => Math.floor(v / 10) % 10 === 0), 4],
    [nearestAmount(source, -1, 10, 100, v => Math.floor(v / 10) % 10 === 0), 4],
    [source, 5],
    [nearestAmount(dest, 1, 1, 5, v => v % 5 === 0), 6],
    [nearestAmount(source, -1, 1, 5, v => v % 5 === 0), 6],
    [nearestAmount(dest, 1, 10, 50, v => Math.floor(v / 10) % 5 === 0), 6],
    [nearestAmount(source, -1, 10, 50, v => Math.floor(v / 10) % 5 === 0), 6],
  ];
  return oracleSelect(candidates, source,
    k => [[dest, dest + k], [source, source - k]], maxChoices);
}
function oracleSubtraction(left, right, maxChoices = 4) {
  if (right === 0) return [];
  const down = (value, step, limit, lands) => nearestAmount(value, -1, step, limit, lands);
  const candidates = [
    [1, 1],
    [left % 10 === 0 ? 0 : down(left, 1, 9, v => v % 10 === 0), 2],
    [right % 10 === 0 ? 0 : down(right, 1, 9, v => v % 10 === 0), 2],
    [10, 3],
    [100 * Math.floor(right / 100), 3.5],
    [down(left, 10, 100, v => Math.floor(v / 10) % 10 === 0), 4],
    [down(right, 10, 100, v => Math.floor(v / 10) % 10 === 0), 4],
    [right, 5],
    [down(left, 1, 5, v => v % 5 === 0), 6],
    [down(right, 1, 5, v => v % 5 === 0), 6],
    [down(left, 10, 50, v => Math.floor(v / 10) % 5 === 0), 6],
    [down(right, 10, 50, v => Math.floor(v / 10) % 5 === 0), 6],
  ];
  return oracleSelect(candidates, right,
    k => [[left, left - k], [right, right - k]], maxChoices);
}

/* --- Competing choices: representatives beat fill --- */
deep(aks(74, 37), [1, 6, 10, 30],
  '74+37: hundred 30 offered (STRIPONES 7 is illegal — 74 -> 81 skips 80)');
deep(sks(845, 367), [1, 5, 10, 300],
  '845-367: whole hundreds 300 is not displaced by fifty-crossing 40');
deep(aks(64, 28), [1, 6, 10, 20], '64+28: optional five 3 fills only after tiers');
deep(sks(40, 19), [1, 4, 9, 10], '40-19: optional 4 fills the fourth slot, 5 is cut');
deep(aks(14, 7, { maxChoices: 2 }), [1, 6], 'cap 2 keeps one plus the ten representative');
deep(sks(32, 27, { maxChoices: 3 }), [1, 2, 10], 'cap 3 keeps tiers in priority order');
deep(aks(14, 7, { maxChoices: 1 }), [1], 'cap 1 keeps only one');
/* No dedicated half / arbitrary quantities: 70+40 never offers 20. */
ok(!aks(70, 40).includes(20), '70+40 offers no half move 20');
ok(!sks(40, 40).includes(20), '40-40 offers no half move 20');

/* --- Exact boundaries, zero, finishing --- */
deep(aks(40, 3), [1, 3], '40+3 departing a ten may finish');
deep(sks(40, 3), [1, 3], '40-3 departing a ten may finish');
deep(aks(7, 0), [], '7+0 is terminal');
deep(sks(7, 0), [], '7-0 is terminal');
deep(A.selectMoves({ left: 0, right: 0 }),
  { offered: [], top: null, terminal: true, finishOnly: false }, '0+0 terminal shape');
deep(S.selectMoves({ left: 0, right: 0 }),
  { offered: [], top: null, terminal: true, finishOnly: false }, '0-0 terminal shape');
check(A.selectMoves({ left: 41, right: 9 }).finishOnly, true, '41+9 finish is offered');
check(A.selectMoves({ left: 14, right: 7 }).finishOnly, false, '14+7 finish would skip 20');
check(S.selectMoves({ left: 20, right: 8 }).finishOnly, true, '20-8 finish is offered');
check(S.selectMoves({ left: 14, right: 7 }).finishOnly, false, '14-7 finish would skip 10');
deep(aks(100, 100), [1, 5, 10, 100], '100+100 whole-hundred finish among choices');
deep(sks(200, 100), [1, 5, 10, 100], '200-100 whole-hundred finish among choices');

/* --- Exhaustive oracle comparison + invariants --- */
let addStates = 0, subStates = 0;
function invariants(offered, remaining, pairsFor, label) {
  ok(offered.length >= 1 && offered.length <= 4, label + ': 1-4 offers');
  ok(offered.some(m => m.k === 1), label + ': one always offered');
  const ks = offered.map(m => m.k);
  deep(ks, [...new Set(ks)].sort((a, b) => a - b), label + ': deduplicated ascending');
  for (const m of offered) {
    ok(m.k >= 1 && m.k <= remaining, label + ': amount within remaining');
    ok(legalMove(m.k, pairsFor(m.k)), label + ': amount ' + m.k + ' skips no mandatory boundary');
    if (m.k === remaining) check(m.kind, 'FINISH', label + ': whole remaining is FINISH');
  }
}
for (let left = 0; left <= 200; left++) {
  for (let right = 0; right + left <= 200; right++) {
    const res = A.selectMoves({ left, right });
    deep(res.offered.map(m => m.k), oracleAddition(left, right),
      'addition oracle at ' + left + '+' + right);
    check(res.finishOnly, res.offered.some(m => m.kind === 'FINISH'),
      'addition finishOnly at ' + left + '+' + right);
    if (Math.min(left, right) > 0) {
      const source = Math.min(left, right), dest = Math.max(left, right);
      invariants(res.offered, source, k => [[dest, dest + k], [source, source - k]],
        left + '+' + right);
      ok(res.offered.includes(res.top), 'addition TOP is offered at ' + left + '+' + right);
      for (const m of res.offered) {
        check(m.next.left + m.next.right, left + right, 'addition sum conserved');
      }
    }
    addStates++;
  }
}
for (let left = 0; left <= 250; left++) {
  for (let right = 0; right <= left; right++) {
    const res = S.selectMoves({ left, right });
    deep(res.offered.map(m => m.k), oracleSubtraction(left, right),
      'subtraction oracle at ' + left + '-' + right);
    check(res.finishOnly, res.offered.some(m => m.kind === 'FINISH'),
      'subtraction finishOnly at ' + left + '-' + right);
    if (right > 0) {
      invariants(res.offered, right, k => [[left, left - k], [right, right - k]],
        left + '-' + right);
      ok(res.offered.includes(res.top), 'subtraction TOP is offered at ' + left + '-' + right);
      for (const m of res.offered) {
        check(m.next.left - m.next.right, left - right, 'subtraction difference conserved');
      }
    }
    subStates++;
  }
}
/* Targeted large subtraction states, including exact hundreds. */
for (const [l, r] of [[999, 999], [999, 1], [845, 367], [838, 360], [500, 499],
  [300, 299], [200, 199], [196, 96], [160, 80], [110, 40], [104, 14], [100, 99]]) {
  deep(sks(l, r), oracleSubtraction(l, r), 'large subtraction oracle at ' + l + '-' + r);
}

/* --- Termination, optimal recurrence, deterministic TOP --- */
function topWalkAdd(left, right) {
  const path = [];
  while (Math.min(left, right) !== 0) {
    const top = A.topMove({ left, right });
    ok(top, 'addition TOP exists at ' + left + '+' + right);
    path.push(top.k);
    left = top.next.left; right = top.next.right;
    ok(path.length <= 1000, 'addition TOP terminates');
  }
  return path;
}
function topWalkSub(left, right) {
  const path = [];
  while (right !== 0) {
    const top = S.topMove({ left, right });
    ok(top, 'subtraction TOP exists at ' + left + '-' + right);
    path.push(top.k);
    left = top.next.left; right = top.next.right;
    ok(path.length <= 1000, 'subtraction TOP terminates');
  }
  return path;
}
for (let a = 0; a <= 100; a++) {
  for (let b = 0; b <= 100; b++) {
    const walk = topWalkAdd(a, b);
    check(walk.length, A.optimalCompletionLength({ left: a, right: b }),
      'addition TOP walk is optimal at ' + a + '+' + b);
    deep(A.selectMoves({ left: a, right: b }), A.selectMoves({ left: a, right: b }),
      'addition deterministic at ' + a + '+' + b);
  }
}
for (let l = 0; l <= 150; l++) {
  for (let r = 0; r <= l; r++) {
    const walk = topWalkSub(l, r);
    check(walk.length, S.optimalCompletionLength({ left: l, right: r }),
      'subtraction TOP walk is optimal at ' + l + '-' + r);
    deep(S.selectMoves({ left: l, right: r }), S.selectMoves({ left: l, right: r }),
      'subtraction deterministic at ' + l + '-' + r);
  }
}
for (const [l, r] of [[999, 999], [845, 367], [500, 499]]) {
  check(topWalkSub(l, r).length, S.optimalCompletionLength({ left: l, right: r }),
    'large subtraction TOP walk is optimal at ' + l + '-' + r);
}

/* --- Reachable states from quest problem ranges stay legal --- */
function reachableAdd() {
  const seen = new Set(), queue = [];
  for (let a = 1; a <= 100; a++) for (let b = 1; b <= 100; b++) queue.push([a, b]);
  while (queue.length) {
    const [l, r] = queue.pop();
    const key = l + ',' + r;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const m of A.selectMoves({ left: l, right: r }).offered) {
      queue.push([m.next.left, m.next.right]);
    }
  }
  return seen.size;
}
function reachableSub() {
  const seen = new Set(), queue = [];
  for (let a = 2; a <= 100; a++) for (let b = 1; b <= a; b++) queue.push([a, b]);
  while (queue.length) {
    const [l, r] = queue.pop();
    const key = l + ',' + r;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const m of S.selectMoves({ left: l, right: r }).offered) {
      queue.push([m.next.left, m.next.right]);
    }
  }
  return seen.size;
}
ok(reachableAdd() > 10000, 'addition reachable sweep covered the problem grid');
ok(reachableSub() > 5000, 'subtraction reachable sweep covered the problem grid');

console.log(checks + ' flexible-hierarchical checks passed (' +
  addStates + ' addition states, ' + subStates + ' subtraction states).');
