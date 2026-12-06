/* Strategic Arithmetic — strategy-selection policy tests (addition only).
 * Run: node addition-moves.test.cjs
 * Covers DESIGN.md rules R1-R3, R6-R7 and R10 as restated by the V5 offer
 * rule (PHASE4-OFFER-RULE.md) with addition's kind table (DESIGN.md
 * §2.2): offer every named strategy — round landings (score >= 1),
 * whole place-value components (TENS, whatever it scores), and the safe
 * step of 1, always present and never cut by the cap; FINISH plus 1
 * (except S == 1). Bridging (P0): a ones-group move must not take the
 * destination past the next multiple of 10 — landing exactly on it is
 * allowed, jumping past it is not; whole-ten moves are exempt, and a
 * FINISH whose ones-group k would cross is not offered at that state.
 * The V0 (top-tier-only) rule is kept as a test-side reimplementation
 * solely to reproduce the baseline distribution and to prove zero
 * optimal-length regressions — the baseline is bridging-aware too, so
 * the comparison is over the same legal moves. NO close-number gate exists
 * for addition (Addition Map §0) — that absence is itself tested.
 * Exhaustive offer-set checks over every reachable state from all
 * 10,000 problems (a, b in 1..100), reachability and shortest-path
 * properties over the full 0..100 operand grid (10,201 states), literal
 * offer sets, TOP-path pins, and the V5/V0 distributions over the
 * 10,000-problem sweep. The addition engine (addition-engine.js) is
 * the oracle for terminal answers: TOP walks must end at the sum.
 * Hierarchical bridging: a ones-group move must not skip a multiple
 * of 5 or 10, a tens-group move must not skip a multiple of 50 or
 * 100 (at the tens-component scale), and whole-hundred moves are
 * exempt; the candidate table also generates the nearest
 * tens-boundary move on each pile (DTEN / STEN). */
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

/* --- Literal offer sets under V5 --- */
deep(ks({ left: 35, right: 45 }), [1, 5, 10], '35+45 offers [1,5,10] — TENS 30 would jump the 50 boundary (45 -> 75), so bridging blocks it; DTEN 10 lands the destination on 50 instead');
deep(kinds({ left: 35, right: 45 }), ['UNIT1', 'MAKETEN', 'DTEN'], '35+45 kinds are UNIT1, MAKETEN, DTEN');
deep(ks({ left: 45, right: 35 }), [1, 5, 10], '45+35 offers the same set — panels keep order, source is the smaller side');
deep(ks({ left: 27, right: 13 }), [1, 3, 10], '27+13 offers [1,3,10]');
deep(ks({ left: 13, right: 27 }), [1, 3, 10], '13+27 offers the same set');
deep(ks({ left: 47, right: 26 }), [1, 10], '47+26 offers [1,10] — MAKETEN 3 would jump the source five (26 -> 23, through 25) and STRIPONES 6 would jump the 50 boundary (47 -> 53), so bridging blocks both; the source five is reached first, by 1');
deep(kinds({ left: 47, right: 26 }), ['S5', 'DTEN'], '47+26: the 1 is S5, the 10 is DTEN (destination tens to 50)');
deep(ks({ left: 64, right: 28 }), [1, 20], '64+28 offers [1,20] — MAKETEN 6 and STRIPONES 8 would jump a five (64 -> 70 crosses 65; 28 -> 20 crosses 25), so bridging blocks them; STEN 20 lands the source tens on 0');
deep(ks({ left: 100, right: 87 }), [1, 2, 10, 30], '100+87 offers [1,2,10,30] — TENS 80 would jump 150, and MAKETEN 7 would jump the 105 five, so bridging blocks them; STEN 30 lands the source tens on 50');
deep(ks({ left: 87, right: 100 }), [1, 2, 10, 30], '87+100 offers the same set');
deep(ks({ left: 12, right: 21 }), [1, 2, 10], '12+21 offers [1,2,10] — MAKETEN 9 (dest lands on 30) and D5 4 are blocked: both take the source 12 -> 3 / 8, through 10; STRIPONES 2 (source lands on 10) and the intact ten 10 remain');
deep(ks({ left: 84, right: 27 }), [1, 20], '84+27 offers [1,20] — MAKETEN 6 and STRIPONES 7 would jump a five (27 -> 21 crosses 25; 84 -> 91 crosses 85), so bridging blocks them; DTEN 20 lands the destination on 104');
deep(ks({ left: 95, right: 70 }), [1, 5, 10], '95+70 offers [1,5,10] — HALF 35 would jump 100, 110 and 120, so bridging blocks it');
deep(ks({ left: 29, right: 25 }), [1, 10, 20], '29+25 offers [1,10,20] — STRIPONES 5 would jump the 30 boundary (29 -> 34), so bridging blocks it');
deep(ks({ left: 71, right: 48 }), [1, 3, 30], '71+48 offers [1,3,30] — MAKETEN 9 (dest lands on 80) is blocked: the source 48 -> 39 passes through 40; TENS 40 would jump the 100 boundary (71 -> 111), so DTEN 30 lands the destination tens on ten (101) instead');
deep(ks({ left: 63, right: 29 }), [1, 2, 20], '63+29 offers [1,2,20] — MAKETEN 7 would jump the source five (29 -> 22, through 25), so bridging blocks it');
deep(ks({ left: 52, right: 38 }), [1, 3, 30], '52+38 offers [1,3,30] — STRIPONES 8 would jump the 55 five (52 -> 60), so bridging blocks it');
deep(ks({ left: 30, right: 50 }), [1, 5, 10], '30+50 offers [1,5,10] — TENS 30 equals the source (finishing in disguise) and HALF 15 would jump the 60 boundary, so both are out');
deep(ks({ left: 14, right: 7 }), [1], '14+7 offers [1] only — MAKETEN 6 would jump the source five (7 -> 1, through 5) and S5 2 would jump the destination five (14 -> 16, through 15); the 1 is D5, landing the destination on 15');
deep(ks({ left: 19, right: 81 }), [1, 4, 10], '19+81 offers [1,4,10] — MAKETEN 9 would jump the source five (19 -> 10, through 15), so bridging blocks it');
deep(ks({ left: 33, right: 17 }), [1, 2, 10], '33+17 offers [1,2,10] — MAKETEN 7 would jump the source five (17 -> 10, through 15), so bridging blocks it');
deep(ks({ left: 11, right: 6 }), [1], '11+6 offers [1] only — D5 4 would jump the source five (6 -> 2, through 5); the 1 is S5, landing the source on 5');
deep(ks({ left: 16, right: 6 }), [1], '16+6 offers [1] only — the 1 is S5');
deep(ks({ left: 21, right: 6 }), [1], '21+6 offers [1] only — the 1 is S5');
/* FINISH plus 1: doubles, S <= 5, make-ten finish */
deep(ks({ left: 8, right: 8 }), [1, 2], '8+8 doubles does NOT finish: FINISH 8 would jump the 10 boundary (8 -> 16), so bridging blocks it and MAKETEN 2 is offered instead');
deep(ks({ left: 99, right: 99 }), [1, 10], '99+99 doubles does NOT finish: FINISH 99 would jump 100, 110, ..., 190, so bridging blocks it; DTEN 10 lands the destination tens on ten (109)');
deep(ks({ left: 25, right: 25 }), [1, 5, 10, 20], '25+25 doubles does NOT finish: FINISH 25 would jump the 30 and 40 boundaries (25 -> 50), so bridging blocks it');
deep(ks({ left: 100, right: 100 }), [1, 100], '100+100 doubles offers [1,100]');
deep(ks({ left: 50, right: 50 }), [1, 50], '50+50 doubles offers [1,50]');
deep(ks({ left: 41, right: 9 }), [1, 4], '41+9 does NOT finish: FINISH 9 would jump the 45 five (41 -> 50), so bridging blocks it; D5 4 lands the destination on 45 and the source on 5, and FINISH reappears there');
deep(ks({ left: 9, right: 41 }), [1, 4], '9+41 offers [1,4] — same shape, panels keep order');
deep(ks({ left: 20, right: 10 }), [1, 10], '20+10 doubles offers [1,10]');
deep(ks({ left: 10, right: 20 }), [1, 10], '10+20 doubles offers [1,10]');
deep(ks({ left: 3, right: 7 }), [1, 3], '3+7 offers [1,3] (S <= 5)');
deep(ks({ left: 18, right: 2 }), [1, 2], '18+2 offers [1,2] (S <= 5)');
deep(ks({ left: 5, right: 5 }), [1, 5], '5+5 offers [1,5]');
deep(ks({ left: 2, right: 2 }), [1, 2], '2+2 offers [1,2]');
/* FINISH and 1 coincide only when S == 1 */
deep(ks({ left: 1, right: 1 }), [1], '1+1 offers [1] — FINISH and 1 coincide');
deep(ks({ left: 1, right: 100 }), [1], '1+100 offers [1] — FINISH and 1 coincide');
deep(ks({ left: 100, right: 1 }), [1], '100+1 offers [1] — FINISH and 1 coincide');
check(A.selectMoves({ left: 41, right: 9 }).finishOnly, false, '41+9 is NOT a finish state under the five rule — FINISH 9 would jump 45');
check(A.selectMoves({ left: 35, right: 45 }).finishOnly, false, '35+45 is not a finish state');
/* Make-ten finish near-miss: 41+8 must NOT finish (49 is not a multiple of 10) */
deep(ks({ left: 41, right: 8 }), [1, 3], '41+8 offers [1,3] — not a finish, MAKETEN 9 exceeds the source, and D5 4 would jump the source five (8 -> 4, through 5)');
check(A.selectMoves({ left: 41, right: 8 }).finishOnly, false, '41+8 is not a finish state');
/* The remaining 1-choice states are only forced ones: 1 is itself the
 * unique landmark move here (moving 1 completes the destination ten). */
deep(ks({ left: 6, right: 9 }), [1], '6+9 offers [1] only');
deep(kinds({ left: 6, right: 9 }), ['MAKETEN'], '6+9: the 1 is MAKETEN');
deep(ks({ left: 6, right: 99 }), [1], '6+99 offers [1] only');
deep(ks({ left: 6, right: 19 }), [1], '6+19 offers [1] only');
/* Terminal at start */
deep(A.selectMoves({ left: 7, right: 0 }), { offered: [], top: null, terminal: true, finishOnly: false }, '7+0 is terminal at start');
deep(A.selectMoves({ left: 0, right: 0 }), { offered: [], top: null, terminal: true, finishOnly: false }, '0+0 is terminal at start');
check(A.optimalCompletionLength({ left: 7, right: 0 }), 0, 'terminal optimal length is 0');

/* --- TOP-path pins --- */
deep(topWalk(35, 45), [10, 20, 5], 'TOP path 35+45 is 10, 20, 5 (3 moves — the old 30 jumped the 50 boundary, so TOP lands 50 first, then 70, then FINISH)');
deep(topWalk(47, 26), [1, 2, 20, 3], 'TOP path 47+26 is 1, 2, 20, 3 (4 moves — the old 3 jumped the source five at 25, so TOP reaches 25 by 1, then 50 by 2, then 70 by 20, then FINISH)');
deep(topWalk(27, 13), [3, 10], 'TOP path 27+13 is 3, 10 (2 moves)');
deep(topWalk(100, 87), [30, 20, 30, 2, 3, 2], 'TOP path 100+87 is 30, 20, 30, 2, 3, 2 (6 moves, through 130+57, 150+37 and 180+7 — the old 80 jumped 150)');
deep(topWalk(64, 28), [20, 1, 2, 3, 2], 'TOP path 64+28 is 20, 1, 2, 3, 2');
deep(topWalk(12, 21), [10, 2], 'TOP path 12+21 is 10, 2 (MAKETEN 9 is source-blocked now, so TOP takes the intact ten, then FINISH 2; still 2 moves)');
deep(topWalk(33, 17), [10, 2, 5], 'TOP path 33+17 is 10, 2, 5 (3 moves — the old 7 jumped the source five at 15)');
check(A.optimalCompletionLength({ left: 35, right: 45 }), 3, 'optimal length 35+45 is 3 (was 2 before the fifty rule)');
check(A.topMove({ left: 35, right: 45 }).k, 10, 'TOP first move 35+45 is 10 (DTEN, landing on 50)');
check(A.topMove({ left: 41, right: 9 }).k, 4, 'TOP move 41+9 is 4 (D5), not FINISH (9) — FINISH would jump 45');

/* --- Offer cap: 1-4, maxChoices respected, 1 never cut --- */
deep(ks({ left: 47, right: 26 }), [1, 10], 'default cap is 4: 47+26 offers both (MAKETEN 3 is bridging-blocked, not cut by the cap)');
deep(ks({ left: 47, right: 26 }, { maxChoices: 3 }), [1, 10], 'maxChoices 3 keeps both (nothing left to cut)');
deep(ks({ left: 47, right: 26 }, { maxChoices: 2 }), [1, 10], 'maxChoices 2 keeps 1 plus DTEN');
deep(ks({ left: 47, right: 26 }, { maxChoices: 1 }), [1], 'maxChoices 1 keeps only 1 — 1 takes the last slot');
deep(ks({ left: 47, right: 26 }, { maxChoices: 99 }), [1, 10], 'maxChoices above 4 clamps to 4');
check(A.selectMoves({ left: 47, right: 26 }, { maxChoices: 0 }).offered.length, 1, 'maxChoices below 1 clamps to 1');
check(A.topMove({ left: 47, right: 26 }, { maxChoices: 2 }).k, 1, 'TOP under maxChoices 2 is 1 (S5) — the DTEN path completes in 5 total moves under the cap, versus 4 via the safe step 1');

/* --- sourceSide: derivation, ties, validation --- */
check(A.selectMoves({ left: 35, right: 45 }).offered[0].next.sourceSide, 'left', '35+45: source is left, next keeps sourceSide left');
check(A.selectMoves({ left: 45, right: 35 }).offered[0].next.sourceSide, 'right', '45+35: source is right, next keeps sourceSide right');
check(A.selectMoves({ left: 25, right: 25 }).offered[0].next.sourceSide, 'right', '25+25 ties: source is right');
check(A.selectMoves({ left: 35, right: 45, sourceSide: 'left' }).offered.length, 3, 'explicit consistent sourceSide is accepted');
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
var ALLOWED_KINDS = ['FINISH', 'MAKETEN', 'DTEN', 'STEN', 'D5', 'TENS', 'STRIPONES', 'S5', 'HALF', 'UNIT10', 'UNIT5', 'UNIT1'];
/* Nearest tens-boundary amounts, test-side: the next multiple of 5 in
 * the tens component (up, for the destination) and the previous one
 * (down, for the source; 0 counts as a boundary). */
function tensBoundaryUpTest(value) {
  var t = Math.floor(value / 10);
  return ((Math.floor(t / 5) + 1) * 5 - t) * 10;
}
function tensBoundaryDownTest(value) {
  var t = Math.floor(value / 10);
  if (t === 0) return 0;
  var prev = (t % 5 === 0) ? t - 5 : Math.floor(t / 5) * 5;
  return (t - prev) * 10;
}
function tableKindK(kind, source, dest) {
  switch (kind) {
    case 'FINISH': return source;
    case 'MAKETEN': return (dest % 10 === 0) ? 0 : 10 - (dest % 10);
    case 'DTEN': return tensBoundaryUpTest(dest);
    case 'STEN': return tensBoundaryDownTest(source);
    case 'D5': return (dest % 5 === 0) ? 0 : 5 - (dest % 5);
    case 'TENS': return 10 * Math.floor(source / 10);
    case 'STRIPONES': return source % 10;
    case 'S5': return source % 5;
    case 'HALF': return (source % 2 === 0) ? source / 2 : 0;
    case 'UNIT10': return 10;
    case 'UNIT5': return 5;
    case 'UNIT1': return 1;
    default: throw new Error('unknown kind ' + kind);
  }
}
function finishAppliesAdd(source, dest) {
  return source <= 5 || source === dest || (source <= 10 && (dest + source) % 10 === 0);
}
/* The hierarchical bridging rule, test-side: a grouped move must not
 * skip a boundary at its own scale on either pile — ones-based moves
 * (k % 10 !== 0) must not pass a multiple of 5 or 10 strictly between
 * a pile's start and landing values, tens-based moves (k % 10 === 0,
 * k % 100 !== 0) must not pass a multiple of 50 or 100, checked at
 * the tens-component scale, and whole-hundred moves (k % 100 === 0)
 * are exempt. Landing exactly on a boundary is allowed; moving 1
 * away from a boundary is allowed (no multiple lies strictly
 * between); a single unit at the active place can never cross. A
 * FINISH whose k would cross on either side is not offered. */
function crossesMultipleOfFiveAdd(from, to) {
  if (from === to) return false;
  var lo = Math.min(from, to), hi = Math.max(from, to);
  return Math.floor((hi - 1) / 5) > Math.floor(lo / 5);
}
function crossesBoundaryAdd(k, fromA, toA, fromB, toB) {
  if (k % 100 === 0) return false;
  if (k % 10 === 0) {
    return crossesMultipleOfFiveAdd(Math.floor(fromA / 10), Math.floor(toA / 10)) ||
      crossesMultipleOfFiveAdd(Math.floor(fromB / 10), Math.floor(toB / 10));
  }
  return crossesMultipleOfFiveAdd(fromA, toA) || crossesMultipleOfFiveAdd(fromB, toB);
}
function finishOfferedAdd(source, dest) {
  if (!finishAppliesAdd(source, dest)) return false;
  return !crossesBoundaryAdd(source, dest, dest + source, source, 0);
}
function applyMoveTest(left, right, sourceSide, k) {
  if (sourceSide === 'left') return { left: left - k, right: right + k, sourceSide: 'left' };
  return { left: left + k, right: right - k, sourceSide: 'right' };
}
/* V5 offer set, reimplemented from PHASE4-OFFER-RULE.md §1 (addition
 * column): keep score >= 1 or TENS/DTEN/STEN, dedup by k keeping higher priority,
 * append 1 if absent, cap by removing the lowest-priority non-1 move —
 * and the hierarchical bridging rule on top: a candidate that would
 * skip a boundary at its own scale on either pile is skipped, and a
 * FINISH whose k would cross on either side falls through to the
 * ordinary offers instead. */
function expectedOfferedV5(left, right, maxChoices) {
  var sourceSide = left < right ? 'left' : 'right';
  var source = sourceOf({ left: left, right: right });
  var dest = destOf({ left: left, right: right });
  if (source === 0) return [];
  if (finishOfferedAdd(source, dest)) {
    var out = [{ k: source, kind: 'FINISH', next: applyMoveTest(left, right, sourceSide, source), score: A.landmarkScore(applyMoveTest(left, right, sourceSide, source).left, applyMoveTest(left, right, sourceSide, source).right) }];
    if (source > 1) {
      var oneNext = applyMoveTest(left, right, sourceSide, 1);
      out.push({ k: 1, kind: 'UNIT1', next: oneNext, score: A.landmarkScore(oneNext.left, oneNext.right) });
    }
    out.sort(function (a, b) { return a.k - b.k; });
    return out;
  }
  var order = ['MAKETEN', 'DTEN', 'STEN', 'D5', 'TENS', 'STRIPONES', 'S5', 'HALF', 'UNIT10', 'UNIT5', 'UNIT1'];
  var scored = [];
  for (var j = 0; j < order.length; j++) {
    var k = tableKindK(order[j], source, dest);
    if (k < 1 || k >= source) continue;
    if (crossesBoundaryAdd(k, dest, dest + k, source, source - k)) continue;
    var n = applyMoveTest(left, right, sourceSide, k);
    scored.push({ k: k, kind: order[j], next: n, score: A.landmarkScore(n.left, n.right) });
  }
  var seen = {};
  var kept = [];
  for (var t = 0; t < scored.length; t++) {
    if (scored[t].score < 1 && scored[t].kind !== 'TENS' && scored[t].kind !== 'DTEN' && scored[t].kind !== 'STEN') continue;
    if (seen[scored[t].k]) continue;
    seen[scored[t].k] = true;
    kept.push(scored[t]);
  }
  if (!seen[1]) {
    var unitNext = applyMoveTest(left, right, sourceSide, 1);
    kept.push({ k: 1, kind: 'UNIT1', next: unitNext, score: A.landmarkScore(unitNext.left, unitNext.right) });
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
 * boundary-skipping moves and V5 would "regress" by construction. */
function expectedOfferedV0(left, right, maxChoices) {
  var sourceSide = left < right ? 'left' : 'right';
  var source = sourceOf({ left: left, right: right });
  var dest = destOf({ left: left, right: right });
  if (source === 0) return [];
  if (finishOfferedAdd(source, dest)) {
    var finNext = applyMoveTest(left, right, sourceSide, source);
    return [{ k: source, kind: 'FINISH', next: finNext, score: A.landmarkScore(finNext.left, finNext.right) }];
  }
  var order = ['MAKETEN', 'DTEN', 'STEN', 'D5', 'TENS', 'STRIPONES', 'S5', 'HALF', 'UNIT10', 'UNIT5', 'UNIT1'];
  var scored = [];
  for (var j = 0; j < order.length; j++) {
    var k = tableKindK(order[j], source, dest);
    if (k < 1 || k >= source) continue;
    if (crossesBoundaryAdd(k, dest, dest + k, source, source - k)) continue;
    var n = applyMoveTest(left, right, sourceSide, k);
    scored.push({ k: k, kind: order[j], next: n, score: A.landmarkScore(n.left, n.right) });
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
function optimalLengthV0(left, right) {
  var source = sourceOf({ left: left, right: right });
  if (source === 0) return 0;
  var key = left * 1000 + right;
  if (optimalMemoV0[key] !== undefined) return optimalMemoV0[key];
  var offered = expectedOfferedV0(left, right, 4);
  var best = Infinity;
  for (var j = 0; j < offered.length; j++) {
    var total = 1 + optimalLengthV0(offered[j].next.left, offered[j].next.right);
    if (total < best) best = total;
  }
  optimalMemoV0[key] = best;
  return best;
}

/* --- V5 vs V0 distributions over the ruling sweep ---
 * All ordered pairs a, b in [1,100] (n = 10,000, source = smaller side).
 * V5 measured by the module; V0 reproduced by the test-side
 * reimplementation above. */
(function distributions() {
  var distV5 = { 1: 0, 2: 0, 3: 0, 4: 0 };
  var distV0 = { 1: 0, 2: 0, 3: 0, 4: 0 };
  var sumV5 = 0, sumV0 = 0, n = 0;
  for (var a = 1; a <= 100; a++) {
    for (var b = 1; b <= 100; b++) {
      n++;
      var lenV5 = A.selectMoves({ left: a, right: b }).offered.length;
      var lenV0 = expectedOfferedV0(a, b, 4).length;
      distV5[lenV5]++; distV0[lenV0]++;
      sumV5 += lenV5; sumV0 += lenV0;
    }
  }
  check(n, 10000, 'sweep size is 10,000');
  deep(distV5, { 1: 694, 2: 3915, 3: 4347, 4: 1044 }, 'V5 distribution is 694 / 3915 / 4347 / 1044 (hierarchical rule: the five and fifty/hundred checks filter more moves than the tens-only 376 / 2564 / 3326 / 3734, and 1-offer states grow because the boundary move plus 1 is often all that is legal)');
  check((sumV5 / n).toFixed(2), '2.57', 'V5 mean offer count is 2.57 (was 3.04 under the tens-only rule)');
  deep(distV0, { 1: 8297, 2: 1061, 3: 632, 4: 10 }, 'V0 bridging-aware baseline distribution reproduces: 8297 / 1061 / 632 / 10 (hierarchical rule: the top tier is usually a single round landing now, and DTEN/STEN occasionally tie for it)');
  check((sumV0 / n).toFixed(2), '1.24', 'V0 bridging-aware baseline mean offer count is 1.24 (was 1.25 under the tens-only rule)');
})();

/* --- No optimal-length regressions vs the bridging-aware V0, over the same sweep --- */
(function noRegressions() {
  var regressions = 0;
  for (var a = 1; a <= 100; a++) {
    for (var b = 1; b <= 100; b++) {
      var v5 = A.optimalCompletionLength({ left: a, right: b });
      var v0 = optimalLengthV0(a, b);
      if (v5 > v0) regressions++;
    }
  }
  check(regressions, 0, 'zero optimal-length regressions vs V0 over the sweep');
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
  /* R3 cap: 1-4 non-terminal */
  ok(res.offered.length >= 1 && res.offered.length <= 4, 'offer count 1-4 at ' + L + '+' + R + ' (got ' + res.offered.length + ')');
  /* 1 is present in 100% of non-terminal offer sets (V5 always-1). */
  ok(res.offered.some(function (m) { return m.k === 1; }), '1 is offered at ' + L + '+' + R);
  /* FINISH-plus-1: finishOnly means FINISH applies; the offer is
   * FINISH plus 1, except S == 1 where they coincide. */
  var finishShouldApply = finishOfferedAdd(source, dest);
  check(res.finishOnly, finishShouldApply, 'finishOnly flag at ' + L + '+' + R);
  if (finishShouldApply) {
    deep(res.offered.map(function (m) { return m.k; }), source === 1 ? [1] : [1, source], 'finish-plus-1 offers at ' + L + '+' + R);
    ok(res.offered.some(function (m) { return m.kind === 'FINISH'; }), 'finish state offers FINISH at ' + L + '+' + R);
    check(res.top.k, source, 'finish-state top is FINISH at ' + L + '+' + R);
  }
  /* Offered set equals the independently computed V5 set (R2/keep-rule/cap/dedup). */
  deep(res.offered, expectedOfferedV5(L, R, 4), 'offered set matches independent V5 table at ' + L + '+' + R);
  /* R1 validity, R2 kind correctness, score correctness, sorting, no duplicates, no k==S / k==0 outside FINISH */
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
    /* V5 keep-rule: every non-FINISH offered move is a round landing
     * (score >= 1), a whole place-value component (TENS/DTEN/STEN), or the safe
     * step of 1. Score-0 UNIT/HALF moves stay excluded. */
    if (mv.kind !== 'FINISH') {
      ok(mv.score >= 1 || mv.kind === 'TENS' || mv.kind === 'DTEN' || mv.kind === 'STEN' || mv.k === 1,
        'offered move is a named strategy at ' + L + '+' + R + ' (kind ' + mv.kind + ', score ' + mv.score + ')');
      if (mv.kind === 'UNIT10' || mv.kind === 'UNIT5' || mv.kind === 'HALF') {
        ok(mv.score >= 1, 'no score-0 UNIT/HALF move offered at ' + L + '+' + R + ' (kind ' + mv.kind + ')');
      }
    }
    visit(mv.next.left, mv.next.right);
  }
  /* R6 determinism: same state twice gives a deep-equal result. */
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
