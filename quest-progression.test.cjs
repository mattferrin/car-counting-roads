const { test } = require('node:test');
const assert = require('node:assert/strict');
const ledger = require('./pattern-victories.js');
const { create, chooseNextOperation, completedMath } = require('./quest-progression.js');

function fixture(operation, options = {}) {
  const a = operation === 'addition' ? 7 : 12;
  const lesson = { a, b: 5, operation };
  const practice = { a: a + 10, b: 4, operation };
  const stampFor = (problem, kind) => {
    if (options.gentle) return 'shell';
    if (kind === 'power' || kind === 'transfer') return kind;
    if (kind === 'super') return 'chest';
    return (problem.operation === 'addition' ? problem.a % 10 + problem.b % 10 >= 10
      : problem.a % 10 < problem.b % 10) ? 'regroup' : 'star';
  };
  let saved = options.initial || null;
  function reload() {
    return create({ ledger, initial: saved || { dueIn: options.dueAt || 1 }, operation, stampFor,
      gentle: !!options.gentle,
      /* Existing fixtures pin the single operation they exercise;
       * mixed-operation tests pass both explicitly. */
      inverseRange: options.inverseRange,
      /* The pair planner is the caller's; fixtures pin the
       * original pair (ones part 3) unless a test supplies its
       * own, so scheduling assertions stay deterministic. */
      planInverse: options.planInverse || (() => ({ ones: 3 })),
      enabledOperations: () => options.enabled || [operation],
      mentalAnswer: options.mentalAnswer,
      patternPlay: options.patternPlay,
      rand: options.rand,
      planPower: () => ({ a: lesson.a, b: lesson.b }),
      planTransfer: () => ({ a: practice.a, b: practice.b }),
      patternOptions: () => ({ alphabet: options.gentle ? null : ['star','regroup','chest'],
        rand: () => 0.25 }),
      load: () => saved, save: state => { saved = structuredClone(state); },
      storageAvailable: true
    });
  }
  const outcome = (problem, mental = false) => ({ ...problem, remaining: 0, mental,
    answer: problem.operation === 'addition' ? problem.a + problem.b : problem.a - problem.b });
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
  assert.equal(saved.journey.presentation.achievement.stamp, 'chest',
    'repair completion carries the erased stamp for the medallion');
  assert.equal(saved.journey.presentation.achievement.discovery, null);
  assert.equal(model.repair(id, 'addition', true), null);
  assert.equal(model.settle(saved.journey.presentation.id, 'fallback'), true);
  assert.equal(model.repair(id, 'addition', true).erasedId, null);
  assert.equal(ledger.totals(model.snapshot().pattern).bonuses, 1);
});


test('a discovery win persists, reloads and settles exactly once', () => {
  const initial = seededAttempt(['star', 'regroup', 'star']);
  initial.dueIn = 99;
  const f = fixture('addition', { dueAt: 99, initial });
  let model = f.reload();
  const problem = { operation: 'addition', a: 9, b: 2 };
  const exercise = model.start({ ...problem, kind: 'ordinary',
    choice: { ...problem, stamp: 'regroup', mode: 'normal' } });
  const win = model.complete(exercise.id, f.outcome(exercise));
  assert.deepEqual(win.discovery.core, ['star', 'regroup']);
  assert.equal(win.discovery.key, win.discovery.ids.join(','));
  assert.equal(win.completion, null, 'discovery pays no bonus');
  assert.deepEqual(win.achievement.discovery.core, ['star', 'regroup']);
  assert.equal(win.achievement.stamp, 'regroup',
    'the forming stamp rides as the individual achievement');
  assert.equal(win.achievement.completion, null);
  model = f.reload();
  const saved = model.snapshot();
  assert.equal(saved.journey.presentation.celebration, 'pattern-discovery');
  assert.deepEqual(saved.journey.presentation.win.discovery.core,
    ['star', 'regroup'], 'discovery survives reload in the presentation');
  assert.equal(ledger.totals(saved.pattern).bonuses, 0);
  assert.equal(ledger.totals(saved.pattern).active, 4,
    'both discovered units stay active');
  assert.equal(model.start({ ...problem, kind: 'ordinary' }), null,
    'no continuation while the discovery presentation is owed');
  assert.equal(model.settle(win.id, 'presented'), true);
  model = f.reload();
  assert.equal(model.snapshot().journey.presentation, null);
  assert.equal(model.settle(win.id, 'presented'), false,
    'discovery settles exactly once');
});

test('discovery and Power commit together; Power waits for the gate', () => {
  const f = fixture('addition', { dueAt: 1,
    initial: seededAttempt(['star', 'regroup', 'star']) });
  let model = f.reload();
  const problem = { operation: 'addition', a: 9, b: 2 };
  const exercise = model.start({ ...problem, kind: 'ordinary',
    choice: { ...problem, stamp: 'regroup', mode: 'normal' } });
  const win = model.complete(exercise.id, f.outcome(exercise));
  assert(win.discovery, 'the win discovers the pattern');
  model = f.reload();
  const saved = model.snapshot();
  assert.equal(saved.journey.presentation.celebration, 'pattern-discovery');
  assert.equal(saved.journey.obligation.kind, 'power',
    'Power obligation commits with the discovery');
  assert.equal(model.start({ ...f.lesson, kind: 'power' }), null,
    'Power cannot preempt the discovery celebration');
  assert.equal(model.settle(win.id, 'fallback'), true);
  assert(model.start({ ...f.lesson, kind: 'power' }),
    'Power starts once the discovery presentation settles');
});

test('a repair assembling two units commits a discovery presentation', () => {
  const initial = seededAttempt(['star', 'regroup', 'chest', 'star', 'regroup']);
  initial.dueIn = 99;
  const f = fixture('addition', { dueAt: 99, initial });
  let model = f.reload();
  const id = model.snapshot().pattern.events[2].id;
  const result = model.repair(id, 'addition', true);
  assert(result.discovery, 'repair discovers ABAB');
  assert.equal(result.completion, null);
  model = f.reload();
  const saved = model.snapshot();
  assert.equal(saved.wins, 5, 'repair is not an arithmetic victory');
  assert.equal(ledger.totals(saved.pattern).bonuses, 0);
  assert.equal(saved.journey.presentation.type, 'repair');
  assert.equal(saved.journey.presentation.celebration, 'pattern-discovery');
  assert.equal(saved.journey.presentation.id,
    saved.journey.sessionId + ':' + id + ':discovery');
  assert.equal(saved.journey.presentation.achievement.stamp, 'chest',
    'the erased stamp is the individual achievement');
  assert.deepEqual(saved.journey.presentation.achievement.discovery.core,
    ['star', 'regroup']);
  assert.equal(saved.journey.presentation.achievement.completion, null);
  assert.deepEqual(saved.journey.presentation.replay.discovery.core,
    ['star', 'regroup'], 'replay carries the discovery for presentWin');
  assert.equal(saved.journey.presentation.replay.stamp, 'chest');
  assert.equal(model.repair(id, 'addition', true), null,
    'no second repair while the discovery is owed');
  assert.equal(model.settle(saved.journey.presentation.id, 'presented'), true);
  assert.equal(model.repair(id, 'addition', true).erasedId, null,
    'the erased stamp cannot be repaired twice');
  assert.equal(ledger.totals(model.snapshot().pattern).bonuses, 0);
});

test('quest source can submit engine outcomes but cannot mutate the pattern ledger', () => {
  const fs = require('node:fs');
  const read = file => fs.readFileSync(require('node:path').join(__dirname, file), 'utf8');
  for (const quest of ['addition', 'cancellation']) {
    assert.match(read(quest + '-quest.html'), /quest-progression\.js[\s\S]*power-of-ten\.js/);
    const source = read(quest + '-quest.js');
    assert.equal((source.match(/powerTen\.authorize\(/g) || []).length, 1);
    assert.equal((read('win-sequence.js').match(/\.commitExercise\(/g) || []).length, 1,
      'exactly one verified-completion submission, in the shared win sequence');
    assert.doesNotMatch(source, /\.recordWin\(|\.cadenceStart\(|\.transferProblem\(/);
  }
  assert.doesNotMatch(read('power-of-ten.js'), /PV\.(recordWin|erase|setPendingChoice)\(/);
  assert.doesNotMatch(read('quest-celebration.js'), /\.recordWin\(|sessionStorage/);
});


// ---- mixed-operation scheduler ----
test('chooseNextOperation: bounded run policy', () => {
  const both = ['addition', 'cancellation'];
  assert.equal(chooseNextOperation({ enabled: ['cancellation'],
    lastOperation: 'addition', runCount: 1, rand: () => 0 }), 'cancellation',
    'single enabled always wins');
  assert.equal(chooseNextOperation({ enabled: both,
    lastOperation: 'addition', runCount: 2, rand: () => 0.999 }), 'cancellation',
    'after 2 consecutive the switch is certain');
  assert.equal(chooseNextOperation({ enabled: both,
    lastOperation: 'cancellation', runCount: 5, rand: () => 0.999 }), 'addition',
    'long runs (Power + transfer) also switch for certain');
  assert.equal(chooseNextOperation({ enabled: both,
    lastOperation: 'addition', runCount: 1, rand: () => 0.49 }), 'cancellation',
    'after 1, rand below 0.5 switches');
  assert.equal(chooseNextOperation({ enabled: both,
    lastOperation: 'addition', runCount: 1, rand: () => 0.5 }), 'addition',
    'after 1, rand at 0.5 stays');
  assert.equal(chooseNextOperation({ enabled: both,
    lastOperation: null, runCount: 0, rand: () => 0 }), 'addition',
    'no last operation -> first enabled');
  assert.equal(chooseNextOperation({ enabled: [],
    lastOperation: 'addition', runCount: 2, rand: () => 0 }), 'cancellation',
    'empty enabled falls back to both');
});

test('scheduler simulation: max ordinary run 2, each op in every 3, ~50/50', () => {
  let seed = 123456789;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const both = ['addition', 'cancellation'];
  let last = 'addition', run = 1, maxRun = 1, additions = 1;
  const sequence = ['addition'];
  for (let i = 0; i < 20000; i++) {
    const next = chooseNextOperation({ enabled: both, lastOperation: last, runCount: run, rand });
    run = next === last ? run + 1 : 1;
    maxRun = Math.max(maxRun, run);
    last = next;
    if (next === 'addition') additions++;
    sequence.push(next);
  }
  assert.equal(maxRun, 2, 'ordinary run never exceeds 2');
  for (let i = 0; i + 2 < sequence.length; i++) {
    const window = sequence.slice(i, i + 3);
    assert(window.includes('addition') && window.includes('cancellation'),
      'each operation appears in every 3 ordinary problems');
  }
  const share = additions / sequence.length;
  assert(share > 0.45 && share < 0.55, 'long-run share ~50/50, got ' + share);
});

test('mixed journey: Power reserves the contrast operation, exactly once', () => {
  const f = fixture('addition', { enabled: ['addition', 'cancellation'], rand: () => 0 });
  let model = f.reload();
  assert.equal(model.ensureNextOperation('addition', ['addition', 'cancellation']),
    'addition', 'first ordinary is the entry operation');
  const first = model.start({ kind: 'ordinary', operation: 'addition', a: 7, b: 0 });
  const firstWin = model.complete(first.id, f.outcome(first));
  let snap = model.snapshot();
  assert.equal(snap.journey.obligation.kind, 'power');
  assert.equal(snap.journey.obligation.operation, 'addition',
    'Power stays in the triggering operation');
  assert.equal(snap.journey.reservationOperation, 'cancellation',
    'reservation is planned in the contrast operation');
  assert.deepEqual(snap.operationRun, { operation: 'addition', count: 1 });
  model = f.reload();
  assert.equal(model.settle(firstWin.id, 'presented'), true);
  assert.equal(model.reserve({ operation: 'addition', a: 8, b: 1, mode: 'normal', stamp: 'star' }),
    null, 'same-operation reservation rejected when both enabled');
  const choice = { operation: 'cancellation', a: 9, b: 1, mode: 'normal', stamp: 'star' };
  assert.deepEqual(model.reserve(choice), choice, 'contrast reservation accepted');
  assert.equal(model.reserve(choice), null, 'reservation exactly once');
  const power = model.start({ ...f.lesson, kind: 'power' });
  const powerWin = model.complete(power.id, f.outcome(power));
  assert.equal(model.snapshot().nextOrdinaryOperation, 'cancellation',
    'reservation owns the next ordinary operation');
  model = f.reload();
  assert.equal(model.settle(powerWin.id, 'presented'), true);
  const transfer = model.start({ ...f.practice, kind: 'transfer' });
  assert.equal(transfer.operation, 'addition', 'transfer stays in the Power operation');
  const transferWin = model.complete(transfer.id, f.outcome(transfer));
  assert.equal(model.snapshot().nextOrdinaryOperation, 'cancellation');
  assert.deepEqual(model.snapshot().operationRun, { operation: 'addition', count: 3 },
    'ordinary + Power + transfer all count in the run');
  assert.equal(model.settle(transferWin.id, 'presented'), true);
  const reserved = model.start({ ...choice, kind: 'reserved' });
  assert.equal(reserved.operation, 'cancellation');
  const reservedWin = model.complete(reserved.id, f.outcome(reserved));
  assert.equal(model.complete(reserved.id, f.outcome(reserved)), null,
    'reserved win exactly once');
  assert.equal(reservedWin.eligible, true);
  snap = model.snapshot();
  assert.equal(snap.journey.reservation, null);
  assert.deepEqual(snap.operationRun, { operation: 'cancellation', count: 1 });
  assert.equal(snap.nextOrdinaryOperation, 'addition',
    'rand 0 switches after one contrast problem');
  assert.deepEqual(snap.pattern.events.map(e => e.stamp),
    ['star', 'power', 'transfer', 'star']);
});

test('gentle journey without reservation still contrasts after transfer', () => {
  const f = fixture('addition', { gentle: true,
    enabled: ['addition', 'cancellation'], rand: () => 0.99 });
  let model = f.reload();
  const first = model.start({ kind: 'ordinary', operation: 'addition', a: 7, b: 0 });
  const w1 = model.complete(first.id, f.outcome(first));
  assert.equal(model.snapshot().journey.reservationOperation, 'cancellation');
  assert.equal(model.settle(w1.id, 'presented'), true);
  const power = model.start({ ...f.lesson, kind: 'power' });
  const w2 = model.complete(power.id, f.outcome(power));
  assert.equal(model.settle(w2.id, 'presented'), true);
  const transfer = model.start({ ...f.practice, kind: 'transfer' });
  const w3 = model.complete(transfer.id, f.outcome(transfer));
  assert.equal(model.snapshot().nextOrdinaryOperation, 'cancellation',
    'run of 3 forces the switch even with rand staying');
  assert.equal(model.settle(w3.id, 'presented'), true);
});

test('ensure/retarget: persisted next, config change, outstanding honoured', () => {
  let enabled = ['addition', 'cancellation'];
  // A live enabled getter, so config can change mid-session:
  let saved = null;
  const ledger2 = ledger;
  const make = () => create({ ledger: ledger2,
    initial: saved || { dueIn: 99 }, operation: 'addition',
    stampFor: (p, k) => k === 'power' || k === 'transfer' ? k : 'star',
    enabledOperations: () => enabled, rand: () => 0,
    planPower: () => ({ a: 7, b: 5 }), planTransfer: () => ({ a: 17, b: 4 }),
    patternOptions: () => ({ alphabet: ['star', 'regroup'], rand: () => 0.25 }),
    load: () => saved, save: st => { saved = structuredClone(st); },
    storageAvailable: true });
  let model = make();
  assert.equal(model.ensureNextOperation('cancellation', enabled), 'cancellation',
    'entry operation ensured');
  model = make();
  assert.equal(model.ensureNextOperation('addition', enabled), 'cancellation',
    'persisted next reused, never re-rolled');
  assert.equal(model.retargetNextOperation(['addition']), 'addition',
    'disabled stored next retargets when nothing outstanding');
  assert.equal(model.snapshot().nextOrdinaryOperation, 'addition');
  const active = model.start({ kind: 'ordinary', operation: 'cancellation', a: 9, b: 1 });
  assert(active, 'outstanding foreign active can start');
  assert.equal(model.retargetNextOperation(['addition']), null,
    'retarget refuses while active is outstanding');
  assert.equal(model.snapshot().nextOrdinaryOperation, 'addition');
  const win = model.complete(active.id,
    { operation: 'cancellation', a: 9, b: 1, answer: 8, remaining: 0, mental: false });
  assert(win);
  assert.equal(model.snapshot().nextOrdinaryOperation, 'addition',
    'single enabled operation owns the next ordinary');
  enabled = ['cancellation'];
  assert.equal(model.retargetNextOperation(enabled), null,
    'retarget refuses while presentation is outstanding');
  assert.equal(model.settle(win.id, 'presented'), true);
  assert.equal(model.retargetNextOperation(enabled), 'cancellation',
    'after settling, the disabled next retargets');
});

test('legacy migration: run from lastCompleted, Power reservation defaults', () => {
  const journey = { sessionId: 'legacy', nextId: 5, active: null,
    obligation: { kind: 'power', operation: 'addition',
      problem: { operation: 'addition', a: 7, b: 5 } },
    reservation: null, presentation: null };
  const f = fixture('addition', { enabled: ['addition', 'cancellation'],
    initial: { wins: 1, powerCount: 0, dueIn: 5, interval: 6, pending: true,
      sincePower: 99, collection: [], journey,
      lastCompleted: { id: 'x', operation: 'cancellation', a: 12, b: 5, stamp: 'star' } } });
  const model = f.reload();
  const snap = model.snapshot();
  assert.deepEqual(snap.operationRun, { operation: 'cancellation', count: 1 },
    'legacy run derived from lastCompleted');
  assert.equal(snap.nextOrdinaryOperation, null, 'legacy next starts unset');
  assert.equal(snap.journey.reservationOperation, 'addition',
    'existing Power without reservationOperation reserves in its own operation');
  assert.equal(model.reserve({ operation: 'cancellation', a: 9, b: 1, mode: 'normal', stamp: 'star' }),
    null, 'legacy Power reservation stays same-operation');
  assert(model.reserve({ operation: 'addition', a: 8, b: 1, mode: 'normal', stamp: 'star' }),
    'legacy same-operation reservation accepted');

  const f2 = fixture('cancellation', { enabled: ['addition', 'cancellation'],
    initial: { wins: 2, powerCount: 0, dueIn: 0, interval: 6, pending: true,
      sincePower: 99, collection: [],
      lastCompleted: { id: 'y', operation: 'cancellation', a: 12, b: 5, stamp: 'star' } } });
  const snap2 = f2.reload().snapshot();
  assert.equal(snap2.journey.obligation.kind, 'power');
  assert.equal(snap2.journey.reservationOperation, 'cancellation',
    'pre-journey legacy Power migrates reservationOperation to its operation');
  assert.deepEqual(snap2.operationRun, { operation: 'cancellation', count: 1 });
});

for (const operation of ['addition', 'cancellation']) {
  test(operation + ' inverse survives reload, protects both receipts and defers a due lesson', () => {
    const f = fixture(operation, {enabled: ['addition', 'cancellation']});
    const model = f.reload();
    const first = model.start({kind:'ordinary', operation, inverse:1,
      a:operation === 'addition' ? 10 : 13, b:3});
    const win = model.complete(first.id, f.outcome(first));
    const resume = f.reload();
    const second = resume.journey().active;
    assert.equal(second.inverse, 2);
    /* Claim scoping for the songs: stage 2 is a NEW exercise
     * identity, never stage 1's — the jingle claim keys are the
     * journey's active exercise id (quest-audio setJingleExercise
     * via the controllers' currentExerciseId), so stage 2's
     * Look Again slot starts unclaimed even though stage 1's
     * celebration may already have claimed its own. */
    assert.notEqual(second.id, first.id,
      'stage 2 carries a fresh exercise id, so it cannot inherit stage 1\u2019s per-exercise song claim');
    assert.notEqual(second.operation, operation);
    assert.equal(second.a, f.outcome(first).answer);
    assert.equal(second.b, 3);
    assert.equal(resume.start({...second, resume:true}), null);
    assert.equal(resume.complete(first.id, f.outcome(first)), null);
    assert.equal(resume.settle(win.id, 'presented'), true);
    assert.equal(resume.start({...second, resume:true}).id, second.id);
    const inverseWin = resume.complete(second.id, f.outcome(second));
    const math = second.operation === 'addition'
      ? { a: 10, b: 3, op: '+', answer: 13 }
      : { a: 13, b: 3, op: '−', answer: 10 };
    assert.deepEqual(completedMath(inverseWin, operation), math);
    assert.deepEqual(completedMath(f.reload().snapshot().lastCompleted, operation), math);
    assert.equal(resume.complete(second.id, f.outcome(second)), null);
    assert.equal(resume.snapshot().wins, 2);
    assert.equal(resume.journey().obligation.kind, 'power');
  });
}

test('schedule only in a compatible free slot after the sixth win', () => {
  for (const allowed of [false, true]) {
    const f = fixture('addition', {enabled:['addition','cancellation'], dueAt:20,
      inverseRange: () => allowed && {lower:0,upper:20}});
    const model = f.reload();
    for (let i = 0; i < 6; i++) {
      const active = model.start({kind:'ordinary', operation:'addition', a:8, b:1});
      /* A scheduler-rotated Super (2026-12-25 rework) completes
       * only with an independent (mental) outcome. */
      const win = model.complete(active.id,
        f.outcome(active, active.mode === 'super'));
      model.settle(win.id, 'presented');
      assert.equal(!!model.journey().active, allowed && i === 5);
    }
  }
});

/* Drive wins until the session reaches `target` wins, playing
 * whatever the progression commits next: a scheduled pair's two
 * stages, a Power obligation (lesson then transfer), or an
 * ordinary exercise. Returns the lead operation of each pair
 * scheduled along the way. */
function driveToWins(f, model, target, leads) {
  let guard = 0;
  while (model.snapshot().wins < target && guard++ < 200) {
    const journey = model.journey();
    let exercise;
    if (journey.active) {
      exercise = model.start({ ...journey.active, resume: true });
      if (journey.active.inverse === 1) leads.push(journey.active.operation);
    } else if (journey.obligation) {
      exercise = journey.obligation.kind === 'power'
        ? model.start({ ...f.lesson, kind: 'power' })
        : model.start({ ...f.practice, kind: 'transfer' });
    } else {
      exercise = model.start({ kind: 'ordinary', operation: 'addition', a: 8, b: 1 });
    }
    const win = model.complete(exercise.id,
      f.outcome(exercise, exercise.mode === 'super'));
    model.settle(win.id, 'presented');
  }
  assert.equal(model.snapshot().wins, target);
}

test('inverse pairs are capped at two per session; the third slot stays ordinary', () => {
  const f = fixture('addition', {enabled:['addition','cancellation'], dueAt:1000,
    inverseRange: () => ({lower:0,upper:20})});
  const model = f.reload();
  const leads = [];
  driveToWins(f, model, 6, leads);
  assert.equal(model.journey().active.inverse, 1, 'first pair at win 6');
  assert.equal(model.snapshot().inversePairs, 1);
  driveToWins(f, model, 14, leads);
  assert.equal(model.snapshot().inversePairs, 1, 'pair stages count as wins, not as pairs');
  driveToWins(f, model, 16, leads);
  assert.equal(model.journey().active.inverse, 1, 'second pair at win 16');
  assert.equal(model.snapshot().inversePairs, 2);
  driveToWins(f, model, 26, leads);
  assert.equal(model.snapshot().inversePairs, 2, 'cap reached at two pairs');
  assert.equal(model.journey().active, null, 'third eligible slot (win 26) produces an ordinary exercise');
  assert.equal(leads.length, 2, 'exactly two pairs were scheduled');
  assert.equal(model.snapshot().powerCount, 0, 'inverse wins never trigger Power by themselves');
});

test('inverse lead operation alternates from pair to pair', () => {
  const f = fixture('addition', {enabled:['addition','cancellation'], dueAt:1000,
    inverseRange: () => ({lower:0,upper:20})});
  const model = f.reload();
  const leads = [];
  driveToWins(f, model, 17, leads);
  assert.equal(leads.length, 2);
  assert.notEqual(leads[1], leads[0], 'second pair leads with the opposite operation');
  assert.equal(model.snapshot().inverseLead, leads[1], 'last lead persisted in session state');
  // Stage 2 is always the opposite operation of its stage 1.
  const resume = f.reload();
  assert.equal(resume.snapshot().inverseLead, leads[1], 'lead survives reload');
});

test('no pair within two ordinary wins after a Power lesson or transfer', () => {
  const f = fixture('addition', {enabled:['addition','cancellation'], dueAt:2,
    inverseRange: () => ({lower:0,upper:20})});
  const model = f.reload();
  const leads = [];
  // Natural cadence: lesson after win 2, its transfer next, so the
  // transfer completes at win 4 and win 5 is only one ordinary win
  // later — no pair may start there, and nothing is consumed.
  driveToWins(f, model, 5, leads);
  assert.equal(model.journey().active, null, 'no pair one ordinary win after a transfer');
  assert.equal(model.snapshot().inversePairs, 0, 'the spacing window consumes no pair');
  assert.equal(leads.length, 0);
  // Win 6 is the first slot where the spacing rule can hold after
  // that cadence (two ordinary wins since the transfer), and the
  // pair commits there — before the fix the slot was win 5, so a
  // pair could not appear until exercise 16 and never appeared in
  // a 15-win session (scheduler audit, 2026-12-25).
  driveToWins(f, model, 6, leads);
  assert.equal(model.journey().active.inverse, 1, 'pair committed at win 6 once spacing is satisfied');
  assert.equal(model.snapshot().inversePairs, 1);
  assert.equal(model.snapshot().inverseLead, model.journey().active.operation,
    'the committed pair records its lead operation');
  driveToWins(f, model, 7, leads);
  assert.equal(leads.length, 1, 'the recorded lead is the pair that was played');
  assert.equal(leads[0], model.snapshot().inverseLead);
});

/* ---- 2026-12-25 pattern rework: Super rotation, Pattern Play
 * state, and the upgrade discard. */

const PatternPlay = require('./pattern-play.js');

function driveOrdinary(f, model, count, modes) {
  for (let i = 0; i < count; i++) {
    const journey = model.journey();
    let exercise;
    if (journey.active) {
      exercise = model.start({ ...journey.active, resume: true });
    } else if (journey.obligation) {
      exercise = journey.obligation.kind === 'power'
        ? model.start({ ...f.lesson, kind: 'power' })
        : model.start({ ...f.practice, kind: 'transfer' });
    } else {
      exercise = model.start({ kind: 'ordinary', operation: 'addition', a: 8, b: 1 });
    }
    if (exercise.kind === 'ordinary') modes.push(exercise.mode);
    const win = model.complete(exercise.id,
      f.outcome(exercise, exercise.mode === 'super'));
    assert.ok(win, 'every driven exercise completes');
    model.settle(win.id, 'presented');
  }
}

test('Super rotation: deterministic cadence, never back-to-back, at most one in five', () => {
  const f = fixture('addition', { dueAt: 1000 });
  const model = f.reload();
  const modes = [];
  driveOrdinary(f, model, 60, modes);
  const supers = modes.map((mode, i) => mode === 'super' ? i : -1)
    .filter(i => i >= 0);
  assert.ok(supers.length >= 10, 'Supers recur across a long run');
  for (let k = 1; k < supers.length; k++) {
    assert.ok(supers[k] - supers[k - 1] >= 5,
      'at least four ordinary exercises separate two Supers');
  }
  for (let i = 0; i + 5 <= modes.length; i++) {
    assert.ok(modes.slice(i, i + 5).filter(m => m === 'super').length <= 1,
      'at most one Super in any five consecutive ordinary exercises');
  }
  /* Deterministic: a fresh session replays the identical cadence. */
  const f2 = fixture('addition', { dueAt: 1000 });
  const modes2 = [];
  driveOrdinary(f2, f2.reload(), 60, modes2);
  assert.deepEqual(modes2, modes);
});

test('Super rotation: independent answers off yields zero Supers', () => {
  const f = fixture('addition', { dueAt: 1000, mentalAnswer: () => false });
  const model = f.reload();
  const modes = [];
  driveOrdinary(f, model, 30, modes);
  assert.equal(modes.filter(m => m === 'super').length, 0);
  assert.equal(model.snapshot().superNext, false);
});

test('Super rotation: a flag set while enabled is cleared unused when answers turn off', () => {
  let independent = true;
  const f = fixture('addition', { dueAt: 1000,
    mentalAnswer: () => independent });
  const model = f.reload();
  const modes = [];
  driveOrdinary(f, model, 4, modes);
  assert.equal(model.snapshot().superNext, true,
    'flag armed once four ordinary wins separate from the last Super');
  independent = false;
  driveOrdinary(f, model, 6, modes);
  assert.equal(modes.filter(m => m === 'super').length, 0,
    'no Super starts while independent answers are off');
  assert.equal(model.snapshot().superNext, false, 'stale flag consumed, not banked');
});

test('Super rotation: Inverse takes precedence on a shared slot', () => {
  /* The shared slot is win 6 after the natural Power cadence:
   * the transfer lands at win 4, ordinary wins 5 and 6 satisfy
   * both the pair's spacing rule and Super's four-ordinary-wins
   * cadence on the same completion. */
  const f = fixture('addition', { enabled: ['addition', 'cancellation'],
    dueAt: 2, rand: () => 0.99,
    inverseRange: () => ({ lower: 0, upper: 20 }) });
  const model = f.reload();
  const modes = [];
  driveOrdinary(f, model, 6, modes);
  const journey = model.journey();
  assert.equal(journey.active && journey.active.inverse, 1,
    'the win-6 slot belongs to the inverse pair');
  assert.equal(model.snapshot().superNext, false,
    'Super defers: no flag banked alongside a committed pair');
  /* And a Super never starts immediately after the pair either:
   * the exercise following stage 2 is ordinary, and only the one
   * after that may be a Super. */
  driveOrdinary(f, model, 2, modes);
  assert.equal(model.snapshot().superNext, false,
    'no Super flag on the stage-2 completion itself');
  driveOrdinary(f, model, 1, modes);
  assert.notEqual(modes[modes.length - 1], 'super',
    'the exercise after the pair is ordinary');
  driveOrdinary(f, model, 1, modes);
  assert.equal(modes[modes.length - 1], 'super',
    'Super follows once one ordinary exercise separates it from the pair');
});

test('Super rotation: Power/transfer spacing parity — no flag at spacing 0 or 1, flag at 2', () => {
  /* Seeded so the cadence is already earned (superSince 2, two
   * ordinary wins from the four-win threshold) while the spacing
   * counter starts at 0, and the first Power lesson falls due on
   * the second win (dueIn 2): the flag must stay unset through
   * the Power lesson and its transfer (spacing 0 at both
   * completions, superSince already >= 4), stay unset after one
   * ordinary win (spacing 1), and arm only after the second
   * ordinary win (spacing 2). */
  const f = fixture('addition', { initial: {
    wins: 0, powerCount: 0, pending: false, collection: [], dueIn: 2,
    pattern: ledger.createState(), superSince: 2, inverseSpacing: 0 } });
  const model = f.reload();
  const modes = [];
  driveOrdinary(f, model, 2, modes);
  assert.equal(model.snapshot().superSince, 4,
    'cadence earned: four ordinary exercises since the last Super');
  assert.equal(model.snapshot().superNext, false,
    'no flag alongside the Power obligation the second win created');
  driveOrdinary(f, model, 1, modes); // the Power lesson itself
  assert.equal(model.snapshot().inverseSpacing, 0,
    'the Power lesson completion resets the spacing counter');
  assert.equal(model.snapshot().superNext, false,
    'flag NOT set at inverseSpacing 0 even with superSince >= 4');
  driveOrdinary(f, model, 1, modes); // the transfer
  assert.equal(model.snapshot().inverseSpacing, 0,
    'the transfer completion resets the spacing counter again');
  assert.equal(model.snapshot().superNext, false,
    'flag NOT set on the transfer completion either');
  driveOrdinary(f, model, 1, modes);
  assert.equal(model.snapshot().inverseSpacing, 1, 'one ordinary win since the transfer');
  assert.equal(model.snapshot().superNext, false,
    'flag NOT set at inverseSpacing 1 even with superSince >= 4');
  driveOrdinary(f, model, 1, modes);
  assert.equal(model.snapshot().inverseSpacing, 2, 'two ordinary wins since the transfer');
  assert.equal(model.snapshot().superNext, true,
    'flag set once inverseSpacing reaches 2');
  driveOrdinary(f, model, 1, modes);
  assert.equal(modes[modes.length - 1], 'super',
    'the armed flag deals the Super on the next ordinary exercise');
});

test('patternPlayUpdate mutates only the pattern-play state', () => {
  const f = fixture('addition', { patternPlay: PatternPlay });
  const model = f.reload();
  const placed = model.patternPlayUpdate(play => PatternPlay.place(play,
    'celebrations/star', () => 0.5));
  assert.equal(placed.placed, true);
  model.patternPlayUpdate(play => PatternPlay.place(play,
    'celebrations/heart', () => 0.5));
  const snap = model.snapshot();
  assert.deepEqual(snap.patternPlay.icons,
    ['celebrations/star', 'celebrations/heart']);
  assert.deepEqual(snap.collection, [], 'pattern editing never touches the counter');
  assert.equal(snap.wins, 0);
  const removed = model.patternPlayUpdate(play => PatternPlay.undo(play));
  assert.equal(removed, 'celebrations/heart');
  assert.deepEqual(model.snapshot().patternPlay.icons, ['celebrations/star']);
  assert.deepEqual(model.snapshot().collection, [],
    'Undo never changes the counter');
});

test('upgrade discard: old stamp pattern cleared once, counter and config preserved', () => {
  const initial = {
    dueIn: 5,
    pattern: { version: 2, nextSeq: 3, eligibleCount: 2,
      events: [
        { seq: 1, stamp: 'star', status: 'collected', collectedSeq: 1 },
        { seq: 2, stamp: 'regroup', status: 'active' }
      ],
      candidate: null, invitation: null, exploration: false,
      explorationResponsive: false, pendingChoice: null },
    collection: ['star']
  };
  const f = fixture('addition', { patternPlay: PatternPlay, initial });
  const model = f.reload();
  const snap = model.snapshot();
  assert.deepEqual(snap.pattern.events.map(e => e.stamp), ['star'],
    'the active stamp-built pattern is discarded');
  assert.deepEqual(snap.collection, ['star'], 'the rewards counter is preserved');
  assert.equal(snap.patternPlay.version, 2, 'fresh pattern-play state stored');
  assert.deepEqual(snap.patternPlay.icons, []);
  /* Once only: with a current-version pattern-play state stored,
   * a later load keeps whatever the ledger holds — here a real
   * active event recorded through the ledger itself. */
  const saved = structuredClone(snap);
  const grown = ledger.normalizeState(saved.pattern, saved.collection);
  ledger.recordWin(grown, { stamp: 'star', eligible: true },
    { alphabet: ['star', 'regroup', 'chest'], rand: () => 0.25 });
  saved.pattern = grown;
  assert.equal(saved.pattern.events.filter(e => e.status === 'active').length, 1);
  const f2 = fixture('addition', { patternPlay: PatternPlay, initial: saved });
  const snap2 = f2.reload().snapshot();
  assert.equal(snap2.pattern.events.filter(e => e.status === 'active').length, 1,
    'the discard never repeats');
});
