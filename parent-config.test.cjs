const { test } = require('node:test');
const assert = require('node:assert/strict');
const QP = require('./profiles.js');
const QR = require('./quest-range.js');
const AdditionPlay = require('./game.js');
const Garage = require('./cancellation-garage-engine.js');
const ledger = require('./pattern-victories.js');
const { create } = require('./quest-progression.js');

function storage(seed = {}) {
  const data = { ...seed };
  return {
    getItem: key => Object.hasOwn(data, key) ? data[key] : null,
    setItem: (key, value) => { data[key] = String(value); },
    data
  };
}

test('one default profile everywhere: defaults are uniform', () => {
  assert.deepEqual(QP.loadConfig('/test/', storage()).config, {
    version: 2,
    operations: { addition: true, cancellation: true },
    modes: { guided: true, free: true },
    independentAnswers: true,
    soundAllowed: true,
    theme: null,
    range: { lower: 0, upper: 20 }
  });
  // The retired kid paths resolve to the same default profile and
  // defaults — no per-kid pedagogy survives.
  for (const kidPath of ['/ayan/', '/aliya/']) {
    const cfg = QP.loadConfig(kidPath, storage()).config;
    assert.deepEqual(cfg.range, { lower: 0, upper: 20 }, kidPath);
    assert.equal(cfg.theme, null, kidPath);
    assert.equal(cfg.independentAnswers, true, kidPath);
    assert.equal(QP.effectiveIndependentAnswers(cfg, 'default'), true, kidPath);
  }
  assert.equal(QP.normalizeConfig({ version: 2, theme: 'mermaids' }, 'default').theme,
    'mermaids', 'a stored world choice survives normalization');
  assert.equal(QP.normalizeConfig({ version: 2, theme: 'space' }, 'default').theme,
    null, 'an unknown world normalizes to the unset default (theme-consistency redesign: no silent cars)');
  // Independent answers are now purely a parent-config choice: no
  // profile ceiling turns them off.
  const off = QP.normalizeConfig({ version: 2, independentAnswers: false }, 'default');
  assert.equal(off.independentAnswers, false);
  assert.equal(QP.effectiveIndependentAnswers(off, 'default'), false);
  assert.equal(QP.effectiveIndependentAnswers(
    { ...off, independentAnswers: true }, 'default'), true);
  assert.equal(QP.getProfile('aliya').strategic, true, 'removed profiles fall back to default');
  assert.equal(QP.getProfile('ayan').strategic, true);
  assert.deepEqual(QP.getProfile('aliya'), QP.getProfile('default'));
});

test('legacy levels migrate and existing general independent answers stay on', () => {
  for (const [level, range] of Object.entries(QP.LEVEL_RANGES)) {
    const config = QP.loadConfig('/test/', storage({ 'quest-level:/test/': level })).config;
    assert.deepEqual(config.range, range);
    assert.equal(config.independentAnswers, true);
  }
  const legacyOnly = QP.normalizeConfig(
    { quest: { addition: true, cancellation: true }, play: { addition: true, cancellation: true } },
    'default');
  assert.deepEqual(legacyOnly.range, { lower: 0, upper: 20 });
  assert.equal(legacyOnly.independentAnswers, true);
  // Legacy level keys under the retired kid paths are read through
  // the production environment key, not a kid key: the level stored
  // for production applies, kid-path level keys are ignored.
  assert.deepEqual(QP.loadConfig('/ayan/', storage({ 'quest-level:/ayan/': 'easy' })).config.range,
    { lower: 0, upper: 20 });
  assert.deepEqual(QP.loadConfig('/aliya/', storage({ 'quest-level:/': 'big' })).config.range,
    { lower: 20, upper: 100 });
});

test('legacy operation restrictions migrate only when representable', () => {
  const same = QP.normalizeConfig({
    quest: { addition: true, cancellation: false },
    play: { addition: true, cancellation: false }
  }, 'default');
  assert.deepEqual(same.operations, { addition: true, cancellation: false });
  assert.equal(same.needsResolution, undefined);
  assert.equal(QP.isEnabled(same, 'addition', 'guided'), true);
  assert.equal(QP.isEnabled(same, 'cancellation', 'free'), false);

  const differing = QP.normalizeConfig({
    quest: { addition: true, cancellation: false },
    play: { addition: true, cancellation: true }
  }, 'default', { level: 'big' });
  assert.deepEqual(differing.needsResolution, {
    quest: { addition: true, cancellation: false },
    play: { addition: true, cancellation: true }
  });
  assert.deepEqual(differing.range, { lower: 20, upper: 100 });
  // Nothing is playable from an unresolved draft: no broadening and
  // no silent elimination before explicit parent resolution.
  assert.equal(QP.isEnabled(differing, 'addition', 'guided'), false);
  assert.equal(QP.isEnabled(differing, 'cancellation', 'free'), false);
  assert.equal(QP.effectiveIndependentAnswers(differing, 'default'), false);
});

test('config persistence is isolated by environment and profile; stored profile override is ignored', () => {
  const store = storage({ 'quest-profile:/test/': 'aliya' });
  const saved = QP.saveConfig('/test/', 'default', {
    version: 2,
    operations: { addition: true, cancellation: false },
    modes: { guided: true, free: false },
    independentAnswers: true,
    range: { lower: 3, upper: 37 }
  }, store);
  assert.equal(saved.range.upper, 37);
  const loaded = QP.loadConfig('/test/addition-quest.html', store);
  assert.equal(loaded.profileName, 'default');
  assert.deepEqual(loaded.config, saved);
  assert.deepEqual(QP.loadConfig('/addition-quest.html', store).config.range,
    { lower: 0, upper: 20 });
  // The retired kid path shares the production environment, so it
  // reads the same (default) config as production.
  assert.deepEqual(QP.loadConfig('/ayan/addition-quest.html', store).config.range,
    { lower: 0, upper: 20 });
  assert.equal(QP.resolveProfile('/test/', 'aliya'), 'default');
});

test('normalization heals invariants without inventing access', () => {
  const healed = QP.normalizeConfig({
    version: 2,
    operations: { addition: false, cancellation: false },
    modes: { guided: false, free: false },
    independentAnswers: true,
    range: { lower: 90, upper: 0 }
  }, 'default');
  /* Operations no longer heal either (Matt, 2026-12-29): the
   * settings toggle groups hold the at-least-one rule, and a
   * parent who keeps only Counting on stores both arithmetic
   * operations off on purpose — healing would undo the choice.
   * enabledOperations reports that record honestly as none. */
  assert.deepEqual(healed.operations, { addition: false, cancellation: false });
  assert.deepEqual(QP.enabledOperations(healed), []);
  /* Modes no longer heal: they are a derived mirror of the
   * subjects, and both-off is a real state (no games in play). */
  assert.deepEqual(healed.modes, { guided: false, free: false });
  assert.ok(healed.range.lower <= healed.range.upper);
  /* No guided floor applies with both modes off: the range is
   * dormant with its subjects (the {0,0} case below pins it). */
  const freeOnlyZero = QP.normalizeConfig({
    version: 2,
    operations: { addition: true, cancellation: false },
    modes: { guided: false, free: true },
    independentAnswers: true,
    range: { lower: 0, upper: 0 }
  }, 'default');
  assert.deepEqual(freeOnlyZero.range, { lower: 0, upper: 0 });
  assert.equal(QP.effectiveIndependentAnswers(freeOnlyZero, 'default'), false);
  assert.deepEqual(QP.normalizeConfig('{corrupt', 'default').range, { lower: 0, upper: 20 });
});

test('every range has exact legal ordinary problems iff the operation can form one', () => {
  // Independent oracle: the range contract stated plainly —
  // operands in [max(1, lower), upper], subtraction first >=
  // second, and the answer never above upper (the minimum never
  // bounds the answer) — enumerated pair by pair for every one
  // of the 5,151 ranges, with an independent category oracle.
  const regroups = (operation, a, b) => {
    let x = a, y = b;
    while (x || y) {
      if (operation === 'addition' ? x % 10 + y % 10 >= 10 : x % 10 < y % 10) return true;
      x = Math.floor(x / 10); y = Math.floor(y / 10);
    }
    return false;
  };
  const oracleCategory = (operation, a, b) => {
    const crosses = operation === 'addition'
      ? Math.floor(Math.max(a, b) / 100) < Math.floor((a + b) / 100)
      : a >= 100 && a - b < 100;
    const ones = operation === 'addition' ? a % 10 + b % 10 >= 10 : a % 10 < b % 10;
    if (!crosses && !ones && !regroups(operation, a, b)) return 'star';
    if (!crosses && ones) return 'regroup';
    return 'other';
  };
  // categoryOf is range-independent: agreement over the full grid.
  for (const operation of ['addition', 'cancellation']) {
    for (let a = 1; a <= 100; a++) {
      for (let b = 1; b <= 100; b++) {
        if (operation === 'addition' || a >= b) {
          assert.equal(QR.categoryOf(operation, a, b), oracleCategory(operation, a, b));
        }
      }
    }
  }

  let checked = 0;
  const boundaryValues = new Set([0, 1, 2, 5, 9, 10, 19, 20, 37, 50, 90, 99, 100]);
  for (let lower = 0; lower <= 100; lower++) {
    for (let upper = lower; upper <= 100; upper++) {
      const range = { lower, upper };
      const first = Math.max(1, lower);
      for (const operation of ['addition', 'cancellation']) {
        // Brute-force oracle over the operand square.
        let oracleCount = 0;
        const oracleCategories = new Set();
        for (let a = first; a <= upper; a++) {
          for (let b = first; b <= upper; b++) {
            if (operation === 'cancellation' && a < b) continue;
            const answer = operation === 'addition' ? a + b : a - b;
            if (answer > upper) continue;
            oracleCount++;
            oracleCategories.add(oracleCategory(operation, a, b));
          }
        }
        // Feasibility is asymmetric: addition needs its smallest
        // sum (twice the effective lower) to fit under the maximum;
        // subtraction can form a problem whenever one operand fits.
        const feasible = operation === 'addition' ? 2 * first <= upper : upper >= first;
        assert.equal(oracleCount > 0, feasible, `${operation} ${lower}-${upper} feasibility`);
        assert.equal(QR.canFormProblem(operation, range), feasible,
          `${operation} ${lower}-${upper} canFormProblem`);
        assert.equal(QR.legalProblems(operation, range).length, oracleCount,
          `${operation} ${lower}-${upper} legal count`);
        const expectedCategories = ['star', 'regroup'].filter(stamp =>
          oracleCategories.has(stamp));
        // Direct draw checks for every narrow/equal range and
        // every boundary-value range; the exact counts above cover
        // all remaining ranges.
        if (upper - lower <= 12 || (boundaryValues.has(lower) && boundaryValues.has(upper))) {
          const ordinary = QR.ordinaryProblem(operation, range, { rand: () => 0.5 });
          if (feasible) {
            assert.ok(ordinary, `${operation} ${lower}-${upper} ordinary`);
            assert.ok(QR.isLegalOrdinary(operation, ordinary.a, ordinary.b, range));
          } else assert.equal(ordinary, null, `${operation} ${lower}-${upper} defers`);
          assert.deepEqual(QR.attainableCategories(operation, range), expectedCategories,
            `${operation} ${lower}-${upper}`);
          for (const stamp of ['star', 'regroup']) {
            const planned = QR.planCategoryProblem(operation, range, stamp, { rand: () => 0.5 });
            if (expectedCategories.includes(stamp)) {
              assert.ok(planned, `${operation} ${lower}-${upper} ${stamp}`);
              assert.equal(QR.categoryOf(operation, planned.a, planned.b), stamp);
              assert.ok(QR.isLegalOrdinary(operation, planned.a, planned.b, range));
            } else {
              assert.equal(planned, null, `${operation} ${lower}-${upper} ${stamp}`);
            }
          }
          assert.deepEqual(QR.patternCategories(operation, range),
            expectedCategories.length >= 2 ? ['star', 'regroup'] : []);
        }
        checked++;
      }
    }
  }
  assert.equal(checked, 10302);
});

test('narrow, equal, hundred-only, and per-operation pattern cases are truthful', () => {
  // Addition at 0-1 cannot form a complete problem: 1+1 already
  // exceeds the maximum. The pool is empty and the draw defers
  // (null); the profiles.js selector floor keeps such a range
  // from ever being configured with addition enabled.
  assert.equal(QR.ordinaryProblem('addition', { lower: 0, upper: 1 }, { rand: () => 0 }), null);
  assert.equal(QR.canFormProblem('addition', { lower: 0, upper: 1 }), false);
  // The corrected contract in two pins: an answer above the
  // maximum is illegal however well the operands fit, and a small
  // result from large operands is legal — the minimum never
  // filters a result.
  assert.equal(QR.isLegalOrdinary('addition', 8, 5, { lower: 0, upper: 10 }), false);
  assert.equal(QR.isLegalOrdinary('cancellation', 15, 12, { lower: 10, upper: 20 }), true);
  assert.equal(QR.resultOf('cancellation', 15, 12), 3);
  assert.deepEqual(QR.ordinaryProblem('cancellation', { lower: 5, upper: 5 }, { rand: () => 0 }), { a: 5, b: 5 });
  // At 0-5 addition still forms star problems, but no regroup:
  // every regrouping sum exceeds 5 under the answer bound.
  assert.deepEqual(QR.attainableCategories('addition', { lower: 0, upper: 5 }), ['star']);
  assert.deepEqual(QR.patternCategories('addition', { lower: 0, upper: 5 }), []);
  assert.deepEqual(QR.patternCategories('cancellation', { lower: 0, upper: 5 }), []);
  // Near the hundred, addition sums overflow the maximum: nothing
  // attainable at 99-100, and at 90-100 not even a star pair.
  assert.deepEqual(QR.attainableCategories('addition', { lower: 99, upper: 100 }), []);
  assert.deepEqual(QR.attainableCategories('addition', { lower: 100, upper: 100 }), []);
  assert.equal(QR.planCategoryProblem('addition', { lower: 90, upper: 100 }, 'regroup'), null);
  assert.equal(QR.planCategoryProblem('addition', { lower: 90, upper: 100 }, 'star'), null);
  assert.ok(QR.planCategoryProblem('addition', { lower: 40, upper: 100 }, 'regroup'));
  assert.ok(QR.planCategoryProblem('addition', { lower: 40, upper: 100 }, 'star'));
  // Avoid is a preference tier, never a feasibility filter.
  assert.deepEqual(QR.planCategoryProblem('cancellation', { lower: 5, upper: 5 }, 'star',
    { avoid: { a: 5, b: 5 } }), { a: 5, b: 5 });
  // Addition mix renormalizes hierarchically: at 0-10 regrouping
  // is only make-ten (sums of exactly 10), yet regroup still gets
  // its 40% branch.
  let regroupCount = 0;
  for (let i = 0; i < 1000; i++) {
    let first = true;
    const problem = QR.ordinaryProblem('addition', { lower: 0, upper: 10 }, {
      rand: () => { if (first) { first = false; return i / 1000; } return 0; }
    });
    if (QR.categoryOf('addition', problem.a, problem.b) === 'regroup') regroupCount++;
  }
  assert.equal(regroupCount, 400);
  // Gentle prefers plain but range legality wins when plain is
  // impossible: at 5-10 the only legal addition problem is 5+5.
  assert.deepEqual(QR.ordinaryProblem('addition', { lower: 5, upper: 10 },
    { gentle: true, rand: () => 0 }), { a: 5, b: 5 });
});

test('illustrative problems are valid for enabled operations and ranges', () => {
  for (const range of [{ lower: 0, upper: 0 }, { lower: 0, upper: 1 },
    { lower: 5, upper: 5 }, { lower: 10, upper: 50 }, { lower: 99, upper: 100 }]) {
    const examples = QR.illustrativeProblems(range, ['addition', 'cancellation']);
    assert.equal(examples.length, 2);
    for (const example of examples) {
      if (range.upper === 0) assert.deepEqual([example.a, example.b], [0, 0]);
      else if (!QR.canFormProblem(example.operation, range)) {
        // No legal problem exists to illustrate: the 0 shape,
        // never an arithmetically constructed out-of-range pair.
        assert.deepEqual([example.a, example.b], [0, 0],
          `${example.operation} ${range.lower}-${range.upper}`);
      } else assert.ok(QR.isLegalOrdinary(example.operation, example.a, example.b, range));
    }
  }
});

test('selector floor: a guided range always admits a complete problem for an enabled operation', () => {
  const norm = (range, operations) => QP.normalizeConfig({
    version: 2, operations, modes: { guided: true, free: true },
    independentAnswers: true, range
  }, 'default').range;
  const both = { addition: true, cancellation: true };
  // Addition's smallest sum is twice the lower bound: the maximum
  // is floored at exactly that, during selection — a parent can
  // never pick or save the infeasible combination.
  assert.deepEqual(norm({ lower: 5, upper: 5 }, both), { lower: 5, upper: 10 });
  assert.deepEqual(norm({ lower: 10, upper: 19 }, both), { lower: 10, upper: 20 });
  assert.deepEqual(norm({ lower: 0, upper: 1 }, { addition: true, cancellation: false }),
    { lower: 0, upper: 2 });
  // Subtraction-only guided ranges get no floor: a subtraction
  // answer only shrinks, so any guided-valid range forms one.
  assert.deepEqual(norm({ lower: 0, upper: 1 }, { addition: false, cancellation: true }),
    { lower: 0, upper: 1 });
  assert.deepEqual(norm({ lower: 5, upper: 5 }, { addition: false, cancellation: true }),
    { lower: 5, upper: 5 });
  // A floor past 100 caps at the largest feasible lower bound.
  assert.deepEqual(norm({ lower: 60, upper: 60 }, both), { lower: 50, upper: 100 });
  // Feasible ranges pass through untouched.
  assert.deepEqual(norm({ lower: 10, upper: 50 }, both), { lower: 10, upper: 50 });
  assert.deepEqual(norm({ lower: 2, upper: 20 }, both), { lower: 2, upper: 20 });
  // Explore-only configurations are not adjusted at all.
  const freeOnly = QP.normalizeConfig({
    version: 2, operations: both, modes: { guided: false, free: true },
    independentAnswers: true, range: { lower: 5, upper: 5 }
  }, 'default');
  assert.deepEqual(freeOnly.range, { lower: 5, upper: 5 });
});

test('Free Play operands are independently bounded by the parent upper bound', () => {
  for (const upper of [0, 1, 2, 9, 10, 37, 50, 99, 100]) {
    assert.deepEqual(AdditionPlay.initial(upper),
      { blue: Math.min(10, upper), gold: 0, max: upper });
    let add = { blue: upper, gold: upper, max: upper };
    assert.equal(AdditionPlay.valid(add), true);
    assert.equal(AdditionPlay.canMove(add, 'entry', 1), false);
    assert.equal(AdditionPlay.canMove(add, 'top', 1), false);
    assert.equal(AdditionPlay.canMove(add, 'bottom', 1), false);
    if (upper >= 1) assert.equal(AdditionPlay.canMove(add, 'exit', 1), true);
    // Reach blue = gold = upper by ones.
    add = { blue: 0, gold: 0, max: upper };
    for (let i = 0; i < upper; i++) add = AdditionPlay.move(add, 'entry', 1);
    for (let i = 0; i < upper; i++) add = AdditionPlay.move(add, 'top', 1);
    for (let i = 0; i < upper; i++) add = AdditionPlay.move(add, 'entry', 1);
    assert.deepEqual([add.blue, add.gold], [upper, upper]);

    let sub = { blue: upper, gold: upper, max: upper };
    assert.equal(Garage.valid(sub), true);
    assert.equal(Garage.canMove(sub, 'entry', 1), false);
    assert.equal(Garage.canMove(sub, 'down', 1), false);
    assert.equal(Garage.canMove(sub, 'up', 1), false);
    sub = { blue: 0, gold: 0, max: upper };
    for (let i = 0; i < upper; i++) sub = Garage.move(sub, 'entry', 1);
    for (let i = 0; i < upper; i++) sub = Garage.move(sub, 'down', 1);
    for (let i = 0; i < upper; i++) sub = Garage.move(sub, 'entry', 1);
    assert.deepEqual([sub.blue, sub.gold, sub.blue - sub.gold], [upper, upper, 0]);
  }
  assert.equal(Garage.capacity(37), 37);
  assert.equal(Garage.capacity(0), 0);
  assert.equal(Garage.capacity('100'), 20);
});

function progressionFixture() {
  let saved = null;
  let mental = true;
  let invitationAlphabet = ['star', 'regroup', 'chest'];
  const stampFor = (problem, kind) => kind === 'super' ? 'chest'
    : kind === 'power' || kind === 'transfer' ? kind
    : (problem.a % 10 + problem.b % 10 >= 10 ? 'regroup' : 'star');
  const reload = () => create({
    ledger, initial: saved || { dueIn: 99 }, operation: 'addition', stampFor,
    enabledOperations: () => ['addition'],
    mentalAnswer: () => mental,
    planPower: () => ({ a: 7, b: 5 }),
    planTransfer: () => ({ a: 17, b: 4 }),
    patternOptions: () => ({ alphabet: ['star', 'regroup', 'chest'], rand: () => 0.25 }),
    invitationOptions: () => ({ alphabet: invitationAlphabet, rand: () => 0.25 }),
    load: () => saved,
    save: state => { saved = structuredClone(state); },
    storageAvailable: true
  });
  return {
    reload,
    setMental: value => { mental = value; },
    setInvitationAlphabet: value => { invitationAlphabet = value; },
    outcome: problem => ({ ...problem, remaining: 0, mental: problem.mode === 'super',
      answer: problem.a + problem.b })
  };
}

test('committed Super and reserved work survive independent answers turning off', () => {
  const f = progressionFixture();
  let model = f.reload();
  const choice = { operation: 'addition', a: 9, b: 2, stamp: 'chest', mode: 'super',
    range: { lower: 0, upper: 20 } };
  const active = model.start({ kind: 'ordinary', operation: 'addition', a: 9, b: 2,
    mode: 'super', choice, range: choice.range });
  assert.ok(active);
  f.setMental(false);
  model = f.reload();
  assert.deepEqual(model.start({ ...active, resume: true }), active);
  // A genuinely new Super start is rejected while independent is off.
  assert.equal(model.start({ kind: 'ordinary', operation: 'addition', a: 8, b: 2,
    mode: 'super' }), null);
  const win = model.complete(active.id, f.outcome(active));
  assert.equal(win.stamp, 'chest');
  assert.equal(win.eligible, true);
});

test('pattern invitation suspension preserves state and committed credit', () => {
  const f = progressionFixture();
  let model = f.reload();
  model.offerPattern();
  const invitation = structuredClone(model.snapshot().pattern.invitation);
  assert.ok(invitation);
  f.setInvitationAlphabet(null);
  model.offerPattern();
  assert.deepEqual(model.snapshot().pattern.invitation, invitation);

  const choice = { operation: 'addition', a: 8, b: 2, stamp: 'regroup', mode: 'normal',
    range: { lower: 0, upper: 20 } };
  const active = model.start({ kind: 'ordinary', operation: 'addition', a: 8, b: 2,
    mode: 'normal', choice, range: choice.range });
  const win = model.complete(active.id, f.outcome(active));
  assert.equal(win.eligible, true);
  assert.equal(model.snapshot().pattern.events.at(-1).status, 'active');
});

test('loadConfig/saveConfig use ambient localStorage when no storage is passed', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };
  try {
    const saved = QP.saveConfig('/test/games.html', 'default', {
      version: 2,
      operations: { addition: true, cancellation: false },
      modes: { guided: true, free: false },
      independentAnswers: true,
      range: { lower: 3, upper: 37 }
    });
    assert.equal(saved.range.upper, 37);
    const loaded = QP.loadConfig('/test/addition-quest.html');
    assert.deepEqual(loaded.config.operations, { addition: true, cancellation: false });
    assert.deepEqual(loaded.config.modes, { guided: true, free: false });
    assert.equal(loaded.config.independentAnswers, true);
    assert.deepEqual(loaded.config.range, { lower: 3, upper: 37 });
  } finally {
    delete globalThis.localStorage;
  }
});
