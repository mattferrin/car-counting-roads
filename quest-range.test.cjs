'use strict';
/* The range contract as a property of the ONE legal-problem
 * definition in quest-range.js: operands in [max(1, lower),
 * upper], subtraction first >= second, and the answer never
 * above upper — with NO answer lower bound (the minimum bounds
 * the starting numbers only). The contract itself holds by
 * construction (every draw enumerates this set); this suite is
 * the safety net that proves the enumeration, the predicate,
 * the draws, and the Power crossing pool all agree with a
 * brute-force statement of the rule, for every range.
 * Run: node quest-range.test.cjs */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const QR = require('./quest-range.js');

/* The contract, stated independently of the implementation. */
function bruteLegal(operation, a, b, range) {
  const first = Math.max(1, range.lower);
  if (!Number.isInteger(a) || !Number.isInteger(b)) return false;
  if (a < first || a > range.upper || b < first || b > range.upper) return false;
  if (operation === 'cancellation' && a < b) return false;
  const answer = operation === 'addition' ? a + b : a - b;
  return answer <= range.upper;
}

test('pins: the maximum binds the answer, the minimum never does', () => {
  assert.equal(QR.resultOf('addition', 8, 5), 13);
  assert.equal(QR.isLegalOrdinary('addition', 8, 5, { lower: 0, upper: 10 }), false,
    '8+5 is illegal at maximum 10 even though both operands fit');
  assert.equal(QR.isLegalOrdinary('addition', 8, 5, { lower: 0, upper: 13 }), true);
  assert.equal(QR.resultOf('cancellation', 15, 12), 3);
  assert.equal(QR.isLegalOrdinary('cancellation', 15, 12, { lower: 10, upper: 20 }), true,
    '15-12=3 is legal at 10-20: a small result from large operands');
  assert.equal(QR.isLegalOrdinary('cancellation', 15, 12, { lower: 0, upper: 11 }), false,
    'an operand above the maximum is still illegal');
  assert.equal(QR.isLegalOrdinary('addition', 1, 1, { lower: 0, upper: 1 }), false,
    'the smallest addition problem needs maximum >= 2');
  assert.equal(QR.canFormProblem('addition', { lower: 0, upper: 1 }), false);
  assert.equal(QR.canFormProblem('addition', { lower: 0, upper: 2 }), true);
  assert.equal(QR.canFormProblem('cancellation', { lower: 5, upper: 5 }), true);
});

test('exhaustive: enumeration and predicate agree with brute force in every range', () => {
  for (let lower = 0; lower <= 100; lower++) {
    for (let upper = lower; upper <= 100; upper++) {
      const range = { lower, upper };
      const first = Math.max(1, lower);
      for (const operation of QR.OPERATIONS) {
        const pool = QR.legalProblems(operation, range);
        const keys = new Set(pool.map((p) => p.a + ',' + p.b));
        assert.equal(keys.size, pool.length, `${operation} ${lower}-${upper}: no duplicates`);
        let oracleCount = 0;
        for (let a = first; a <= upper; a++) {
          for (let b = first; b <= upper; b++) {
            const legal = bruteLegal(operation, a, b, range);
            assert.equal(QR.isLegalOrdinary(operation, a, b, range), legal,
              `${operation} ${a},${b} in ${lower}-${upper}: predicate agrees`);
            if (legal) {
              oracleCount++;
              assert.ok(keys.has(a + ',' + b),
                `${operation} ${a},${b} in ${lower}-${upper}: enumerated`);
            }
          }
        }
        assert.equal(pool.length, oracleCount, `${operation} ${lower}-${upper}: exact count`);
        for (const p of pool) {
          assert.ok(p.a >= first && p.a <= upper && p.b >= first && p.b <= upper,
            `${operation} ${lower}-${upper}: operands in range`);
          assert.ok(QR.resultOf(operation, p.a, p.b) <= upper,
            `${operation} ${lower}-${upper}: answer <= maximum`);
        }
        assert.equal(QR.canFormProblem(operation, range), oracleCount > 0,
          `${operation} ${lower}-${upper}: feasibility`);
        assert.equal(oracleCount > 0,
          operation === 'addition' ? 2 * first <= upper : upper >= first,
          `${operation} ${lower}-${upper}: feasibility closed form`);
      }
    }
  }
});

test('draws never leave the legal set (swept where pools are exercised)', () => {
  let tick = 0;
  const rand = () => { tick = (tick + 0.137) % 1; return tick; };
  const boundary = new Set([0, 1, 2, 5, 9, 10, 19, 20, 37, 50, 90, 99, 100]);
  for (let lower = 0; lower <= 100; lower++) {
    for (let upper = lower; upper <= 100; upper++) {
      if (!(upper <= 40 || upper - lower <= 3 ||
          (boundary.has(lower) && boundary.has(upper)))) continue;
      const range = { lower, upper };
      for (const operation of QR.OPERATIONS) {
        const feasible = QR.canFormProblem(operation, range);
        for (let i = 0; i < 3; i++) {
          for (const options of [{ rand }, { rand, gentle: true }]) {
            const p = QR.ordinaryProblem(operation, range, options);
            if (!feasible) assert.equal(p, null,
              `${operation} ${lower}-${upper}: infeasible draws defer`);
            else assert.ok(p && QR.isLegalOrdinary(operation, p.a, p.b, range),
              `${operation} ${lower}-${upper}: drawn problem legal`);
          }
        }
        for (const stamp of ['star', 'regroup', 'chest']) {
          const p = QR.planCategoryProblem(operation, range, stamp, { rand });
          if (p) assert.ok(QR.isLegalOrdinary(operation, p.a, p.b, range),
            `${operation} ${lower}-${upper} ${stamp}: planned problem legal`);
          if (stamp === 'chest') assert.equal(!!p, feasible,
            `${operation} ${lower}-${upper}: chest attainable iff a problem exists`);
        }
      }
    }
  }
});

test('exhaustive: illustrative problems are drawn from the legal pool or are the 0 shape', () => {
  for (let lower = 0; lower <= 100; lower++) {
    for (let upper = lower; upper <= 100; upper++) {
      const range = { lower, upper };
      for (const operation of QR.OPERATIONS) {
        const pool = QR.legalProblems(operation, range);
        const example = QR.illustrativeProblems(range, [operation])[0];
        if (upper >= 1 && pool.length) {
          const middle = pool[Math.floor(pool.length / 2)];
          assert.deepEqual([example.a, example.b], [middle.a, middle.b],
            `${operation} ${lower}-${upper}: example is the pool's middle problem`);
          assert.ok(QR.isLegalOrdinary(operation, example.a, example.b, range));
        } else {
          assert.deepEqual([example.a, example.b], [0, 0],
            `${operation} ${lower}-${upper}: no legal problem, no invented example`);
        }
      }
    }
  }
});

test('exhaustive: every Power crossing spec inherits the contract', () => {
  const sandbox = { window: { location: { pathname: '/test/', search: '' },
    addEventListener() {}, sessionStorage: { getItem: () => null, setItem() {} },
    QuestRange: QR }, console, URLSearchParams, setTimeout, Promise };
  sandbox.window.window = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('power-of-ten.js', 'utf8'), sandbox);
  const P = sandbox.window.PowerOfTen;
  for (let lower = 0; lower <= 100; lower++) {
    for (let upper = lower; upper <= 100; upper++) {
      const range = { lower, upper };
      const first = Math.max(1, lower);
      for (const operation of QR.OPERATIONS) {
        for (const spec of P.crossingProblems(operation, range)) {
          assert.ok(spec.base >= first && spec.base <= upper &&
            spec.operand >= first && spec.operand <= upper,
            `${operation} ${lower}-${upper}: lesson operands in range`);
          assert.equal(spec.answer, QR.resultOf(operation, spec.base, spec.operand),
            `${operation} ${lower}-${upper}: spec answer is the shared resultOf`);
          assert.ok(spec.answer <= upper,
            `${operation} ${lower}-${upper}: lesson answer <= maximum`);
        }
      }
    }
  }
  // The split parts carry no bounds of their own: at 5-15 a
  // lesson whose distance (part of an in-range operand) falls
  // below the minimum still serves — the minimum governs
  // starting numbers, not the parts an operand is split into.
  const pool = P.crossingProblems('addition', { lower: 5, upper: 15 });
  assert.ok(pool.some((s) => s.distance < 5 && s.answer <= 15),
    'split parts are not range-filtered');
  // Addition crossing answers start at 11, so a maximum of 10
  // defers every addition lesson while subtraction still offers
  // at 0-11 — the asymmetry, pinned.
  assert.equal(P.crossingProblems('addition', { lower: 0, upper: 10 }).length, 0);
  assert.ok(P.crossingProblems('cancellation', { lower: 0, upper: 11 }).length >= 2);
});

test('inverse pair: stage operands in range, total bounded by the maximum', () => {
  for (let lower = 0; lower <= 100; lower++) {
    for (let upper = lower; upper <= 100; upper++) {
      const range = { lower, upper };
      for (const ones of QR.inversePool(range)) {
        assert.ok(ones >= lower && ones <= upper, 'ones part is a starting operand');
        assert.ok(10 >= lower && 10 <= upper, 'the ten is a starting operand');
        assert.ok(10 + ones <= upper, 'the total is an answer: bounded by the maximum');
      }
      const pair = QR.inversePair(range, null, () => 0.5);
      if (pair) {
        assert.ok(pair.ones >= lower && pair.ten >= lower && pair.total <= upper,
          `${lower}-${upper}: drawn pair obeys the contract`);
      }
    }
  }
});
