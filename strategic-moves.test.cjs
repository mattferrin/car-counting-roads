/* Strategic Arithmetic — strategy-selection policy tests (subtraction only).
 * Run: node strategic-moves.test.cjs
 * Covers DESIGN.md rules R1-R3, R6-R7 and R10 as restated by the V5 offer
 * rule (PHASE4-OFFER-RULE.md): offer every named strategy — round
 * landings (score >= 1), whole place-value components (TENS/HUND,
 * whatever they score), and the safe step of 1, always present and never
 * cut by the cap; FINISH plus 1 (except R == 1). Bridging (P0): a
 * ones-group move must not take the left side past the next multiple
 * of 10 below it — landing exactly on it is allowed, jumping past it
 * is not; whole-ten moves are exempt, and a FINISH whose ones-group k
 * would cross is not offered at that state. The V0 (top-tier-only)
 * rule is kept as a test-side reimplementation solely to reproduce the
 * baseline distribution and to prove zero optimal-length regressions —
 * the baseline is bridging-aware too, so the comparison is over the
 * same legal moves.
 * Exhaustive offer-set checks over every reachable state in the random
 * bands (a in 2..100, b in 1..a — 5,049 problems), reachability and
 * shortest-path properties over the full 0..100 state grid (5,151 states),
 * literal SEQUENCES.md S1-S10 offer sets under V5, the TOP-path pins
 * (32-27 in 3, 91-89 in 4 — the bridging rule costs one move there),
 * the close-number gate pins, the 1-4 offer cap, and the V5/V0
 * distributions over the L 10..100 sweep (n = 4,768, close-gated
 * states excluded). */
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

/* --- SEQUENCES.md S1-S10 offer sets, literal, under V5 --- */
/* S1 flagship: TENS 20 is in now, and 1 is always present */
deep(ks({ left: 32, right: 27 }), [1, 2, 20], 'S1 32-27 offers [1,2,20] — R10 7 would jump the 30 boundary (32 -> 25), so bridging blocks it');
deep(kinds({ left: 32, right: 27 }), ['UNIT1', 'L10', 'TENS'], 'S1 32-27 kinds are UNIT1, L10, TENS');
deep(ks({ left: 30, right: 25 }), [1, 5, 10, 20], 'S1 30-25 offers [1,5,10,20]');
deep(ks({ left: 10, right: 5 }), [1, 5], 'S1 10-5 offers FINISH plus 1');
check(S.selectMoves({ left: 10, right: 5 }).finishOnly, true, 'S1 10-5 is a finish state');
/* S2 doubles, S3 small numbers: FINISH plus 1 (except R == 1, where they coincide) */
deep(ks({ left: 14, right: 7 }), [1, 2], 'S2 14-7 doubles does NOT finish: FINISH 7 would jump the 10 boundary (14 -> 7), so bridging blocks it; L10 4 is blocked too (the right 7 -> 3 passes through 5), so R5 2 is offered instead');
deep(kinds({ left: 14, right: 7 }), ['UNIT1', 'R5'], 'S2 14-7 kinds are UNIT1, R5');
deep(ks({ left: 9, right: 3 }), [1, 3], 'S3 9-3 offers [1,3]');
/* S4 branching */
deep(ks({ left: 47, right: 26 }), [1, 20], 'S4 47-26 offers [1,20] — L10 7 is blocked: the left would land on 40 but the right 26 -> 19 passes through 20; L5 2 and R10 6 are blocked too (the right 26 -> 24 passes through 25; the left 47 -> 41 passes through 45), so the 1 (R5) and TENS 20 remain');
deep(kinds({ left: 47, right: 26 }), ['R5', 'TENS'], 'S4 47-26: the 1 is R5');
deep(ks({ left: 40, right: 19 }), [1, 4, 10], 'S4 40-19 offers [1,4,10] — R10 9 would jump the 35 five (40 -> 31), so bridging blocks it');
deep(ks({ left: 41, right: 20 }), [1, 10], 'S4 41-20 offers [1,10] — R5 5 would jump the 40 boundary (41 -> 36), so bridging blocks it');
deep(ks({ left: 31, right: 10 }), [1], 'S4 31-10 offers [1] only — UNIT5 5 would jump the 30 boundary (31 -> 26), so bridging blocks it; the 1 is L10');
deep(ks({ left: 30, right: 9 }), [1, 4], 'S4 30-9 offers [1,4] — L10 0 is nothing, R10 9 equals the remainder, and UNIT5 5 would jump the 25 five (30 -> 25 is a landing, but the right 9 -> 4 passes through 5)');
deep(ks({ left: 25, right: 4 }), [1, 4], 'S4 25-4 offers [1,4]');
/* S5 near-double */
deep(ks({ left: 27, right: 13 }), [1, 2, 10], 'S5 27-13 offers [1,2,10] — L10 7 is blocked: the left would land on 20 but the right 13 -> 6 passes through 10; R10 3 is blocked too (the left 27 -> 24 passes through 25), so L5 2 takes its slot');
deep(ks({ left: 20, right: 6 }), [1], 'S5 20-6 offers [1] only — UNIT5 5 would jump the 15 five (20 -> 15 is a landing, but the right 6 -> 1 passes through 5); the 1 is R5, landing the right on 5');
deep(kinds({ left: 20, right: 6 }), ['R5'], 'S5 20-6: the 1 is R5');
deep(ks({ left: 15, right: 1 }), [1], 'S5 15-1 finishes [1] — FINISH and 1 coincide');
/* S6 crossing a tens boundary */
deep(ks({ left: 43, right: 28 }), [1, 3, 20], 'S6 43-28 offers [1,3,20] — R10 8 would jump the 40 boundary (43 -> 35), so bridging blocks it');
deep(ks({ left: 40, right: 25 }), [1, 5, 10, 20], 'S6 40-25 offers [1,5,10,20]');
deep(ks({ left: 20, right: 5 }), [1, 5], 'S6 20-5 offers [1,5]');
/* S7 multiples of 5 and 10 */
deep(ks({ left: 60, right: 35 }), [1, 5, 10], 'S7 60-35 offers [1,5,10] — TENS 30 would jump the 50 boundary (60 -> 30), so bridging blocks it; LTEN 10 lands the left tens on 50 instead');
deep(ks({ left: 30, right: 5 }), [1, 5], 'S7 30-5 offers [1,5]');
/* S8 equal operands */
deep(ks({ left: 40, right: 40 }), [1, 5, 10, 20], 'S8 40-40 offers [1,5,10,20]');
deep(ks({ left: 30, right: 30 }), [1, 5, 10], 'S8 30-30 offers [1,5,10] — HALF 15 would jump the 20 boundary (30 -> 15), so bridging blocks it');
deep(ks({ left: 20, right: 20 }), [1, 5, 10], 'S8 20-20 offers [1,5,10]');
deep(ks({ left: 10, right: 10 }), [1, 5], 'S8 10-10 offers [1,5]');
deep(ks({ left: 5, right: 5 }), [1, 5], 'S8 5-5 offers [1,5]');
/* S9 large quantities */
deep(ks({ left: 845, right: 367 }), [1, 2, 10, 300], 'S9 845-367 offers [1,2,10,300] — R10 7 would jump the 840 boundary (845 -> 838), so bridging blocks it; TENS 360 would jump 800 and 350, so RTEN 10 lands the right tens on 350 instead');
deep(ks({ left: 838, right: 360 }), [1, 3, 10, 300], 'S9 838-360 offers [1,3,10,300] — L10 8 would jump the 835 five (838 -> 830), so bridging blocks it; RTEN 10 lands the right tens on 350');
deep(ks({ left: 538, right: 60 }), [1, 3, 10], 'S9 538-60 offers [1,3,10] — L10 8 would jump the 535 five (538 -> 530), and LTEN 30 would jump the right fifty (60 -> 30), so RTEN 10 lands the right tens on 50 instead');
deep(ks({ left: 528, right: 50 }), [1, 3, 10, 20], 'S9 528-50 offers [1,3,10,20] — L10 8 would jump the 525 five (528 -> 520), so bridging blocks it; LTEN 20 lands the left tens on 500');
deep(ks({ left: 520, right: 42 }), [1, 2, 10, 20], 'S9 520-42 offers [1,2,10,20] — TENS 40 would jump the 500 boundary (520 -> 480), so LTEN 20 lands the left tens on 500 instead');
deep(ks({ left: 480, right: 2 }), [1, 2], 'S9 480-2 offers [1,2]');
/* S10 odd/even */
deep(ks({ left: 53, right: 18 }), [1, 3, 10], 'S10 53-18 offers [1,3,10] — R10 8 would jump the 50 boundary (53 -> 45), so bridging blocks it');
deep(ks({ left: 50, right: 15 }), [1, 5, 10], 'S10 50-15 offers [1,5,10]');
deep(ks({ left: 40, right: 5 }), [1, 5], 'S10 40-5 offers [1,5]');
/* Extra literals: equal operands at other scales, terminal at start, V5 edge cases */
deep(ks({ left: 100, right: 100 }), [1, 5, 10, 50], '100-100 offers [1,5,10,50]');
deep(ks({ left: 999, right: 999 }), [1, 4, 40, 900], '999-999 offers [1,4,40,900] — L10 9 would jump the 995 five and TENS 990 would jump the 950 fifty, so LTEN 40 lands the left tens on 950 instead');
deep(ks({ left: 2, right: 2 }), [1, 2], '2-2 offers [1,2]');
deep(ks({ left: 99, right: 99 }), [1, 4, 40], '99-99 offers [1,4,40] — L10 9 would jump the 95 five and TENS 90 would jump the 50 fifty, so LTEN 40 lands the left tens on 50 instead');
deep(ks({ left: 50, right: 20 }), [1, 5, 10], '50-20 offers [1,5,10]');
deep(ks({ left: 29, right: 25 }), [1, 4, 10, 20], '29-25 offers [1,4,10,20] — L10 9 is blocked: the left would land on 20 but the right 25 -> 16 passes through 20, and R10 5 is blocked (the left 29 -> 24 passes through 25), so L5 4 takes its slot; UNIT10 10 is in');
deep(ks({ left: 71, right: 48 }), [1, 20], '71-48 offers [1,20] — R5 3 and R10 8 would both jump the 70 boundary (71 -> 68 and 71 -> 63), so bridging blocks them; TENS 40 would jump the left fifty (71 -> 31), so LTEN 20 lands the left tens on 50 instead');
deep(kinds({ left: 71, right: 48 }), ['L10', 'LTEN'], '71-48: the 1 is L10, the 20 is LTEN');
deep(ks({ left: 63, right: 29 }), [1, 3, 10], '63-29 offers [1,3,10] — R10 9 would jump the 60 boundary (63 -> 54), so bridging blocks it; TENS 20 would jump the left fifty (63 -> 43), so LTEN 10 lands the left tens on 50 instead');
deep(ks({ left: 52, right: 38 }), [1, 2, 30], '52-38 offers [1,2,30] — R10 8 would jump the 50 boundary (52 -> 44), so bridging blocks it');
deep(ks({ left: 84, right: 27 }), [1, 2, 20], '84-27 offers [1,2,20] — L10 7 would jump the 80 boundary (84 -> 77), so bridging blocks it; L5 4 is blocked too (the right 27 -> 23 passes through 25)');
deep(ks({ left: 95, right: 70 }), [1, 5, 10, 20], '95-70 offers [1,5,10,20] — HALF 35 would jump 90, 80 and 70, so bridging blocks it; RTEN 20 lands the right tens on 50');
/* The remaining 1-choice states are only forced ones: 1 is itself the
 * unique landmark move here (taking 1 rounds both sides at once). */
deep(ks({ left: 11, right: 6 }), [1], '11-6 offers [1] only — 1 is the unique landmark move');
deep(ks({ left: 16, right: 6 }), [1], '16-6 offers [1] only');
deep(ks({ left: 21, right: 6 }), [1], '21-6 offers [1] only');
deep(S.selectMoves({ left: 7, right: 0 }), { offered: [], top: null, terminal: true, finishOnly: false }, '7-0 is terminal at start');
deep(S.selectMoves({ left: 0, right: 0 }), { offered: [], top: null, terminal: true, finishOnly: false }, '0-0 is terminal at start');
check(S.optimalCompletionLength({ left: 7, right: 0 }), 0, 'terminal optimal length is 0');

/* --- TOP-path pins (DECISION.md Fix A, under V5) --- */
deep(topWalk(32, 27), [2, 20, 5], 'TOP path 32-27 is 2, 20, 5 (3 moves, the handoff path)');
deep(topWalk(91, 89), [1, 30, 3, 50, 2, 3], 'TOP path 91-89 is 1, 30, 3, 50, 2, 3 (6 moves — the old shortcut 80 jumped the 50 fifty, so TOP lands 90 by 1, then 60 by RTEN 30, then 55 by 3, then 7 by TENS 50, then 5 by 2, then FINISH by 3)');
deep(topWalk(47, 26), [20, 1, 1, 4], 'TOP path 47-26 is 20, 1, 1, 4 (4 moves, leads with the place-value move)');
deep(topWalk(838, 360), [300, 3, 30, 20, 2, 3, 2], 'TOP path 838-360 is 300, 3, 30, 20, 2, 3, 2 (7 moves — the old 8 jumped the 835 five, so TOP leads with the hundred, then the five)');
deep(topWalk(52, 38), [2, 30, 1, 4, 1], 'TOP path 52-38 is 2, 30, 1, 4, 1 (5 moves — R10 8 jumps the 50 boundary, so the path goes via the boundary first)');
deep(topWalk(27, 13), [10, 2, 1], 'TOP path 27-13 is 10, 2, 1 (3 moves — the old 3 jumped the 25 five)');
check(S.optimalCompletionLength({ left: 32, right: 27 }), 3, 'optimal length 32-27 is 3');
check(S.optimalCompletionLength({ left: 91, right: 89 }), 6, 'optimal length 91-89 is 6 under V5 with the hierarchical rule (was 4 under the tens-only rule — one extra move to respect the 90 boundary, plus the 50 fifty)');
check(S.topMove({ left: 32, right: 27 }).k, 2, 'TOP first move 32-27 is 2 (L10, not 7)');
check(S.topMove({ left: 30, right: 25 }).k, 20, 'TOP move 30-25 is 20 (TENS), not the 5');
check(S.topMove({ left: 10, right: 5 }).k, 5, 'TOP move 10-5 is still FINISH (5), not the safe 1');

/* --- Offer cap: 1-4, maxChoices respected, 1 never cut (cap is 4, not 3) --- */
deep(ks({ left: 838, right: 360 }), [1, 3, 10, 300], 'default cap is 4: 838-360 offers all four');
deep(ks({ left: 838, right: 360 }, { maxChoices: 3 }), [1, 10, 300], 'maxChoices 3 keeps 1 plus the two highest-priority kinds (L5 3 is cut, not 1)');
deep(ks({ left: 838, right: 360 }, { maxChoices: 2 }), [1, 300], 'maxChoices 2 keeps 1 plus HUND');
deep(ks({ left: 838, right: 360 }, { maxChoices: 1 }), [1], 'maxChoices 1 keeps only 1 — 1 takes the last slot');
deep(ks({ left: 838, right: 360 }, { maxChoices: 99 }), [1, 3, 10, 300], 'maxChoices above 4 clamps to 4');
check(S.selectMoves({ left: 838, right: 360 }, { maxChoices: 0 }).offered.length, 1, 'maxChoices below 1 clamps to 1');
check(S.topMove({ left: 838, right: 360 }, { maxChoices: 2 }).k, 300, 'TOP under maxChoices 2 is 300 (HUND)');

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
var ALLOWED_KINDS = ['FINISH', 'L10', 'R10', 'HUND', 'TENS', 'LTEN', 'RTEN', 'L5', 'R5', 'HALF', 'UNIT10', 'UNIT5', 'UNIT1'];
/* Nearest tens-boundary amount, test-side: the previous multiple of 5
 * in the tens component (0 counts as a boundary). */
function tensBoundaryDownTest(value) {
  var t = Math.floor(value / 10);
  if (t === 0) return 0;
  var prev = (t % 5 === 0) ? t - 5 : Math.floor(t / 5) * 5;
  return (t - prev) * 10;
}
function tableKindK(kind, L, R) {
  switch (kind) {
    case 'FINISH': return R;
    case 'L10': return L % 10;
    case 'R10': return R % 10;
    case 'HUND': return 100 * Math.floor(R / 100);
    case 'TENS': return 10 * Math.floor(R / 10);
    case 'LTEN': return tensBoundaryDownTest(L);
    case 'RTEN': return tensBoundaryDownTest(R);
    case 'L5': return L % 5;
    case 'R5': return R % 5;
    case 'HALF': return (R % 2 === 0) ? R / 2 : 0;
    case 'UNIT10': return 10;
    case 'UNIT5': return 5;
    case 'UNIT1': return 1;
    default: throw new Error('unknown kind ' + kind);
  }
}
/* The hierarchical bridging rule, test-side: a grouped move must not
 * skip a boundary at its own scale on either side — ones-based moves
 * (k % 10 !== 0) must not pass a multiple of 5 or 10 strictly between
 * a side's start and landing values, tens-based moves (k % 10 === 0,
 * k % 100 !== 0) must not pass a multiple of 50 or 100, checked at
 * the tens-component scale, and whole-hundred moves (k % 100 === 0)
 * are exempt. Landing exactly on a boundary is allowed; a single unit
 * at the active place can never cross. A FINISH whose k would cross
 * on either side is not offered. */
function crossesMultipleOfFiveSub(from, to) {
  if (from === to) return false;
  var lo = Math.min(from, to), hi = Math.max(from, to);
  return Math.floor((hi - 1) / 5) > Math.floor(lo / 5);
}
function crossesBoundarySub(k, fromA, toA, fromB, toB) {
  if (k % 100 === 0) return false;
  if (k % 10 === 0) {
    return crossesMultipleOfFiveSub(Math.floor(fromA / 10), Math.floor(toA / 10)) ||
      crossesMultipleOfFiveSub(Math.floor(fromB / 10), Math.floor(toB / 10));
  }
  return crossesMultipleOfFiveSub(fromA, toA) || crossesMultipleOfFiveSub(fromB, toB);
}
function finishOfferedSub(L, R) {
  if (!(R <= 5 || L === 2 * R)) return false;
  return !crossesBoundarySub(R, L, L - R, R, 0);
}
/* V5 offer set, reimplemented from PHASE4-OFFER-RULE.md §1: keep score >= 1
 * or TENS/HUND/LTEN/RTEN, dedup by k keeping higher priority, append 1 if absent,
 * cap by removing the lowest-priority non-1 move — and the hierarchical
 * bridging rule on top: a candidate that would skip a boundary at its
 * own scale on either side is skipped, and a FINISH whose k would
 * cross falls through to the ordinary offers instead. */
function expectedOfferedV5(L, R, maxChoices) {
  if (R === 0) return [];
  if (finishOfferedSub(L, R)) {
    var out = [{ k: R, kind: 'FINISH', next: { left: L - R, right: 0 }, score: S.landmarkScore(L - R, 0) }];
    if (R > 1) {
      out.push({ k: 1, kind: 'UNIT1', next: { left: L - 1, right: R - 1 }, score: S.landmarkScore(L - 1, R - 1) });
    }
    out.sort(function (a, b) { return a.k - b.k; });
    return out;
  }
  var order = ['L10', 'R10', 'HUND', 'TENS', 'LTEN', 'RTEN', 'L5', 'R5', 'HALF', 'UNIT10', 'UNIT5', 'UNIT1'];
  var scored = [];
  for (var j = 0; j < order.length; j++) {
    var k = tableKindK(order[j], L, R);
    if (k < 1 || k >= R) continue;
    if (crossesBoundarySub(k, L, L - k, R, R - k)) continue;
    var n = { left: L - k, right: R - k };
    scored.push({ k: k, kind: order[j], next: n, score: S.landmarkScore(n.left, n.right) });
  }
  var seen = {};
  var kept = [];
  for (var t = 0; t < scored.length; t++) {
    if (scored[t].score < 1 && scored[t].kind !== 'TENS' && scored[t].kind !== 'HUND' && scored[t].kind !== 'LTEN' && scored[t].kind !== 'RTEN') continue;
    if (seen[scored[t].k]) continue;
    seen[scored[t].k] = true;
    kept.push(scored[t]);
  }
  if (!seen[1]) {
    kept.push({ k: 1, kind: 'UNIT1', next: { left: L - 1, right: R - 1 }, score: S.landmarkScore(L - 1, R - 1) });
  }
  while (kept.length > maxChoices) {
    var cut = -1;
    for (var u = kept.length - 1; u >= 0; u--) {
      if (kept[u].k !== 1) { cut = u; break; }
    }
    if (cut === -1) break;
    kept.splice(cut, 1);
  }
  kept.sort(function (a, b) { return a.k - b.k; });
  return kept;
}
/* V0 offer set (DESIGN.md §3.2 top-tier-only), kept only to reproduce the
 * baseline distribution and to prove zero optimal-length regressions.
 * The baseline is bridging-aware: the same legal moves as V5, so the
 * comparison measures offer breadth, not moves V5 is no longer allowed
 * to make. Without the filter the old baseline would still offer the
 * boundary-skipping moves and V5 would "regress" on 152 problems by
 * construction. */
function expectedOfferedV0(L, R, maxChoices) {
  if (R === 0) return [];
  if (finishOfferedSub(L, R)) {
    return [{ k: R, kind: 'FINISH', next: { left: L - R, right: 0 }, score: S.landmarkScore(L - R, 0) }];
  }
  var order = ['L10', 'R10', 'HUND', 'TENS', 'LTEN', 'RTEN', 'L5', 'R5', 'HALF', 'UNIT10', 'UNIT5', 'UNIT1'];
  var scored = [];
  for (var j = 0; j < order.length; j++) {
    var k = tableKindK(order[j], L, R);
    if (k < 1 || k >= R) continue;
    if (crossesBoundarySub(k, L, L - k, R, R - k)) continue;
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
/* V0 optimal completion length, memoized over the test-side V0 offers. */
var optimalMemoV0 = {};
function optimalLengthV0(L, R) {
  if (R === 0) return 0;
  var key = L * 1000 + R;
  if (optimalMemoV0[key] !== undefined) return optimalMemoV0[key];
  var offered = expectedOfferedV0(L, R, 4);
  var best = Infinity;
  for (var j = 0; j < offered.length; j++) {
    var total = 1 + optimalLengthV0(offered[j].next.left, offered[j].next.right);
    if (total < best) best = total;
  }
  optimalMemoV0[key] = best;
  return best;
}

/* --- V5 vs V0 distributions over the ruling sweep ---
 * L in [10,100], R in [1,L], excluding close-number-gated states
 * (n = 4,768). V5 measured by the module; V0 reproduced by the
 * test-side reimplementation above. */
(function distributions() {
  var distV5 = { 1: 0, 2: 0, 3: 0, 4: 0 };
  var distV0 = { 1: 0, 2: 0, 3: 0, 4: 0 };
  var sumV5 = 0, sumV0 = 0, n = 0;
  for (var L = 10; L <= 100; L++) {
    for (var R = 1; R <= L; R++) {
      if (S.isCloseNumberProblem(L, R)) continue;
      n++;
      var lenV5 = S.selectMoves({ left: L, right: R }).offered.length;
      var lenV0 = expectedOfferedV0(L, R, 4).length;
      distV5[lenV5]++; distV0[lenV0]++;
      sumV5 += lenV5; sumV0 += lenV0;
    }
  }
  check(n, 4768, 'sweep size is 4,768 (close-gated excluded)');
  deep(distV5, { 1: 326, 2: 1786, 3: 2072, 4: 584 }, 'V5 distribution is 326 / 1786 / 2072 / 584 (hierarchical rule: the five and fifty/hundred checks filter more moves than the tens-only 181 / 1151 / 1586 / 1850)');
  check((sumV5 / n).toFixed(2), '2.61', 'V5 mean offer count is 2.61 (was 3.07 under the tens-only rule)');
  deep(distV0, { 1: 3913, 2: 472, 3: 378, 4: 5 }, 'V0 bridging-aware baseline distribution reproduces: 3913 / 472 / 378 / 5 (hierarchical rule: the top tier is usually a single round landing now, and LTEN/RTEN occasionally tie for it)');
  check((sumV0 / n).toFixed(2), '1.26', 'V0 bridging-aware baseline mean offer count is 1.26 (was 1.25 under the tens-only rule)');
})();

/* --- No optimal-length regressions vs the bridging-aware V0, over the same sweep --- */
(function noRegressions() {
  var regressions = 0;
  for (var L = 10; L <= 100; L++) {
    for (var R = 1; R <= L; R++) {
      if (S.isCloseNumberProblem(L, R)) continue;
      var v5 = S.optimalCompletionLength({ left: L, right: R });
      var v0 = optimalLengthV0(L, R);
      if (v5 > v0) regressions++;
    }
  }
  check(regressions, 0, 'zero optimal-length regressions vs V0 over the sweep');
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
  /* 1 is present in 100% of non-terminal offer sets (V5 always-1). */
  ok(res.offered.some(function (m) { return m.k === 1; }), '1 is offered at ' + L + '-' + R);
  /* FINISH-plus-1: finishOnly means FINISH applies; the offer is
   * FINISH plus 1, except R == 1 where they coincide. */
  var finishShouldApply = finishOfferedSub(L, R);
  check(res.finishOnly, finishShouldApply, 'finishOnly flag at ' + L + '-' + R);
  if (finishShouldApply) {
    deep(res.offered.map(function (m) { return m.k; }), R === 1 ? [1] : [1, R], 'finish-plus-1 offers at ' + L + '-' + R);
    ok(res.offered.some(function (m) { return m.kind === 'FINISH'; }), 'finish state offers FINISH at ' + L + '-' + R);
    check(res.top.k, R, 'finish-state top is FINISH at ' + L + '-' + R);
  }
  /* Offered set equals the independently computed V5 set (R2/keep-rule/cap/dedup). */
  deep(res.offered, expectedOfferedV5(L, R, 4), 'offered set matches independent V5 table at ' + L + '-' + R);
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
    /* V5 keep-rule: every non-FINISH offered move is a round landing
     * (score >= 1), a whole place-value component (TENS/HUND/LTEN/RTEN), or
     * the safe step of 1. Score-0 UNIT/HALF moves stay excluded. */
    if (mv.kind !== 'FINISH') {
      ok(mv.score >= 1 || mv.kind === 'TENS' || mv.kind === 'HUND' || mv.kind === 'LTEN' || mv.kind === 'RTEN' || mv.k === 1,
        'offered move is a named strategy at ' + L + '-' + R + ' (kind ' + mv.kind + ', score ' + mv.score + ')');
      if (mv.kind === 'UNIT10' || mv.kind === 'UNIT5' || mv.kind === 'HALF') {
        ok(mv.score >= 1, 'no score-0 UNIT/HALF move offered at ' + L + '-' + R + ' (kind ' + mv.kind + ')');
      }
    }
    visit(mv.next.left, mv.next.right);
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
