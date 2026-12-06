/* Hierarchical bridging tests (addition-moves.js + strategic-moves.js).
 * Run: node bridging-moves.test.cjs
 * Covers the hierarchical bridging rule that stops strategic mode's
 * grouped offers from skipping past a boundary at the move's own
 * place-value scale:
 *   - ones-based moves (k % 10 !== 0) must not pass THROUGH a multiple
 *     of 5 or 10 strictly between a side's start and landing values.
 *     Five is an enforced boundary, not just a scored landmark.
 *   - tens-based moves (k % 10 === 0, k % 100 !== 0) must not pass
 *     THROUGH a multiple of 50 or 100, evaluated at the
 *     tens-component scale (floor(value / 10) against multiples of 5
 *     and 10), with the ones digit preserved. Landing exactly ON a
 *     boundary is allowed (84 -> 104 lands on the ten-tens boundary
 *     with four ones remaining; 94 -> 104 is a legal one-ten
 *     transition), departing from one is allowed, and one unit at the
 *     active place (1, 10 or 100) can never skip a boundary.
 *   - hundreds-based moves (k % 100 === 0) are exempt: a hundred
 *     travels as one unit.
 * The rule applies to FINISH too: a bridging-blocked FINISH is not
 * offered, the boundary move plus 1 remain offered, and FINISH
 * reappears once the state lands on the boundary. In subtraction the
 * rule applies to BOTH sides — a move removes the same k from both,
 * so a move that lands the left exactly on its boundary can still
 * blow through the right's (12-11 offering 2 takes the right 11 -> 9,
 * through 10), and either side crossing blocks the move. The same
 * both-sides check applies in addition, where a transfer moves k out
 * of the source and into the destination. The candidate tables also
 * generate the nearest tens-boundary move on each pile (DTEN / STEN
 * in addition, LTEN / RTEN in subtraction), so the legal step that
 * reaches a fifty or hundred is offered — and the generation check
 * below proves those boundary-reaching moves survive scoring, the
 * keep-rule and the four-choice cap. Guided mode already bridges
 * correctly (single-unit moves), so this file only tests the two
 * shared policy modules — plus a guided-engine check that the
 * engines' own single-unit states never violate the policy either.
 * Named examples from the task brief, exhaustive invariants over the
 * full 0..100 grids for both operations, targeted 100..999
 * subtraction boundary cases, and path-termination checks (TOP walks
 * for every problem, full BFS over all offered paths on a sampled
 * subset). The engines (addition-engine.js,
 * cancellation-engine.js) are the oracles for terminal answers. */
'use strict';
const assert = require('node:assert/strict');
const A = require('./addition-moves.js');
const S = require('./strategic-moves.js');
const E = require('./addition-engine.js');
const C = require('./cancellation-engine.js');

let checks = 0;
let addStates = 0;
let subStates = 0;
let topWalks = 0;
let bfsProblems = 0;
function check(actual, expected, label) { assert.equal(actual, expected, label); checks++; }
function ok(value, label) { assert.ok(value, label); checks++; }
function deep(actual, expected, label) { assert.deepEqual(actual, expected, label); checks++; }

function aks(state, config) {
  return A.selectMoves(state, config).offered.map(function (m) { return m.k; });
}
function sks(state, config) {
  return S.selectMoves(state, config).offered.map(function (m) { return m.k; });
}
function akinds(state, config) {
  return A.selectMoves(state, config).offered.map(function (m) { return m.kind; });
}
function skinds(state, config) {
  return S.selectMoves(state, config).offered.map(function (m) { return m.kind; });
}

/* Independent reimplementation of the hierarchical bridging
 * predicate, written from the definition rather than from the
 * modules' code: a ones-based move crosses a boundary iff a multiple
 * of 5 lies strictly between its endpoints; a tens-based move
 * crosses iff a multiple of 5 lies strictly between the endpoints'
 * tens components (a fifty or hundred at the value scale); a
 * hundreds-based move never crosses. */
function crossesMultipleOfFive(from, to) {
  var lo = Math.min(from, to);
  var hi = Math.max(from, to);
  if (lo === hi) return false;
  return Math.floor((hi - 1) / 5) > Math.floor(lo / 5);
}
function crossesTensScale(from, to) {
  return crossesMultipleOfFive(Math.floor(from / 10), Math.floor(to / 10));
}
function crossesBoundary(k, fromA, toA, fromB, toB) {
  if (k % 100 === 0) return false;
  if (k % 10 === 0) return crossesTensScale(fromA, toA) || crossesTensScale(fromB, toB);
  return crossesMultipleOfFive(fromA, toA) || crossesMultipleOfFive(fromB, toB);
}
/* The boundary-predicate literals, so a mistake in the helper above
 * cannot silently pass the exhaustive checks that rely on it. */
check(crossesMultipleOfFive(36, 43), true, '36 -> 43 crosses 40');
check(crossesMultipleOfFive(36, 40), false, '36 -> 40 lands exactly on 40');
check(crossesMultipleOfFive(36, 39), false, '36 -> 39 stops short of 40');
check(crossesMultipleOfFive(40, 41), false, '40 -> 41 moves 1 away from a boundary');
check(crossesMultipleOfFive(13, 17), true, '13 -> 17 crosses the 15 five');
check(crossesMultipleOfFive(13, 15), false, '13 -> 15 lands exactly on the 15 five');
check(crossesMultipleOfFive(6, 4), true, '6 -> 4 crosses the 5 five');
check(crossesMultipleOfFive(6, 5), false, '6 -> 5 lands exactly on the 5 five');
check(crossesMultipleOfFive(43, 36), true, '43 -> 36 crosses 40');
check(crossesMultipleOfFive(43, 40), false, '43 -> 40 lands exactly on 40');
check(crossesMultipleOfFive(40, 39), false, '40 -> 39 moves 1 away from a boundary');
check(crossesMultipleOfFive(43, 26), true, '43 -> 26 crosses 40 and 30');
check(crossesMultipleOfFive(99, 102), true, '99 -> 102 crosses the hundred boundary');
check(crossesMultipleOfFive(96, 100), false, '96 -> 100 lands exactly on the hundred boundary');
check(crossesMultipleOfFive(100, 104), false, '100 -> 104 moves away from a boundary, no five crossed');
check(crossesMultipleOfFive(100, 105), false, '100 -> 105 lands exactly on the 105 five');
check(crossesMultipleOfFive(100, 106), true, '100 -> 106 crosses the 105 five');
check(crossesMultipleOfFive(100, 99), false, '100 -> 99 moves 1 away from a boundary');
check(crossesTensScale(84, 104), false, '84 -> 104 lands on the ten-tens boundary (100), tens 8 -> 10');
check(crossesTensScale(94, 104), false, '94 -> 104 is a one-ten transition, tens 9 -> 10');
check(crossesTensScale(90, 110), true, '90 -> 110 skips the hundred boundary, tens 9 -> 11');
check(crossesTensScale(40, 70), true, '40 -> 70 skips the fifty boundary, tens 4 -> 7');
check(crossesTensScale(40, 50), false, '40 -> 50 lands on the fifty boundary, tens 4 -> 5');
check(crossesTensScale(50, 100), false, '50 -> 100 lands on the hundred boundary, tens 5 -> 10');
check(crossesTensScale(140, 160), true, '140 -> 160 skips the 150 fifty, tens 14 -> 16');
check(crossesTensScale(150, 170), false, '150 -> 170 passes 160, which is not a fifty or hundred');
check(crossesBoundary(4, 13, 17, 4, 0), true, 'a ones move of 4 crosses on the destination (13 -> 17, through 15)');
check(crossesBoundary(20, 90, 110, 40, 20), true, 'a tens move of 20 crosses on the destination (90 -> 110, through 100)');
check(crossesBoundary(100, 100, 200, 100, 0), false, 'a hundreds move of 100 never crosses');
check(crossesBoundary(10, 94, 104, 36, 26), false, 'a tens move of 10 from 94 lands on 104');
/* Nearest tens-boundary amounts, test-side: the next multiple of 5 in
 * the tens component (up) and the previous one (down; 0 counts). */
function tensBoundaryUp(value) {
  var t = Math.floor(value / 10);
  return ((Math.floor(t / 5) + 1) * 5 - t) * 10;
}
function tensBoundaryDown(value) {
  var t = Math.floor(value / 10);
  if (t === 0) return 0;
  var prev = (t % 5 === 0) ? t - 5 : Math.floor(t / 5) * 5;
  return (t - prev) * 10;
}
check(tensBoundaryUp(84), 20, 'tensBoundaryUp 84 is 20 (to 104)');
check(tensBoundaryUp(47), 10, 'tensBoundaryUp 47 is 10 (to 57)');
check(tensBoundaryUp(40), 10, 'tensBoundaryUp 40 is 10 (to 50)');
check(tensBoundaryDown(87), 30, 'tensBoundaryDown 87 is 30 (to 57)');
check(tensBoundaryDown(37), 30, 'tensBoundaryDown 37 is 30 (to 7, tens run out)');
check(tensBoundaryDown(5), 0, 'tensBoundaryDown 5 is 0 (no tens to give up)');

/* --- Named examples from the brief (addition) --- */
deep(aks({ left: 36, right: 7 }), [1, 2], '36+7 offers 2 (source lands on 5) but never a ones-group move landing past 40 — MAKETEN 4 would jump the source five (7 -> 3, through 5)');
ok(aks({ left: 36, right: 7 }).indexOf(7) === -1, '36+7 never offers 7 (to 43, past 40)');
deep(aks({ left: 36, right: 17 }), [1, 2, 10], '36+17 offers 2 and the boundary ten 10, but not 4 (source 17 -> 13 crosses 15) or 7 (to 43)');
ok(aks({ left: 36, right: 17 }).indexOf(7) === -1, '36+17 never offers 7');
deep(aks({ left: 7, right: 36 }), [1, 2], '7+36: same boundary moves as 36+7, but no intact ten — the source is 7, so TENS is 0 (transfer direction matters)');
deep(aks({ left: 36, right: 36 }), [1, 20], '36+36 doubles FINISH is blocked (36 -> 72 crosses 40..70 and the 35 five); offers the boundary 1 (source lands on 35) and DTEN 20 (destination tens to 50)');
ok(A.selectMoves({ left: 36, right: 36 }).offered.every(function (m) { return m.kind !== 'FINISH'; }), '36+36 offers no FINISH');
check(A.selectMoves({ left: 36, right: 36 }).finishOnly, false, '36+36 is not a finish state while FINISH is bridging-blocked');

/* --- Both sides (addition): a move that completes the destination's
 * ten must not blow through the source's (Matt's call, 2026-12-05:
 * the whole-ten move stays available because a ten travels as one
 * unit, so the child is never stranded when the ones-group moves get
 * blocked). --- */
deep(aks({ left: 11, right: 11 }), [1, 10], '11+11 no longer offers MAKETEN 9 (dest lands on 20, source would pass through 10 to 2), D5 4 or UNIT5 5 (same source crossing); 1 and the intact ten 10 remain');
deep(aks({ left: 31, right: 23 }), [1, 3, 20], '31+23 no longer offers MAKETEN 9 (dest lands on 40, source would pass through 20 to 14); STRIPONES 3 (source lands on 20) and the intact ten 20 remain');
deep(aks({ left: 17, right: 36 }), [1, 2, 10], '17+36: MAKETEN 4 is blocked now (source 17 -> 13, through 15); the source five is reached by 1, then DTEN 10');

/* --- Named examples from the brief (subtraction) --- */
deep(sks({ left: 43, right: 7 }), [1, 2], '43-7 offers 2 (right lands on 5) but not 7 (to 36) or 3 (left lands on 40, right 7 -> 4 passes through 5)');
ok(sks({ left: 43, right: 7 }).indexOf(7) === -1, '43-7 never offers 7');
deep(sks({ left: 43, right: 17 }), [1, 2, 10], '43-17 offers 10 (to 33-7) and 2 (right lands on 15) but not 7 (to 36-10) or 3 (right 17 -> 14 crosses 15)');
ok(sks({ left: 43, right: 17 }).indexOf(7) === -1, '43-17 never offers 7');
deep(sks({ left: 46, right: 23 }), [1, 20], '46-23 doubles FINISH is blocked (46 -> 23 crosses 30 and 40); L10 6 is ALSO blocked now (right 23 -> 17 passes through 20); R10 3 is blocked too (left 46 -> 43 passes through 45); the intact ten 20 remains');
ok(S.selectMoves({ left: 46, right: 23 }).offered.every(function (m) { return m.kind !== 'FINISH'; }), '46-23 offers no FINISH');
check(S.selectMoves({ left: 46, right: 23 }).finishOnly, false, '46-23 is not a finish state while FINISH is bridging-blocked');

/* --- Both sides (subtraction): a move that lands the left exactly on
 * its boundary must not blow through the right's (Matt's catch,
 * 2026-12-05: 12-11 offering 2 takes the right 11 -> 9, through 10,
 * while the left merely lands on 10). Either side crossing blocks
 * the move; the boundary move for the OTHER side plus 1 remain. --- */
deep(sks({ left: 12, right: 11 }), [1, 10], '12-11 no longer offers L10 2 (left lands on 10, right would pass through 10 to 9); 1 and the intact ten 10 remain');
deep(sks({ left: 48, right: 13 }), [1, 3, 10], '48-13 no longer offers L10 8 (left lands on 40, right would pass through 10 to 5); R10 3 lands the right on 10');
deep(sks({ left: 45, right: 12 }), [1, 2, 10], '45-12 no longer offers L10 5 (left lands on 40, right would pass through 10 to 7)');
deep(sks({ left: 17, right: 11 }), [1, 10], '17-11 no longer offers L10 7 or L5 2 (both cross the right boundary); 1 and the intact ten 10 remain');
deep(sks({ left: 18, right: 11 }), [1, 10], '18-11 no longer offers L10 8 or L5 3 (both cross the right boundary)');

/* --- FINISH blocked, then reappears after landing on the boundary --- */
deep(aks({ left: 38, right: 4 }), [1, 2], '38+4 does NOT offer FINISH (would land 42, past 40)');
check(A.selectMoves({ left: 38, right: 4 }).finishOnly, false, '38+4 is not a finish state while FINISH is bridging-blocked');
ok(A.selectMoves({ left: 38, right: 4 }).offered.some(function (m) { return m.kind === 'MAKETEN' && m.k === 2; }), '38+4 still offers the boundary move MAKETEN 2');
deep(aks({ left: 40, right: 2 }), [1, 2], 'after the boundary move, 40+2 offers FINISH again');
check(A.selectMoves({ left: 40, right: 2 }).finishOnly, true, '40+2 is a finish state again');
check(A.topMove({ left: 38, right: 4 }).k, 2, 'TOP at 38+4 plays the boundary move 2, not 1');
deep(sks({ left: 43, right: 4 }), [1, 3], '43-4 does NOT offer FINISH (would land 39, past 40)');
check(S.selectMoves({ left: 43, right: 4 }).finishOnly, false, '43-4 is not a finish state while FINISH is bridging-blocked');
ok(S.selectMoves({ left: 43, right: 4 }).offered.some(function (m) { return m.kind === 'L10' && m.k === 3; }), '43-4 still offers the boundary move L10 3');
deep(sks({ left: 40, right: 1 }), [1], 'after the boundary move, 40-1 offers FINISH (coinciding with 1)');
check(S.selectMoves({ left: 40, right: 1 }).finishOnly, true, '40-1 is a finish state again');

/* --- Already-on-a-boundary states still progress; 1 always offered --- */
deep(aks({ left: 40, right: 3 }), [1, 3], '40+3 on the boundary still offers FINISH 3');
deep(sks({ left: 40, right: 3 }), [1, 3], '40-3 on the boundary still offers FINISH 3');
deep(aks({ left: 40, right: 17 }), [1, 2, 10], '40+17 from a boundary offers the ones-group 2 (source lands on 15) and DTEN 10 (destination lands on 50), but not 7 (to 47, past 45)');
deep(sks({ left: 40, right: 17 }), [1, 2, 10], '40-17 from a boundary offers the ones-group 2 (right lands on 15) and the intact ten 10, but not 7 (to 33, past 35)');
deep(aks({ left: 40, right: 6 }), [1], '40+6 on the boundary still progresses via 1 (S5, source lands on 5); the 5 would jump the source five (6 -> 1, through 5)');
deep(sks({ left: 40, right: 6 }), [1], '40-6 on the boundary still progresses via 1 (R5, right lands on 5); the 5 would jump the right five (6 -> 1, through 5)');
deep(aks({ left: 50, right: 50 }), [1, 50], '50+50 doubles FINISH is a whole ten (k 50) and stays offered');
deep(aks({ left: 100, right: 100 }), [1, 100], '100+100 doubles FINISH is a whole hundred (k 100) and stays offered');
deep(sks({ left: 20, right: 10 }), [1, 10], '20-10 doubles FINISH is a whole ten (k 10) and stays offered');
deep(sks({ left: 40, right: 20 }), [1, 20], '40-20 doubles FINISH is a whole ten (k 20) and stays offered');
deep(sks({ left: 30, right: 15 }), [1, 5, 10], '30-15 doubles FINISH is blocked (30 -> 15 crosses 20); the boundary 10 and 5 remain');
check(S.selectMoves({ left: 30, right: 15 }).finishOnly, false, '30-15 is not a finish state while FINISH is bridging-blocked');
deep(aks({ left: 8, right: 8 }), [1, 2], '8+8 doubles FINISH is blocked (8 -> 16 crosses 10); the boundary 2 remains');
deep(sks({ left: 14, right: 7 }), [1, 2], '14-7 doubles FINISH is blocked (14 -> 7 crosses 10); the boundary 2 remains (L10 4 would jump the right five, 7 -> 3)');
deep(aks({ left: 20, right: 20 }), [1, 20], '20+20 doubles FINISH is a whole ten (k 20) and stays offered');
deep(aks({ left: 25, right: 25 }), [1, 5, 10, 20], '25+25 doubles FINISH is blocked (25 -> 50 crosses 30, 40); boundary 5 and intact ten 20 remain');

/* --- Whole-ten moves still offered where they were (spot checks) --- */
deep(aks({ left: 35, right: 45 }), [1, 5, 10], '35+45 still offers the boundary ten 10 (DTEN, to 55); the whole ten 30 would jump 50');
deep(aks({ left: 100, right: 87 }), [1, 2, 10, 30], '100+87 still offers the boundary tens 30 (STEN, source tens to 50) and the intact ten 10');
deep(aks({ left: 47, right: 26 }), [1, 10], '47+26 still offers the boundary ten 10 (DTEN, to 57) — the old 3 and 20 are both bridging-blocked now');
deep(sks({ left: 32, right: 27 }), [1, 2, 20], '32-27 still offers the whole ten 20 (the old 7 is bridging-blocked)');
deep(sks({ left: 845, right: 367 }), [1, 2, 10, 300], '845-367 still offers HUND 300 and RTEN 10 (right tens to 350); the old 5 and 360 are bridging-blocked (5 jumps the 840 five, 360 jumps 800 and 350)');
deep(sks({ left: 838, right: 360 }), [1, 3, 10, 300], '838-360 still offers HUND 300 and RTEN 10 (right tens to 350); the old 8 jumps the 835 five');

/* --- Hundred-boundary cases --- */
deep(aks({ left: 96, right: 96 }), [1, 10], '96+96: FINISH blocked across the hundred boundary; the boundary 1 (source lands on 95) and DTEN 10 (destination tens to ten, 106) remain');
deep(aks({ left: 95, right: 70 }), [1, 5, 10], '95+70: HALF 35 is blocked (95 -> 130 crosses 100); boundary 5 and 10 remain');
deep(sks({ left: 196, right: 96 }), [1, 40], '196-96: boundary 1 (left lands on 195) and LTEN 40 (left tens to 150) remain');
deep(sks({ left: 200, right: 100 }), [1, 100], '200-100: doubles FINISH with a whole-hundred k (100) stays offered');
deep(sks({ left: 100, right: 99 }), [1, 4, 10, 40], '100-99: R5 4 stays (left 100 -> 96, right 99 -> 95); RTEN 40 and UNIT10 10 stay (R10 9 would jump the 95 five, TENS 90 would jump the 50 fifty)');
deep(sks({ left: 200, right: 199 }), [1, 4, 40, 100], '200-199: R5 4, RTEN 40 and HUND 100 stay (R10 9 would jump the 195 five, TENS 190 would jump 150)');
deep(sks({ left: 300, right: 299 }), [1, 4, 40, 200], '300-299: same shape at the 300 boundary');
deep(sks({ left: 109, right: 19 }), [1, 4, 10], '109-19: L5 4 lands the left on 105 and the right on 15, and TENS 10 stays (L10 9 would jump the 105 five)');
deep(sks({ left: 209, right: 19 }), [1, 4, 10], '209-19: same shape at the 200 boundary');
deep(sks({ left: 999, right: 999 }), [1, 4, 40, 900], '999-999: L5 4 lands on 995, LTEN 40 lands the left tens on 950, HUND 900 stays');

/* --- Task regression table: required before/after behaviour --- */
deep(aks({ left: 13, right: 4 }), [1, 2], '13+4 cannot finish with +4 (destination 13 -> 17 passes 15); +2, +2 is legal');
deep(topWalkAdd(13, 4).path, [2, 2], '13+4 TOP path is 2, 2');
deep(sks({ left: 17, right: 4 }), [1, 2], '17-4 cannot finish with -4 (left 17 -> 13 passes 15); -2, -2 is legal');
deep(topWalkSub(17, 4).path, [2, 2], '17-4 TOP path is 2, 2');
deep(aks({ left: 23, right: 6 }), [1], '23+6 rejects +2 initially because source 6 -> 4 skips five; only +1 (source lands on 5) is offered');
deep(aks({ left: 40, right: 30 }), [1, 5, 10], '40+30: no tens-group move may skip fifty — TENS 30 is blocked (40 -> 70), DTEN 10 lands on 50');
deep(aks({ left: 90, right: 40 }), [1, 5, 10], '90+40 rejects +20 initially because 90 -> 110 skips hundred; DTEN 10 lands on 100');
deep(sks({ left: 110, right: 40 }), [1, 5, 10], '110-40 rejects -20 initially because 110 -> 90 skips hundred; LTEN 10 lands on 100');
deep(aks({ left: 80, right: 80 }), [1, 5, 10, 20], '80+80 doubles FINISH cannot bypass boundaries (80 -> 160 skips 100 and 150); DTEN 20 lands on 100');
ok(A.selectMoves({ left: 80, right: 80 }).offered.every(function (m) { return m.kind !== 'FINISH'; }), '80+80 offers no FINISH');
deep(sks({ left: 160, right: 80 }), [1, 5, 10], '160-80 doubles FINISH cannot bypass boundaries (160 -> 80 skips 150 and 100, 80 -> 0 skips 50); LTEN 10 lands on 150');
ok(S.selectMoves({ left: 160, right: 80 }).offered.every(function (m) { return m.kind !== 'FINISH'; }), '160-80 offers no FINISH');
ok(aks({ left: 94, right: 36 }).indexOf(10) !== -1, '94 -> 104 one-ten transition remains valid (DTEN 10 offered at 94+36)');
deep(sks({ left: 104, right: 14 }), [1, 4, 10], '104 -> 94 one-ten subtraction remains valid (TENS 10 offered at 104-14)');
deep(aks({ left: 84, right: 36 }), [1, 20], '84 -> 104 is a valid boundary landing on this pile (DTEN 20), independently validated on the other pile');

/* --- Guided engines never violate the policy either --- */
(function guidedEngines() {
  for (var a = 0; a <= 100; a++) {
    for (var b = 0; b <= 100; b++) {
      var sol = E.solve(a, b);
      for (var i = 1; i < sol.states.length; i++) {
        var prev = sol.states[i - 1], cur = sol.states[i], k = sol.moves[i - 1];
        /* Addition transfers k: the source side falls, the destination rises. */
        var srcFrom = sol.sourceSide === 'left' ? prev.left : prev.right;
        var srcTo = sol.sourceSide === 'left' ? cur.left : cur.right;
        var dstFrom = sol.sourceSide === 'left' ? prev.right : prev.left;
        var dstTo = sol.sourceSide === 'left' ? cur.right : cur.left;
        ok(!crossesBoundary(k, dstFrom, dstTo, srcFrom, srcTo),
          'guided addition move ' + k + ' at ' + a + '+' + b + ' skips no boundary');
      }
    }
  }
  for (var x = 0; x <= 200; x++) {
    for (var y = 0; y <= x; y++) {
      var csol = C.solve(x, y);
      for (var j = 1; j < csol.states.length; j++) {
        var cprev = csol.states[j - 1], ccur = csol.states[j], ck = csol.moves[j - 1];
        ok(!crossesBoundary(ck, cprev.left, ccur.left, cprev.right, ccur.right),
          'guided subtraction move ' + ck + ' at ' + x + '-' + y + ' skips no boundary');
      }
    }
  }
  /* Larger values, sampled subtrahends: the guided moves are still
   * single units (100 / 10 / 1), so the scale argument is the same. */
  for (var bx = 201; bx <= 999; bx += 17) {
    var ys = [1, 9, 50, 99, 150, 250, 499, bx - 1, bx];
    for (var yi = 0; yi < ys.length; yi++) {
      var by = ys[yi];
      if (by < 0 || by > bx) continue;
      var bsol = C.solve(bx, by);
      for (var bj = 1; bj < bsol.states.length; bj++) {
        var bprev = bsol.states[bj - 1], bcur = bsol.states[bj], bk = bsol.moves[bj - 1];
        ok(!crossesBoundary(bk, bprev.left, bcur.left, bprev.right, bcur.right),
          'guided subtraction move ' + bk + ' at ' + bx + '-' + by + ' skips no boundary');
      }
    }
  }
})();

/* --- Walk helpers: TOP walk (addition / subtraction) --- */
function topWalkAdd(left, right) {
  var path = [];
  var guard = 0;
  var total = left + right;
  while (Math.min(left, right) !== 0) {
    var top = A.topMove({ left: left, right: right });
    assert.ok(top, 'TOP exists at ' + left + '+' + right);
    assert.ok(top.k >= 1, 'TOP k >= 1 at ' + left + '+' + right);
    path.push(top.k);
    left = top.next.left;
    right = top.next.right;
    assert.equal(left + right, total, 'sum conserved along TOP walk from ' + total);
    if (++guard > 1000) throw new Error('TOP walk did not terminate from ' + left + '+' + right);
  }
  topWalks++;
  return { path: path, end: Math.max(left, right) };
}
function topWalkSub(left, right) {
  var path = [];
  var guard = 0;
  var diff = left - right;
  while (right !== 0) {
    var top = S.topMove({ left: left, right: right });
    assert.ok(top, 'TOP exists at ' + left + '-' + right);
    assert.ok(top.k >= 1, 'TOP k >= 1 at ' + left + '-' + right);
    path.push(top.k);
    left = top.next.left;
    right = top.next.right;
    assert.equal(left - right, diff, 'difference conserved along TOP walk from ' + diff);
    if (++guard > 1000) throw new Error('TOP walk did not terminate from ' + left + '-' + right);
  }
  topWalks++;
  return { path: path, end: left };
}
/* BFS over ALL offered paths from a state; every path must terminate
 * at the correct answer with the invariant conserved at every step. */
function bfsTerminatesAdd(a, b) {
  var total = a + b;
  var answer = E.solve(a, b).answer;
  var seen = {};
  var queue = [[a, b]];
  seen[a + ',' + b] = true;
  while (queue.length > 0) {
    var st = queue.shift();
    var L = st[0], R = st[1];
    assert.equal(L + R, total, 'sum conserved at ' + L + '+' + R + ' in BFS from ' + a + '+' + b);
    var source = Math.min(L, R);
    if (source === 0) {
      assert.equal(Math.max(L, R), answer, 'BFS terminal is the engine answer from ' + a + '+' + b);
      continue;
    }
    var res = A.selectMoves({ left: L, right: R });
    assert.ok(res.offered.length >= 1, 'a progress move exists at ' + L + '+' + R + ' in BFS from ' + a + '+' + b);
    for (var j = 0; j < res.offered.length; j++) {
      var nx = res.offered[j].next;
      var key = nx.left + ',' + nx.right;
      if (!seen[key]) { seen[key] = true; queue.push([nx.left, nx.right]); }
    }
  }
  bfsProblems++;
}
function bfsTerminatesSub(a, b) {
  var diff = a - b;
  var answer = C.solve(a, b).answer;
  assert.equal(answer, diff, 'engine answer equals the difference for ' + a + '-' + b);
  var seen = {};
  var queue = [[a, b]];
  seen[a + ',' + b] = true;
  while (queue.length > 0) {
    var st = queue.shift();
    var L = st[0], R = st[1];
    assert.equal(L - R, diff, 'difference conserved at ' + L + '-' + R + ' in BFS from ' + a + '-' + b);
    if (R === 0) {
      assert.equal(L, answer, 'BFS terminal is the engine answer from ' + a + '-' + b);
      continue;
    }
    var res = S.selectMoves({ left: L, right: R });
    assert.ok(res.offered.length >= 1, 'a progress move exists at ' + L + '-' + R + ' in BFS from ' + a + '-' + b);
    for (var j = 0; j < res.offered.length; j++) {
      var nx = res.offered[j].next;
      var key = nx.left + ',' + nx.right;
      if (!seen[key]) { seen[key] = true; queue.push([nx.left, nx.right]); }
    }
  }
  bfsProblems++;
}

/* --- Addition exhaustive: every (a, b) with a, b in 0..100 --- */
(function additionExhaustive() {
  for (var a = 0; a <= 100; a++) {
    for (var b = 0; b <= 100; b++) {
      var res = A.selectMoves({ left: a, right: b });
      var source = Math.min(a, b);
      var dest = Math.max(a, b);
      var total = a + b;
      if (source === 0) {
        deep(res.offered, [], 'terminal ' + a + '+' + b + ' offers nothing');
        check(res.terminal, true, 'terminal ' + a + '+' + b + ' terminal is true');
        continue;
      }
      addStates++;
      /* At least one progress move always exists; 1 always offered. */
      ok(res.offered.length >= 1, 'a progress move exists at ' + a + '+' + b);
      ok(res.offered.length <= 4, 'offer count <= 4 at ' + a + '+' + b);
      ok(res.offered.some(function (m) { return m.k === 1; }), '1 is offered at ' + a + '+' + b);
      /* Every offered move: valid, strictly reduces the source, keeps
       * the sum, and — the hierarchical bridging rule — no grouped
       * move skips a boundary at its own scale on either pile. */
      var prevK = -1;
      for (var j = 0; j < res.offered.length; j++) {
        var mv = res.offered[j];
        ok(mv.k >= 1, 'k >= 1 at ' + a + '+' + b);
        if (mv.kind === 'FINISH') {
          check(mv.k, source, 'FINISH k == S at ' + a + '+' + b);
        } else {
          ok(mv.k < source, 'non-FINISH k < S at ' + a + '+' + b);
        }
        check(mv.next.left + mv.next.right, total, 'sum conserved at ' + a + '+' + b);
        var nextSource = Math.min(mv.next.left, mv.next.right);
        ok(nextSource < source, 'offered move strictly reduces the source at ' + a + '+' + b);
        ok(mv.k > prevK, 'offered sorted ascending by k at ' + a + '+' + b);
        prevK = mv.k;
        ok(!crossesBoundary(mv.k, dest, dest + mv.k, source, source - mv.k),
          'offered move ' + mv.k + ' (' + mv.kind + ') at ' + a + '+' + b +
          ' skips no boundary at its own scale (dest ' + dest + ' -> ' + (dest + mv.k) +
          ', source ' + source + ' -> ' + (source - mv.k) + ')');
        if (mv.k % 10 !== 0) {
          /* Crisp consequence: an open interval of length 6 or more
           * always contains a multiple of 5 strictly inside, so no
           * offered ones-group move can have k >= 6. */
          ok(mv.k <= 5, 'offered ones-group k <= 5 at ' + a + '+' + b + ' (got ' + mv.k + ')');
        } else if (mv.k % 100 !== 0) {
          /* Same argument at the tens-component scale: an interval of
           * 6 tens or more always contains a multiple of 5 tens
           * strictly inside, so no offered tens-group move can have
           * k >= 60. */
          ok(mv.k <= 50, 'offered tens-group k <= 50 at ' + a + '+' + b + ' (got ' + mv.k + ')');
        }
        if (mv.kind === 'FINISH') {
          ok(!crossesBoundary(mv.k, dest, dest + mv.k, source, source - mv.k),
            'FINISH ' + mv.k + ' at ' + a + '+' + b + ' skips no boundary at its own scale');
        }
      }
      /* Boundary-reaching generation survives: in a non-finish state,
       * the nearest tens-boundary move on each pile — and the nearest
       * five/ten-boundary ones move on each pile — is offered whenever
       * it is legal on both piles (the cap and the keep-rule must not
       * cut it). */
      if (!res.finishOnly) {
        var offeredKs = {};
        for (var q = 0; q < res.offered.length; q++) offeredKs[res.offered[q].k] = true;
        var tensKs = [tensBoundaryUp(dest), tensBoundaryDown(source)];
        for (var tq = 0; tq < tensKs.length; tq++) {
          var tk = tensKs[tq];
          if (tk < 1 || tk >= source) continue;
          if (crossesBoundary(tk, dest, dest + tk, source, source - tk)) continue;
          ok(offeredKs[tk], 'tens-boundary move ' + tk + ' is offered at ' + a + '+' + b);
        }
        var onesKs = [
          dest % 10 === 0 ? 0 : 10 - (dest % 10),
          dest % 5 === 0 ? 0 : 5 - (dest % 5),
          source % 10, source % 5
        ];
        for (var oq = 0; oq < onesKs.length; oq++) {
          var okk = onesKs[oq];
          if (okk < 1 || okk >= source) continue;
          if (crossesBoundary(okk, dest, dest + okk, source, source - okk)) continue;
          ok(offeredKs[okk], 'ones-boundary move ' + okk + ' is offered at ' + a + '+' + b);
        }
      }
      /* finishOnly is true exactly when FINISH is offered. */
      check(res.finishOnly, res.offered.some(function (m) { return m.kind === 'FINISH'; }),
        'finishOnly matches the offered FINISH at ' + a + '+' + b);
      /* TOP is one of the offered moves. */
      ok(res.offered.some(function (m) { return m.k === res.top.k && m.kind === res.top.kind; }),
        'top is an offered move at ' + a + '+' + b);
      /* TOP walk ends at the engine answer. */
      var walk = topWalkAdd(a, b);
      check(walk.end, E.solve(a, b).answer, 'TOP walk ends at the engine answer for ' + a + '+' + b);
    }
  }
})();

/* --- Subtraction exhaustive: every (a, b) with a in 0..100, b in 0..a --- */
(function subtractionExhaustive() {
  for (var a = 0; a <= 100; a++) {
    for (var b = 0; b <= a; b++) {
      var res = S.selectMoves({ left: a, right: b });
      var diff = a - b;
      if (b === 0) {
        deep(res.offered, [], 'terminal ' + a + '-' + b + ' offers nothing');
        check(res.terminal, true, 'terminal ' + a + '-' + b + ' terminal is true');
        continue;
      }
      subStates++;
      ok(res.offered.length >= 1, 'a progress move exists at ' + a + '-' + b);
      ok(res.offered.length <= 4, 'offer count <= 4 at ' + a + '-' + b);
      ok(res.offered.some(function (m) { return m.k === 1; }), '1 is offered at ' + a + '-' + b);
      var prevK = -1;
      for (var j = 0; j < res.offered.length; j++) {
        var mv = res.offered[j];
        ok(mv.k >= 1, 'k >= 1 at ' + a + '-' + b);
        if (mv.kind === 'FINISH') {
          check(mv.k, b, 'FINISH k == R at ' + a + '-' + b);
        } else {
          ok(mv.k < b, 'non-FINISH k < R at ' + a + '-' + b);
        }
        check(mv.next.left - mv.next.right, diff, 'difference conserved at ' + a + '-' + b);
        ok(mv.next.right < b, 'offered move strictly reduces the remainder at ' + a + '-' + b);
        ok(mv.k > prevK, 'offered sorted ascending by k at ' + a + '-' + b);
        prevK = mv.k;
        ok(!crossesBoundary(mv.k, a, a - mv.k, b, b - mv.k),
          'offered move ' + mv.k + ' (' + mv.kind + ') at ' + a + '-' + b +
          ' skips no boundary at its own scale (left ' + a + ' -> ' + (a - mv.k) +
          ', right ' + b + ' -> ' + (b - mv.k) + ')');
        if (mv.k % 10 !== 0) {
          /* Crisp consequence (same as addition): an open interval of
           * length 6 or more always contains a multiple of 5 strictly
           * inside, so no offered ones-group move can have k >= 6. */
          ok(mv.k <= 5, 'offered ones-group k <= 5 at ' + a + '-' + b + ' (got ' + mv.k + ')');
        } else if (mv.k % 100 !== 0) {
          ok(mv.k <= 50, 'offered tens-group k <= 50 at ' + a + '-' + b + ' (got ' + mv.k + ')');
        }
        if (mv.kind === 'FINISH') {
          ok(!crossesBoundary(mv.k, a, a - mv.k, b, b - mv.k),
            'FINISH ' + mv.k + ' at ' + a + '-' + b + ' skips no boundary at its own scale');
        }
      }
      /* Boundary-reaching generation survives (same check as
       * addition, on the two subtraction piles). */
      if (!res.finishOnly) {
        var offeredKsSub = {};
        for (var q2 = 0; q2 < res.offered.length; q2++) offeredKsSub[res.offered[q2].k] = true;
        var tensKsSub = [tensBoundaryDown(a), tensBoundaryDown(b)];
        for (var tq2 = 0; tq2 < tensKsSub.length; tq2++) {
          var tk2 = tensKsSub[tq2];
          if (tk2 < 1 || tk2 >= b) continue;
          if (crossesBoundary(tk2, a, a - tk2, b, b - tk2)) continue;
          ok(offeredKsSub[tk2], 'tens-boundary move ' + tk2 + ' is offered at ' + a + '-' + b);
        }
        var onesKsSub = [a % 10, b % 10, a % 5, b % 5];
        for (var oq2 = 0; oq2 < onesKsSub.length; oq2++) {
          var okk2 = onesKsSub[oq2];
          if (okk2 < 1 || okk2 >= b) continue;
          if (crossesBoundary(okk2, a, a - okk2, b, b - okk2)) continue;
          ok(offeredKsSub[okk2], 'ones-boundary move ' + okk2 + ' is offered at ' + a + '-' + b);
        }
      }
      check(res.finishOnly, res.offered.some(function (m) { return m.kind === 'FINISH'; }),
        'finishOnly matches the offered FINISH at ' + a + '-' + b);
      ok(res.offered.some(function (m) { return m.k === res.top.k && m.kind === res.top.kind; }),
        'top is an offered move at ' + a + '-' + b);
      var walk = topWalkSub(a, b);
      check(walk.end, C.solve(a, b).answer, 'TOP walk ends at the engine answer for ' + a + '-' + b);
    }
  }
})();

/* --- Subtraction targeted 100..999 boundary cases --- */
(function subtractionLarge() {
  /* 100/200 crossings, exact multiples-of-ten starts, hundred
   * boundaries, and the top of the range. Every state gets the same
   * invariants as the exhaustive grid, plus a TOP walk to the answer. */
  var cases = [];
  var i, j;
  for (i = 90; i <= 110; i++) { cases.push([i, 7]); if (i >= 99) cases.push([i, 99]); }
  for (i = 190; i <= 210; i++) { cases.push([i, 11]); if (i >= 199) cases.push([i, 199]); }
  for (i = 290; i <= 310; i++) cases.push([i, 13]);
  for (i = 990; i <= 999; i++) { cases.push([i, 17]); if (i >= 999) cases.push([i, 999]); }
  cases.push([100, 1], [100, 100], [200, 200], [500, 499], [101, 100],
    [110, 7], [120, 20], [250, 150], [400, 399], [600, 60], [700, 7],
    [800, 80], [900, 9], [999, 1], [999, 900], [150, 50], [250, 250]);
  for (var c = 0; c < cases.length; c++) {
    var a = cases[c][0], b = cases[c][1];
    var res = S.selectMoves({ left: a, right: b });
    var diff = a - b;
    subStates++;
    ok(res.offered.length >= 1 && res.offered.length <= 4, 'offer count 1-4 at ' + a + '-' + b);
    ok(res.offered.some(function (m) { return m.k === 1; }), '1 is offered at ' + a + '-' + b);
    for (j = 0; j < res.offered.length; j++) {
      var mv = res.offered[j];
      ok(mv.k >= 1, 'k >= 1 at ' + a + '-' + b);
      if (mv.kind !== 'FINISH') ok(mv.k < b, 'non-FINISH k < R at ' + a + '-' + b);
      check(mv.next.left - mv.next.right, diff, 'difference conserved at ' + a + '-' + b);
      ok(mv.next.right < b, 'offered move strictly reduces the remainder at ' + a + '-' + b);
      ok(!crossesBoundary(mv.k, a, a - mv.k, b, b - mv.k),
        'offered move ' + mv.k + ' (' + mv.kind + ') at ' + a + '-' + b + ' skips no boundary at its own scale');
      if (mv.k % 10 !== 0) {
        ok(mv.k <= 5, 'offered ones-group k <= 5 at ' + a + '-' + b + ' (got ' + mv.k + ')');
      } else if (mv.k % 100 !== 0) {
        ok(mv.k <= 50, 'offered tens-group k <= 50 at ' + a + '-' + b + ' (got ' + mv.k + ')');
      }
    }
    var walk = topWalkSub(a, b);
    check(walk.end, C.solve(a, b).answer, 'TOP walk ends at the engine answer for ' + a + '-' + b);
  }
  /* Multiples-of-ten starts: the left side on a boundary must still
   * offer a ones-group move that steps away from it (no crossing). */
  var boundaryStarts = [[100, 17], [200, 37], [110, 13], [120, 29], [500, 47], [100, 99], [200, 199]];
  for (var s = 0; s < boundaryStarts.length; s++) {
    var L = boundaryStarts[s][0], R = boundaryStarts[s][1];
    var offered = sks({ left: L, right: R });
    ok(offered.some(function (k) { return k % 10 !== 0 && k !== 1; }),
      'a ones-group move away from the boundary is offered at ' + L + '-' + R + ' (got [' + offered.join(', ') + '])');
  }
})();

/* --- Full BFS path termination on a sampled subset --- */
(function bfsSample() {
  /* Every 7th addition problem on the grid, both directions covered
   * by the grid itself, plus every named example and the boundary
   * states — every offered path must terminate at the engine answer. */
  for (var a = 0; a <= 100; a += 7) {
    for (var b = 0; b <= 100; b += 7) {
      if (Math.min(a, b) === 0) continue;
      bfsTerminatesAdd(a, b);
    }
  }
  var addNamed = [[36, 7], [36, 17], [38, 4], [36, 36], [8, 8], [96, 96], [100, 100], [95, 70], [40, 17], [40, 3],
    [13, 4], [23, 6], [40, 30], [90, 40], [80, 80], [84, 36], [94, 36]];
  for (var n = 0; n < addNamed.length; n++) bfsTerminatesAdd(addNamed[n][0], addNamed[n][1]);
  for (var x = 0; x <= 100; x += 7) {
    for (var y = 0; y <= x; y += 7) {
      if (y === 0) continue;
      bfsTerminatesSub(x, y);
    }
  }
  var subNamed = [[43, 7], [43, 17], [43, 4], [46, 23], [14, 7], [30, 15], [40, 17], [40, 3], [100, 99], [200, 199],
    [17, 4], [110, 40], [160, 80], [104, 14], [104, 20]];
  for (var m = 0; m < subNamed.length; m++) bfsTerminatesSub(subNamed[m][0], subNamed[m][1]);
  var subBig = [[196, 96], [200, 100], [300, 299], [999, 999], [845, 367], [838, 360]];
  for (var p = 0; p < subBig.length; p++) bfsTerminatesSub(subBig[p][0], subBig[p][1]);
})();

/* --- optimalCompletionLength still terminates and agrees with TOP --- */
(function optimalSanity() {
  var spot = [[36, 7], [36, 17], [38, 4], [36, 36], [8, 8], [100, 100], [47, 26]];
  for (var i = 0; i < spot.length; i++) {
    var a = spot[i][0], b = spot[i][1];
    check(A.optimalCompletionLength({ left: a, right: b }), topWalkAdd(a, b).path.length,
      'optimal length equals TOP walk length at ' + a + '+' + b);
  }
  var spotSub = [[43, 7], [43, 17], [43, 4], [46, 23], [14, 7], [30, 15], [100, 99], [999, 999]];
  for (var j = 0; j < spotSub.length; j++) {
    var L = spotSub[j][0], R = spotSub[j][1];
    check(S.optimalCompletionLength({ left: L, right: R }), topWalkSub(L, R).path.length,
      'optimal length equals TOP walk length at ' + L + '-' + R);
  }
})();

console.log(checks + ' bridging-moves checks passed (' + addStates + ' addition states, ' + subStates +
  ' subtraction states, ' + topWalks + ' TOP walks, ' + bfsProblems + ' BFS path-termination problems).');
