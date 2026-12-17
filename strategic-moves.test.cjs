/* Flexible hierarchical movement tests (subtraction only).
 * Run: node strategic-moves.test.cjs
 * Half-group landmarks (5, 50) are optional; full-group boundaries
 * (10, 100) require stopping. Candidates come from reachable
 * landmarks on either operand — ones reaching a ten, one intact
 * ten, the whole hundreds component, tens reaching a hundred, the
 * legal finishing movement, and optional five/fifty landmarks
 * filling — selected one representative per priority tier, then
 * filled in tier order, at most four, deduplicated, ascending. No
 * half or arbitrary-quantity strategies. Exhaustive offer-set
 * checks over every reachable state in the random bands (a in
 * 2..100, b in 1..a — 5,049 problems), reachability and
 * shortest-path properties over the full 0..100 state grid, literal
 * offer sets, TOP-path pins, the close-number gate pins, the 1-4
 * offer cap, and the offer-count distribution over the L 10..100
 * sweep (close-gated states excluded). The independent brute-force
 * oracle for the same contract lives in
 * flexible-hierarchical-moves.test.cjs. */
'use strict';
const assert = require('node:assert/strict');
const S = require('./strategic-moves.js');

let checks = 0;
let statesChecked = 0;
let topWalks = 0;
function check(actual, expected, label) { assert.equal(actual, expected, label); checks++; }
function ok(value, label) { assert.ok(value, label); checks++; }
function deep(actual, expected, label) { assert.deepEqual(actual, expected, label); checks++; }

function ks(state, config) {
  return S.selectMoves(state, config).offered.map(function (m) { return m.k; });
}
function kinds(state, config) {
  return S.selectMoves(state, config).offered.map(function (m) { return m.kind; });
}

/* Walk TOP repeatedly from a state until terminal. Returns the k's. */
function topWalk(left, right) {
  var path = [];
  var guard = 0;
  while (right !== 0) {
    var top = S.topMove({ left: left, right: right });
    assert.ok(top, 'TOP exists at ' + left + '-' + right);
    path.push(top.k);
    left = top.next.left;
    right = top.next.right;
    if (++guard > 1000) throw new Error('TOP walk did not terminate from ' + left + '-' + right);
  }
  topWalks++;
  return path;
}

/* --- landmarkScore literals --- */
check(S.landmarkScore(30, 25), 3, 'landmarkScore 30-25 is 2+1');
check(S.landmarkScore(0, 0), 4, 'landmarkScore 0-0: zero counts as a multiple of 10 on both sides');
check(S.landmarkScore(7, 3), 0, 'landmarkScore 7-3 is 0');
check(S.landmarkScore(10, 5), 3, 'landmarkScore 10-5 is 2+1');
check(S.landmarkScore(20, 20), 4, 'landmarkScore 20-20 is 2+2');
check(S.landmarkScore(25, 20), 3, 'landmarkScore 25-20 is 1+2');
check(S.landmarkScore(100, 0), 4, 'landmarkScore 100-0 is 2+2');

/* --- Literal offer sets under flexible hierarchical movement --- */
deep(ks({ left: 32, right: 27 }), [1, 2, 10, 20], '32-27 offers [1,2,10,20] — 7 would skip the ten at 30; 20 runs the right tens out at the hundred boundary');
deep(kinds({ left: 32, right: 27 }), ['UNIT1', 'L10', 'UNIT10', 'RHUND'], '32-27 kinds are UNIT1, L10, UNIT10, RHUND');
deep(ks({ left: 30, right: 25 }), [1, 5, 10, 20], '30-25 offers [1,5,10,20]');
deep(ks({ left: 10, right: 5 }), [1, 5], '10-5 offers [1,5]');
check(S.selectMoves({ left: 10, right: 5 }).finishOnly, true, '10-5 finish is offered');
deep(ks({ left: 14, right: 7 }), [1, 2, 4], '14-7 offers [1,2,4] — L10 4 crosses only the optional five on the right');
deep(kinds({ left: 14, right: 7 }), ['UNIT1', 'R5', 'L10'], '14-7 kinds are UNIT1, R5, L10');
deep(ks({ left: 9, right: 3 }), [1, 3], '9-3 offers [1,3]');
deep(ks({ left: 47, right: 26 }), [1, 6, 10, 20], '47-26 offers [1,6,10,20] — R10 6 crosses only the optional five at 45');
deep(kinds({ left: 47, right: 26 }), ['R5', 'R10', 'UNIT10', 'RHUND'], '47-26: the 1 is R5');
deep(ks({ left: 40, right: 19 }), [1, 4, 9, 10], '40-19 offers [1,4,9,10] — 9 visibly opens the left ten');
deep(ks({ left: 41, right: 20 }), [1, 10, 20], '41-20 offers [1,10,20] — legal finish 20 among the choices');
deep(ks({ left: 31, right: 10 }), [1, 10], '31-10 offers [1,10] — departing the ten at 30, finish is legal');
deep(ks({ left: 30, right: 9 }), [1, 4, 5, 9], '30-9 offers [1,4,5,9] — optional fives and the legal finish');
deep(ks({ left: 25, right: 4 }), [1, 4], '25-4 offers [1,4]');
deep(ks({ left: 27, right: 13 }), [1, 2, 3, 10], '27-13 offers [1,2,3,10] — R10 3 crosses only the optional five at 25');
deep(ks({ left: 20, right: 6 }), [1, 5, 6], '20-6 offers [1,5,6] — optional five and legal finish');
deep(kinds({ left: 20, right: 6 }), ['R5', 'L5', 'FINISH'], '20-6 kinds are R5, L5, FINISH');
deep(ks({ left: 15, right: 1 }), [1], '15-1 finishes [1] — FINISH and 1 coincide');
deep(ks({ left: 43, right: 28 }), [1, 3, 10, 20], '43-28 offers [1,3,10,20]');
deep(ks({ left: 40, right: 25 }), [1, 5, 10, 20], '40-25 offers [1,5,10,20]');
deep(ks({ left: 20, right: 5 }), [1, 5], '20-5 offers [1,5]');
deep(ks({ left: 60, right: 35 }), [1, 5, 10, 30], '60-35 offers [1,5,10,30] — 30 crosses fifty to run the right tens out');
deep(ks({ left: 30, right: 5 }), [1, 5], '30-5 offers [1,5]');
deep(ks({ left: 40, right: 40 }), [1, 5, 10, 40], '40-40 offers [1,5,10,40] — legal finish, no half move');
deep(ks({ left: 30, right: 30 }), [1, 5, 10, 30], '30-30 offers [1,5,10,30]');
deep(ks({ left: 20, right: 20 }), [1, 5, 10, 20], '20-20 offers [1,5,10,20]');
deep(ks({ left: 10, right: 10 }), [1, 5, 10], '10-10 offers [1,5,10]');
deep(ks({ left: 5, right: 5 }), [1, 5], '5-5 offers [1,5]');
deep(ks({ left: 845, right: 367 }), [1, 5, 10, 300], '845-367 offers [1,5,10,300] — whole hundreds preserved, not displaced by the fifty-crossing 40');
deep(ks({ left: 838, right: 360 }), [1, 8, 10, 300], '838-360 offers [1,8,10,300] — L10 8 crosses only the optional five at 835');
deep(ks({ left: 538, right: 60 }), [1, 8, 10, 30], '538-60 offers [1,8,10,30] — 30 lands the left tens on the hundred boundary at 508');
deep(ks({ left: 528, right: 50 }), [1, 8, 10, 20], '528-50 offers [1,8,10,20]');
deep(ks({ left: 520, right: 42 }), [1, 2, 10, 20], '520-42 offers [1,2,10,20]');
deep(ks({ left: 480, right: 2 }), [1, 2], '480-2 offers [1,2]');
deep(ks({ left: 53, right: 18 }), [1, 3, 10], '53-18 offers [1,3,10]');
deep(ks({ left: 50, right: 15 }), [1, 5, 10], '50-15 offers [1,5,10]');
deep(ks({ left: 40, right: 5 }), [1, 5], '40-5 offers [1,5]');
deep(ks({ left: 100, right: 100 }), [1, 5, 10, 100], '100-100 offers [1,5,10,100]');
deep(ks({ left: 999, right: 999 }), [1, 9, 10, 900], '999-999 offers [1,9,10,900] — whole hundreds preserved');
deep(ks({ left: 2, right: 2 }), [1, 2], '2-2 offers [1,2]');
deep(ks({ left: 99, right: 99 }), [1, 9, 10, 90], '99-99 offers [1,9,10,90] — 90 runs both tens out at the hundred boundary');
deep(ks({ left: 50, right: 20 }), [1, 5, 10, 20], '50-20 offers [1,5,10,20]');
deep(ks({ left: 29, right: 25 }), [1, 5, 10, 20], '29-25 offers [1,5,10,20] — R10 5 crosses only the optional five at 25');
deep(ks({ left: 71, right: 48 }), [1, 10, 20, 40], '71-48 offers [1,10,20,40] — the 1 itself lands the left on 70');
deep(kinds({ left: 71, right: 48 }), ['L10', 'UNIT10', 'LTEN', 'RHUND'], '71-48 kinds are L10, UNIT10, LTEN, RHUND');
deep(ks({ left: 63, right: 29 }), [1, 3, 10, 20], '63-29 offers [1,3,10,20]');
deep(ks({ left: 52, right: 38 }), [1, 2, 10, 30], '52-38 offers [1,2,10,30] — R10 8 would skip the ten at 50');
deep(ks({ left: 84, right: 27 }), [1, 4, 10, 20], '84-27 offers [1,4,10,20] — L10 4 crosses only the optional five at 25');
deep(ks({ left: 95, right: 70 }), [1, 5, 10, 70], '95-70 offers [1,5,10,70] — legal finish 70, no half move');
/* Forced 1-choice states: 1 lands a ten and larger landmarks skip one. */
deep(ks({ left: 11, right: 6 }), [1], '11-6 offers [1] only');
deep(ks({ left: 16, right: 6 }), [1, 6], '16-6 offers [1,6] — legal finish');
deep(ks({ left: 21, right: 6 }), [1], '21-6 offers [1] only');
deep(S.selectMoves({ left: 7, right: 0 }), { offered: [], top: null, terminal: true, finishOnly: false }, '7-0 is terminal at start');
deep(S.selectMoves({ left: 0, right: 0 }), { offered: [], top: null, terminal: true, finishOnly: false }, '0-0 is terminal at start');
check(S.optimalCompletionLength({ left: 7, right: 0 }), 0, 'terminal optimal length is 0');

/* --- TOP-path pins --- */
deep(topWalk(32, 27), [2, 5, 20], 'TOP path 32-27 is 2, 5, 20');
deep(topWalk(91, 89), [1, 8, 80], 'TOP path 91-89 is 1, 8, 80 (module policy; the close-number gate keeps it guided in the quest)');
deep(topWalk(47, 26), [6, 20], 'TOP path 47-26 is 6, 20');
deep(topWalk(838, 360), [300, 30, 30], 'TOP path 838-360 is 300, 30, 30');
deep(topWalk(52, 38), [2, 6, 30], 'TOP path 52-38 is 2, 6, 30');
deep(topWalk(27, 13), [3, 10], 'TOP path 27-13 is 3, 10');
check(S.optimalCompletionLength({ left: 32, right: 27 }), 3, 'optimal length 32-27 is 3');
check(S.optimalCompletionLength({ left: 91, right: 89 }), 3, 'optimal length 91-89 is 3 under the module policy');
check(S.topMove({ left: 32, right: 27 }).k, 2, 'TOP first move 32-27 is 2 (L10, not 7)');
check(S.topMove({ left: 30, right: 25 }).k, 5, 'TOP move 30-25 is 5 (R10)');
check(S.topMove({ left: 10, right: 5 }).k, 5, 'TOP move 10-5 is FINISH (5), not the safe 1');

/* --- Offer cap: 1-4, maxChoices respected, tiers reserved in order --- */
deep(ks({ left: 838, right: 360 }), [1, 8, 10, 300], 'default cap is 4: 838-360 offers all four tiers');
deep(ks({ left: 838, right: 360 }, { maxChoices: 3 }), [1, 8, 10], 'maxChoices 3 keeps one, ten and intact-ten representatives');
deep(ks({ left: 838, right: 360 }, { maxChoices: 2 }), [1, 8], 'maxChoices 2 keeps 1 plus the ones-to-ten representative');
deep(ks({ left: 838, right: 360 }, { maxChoices: 1 }), [1], 'maxChoices 1 keeps only 1');
deep(ks({ left: 838, right: 360 }, { maxChoices: 99 }), [1, 8, 10, 300], 'maxChoices above 4 clamps to 4');
check(S.selectMoves({ left: 838, right: 360 }, { maxChoices: 0 }).offered.length, 1, 'maxChoices below 1 clamps to 1');
check(S.topMove({ left: 838, right: 360 }, { maxChoices: 2 }).k, 8, 'TOP under maxChoices 2 is 8 (L10)');

/* --- Close-number gate pins (threshold <= 3 with subtrahend >= 20) --- */
check(S.isCloseNumberProblem(91, 89), true, '91-89 is close-number (diff 2, subtrahend 89)');
check(S.isCloseNumberProblem(89, 87), true, '89-87 is close-number (diff 2)');
check(S.isCloseNumberProblem(32, 27), false, '32-27 is NOT close-number (diff 5) — the flagship stays strategic');
check(S.isCloseNumberProblem(9, 6), false, '9-6 is NOT close-number (diff 3 but subtrahend 6 < 20)');
check(S.isCloseNumberProblem(41, 19), false, '41-19 is NOT close-number (diff 22)');
check(S.isCloseNumberProblem(20, 17), false, '20-17 is NOT close-number (diff 3 but subtrahend 17 < 20)');
check(S.isCloseNumberProblem(40, 40), false, '40-40 is NOT close-number (diff 0 is equal operands, not counting up)');
check(S.isCloseNumberProblem(25, 22), true, '25-22 is close-number (diff 3, subtrahend 22)');
check(S.isCloseNumberProblem(24, 21), true, '24-21 is close-number (diff 3, subtrahend 21)');
check(S.isCloseNumberProblem(23, 20), true, '23-20 is close-number (diff 3, subtrahend 20, the floor)');
check(S.isCloseNumberProblem(24, 20), false, '24-20 is NOT close-number (diff 4)');
/* --- Level eligibility --- */
check(S.isStrategicEligible(32, 27, 'medium'), true, '32-27 medium is strategic-eligible');
check(S.isStrategicEligible(32, 27, 'big'), true, '32-27 big is strategic-eligible');
check(S.isStrategicEligible(32, 27, 'easy'), true, '32-27 easy is strategic-eligible (Easy offers choices too)');
check(S.isStrategicEligible(91, 89, 'medium'), false, '91-89 medium is gated out (close number)');
check(S.isStrategicEligible(91, 89, 'big'), false, '91-89 big is gated out (close number)');
check(S.isStrategicEligible(9, 6, 'easy'), true, '9-6 easy is strategic-eligible');
check(S.isStrategicEligible(9, 6, 'medium'), true, '9-6 medium is strategic-eligible (small subtrahend, not gated)');
check(S.isStrategicEligible(32, 27, 'hard'), false, 'unknown level is never strategic');

/* --- Independent candidate table (test-side reimplementation) --- */
var ALLOWED_KINDS = ['FINISH', 'L10', 'R10', 'HUND', 'LHUND', 'RHUND', 'UNIT10', 'LTEN', 'RTEN', 'L5', 'R5', 'UNIT1'];
var KIND_RANK_TEST = {};
ALLOWED_KINDS.forEach(function (kind, i) { KIND_RANK_TEST[kind] = i; });
function fiveDownTest(v) { return v % 5 === 0 ? 5 : v % 5; }
function tensLandmarkDownTest(v) {
  var t = Math.floor(v / 10);
  if (t === 0) return 0;
  var prev = (t % 5 === 0) ? t - 5 : Math.floor(t / 5) * 5;
  return (t - prev) * 10;
}
function hundredDownTest(v) { var t = Math.floor(v / 10); return t === 0 ? 0 : ((t - 1) % 10 + 1) * 10; }
function tableKindK(kind, L, R) {
  switch (kind) {
    case 'FINISH': return R;
    case 'L10': return L % 10;
    case 'R10': return R % 10;
    case 'HUND': return 100 * Math.floor(R / 100);
    case 'LHUND': return hundredDownTest(L);
    case 'RHUND': return hundredDownTest(R);
    case 'UNIT10': return 10;
    case 'LTEN': return tensLandmarkDownTest(L);
    case 'RTEN': return tensLandmarkDownTest(R);
    case 'L5': return fiveDownTest(L);
    case 'R5': return fiveDownTest(R);
    case 'UNIT1': return 1;
    default: throw new Error('unknown kind ' + kind);
  }
}
/* Flexible boundary rule, test-side: ones-based moves may not skip a
 * ten strictly between either side's endpoints (crossing five is
 * allowed); tens-based moves may not skip a hundred at the
 * tens-component scale (crossing fifty is allowed); whole-hundred
 * moves are exempt. */
function skipsTenSub(from, to) {
  if (from === to) return false;
  var lo = Math.min(from, to), hi = Math.max(from, to);
  return Math.floor((hi - 1) / 10) > Math.floor(lo / 10);
}
function crossesBoundarySub(k, fromA, toA, fromB, toB) {
  if (k % 100 === 0) return false;
  if (k % 10 === 0) {
    return skipsTenSub(Math.floor(fromA / 10), Math.floor(toA / 10)) ||
      skipsTenSub(Math.floor(fromB / 10), Math.floor(toB / 10));
  }
  return skipsTenSub(fromA, toA) || skipsTenSub(fromB, toB);
}
/* Expected offer set from the choice policy: landmark candidates
 * with tiers (whole hundreds between intact ten and tens-to-hundred),
 * legal filtering on both sides, dedup by amount keeping best tier
 * and most specific label, one representative per tier, then fill. */
function expectedOffered(L, R, maxChoices) {
  if (R === 0) return [];
  var lTen = tensLandmarkDownTest(L), rTen = tensLandmarkDownTest(R);
  var raw = [
    { kind: 'UNIT1', k: 1, priority: 1 },
    { kind: 'L10', k: tableKindK('L10', L, R), priority: 2 },
    { kind: 'R10', k: tableKindK('R10', L, R), priority: 2 },
    { kind: 'UNIT10', k: 10, priority: 3 },
    { kind: 'HUND', k: tableKindK('HUND', L, R), priority: 3.5 },
    { kind: 'LHUND', k: tableKindK('LHUND', L, R), priority: 4 },
    { kind: 'RHUND', k: tableKindK('RHUND', L, R), priority: 4 },
    { kind: 'FINISH', k: R, priority: 5 },
    { kind: 'LTEN', k: lTen, priority: lTen && Math.floor((L - lTen) / 10) % 10 === 0 ? 4 : 6 },
    { kind: 'RTEN', k: rTen, priority: rTen && Math.floor((R - rTen) / 10) % 10 === 0 ? 4 : 6 },
    { kind: 'L5', k: tableKindK('L5', L, R), priority: 6 },
    { kind: 'R5', k: tableKindK('R5', L, R), priority: 6 }
  ];
  var byK = {}, candidates = [];
  raw.forEach(function (c) {
    if (c.k < 1 || c.k > R) return;
    if (crossesBoundarySub(c.k, L, L - c.k, R, R - c.k)) return;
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
  [1, 2, 3, 3.5, 4, 5].forEach(function (tier) {
    take(candidates.filter(function (c) { return c.priority === tier && !chosen[c.k]; })
      .sort(function (a, b) { return a.k - b.k; })[0]);
  });
  candidates.slice().sort(function (a, b) { return a.priority - b.priority || a.k - b.k; })
    .forEach(take);
  return selected.map(function (move) {
    var n = { left: L - move.k, right: R - move.k };
    return { k: move.k, kind: move.kind, next: n, score: S.landmarkScore(n.left, n.right) };
  }).sort(function (a, b) { return a.k - b.k; });
}

/* --- Offer-count distribution over the ruling sweep ---
 * L in [10,100], R in [1,L], excluding close-number-gated states. */
(function distributions() {
  var dist = { 1: 0, 2: 0, 3: 0, 4: 0 };
  var sum = 0, n = 0;
  for (var L = 10; L <= 100; L++) {
    for (var R = 1; R <= L; R++) {
      if (S.isCloseNumberProblem(L, R)) continue;
      n++;
      var len = S.selectMoves({ left: L, right: R }).offered.length;
      dist[len]++; sum += len;
    }
  }
  check(n, 4768, 'sweep size is 4,768 (close-gated excluded)');
  deep(dist, { 1: 163, 2: 536, 3: 928, 4: 3141 },
    'flexible distribution is 163 / 536 / 928 / 3141 (optional half landmarks widen the offers)');
  check((sum / n).toFixed(2), '3.48', 'mean offer count is 3.48');
})();

/* --- Exhaustive sweep: every reachable state in the random bands --- */
/* 5,049 problems: a in 2..100, b in 1..a. (The brief's "5,151" is the
 * count of (L,R) states with 0 <= R <= L <= 100 — the full grid swept
 * in the next section — not the problem count.) BFS from each problem
 * along offered moves; each distinct reachable state is checked once. */
var visited = {};
var queue = [];
function visit(L, R) {
  var key = L + ',' + R;
  if (visited[key]) return;
  visited[key] = true;
  queue.push([L, R]);
}
var problemsSwept = 0;
for (var a = 2; a <= 100; a++) {
  for (var b = 1; b <= a; b++) { visit(a, b); problemsSwept++; }
}
while (queue.length > 0) {
  var st = queue.shift();
  var L = st[0], R = st[1];
  statesChecked++;
  var res = S.selectMoves({ left: L, right: R });
  var diff = L - R;
  if (R === 0) {
    /* Terminal */
    deep(res.offered, [], 'terminal ' + L + '-' + R + ' offers nothing');
    check(res.top, null, 'terminal ' + L + '-' + R + ' top is null');
    check(res.terminal, true, 'terminal ' + L + '-' + R + ' terminal is true');
    check(res.finishOnly, false, 'terminal ' + L + '-' + R + ' is not finish-only');
    continue;
  }
  check(res.terminal, false, 'non-terminal ' + L + '-' + R + ' terminal is false');
  /* Cap: 1-4 non-terminal */
  ok(res.offered.length >= 1 && res.offered.length <= 4, 'offer count 1-4 at ' + L + '-' + R + ' (got ' + res.offered.length + ')');
  /* 1 is present in 100% of non-terminal offer sets. */
  ok(res.offered.some(function (m) { return m.k === 1; }), '1 is offered at ' + L + '-' + R);
  /* finishOnly is true exactly when a legal FINISH is offered, and
   * TOP plays it (it completes in one move). */
  check(res.finishOnly, res.offered.some(function (m) { return m.kind === 'FINISH'; }),
    'finishOnly flag at ' + L + '-' + R);
  if (res.finishOnly) check(res.top.k, R, 'finish-state top is FINISH at ' + L + '-' + R);
  /* Offered set equals the independently computed choice-policy set. */
  deep(res.offered, expectedOffered(L, R, 4), 'offered set matches independent table at ' + L + '-' + R);
  /* Validity, kind correctness, score correctness, sorting, no duplicates, no k==R / k==0 outside FINISH */
  var seenK = {};
  var prevK = -1;
  for (var j = 0; j < res.offered.length; j++) {
    var mv = res.offered[j];
    ok(ALLOWED_KINDS.indexOf(mv.kind) !== -1, 'kind is in the table at ' + L + '-' + R);
    check(mv.k, tableKindK(mv.kind, L, R), 'offered k matches its table kind at ' + L + '-' + R);
    ok(mv.k >= 1, 'k >= 1 at ' + L + '-' + R);
    if (mv.kind === 'FINISH') {
      check(mv.k, R, 'FINISH k == R at ' + L + '-' + R);
    } else {
      ok(mv.k < R, 'non-FINISH k < R at ' + L + '-' + R + ' (never finish in disguise)');
    }
    check(mv.next.left, L - mv.k, 'next.left at ' + L + '-' + R);
    check(mv.next.right, R - mv.k, 'next.right at ' + L + '-' + R);
    check(mv.next.left - mv.next.right, diff, 'invariant conserved at ' + L + '-' + R);
    check(mv.score, S.landmarkScore(mv.next.left, mv.next.right), 'score is the landmark score at ' + L + '-' + R);
    ok(!seenK[mv.k], 'no duplicate k at ' + L + '-' + R);
    seenK[mv.k] = true;
    ok(mv.k > prevK, 'offered sorted ascending by k at ' + L + '-' + R);
    prevK = mv.k;
    /* Every offered move is legal under the flexible boundary rule
     * on both sides, and no half/arbitrary kind exists. */
    ok(!crossesBoundarySub(mv.k, L, L - mv.k, R, R - mv.k),
      'offered move skips no mandatory boundary at ' + L + '-' + R + ' (k ' + mv.k + ')');
    visit(mv.next.left, mv.next.right);
  }
  /* Determinism: same state twice gives a deep-equal result. */
  deep(S.selectMoves({ left: L, right: R }), res, 'deterministic at ' + L + '-' + R);
  /* TOP is one of the offered moves and matches topMove. */
  deep(S.topMove({ left: L, right: R }), res.top, 'topMove matches selectMoves.top at ' + L + '-' + R);
  var topInOffered = res.offered.some(function (m) { return m.k === res.top.k && m.kind === res.top.kind; });
  ok(topInOffered, 'top is an offered move at ' + L + '-' + R);
  /* Reachability: every offered move's next state reaches terminal via TOP. */
  for (var q = 0; q < res.offered.length; q++) {
    var path = topWalk(res.offered[q].next.left, res.offered[q].next.right);
    ok(path.length >= 0, 'offered next state reaches terminal at ' + L + '-' + R);
  }
}

/* --- Reachability + shortest-path property over the full 0..100 grid --- */
for (var Lg = 0; Lg <= 100; Lg++) {
  for (var Rg = 0; Rg <= Lg; Rg++) {
    var opt = S.optimalCompletionLength({ left: Lg, right: Rg });
    if (Rg === 0) {
      check(opt, 0, 'optimal length 0 at terminal ' + Lg + '-' + Rg);
      continue;
    }
    var walk = topWalk(Lg, Rg);
    check(walk.length, opt, 'TOP walk length equals optimal at ' + Lg + '-' + Rg);
    /* Shortest-path recurrence: opt == 1 + min over offered of opt(next). */
    var offeredG = S.selectMoves({ left: Lg, right: Rg }).offered;
    var minNext = Infinity;
    for (var g = 0; g < offeredG.length; g++) {
      var o = S.optimalCompletionLength(offeredG[g].next);
      if (o < minNext) minNext = o;
    }
    check(opt, 1 + minNext, 'optimal recurrence at ' + Lg + '-' + Rg);
    /* Never offers k == R except FINISH, never k == 0, on the whole grid. */
    for (var h = 0; h < offeredG.length; h++) {
      ok(offeredG[h].k >= 1, 'grid k >= 1 at ' + Lg + '-' + Rg);
      if (offeredG[h].kind !== 'FINISH') ok(offeredG[h].k < Rg, 'grid non-FINISH k < R at ' + Lg + '-' + Rg);
    }
    /* 1 is offered at every non-terminal grid state, too. */
    ok(offeredG.some(function (m) { return m.k === 1; }), 'grid 1 is offered at ' + Lg + '-' + Rg);
  }
}

/* --- Large states (outside the random bands): validity + TOP terminates --- */
var largeStates = [[845, 367], [838, 360], [999, 999], [999, 1], [500, 499], [100, 99]];
for (var ls = 0; ls < largeStates.length; ls++) {
  var LL = largeStates[ls][0], RR = largeStates[ls][1];
  var lw = topWalk(LL, RR);
  check(lw.length, S.optimalCompletionLength({ left: LL, right: RR }), 'large-state TOP walk is optimal at ' + LL + '-' + RR);
}

console.log(checks + ' strategic-moves checks passed (' + problemsSwept + ' problems swept, ' + statesChecked + ' reachable states checked, ' + topWalks + ' TOP walks to terminal).');
