'use strict';
/* The Solve Planner's proof (proposal §6.1): the share/deadline
 * table pinned against the proposal's numbers, guided eligibility
 * cross-checked against QuestRange's own enumeration, and a
 * Monte-Carlo simulation — 10,000 sessions per configuration per
 * session length {10, 20, 40} — with the proposal's hard
 * guarantees asserted inside EVERY session (first-service
 * deadlines, coverage window, chain adjacency, the guided
 * cluster cap, no type twice in a row, Super's position and
 * shift rule), plus the aggregate distribution compared with the
 * table. Deterministic: every session runs on a seeded RNG.
 * Run: node solve-planner.test.cjs */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const SP = require('./solve-planner.js');
const QR = require('./quest-range.js');

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BOTH = ['addition', 'cancellation'];
const ENC_DEC = ['encoding', 'decoding'];
const SHAPES_OPS = ['find-shape', 'find-name'];

function cfg(over) {
  return Object.assign({ mathOperations: [], countOperations: [],
    wordOperations: [], shapesOperations: [], guided: false,
    powerEligible: false, pairEligible: false, superEnabled: true,
    rng: mulberry32(1) }, over);
}
function guidedCfg(over) {
  const range = (over && over.range) || { lower: 0, upper: 20 };
  const math = (over && over.mathOperations) || BOTH;
  const e = SP.guidedEligibility(QR, range, math);
  return cfg(Object.assign({ guided: true, powerEligible: e.power,
    pairEligible: e.pair }, over));
}

test('table: all-enabled shares are the proposal numbers', () => {
  const t = SP.deriveTable(guidedCfg({ mathOperations: BOTH,
    countOperations: ENC_DEC, wordOperations: ENC_DEC }));
  assert.equal(t.window, 10);
  const share = {};
  t.types.forEach((x) => { share[x.key] = x.share; });
  ['add', 'sub', 'count-enc', 'count-dec', 'word-enc', 'word-dec']
    .forEach((k) => assert.ok(Math.abs(share[k] - 0.10) < 1e-9, k));
  assert.ok(Math.abs(share['power-lesson'] - 0.10) < 1e-9);
  assert.ok(Math.abs(share['power-practice'] - 0.10) < 1e-9);
  assert.ok(Math.abs(share['inverse-1'] - 0.10) < 1e-9);
  assert.ok(Math.abs(share['inverse-2'] - 0.10) < 1e-9);
});

test('table: Shapes on widens the window and splits the pool 8 ways', () => {
  const t = SP.deriveTable(guidedCfg({ mathOperations: BOTH,
    countOperations: ENC_DEC, wordOperations: ENC_DEC,
    shapesOperations: SHAPES_OPS }));
  assert.equal(t.window, 14);
  const ordinary = t.types.filter((x) => x.kind === 'ordinary');
  assert.equal(ordinary.length, 8);
  ordinary.forEach((x) => assert.ok(Math.abs(x.share - 0.075) < 1e-9, x.key));
});

test('table: renormalisation folds ineligible pools back', () => {
  /* Guided off: ordinary types take the whole session. */
  let t = SP.deriveTable(cfg({ wordOperations: ENC_DEC }));
  assert.equal(t.types.length, 2);
  t.types.forEach((x) => assert.ok(Math.abs(x.share - 0.5) < 1e-9));
  /* Power only (pair pool empty at maximum 10): the power unit
   * takes the whole guided pool. */
  t = SP.deriveTable(guidedCfg({ mathOperations: BOTH,
    range: { lower: 0, upper: 10 } }));
  const share = {};
  t.types.forEach((x) => { share[x.key] = x.share; });
  assert.ok(Math.abs(share['power-lesson'] - 0.20) < 1e-9);
  assert.ok(Math.abs(share['power-practice'] - 0.20) < 1e-9);
  assert.equal(share['inverse-1'], undefined);
  assert.ok(Math.abs(share.add - 0.30) < 1e-9);
  /* One operation off: no pair (a pair needs both operations). */
  t = SP.deriveTable(guidedCfg({ mathOperations: ['cancellation'],
    countOperations: ENC_DEC, wordOperations: ENC_DEC }));
  assert.equal(t.pair, false);
  assert.equal(t.power, true);
});

test('eligibility: the derivation agrees with brute force', () => {
  for (const upper of [10, 12, 13, 20, 50, 100]) {
    for (const lower of [0, 4, 10]) {
      const range = { lower, upper };
      if (upper < Math.max(1, lower)) continue;
      const e = SP.guidedEligibility(QR, range, BOTH);
      /* Pair: brute-force the pool's own definition. */
      assert.equal(e.pair, QR.inversePool(range).length > 0,
        `pair at ${lower}-${upper}`);
      /* Power: at least two distinct ten-crossing legal problems
       * in some enabled operation, stated independently. */
      let power = false;
      for (const op of BOTH) {
        const seen = new Set();
        for (let a = Math.max(1, lower); a <= upper; a++) {
          for (let b = 1; b <= upper; b++) {
            if (!QR.isLegalOrdinary(op, a, b, range)) continue;
            if (!QR.hasOnesRegrouping(op, a, b)) continue;
            seen.add(a + ':' + b);
          }
        }
        if (seen.size >= 2) power = true;
      }
      assert.equal(e.power, power, `power at ${lower}-${upper}`);
    }
  }
  /* The documented edges: a maximum of 10 empties the pair pool;
   * a lower bound of 4 never fires it. */
  assert.equal(SP.guidedEligibility(QR, { lower: 0, upper: 10 }, BOTH).pair, false);
  assert.equal(SP.guidedEligibility(QR, { lower: 4, upper: 100 }, BOTH).pair, false);
});

/* ---------- the simulation ---------- */

const CONFIGS = {
  'all-enabled': guidedCfg({ mathOperations: BOTH,
    countOperations: ENC_DEC, wordOperations: ENC_DEC }),
  'shapes-on': guidedCfg({ mathOperations: BOTH,
    countOperations: ENC_DEC, wordOperations: ENC_DEC,
    shapesOperations: SHAPES_OPS }),
  'words-only': cfg({ wordOperations: ENC_DEC }),
  'numbers-only': guidedCfg({ mathOperations: BOTH }),
  'aliya-max-10': guidedCfg({ mathOperations: BOTH,
    countOperations: ENC_DEC, wordOperations: ENC_DEC,
    range: { lower: 0, upper: 10 } }),
  'one-op-off': guidedCfg({ mathOperations: ['cancellation'],
    countOperations: ENC_DEC, wordOperations: ENC_DEC }),
};
const LENGTHS = [10, 20, 40];
const SESSIONS = 10000;

function runSession(config, length, seed) {
  const c = Object.assign({}, config, { rng: mulberry32(seed) });
  const planner = SP.create(c);
  const deals = [];
  for (let i = 0; i < length; i++) {
    const d = planner.deal();
    assert.ok(d, 'a deal for every slot');
    deals.push(d);
  }
  return { deals, table: planner.table };
}

function assertFlow(deals, label) {
  assert.equal(deals[0].kind, 'ordinary', `${label}: exercise 1 is ordinary`);
  for (let i = 0; i < deals.length; i++) {
    const d = deals[i];
    if (i > 0) {
      assert.notEqual(d.type, deals[i - 1].type,
        `${label}: no type twice in a row (slot ${d.slot})`);
    }
    /* Chain adjacency: a lesson's practice and a pair's second
     * half are the very next slot (a chain cut by the session's
     * end is owed, not broken). */
    if (d.kind === 'lesson' && i + 1 < deals.length) {
      assert.equal(deals[i + 1].kind, 'practice',
        `${label}: practice follows lesson at slot ${d.slot}`);
    }
    if (d.kind === 'pair-1' && i + 1 < deals.length) {
      assert.equal(deals[i + 1].kind, 'pair-2',
        `${label}: pair completes at slot ${d.slot}`);
    }
    /* Super: never on a chain step; on its 5th-slot position or
     * shifted exactly one slot past a chain step. */
    if (d.super) {
      assert.ok(d.kind !== 'practice' && d.kind !== 'pair-2',
        `${label}: no Super on a chain step (slot ${d.slot})`);
      const onPosition = d.slot % SP.SUPER_EVERY === 0;
      const shifted = d.slot % SP.SUPER_EVERY === 1 && i > 0 &&
        (deals[i - 1].kind === 'practice' || deals[i - 1].kind === 'pair-2') &&
        (d.slot - 1) % SP.SUPER_EVERY === 0;
      assert.ok(onPosition || shifted,
        `${label}: Super on position or shifted (slot ${d.slot})`);
    }
  }
}

function assertCap(deals, label) {
  /* The cluster cap: at most 3 guided in any 5 consecutive. */
  for (let i = 0; i + 4 < deals.length; i++) {
    const guided = deals.slice(i, i + 5)
      .filter((d) => d.kind !== 'ordinary').length;
    assert.ok(guided <= 3, `${label}: cluster cap at slot ${i + 1}`);
  }
}

function assertCoverage(deals, table, label) {
  /* Every ordinary type by the window, and no gap between
   * servings (from slot 0) longer than the window. */
  table.types.filter((t) => t.kind === 'ordinary').forEach((t) => {
    let last = 0;
    deals.forEach((d) => {
      if (d.type === t.key) {
        assert.ok(d.slot - last <= table.window,
          `${label}: ${t.key} gap ${d.slot - last} within window ${table.window}`);
        last = d.slot;
      }
    });
    if (deals.length >= table.window) {
      assert.ok(last > 0, `${label}: ${t.key} served by the window`);
    }
  });
}

function assertGuidedDeadlines(deals, table, label) {
  if (table.power && deals.length >= SP.LESSON_FIRST) {
    const lessons = deals.filter((d) => d.kind === 'lesson');
    assert.ok(lessons.length > 0, `${label}: a lesson is served`);
    assert.ok(lessons[0].slot <= SP.LESSON_FIRST,
      `${label}: first lesson by slot ${SP.LESSON_FIRST}`);
    let last = 0;
    lessons.forEach((d) => {
      assert.ok(d.slot - last <= SP.LESSON_GAP,
        `${label}: lesson gap within ${SP.LESSON_GAP}`);
      last = d.slot;
    });
  }
  if (table.pair && deals.length >= SP.PAIR_FIRST) {
    const pairs = deals.filter((d) => d.kind === 'pair-2');
    assert.ok(pairs.length > 0, `${label}: a pair completes`);
    assert.ok(pairs[0].slot <= SP.PAIR_FIRST,
      `${label}: first pair complete by slot ${SP.PAIR_FIRST}`);
    let last = 0;
    pairs.forEach((d) => {
      assert.ok(d.slot - last <= SP.PAIR_GAP,
        `${label}: pair gap within ${SP.PAIR_GAP}`);
      last = d.slot;
    });
  }
}

function assertSession(deals, table, label) {
  assertFlow(deals, label);
  assertCap(deals, label);
  assertCoverage(deals, table, label);
  assertGuidedDeadlines(deals, table, label);
}

test('simulation: 10,000 sessions per configuration hold every guarantee', () => {
  const report = [];
  for (const [name, config] of Object.entries(CONFIGS)) {
    for (const length of LENGTHS) {
      const totals = {};
      let superCount = 0;
      for (let s = 0; s < SESSIONS; s++) {
        const seed = name.length * 1000003 + length * 100003 + s * 97 + 11;
        const { deals, table } = runSession(config, length, seed);
        assertSession(deals, table, `${name}/${length}/#${s}`);
        deals.forEach((d) => {
          totals[d.type] = (totals[d.type] || 0) + 1;
          if (d.super) superCount++;
        });
      }
      if (length === 40) {
        /* Distribution vs the table: the MEAN share across
         * sessions must sit within 2.5 points of the table. */
        const table = SP.deriveTable(config);
        const slots = SESSIONS * length;
        const deltas = table.types.map((t) => {
          const mean = (totals[t.key] || 0) / slots;
          return `${t.key} ${mean.toFixed(3)} vs ${t.share.toFixed(3)}`;
        });
        table.types.forEach((t) => {
          const mean = (totals[t.key] || 0) / slots;
          assert.ok(Math.abs(mean - t.share) <= 0.025,
            `${name}: ${t.key} mean share ${mean.toFixed(3)} vs table ${t.share}`);
        });
        const expectedSuper = config.superEnabled ? length / SP.SUPER_EVERY : 0;
        assert.ok(Math.abs(superCount / SESSIONS - expectedSuper) <= 1,
          `${name}: Super count ${superCount / SESSIONS} vs ${expectedSuper}`);
        report.push(`${name}: ${deltas.join('; ')}`);
      }
    }
  }
  console.log('SIMULATION DISTRIBUTION (40-slot sessions, mean share vs table)\n' +
    report.join('\n'));
});

test('D2: direction counts inside a subject never drift apart', () => {
  /* Single-subject pairs: within 1 after any session. */
  for (const [name, config] of Object.entries({
    'words-only': CONFIGS['words-only'],
    'numbers-only': CONFIGS['numbers-only'],
  })) {
    for (let s = 0; s < 200; s++) {
      const { deals } = runSession(config, 40, 777 + s);
      const pairs = {};
      deals.filter((d) => d.kind === 'ordinary').forEach((d) => {
        pairs[d.subject] = pairs[d.subject] || {};
        pairs[d.subject][d.direction] = (pairs[d.subject][d.direction] || 0) + 1;
      });
      Object.values(pairs).forEach((counts) => {
        const v = Object.values(counts);
        if (v.length === 2) {
          assert.ok(Math.abs(v[0] - v[1]) <= 1, `${name}: D2 split ${v}`);
        }
      });
    }
  }
});

test('premise 1: a shown item is served by its deadline', () => {
  const planner = SP.create(cfg({ wordOperations: ENC_DEC,
    rng: mulberry32(42) }));
  planner.deal(); planner.deal();
  planner.noteShown('words', 'decoding', 'rabbit');
  const due = planner.state().shown['words:rabbit'].due;
  assert.equal(due, 2 + SP.SHOWN_WINDOW);
  let servedAt = null;
  for (let i = 0; i < 20 && servedAt === null; i++) {
    const d = planner.deal();
    if (d.type === 'word-dec' && planner.shownPick('words', 'decoding') === 'rabbit') {
      servedAt = d.slot;
    }
  }
  assert.ok(servedAt !== null && servedAt <= due,
    `shown item's type dealt by its deadline (slot ${servedAt} <= ${due})`);
  planner.noteItemServed('words', 'rabbit');
  assert.equal(planner.state().shown['words:rabbit'], undefined);
  assert.equal(planner.shownPick('words', 'decoding'), null);
});

test('premise 2: interest boosts its type above the ledger, then clears', () => {
  const planner = SP.create(cfg({ mathOperations: BOTH,
    countOperations: ENC_DEC, wordOperations: ENC_DEC,
    rng: mulberry32(7) }));
  planner.deal();
  planner.noteInterest('counting', 'decoding', 7);
  planner.noteInterest('counting', 'decoding', 7);
  const d = planner.deal();
  assert.equal(d.type, 'count-dec', 'the boosted type is dealt next');
  assert.equal(planner.interestPick('counting', 'decoding'), 7);
  planner.noteItemServed('counting', 7);
  assert.equal(planner.interestPick('counting', 'decoding'), null);
});

test('firstDeal: the entry deal is the entry subject and direction', () => {
  const planner = SP.create(cfg({ mathOperations: BOTH,
    countOperations: ENC_DEC, wordOperations: ENC_DEC,
    firstDeal: { subject: 'words', direction: 'decoding' },
    rng: mulberry32(3) }));
  const d = planner.deal();
  assert.equal(d.type, 'word-dec');
  assert.equal(d.slot, 1);
  /* An entry direction the subject does not offer falls back
   * to the ordinary pick (the picker only ever names real
   * ones; the planner never invents a type for it). */
  const odd = SP.create(cfg({ wordOperations: ENC_DEC,
    firstDeal: { subject: 'words', direction: 'encoding' },
    rng: mulberry32(3) }));
  assert.equal(odd.deal().type, 'word-enc');
});

test('correctServed: the ledger follows what was actually served', () => {
  const c = cfg({ mathOperations: BOTH, guided: true,
    powerEligible: true, pairEligible: true });
  /* A dealt lesson the executor deferred (served ordinary
   * instead): the lesson is un-credited, its chain dissolves,
   * and the ordinary type takes the slot. */
  const a = SP.create(Object.assign({}, c, { rng: mulberry32(5) }));
  let dealt = null;
  for (let i = 0; i < 12 && !dealt; i++) {
    const d = a.deal();
    if (d.kind === 'lesson') dealt = d;
    else if (d.kind === 'practice' || d.kind === 'pair-2') continue;
  }
  assert.ok(dealt, 'a lesson is dealt within 12 slots');
  a.correctServed('add', 'addition');
  const st = a.state();
  assert.equal(st.served['power-lesson'], 0);
  assert.equal(st.chain, null, 'no practice is owed for a lesson that never happened');
  assert.equal(st.lastType, 'add');
  /* A standing obligation the executor served un-dealt (an
   * ordinary slot that was really a pair's first half): the
   * pair is credited and its second half is owed next. */
  const b = SP.create(Object.assign({}, c, { rng: mulberry32(5) }));
  b.deal();
  b.correctServed('inverse-1', 'cancellation');
  assert.equal(b.state().served['inverse-1'], 1);
  assert.deepEqual(b.state().chain, { step: 'pair-2', operation: 'cancellation' });
  assert.equal(b.deal().kind, 'pair-2', 'the owed second half is the next deal');
  /* Same type, different operation: only the counters move. */
  const d2 = SP.create(Object.assign({}, c, { rng: mulberry32(5) }));
  let lesson = null;
  for (let i = 0; i < 12 && !lesson; i++) {
    const d = d2.deal();
    if (d.kind === 'lesson') lesson = d;
  }
  const other = lesson.operation === 'addition' ? 'cancellation' : 'addition';
  d2.correctServed('power-lesson', other);
  assert.equal(d2.state().chain.operation, other);
  assert.equal(d2.state().lessonOps[other], 1);
});

test('state: snapshot and restore continue the same session', () => {
  /* The snapshot carries the planner's full state (the RNG is
   * the caller's and is not part of it — production injects
   * Math.random): after a restore the state is identical and
   * the combined session still holds every guarantee. */
  const c = cfg({ mathOperations: BOTH, countOperations: ENC_DEC,
    wordOperations: ENC_DEC, guided: true, powerEligible: true,
    pairEligible: true });
  const a = SP.create(Object.assign({}, c, { rng: mulberry32(99) }));
  const deals = [];
  for (let i = 0; i < 7; i++) deals.push(a.deal());
  const snap = a.snapshot();
  const b = SP.create(Object.assign({}, c, { rng: mulberry32(7) }), snap);
  assert.deepEqual(b.snapshot(), snap, 'restored state is the snapshot');
  for (let i = 0; i < 13; i++) deals.push(b.deal());
  assertSession(deals, b.table, 'restored');
});
