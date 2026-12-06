/* P0 bridging rule tests (addition-moves.js + strategic-moves.js).
 * Run: node bridging-moves.test.cjs
 * Covers the bridging rule that stops strategic mode's grouped offers
 * from skipping past a tens boundary: a ones-group move
 * (k % 10 !== 0) must not pass THROUGH a multiple of 10 strictly
 * between its start and its landing value. Landing exactly ON a
 * boundary is allowed, moving 1 away from a boundary is allowed, and
 * whole-ten moves (k % 10 === 0) are exempt. The rule applies to
 * FINISH too: a bridging-blocked FINISH is not offered, the boundary
 * move (MAKETEN / L10) plus 1 remain offered, and FINISH reappears
 * once the state lands on the boundary. In subtraction the rule
 * applies to BOTH sides — a move removes the same k from both, so a
 * move that lands the left exactly on its boundary can still blow
 * through the right's (12-11 offering 2 takes the right 11 -> 9,
 * through 10), and either side crossing blocks the move. Guided mode
 * already bridges correctly, so this file only tests the two shared
 * policy modules.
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

/* Independent reimplementation of the bridging predicate, written
 * from the definition rather than from the modules' code: a move
 * crosses a tens boundary iff the smallest multiple of 10 strictly
 * above the lower endpoint lies strictly below the upper endpoint. */
function crossesBoundary(from, to) {
  var lo = Math.min(from, to);
  var hi = Math.max(from, to);
  if (lo === hi) return false;
  return (Math.floor(lo / 10) + 1) * 10 < hi;
}
/* The boundary-predicate literals, so a mistake in the helper above
 * cannot silently pass the exhaustive checks that rely on it. */
check(crossesBoundary(36, 43), true, '36 -> 43 crosses 40');
check(crossesBoundary(36, 40), false, '36 -> 40 lands exactly on 40');
check(crossesBoundary(36, 39), false, '36 -> 39 stops short of 40');
check(crossesBoundary(40, 41), false, '40 -> 41 moves 1 away from a boundary');
check(crossesBoundary(40, 50), false, '40 -> 50 is a whole ten, no crossing');
check(crossesBoundary(43, 36), true, '43 -> 36 crosses 40');
check(crossesBoundary(43, 40), false, '43 -> 40 lands exactly on 40');
check(crossesBoundary(40, 39), false, '40 -> 39 moves 1 away from a boundary');
check(crossesBoundary(43, 26), true, '43 -> 26 crosses 40 and 30');
check(crossesBoundary(99, 102), true, '99 -> 102 crosses the hundred boundary');
check(crossesBoundary(96, 100), false, '96 -> 100 lands exactly on the hundred boundary');
check(crossesBoundary(100, 107), false, '100 -> 107 moves away from a boundary, no crossing');
check(crossesBoundary(100, 99), false, '100 -> 99 moves 1 away from a boundary');

/* --- Named examples from the brief (addition) --- */
deep(aks({ left: 36, right: 7 }), [1, 2, 4], '36+7 offers 4 (to 40) but never a ones-group move landing past 40');
ok(aks({ left: 36, right: 7 }).indexOf(7) === -1, '36+7 never offers 7 (to 43, past 40)');
deep(aks({ left: 36, right: 17 }), [1, 2, 4, 10], '36+17 offers 4 and the intact ten 10, but not 7 (to 43)');
ok(aks({ left: 36, right: 17 }).indexOf(7) === -1, '36+17 never offers 7');
deep(aks({ left: 7, right: 36 }), [1, 2, 4], '7+36: same boundary moves as 36+7, but no intact ten — the source is 7, so TENS is 0 (transfer direction matters)');
deep(aks({ left: 36, right: 36 }), [1, 4, 30], '36+36 doubles FINISH is blocked (36 -> 72 crosses 40..70); offers the boundary 4 and the intact ten 30');
ok(A.selectMoves({ left: 36, right: 36 }).offered.every(function (m) { return m.kind !== 'FINISH'; }), '36+36 offers no FINISH');
check(A.selectMoves({ left: 36, right: 36 }).finishOnly, false, '36+36 is not a finish state while FINISH is bridging-blocked');

/* --- Both sides (addition): a move that completes the destination's
 * ten must not blow through the source's (Matt's call, 2026-12-05:
 * the whole-ten move stays available because a ten travels as one
 * unit, so the child is never stranded when the ones-group moves get
 * blocked). --- */
deep(aks({ left: 11, right: 11 }), [1, 10], '11+11 no longer offers MAKETEN 9 (dest lands on 20, source would pass through 10 to 2), D5 4 or UNIT5 5 (same source crossing); 1 and the intact ten 10 remain');
deep(aks({ left: 31, right: 23 }), [1, 3, 20], '31+23 no longer offers MAKETEN 9 (dest lands on 40, source would pass through 20 to 14); STRIPONES 3 (source lands on 20) and the intact ten 20 remain');
deep(aks({ left: 17, right: 36 }), [1, 2, 4, 10], '17+36 unchanged: MAKETEN 4 takes the source 17 -> 13 without crossing 10');

/* --- Named examples from the brief (subtraction) --- */
deep(sks({ left: 43, right: 7 }), [1, 2, 3], '43-7 offers 3 (to 40) but not 7 (to 36)');
ok(sks({ left: 43, right: 7 }).indexOf(7) === -1, '43-7 never offers 7');
deep(sks({ left: 43, right: 17 }), [1, 2, 3, 10], '43-17 offers 10 (to 33-7) and 3 (to 40-14) but not 7 (to 36-10)');
ok(sks({ left: 43, right: 17 }).indexOf(7) === -1, '43-17 never offers 7');
deep(sks({ left: 46, right: 23 }), [1, 3, 20], '46-23 doubles FINISH is blocked (46 -> 23 crosses 30 and 40); L10 6 is ALSO blocked now (right 23 -> 17 passes through 20); R10 3 (right lands on 20) and the intact ten 20 remain');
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
deep(aks({ left: 40, right: 17 }), [1, 2, 7, 10], '40+17 from a boundary offers the ones-group 7 (to 47, no boundary strictly between)');
deep(sks({ left: 40, right: 17 }), [1, 2, 7, 10], '40-17 from a boundary offers the ones-group 7 (to 33, no boundary strictly between)');
deep(aks({ left: 40, right: 6 }), [1, 5], '40+6 on the boundary still progresses via 1 and 5');
deep(sks({ left: 40, right: 6 }), [1, 5], '40-6 on the boundary still progresses via 1 and 5');
deep(aks({ left: 50, right: 50 }), [1, 50], '50+50 doubles FINISH is a whole ten (k 50) and stays offered');
deep(aks({ left: 100, right: 100 }), [1, 100], '100+100 doubles FINISH is a whole ten (k 100) and stays offered');
deep(sks({ left: 20, right: 10 }), [1, 10], '20-10 doubles FINISH is a whole ten (k 10) and stays offered');
deep(sks({ left: 40, right: 20 }), [1, 20], '40-20 doubles FINISH is a whole ten (k 20) and stays offered');
deep(sks({ left: 30, right: 15 }), [1, 5, 10], '30-15 doubles FINISH is blocked (30 -> 15 crosses 20); the boundary 10 and 5 remain');
check(S.selectMoves({ left: 30, right: 15 }).finishOnly, false, '30-15 is not a finish state while FINISH is bridging-blocked');
deep(aks({ left: 8, right: 8 }), [1, 2], '8+8 doubles FINISH is blocked (8 -> 16 crosses 10); the boundary 2 remains');
deep(sks({ left: 14, right: 7 }), [1, 2, 4], '14-7 doubles FINISH is blocked (14 -> 7 crosses 10); the boundary 4 remains');
deep(aks({ left: 20, right: 20 }), [1, 20], '20+20 doubles FINISH is a whole ten (k 20) and stays offered');
deep(aks({ left: 25, right: 25 }), [1, 5, 10, 20], '25+25 doubles FINISH is blocked (25 -> 50 crosses 30, 40); boundary 5 and intact ten 20 remain');

/* --- Whole-ten moves still offered where they were (spot checks) --- */
deep(aks({ left: 35, right: 45 }), [1, 5, 10, 30], '35+45 still offers the whole ten 30');
deep(aks({ left: 100, right: 87 }), [1, 2, 7, 80], '100+87 still offers the whole ten 80');
deep(aks({ left: 47, right: 26 }), [1, 3, 20], '47+26 still offers the whole ten 20 (the old 6 is bridging-blocked, 13 HALF too)');
deep(sks({ left: 32, right: 27 }), [1, 2, 20], '32-27 still offers the whole ten 20 (the old 7 is bridging-blocked)');
deep(sks({ left: 845, right: 367 }), [1, 5, 300, 360], '845-367 still offers HUND 300 and TENS 360 (the old 7 is bridging-blocked)');
deep(sks({ left: 838, right: 360 }), [1, 3, 8, 300], '838-360 still offers HUND 300 unchanged');

/* --- Hundred-boundary cases --- */
deep(aks({ left: 96, right: 96 }), [1, 4, 90], '96+96: FINISH blocked across the hundred boundary; boundary 4 and intact ten 90 remain');
deep(aks({ left: 95, right: 70 }), [1, 5, 10], '95+70: HALF 35 is blocked (95 -> 130 crosses 100); boundary 5 and 10 remain');
deep(sks({ left: 196, right: 96 }), [1, 6, 90], '196-96: boundary 6 (to 190) and intact ten 90 remain');
deep(sks({ left: 200, right: 100 }), [1, 100], '200-100: doubles FINISH with a whole-ten k (100) stays offered');
deep(sks({ left: 100, right: 99 }), [1, 4, 9, 90], '100-99: R10 9 stays (91, no boundary skipped); TENS 90 stays');
deep(sks({ left: 200, right: 199 }), [1, 9, 100, 190], '200-199: R10 9, HUND 100 and TENS 190 stay');
deep(sks({ left: 300, right: 299 }), [1, 9, 200, 290], '300-299: same shape at the 300 boundary');
deep(sks({ left: 109, right: 19 }), [1, 4, 9, 10], '109-19: L10 9 lands exactly on the hundred boundary 100 and stays');
deep(sks({ left: 209, right: 19 }), [1, 4, 9, 10], '209-19: L10 9 lands exactly on the hundred boundary 200 and stays');
deep(sks({ left: 999, right: 999 }), [1, 9, 900, 990], '999-999 unchanged: L10 9 lands on 990, HUND 900 and TENS 990 stay');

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
       * the sum, and — the bridging rule — no ones-group move passes
       * through a tens boundary from the destination. */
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
        if (mv.k % 10 !== 0) {
          ok(!crossesBoundary(dest, dest + mv.k),
            'ones-group move ' + mv.k + ' (' + mv.kind + ') at ' + a + '+' + b +
            ' does not skip past a tens boundary (dest ' + dest + ' -> ' + (dest + mv.k) + ')');
          ok(!crossesBoundary(source, source - mv.k),
            'ones-group move ' + mv.k + ' (' + mv.kind + ') at ' + a + '+' + b +
            ' does not skip past a tens boundary (source ' + source + ' -> ' + (source - mv.k) + ')');
          /* Crisp consequence: an open interval of length 11 or more
           * always contains a multiple of 10 strictly inside, so no
           * offered ones-group move can have k >= 10 (k == 10 is a
           * whole ten anyway). */
          ok(mv.k <= 9, 'offered ones-group k <= 9 at ' + a + '+' + b + ' (got ' + mv.k + ')');
        }
        if (mv.kind === 'FINISH') {
          ok(mv.k % 10 === 0 || !crossesBoundary(dest, dest + mv.k),
            'FINISH ' + mv.k + ' at ' + a + '+' + b + ' does not skip past a tens boundary (dest)');
          ok(mv.k % 10 === 0 || !crossesBoundary(source, source - mv.k),
            'FINISH ' + mv.k + ' at ' + a + '+' + b + ' does not skip past a tens boundary (source)');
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
        if (mv.k % 10 !== 0) {
          ok(!crossesBoundary(a, a - mv.k),
            'ones-group move ' + mv.k + ' (' + mv.kind + ') at ' + a + '-' + b +
            ' does not skip past a tens boundary (left ' + a + ' -> ' + (a - mv.k) + ')');
          ok(!crossesBoundary(b, b - mv.k),
            'ones-group move ' + mv.k + ' (' + mv.kind + ') at ' + a + '-' + b +
            ' does not skip past a tens boundary (right ' + b + ' -> ' + (b - mv.k) + ')');
          /* Crisp consequence (same as addition): an open interval of
           * length 11 or more always contains a multiple of 10
           * strictly inside, so no offered ones-group move can have
           * k >= 10. */
          ok(mv.k <= 9, 'offered ones-group k <= 9 at ' + a + '-' + b + ' (got ' + mv.k + ')');
        }
        if (mv.kind === 'FINISH') {
          ok(mv.k % 10 === 0 || !crossesBoundary(a, a - mv.k),
            'FINISH ' + mv.k + ' at ' + a + '-' + b + ' does not skip past a tens boundary (left)');
          ok(mv.k % 10 === 0 || !crossesBoundary(b, b - mv.k),
            'FINISH ' + mv.k + ' at ' + a + '-' + b + ' does not skip past a tens boundary (right)');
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
      if (mv.k % 10 !== 0) {
        ok(!crossesBoundary(a, a - mv.k),
          'ones-group move ' + mv.k + ' (' + mv.kind + ') at ' + a + '-' + b + ' does not skip past a tens boundary (left)');
        ok(!crossesBoundary(b, b - mv.k),
          'ones-group move ' + mv.k + ' (' + mv.kind + ') at ' + a + '-' + b + ' does not skip past a tens boundary (right)');
        ok(mv.k <= 9, 'offered ones-group k <= 9 at ' + a + '-' + b + ' (got ' + mv.k + ')');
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
  var addNamed = [[36, 7], [36, 17], [38, 4], [36, 36], [8, 8], [96, 96], [100, 100], [95, 70], [40, 17], [40, 3]];
  for (var n = 0; n < addNamed.length; n++) bfsTerminatesAdd(addNamed[n][0], addNamed[n][1]);
  for (var x = 0; x <= 100; x += 7) {
    for (var y = 0; y <= x; y += 7) {
      if (y === 0) continue;
      bfsTerminatesSub(x, y);
    }
  }
  var subNamed = [[43, 7], [43, 17], [43, 4], [46, 23], [14, 7], [30, 15], [40, 17], [40, 3], [100, 99], [200, 199]];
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
