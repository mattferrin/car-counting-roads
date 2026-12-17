/* Flexible hierarchical movement tests (addition only).
 * Run: node addition-moves.test.cjs
 * Half-group landmarks (5, 50) are optional; full-group boundaries
 * (10, 100) require stopping. Candidates come from reachable
 * landmarks on either operand — ones reaching a ten, one intact
 * ten, tens reaching a hundred, the legal finishing movement, and
 * optional five/fifty landmarks filling — selected one
 * representative per priority tier, then filled in tier order, at
 * most four, deduplicated, ascending. No half or arbitrary-quantity
 * strategies. Exhaustive offer-set checks over every reachable
 * state from all 10,000 problems (a, b in 1..100), reachability and
 * shortest-path properties over the full 0..100 operand grid, literal
 * offer sets, TOP-path pins, and the offer-count distribution over
 * the 10,000-problem sweep. The addition engine is the oracle for
 * terminal answers: TOP walks must end at the sum. The independent
 * brute-force oracle for the same contract lives in
 * flexible-hierarchical-moves.test.cjs. */
'use strict';
const assert = require('node:assert/strict');
const A = require('./addition-moves.js');
const E = require('./addition-engine.js');

let checks = 0;
let statesChecked = 0;
let topWalks = 0;
function check(actual, expected, label) { assert.equal(actual, expected, label); checks++; }
function ok(value, label) { assert.ok(value, label); checks++; }
function deep(actual, expected, label) { assert.deepEqual(actual, expected, label); checks++; }

function ks(state, config) {
  return A.selectMoves(state, config).offered.map(function (m) { return m.k; });
}
function kinds(state, config) {
  return A.selectMoves(state, config).offered.map(function (m) { return m.kind; });
}
function sourceOf(state) {
  return state.left < state.right ? state.left : state.right;
}
function destOf(state) {
  return state.left < state.right ? state.right : state.left;
}

/* Walk TOP repeatedly from a state until terminal. Returns the k's. */
function topWalk(left, right) {
  var path = [];
  var guard = 0;
  while (Math.min(left, right) !== 0) {
    var top = A.topMove({ left: left, right: right });
    assert.ok(top, 'TOP exists at ' + left + '+' + right);
    path.push(top.k);
    left = top.next.left;
    right = top.next.right;
    if (++guard > 1000) throw new Error('TOP walk did not terminate from ' + left + '+' + right);
  }
  topWalks++;
  return path;
}

/* --- landmarkScore literals (same score as subtraction) --- */
check(A.landmarkScore(30, 25), 3, 'landmarkScore 30-25 is 2+1');
check(A.landmarkScore(0, 0), 4, 'landmarkScore 0-0: zero counts as a multiple of 10 on both sides');
check(A.landmarkScore(7, 3), 0, 'landmarkScore 7-3 is 0');
check(A.landmarkScore(50, 0), 4, 'landmarkScore 50-0 is 2+2');

/* --- Literal offer sets under flexible hierarchical movement --- */
deep(ks({ left: 35, right: 45 }), [1, 5, 10, 30], '35+45 offers [1,5,10,30] — crossing fifty is optional, so the source tens reaching the hundred boundary by 30 is legal');
deep(kinds({ left: 35, right: 45 }), ['UNIT1', 'MAKETEN', 'UNIT10', 'SHUND'], '35+45 kinds are UNIT1, MAKETEN, UNIT10, SHUND');
deep(ks({ left: 45, right: 35 }), [1, 5, 10, 30], '45+35 offers the same set — panels keep order, source is the smaller side');
deep(ks({ left: 27, right: 13 }), [1, 3, 10], '27+13 offers [1,3,10]');
deep(ks({ left: 13, right: 27 }), [1, 3, 10], '13+27 offers the same set');
deep(ks({ left: 47, right: 26 }), [1, 3, 10, 20], '47+26 offers [1,3,10,20] — MAKETEN 3 crosses only the optional source five; 20 lands the source tens on the hundred boundary');
deep(kinds({ left: 47, right: 26 }), ['S5', 'MAKETEN', 'UNIT10', 'SHUND'], '47+26: the 1 is S5, the 3 is MAKETEN');
deep(ks({ left: 64, right: 28 }), [1, 6, 10, 20], '64+28 offers [1,6,10,20]');
deep(ks({ left: 100, right: 87 }), [1, 7, 10, 80], '100+87 offers [1,7,10,80] — 80 crosses fifty to run the source tens out at the hundred boundary');
deep(ks({ left: 87, right: 100 }), [1, 7, 10, 80], '87+100 offers the same set');
deep(ks({ left: 12, right: 21 }), [1, 2, 10], '12+21 offers [1,2,10] — MAKETEN 9 is still blocked: the source 12 -> 3 skips the mandatory ten at 10');
deep(ks({ left: 84, right: 27 }), [1, 6, 10, 20], '84+27 offers [1,6,10,20] — 20 lands the destination on 104, preserving the four ones');
deep(ks({ left: 95, right: 70 }), [1, 5, 10], '95+70 offers [1,5,10] — no half move; the hundred landing is 10, to 105');
deep(ks({ left: 29, right: 25 }), [1, 10, 20], '29+25 offers [1,10,20] — the 1 itself completes the destination ten');
deep(ks({ left: 71, right: 48 }), [1, 8, 10, 30], '71+48 offers [1,8,10,30] — MAKETEN 9 is blocked by the source skipping 40; 30 forms the hundred at 101');
deep(ks({ left: 63, right: 29 }), [1, 7, 10, 20], '63+29 offers [1,7,10,20]');
deep(ks({ left: 52, right: 38 }), [1, 8, 10, 30], '52+38 offers [1,8,10,30]');
deep(ks({ left: 30, right: 50 }), [1, 5, 10, 30], '30+50 offers [1,5,10,30] — the legal finish 30 among the choices, no half move');
deep(ks({ left: 14, right: 7 }), [1, 2, 6], '14+7 offers [1,2,6] — crossing five on either pile is optional');
deep(ks({ left: 19, right: 81 }), [1, 4, 9, 10], '19+81 offers [1,4,9,10]');
deep(ks({ left: 33, right: 17 }), [1, 2, 7, 10], '33+17 offers [1,2,7,10]');
deep(ks({ left: 11, right: 6 }), [1, 4, 6], '11+6 offers [1,4,6] — legal finish 6 with the optional five 4');
deep(ks({ left: 16, right: 6 }), [1, 4], '16+6 offers [1,4] — finish 6 would skip the ten at 20');
deep(ks({ left: 21, right: 6 }), [1, 4, 6], '21+6 offers [1,4,6]');
/* Legal finishing movements sit among the other choices */
deep(ks({ left: 8, right: 8 }), [1, 2], '8+8 doubles does NOT finish: FINISH 8 would skip the ten at 10; MAKETEN 2 is offered');
deep(ks({ left: 99, right: 99 }), [1, 10], '99+99 doubles does NOT finish: FINISH 99 would skip mandatory tens; the 1 completes the hundred');
deep(ks({ left: 25, right: 25 }), [1, 5, 10, 20], '25+25 doubles does NOT finish: FINISH 25 would skip 30 and 40');
deep(ks({ left: 100, right: 100 }), [1, 5, 10, 100], '100+100 doubles offers the whole-hundred finish among choices');
deep(ks({ left: 50, right: 50 }), [1, 5, 10, 50], '50+50 doubles offers [1,5,10,50]');
deep(ks({ left: 41, right: 9 }), [1, 4, 9], '41+9 finishes legally: crossing the optional five at 45 is allowed');
deep(ks({ left: 9, right: 41 }), [1, 4, 9], '9+41 offers [1,4,9] — same shape, panels keep order');
deep(ks({ left: 20, right: 10 }), [1, 5, 10], '20+10 offers [1,5,10]');
deep(ks({ left: 10, right: 20 }), [1, 5, 10], '10+20 offers [1,5,10]');
deep(ks({ left: 3, right: 7 }), [1, 3], '3+7 offers [1,3]');
deep(ks({ left: 18, right: 2 }), [1, 2], '18+2 offers [1,2]');
deep(ks({ left: 5, right: 5 }), [1, 5], '5+5 offers [1,5]');
deep(ks({ left: 2, right: 2 }), [1, 2], '2+2 offers [1,2]');
deep(ks({ left: 1, right: 1 }), [1], '1+1 offers [1] — FINISH and 1 coincide');
deep(ks({ left: 1, right: 100 }), [1], '1+100 offers [1] — FINISH and 1 coincide');
deep(ks({ left: 100, right: 1 }), [1], '100+1 offers [1] — FINISH and 1 coincide');
check(A.selectMoves({ left: 41, right: 9 }).finishOnly, true, '41+9 finish is offered');
check(A.selectMoves({ left: 35, right: 45 }).finishOnly, false, '35+45 finish would skip mandatory tens');
deep(ks({ left: 41, right: 8 }), [1, 3, 4, 8], '41+8 offers the legal finish 8 — no make-ten gate on finishing');
check(A.selectMoves({ left: 41, right: 8 }).finishOnly, true, '41+8 finish is offered');
/* The remaining 1-choice states are forced ones: 1 completes the ten
 * and every larger landmark amount would skip a mandatory boundary. */
deep(ks({ left: 6, right: 9 }), [1], '6+9 offers [1] only');
deep(kinds({ left: 6, right: 9 }), ['MAKETEN'], '6+9: the 1 is MAKETEN');
deep(ks({ left: 6, right: 99 }), [1], '6+99 offers [1] only');
deep(ks({ left: 6, right: 19 }), [1], '6+19 offers [1] only');
/* Terminal at start */
deep(A.selectMoves({ left: 7, right: 0 }), { offered: [], top: null, terminal: true, finishOnly: false }, '7+0 is terminal at start');
deep(A.selectMoves({ left: 0, right: 0 }), { offered: [], top: null, terminal: true, finishOnly: false }, '0+0 is terminal at start');
check(A.optimalCompletionLength({ left: 7, right: 0 }), 0, 'terminal optimal length is 0');

/* --- TOP-path pins --- */
deep(topWalk(35, 45), [5, 30], 'TOP path 35+45 is 5, 30 (make the ten, then finish across fifty)');
deep(topWalk(47, 26), [3, 3, 20], 'TOP path 47+26 is 3, 3, 20');
deep(topWalk(27, 13), [3, 10], 'TOP path 27+13 is 3, 10 (2 moves)');
deep(topWalk(100, 87), [7, 80], 'TOP path 100+87 is 7, 80 (strip the ones to a ten, then finish)');
deep(topWalk(64, 28), [6, 2, 20], 'TOP path 64+28 is 6, 2, 20');
deep(topWalk(12, 21), [2, 10], 'TOP path 12+21 is 2, 10');
deep(topWalk(33, 17), [7, 10], 'TOP path 33+17 is 7, 10');
check(A.optimalCompletionLength({ left: 35, right: 45 }), 2, 'optimal length 35+45 is 2');
check(A.topMove({ left: 35, right: 45 }).k, 5, 'TOP first move 35+45 is 5 (MAKETEN)');
check(A.topMove({ left: 41, right: 9 }).k, 9, 'TOP move 41+9 is the legal FINISH 9');

/* --- Offer cap: 1-4, maxChoices respected, tiers reserved in order --- */
deep(ks({ left: 47, right: 26 }), [1, 3, 10, 20], 'default cap is 4: 47+26 offers all four tiers');
deep(ks({ left: 47, right: 26 }, { maxChoices: 3 }), [1, 3, 10], 'maxChoices 3 keeps one, ten and intact-ten representatives');
deep(ks({ left: 47, right: 26 }, { maxChoices: 2 }), [1, 3], 'maxChoices 2 keeps 1 plus the ones-to-ten representative');
deep(ks({ left: 47, right: 26 }, { maxChoices: 1 }), [1], 'maxChoices 1 keeps only 1');
deep(ks({ left: 47, right: 26 }, { maxChoices: 99 }), [1, 3, 10, 20], 'maxChoices above 4 clamps to 4');
check(A.selectMoves({ left: 47, right: 26 }, { maxChoices: 0 }).offered.length, 1, 'maxChoices below 1 clamps to 1');
check(A.topMove({ left: 47, right: 26 }, { maxChoices: 2 }).k, 3, 'TOP under maxChoices 2 is 3 (MAKETEN)');

/* --- sourceSide: derivation, ties, validation --- */
check(A.selectMoves({ left: 35, right: 45 }).offered[0].next.sourceSide, 'left', '35+45: source is left, next keeps sourceSide left');
check(A.selectMoves({ left: 45, right: 35 }).offered[0].next.sourceSide, 'right', '45+35: source is right, next keeps sourceSide right');
check(A.selectMoves({ left: 25, right: 25 }).offered[0].next.sourceSide, 'right', '25+25 ties: source is right');
check(A.selectMoves({ left: 35, right: 45, sourceSide: 'left' }).offered.length, 4, 'explicit consistent sourceSide is accepted');
assert.throws(function () { A.selectMoves({ left: 35, right: 45, sourceSide: 'right' }); }, /disagrees/, 'sourceSide disagreeing with the values throws');
assert.throws(function () { A.selectMoves({ left: 25, right: 25, sourceSide: 'left' }); }, /disagrees/, 'ties with sourceSide left throws (ties go right)');
assert.throws(function () { A.selectMoves({ left: 35, right: 45, sourceSide: 'up' }); }, /sourceSide/, 'invalid sourceSide throws');
assert.throws(function () { A.selectMoves({ left: 150, right: 150 }); }, /200/, 'total above 200 throws');
check(A.selectMoves({ left: 180, right: 7 }).offered.length >= 1, true, '180+7 is a valid mid-problem state (destination may hold up to the total)');
/* No close-number gate for addition: deliberately no isCloseNumberProblem. */
check(typeof A.isCloseNumberProblem, 'undefined', 'addition exports no isCloseNumberProblem — there is no close-number gate');
/* --- Level eligibility: every known level, never gated on the numbers --- */
check(A.isStrategicEligible(35, 45, 'medium'), true, '35+45 medium is strategic-eligible');
check(A.isStrategicEligible(35, 45, 'big'), true, '35+45 big is strategic-eligible');
check(A.isStrategicEligible(35, 45, 'easy'), true, '35+45 easy is strategic-eligible (Easy offers choices too)');
check(A.isStrategicEligible(89, 91, 'medium'), true, '89+91 medium is strategic-eligible — close numbers are NOT gated in addition');
check(A.isStrategicEligible(91, 89, 'big'), true, '91+89 big is strategic-eligible — close numbers are NOT gated in addition');
check(A.isStrategicEligible(2, 3, 'medium'), true, 'tiny problems are eligible on Medium (no number gate)');
check(A.isStrategicEligible(35, 45, 'hard'), false, 'unknown level is never strategic');

/* --- Independent candidate table (test-side reimplementation) --- */
var ALLOWED_KINDS = ['FINISH', 'MAKETEN', 'STRIPONES', 'DHUND', 'SHUND', 'UNIT10', 'DTEN', 'STEN', 'D5', 'S5', 'UNIT1'];
var KIND_RANK_TEST = {};
ALLOWED_KINDS.forEach(function (kind, i) { KIND_RANK_TEST[kind] = i; });
function fiveUpTest(v) { return v % 5 === 0 ? 5 : 5 - (v % 5); }
function fiveDownTest(v) { return v % 5 === 0 ? 5 : v % 5; }
function tensLandmarkUpTest(v) { var t = Math.floor(v / 10); return ((Math.floor(t / 5) + 1) * 5 - t) * 10; }
function tensLandmarkDownTest(v) {
  var t = Math.floor(v / 10);
  if (t === 0) return 0;
  var prev = (t % 5 === 0) ? t - 5 : Math.floor(t / 5) * 5;
  return (t - prev) * 10;
}
function hundredUpTest(v) { var t = Math.floor(v / 10); return ((Math.floor(t / 10) + 1) * 10 - t) * 10; }
function hundredDownTest(v) { var t = Math.floor(v / 10); return t === 0 ? 0 : ((t - 1) % 10 + 1) * 10; }
function tableKindK(kind, source, dest) {
  switch (kind) {
    case 'FINISH': return source;
    case 'MAKETEN': return (dest % 10 === 0) ? 0 : 10 - (dest % 10);
    case 'STRIPONES': return source % 10;
    case 'DHUND': return hundredUpTest(dest);
    case 'SHUND': return hundredDownTest(source);
    case 'UNIT10': return 10;
    case 'DTEN': return tensLandmarkUpTest(dest);
    case 'STEN': return tensLandmarkDownTest(source);
    case 'D5': return fiveUpTest(dest);
    case 'S5': return fiveDownTest(source);
    case 'UNIT1': return 1;
    default: throw new Error('unknown kind ' + kind);
  }
}
/* Flexible boundary rule, test-side: ones-based moves may not skip a
 * ten strictly between either pile's endpoints (crossing five is
 * allowed); tens-based moves may not skip a hundred at the
 * tens-component scale (crossing fifty is allowed); whole-hundred
 * moves are exempt. */
function skipsTenAdd(from, to) {
  if (from === to) return false;
  var lo = Math.min(from, to), hi = Math.max(from, to);
  return Math.floor((hi - 1) / 10) > Math.floor(lo / 10);
}
function crossesBoundaryAdd(k, fromA, toA, fromB, toB) {
  if (k % 100 === 0) return false;
  if (k % 10 === 0) {
    return skipsTenAdd(Math.floor(fromA / 10), Math.floor(toA / 10)) ||
      skipsTenAdd(Math.floor(fromB / 10), Math.floor(toB / 10));
  }
  return skipsTenAdd(fromA, toA) || skipsTenAdd(fromB, toB);
}
function applyMoveTest(left, right, sourceSide, k) {
  if (sourceSide === 'left') return { left: left - k, right: right + k, sourceSide: 'left' };
  return { left: left + k, right: right - k, sourceSide: 'right' };
}
/* Expected offer set from the choice policy: landmark candidates
 * with tiers, legal filtering on both piles, dedup by amount keeping
 * best tier and most specific label, one representative per tier
 * 1-5, then fill in tier order. */
function expectedOffered(left, right, maxChoices) {
  var sourceSide = left < right ? 'left' : 'right';
  var source = sourceOf({ left: left, right: right });
  var dest = destOf({ left: left, right: right });
  if (source === 0) return [];
  var dTen = tensLandmarkUpTest(dest), sTen = tensLandmarkDownTest(source);
  var raw = [
    { kind: 'UNIT1', k: 1, priority: 1 },
    { kind: 'MAKETEN', k: tableKindK('MAKETEN', source, dest), priority: 2 },
    { kind: 'STRIPONES', k: tableKindK('STRIPONES', source, dest), priority: 2 },
    { kind: 'UNIT10', k: 10, priority: 3 },
    { kind: 'DHUND', k: tableKindK('DHUND', source, dest), priority: 4 },
    { kind: 'SHUND', k: tableKindK('SHUND', source, dest), priority: 4 },
    { kind: 'FINISH', k: source, priority: 5 },
    { kind: 'DTEN', k: dTen, priority: Math.floor((dest + dTen) / 10) % 10 === 0 ? 4 : 6 },
    { kind: 'STEN', k: sTen, priority: sTen && Math.floor((source - sTen) / 10) % 10 === 0 ? 4 : 6 },
    { kind: 'D5', k: tableKindK('D5', source, dest), priority: 6 },
    { kind: 'S5', k: tableKindK('S5', source, dest), priority: 6 }
  ];
  var byK = {}, candidates = [];
  raw.forEach(function (c) {
    if (c.k < 1 || c.k > source) return;
    if (crossesBoundaryAdd(c.k, dest, dest + c.k, source, source - c.k)) return;
    var existing = byK[c.k];
    if (!existing) { existing = byK[c.k] = { k: c.k, kind: c.kind, priority: c.priority }; candidates.push(existing); }
    else {
      existing.priority = Math.min(existing.priority, c.priority);
      if (KIND_RANK_TEST[c.kind] < KIND_RANK_TEST[existing.kind]) existing.kind = c.kind;
    }
  });
  var selected = [], chosen = {};
  function take(move) {
    if (!move || chosen[move.k] || selected.length >= maxChoices) return;
    chosen[move.k] = true; selected.push(move);
  }
  [1, 2, 3, 4, 5].forEach(function (tier) {
    take(candidates.filter(function (c) { return c.priority === tier && !chosen[c.k]; })
      .sort(function (a, b) { return a.k - b.k; })[0]);
  });
  candidates.slice().sort(function (a, b) { return a.priority - b.priority || a.k - b.k; })
    .forEach(take);
  return selected.map(function (move) {
    var n = applyMoveTest(left, right, sourceSide, move.k);
    return { k: move.k, kind: move.kind, next: n, score: A.landmarkScore(n.left, n.right) };
  }).sort(function (a, b) { return a.k - b.k; });
}

/* --- Offer-count distribution over the 10,000-problem sweep --- */
(function distributions() {
  var dist = { 1: 0, 2: 0, 3: 0, 4: 0 };
  var sum = 0, n = 0;
  for (var a = 1; a <= 100; a++) {
    for (var b = 1; b <= 100; b++) {
      n++;
      var len = A.selectMoves({ left: a, right: b }).offered.length;
      dist[len]++; sum += len;
    }
  }
  check(n, 10000, 'sweep size is 10,000');
  deep(dist, { 1: 358, 2: 1433, 3: 2878, 4: 5331 },
    'flexible distribution is 358 / 1433 / 2878 / 5331 (optional half landmarks widen the offers)');
  check((sum / n).toFixed(2), '3.32', 'mean offer count is 3.32');
})();

/* --- Exhaustive sweep: every reachable state from all 10,000 problems --- */
/* BFS from each problem along offered moves; each distinct reachable
 * state is checked once. Reachable states keep the problem's sum, so a
 * side may exceed 100 (destination up to 200) — the state bound is the
 * total, not each operand. */
var visited = {};
var queue = [];
function visit(L, R) {
  var key = L + ',' + R;
  if (visited[key]) return;
  visited[key] = true;
  queue.push([L, R]);
}
var problemsSwept = 0;
for (var a = 1; a <= 100; a++) {
  for (var b = 1; b <= 100; b++) { visit(a, b); problemsSwept++; }
}
while (queue.length > 0) {
  var st = queue.shift();
  var L = st[0], R = st[1];
  statesChecked++;
  var sourceSide = L < R ? 'left' : 'right';
  var source = sourceOf({ left: L, right: R });
  var dest = destOf({ left: L, right: R });
  var total = L + R;
  var res = A.selectMoves({ left: L, right: R });
  if (source === 0) {
    /* Terminal */
    deep(res.offered, [], 'terminal ' + L + '+' + R + ' offers nothing');
    check(res.top, null, 'terminal ' + L + '+' + R + ' top is null');
    check(res.terminal, true, 'terminal ' + L + '+' + R + ' terminal is true');
    check(res.finishOnly, false, 'terminal ' + L + '+' + R + ' is not finish-only');
    continue;
  }
  check(res.terminal, false, 'non-terminal ' + L + '+' + R + ' terminal is false');
  /* Cap: 1-4 non-terminal */
  ok(res.offered.length >= 1 && res.offered.length <= 4, 'offer count 1-4 at ' + L + '+' + R + ' (got ' + res.offered.length + ')');
  /* 1 is present in 100% of non-terminal offer sets. */
  ok(res.offered.some(function (m) { return m.k === 1; }), '1 is offered at ' + L + '+' + R);
  /* finishOnly is true exactly when a legal FINISH is offered, and
   * TOP plays it (it completes in one move). */
  check(res.finishOnly, res.offered.some(function (m) { return m.kind === 'FINISH'; }),
    'finishOnly flag at ' + L + '+' + R);
  if (res.finishOnly) check(res.top.k, source, 'finish-state top is FINISH at ' + L + '+' + R);
  /* Offered set equals the independently computed choice-policy set. */
  deep(res.offered, expectedOffered(L, R, 4), 'offered set matches independent table at ' + L + '+' + R);
  /* Validity, kind correctness, score correctness, sorting, no duplicates, no k==S / k==0 outside FINISH */
  var seenK = {};
  var prevK = -1;
  for (var j = 0; j < res.offered.length; j++) {
    var mv = res.offered[j];
    ok(ALLOWED_KINDS.indexOf(mv.kind) !== -1, 'kind is in the table at ' + L + '+' + R);
    check(mv.k, tableKindK(mv.kind, source, dest), 'offered k matches its table kind at ' + L + '+' + R);
    ok(mv.k >= 1, 'k >= 1 at ' + L + '+' + R);
    if (mv.kind === 'FINISH') {
      check(mv.k, source, 'FINISH k == S at ' + L + '+' + R);
    } else {
      ok(mv.k < source, 'non-FINISH k < S at ' + L + '+' + R + ' (never finish in disguise)');
    }
    check(mv.next.left + mv.next.right, total, 'sum conserved at ' + L + '+' + R);
    check(mv.next.sourceSide, sourceSide, 'next keeps sourceSide at ' + L + '+' + R);
    if (sourceSide === 'left') {
      check(mv.next.left, L - mv.k, 'next.left at ' + L + '+' + R);
      check(mv.next.right, R + mv.k, 'next.right at ' + L + '+' + R);
    } else {
      check(mv.next.left, L + mv.k, 'next.left at ' + L + '+' + R);
      check(mv.next.right, R - mv.k, 'next.right at ' + L + '+' + R);
    }
    check(mv.score, A.landmarkScore(mv.next.left, mv.next.right), 'score is the landmark score at ' + L + '+' + R);
    ok(!seenK[mv.k], 'no duplicate k at ' + L + '+' + R);
    seenK[mv.k] = true;
    ok(mv.k > prevK, 'offered sorted ascending by k at ' + L + '+' + R);
    prevK = mv.k;
    /* Every offered move is legal under the flexible boundary rule
     * on both piles, and no half/arbitrary kind exists. */
    ok(!crossesBoundaryAdd(mv.k, dest, dest + mv.k, source, source - mv.k),
      'offered move skips no mandatory boundary at ' + L + '+' + R + ' (k ' + mv.k + ')');
    visit(mv.next.left, mv.next.right);
  }
  /* Determinism: same state twice gives a deep-equal result. */
  deep(A.selectMoves({ left: L, right: R }), res, 'deterministic at ' + L + '+' + R);
  /* TOP is one of the offered moves and matches topMove. */
  deep(A.topMove({ left: L, right: R }), res.top, 'topMove matches selectMoves.top at ' + L + '+' + R);
  var topInOffered = res.offered.some(function (m) { return m.k === res.top.k && m.kind === res.top.kind; });
  ok(topInOffered, 'top is an offered move at ' + L + '+' + R);
  /* Reachability: every offered move's next state reaches terminal via TOP. */
  for (var q = 0; q < res.offered.length; q++) {
    var path = topWalk(res.offered[q].next.left, res.offered[q].next.right);
    ok(path.length >= 0, 'offered next state reaches terminal at ' + L + '+' + R);
  }
}

/* --- Reachability + shortest-path property over the full 0..100 grid --- */
for (var Lg = 0; Lg <= 100; Lg++) {
  for (var Rg = 0; Rg <= 100; Rg++) {
    var srcG = Math.min(Lg, Rg);
    var opt = A.optimalCompletionLength({ left: Lg, right: Rg });
    if (srcG === 0) {
      check(opt, 0, 'optimal length 0 at terminal ' + Lg + '+' + Rg);
      continue;
    }
    var walk = topWalk(Lg, Rg);
    check(walk.length, opt, 'TOP walk length equals optimal at ' + Lg + '+' + Rg);
    /* Shortest-path recurrence: opt == 1 + min over offered of opt(next). */
    var offeredG = A.selectMoves({ left: Lg, right: Rg }).offered;
    var minNext = Infinity;
    for (var g = 0; g < offeredG.length; g++) {
      var o = A.optimalCompletionLength(offeredG[g].next);
      if (o < minNext) minNext = o;
    }
    check(opt, 1 + minNext, 'optimal recurrence at ' + Lg + '+' + Rg);
    /* Never offers k == S except FINISH, never k == 0, on the whole grid. */
    for (var h = 0; h < offeredG.length; h++) {
      ok(offeredG[h].k >= 1, 'grid k >= 1 at ' + Lg + '+' + Rg);
      if (offeredG[h].kind !== 'FINISH') ok(offeredG[h].k < srcG, 'grid non-FINISH k < S at ' + Lg + '+' + Rg);
    }
    /* 1 is offered at every non-terminal grid state, too. */
    ok(offeredG.some(function (m) { return m.k === 1; }), 'grid 1 is offered at ' + Lg + '+' + Rg);
  }
}

/* --- Engine oracle: TOP walks end at the sum, for every problem --- */
(function engineOracle() {
  var bad = 0;
  for (var a = 1; a <= 100; a++) {
    for (var b = 1; b <= 100; b++) {
      var solution = E.solve(a, b);
      var l = a, r = b, guard = 0;
      while (Math.min(l, r) !== 0) {
        var top = A.topMove({ left: l, right: r });
        l = top.next.left; r = top.next.right;
        if (++guard > 1000) throw new Error('TOP walk did not terminate from ' + a + '+' + b);
      }
      topWalks++;
      if (Math.max(l, r) !== solution.answer || l + r !== solution.total) bad++;
    }
  }
  check(bad, 0, 'TOP walks end at the engine answer for all 10,000 problems');
})();

/* --- Large transfers (k up to 100): validity + TOP terminates --- */
var largeStates = [[100, 100], [100, 87], [99, 99], [100, 1], [1, 100], [86, 94]];
for (var ls = 0; ls < largeStates.length; ls++) {
  var LL = largeStates[ls][0], RR = largeStates[ls][1];
  var lw = topWalk(LL, RR);
  check(lw.length, A.optimalCompletionLength({ left: LL, right: RR }), 'large-state TOP walk is optimal at ' + LL + '+' + RR);
}

console.log(checks + ' addition-moves checks passed (' + problemsSwept + ' problems swept, ' + statesChecked + ' reachable states checked, ' + topWalks + ' TOP walks to terminal).');
