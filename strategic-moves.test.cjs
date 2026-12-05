/* Strategic Arithmetic — strategy-selection policy tests (subtraction only).
 * Run: node strategic-moves.test.cjs
 * Covers DESIGN.md rules R1-R7 and R10 plus DECISION.md Fix A (TOP by
 * shortest completion) and Fix B (close-number gate, B2): exhaustive
 * offer-set checks over every reachable state in the random bands
 * (a in 2..100, b in 1..a — 5,049 problems), reachability and
 * shortest-path properties over the full 0..100 state grid (5,151 states), literal
 * SEQUENCES.md S1-S10 offer sets, the two TOP-path pins (32-27 in 3,
 * 91-89 in 4), the close-number gate pins, and the 1-4 offer cap. */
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

/* --- SEQUENCES.md S1-S10 offer sets, literal --- */
/* S1 flagship */
deep(ks({ left: 32, right: 27 }), [2, 7], 'S1 32-27 offers [2,7]');
deep(kinds({ left: 32, right: 27 }), ['L10', 'R10'], 'S1 32-27 kinds are L10, R10');
deep(ks({ left: 30, right: 25 }), [5, 10, 20], 'S1 30-25 offers [5,10,20]');
deep(ks({ left: 10, right: 5 }), [5], 'S1 10-5 finishes alone');
check(S.selectMoves({ left: 10, right: 5 }).finishOnly, true, 'S1 10-5 is finish-only');
/* S2 doubles, S3 small numbers: finish-only */
deep(ks({ left: 14, right: 7 }), [7], 'S2 14-7 doubles finish [7]');
deep(kinds({ left: 14, right: 7 }), ['FINISH'], 'S2 14-7 kind is FINISH');
deep(ks({ left: 9, right: 3 }), [3], 'S3 9-3 finishes [3]');
/* S4 branching */
deep(ks({ left: 47, right: 26 }), [6, 7], 'S4 47-26 offers [6,7]');
deep(ks({ left: 40, right: 19 }), [9, 10], 'S4 40-19 offers [9,10]');
deep(ks({ left: 41, right: 20 }), [1, 10], 'S4 41-20 offers [1,10]');
deep(ks({ left: 31, right: 10 }), [1], 'S4 31-10 offers [1] only');
deep(ks({ left: 30, right: 9 }), [4, 5], 'S4 30-9 offers [4,5]');
deep(ks({ left: 25, right: 4 }), [4], 'S4 25-4 finishes [4]');
/* S5 near-double */
deep(ks({ left: 27, right: 13 }), [3, 7], 'S5 27-13 offers [3,7]');
deep(ks({ left: 20, right: 6 }), [1, 5], 'S5 20-6 offers [1,5]');
deep(ks({ left: 15, right: 1 }), [1], 'S5 15-1 finishes [1]');
/* S6 crossing a tens boundary */
deep(ks({ left: 43, right: 28 }), [3, 8], 'S6 43-28 offers [3,8]');
deep(ks({ left: 40, right: 25 }), [5, 10, 20], 'S6 40-25 offers [5,10,20]');
deep(ks({ left: 20, right: 5 }), [5], 'S6 20-5 finishes [5]');
/* S7 multiples of 5 and 10 */
deep(ks({ left: 60, right: 35 }), [5, 10, 30], 'S7 60-35 offers [5,10,30]');
deep(ks({ left: 30, right: 5 }), [5], 'S7 30-5 finishes [5]');
/* S8 equal operands */
deep(ks({ left: 40, right: 40 }), [10, 20], 'S8 40-40 offers [10,20]');
deep(ks({ left: 30, right: 30 }), [10], 'S8 30-30 offers [10] only');
deep(ks({ left: 20, right: 20 }), [10], 'S8 20-20 offers [10] only');
deep(ks({ left: 10, right: 10 }), [5], 'S8 10-10 offers [5] only');
deep(ks({ left: 5, right: 5 }), [5], 'S8 5-5 finishes [5]');
/* S9 large quantities */
deep(ks({ left: 845, right: 367 }), [5, 7], 'S9 845-367 offers [5,7]');
deep(ks({ left: 838, right: 360 }), [8, 10, 180, 300], 'S9 838-360 offers [8,10,180,300] — the only 4-choice state');
deep(ks({ left: 538, right: 60 }), [8, 10, 30], 'S9 538-60 offers [8,10,30]');
deep(ks({ left: 528, right: 50 }), [8, 10], 'S9 528-50 offers [8,10]');
deep(ks({ left: 520, right: 42 }), [2, 10, 40], 'S9 520-42 offers [2,10,40]');
deep(ks({ left: 480, right: 2 }), [2], 'S9 480-2 finishes [2]');
/* S10 odd/even */
deep(ks({ left: 53, right: 18 }), [3, 8], 'S10 53-18 offers [3,8]');
deep(ks({ left: 50, right: 15 }), [5, 10], 'S10 50-15 offers [5,10]');
deep(ks({ left: 40, right: 5 }), [5], 'S10 40-5 finishes [5]');
/* Extra literals: equal operands at other scales, terminal at start */
deep(ks({ left: 100, right: 100 }), [10, 50], '100-100 offers [10,50]');
deep(ks({ left: 999, right: 999 }), [9], '999-999 offers [9] only');
deep(ks({ left: 2, right: 2 }), [2], '2-2 finishes [2]');
deep(S.selectMoves({ left: 7, right: 0 }), { offered: [], top: null, terminal: true, finishOnly: false }, '7-0 is terminal at start');
deep(S.selectMoves({ left: 0, right: 0 }), { offered: [], top: null, terminal: true, finishOnly: false }, '0-0 is terminal at start');
check(S.optimalCompletionLength({ left: 7, right: 0 }), 0, 'terminal optimal length is 0');

/* --- TOP-path pins (DECISION.md Fix A) --- */
deep(topWalk(32, 27), [2, 20, 5], 'TOP path 32-27 is 2, 20, 5 (3 moves, the handoff path)');
deep(topWalk(91, 89), [1, 80, 3, 5], 'TOP path 91-89 is 1, 80, 3, 5 (4 moves via 90-88, 10-8, 7-5, 2-0)');
check(S.optimalCompletionLength({ left: 32, right: 27 }), 3, 'optimal length 32-27 is 3');
check(S.optimalCompletionLength({ left: 91, right: 89 }), 4, 'optimal length 91-89 is 4');
check(S.topMove({ left: 32, right: 27 }).k, 2, 'TOP first move 32-27 is 2 (L10, not 7)');
check(S.topMove({ left: 30, right: 25 }).k, 20, 'TOP move 30-25 is 20 (TENS), not the 5');

/* --- Offer cap: 1-4, maxChoices respected (cap is 4, not 3) --- */
deep(ks({ left: 838, right: 360 }), [8, 10, 180, 300], 'default cap is 4: 838-360 offers all four');
deep(ks({ left: 838, right: 360 }, { maxChoices: 3 }), [8, 180, 300], 'maxChoices 3 keeps the three highest-priority kinds');
deep(ks({ left: 838, right: 360 }, { maxChoices: 2 }), [8, 300], 'maxChoices 2 keeps L10 and HUND');
deep(ks({ left: 838, right: 360 }, { maxChoices: 1 }), [8], 'maxChoices 1 keeps only the highest-priority kind');
deep(ks({ left: 838, right: 360 }, { maxChoices: 99 }), [8, 10, 180, 300], 'maxChoices above 4 clamps to 4');
check(S.selectMoves({ left: 838, right: 360 }, { maxChoices: 0 }).offered.length, 1, 'maxChoices below 1 clamps to 1');
check(S.topMove({ left: 838, right: 360 }, { maxChoices: 2 }).k, 8, 'TOP under maxChoices 2 is 8 (both offered moves complete in 3, L10 outranks HUND on the tie)');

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
check(S.isStrategicEligible(32, 27, 'easy'), false, 'easy is never strategic');
check(S.isStrategicEligible(91, 89, 'medium'), false, '91-89 medium is gated out (close number)');
check(S.isStrategicEligible(91, 89, 'big'), false, '91-89 big is gated out (close number)');
check(S.isStrategicEligible(9, 6, 'easy'), false, '9-6 easy is never strategic');
check(S.isStrategicEligible(9, 6, 'medium'), true, '9-6 medium is strategic-eligible (small subtrahend, not gated)');
check(S.isStrategicEligible(32, 27, 'hard'), false, 'unknown level is never strategic');

/* --- Independent candidate table (test-side reimplementation) --- */
var ALLOWED_KINDS = ['FINISH', 'L10', 'R10', 'HUND', 'TENS', 'L5', 'R5', 'HALF', 'UNIT10', 'UNIT5', 'UNIT1'];
function tableKindK(kind, L, R) {
  switch (kind) {
    case 'FINISH': return R;
    case 'L10': return L % 10;
    case 'R10': return R % 10;
    case 'HUND': return 100 * Math.floor(R / 100);
    case 'TENS': return 10 * Math.floor(R / 10);
    case 'L5': return L % 5;
    case 'R5': return R % 5;
    case 'HALF': return (R % 2 === 0) ? R / 2 : 0;
    case 'UNIT10': return 10;
    case 'UNIT5': return 5;
    case 'UNIT1': return 1;
    default: throw new Error('unknown kind ' + kind);
  }
}
function expectedOffered(L, R, maxChoices) {
  if (R === 0) return [];
  if (R <= 5 || L === 2 * R) {
    return [{ k: R, kind: 'FINISH', next: { left: L - R, right: 0 }, score: S.landmarkScore(L - R, 0) }];
  }
  var order = ['L10', 'R10', 'HUND', 'TENS', 'L5', 'R5', 'HALF', 'UNIT10', 'UNIT5', 'UNIT1'];
  var scored = [];
  for (var j = 0; j < order.length; j++) {
    var k = tableKindK(order[j], L, R);
    if (k < 1 || k >= R) continue;
    var n = { left: L - k, right: R - k };
    scored.push({ k: k, kind: order[j], next: n, score: S.landmarkScore(n.left, n.right) });
  }
  var best = Math.max.apply(null, scored.map(function (m) { return m.score; }));
  var seen = {};
  var topTier = [];
  for (var t = 0; t < scored.length; t++) {
    if (scored[t].score !== best || seen[scored[t].k]) continue;
    seen[scored[t].k] = true;
    topTier.push(scored[t]);
    if (topTier.length >= maxChoices) break;
  }
  topTier.sort(function (a, b) { return a.k - b.k; });
  return topTier;
}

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
    /* R10 terminal */
    deep(res.offered, [], 'terminal ' + L + '-' + R + ' offers nothing');
    check(res.top, null, 'terminal ' + L + '-' + R + ' top is null');
    check(res.terminal, true, 'terminal ' + L + '-' + R + ' terminal is true');
    check(res.finishOnly, false, 'terminal ' + L + '-' + R + ' is not finish-only');
    continue;
  }
  check(res.terminal, false, 'non-terminal ' + L + '-' + R + ' terminal is false');
  /* R3 cap: 1-4 non-terminal */
  ok(res.offered.length >= 1 && res.offered.length <= 4, 'offer count 1-4 at ' + L + '-' + R + ' (got ' + res.offered.length + ')');
  /* R5 finish-only, both directions */
  var finishShouldApply = (R <= 5 || L === 2 * R);
  check(res.finishOnly, finishShouldApply, 'finishOnly flag at ' + L + '-' + R);
  if (finishShouldApply) {
    deep(res.offered.map(function (m) { return m.k; }), [R], 'finish-only offers [R] at ' + L + '-' + R);
    check(res.offered[0].kind, 'FINISH', 'finish-only kind at ' + L + '-' + R);
    check(res.top.k, R, 'finish-only top at ' + L + '-' + R);
  }
  /* Offered set equals the independently computed top-tier set (R2/R4/cap/dedup). */
  deep(res.offered, expectedOffered(L, R, 4), 'offered set matches independent table at ' + L + '-' + R);
  /* R1 validity, R2 kind correctness, score correctness, sorting, no duplicates, no k==R / k==0 outside FINISH */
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
    visit(mv.next.left, mv.next.right);
  }
  /* R4 top-tier only: every offered score equals the best candidate score. */
  var allCandidates = ['L10', 'R10', 'HUND', 'TENS', 'L5', 'R5', 'HALF', 'UNIT10', 'UNIT5', 'UNIT1']
    .map(function (kind) { return tableKindK(kind, L, R); })
    .filter(function (k) { return k >= 1 && k < R; })
    .map(function (k) { return S.landmarkScore(L - k, R - k); });
  var bestScore = finishShouldApply ? null : Math.max.apply(null, allCandidates);
  if (!finishShouldApply) {
    for (var s = 0; s < res.offered.length; s++) {
      check(res.offered[s].score, bestScore, 'offered move is top-tier at ' + L + '-' + R);
    }
  }
  /* R6 determinism: same state twice gives a deep-equal result. */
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
