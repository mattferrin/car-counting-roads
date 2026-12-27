/* Regrouping / zero-as-placeholder — engine-level tests.
 * Run:  node regrouping.test.cjs
 * Covers the P1 engine surface: tensAndZeroOnes names a multiple of
 * 10 with its zero ones explicit (and refuses anything else), and
 * randomProblem's targeted objectives actually occur — make-ten,
 * regroup, exact-ten and no-regroup for addition; cross-ten,
 * exact-ten and no-regroup for subtraction — by bounded rejection
 * sampling that always terminates in range, falling back to an
 * unguided draw instead of looping forever. A deterministic LCG
 * stands in for Math.random so the hit rates are reproducible. */
'use strict';
const assert = require('node:assert/strict');
const A = require('./addition-engine.js');
const C = require('./cancellation-engine.js');

function lcg(seed) {
  let s = seed >>> 0;
  return function () {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return s / 4294967296;
  };
}

let checks = 0;
function check(cond, msg) { checks++; assert(cond, msg); }

// --- tensAndZeroOnes -------------------------------------------------
check(A.tensAndZeroOnes(40) === '40 is 4 tens, 0 ones', '40 names 4 tens, 0 ones');
check(A.tensAndZeroOnes(10) === '10 is 1 ten, 0 ones', '10 names 1 ten, 0 ones');
check(A.tensAndZeroOnes(100) === '100 is 1 hundred, 0 tens, 0 ones', '100 names hundred, 0 tens, 0 ones');
check(C.tensAndZeroOnes(200) === '200 is 2 hundreds, 0 tens, 0 ones', '200 names 2 hundreds');
check(C.tensAndZeroOnes(40) === '40 is 4 tens, 0 ones', 'subtraction shares the wording');
for (const bad of [41, 7, -10, 7.5, '40', null]) {
  assert.throws(() => A.tensAndZeroOnes(bad), 'tensAndZeroOnes refuses ' + String(bad));
  checks++;
}

// --- objectives occur, in range, and terminate -----------------------
const ADD_TESTS = {
  'make-ten': (a, b) => (a % 10) + (b % 10) === 10,
  regroup: (a, b) => (a % 10) + (b % 10) > 10,
  'exact-ten': (a, b) => (a + b) % 10 === 0,
  'no-regroup': (a, b) => (a % 10) + (b % 10) < 10
};
const SUB_TESTS = {
  'cross-ten': (a, b) => (b % 10) > (a % 10),
  'exact-ten': (a, b) => (a - b) % 10 === 0,
  'no-regroup': (a, b) => (b % 10) <= (a % 10)
};

for (const range of [{lower:2,upper:20},{lower:10,upper:50},{lower:20,upper:100}]) {
  const level = range.lower + '-' + range.upper;
  for (const [objective, test] of Object.entries(ADD_TESTS)) {
    const rand = lcg(1234 + level.length + objective.length);
    let hits = 0;
    const N = 200;
    for (let i = 0; i < N; i++) {
      const p = A.randomProblem(range, rand, objective);
      const cfg = { minA: range.lower, maxA: range.upper };
      check(p.a >= cfg.minA && p.a <= cfg.maxA && p.b >= cfg.minA && p.b <= cfg.maxA,
        `addition ${level}/${objective} draw stays in range: ${p.a}+${p.b}`);
      if (test(p.a, p.b)) hits++;
    }
    check(hits > N / 2, `addition ${level}/${objective} occurs often (${hits}/${N})`);
  }
  for (const [objective, test] of Object.entries(SUB_TESTS)) {
    const rand = lcg(987 + level.length + objective.length);
    let hits = 0;
    const N = 200;
    for (let i = 0; i < N; i++) {
      const p = C.randomProblem(range, rand, objective);
      const cfg = { minA: range.lower, maxA: range.upper };
      check(p.a >= cfg.minA && p.a <= cfg.maxA && p.b >= cfg.minA && p.b <= cfg.maxA && p.b <= p.a,
        `subtraction ${level}/${objective} draw stays in range: ${p.a}-${p.b}`);
      if (test(p.a, p.b)) hits++;
    }
    check(hits > N / 2, `subtraction ${level}/${objective} occurs often (${hits}/${N})`);
  }
}

// --- bounded fallback: a rand that can never match still returns -----
{
  const never = () => 0;
  // 2-4 (not 2-2): 2+2 is the only complete problem the range can
  // form under the answer bound, and it is no make-ten — the
  // unattainable objective must fall back to exactly it.
  const p = A.randomProblem({lower:2,upper:4}, never, 'make-ten');
  check(p.a === 2 && p.b === 2, 'unattainable addition objective falls back legally: ' + p.a + '+' + p.b);
  const q = C.randomProblem({lower:2,upper:2}, never, 'cross-ten');
  check(q.a === 2 && q.b === 2, 'unattainable subtraction objective falls back legally: ' + q.a + '-' + q.b);
}

// --- unknown objective / no objective draw unguided ------------------
{
  const p = A.randomProblem({lower:10,upper:50}, lcg(7), 'not-an-objective');
  check(Number.isInteger(p.a) && Number.isInteger(p.b), 'unknown addition objective draws unguided');
  const q = C.randomProblem({lower:10,upper:50}, lcg(7), 'not-an-objective');
  check(q.b >= 1 && q.b <= q.a, 'unknown subtraction objective draws unguided');
  const r = A.randomProblem({lower:2,upper:20});
  check(r.a >= 2 && r.a <= 20, 'no-objective call keeps the old signature');
}

console.log(`regrouping.test.cjs: ${checks} checks passed`);
