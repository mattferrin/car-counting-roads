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
    theme: 'cars',
    range: { lower: 0, upper: 20 }
  });
  // The retired kid paths resolve to the same default profile and
  // defaults — no per-kid pedagogy survives.
  for (const kidPath of ['/ayan/', '/aliya/']) {
    const cfg = QP.loadConfig(kidPath, storage()).config;
    assert.deepEqual(cfg.range, { lower: 0, upper: 20 }, kidPath);
    assert.equal(cfg.theme, 'cars', kidPath);
    assert.equal(cfg.independentAnswers, true, kidPath);
    assert.equal(QP.effectiveIndependentAnswers(cfg, 'default'), true, kidPath);
  }
  assert.equal(QP.normalizeConfig({ version: 2, theme: 'mermaids' }, 'default').theme,
    'mermaids', 'a stored world choice survives normalization');
  assert.equal(QP.normalizeConfig({ version: 2, theme: 'space' }, 'default').theme,
    'cars', 'an unknown world falls back to the profile default');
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
  assert.deepEqual(healed.operations, { addition: true, cancellation: true });
  assert.deepEqual(healed.modes, { guided: true, free: true });
  assert.ok(healed.range.lower <= healed.range.upper);
  assert.ok(healed.range.upper >= 1);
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

test('every range has exact legal ordinary problems iff upper >= 1', () => {
  // Independent oracle over the full 1..100 operand grid, with
  // prefix sums so every one of the 5,151 ranges is checked exactly
  // without allocating tens of millions of pair objects.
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
  const prefixes = {};
  for (const operation of ['addition', 'cancellation']) {
    const prefix = { star: [], regroup: [] };
    for (const stamp of ['star', 'regroup']) {
      prefix[stamp] = Array.from({ length: 102 }, () => new Array(102).fill(0));
    }
    for (let a = 1; a <= 100; a++) {
      for (let b = 1; b <= 100; b++) {
        const legal = operation === 'addition' || a >= b;
        const category = legal ? oracleCategory(operation, a, b) : null;
        if (legal) assert.equal(QR.categoryOf(operation, a, b), category);
        for (const stamp of ['star', 'regroup']) {
          prefix[stamp][a][b] = (category === stamp ? 1 : 0) +
            prefix[stamp][a - 1][b] + prefix[stamp][a][b - 1] - prefix[stamp][a - 1][b - 1];
        }
      }
    }
    prefixes[operation] = prefix;
  }
  const countInRange = (operation, stamp, first, upper) => {
    if (upper < first) return 0;
    const p = prefixes[operation][stamp];
    return p[upper][upper] - p[first - 1][upper] - p[upper][first - 1] + p[first - 1][first - 1];
  };

  let checked = 0;
  const boundaryValues = new Set([0, 1, 2, 5, 9, 10, 19, 20, 37, 50, 90, 99, 100]);
  for (let lower = 0; lower <= 100; lower++) {
    for (let upper = lower; upper <= 100; upper++) {
      const range = { lower, upper };
      const first = Math.max(1, lower);
      const width = Math.max(0, upper - first + 1);
      for (const operation of ['addition', 'cancellation']) {
        const expectedLegal = operation === 'addition'
          ? width * width : width * (width + 1) / 2;
        assert.equal(expectedLegal > 0, upper >= 1, `${operation} ${lower}-${upper}`);
        const expectedCategories = ['star', 'regroup'].filter(stamp =>
          countInRange(operation, stamp, first, upper) > 0);
        // Direct implementation checks for every narrow/equal range
        // and every boundary-value range; prefix oracle above covers
        // category attainability for all remaining ranges exactly.
        if (upper - lower <= 12 || (boundaryValues.has(lower) && boundaryValues.has(upper))) {
          const legal = QR.legalProblems(operation, range);
          assert.equal(legal.length, expectedLegal, `${operation} ${lower}-${upper}`);
          let violations = 0;
          for (const p of legal) {
            if (!(p.a >= first && p.a <= upper && p.b >= first && p.b <= upper &&
                (operation === 'addition' || p.a >= p.b))) violations++;
          }
          assert.equal(violations, 0, `${operation} ${lower}-${upper}`);
          const ordinary = QR.ordinaryProblem(operation, range, { rand: () => 0.5 });
          if (upper >= 1) assert.ok(QR.isLegalOrdinary(operation, ordinary.a, ordinary.b, range));
          else assert.equal(ordinary, null);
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
  assert.deepEqual(QR.ordinaryProblem('addition', { lower: 0, upper: 1 }, { rand: () => 0 }), { a: 1, b: 1 });
  assert.deepEqual(QR.ordinaryProblem('cancellation', { lower: 5, upper: 5 }, { rand: () => 0 }), { a: 5, b: 5 });
  assert.deepEqual(QR.patternCategories('addition', { lower: 0, upper: 5 }), ['star', 'regroup']);
  assert.deepEqual(QR.patternCategories('cancellation', { lower: 0, upper: 5 }), []);
  assert.deepEqual(QR.attainableCategories('addition', { lower: 99, upper: 100 }), ['star']);
  assert.deepEqual(QR.attainableCategories('addition', { lower: 100, upper: 100 }), []);
  assert.equal(QR.planCategoryProblem('addition', { lower: 90, upper: 100 }, 'regroup'), null);
  assert.ok(QR.planCategoryProblem('addition', { lower: 90, upper: 100 }, 'star'));
  // Avoid is a preference tier, never a feasibility filter.
  assert.deepEqual(QR.planCategoryProblem('addition', { lower: 5, upper: 5 }, 'regroup',
    { avoid: { a: 5, b: 5 } }), { a: 5, b: 5 });
  // Addition mix renormalizes hierarchically: 0-5 regrouping is
  // only make-ten (5+5), yet regroup still gets its 40% branch.
  let regroupCount = 0;
  for (let i = 0; i < 1000; i++) {
    let first = true;
    const problem = QR.ordinaryProblem('addition', { lower: 0, upper: 5 }, {
      rand: () => { if (first) { first = false; return i / 1000; } return 0; }
    });
    if (QR.categoryOf('addition', problem.a, problem.b) === 'regroup') regroupCount++;
  }
  assert.equal(regroupCount, 400);
  // Gentle prefers plain but range legality wins when plain is impossible.
  assert.deepEqual(QR.ordinaryProblem('addition', { lower: 5, upper: 5 },
    { gentle: true, rand: () => 0 }), { a: 5, b: 5 });
});

test('illustrative problems are valid for enabled operations and ranges', () => {
  for (const range of [{ lower: 0, upper: 0 }, { lower: 0, upper: 1 },
    { lower: 5, upper: 5 }, { lower: 10, upper: 50 }, { lower: 99, upper: 100 }]) {
    const examples = QR.illustrativeProblems(range, ['addition', 'cancellation']);
    assert.equal(examples.length, 2);
    for (const example of examples) {
      if (range.upper === 0) assert.deepEqual([example.a, example.b], [0, 0]);
      else assert.ok(QR.isLegalOrdinary(example.operation, example.a, example.b, range));
    }
  }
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
