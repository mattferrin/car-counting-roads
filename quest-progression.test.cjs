const { test } = require('node:test');
const assert = require('node:assert/strict');
const ledger = require('./pattern-victories.js');
const { create } = require('./quest-progression.js');

function fixture(operation, options = {}) {
  const a = operation === 'addition' ? 7 : 12;
  const lesson = { a, b: 5, operation };
  const practice = { a: a + 10, b: 4, operation };
  const stampFor = (problem, kind) => {
    if (options.gentle) return 'shell';
    if (kind === 'power' || kind === 'transfer') return kind;
    if (kind === 'super') return 'chest';
    return (operation === 'addition' ? problem.a % 10 + problem.b % 10 >= 10
      : problem.a % 10 < problem.b % 10) ? 'regroup' : 'star';
  };
  let saved = options.initial || null;
  function reload() {
    return create({ ledger, initial: saved || { dueIn: options.dueAt || 1 }, operation, stampFor,
      gentle: !!options.gentle,
      planPower: () => lesson, planTransfer: () => practice,
      patternOptions: () => ({ alphabet: options.gentle ? null : ['star','regroup','chest'],
        rand: () => 0.25 }),
      load: () => saved, save: state => { saved = structuredClone(state); },
      storageAvailable: true
    });
  }
  const outcome = (problem, mental = false) => ({ ...problem, remaining: 0, mental,
    answer: operation === 'addition' ? problem.a + problem.b : problem.a - problem.b });
  return { reload, lesson, practice, outcome, reset: () => { saved = null; } };
}

for (const operation of ['addition', 'cancellation']) {
  test(operation + ' keeps the same obligation, reservation, and rewards across reloads', () => {
    const f = fixture(operation);
    let model = f.reload();
    const first = model.start({ kind: 'ordinary', operation, a: 7, b: 0 });
    assert.equal(model.start({ ...first, a: 8 }), null);
    assert.equal(model.complete(first.id, { ...f.outcome(first), remaining: 1 }), null);
    const firstWin = model.complete(first.id, f.outcome(first));
    assert.equal(model.complete(first.id, f.outcome(first)), null);
    assert.equal(model.snapshot().journey.presentation.celebration, 'character');
    assert.equal(model.snapshot().journey.obligation.kind, 'power');
    assert.equal(model.start({ ...f.lesson, kind: 'power' }), null);
    model = f.reload();
    assert.equal(model.settle(firstWin.id, 'cancelled'), false);
    assert.equal(model.settle(firstWin.id, 'interrupted'), false);
    assert.equal(model.settle(firstWin.id, 'presented'), true);
    const choice = { operation, a: 9, b: 1, mode: 'normal', stamp: 'star' };
    if (operation === 'addition') choice.a = 8;
    assert.equal(model.reserve({ ...choice, stamp: 'regroup' }), null);
    assert.deepEqual(model.reserve(choice), choice);
    assert.equal(model.reserve(choice), null);
    assert.equal(model.start({ ...choice, kind: 'ordinary' }), null);
    assert.equal(model.start({ ...choice, kind: 'reserved' }), null);
    assert.equal(model.start({ ...f.lesson, kind: 'power',
      operation: operation === 'addition' ? 'cancellation' : 'addition' }), null);
    model = f.reload();
    const power = model.start({ ...f.lesson, kind: 'power' });
    assert.equal(model.snapshot().powerCount, 0);
    assert.equal(model.snapshot().wins, 1);
    model = f.reload();
    assert.deepEqual(model.start({ ...power, resume: true }), power);
    assert.deepEqual(model.snapshot().journey.reservation, choice);
    const powerWin = model.complete(power.id, f.outcome(power));
    assert.equal(powerWin.stamp, 'power');
    assert.deepEqual(model.snapshot().journey.obligation.problem, f.practice);
    assert.equal(model.start({ ...f.practice, kind: 'transfer' }), null);
    model = f.reload();
    assert.equal(model.settle(powerWin.id, 'fallback'), true);
    const transfer = model.start({ ...f.practice, kind: 'transfer' });
    model = f.reload();
    assert.deepEqual(model.start({ ...transfer, resume: true }), transfer);
    assert.equal(model.complete(power.id, f.outcome(power)), null);
    const transferWin = model.complete(transfer.id, f.outcome(transfer));
    assert.equal(transferWin.stamp, 'transfer');
    assert.equal(model.snapshot().journey.obligation, null);
    assert.deepEqual(model.snapshot().journey.reservation, choice);
    assert.equal(model.settle(transferWin.id, 'presented'), true);
    const reserved = model.start({ ...choice, kind: 'reserved' });
    model = f.reload();
    assert.deepEqual(model.start({ ...reserved, resume: true }), reserved);
    const chosenWin = model.complete(reserved.id, f.outcome(reserved));
    assert.equal(chosenWin.eligible, true);
    assert.equal(chosenWin.stamp, choice.stamp);
    assert.equal(model.snapshot().journey.reservation, null);
    assert.deepEqual(model.snapshot().pattern.events.map(event => event.stamp),
      ['star', 'power', 'transfer', 'star']);
    f.reset();
    assert.equal(model.settle(chosenWin.id, 'presented'), false);
    model = f.reload();
    assert.equal(model.snapshot().wins, 0);
    assert.equal(model.required(), null);
  });
}

test('Super records the chest only when independent and keeps earned stamps on assistance', () => {
  const f = fixture('addition', { dueAt: 99 });
  let model = f.reload();
  const chest = { kind: 'ordinary', operation: 'addition', a: 9, b: 2,
    choice: { operation: 'addition', a: 9, b: 2, stamp: 'chest', mode: 'super' } };
  const first = model.start(chest);
  assert.equal(model.complete(first.id, f.outcome(first)), null);
  const earned = model.complete(first.id, f.outcome(first, true));
  assert.equal(earned.stamp, 'chest');
  assert.equal(earned.eligible, true);
  assert.equal(model.settle(earned.id, 'presented'), true);
  const second = model.start(chest);
  assert.equal(model.assist(second.id).assisted, true);
  model = f.reload();
  const converted = model.complete(second.id, f.outcome(second, true));
  assert.equal(converted.stamp, 'regroup');
  assert.equal(converted.eligible, false);
  assert.deepEqual(model.snapshot().pattern.events.map(event => event.stamp), ['chest', 'regroup']);
});

test('unknown entries and malformed outcomes cannot create an achievement', () => {
  const f = fixture('addition', { gentle: true });
  const model = f.reload();
  assert.equal(model.start({ ...f.lesson, kind: 'future-kind' }), null);
  assert.equal(model.start({ ...f.lesson, kind: 'power' }), null);
  const ordinary = model.start({ ...f.lesson, kind: 'ordinary' });
  assert.equal(model.complete(ordinary.id, { ...f.outcome(ordinary), answer: 42 }), null);
  const win = model.complete(ordinary.id, f.outcome(ordinary));
  assert.equal(win.stamp, 'shell');
  assert.equal(model.settle(win.id, 'presented'), true);
  assert.equal(model.reserve({ ...f.lesson, stamp: 'chest', mode: 'super' }), null);
});

function seededAttempt(stamps) {
  const pattern = ledger.createState();
  for (const stamp of stamps) ledger.recordWin(pattern, { stamp, eligible: true }, {});
  return { wins: stamps.length, powerCount: 0, pending: false, collection: [], dueIn: 1, pattern };
}

test('a pattern-completing arithmetic win commits its bonus and its Power obligation together', () => {
  const f = fixture('addition', { dueAt: 6,
    initial: seededAttempt(['star', 'regroup', 'star', 'regroup', 'star']) });
  let model = f.reload();
  const problem = { operation: 'addition', a: 9, b: 2 };
  const exercise = model.start({ ...problem, kind: 'ordinary',
    choice: { ...problem, stamp: 'regroup', mode: 'normal' } });
  const win = model.complete(exercise.id, f.outcome(exercise));
  assert.deepEqual(win.achievement.completion.core, ['star', 'regroup']);
  model = f.reload();
  const saved = model.snapshot();
  assert.equal(saved.wins, 6);
  assert.equal(saved.journey.presentation.celebration, 'pattern');
  assert.equal(saved.journey.obligation.kind, 'power');
  assert.equal(ledger.totals(saved.pattern).bonuses, 1);
  assert.equal(model.start({ ...f.lesson, kind: 'power' }), null);
  assert.equal(model.complete(exercise.id, f.outcome(exercise)), null);
  assert.equal(model.settle(win.id, 'presented'), true);
  assert(model.start({ ...f.lesson, kind: 'power' }));
});

test('a repair commits and restores exactly one pattern bonus with no arithmetic victory', () => {
  const f = fixture('addition', { dueAt: 99,
    initial: seededAttempt(['star', 'regroup', 'star', 'regroup', 'chest', 'star', 'regroup']) });
  let model = f.reload();
  const id = model.snapshot().pattern.events[4].id;
  const result = model.repair(id, 'addition', true);
  assert(result.completion);
  model = f.reload();
  const saved = model.snapshot();
  assert.equal(saved.wins, 7);
  assert.equal(ledger.totals(saved.pattern).arithmetic, 7);
  assert.equal(ledger.totals(saved.pattern).bonuses, 1);
  assert.equal(saved.journey.presentation.type, 'repair');
  assert.equal(saved.journey.presentation.celebration, 'pattern');
  assert.equal(model.repair(id, 'addition', true), null);
  assert.equal(model.settle(saved.journey.presentation.id, 'fallback'), true);
  assert.equal(model.repair(id, 'addition', true).erasedId, null);
  assert.equal(ledger.totals(model.snapshot().pattern).bonuses, 1);
});

test('quest source can submit engine outcomes but cannot mutate the pattern ledger', () => {
  const fs = require('node:fs');
  const read = file => fs.readFileSync(require('node:path').join(__dirname, file), 'utf8');
  for (const quest of ['addition', 'cancellation']) {
    assert.match(read(quest + '-quest.html'), /quest-progression\.js[\s\S]*power-of-ten\.js/);
    const source = read(quest + '-quest.js');
    assert.equal((source.match(/powerTen\.authorize\(/g) || []).length, 1);
    assert.equal((source.match(/powerTen\.commitExercise\(/g) || []).length, 1);
    assert.doesNotMatch(source, /\.recordWin\(|\.cadenceStart\(|\.transferProblem\(/);
  }
  assert.doesNotMatch(read('power-of-ten.js'), /PV\.(recordWin|erase|setPendingChoice)\(/);
  assert.doesNotMatch(read('quest-celebration.js'), /\.recordWin\(|sessionStorage/);
});
