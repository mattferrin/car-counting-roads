'use strict';
/* Solve acceptance — the unified planner's tick-list, exercised
 * as drives at the two seams the build shipped: the session
 * seam (solve-session + solve-plan + solve-planner, in a jsdom
 * window like solve-plan.test.cjs) and the math directive seam
 * (quest-progression's requestGuided, the fixture pattern of
 * quest-progression.test.cjs). The tick items are the
 * proposal's acceptance list, one assertion cluster each:
 * entry deal, no repeats, lesson-by-5 with its practice
 * chained, pair complete by 10, Super's position rule,
 * the guided cluster cap, coverage inside the window,
 * direction balance, the two premises at the seam, the
 * served correction, and the directive door's raising,
 * deferral and request-clearing. The 10,000-session
 * distribution proof lives in solve-planner.test.cjs; this
 * suite is the by-hand tick-list over one long session.
 * Run: NODE_PATH=<jsdom> node solve-acceptance.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const QR = require('./quest-range.js');
const SP = require('./solve-planner.js');
const ELIG = SP.guidedEligibility(QR, { lower: 0, upper: 20 },
  ['addition', 'cancellation']);
const GUIDED = ['power-lesson', 'power-practice', 'inverse-1', 'inverse-2'];
const ORDINARY = ['add', 'sub', 'count-enc', 'count-dec',
  'word-enc', 'word-dec', 'shapes-enc', 'shapes-dec'];

/* ---- the long session: 24 boundaries, all subjects on ---- */
{
  const dom = new JSDOM('', { url: 'https://mathachoo.com/test/games.html',
    runScripts: 'dangerously' });
  const w = dom.window;
  w.eval(read('solve-planner-table.js'));
  w.eval(read('solve-planner.js'));
  w.eval(read('solve-session.js'));
  w.eval(read('solve-plan.js'));
  const S = w.SolveSession;
  const plan = () => S.read();
  const CFG = { mathOperations: ['addition', 'cancellation'],
    countOperations: ['encoding', 'decoding'],
    wordOperations: ['encoding', 'decoding'],
    shapesOperations: ['find-shape', 'find-name'],
    guided: true, powerEligible: ELIG.power, pairEligible: ELIG.pair,
    superEnabled: true, rng: mulberry32(20261230) };
  S.begin({ subjects: { arithmetic: true, counting: true, words: true,
      shapes: true },
    mathPage: 'addition-quest.html', theme: 'cars', wordMode: 'encoding',
    countMode: 'encoding', plannerCfg: CFG,
    firstDeal: { subject: 'numbers', direction: 'addition' } });

  const deals = [plan().deal];
  eq(deals[0].slot, 1, 'tick 1: the session opens at slot 1');
  ok(!GUIDED.includes(deals[0].type) && deals[0].kind === 'ordinary',
    'tick 1: slot 1 is an ordinary exercise (the entry deal)');

  /* What a page reports for a numbers deal, in the journey's
   * own vocabulary (the twins report the completed exercise's
   * facts): the planner kind translated back — lesson is the
   * journey's 'power', practice its 'transfer', pair halves
   * carry their inverse step. */
  const numbersServed = (deal) => deal.kind === 'lesson'
    ? { kind: 'power', operation: deal.operation }
    : deal.kind === 'practice'
      ? { kind: 'transfer', operation: deal.operation }
      : deal.kind === 'pair-1' || deal.kind === 'pair-2'
        ? { kind: 'ordinary', operation: deal.operation,
            inverse: deal.kind === 'pair-1' ? 1 : 2 }
        : { kind: 'ordinary', operation: deal.operation };

  let subject = 'numbers';
  const modes = { numbers: 'addition', counting: 'encoding',
    words: 'encoding', shapes: 'find-shape' };
  for (let i = 0; i < 23; i++) {
    const standing = plan().deal;
    const info = { page: 'addition-quest.html', theme: 'cars', snapshot: null,
      served: standing.subject === 'numbers'
        ? numbersServed(standing)
        : { type: standing.type } };
    if (subject === 'words') {
      info.wordMode = modes.words;
      info.wordOps = { encoding: true, decoding: true };
    }
    if (subject === 'counting') {
      info.countMode = modes.counting;
      info.countOps = { encoding: true, decoding: true };
    }
    S.advanceFrom(subject, info);
    const deal = plan().deal;
    deals.push(deal);
    subject = deal.subject;
    modes[deal.subject] = deal.direction;
  }
  eq(deals.length, 24, 'the drive dealt 24 exercises');

  for (let i = 1; i < deals.length; i++) {
    ok(deals[i].type !== deals[i - 1].type,
      'tick 2: no type twice in a row (slots ' + i + '/' + (i + 1) + ')');
  }
  const firstOf = (t) => deals.findIndex((d) => d.type === t);
  ok(firstOf('power-lesson') >= 0 && firstOf('power-lesson') < 5,
    'tick 3: the first Power lesson lands by slot 5');
  eq(deals[firstOf('power-lesson') + 1].type, 'power-practice',
    'tick 3: the practice chains immediately behind its lesson');
  ok(firstOf('inverse-1') >= 0 && firstOf('inverse-1') < 10,
    'tick 4: the first Inverse pair opens by slot 10');
  eq(deals[firstOf('inverse-1') + 1].type, 'inverse-2',
    'tick 4: the pair completes on the very next slot');
  for (let s = 5; s <= 20; s += 5) {
    const at = deals[s - 1], next = deals[s];
    ok(at.super === true || (next && next.super === true),
      'tick 5: Super stands on slot ' + s + ' or shifts one past a chain step');
    ok(!(at.super && GUIDED.includes(at.type) && at.type !== 'power-lesson'
        && at.type !== 'inverse-1'),
      'tick 5: Super never rides a chain step (slot ' + s + ')');
  }
  for (let i = 0; i + 5 <= deals.length; i++) {
    const guided = deals.slice(i, i + 5)
      .filter((d) => GUIDED.includes(d.type)).length;
    ok(guided <= 3, 'tick 6: at most 3 guided in the 5-window at slot ' +
      (i + 1));
  }
  for (const t of ORDINARY) {
    ok(firstOf(t) >= 0 && firstOf(t) < 14,
      'tick 7: ' + t + ' is served inside the coverage window (14)');
  }
  for (const subj of ['numbers', 'counting', 'words', 'shapes']) {
    const dirs = {};
    for (const d of deals) {
      if (d.subject === subj) dirs[d.direction] = (dirs[d.direction] || 0) + 1;
    }
    const counts = Object.values(dirs);
    if (counts.length === 2) {
      ok(Math.abs(counts[0] - counts[1]) <= 2,
        'tick 8: ' + subj + ' directions stay near balance (' +
        counts.join('/') + ')');
    }
  }

  /* Premise 1 at the seam: a shown word enters the debt
   * queue; the pick at its type's standing deal is the debt
   * item, and serving it clears the debt. */
  S.noteShown('words', 'decoding', 'zebra');
  let guard = 0;
  while (plan().deal.type !== 'word-dec' && guard++ < 14) {
    const standing = plan().deal;
    S.advanceFrom(standing.subject, { page: 'addition-quest.html',
      theme: 'cars', snapshot: null,
      served: standing.subject === 'numbers'
        ? numbersServed(standing)
        : { type: standing.type },
      wordMode: 'decoding', wordOps: { encoding: true, decoding: true },
      countMode: 'encoding', countOps: { encoding: true, decoding: true } });
  }
  eq(plan().deal.type, 'word-dec',
    'tick 9: a words-decoding deal arrives inside the debt window');
  eq(S.planPick('words'), 'zebra',
    'tick 9: the shown item is the pick at its standing deal');
  S.advanceFrom('words', { page: 'word-quest.html', theme: 'cars',
    snapshot: null, wordMode: 'decoding',
    wordOps: { encoding: true, decoding: true },
    served: { type: 'word-dec', itemId: 'zebra' } });
  ok(S.planPick('words') !== 'zebra',
    'tick 9: serving the item clears its shown debt');

  /* Premise 2 at the seam: expressed interest is the pick
   * when no debt stands — and it never moves a deal. */
  const dealBefore = JSON.stringify(plan().deal);
  S.noteInterest('counting', 'encoding', 'seven');
  eq(JSON.stringify(plan().deal), dealBefore,
    'tick 10: interest alone never changes the standing deal');
  guard = 0;
  while (plan().deal.type !== 'count-enc' && guard++ < 14) {
    const standing = plan().deal;
    S.advanceFrom(standing.subject, { page: 'addition-quest.html',
      theme: 'cars', snapshot: null,
      served: standing.subject === 'numbers'
        ? numbersServed(standing)
        : { type: standing.type },
      wordMode: 'encoding', wordOps: { encoding: true, decoding: true },
      countMode: 'encoding', countOps: { encoding: true, decoding: true } });
  }
  eq(plan().deal.type, 'count-enc',
    'tick 10: a counting-encoding deal arrives');
  eq(S.planPick('counting'), 'seven',
    'tick 10: the interested item is the pick at its standing deal');
  eq(S.planPick('words'), null,
    'tick 10: no pick stands for a subject the deal does not name');

  /* The served correction: a math page that served the other
   * operation moves the planner's counts to the actual. */
  guard = 0;
  while (plan().deal.subject !== 'numbers' && guard++ < 14) {
    const standing = plan().deal;
    S.advanceFrom(standing.subject, { page: 'addition-quest.html',
      theme: 'cars', snapshot: null,
      served: standing.subject === 'numbers'
        ? numbersServed(standing)
        : { type: standing.type },
      wordMode: 'encoding', wordOps: { encoding: true, decoding: true },
      countMode: 'encoding', countOps: { encoding: true, decoding: true } });
  }
  eq(plan().deal.subject, 'numbers', 'tick 11: a numbers deal arrives');
  const dealtType = plan().deal.type;
  const otherOp = dealtType === 'add' ? 'cancellation' : 'addition';
  const otherType = dealtType === 'add' ? 'sub' : 'add';
  const before = plan().planner.state.served[otherType] || 0;
  S.advanceFrom('numbers', { page: 'addition-quest.html', theme: 'cars',
    snapshot: null, served: { kind: 'ordinary', operation: otherOp } });
  eq(plan().planner.state.served[otherType], before + 1,
    'tick 11: the ledger follows the operation actually served');
}

/* ---- direction balance, single subject (D2 exact) ---- */
{
  const dom = new JSDOM('', { url: 'https://mathachoo.com/test/games.html',
    runScripts: 'dangerously' });
  const w = dom.window;
  w.eval(read('solve-planner-table.js'));
  w.eval(read('solve-planner.js'));
  w.eval(read('solve-session.js'));
  w.eval(read('solve-plan.js'));
  const S = w.SolveSession;
  S.begin({ subjects: { words: true }, mathPage: 'addition-quest.html',
    theme: 'cars', wordMode: 'encoding',
    plannerCfg: { mathOperations: [], countOperations: [],
      wordOperations: ['encoding', 'decoding'], shapesOperations: [],
      guided: false, powerEligible: false, pairEligible: false,
      superEnabled: false, rng: mulberry32(7) },
    firstDeal: { subject: 'words', direction: 'encoding' } });
  const counts = { encoding: 0, decoding: 0 };
  for (let i = 0; i < 20; i++) {
    const deal = S.read().deal;
    counts[deal.direction]++;
    S.advanceFrom('words', { page: 'word-quest.html', theme: 'cars',
      snapshot: null, wordMode: deal.direction,
      wordOps: { encoding: true, decoding: true },
      served: { type: deal.type } });
  }
  ok(Math.abs(counts.encoding - counts.decoding) <= 1,
    'tick 8b: single-subject directions differ by at most one (' +
    counts.encoding + '/' + counts.decoding + ')');
}

/* ---- the directive seam: raising, deferral, requests ---- */
{
  const ledger = require('./pattern-victories.js');
  const { create } = require('./quest-progression.js');
  let saved = null;
  const model = () => create({ ledger,
    initial: saved || { dueIn: 99 }, operation: 'addition',
    stampFor: () => 'star', inverseRange: () => ({ lower: 0, upper: 20 }),
    planInverse: () => ({ ones: 3 }),
    enabledOperations: () => ['addition', 'cancellation'],
    patternPlay: null, rand: mulberry32(3),
    planPower: () => ({ a: 7, b: 5 }), planTransfer: () => ({ a: 17, b: 4 }),
    patternOptions: () => ({ alphabet: ['star'], rand: () => 0.25 }),
    load: () => saved, save: (state) => { saved = structuredClone(state); },
    storageAvailable: true });

  const m = model();
  eq(m.requestGuided('power', 'sideways'), false,
    'tick 12: an unknown operation raises nothing');
  eq(m.requestGuided('power', 'addition'), true,
    'tick 12: a dealt lesson is raised through the journey planner');
  const obligation = m.snapshot().journey.obligation;
  ok(!!obligation && obligation.kind === 'power',
    'tick 12: the raised lesson stands as a Power obligation');
  eq(m.requestGuided('power', 'cancellation'), false,
    'tick 12: a second raise is refused while an obligation stands');
  eq(m.requestGuided('inverse', 'addition'), true,
    'tick 13: a dealt pair first half plants its request');
  eq(saved.inverseRequested, true,
    'tick 13: the request stands on the session state');

  const fresh = model();
  const first = fresh.start({ kind: 'power', operation: 'addition',
    a: 7, b: 5 });
  ok(!!first, 'tick 13: the raised lesson is the exercise that starts');
  const win = fresh.complete(first.id, { ...first, remaining: 0,
    answer: 12 });
  ok(!!win, 'tick 13: the raised lesson completes');
  fresh.settle(win.id, 'presented');
  const practice = fresh.start({ kind: 'transfer',
    operation: 'addition', a: 17, b: 4 });
  ok(!!practice, 'tick 13: the practice follows its lesson');
  const pWin = fresh.complete(practice.id, { ...practice,
    remaining: 0, answer: 21 });
  ok(!!pWin, 'tick 13: the practice completes');
  fresh.settle(pWin.id, 'presented');
  /* The pair's spacing rule (never within two ordinary wins
   * of a Power completion) means the request fires at the
   * second ordinary completion behind the lesson, not the
   * first — the request stands until then, consuming
   * nothing. */
  for (let k = 0; k < 2; k++) {
    const ordinary = fresh.start({ kind: 'ordinary',
      operation: 'addition', a: 3, b: 2 });
    ok(!!ordinary, 'tick 13: ordinary play resumes behind the lesson');
    const oWin = fresh.complete(ordinary.id, { ...ordinary,
      remaining: 0, answer: 5 });
    ok(!!oWin, 'tick 13: the ordinary exercise completes');
    fresh.settle(oWin.id, 'presented');
  }
  eq(saved.inverseRequested, false,
    'tick 13: the completion that schedules the pair clears the request');
  eq(saved.inversePairs, 1,
    'tick 13: the pair is scheduled by that completion');
}

console.log('solve-acceptance: ' + checks + ' checks passed');
