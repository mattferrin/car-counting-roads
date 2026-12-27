'use strict';
/* Power of Ten respects the parent's configured range: the
 * crossing subset of quest-range.js's one legal enumeration
 * (operands in range, answer never above the maximum — the
 * minimum never bounds an answer), lesson + distinct follow-up
 * committed as a pair, deferral without consuming credit when
 * the range cannot form both, committed work honoured across
 * settings changes and reloads.
 * Run: NODE_PATH=<jsdom> node power-range.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM, VirtualConsole } = require('jsdom');
const PV = require('./pattern-victories.js');
const { create } = require('./quest-progression.js');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');
let activeVt = null;

const sandbox = { window: { location: { pathname: '/test/', search: '' },
  addEventListener() {}, sessionStorage: { getItem: () => null, setItem() {} },
  QuestRange: require('./quest-range.js') },
  console, URLSearchParams, setTimeout, Promise };
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('power-of-ten.js', 'utf8'), sandbox);
const P = sandbox.window.PowerOfTen;

function lcg(seed) {
  let state = seed >>> 0;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
const keyOf = (op, p) => {
  const spec = P.plan(op, p.a, p.b);
  return spec ? spec.base + ',' + spec.operand : null;
};
function assertPair(op, pair, range, label) {
  assert(pair, label + ': pair offered');
  for (const [name, p] of [['lesson', pair.problem], ['follow-up', pair.transfer]]) {
    assert(p.a >= range.lower && p.a <= range.upper &&
      p.b >= range.lower && p.b <= range.upper,
      `${label}: ${name} ${p.a},${p.b} inside ${range.lower}-${range.upper}`);
    const answer = op === 'addition' ? p.a + p.b : p.a - p.b;
    assert(answer <= range.upper,
      `${label}: ${name} answer ${answer} <= maximum ${range.upper}`);
    if (op === 'cancellation') assert(p.a >= p.b, label + ': subtraction bounds');
    assert(P.plan(op, p.a, p.b), `${label}: ${name} crosses a ten`);
  }
  assert.notEqual(keyOf(op, pair.problem), keyOf(op, pair.transfer),
    label + ': follow-up distinct (never the lesson or its swap)');
}

// ---- feasibility boundaries, both operations ----
{
  // Recomputed by enumeration under the corrected contract
  // (answer <= maximum): crossing answers start at 11, so
  // addition now defers at 0-6 and 0-10 where it once offered
  // out-of-range answers; 9-19 is the asymmetric pair — addition
  // defers (its only crossing pool member stands alone) while
  // subtraction offers, because small results from large
  // operands are legal.
  const matrix = [
    // [lower, upper, addition offered, subtraction offered]
    [0, 5, false, false],
    [0, 6, false, false],
    [0, 10, false, false],
    [0, 11, true, true],
    [0, 20, true, true],
    [11, 20, false, false],
    [20, 50, false, false],
    [50, 100, false, false],
    [6, 6, false, false],
    [7, 7, false, false],
    [17, 17, false, false],
    [2, 20, true, true],
    [0, 100, true, true],
    [9, 9, false, false],
    [5, 6, false, false],
    [10, 50, false, false],
    [11, 11, false, false],
    [20, 20, false, false],
    [9, 19, false, true],
    [8, 17, true, true],
    [5, 11, false, true],
  ];
  for (const [lower, upper, addOffer, subOffer] of matrix) {
    const range = { lower, upper };
    for (const [op, offered] of [['addition', addOffer], ['cancellation', subOffer]]) {
      const pool = P.crossingProblems(op, range);
      assert.equal(pool.length >= 2, offered,
        `${op} ${lower}-${upper}: pool ${pool.length}`);
      const pair = P.powerPair(op, { a: 0, b: 0 }, range, { rand: lcg(7) });
      assert.equal(!!pair, offered, `${op} ${lower}-${upper} offered=${offered}`);
      if (pair) assertPair(op, pair, range, `${op} ${lower}-${upper}`);
      assert.equal(P.freshProblem(op, { a: 0, b: 0 }, range, { rand: lcg(7) }) === null,
        !offered, `${op} ${lower}-${upper} freshProblem agrees`);
    }
  }
  // The narrowest feasible addition pool has exactly two shapes:
  // at 8-17 only 8+8 and 9+8 cross a ten with the answer in range.
  const narrow = P.powerPair('addition', { a: 3, b: 2 },
    { lower: 8, upper: 17 }, { rand: lcg(1) });
  assert.deepEqual([keyOf('addition', narrow.problem),
    keyOf('addition', narrow.transfer)].sort(), ['8,8', '9,8'],
    '8-17 addition pair is 8+8 with 9+8');
  // Pool of two with the previous problem inside it: the other
  // problem is the lesson, the previous is the only follow-up.
  const forced = P.powerPair('addition', { a: 8, b: 8 },
    { lower: 8, upper: 17 }, { rand: lcg(3) });
  assert.equal(keyOf('addition', forced.problem), '9,8');
  assert.equal(keyOf('addition', forced.transfer), '8,8');
  // No arbitrary later-ten threshold: 0-30 mixes tiers ~60/40.
  // The hundred anchor itself is unreachable under the answer
  // bound (crossing it needs an answer above 100), so 0-100
  // enumeration tops out at anchor 90 / answer 98 — and no spec
  // anywhere in it exceeds the maximum.
  assert(P.crossingProblems('addition', { lower: 0, upper: 100 })
    .some((spec) => spec.anchor === 90), 'anchor 90 enumerated');
  assert(P.crossingProblems('addition', { lower: 0, upper: 100 })
    .every((spec) => spec.answer <= 100), 'no 0-100 spec answer exceeds 100');
  {
    const rand = lcg(99);
    let first = 0;
    const draws = 2000;
    for (let i = 0; i < draws; i++) {
      const pair = P.powerPair('addition', { a: 0, b: 0 },
        { lower: 0, upper: 30 }, { rand });
      if (P.plan('addition', pair.problem.a, pair.problem.b).anchor === 10) first++;
    }
    const share = first / draws;
    assert(share > 0.54 && share < 0.66, '0-30 first-ten share ~60%: ' + share);
  }
  // Equal bounds: no complete crossing problem exists at 7-7
  // (7+7 already answers past the maximum), so nothing is offered.
  assert.equal(P.crossingProblems('addition', { lower: 7, upper: 7 }).length, 0);
  assert.equal(P.powerPair('addition', { a: 0, b: 0 }, { lower: 7, upper: 7 }), null);
}

// ---- pair properties over many draws and ranges ----
{
  const ranges = [{ lower: 0, upper: 11 },
    { lower: 2, upper: 20 }, { lower: 0, upper: 20 },
    { lower: 5, upper: 15 }, { lower: 0, upper: 100 }];
  for (const range of ranges) {
    for (const op of ['addition', 'cancellation']) {
      assert(P.crossingProblems(op, range).length >= 2,
        `${op} ${range.lower}-${range.upper} feasible for property draws`);
      const rand = lcg(range.upper * 31 + (op === 'addition' ? 3 : 5));
      let sameNeed = 0;
      const draws = 300;
      for (let i = 0; i < draws; i++) {
        const pair = P.powerPair(op, { a: 0, b: 0 }, range, { rand });
        assertPair(op, pair, range, `${op} ${range.lower}-${range.upper}`);
        if (P.plan(op, pair.problem.a, pair.problem.b).distance ===
            P.plan(op, pair.transfer.a, pair.transfer.b).distance) sameNeed++;
      }
      if (range.upper >= 20) {
        assert(sameNeed > draws * 0.9,
          `${op} ${range.lower}-${range.upper}: same-need follow-up preferred (${sameNeed}/${draws})`);
      }
    }
  }
  for (let i = 0; i < 100; i++) {
    assertPair('addition',
      P.powerPair('addition', { a: 0, b: 0 }, { lower: 8, upper: 17 }, { rand: lcg(i + 40) }),
      { lower: 8, upper: 17 }, 'narrow addition');
  }
  // Gentle stays on the first ten, inside the range.
  const rand = lcg(11);
  for (let i = 0; i < 200; i++) {
    const pair = P.powerPair('cancellation', { a: 0, b: 0 },
      { lower: 2, upper: 20 }, { gentle: true, rand });
    assertPair('cancellation', pair, { lower: 2, upper: 20 }, 'gentle');
    assert.equal(P.plan('cancellation', pair.problem.a, pair.problem.b).anchor, 10);
    assert.equal(P.plan('cancellation', pair.transfer.a, pair.transfer.b).anchor, 10);
  }
  assert.equal(P.powerPair('addition', { a: 0, b: 0 },
    { lower: 11, upper: 20 }, { gentle: true }), null, 'gentle defers like everyone');
  // Previous problem avoided when the pool allows it.
  for (let i = 0; i < 100; i++) {
    const pair = P.powerPair('addition', { a: 7, b: 5 },
      { lower: 0, upper: 20 }, { rand: lcg(i + 1) });
    assert.notEqual(keyOf('addition', pair.problem), '7,5', 'lesson is not the just-won problem');
    assert.notEqual(keyOf('addition', pair.transfer), '7,5', 'follow-up is not the just-won problem');
  }
  // Previous ANSWER avoided, not just the previous problem:
  // 9+3, 8+4, 7+5 and 6+6 are different problems that all answer
  // 12, and a child reads them as the same lesson repeating.
  for (const previous of [{ a: 8, b: 4 }, { a: 9, b: 3 }, { a: 6, b: 6 }]) {
    const rand = lcg(5);
    for (let i = 0; i < 200; i++) {
      const pair = P.powerPair('addition', previous,
        { lower: 0, upper: 20 }, { rand });
      assertPair('addition', pair, { lower: 0, upper: 20 }, 'answer anti-repeat');
      assert.notEqual(pair.problem.a + pair.problem.b, 12,
        'lesson never repeats the previous answer 12');
    }
  }
  {
    const rand = lcg(6);
    for (let i = 0; i < 200; i++) {
      const pair = P.powerPair('cancellation', { a: 13, b: 5 },
        { lower: 0, upper: 20 }, { rand });
      assertPair('cancellation', pair, { lower: 0, upper: 20 }, 'subtraction anti-repeat');
      assert.notEqual(pair.problem.a - pair.problem.b, 8,
        'subtraction lesson never repeats the previous answer 8');
    }
  }
  // Fall-back sweep: the answer filter must never defer a lesson
  // the unfiltered draw would offer. For every range up to 0-20,
  // both operations, and every in-pool previous problem, a pair is
  // offered exactly when the pool holds >= 2 problems; and
  // whenever a different-answer lesson exists beside the previous
  // problem, the drawn lesson's answer differs from the previous.
  for (let lower = 0; lower <= 20; lower++) {
    for (let upper = lower; upper <= 20; upper++) {
      const range = { lower, upper };
      for (const op of ['addition', 'cancellation']) {
        const pool = P.crossingProblems(op, range);
        const previouses = pool.length
          ? pool.map((s) => ({ a: s.base, b: s.operand })) : [{ a: 0, b: 0 }];
        for (const previous of previouses) {
          const pair = P.powerPair(op, previous, range, { rand: lcg(lower * 131 + upper * 17 + 3) });
          assert.equal(!!pair, pool.length >= 2,
            `${op} ${lower}-${upper} prev ${previous.a},${previous.b}: filter never strands an offered lesson`);
          if (!pair) continue;
          const prevSpec = P.plan(op, previous.a, previous.b);
          const lessonSpec = P.plan(op, pair.problem.a, pair.problem.b);
          const differentExists = pool.some((s) =>
            !(s.base === prevSpec.base && s.operand === prevSpec.operand) &&
            s.answer !== prevSpec.answer);
          if (differentExists) {
            assert.notEqual(lessonSpec.answer, prevSpec.answer,
              `${op} ${lower}-${upper}: lesson answer differs from previous ${prevSpec.answer}`);
          }
        }
      }
    }
  }
  // Answer distribution: within a tier every distinct answer is
  // ~equally likely. At the default 0-20 range the answer bound
  // leaves a single (first-ten) tier — a later-ten lesson would
  // answer past 20 — so answers 11-18 split the whole draw at
  // 12.5% each and nothing above 18 can appear. At 0-30 both
  // tiers exist: first-ten 11-18 at 0.6/8 = 7.5% each, later-ten
  // 21-28 at 0.4/8 = 5%. (The old operand weighting put ~14.7%
  // on 12 alone and ~32% on 11+12 combined.)
  {
    const rand = lcg(2024);
    const counts = new Map();
    const draws = 6000;
    for (let i = 0; i < draws; i++) {
      const pair = P.powerPair('addition', { a: 0, b: 0 },
        { lower: 0, upper: 20 }, { rand });
      const answer = pair.problem.a + pair.problem.b;
      counts.set(answer, (counts.get(answer) || 0) + 1);
    }
    const share = (a) => (counts.get(a) || 0) / draws;
    assert(share(12) > 0.085 && share(12) < 0.165, 'answer 12 now ~12.5%: ' + share(12));
    assert(share(11) + share(12) > 0.19 && share(11) + share(12) < 0.31,
      '11+12 combined now ~25%: ' + (share(11) + share(12)));
    for (let a = 11; a <= 18; a++) {
      assert(share(a) > 0.085 && share(a) < 0.165, `0-20 answer ${a} ~12.5%: ` + share(a));
    }
    for (const answer of counts.keys()) {
      assert(answer <= 18, 'no 0-20 lesson answers past 18: ' + answer);
    }
    const rand30 = lcg(2025);
    const counts30 = new Map();
    for (let i = 0; i < draws; i++) {
      const pair = P.powerPair('addition', { a: 0, b: 0 },
        { lower: 0, upper: 30 }, { rand: rand30 });
      const answer = pair.problem.a + pair.problem.b;
      counts30.set(answer, (counts30.get(answer) || 0) + 1);
    }
    const share30 = (a) => (counts30.get(a) || 0) / draws;
    for (let a = 11; a <= 18; a++) {
      assert(share30(a) > 0.045 && share30(a) < 0.105, `0-30 first-ten answer ${a} ~7.5%: ` + share30(a));
    }
    for (let a = 21; a <= 28; a++) {
      assert(share30(a) > 0.025 && share30(a) < 0.08, `0-30 later-ten answer ${a} ~5%: ` + share30(a));
    }
    // Subtraction at 0-20 is a single (first-ten) tier: answers
    // 2-9 uniform at 12.5% each.
    const subCounts = new Map();
    const subRand = lcg(77);
    for (let i = 0; i < draws; i++) {
      const pair = P.powerPair('cancellation', { a: 0, b: 0 },
        { lower: 0, upper: 20 }, { rand: subRand });
      const answer = pair.problem.a - pair.problem.b;
      subCounts.set(answer, (subCounts.get(answer) || 0) + 1);
    }
    for (let a = 2; a <= 9; a++) {
      const s = (subCounts.get(a) || 0) / draws;
      assert(s > 0.085 && s < 0.165, `subtraction answer ${a} ~12.5%: ` + s);
    }
  }
  // Transfer planner: in-range distinct, null when impossible,
  // legacy fallback only for committed lessons.
  const spec = P.plan('addition', 7, 5);
  assert.equal(P.transferProblem('addition', spec, { lower: 11, upper: 20 }), null,
    'no in-range follow-up in 11-20');
  const legacy = P.transferProblem('addition', spec, null, { legacy: true, rand: lcg(2) });
  assert(P.plan('addition', legacy.a, legacy.b), 'legacy follow-up crosses');
  assert.notEqual(keyOf('addition', legacy), '7,5', 'legacy follow-up distinct');
}

// ---- progression: deferral, credit, committed pair, reloads ----
function modelFixture(options = {}) {
  const rangeRef = { current: options.range || { lower: 0, upper: 20 } };
  const gentle = !!options.gentle;
  const rand = lcg(options.seed || 13);
  let saved = options.initial || null;
  const stampFor = (problem, kind) => {
    if (gentle) return 'shell';
    if (kind === 'power' || kind === 'transfer') return kind;
    if (kind === 'super') return 'chest';
    return (problem.operation === 'addition'
      ? problem.a % 10 + problem.b % 10 >= 10
      : problem.a % 10 < problem.b % 10) ? 'regroup' : 'star';
  };
  function reload() {
    return create({ ledger: PV, initial: saved || { dueIn: 1 },
      operation: options.operation || 'addition', stampFor, gentle,
      enabledOperations: () => options.enabled || ['addition', 'cancellation'],
      rand,
      planPower: (op, previous) =>
        P.powerPair(op, previous, rangeRef.current, { gentle, rand }),
      planTransfer: (problem) => {
        const spec = P.plan(problem.operation, problem.a, problem.b);
        return spec && (P.transferProblem(problem.operation, spec,
          rangeRef.current, { gentle, rand }) ||
          P.transferProblem(problem.operation, spec, null,
            { gentle, legacy: true, rand }));
      },
      patternOptions: () => ({ alphabet: gentle ? null : ['star', 'regroup', 'chest'],
        rand: () => 0.25 }),
      validFollowUp: (lesson, followUp) => {
        const ls = P.plan(lesson.operation, lesson.a, lesson.b);
        const ts = followUp && P.plan(followUp.operation || lesson.operation,
          followUp.a, followUp.b);
        return !!ts && !(ls && ts.base === ls.base && ts.operand === ls.operand);
      },
      load: () => saved, save: (state) => { saved = structuredClone(state); },
      storageAvailable: true });
  }
  const outcome = (problem) => ({ ...problem, remaining: 0, mental: false,
    answer: problem.operation === 'addition' ? problem.a + problem.b
      : problem.a - problem.b });
  const play = (model, request) => {
    const exercise = model.start(request);
    assert(exercise, 'exercise starts: ' + JSON.stringify(request));
    const win = model.complete(exercise.id, outcome(exercise));
    assert(win, 'exercise completes');
    assert.equal(model.settle(win.id, 'presented'), true);
    return win;
  };
  return { reload, outcome, play, rangeRef,
    saved: () => saved, setSaved: (s) => { saved = s; } };
}

{
  // Due but infeasible: ordinary play, rewards and pattern credit
  // proceed; no credit consumed; widening revives on reload.
  const f = modelFixture({ range: { lower: 0, upper: 5 } });
  let model = f.reload();
  const choice = { operation: 'addition', a: 2, b: 3, mode: 'normal', stamp: 'star' };
  const win = f.play(model, { ...choice, kind: 'ordinary', choice });
  assert.equal(win.pending, false, 'deferred win offers no Power');
  assert.equal(win.stamp, 'star');
  assert.equal(win.eligible, true, 'pattern credit kept while deferred');
  let snap = model.snapshot();
  assert.equal(snap.journey.obligation, null, 'no obligation while deferred');
  assert.equal(snap.journey.reservation, null, 'no reservation while deferred');
  assert.equal(snap.pending, false);
  assert(snap.dueIn <= 0, 'lesson stays due');
  assert.equal(snap.powerCount, 0, 'no lesson credit consumed');
  assert.equal(snap.interval, 6, 'interval untouched');
  assert.equal(snap.powerDueOperation, 'addition');
  assert.deepEqual(snap.pattern.events.map((e) => e.stamp), ['star'],
    'reward recorded normally');
  assert.equal(model.required(), null, 'ordinary progression unblocked');
  // Still infeasible at the next win and on reload.
  f.play(model, { kind: 'ordinary', operation: 'addition', a: 1, b: 4 });
  snap = model.snapshot();
  assert.equal(snap.journey.obligation, null);
  assert.equal(snap.powerCount, 0);
  model = f.reload();
  assert.equal(model.snapshot().journey.obligation, null,
    'reload while infeasible stays ordinary');
  // Widen the range: reload promotes the deferred lesson as a pair.
  f.rangeRef.current = { lower: 0, upper: 20 };
  model = f.reload();
  snap = model.snapshot();
  assert.equal(snap.journey.obligation.kind, 'power', 'widening revives the lesson');
  assert.equal(snap.pending, true);
  assert.equal(snap.powerDueOperation, null);
  assertPair('addition',
    { problem: snap.journey.obligation.problem,
      transfer: snap.journey.obligation.transfer },
    { lower: 0, upper: 20 }, 'revived pair');
  assert.equal(snap.journey.reservationOperation, 'cancellation',
    'contrast reservation planned as before');
}

{
  // Feasibility follows the triggering operation, asymmetrically:
  // at 9-19 addition defers (every crossing answer exceeds 19;
  // its lone in-range crossing problem has no distinct follow-up),
  // while subtraction offers — small results from large operands
  // are legal, so its crossing pool is full.
  const f = modelFixture({ range: { lower: 9, upper: 19 } });
  const model = f.reload();
  f.play(model, { kind: 'ordinary', operation: 'addition', a: 9, b: 10 });
  let snap = model.snapshot();
  assert.equal(snap.journey.obligation, null, 'addition lesson deferred in 9-19');
  assert.equal(snap.powerDueOperation, 'addition');
  f.play(model, { kind: 'ordinary', operation: 'cancellation', a: 19, b: 9 });
  snap = model.snapshot();
  assert.equal(snap.journey.obligation.kind, 'power');
  assert.equal(snap.journey.obligation.operation, 'cancellation',
    'subtraction lesson offered at the next win');
  assertPair('cancellation',
    { problem: snap.journey.obligation.problem,
      transfer: snap.journey.obligation.transfer },
    { lower: 9, upper: 19 }, '9-19 subtraction pair');
}

{
  // Committed pair honoured across narrowing + reload, mid-lesson
  // reload resumes exactly, stored follow-up is the practice.
  const f = modelFixture({ range: { lower: 0, upper: 20 } });
  let model = f.reload();
  f.play(model, { kind: 'ordinary', operation: 'addition', a: 3, b: 4 });
  const obligation = model.snapshot().journey.obligation;
  assert.equal(obligation.kind, 'power');
  const lesson = { ...obligation.problem };
  const practice = { ...obligation.transfer };
  f.rangeRef.current = { lower: 11, upper: 20 };
  model = f.reload();
  assert.deepEqual(model.snapshot().journey.obligation.problem, lesson,
    'committed lesson survives narrowing');
  assert.deepEqual(model.snapshot().journey.obligation.transfer, practice,
    'committed follow-up survives narrowing');
  f.rangeRef.current = { lower: 0, upper: 100 };
  model = f.reload();
  assert.deepEqual(model.snapshot().journey.obligation.transfer, practice,
    'stored follow-up wins over replanning in a widened range');
  const power = model.start({ ...lesson, kind: 'power' });
  assert(power, 'committed lesson starts');
  model = f.reload();
  assert.deepEqual(model.start({ ...power, resume: true }), power,
    'reload mid-lesson resumes exactly');
  const powerWin = model.complete(power.id, f.outcome(power));
  assert.equal(powerWin.stamp, 'power');
  assert.deepEqual(model.snapshot().journey.obligation.problem, practice,
    'stored follow-up becomes the practice obligation');
  assert.equal(model.settle(powerWin.id, 'presented'), true);
  model = f.reload();
  const transfer = model.start({ ...practice, kind: 'transfer' });
  assert(transfer, 'committed practice starts after narrowing');
  const transferWin = model.complete(transfer.id, f.outcome(transfer));
  assert.equal(transferWin.stamp, 'transfer');
  assert.equal(model.snapshot().powerCount, 1);
}

{
  // Old obligation without a stored follow-up, range since
  // narrowed: practice still planned (legacy fallback), no throw.
  const journey = { sessionId: 'old', nextId: 3, active: null,
    obligation: { kind: 'power', operation: 'addition',
      problem: { operation: 'addition', a: 7, b: 5 } },
    reservation: null, presentation: null, reservationOperation: 'addition' };
  const f = modelFixture({ range: { lower: 11, upper: 20 },
    enabled: ['addition'],
    initial: { wins: 2, powerCount: 0, dueIn: 0, interval: 6, pending: true,
      sincePower: 99, collection: [], journey,
      pattern: PV.createState() } });
  const model = f.reload();
  const power = model.start({ kind: 'power', operation: 'addition', a: 7, b: 5 });
  assert(power, 'old committed lesson honoured');
  const win = model.complete(power.id, f.outcome(power));
  const practice = model.snapshot().journey.obligation.problem;
  assert(P.plan('addition', practice.a, practice.b), 'fallback practice crosses');
  assert.notEqual(keyOf('addition', practice), '7,5', 'fallback practice distinct');
  assert.equal(model.settle(win.id, 'presented'), true);
}

{
  // A stored follow-up that is not a distinct crossing problem —
  // the lesson's commutative swap, a non-crossing pair, or a partial
  // record — must never become the practice: completion replans a
  // genuine follow-up instead of trusting the stored value.
  for (const [label, transfer] of [
    ['swap of the lesson', { operation: 'addition', a: 5, b: 7 }],
    ['non-crossing', { operation: 'addition', a: 7, b: 1 }],
    ['partial (no b)', { operation: 'addition', a: 9 }],
    ['not an object', 'junk']
  ]) {
    const journey = { sessionId: 'corrupt', nextId: 3, active: null,
      obligation: { kind: 'power', operation: 'addition',
        problem: { operation: 'addition', a: 7, b: 5 }, transfer },
      reservation: null, presentation: null, reservationOperation: 'cancellation' };
    const f = modelFixture({ range: { lower: 0, upper: 20 },
      initial: { wins: 2, powerCount: 0, dueIn: 0, interval: 6, pending: true,
        sincePower: 99, collection: [], journey,
        pattern: PV.createState() } });
    const model = f.reload();
    const power = model.start({ kind: 'power', operation: 'addition', a: 7, b: 5 });
    assert(power, label + ': committed lesson still starts');
    const win = model.complete(power.id, f.outcome(power));
    const practice = model.snapshot().journey.obligation.problem;
    assert(P.plan('addition', practice.a, practice.b),
      label + ': practice is a genuine crossing problem');
    assert.notEqual(keyOf('addition', practice), '7,5',
      label + ': practice is distinct from the lesson');
    assert.equal(model.settle(win.id, 'presented'), true);
  }
  // The real lesson UI wires the same follow-up validation in.
  const src = fs.readFileSync('power-of-ten.js', 'utf8');
  assert(src.includes('validFollowUp:'), 'PowerOfTen passes validFollowUp');
}

{
  // Legacy pending session, now infeasible: defers, then revives.
  const f = modelFixture({ range: { lower: 20, upper: 50 },
    initial: { wins: 2, powerCount: 0, dueIn: 0, interval: 6, pending: true,
      sincePower: 99, collection: [], pattern: PV.createState(),
      lastCompleted: { id: 'y', operation: 'addition', a: 27, b: 8, stamp: 'regroup' } } });
  let model = f.reload();
  let snap = model.snapshot();
  assert.equal(snap.journey.obligation, null, 'legacy due lesson defers in 20-50');
  assert.equal(snap.pending, false);
  assert(snap.dueIn <= 0 && snap.powerCount === 0, 'credit preserved');
  assert.equal(snap.powerDueOperation, 'addition');
  f.rangeRef.current = { lower: 0, upper: 50 };
  model = f.reload();
  snap = model.snapshot();
  assert.equal(snap.journey.obligation.kind, 'power', 'legacy lesson revives when feasible');
  assertPair('addition',
    { problem: snap.journey.obligation.problem,
      transfer: snap.journey.obligation.transfer },
    { lower: 0, upper: 50 }, 'revived legacy pair');
}

{
  // Guards: maxed session, active and reservation outstanding
  // never promote a deferred lesson on reload.
  const base = { wins: 9, powerCount: 2, dueIn: -3, interval: 6, pending: false,
    powerDueOperation: 'addition', sincePower: 99, collection: [],
    pattern: PV.createState() };
  const f = modelFixture({ range: { lower: 0, upper: 20 }, initial: { ...base } });
  assert.equal(f.reload().snapshot().journey.obligation, null,
    'max 2 Powers per session still holds');
  const journey = { sessionId: 'g', nextId: 4,
    active: { id: 'g:1', kind: 'ordinary', operation: 'addition', a: 3, b: 4,
      mode: 'normal', choice: null, assisted: false },
    obligation: null, reservation: null, presentation: null,
    reservationOperation: null };
  const f2 = modelFixture({ range: { lower: 0, upper: 20 },
    initial: { ...base, powerCount: 0, journey } });
  const model2 = f2.reload();
  assert.equal(model2.snapshot().journey.obligation, null,
    'no promotion while an exercise is active');
  const win = f2.play(model2,
    { kind: 'ordinary', operation: 'addition', a: 3, b: 4, resume: true });
  assert.equal(win.pending, true, 'the active win rechecks and offers');
  assert.equal(model2.snapshot().journey.obligation.kind, 'power');
}

{
  for (const outstanding of ['reservation', 'presentation']) {
    const journey = { sessionId: 'g2', nextId: 4, active: null, obligation: null,
      reservation: outstanding === 'reservation'
        ? { operation: 'addition', a: 8, b: 1, mode: 'normal', stamp: 'star' } : null,
      presentation: outstanding === 'presentation'
        ? { id: 'g2:win', operation: 'addition', type: 'arithmetic' } : null,
      reservationOperation: null };
    const f = modelFixture({ range: { lower: 0, upper: 20 },
      initial: { wins: 3, powerCount: 0, dueIn: -1, interval: 6, pending: false,
        powerDueOperation: 'addition', sincePower: 99, collection: [],
        pattern: PV.createState(), journey } });
    assert.equal(f.reload().snapshot().journey.obligation, null,
      'no promotion while ' + outstanding + ' is outstanding');
  }
  // Gentle progression: defers in 11-20, offers first-ten in 2-20.
  const gentleDefer = modelFixture({ gentle: true, range: { lower: 11, upper: 20 },
    enabled: ['addition'] });
  let model = gentleDefer.reload();
  const win = gentleDefer.play(model,
    { kind: 'ordinary', operation: 'addition', a: 12, b: 13 });
  assert.equal(win.pending, false, 'gentle lesson defers in 11-20');
  assert.equal(model.snapshot().powerCount, 0);
  gentleDefer.rangeRef.current = { lower: 2, upper: 20 };
  model = gentleDefer.reload();
  const obligation = model.snapshot().journey.obligation;
  assert.equal(obligation.kind, 'power', 'gentle lesson revives in 2-20');
  assert.equal(P.plan('addition', obligation.problem.a, obligation.problem.b).anchor, 10,
    'gentle lesson stays on the first ten');
}

// ---- DOM: deferred banner, feasible narrow pair, settings reload ----
const SESSION_KEY = 'counting-worlds:quest-profile:/test/:default';
const CONFIG_KEY = 'quest-config:/test/:default';
function snapshotStorage(w) {
  const dump = (store) => {
    const out = {};
    for (let i = 0; i < store.length; i++) out[store.key(i)] = store.getItem(store.key(i));
    return out;
  };
  return { session: dump(w.sessionStorage), local: dump(w.localStorage) };
}
function boot(options = {}) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => {});
  const dom = new JSDOM(fs.readFileSync('addition-quest.html', 'utf8'), {
    url: 'https://example.org/test/addition-quest.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true, addEventListener() {} });
  const vt = installVirtualTime(w); activeVt = vt;
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {},
    speak: (u) => queueMicrotask(() => u.onend && u.onend()) };
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  w.Math.random = () => 0.42;
  w.__questProfile = 'default';
  if (options.storage) {
    for (const [k, v] of Object.entries(options.storage.session || {})) {
      w.sessionStorage.setItem(k, v);
    }
    for (const [k, v] of Object.entries(options.storage.local || {})) {
      w.localStorage.setItem(k, v);
    }
  } else {
    seedQuest(w, { path: '/test/',
      operations: { addition: true, cancellation: false },
      range: options.range, independentAnswers: true,
      session: { wins: 1, powerCount: 0, dueIn: 1, interval: 6, pending: false,
        sincePower: 99, collection: [], pattern: PV.createState(),
        operationRun: { operation: null, count: 0 }, nextOrdinaryOperation: null },
      active: { operation: 'addition', a: 3, b: 2, mode: null } });
  }
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(fs.readFileSync(filename, 'utf8'));
  }
  return { dom, w, d, vt, close: () => dom.window.close(),
    snapshot: () => snapshotStorage(w) };
}
async function waitFor(predicate, label) {
  for (let i = 0; i < 12000; i++) {
    if (predicate()) return;
    await activeVt.advance(25);
  }
  assert.fail('did not reach expected state: ' + label);
}
const sessionOf = (game) => JSON.parse(game.w.sessionStorage.getItem(SESSION_KEY));
const operandsOf = (game) => [Number(game.d.querySelector('#eq-a').textContent),
  Number(game.d.querySelector('#eq-b').textContent)];
async function solveByGuess(game) {
  const { d } = game;
  const [a, b] = operandsOf(game);
  if (d.querySelector('#keypad-sheet').hidden) {
    await waitFor(() => !d.querySelector('#i-know').disabled, 'I know ready');
    d.querySelector('#i-know').click();
  }
  for (const digit of String(a + b)) {
    d.querySelector('.keypad-key[data-digit="' + digit + '"]').click();
  }
  d.querySelector('.keypad-key[data-digit="ok"]').click();
  await waitFor(() => d.body.dataset.phase === 'complete', 'problem complete');
  await waitFor(() => !sessionOf(game).journey.presentation, 'presentation settles');
}

async function clickContinuation(game) {
  const { d } = game;
  await waitFor(() => {
    const review = d.querySelector('#review-next');
    const next = d.querySelector('#new-mystery');
    return (review && !review.hidden && !review.disabled) ||
      (next && !next.hidden && !next.disabled);
  }, 'continuation ready');
  const review = d.querySelector('#review-next');
  if (review && !review.hidden && !review.disabled) {
    review.click();
    await waitFor(() => {
      const next = d.querySelector('#new-mystery');
      return next && !next.hidden && !next.disabled;
    }, 'Next ready after review');
  }
  d.querySelector('#new-mystery').click();
}

(async () => {
  // 0-5: due lesson defers, ordinary banner and play continue.
  {
    const game = boot({ range: { lower: 0, upper: 5 } });
    try {
      await solveByGuess(game);
      const session = sessionOf(game);
      assert.equal(session.journey.obligation, null, 'DOM: deferred, no obligation');
      assert.equal(session.pending, false);
      assert.equal(session.powerCount, 0, 'DOM: no credit consumed');
      assert.equal(session.powerDueOperation, 'addition');
      assert.equal(session.collection.length, 1, 'DOM: reward kept');
      assert.equal(game.d.querySelector('#new-mystery').dataset.powerNext, 'false',
        'DOM: ordinary Next, not Power');
      // Widening + reload revives the deferred lesson.
      const storage = game.snapshot();
      const config = JSON.parse(storage.local[CONFIG_KEY]);
      config.range = { lower: 0, upper: 20 };
      storage.local[CONFIG_KEY] = JSON.stringify(config);
      const revived = boot({ storage });
      try {
        const s2 = sessionOf(revived);
        assert.equal(s2.journey.obligation.kind, 'power',
          'DOM: widened range revives on reload');
        assertPair('addition',
          { problem: s2.journey.obligation.problem,
            transfer: s2.journey.obligation.transfer },
          { lower: 0, upper: 20 }, 'DOM revived pair');
      } finally { revived.close(); }
      // Ordinary continuation still works in the narrow range.
      await clickContinuation(game);
      await waitFor(() => game.d.body.dataset.phase !== 'complete', 'next ordinary starts');
      const [a, b] = operandsOf(game);
      assert(a >= 1 && a <= 5 && b >= 1 && b <= 5,
        `DOM: next ordinary inside 0-5 (${a}+${b})`);
    } finally { game.close(); }
  }
  // 0-11: the narrowest feasible addition range under the answer
  // bound offers its pair (every crossing lesson there answers
  // exactly 11), the lesson starts in-flow, and narrowing
  // afterwards preserves the committed pair.
  {
    const game = boot({ range: { lower: 0, upper: 11 } });
    try {
      await solveByGuess(game);
      const session = sessionOf(game);
      assert.equal(session.journey.obligation.kind, 'power', 'DOM: 0-11 offers Power');
      const pair = session.journey.obligation;
      assert.notEqual(keyOf('addition', pair.problem), keyOf('addition', pair.transfer),
        'DOM: committed pair is distinct');
      assert.equal(pair.problem.a + pair.problem.b, 11,
        'DOM: lesson answers exactly 11, inside the maximum');
      assert.equal(pair.transfer.a + pair.transfer.b, 11,
        'DOM: follow-up answers exactly 11, inside the maximum');
      assert.equal(game.d.querySelector('#new-mystery').dataset.powerNext, 'true');
      const storage = game.snapshot();
      const config = JSON.parse(storage.local[CONFIG_KEY]);
      config.range = { lower: 11, upper: 20 };
      storage.local[CONFIG_KEY] = JSON.stringify(config);
      const narrowed = boot({ storage });
      try {
        const s2 = sessionOf(narrowed);
        assert.deepEqual(s2.journey.obligation.problem,
          session.journey.obligation.problem,
          'DOM: committed lesson preserved after narrowing');
        assert.deepEqual(s2.journey.obligation.transfer,
          session.journey.obligation.transfer,
          'DOM: committed follow-up preserved after narrowing');
        assert.equal(
          narrowed.d.querySelector('#new-mystery').dataset.powerNext, 'true',
          'DOM: committed Power still offered');
      } finally { narrowed.close(); }
      await clickContinuation(game);
      await waitFor(() => !game.d.querySelector('.power-ten').hidden,
        'Power lesson starts in-flow');
      const [a, b] = operandsOf(game);
      assert.deepEqual([a, b].sort((x, y) => x - y),
        [session.journey.obligation.problem.a,
          session.journey.obligation.problem.b].sort((x, y) => x - y),
        'DOM: lesson operands are the committed pair lesson');
    } finally { game.close(); }
  }
  console.log('power-range: all checks passed');
})().catch((err) => { console.error(err); process.exit(1); });
