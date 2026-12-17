/* Flexible hierarchical movement tests (addition-moves.js + strategic-moves.js).
 * Run: node bridging-moves.test.cjs
 * Covers the movement contract that replaced mandatory half-group
 * bridging: half-group landmarks are optional, full-group
 * boundaries require stopping.
 *   - ones-based moves (k % 10 !== 0) must not skip a multiple of
 *     10 strictly between either operand's start and landing
 *     values. Crossing a five is allowed; landing on or departing
 *     from a ten is legal.
 *   - tens-based moves (k % 10 === 0, k % 100 !== 0) must not skip
 *     a hundred, evaluated at the tens-component scale
 *     (floor(value / 10) against multiples of 10) with the ones
 *     digit preserved. Crossing fifty is allowed (70 -> 100,
 *     74 -> 104); skipping the hundred is not (90 -> 110).
 *   - hundreds-based moves (k % 100 === 0) are exempt: a hundred
 *     travels as one unit.
 * Both operands are evaluated independently, and the rule applies
 * to the finishing movement too: a finish that would skip a
 * mandatory boundary is not offered, while a legal finish sits
 * among the other choices without suppressing them. Choice
 * priority reserves one representative per tier — one, ones
 * reaching a ten, one intact ten, the whole hundreds component
 * (subtraction), tens reaching a hundred, legal finishing — then
 * fills with further landmarks and optional five/fifty amounts.
 * Guided mode already moves in single units, so this file tests
 * the two policy modules plus a guided-engine check that the
 * engines' own states never violate the policy. Named examples,
 * exhaustive invariants over the full 0..100 grids, targeted
 * 100..999 subtraction cases, and path-termination checks (TOP
 * walks for every problem, full BFS over all offered paths on a
 * sampled subset). The engines are the oracles for terminal
 * answers. */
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

/* Independent reimplementation of the flexible boundary predicate,
 * written from the definition: a ones-based move crosses iff a
 * multiple of 10 lies strictly between its endpoints on either
 * pile; a tens-based move crosses iff a multiple of 10 lies
 * strictly between the endpoints' tens components (a hundred at
 * the value scale); a hundreds-based move never crosses. Crossing
 * a five or fifty is allowed. */
function skipsTen(from, to) {
  var lo = Math.min(from, to);
  var hi = Math.max(from, to);
  if (lo === hi) return false;
  return Math.floor((hi - 1) / 10) > Math.floor(lo / 10);
}
function skipsHundred(from, to) {
  return skipsTen(Math.floor(from / 10), Math.floor(to / 10));
}
function crossesBoundary(k, fromA, toA, fromB, toB) {
  if (k % 100 === 0) return false;
  if (k % 10 === 0) return skipsHundred(fromA, toA) || skipsHundred(fromB, toB);
  return skipsTen(fromA, toA) || skipsTen(fromB, toB);
}
/* Predicate literals, so a mistake in the helper cannot silently
 * pass the exhaustive checks that rely on it. */
check(skipsTen(36, 43), true, '36 -> 43 skips 40');
check(skipsTen(36, 40), false, '36 -> 40 lands exactly on 40');
check(skipsTen(13, 17), false, '13 -> 17 crosses only the optional five at 15');
check(skipsTen(6, 4), false, '6 -> 4 crosses only the optional five at 5');
check(skipsTen(43, 36), true, '43 -> 36 skips 40');
check(skipsTen(40, 31), false, '40 -> 31 departs the ten, opening it');
check(skipsTen(99, 102), true, '99 -> 102 skips the hundred boundary at 100');
check(skipsTen(96, 100), false, '96 -> 100 lands exactly on the hundred boundary');
check(skipsTen(100, 106), false, '100 -> 106 departs the boundary, crossing only 105');
check(skipsHundred(84, 104), false, '84 -> 104 lands on the hundred boundary, tens 8 -> 10');
check(skipsHundred(74, 104), false, '74 -> 104 crosses fifty, preserves the four ones');
check(skipsHundred(90, 110), true, '90 -> 110 skips the hundred boundary, tens 9 -> 11');
check(skipsHundred(40, 70), false, '40 -> 70 crosses only the optional fifty');
check(skipsHundred(50, 100), false, '50 -> 100 lands on the hundred boundary');
check(skipsHundred(140, 160), false, '140 -> 160 crosses only the optional 150');
check(skipsHundred(150, 210), true, '150 -> 210 skips the hundred at 200');
check(crossesBoundary(6, 14, 20, 7, 1), false, '14+7 moving 6 lands the ten, crosses the source five');
check(crossesBoundary(20, 90, 110, 40, 20), true, 'a tens move of 20 skips the hundred on the destination');
check(crossesBoundary(100, 100, 200, 100, 0), false, 'a hundreds move of 100 never crosses');
check(crossesBoundary(30, 70, 100, 40, 10), false, '70+40 moving 30 forms the hundred without a fifty stop');

/* --- Named examples (addition) --- */
deep(aks({ left: 36, right: 7 }), [1, 2, 4], '36+7 offers MAKETEN 4 — crossing the source five is optional — but never 7 past 40');
ok(aks({ left: 36, right: 7 }).indexOf(7) === -1, '36+7 never offers 7 (to 43, past 40)');
deep(aks({ left: 36, right: 17 }), [1, 2, 4, 10], '36+17 offers 4 and the intact ten 10, but not 7 (to 43)');
deep(aks({ left: 7, right: 36 }), [1, 2, 4], '7+36 mirrors 36+7, with no intact ten in the source');
deep(aks({ left: 36, right: 36 }), [1, 4, 10, 30], '36+36 doubles FINISH is blocked (36 -> 72 skips mandatory tens)');
ok(A.selectMoves({ left: 36, right: 36 }).offered.every(function (m) { return m.kind !== 'FINISH'; }), '36+36 offers no FINISH');
check(A.selectMoves({ left: 36, right: 36 }).finishOnly, false, '36+36 finish is not offered');

/* --- Both operands (addition): completing the destination ten must
 * not skip the source ten. --- */
deep(aks({ left: 11, right: 11 }), [1, 10], '11+11 does not offer MAKETEN 9 (source 11 -> 2 skips 10); 1 and the intact ten remain');
deep(aks({ left: 31, right: 23 }), [1, 3, 10, 20], '31+23 does not offer MAKETEN 9 (source 23 -> 14 skips 20)');
deep(aks({ left: 17, right: 36 }), [1, 2, 4, 10], '17+36 offers MAKETEN 4 — crossing the source five at 15 is optional');

/* --- Named examples (subtraction) --- */
deep(sks({ left: 43, right: 7 }), [1, 2, 3], '43-7 offers L10 3 — crossing the right five is optional — but not 7 past 40');
ok(sks({ left: 43, right: 7 }).indexOf(7) === -1, '43-7 never offers 7');
deep(sks({ left: 43, right: 17 }), [1, 2, 3, 10], '43-17 offers 3 and the intact ten 10, but not 7');
deep(sks({ left: 46, right: 23 }), [1, 3, 10, 20], '46-23 doubles FINISH is blocked (46 -> 23 skips 30 and 40); R10 3 crosses only the optional five');
ok(S.selectMoves({ left: 46, right: 23 }).offered.every(function (m) { return m.kind !== 'FINISH'; }), '46-23 offers no FINISH');
check(S.selectMoves({ left: 46, right: 23 }).finishOnly, false, '46-23 finish is not offered');

/* --- Both operands (subtraction): landing the left on its ten must
 * not skip the right ten. --- */
deep(sks({ left: 12, right: 11 }), [1, 10], '12-11 does not offer L10 2 (right 11 -> 9 skips 10); 1 and the intact ten remain');
deep(sks({ left: 48, right: 13 }), [1, 3, 10], '48-13 does not offer L10 8 (right 13 -> 5 skips 10); R10 3 lands the right on 10');
deep(sks({ left: 45, right: 12 }), [1, 2, 10], '45-12 does not offer L10 5 (right 12 -> 7 skips 10)');
deep(sks({ left: 17, right: 11 }), [1, 10], '17-11 does not offer L10 7 (right 11 -> 4 skips 10)');
deep(sks({ left: 18, right: 11 }), [1, 10], '18-11 does not offer L10 8 (right 11 -> 3 skips 10)');

/* --- Finish blocked by a mandatory boundary, then legal --- */
deep(aks({ left: 38, right: 4 }), [1, 2], '38+4 does NOT offer FINISH (would land 42, past 40)');
check(A.selectMoves({ left: 38, right: 4 }).finishOnly, false, '38+4 finish is not offered');
ok(A.selectMoves({ left: 38, right: 4 }).offered.some(function (m) { return m.kind === 'MAKETEN' && m.k === 2; }), '38+4 still offers MAKETEN 2');
deep(aks({ left: 40, right: 2 }), [1, 2], 'after the boundary move, 40+2 offers FINISH');
check(A.selectMoves({ left: 40, right: 2 }).finishOnly, true, '40+2 finish is offered');
check(A.topMove({ left: 38, right: 4 }).k, 2, 'TOP at 38+4 plays the boundary move 2');
deep(sks({ left: 43, right: 4 }), [1, 3], '43-4 does NOT offer FINISH (would land 39, past 40)');
check(S.selectMoves({ left: 43, right: 4 }).finishOnly, false, '43-4 finish is not offered');
ok(S.selectMoves({ left: 43, right: 4 }).offered.some(function (m) { return m.kind === 'L10' && m.k === 3; }), '43-4 still offers L10 3');
deep(sks({ left: 40, right: 1 }), [1], 'after the boundary move, 40-1 offers FINISH (coinciding with 1)');
check(S.selectMoves({ left: 40, right: 1 }).finishOnly, true, '40-1 finish is offered');

/* --- Already-on-a-boundary states still progress; 1 always offered --- */
deep(aks({ left: 40, right: 3 }), [1, 3], '40+3 on the boundary offers FINISH 3');
deep(sks({ left: 40, right: 3 }), [1, 3], '40-3 on the boundary offers FINISH 3');
deep(aks({ left: 40, right: 17 }), [1, 2, 7, 10], '40+17 from a boundary offers the ones-to-ten 7 and the intact ten');
deep(sks({ left: 40, right: 17 }), [1, 2, 7, 10], '40-17 from a boundary offers R10 7, opening the left ten');
deep(aks({ left: 40, right: 6 }), [1, 5, 6], '40+6 offers the optional five 5 and legal finish 6');
deep(sks({ left: 40, right: 6 }), [1, 5, 6], '40-6 offers the optional five 5 and legal finish 6');
deep(aks({ left: 50, right: 50 }), [1, 5, 10, 50], '50+50 doubles FINISH 50 sits among the choices');
deep(aks({ left: 100, right: 100 }), [1, 5, 10, 100], '100+100 whole-hundred FINISH sits among the choices');
deep(sks({ left: 20, right: 10 }), [1, 5, 10], '20-10 offers [1,5,10]');
deep(sks({ left: 40, right: 20 }), [1, 5, 10, 20], '40-20 offers [1,5,10,20]');
deep(sks({ left: 30, right: 15 }), [1, 5, 10], '30-15 doubles FINISH is blocked (30 -> 15 skips 20)');
check(S.selectMoves({ left: 30, right: 15 }).finishOnly, false, '30-15 finish is not offered');
deep(aks({ left: 8, right: 8 }), [1, 2], '8+8 doubles FINISH is blocked (8 -> 16 skips 10)');
deep(sks({ left: 14, right: 7 }), [1, 2, 4], '14-7 doubles FINISH is blocked (14 -> 7 skips 10); L10 4 crosses only five');
deep(aks({ left: 20, right: 20 }), [1, 5, 10, 20], '20+20 offers the legal finish 20 among choices');
deep(aks({ left: 25, right: 25 }), [1, 5, 10, 20], '25+25 doubles FINISH is blocked (25 -> 50 skips 30, 40)');

/* --- Whole-ten and hundred moves still offered (spot checks) --- */
deep(aks({ left: 35, right: 45 }), [1, 5, 10, 30], '35+45 offers the intact ten and the fifty-crossing 30');
deep(aks({ left: 100, right: 87 }), [1, 7, 10, 80], '100+87 offers the intact ten and the fifty-crossing 80');
deep(aks({ left: 47, right: 26 }), [1, 3, 10, 20], '47+26 offers MAKETEN 3 across the optional five');
deep(sks({ left: 32, right: 27 }), [1, 2, 10, 20], '32-27 offers 2, the intact ten 10, and 20; 7 is prohibited');
deep(sks({ left: 845, right: 367 }), [1, 5, 10, 300], '845-367 offers HUND 300, preserved over the fifty-crossing 40');
deep(sks({ left: 838, right: 360 }), [1, 8, 10, 300], '838-360 offers L10 8 across the optional five, and HUND 300');

/* --- Hundred-boundary cases --- */
deep(aks({ left: 96, right: 96 }), [1, 4, 10], '96+96: FINISH blocked across mandatory tens; MAKETEN 4 forms the hundred');
deep(aks({ left: 95, right: 70 }), [1, 5, 10], '95+70: no half move; 5 forms the hundred, 10 lands 105');
deep(sks({ left: 196, right: 96 }), [1, 6, 10, 90], '196-96 offers L10 6 and the hundred-boundary 90');
deep(sks({ left: 200, right: 100 }), [1, 5, 10, 100], '200-100: whole-hundred FINISH among choices');
deep(sks({ left: 100, right: 99 }), [1, 9, 10, 90], '100-99 offers R10 9 and the fifty-crossing 90');
deep(sks({ left: 200, right: 199 }), [1, 9, 10, 100], '200-199 offers R10 9 and HUND 100');
deep(sks({ left: 300, right: 299 }), [1, 9, 10, 200], '300-299: same shape at the 300 boundary');
deep(sks({ left: 109, right: 19 }), [1, 4, 9, 10], '109-19 offers L10 9 across the optional five at 105');
deep(sks({ left: 209, right: 19 }), [1, 4, 9, 10], '209-19: same shape at the 200 boundary');
deep(sks({ left: 999, right: 999 }), [1, 9, 10, 900], '999-999 offers L10 9, the intact ten, and HUND 900');

/* --- Regression table: flexible behaviour --- */
deep(aks({ left: 13, right: 4 }), [1, 2, 4], '13+4 may finish with +4 (crossing 15 is optional)');
deep(sks({ left: 17, right: 4 }), [1, 2, 4], '17-4 may finish with -4 (crossing 15 is optional)');
deep(aks({ left: 23, right: 6 }), [1, 2, 6], '23+6 may move 2 or finish 6 (crossing five is optional)');
deep(aks({ left: 40, right: 30 }), [1, 5, 10, 30], '40+30 may finish 30 across the optional fifty');
deep(aks({ left: 90, right: 40 }), [1, 5, 10], '90+40 rejects +20 (skips the hundred); 10 lands on 100');
deep(sks({ left: 110, right: 40 }), [1, 5, 10], '110-40 rejects -20 (skips the hundred); 10 lands on 100');
deep(aks({ left: 80, right: 80 }), [1, 5, 10, 20], '80+80 doubles FINISH cannot skip the hundred; 20 lands on 100');
ok(A.selectMoves({ left: 80, right: 80 }).offered.every(function (m) { return m.kind !== 'FINISH'; }), '80+80 offers no FINISH');
deep(sks({ left: 160, right: 80 }), [1, 5, 10, 60], '160-80 doubles FINISH cannot skip the hundred; 60 lands on 100');
ok(S.selectMoves({ left: 160, right: 80 }).offered.every(function (m) { return m.kind !== 'FINISH'; }), '160-80 offers no FINISH');
ok(aks({ left: 94, right: 36 }).indexOf(10) !== -1, '94 -> 104 one-ten transition remains valid');
deep(sks({ left: 104, right: 14 }), [1, 4, 10], '104 -> 94 one-ten subtraction remains valid');
deep(aks({ left: 84, right: 36 }), [1, 6, 10, 20], '84 -> 104 hundred landing is offered, preserving the four ones');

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
       * the sum, and skips no mandatory boundary on either pile. */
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
          /* Crisp consequence: an interval of length 11 or more
           * always contains a multiple of 10 strictly inside, so no
           * offered ones-based move can have k >= 11. */
          ok(mv.k <= 9, 'offered ones-based k <= 9 at ' + a + '+' + b + ' (got ' + mv.k + ')');
        } else if (mv.k % 100 !== 0) {
          /* Same argument at the tens-component scale: no offered
           * tens-based move can have k >= 110. */
          ok(mv.k <= 90, 'offered tens-based k <= 90 at ' + a + '+' + b + ' (got ' + mv.k + ')');
        }
        if (mv.kind === 'FINISH') {
          ok(!crossesBoundary(mv.k, dest, dest + mv.k, source, source - mv.k),
            'FINISH ' + mv.k + ' at ' + a + '+' + b + ' skips no boundary at its own scale');
        }
      }
      /* Representative generation survives the cap: the smallest
       * legal ones-to-ten amount, the intact ten, and the smallest
       * legal tens-to-hundred amount are each offered (tiers 2-4
       * reserve their slots before optional landmarks fill). */
      var offeredKs = {};
      for (var q = 0; q < res.offered.length; q++) offeredKs[res.offered[q].k] = true;
      var onesTenKs = [dest % 10 === 0 ? 0 : 10 - (dest % 10), source % 10]
        .filter(function (k) { return k >= 1 && k <= source && !crossesBoundary(k, dest, dest + k, source, source - k); });
      if (onesTenKs.length) {
        ok(offeredKs[Math.min.apply(null, onesTenKs)],
          'ones-to-ten representative is offered at ' + a + '+' + b);
      }
      if (source >= 10) ok(offeredKs[10], 'intact ten is offered at ' + a + '+' + b);
      /* Nearest hundred amount per operand only: the smallest legal
       * one overall is the tier representative. */
      var nearestHundred = [];
      [1, -1].forEach(function (dir) {
        for (var k2 = 10; k2 <= 100; k2 += 10) {
          var landing = dir > 0 ? dest + k2 : source - k2;
          if (landing < 0) break;
          if (Math.floor(landing / 10) % 10 === 0) { nearestHundred.push(k2); break; }
        }
      });
      var legalHundred = nearestHundred.filter(function (k) {
        return k <= source && !crossesBoundary(k, dest, dest + k, source, source - k);
      });
      if (legalHundred.length) {
        ok(offeredKs[Math.min.apply(null, legalHundred)],
          'tens-to-hundred representative is offered at ' + a + '+' + b);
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
          ok(mv.k <= 9, 'offered ones-based k <= 9 at ' + a + '-' + b + ' (got ' + mv.k + ')');
        } else if (mv.k % 100 !== 0) {
          ok(mv.k <= 90, 'offered tens-based k <= 90 at ' + a + '-' + b + ' (got ' + mv.k + ')');
        }
        if (mv.kind === 'FINISH') {
          ok(!crossesBoundary(mv.k, a, a - mv.k, b, b - mv.k),
            'FINISH ' + mv.k + ' at ' + a + '-' + b + ' skips no boundary at its own scale');
        }
      }
      /* Representative generation survives the cap (same check as
       * addition; the whole hundreds component may take the fourth
       * slot ahead of the tens-to-hundred representative). */
      var offeredKsSub = {};
      for (var q2 = 0; q2 < res.offered.length; q2++) offeredKsSub[res.offered[q2].k] = true;
      var onesTenKsSub = [a % 10, b % 10]
        .filter(function (k) { return k >= 1 && k <= b && !crossesBoundary(k, a, a - k, b, b - k); });
      if (onesTenKsSub.length) {
        ok(offeredKsSub[Math.min.apply(null, onesTenKsSub)],
          'ones-to-ten representative is offered at ' + a + '-' + b);
      }
      if (b >= 10) ok(offeredKsSub[10], 'intact ten is offered at ' + a + '-' + b);
      if (b >= 100) {
        ok(offeredKsSub[100 * Math.floor(b / 100)],
          'whole hundreds component is offered at ' + a + '-' + b);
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
        ok(mv.k <= 9, 'offered ones-based k <= 9 at ' + a + '-' + b + ' (got ' + mv.k + ')');
      } else if (mv.k % 100 !== 0) {
        ok(mv.k <= 90, 'offered tens-based k <= 90 at ' + a + '-' + b + ' (got ' + mv.k + ')');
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

console.log(checks + ' flexible-boundary checks passed (' + addStates + ' addition states, ' + subStates +
  ' subtraction states, ' + topWalks + ' TOP walks, ' + bfsProblems + ' BFS path-termination problems).');
