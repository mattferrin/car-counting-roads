'use strict';
/* Randomized inverse pairs: the pair is drawn from a fit pool,
 * not hard-coded to 10 + 3 / 13 − 3.
 *
 * The demonstration shows one whole ten and the ones part that
 * makes the total, so the pool is the ones parts 2–3 whose ten,
 * ones part and total all lie in the parent's configured range
 * (the same range-fit + defer-if-no-fit rule as Power of Ten).
 * The ones part stops at 3 — the legibility cap in
 * quest-range.js: the inverse board's counting line has four
 * designed columns and one row, so a full move of the ones part
 * renders exactly up to ones = 3 (four endpoints, total 13) and
 * compresses illegibly beyond it; pairs above the cap are never
 * served.
 * This suite pins the pool oracle over ranges, the seeded draw
 * distribution, answer-level anti-repeat with its single-member
 * fallback, and the progression's scheduling: a fit pair commits
 * with its drawn numbers, stage 2 mirrors stage 1, a range with
 * no fit pair defers without consuming the slot, and a committed
 * pair is honoured across reload and settings changes.
 * Run: NODE_PATH=<jsdom> node inverse-variety.test.cjs */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');
const QR = require('./quest-range.js');
const ledger = require('./pattern-victories.js');
const { create } = require('./quest-progression.js');

function lcg(seed) {
  let state = seed >>> 0;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

/* ---- the fit pool: pinned table + exhaustive cross-check ---- */
{
  const table = [
    [{ lower: 0, upper: 5 }, []],
    [{ lower: 0, upper: 10 }, []],
    [{ lower: 0, upper: 11 }, []],
    [{ lower: 0, upper: 12 }, [2]],
    [{ lower: 0, upper: 13 }, [2, 3]],
    [{ lower: 0, upper: 20 }, [2, 3]],
    [{ lower: 2, upper: 20 }, [2, 3]],
    [{ lower: 3, upper: 20 }, [3]],
    [{ lower: 3, upper: 13 }, [3]],
    [{ lower: 9, upper: 19 }, []],
    [{ lower: 4, upper: 20 }, []],
    [{ lower: 2, upper: 12 }, [2]],
    [{ lower: 10, upper: 50 }, []],
    [{ lower: 20, upper: 50 }, []],
    [{ lower: 13, upper: 13 }, []],
    [{ lower: 12, upper: 12 }, []],
    [{ lower: 0, upper: 100 }, [2, 3]]
  ];
  for (const [range, expected] of table) {
    assert.deepEqual(QR.inversePool(range), expected,
      `pool ${range.lower}-${range.upper}`);
  }
  /* Exhaustive: every range with bounds in 0..25, the pool is
   * exactly the ones parts 2–3 (the legibility cap) with 10,
   * ones and 10 + ones all inside the range — no thresholds, no
   * surprises. */
  for (let lower = 0; lower <= 25; lower++) {
    for (let upper = lower; upper <= 25; upper++) {
      const expected = [];
      for (let ones = 2; ones <= 3; ones++) {
        if (10 >= lower && 10 <= upper && ones >= lower && ones <= upper &&
            10 + ones >= lower && 10 + ones <= upper) expected.push(ones);
      }
      assert.deepEqual(QR.inversePool({ lower, upper }), expected,
        `exhaustive pool ${lower}-${upper}`);
    }
  }
  /* The cap itself, swept over every range in the configured
   * domain: no pool ever offers a ones part above 3, and no
   * drawn pair ever carries a number above 13 — while ranges
   * that fit under the cap still serve (0–20 and 2–20 above). */
  for (let lower = 0; lower <= 100; lower++) {
    for (let upper = lower; upper <= 100; upper++) {
      for (const ones of QR.inversePool({ lower, upper })) {
        assert.ok(ones <= 3 && 10 + ones <= 13,
          `cap holds for pool ${lower}-${upper}: ones ${ones}`);
      }
    }
  }
  const capRand = lcg(7);
  for (let i = 0; i < 2000; i++) {
    const pair = QR.inversePair({ lower: 0, upper: 100 }, null, capRand);
    assert.ok(pair && pair.ones <= 3 && pair.total <= 13,
      'drawn pair never exceeds the cap');
  }
}

/* ---- the draw: uniform, anti-repeat, fallback, defer ---- */
{
  const range = { lower: 0, upper: 20 };
  const rand = lcg(99);
  const counts = new Map();
  const draws = 8000;
  for (let i = 0; i < draws; i++) {
    const pair = QR.inversePair(range, null, rand);
    assert.equal(pair.ten, 10);
    assert.equal(pair.total, 10 + pair.ones);
    counts.set(pair.ones, (counts.get(pair.ones) || 0) + 1);
  }
  assert.equal(counts.size, 2, 'every fit ones part is drawn');
  for (const [ones, count] of counts) {
    const share = count / draws;
    assert.ok(share > 0.44 && share < 0.56,
      `ones ${ones} share ${(share * 100).toFixed(1)}% ≈ 50%`);
  }
  /* Anti-repeat: with a previous ones part and a pool offering
   * alternatives, the next pair never repeats it. */
  for (let previous = 2; previous <= 9; previous++) {
    const r = lcg(previous * 31 + 5);
    for (let i = 0; i < 500; i++) {
      assert.notEqual(QR.inversePair(range, previous, r).ones, previous,
        `no back-to-back repeat of ${previous}`);
    }
  }
  /* Single-member pool: the member is offered even when it is
   * also the previous pair — anti-repeat never strands a pair. */
  const single = lcg(4);
  for (let i = 0; i < 50; i++) {
    assert.equal(QR.inversePair({ lower: 0, upper: 12 }, 2, single).ones, 2);
  }
  /* Empty pools defer: null, never a forced out-of-range pair. */
  for (const empty of [{ lower: 0, upper: 5 }, { lower: 0, upper: 10 },
      { lower: 0, upper: 11 }, { lower: 10, upper: 50 },
      { lower: 20, upper: 50 }, { lower: 13, upper: 13 }]) {
    assert.equal(QR.inversePair(empty, null, lcg(1)), null,
      `defer at ${empty.lower}-${empty.upper}`);
  }
}

/* ---- shared draw primitives ---- */
{
  assert.equal(QR.drawUniform([], lcg(1)), null);
  assert.equal(QR.drawByKey([], x => x, lcg(1)), null);
  const items = [{ k: 'a', v: 1 }, { k: 'a', v: 2 }, { k: 'b', v: 3 }];
  const rand = lcg(3);
  const keys = new Map();
  for (let i = 0; i < 4000; i++) {
    const picked = QR.drawByKey(items, x => x.k, rand);
    keys.set(picked.k, (keys.get(picked.k) || 0) + 1);
  }
  /* By-key draw: 'a' and 'b' are equally likely even though 'a'
   * has twice the items — the anti-dominance property. */
  assert.ok(Math.abs(keys.get('a') - keys.get('b')) < 300,
    'drawByKey balances keys, not items');
  assert.deepEqual(QR.avoidKey([1, 2, 3], x => x, 2), [1, 3]);
  assert.deepEqual(QR.avoidKey([2], x => x, 2), [2],
    'avoidKey falls back when filtering would empty the pool');
  assert.deepEqual(QR.avoidKey([1, 2], x => x, null), [1, 2]);
}

/* ---- progression integration ---- */
function fixture(range, options = {}) {
  let saved = null;
  const rand = lcg(options.seed || 17);
  function reload() {
    return create({ ledger, initial: saved || { dueIn: 1000 },
      operation: 'addition',
      /* This suite isolates inverse variety; the Super rotation
       * (independent answers on) is covered by the progression
       * suite, so it is switched off here. */
      mentalAnswer: () => false,
      stampFor: () => 'star', gentle: false,
      inverseRange: () => range,
      planInverse: options.planInverse === undefined
        ? (r, previous, rd) => QR.inversePair(r, previous, rd)
        : options.planInverse,
      enabledOperations: () => ['addition', 'cancellation'],
      rand,
      planPower: () => null, planTransfer: () => null,
      patternOptions: () => ({ alphabet: null, rand }),
      load: () => saved, save: state => { saved = structuredClone(state); },
      storageAvailable: true });
  }
  const outcome = problem => ({ ...problem, remaining: 0,
    answer: problem.operation === 'addition' ? problem.a + problem.b
      : problem.a - problem.b });
  function playNext(model) {
    const journey = model.journey();
    const exercise = journey.active
      ? model.start({ ...journey.active, resume: true })
      : model.start({ kind: 'ordinary', operation: 'addition', a: 8, b: 1 });
    const win = model.complete(exercise.id, outcome(exercise));
    model.settle(win.id, 'presented');
    return exercise;
  }
  function playTo(model, target) {
    let guard = 0;
    while (model.snapshot().wins < target && guard++ < 100) playNext(model);
    assert.equal(model.snapshot().wins, target);
  }
  return { reload, playTo, playNext };
}

{
  /* A fit pair commits with drawn numbers; stage 2 mirrors it;
   * the next pair does not repeat the ones part. */
  const f = fixture({ lower: 0, upper: 20 }, { seed: 23 });
  const model = f.reload();
  f.playTo(model, 6);
  const first = model.journey().active;
  assert.equal(first.inverse, 1, 'pair scheduled at win 6');
  assert.ok(first.b >= 2 && first.b <= 9, 'ones part drawn from the pool');
  assert.equal(first.a, first.operation === 'addition' ? 10 : 10 + first.b,
    'stage 1 numbers match the drawn pair');
  assert.equal(model.snapshot().inverseOnes, first.b, 'pair recorded for anti-repeat');
  assert.equal(model.snapshot().inversePairs, 1);
  /* Committed pair honoured across a reload — and across a
   * settings change that would no longer offer it. */
  const resumed = f.reload();
  assert.deepEqual(
    { a: resumed.journey().active.a, b: resumed.journey().active.b,
      inverse: resumed.journey().active.inverse },
    { a: first.a, b: first.b, inverse: 1 }, 'pair honoured across reload');
  const stage1 = f.playNext(resumed);
  const second = resumed.journey().active;
  assert.equal(second.inverse, 2, 'stage 2 follows stage 1');
  assert.equal(second.b, stage1.b, 'stage 2 keeps the ones part');
  assert.equal(second.a, stage1.operation === 'addition'
    ? stage1.a + stage1.b : stage1.a - stage1.b,
    'stage 2 starts from stage 1’s result');
  assert.notEqual(second.operation, stage1.operation, 'stage 2 flips operation');
  f.playNext(resumed);
  f.playTo(resumed, 16);
  const nextPair = resumed.journey().active;
  assert.equal(nextPair.inverse, 1, 'second pair at win 16');
  assert.notEqual(nextPair.b, first.b,
    'second pair does not repeat the first pair’s ones part');
  assert.equal(resumed.snapshot().inversePairs, 2);
}
{
  /* No fit pair in range: the slot stays ordinary, nothing is
   * consumed, and play continues past the slot. */
  const f = fixture({ lower: 0, upper: 10 }, { seed: 5 });
  const model = f.reload();
  f.playTo(model, 15);
  assert.equal(model.snapshot().inversePairs, 0, 'deferred pairs consume nothing');
  assert.equal(model.journey().active, null, 'no pair forced out of range');
}
{
  /* Single-member pool: pairs still schedule, with that member,
   * pair after pair (the anti-repeat fallback). */
  const f = fixture({ lower: 0, upper: 12 }, { seed: 8 });
  const model = f.reload();
  f.playTo(model, 6);
  assert.equal(model.journey().active.b, 2, 'only fit ones part drawn');
  f.playNext(model); f.playNext(model);
  f.playTo(model, 16);
  assert.equal(model.journey().active.inverse, 1);
  assert.equal(model.journey().active.b, 2, 'fallback repeats the sole member');
  assert.equal(model.snapshot().inversePairs, 2);
}
{
  /* No planner supplied: no hidden hard-coded pair — the slot
   * defers rather than falling back to fixed numbers. */
  const f = fixture({ lower: 0, upper: 20 }, { seed: 3, planInverse: null });
  const model = f.reload();
  f.playTo(model, 6);
  assert.equal(model.snapshot().inversePairs, 0);
  assert.equal(model.journey().active, null);
}

/* ---- InverseQuest wiring (pool / choosePair / inRange) ---- */
{
  const { window } = new JSDOM(
    readFileSync('addition-quest.html', 'utf8'),
    { url: 'https://mathachoo.com/test/addition-quest.html', runScripts: 'outside-only' });
  window.QuestGeometry = require('./quest-geometry.js');
  window.QuestRange = QR;
  window.CountingPlan = require('./counting-plan.js');
  window.CountingPresentation = require('./counting-presentation.js');
  window.QuestProfiles = require('./profiles.js');
  window.eval(readFileSync('inverse-quest.js', 'utf8'));
  const IQ = window.InverseQuest;
  assert.deepEqual(IQ.pool({ lower: 0, upper: 20 }), [2, 3]);
  assert.equal(IQ.inRange({ lower: 0, upper: 11 }), false);
  assert.equal(IQ.inRange({ lower: 0, upper: 12 }), true);
  assert.equal(IQ.inRange({ lower: 10, upper: 50 }), false);
  const drawn = IQ.choosePair({ lower: 0, upper: 20 }, 3, lcg(2));
  assert.notEqual(drawn.ones, 3, 'choosePair honours anti-repeat');
  assert.equal(drawn.total, 10 + drawn.ones);
  assert.equal(IQ.choosePair({ lower: 0, upper: 10 }, null, lcg(2)), null,
    'choosePair defers on an empty pool');
  window.close();
}

console.log('Inverse variety: fit pool, draw, anti-repeat, deferral and scheduling verified.');
