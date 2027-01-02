'use strict';
/* Unified mixed-operation Quest: two-page jsdom harness.
 * Boots the real quest pages with shared storage snapshots: one
 * page commits an exact exercise and records window.__questForward,
 * the other page boots from the snapshot and must resume that exact
 * problem — no redraw, no duplicate, no resume link. Math.random is
 * pinned to 0 before scripts load, so the scheduler's switch draw
 * (probability 0.5 after one problem) always switches; problem
 * planning still draws truthful category problems (scan fallback).
 * Run: NODE_PATH=<jsdom> node unified-quest.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const PV = require('./pattern-victories.js');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');
let activeVt = null; // virtual time: waitFor advances the active boot's clock

/* Migrated legacy level ranges; parent configuration now carries
 * the range itself, and URLs carry only the theme. */
const RANGES = { easy: { lower: 2, upper: 20 },
  medium: { lower: 10, upper: 50 }, big: { lower: 20, upper: 100 } };

const SESSION_KEY = 'counting-worlds:quest-profile:/test/:default';
const PROD_SESSION_KEY = 'counting-worlds:quest-profile:/:default';

function snapshotStorage(w) {
  const dump = (store) => {
    const out = {};
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      out[key] = store.getItem(key);
    }
    return out;
  };
  return { session: dump(w.sessionStorage), local: dump(w.localStorage) };
}

/* Production first paint: the theme resolver (inlined by the
 * assembler) and the bundle stack it leaves behind, run over
 * whatever config storage already holds — the same simulation
 * seedParentConfig performs for seeded boots. */
function runFirstPaint(w) {
  for (const name of ['theme-resolver.js', 'theme-bundle-cars.js',
    'theme-bundle-mermaids.js', 'theme-bundle-shared.js',
    'theme-runtime.js']) {
    w.eval(fs.readFileSync(name, 'utf8'));
  }
}

function boot(quest, options = {}) {
  const path = options.path || '/test/';
  const theme = options.theme || 'cars';
  const query = '?theme=' + theme;
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => {}); // jsdom cannot navigate; __questForward records it
  const dom = new JSDOM(fs.readFileSync(quest + '-quest.html', 'utf8'), {
    url: 'https://example.org' + path + quest + '-quest.html' + query,
    runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc,
  });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true, addEventListener() {} });
  const vt = installVirtualTime(w); activeVt = vt; // production durations, virtual clock
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {},
    speak: (u) => queueMicrotask(() => u.onend && u.onend()) };
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  w.Math.random = () => 0; // scheduler always switches after one problem
  w.__questProfile = 'default';
  if (options.storage) {
    /* Arrival/reload: the snapshot already carries the v2 parent
     * config and the committed journey; never reseed over it. */
    for (const [k, v] of Object.entries(options.storage.session || {})) {
      w.sessionStorage.setItem(k, v);
    }
    for (const [k, v] of Object.entries(options.storage.local || {})) {
      w.localStorage.setItem(k, v);
    }
    /* A snapshot boot must run first paint over the stored config
     * before the deferred stack, or the controllers boot with no
     * verdict at all — a state production never serves (theme
     * follow-up, 2027-01-02: the controllers no longer default
     * the slot to cars). */
    runFirstPaint(w);
  } else {
    /* Both operations enabled (the mixed journey is the point of
     * this suite) unless a case pins one via options.operations;
     * guided+free, independent answers on unless a case turns them
     * off in the parent config, a range covering the seeded problem,
     * and Power
     * cadence parked via dueIn unless a session/obligation says
     * otherwise. A specific problem is a committed active
     * exercise; mode null resumes directly as normal. */
    seedQuest(w, { path,
      operations: options.operations || { addition: true, cancellation: true },
      range: options.range || RANGES.medium,
      independentAnswers: options.independentAnswers !== false,
      session: options.session || baseSession(),
      sessionKey: options.sessionKey,
      active: options.active });
  }
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(fs.readFileSync(filename, 'utf8'));
  }
  return { dom, w, d, quest, vt, path, close: () => dom.window.close(),
    snapshot: () => snapshotStorage(w) };
}

async function waitFor(predicate, label) {
  for (let i = 0; i < 12000; i++) { // bounded: 300 virtual seconds
    if (predicate()) return;
    await activeVt.advance(25);
  }
  assert.fail('did not reach expected state: ' + (label || ''));
}
function sessionKeyOf(game) {
  return game.path && game.path.includes('/test/') ? SESSION_KEY : PROD_SESSION_KEY;
}
function sessionOf(game, key) {
  return JSON.parse(game.w.sessionStorage.getItem(
    key || (game.path && game.path.includes('/test/') ? SESSION_KEY : PROD_SESSION_KEY)));
}
function operands(game) {
  return [Number(game.d.querySelector('#eq-a').textContent),
    Number(game.d.querySelector('#eq-b').textContent)];
}
async function solveByGuess(game) {
  const { d } = game;
  const [a, b] = operands(game);
  const answer = game.quest === 'addition' ? a + b : a - b;
  if (d.querySelector('#keypad-sheet').hidden) {
    await waitFor(() => !d.querySelector('#i-know').disabled);
    d.querySelector('#i-know').click();
  }
  for (const digit of String(answer)) {
    d.querySelector('.keypad-key[data-digit="' + digit + '"]').click();
  }
  d.querySelector('.keypad-key[data-digit="ok"]').click();
  await waitFor(() => d.body.dataset.phase === 'complete', 'problem complete');
  const key = sessionKeyOf(game);
  if (sessionOf(game, key)?.journey?.presentation?.celebration === 'character') {
    await waitFor(() => !sessionOf(game, key).journey.presentation,
      'character celebration settles');
  }
  return [a, b];
}
async function solveByMoves(game) {
  const { d } = game;
  for (let i = 0; i < 80 && d.body.dataset.phase !== 'complete'; i++) {
    await waitFor(() => d.querySelectorAll('.choice-btn:not(:disabled)').length ||
      d.body.dataset.phase === 'complete', 'move available');
    const available = [...d.querySelectorAll('.choice-btn:not(:disabled)')];
    if (available.length) available.at(-1).click();
    await game.vt.advance(25);
  }
  assert.equal(d.body.dataset.phase, 'complete', 'solved by moves');
  const key = sessionKeyOf(game);
  if (sessionOf(game, key)?.journey?.presentation) {
    await waitFor(() => !sessionOf(game, key).journey.presentation,
      'presentation settles');
  }
}
async function advanceReview(game) {
  await waitFor(() => {
    const r = game.d.querySelector('#review-next');
    const anyChoice = [...game.d.querySelectorAll(
      '#celebrate-banner button[data-pattern-stamp]')]
      .some(b => !b.hidden && !b.disabled);
    const cont = game.d.querySelector('#new-mystery');
    return (r && !r.hidden && !r.disabled) || anyChoice ||
      (cont && !cont.hidden && !cont.disabled);
  }, 'review Next or choices ready');
  const r = game.d.querySelector('#review-next');
  if (r && !r.hidden && !r.disabled) { r.click(); return true; }
  return false;
}
function choiceButton(game, stamp) {
  return game.d.querySelector(
    '#celebrate-banner button[data-pattern-stamp="' + stamp + '"]');
}
function baseSession(overrides = {}) {
  return { wins: 0, powerCount: 0, dueIn: 99, interval: 6, pending: false,
    sincePower: 99, collection: [], pattern: PV.createState(),
    operationRun: { operation: null, count: 0 }, nextOrdinaryOperation: null,
    ...overrides };
}

(async () => {
  let checks = 0;

  // Source contract: both engines on both pages before power-of-ten,
  // and no resume-link string anywhere in the quest layer.
  for (const page of ['addition-quest.html', 'cancellation-quest.html']) {
    const html = fs.readFileSync(page, 'utf8');
    for (const engine of ['addition-engine.js', 'cancellation-engine.js']) {
      assert(html.includes(engine), page + ' loads ' + engine);
      assert(html.indexOf(engine) < html.indexOf('power-of-ten.js'),
        page + ': ' + engine + ' before power-of-ten.js');
    }
  }
  for (const src of ['addition-quest.js', 'cancellation-quest.js', 'power-of-ten.js']) {
    assert(!fs.readFileSync(src, 'utf8').includes('quest-resume-link'),
      src + ': no quest-resume-link');
    assert(!fs.readFileSync(src, 'utf8').includes('waiting in the other quest'),
      src + ': no waiting-in-the-other-quest copy');
  }
  checks++;

  // Range-aware category planning, cross-operation truthfulness:
  // every migrated range (Easy included) can offer both genuine
  // categories when star+regroup are attainable in it; chest is
  // an ordinary-distribution Super problem, never a genuine
  // category; the gentle cadence offers none.
  {
    const game = boot('addition', {
      active: { operation: 'addition', a: 47, b: 26, mode: null } });
    try {
      const POT = game.w.PowerOfTen;
      const QR = game.w.QuestRange;
      for (const op of ['addition', 'cancellation']) {
        for (const [name, range] of Object.entries(RANGES)) {
          assert.deepEqual([...POT.patternCategories(op, range, false)],
            ['star', 'regroup'], `${op} ${name} range offers both categories`);
          assert.deepEqual([...QR.patternCategories(op, range)],
            ['star', 'regroup'], `${op} ${name} QuestRange agrees`);
          assert(!POT.patternCategories(op, range, false).includes('chest'),
            'chest is never a genuine category');
          assert.deepEqual([...POT.patternCategories(op, range, true)], [],
            `${op} ${name} gentle cadence offers no pattern categories`);
          for (const stamp of ['star', 'regroup', 'chest']) {
            const p = POT.planCategoryProblem(op, range, stamp,
              { rand: () => 0.37 });
            assert(p, `${op} ${name} ${stamp} planned`);
            assert(p.a >= range.lower && p.a <= range.upper &&
              p.b >= range.lower && p.b <= range.upper,
              `${op} ${name} ${stamp} operands inside the range`);
            if (op === 'cancellation') assert(p.a >= p.b, 'subtraction bounds');
            if (stamp !== 'chest') {
              assert.equal(POT.stampFor(op, p.a, p.b, 'ordinary'), stamp,
                `${op} ${name} planned ${stamp} really earns ${stamp}`);
            }
          }
        }
        // A range where only one genuine category is attainable
        // suspends invitations; chest cannot rescue it.
        const narrow = { lower: 2, upper: 3 };
        assert.deepEqual([...POT.patternCategories(op, narrow, false)], [],
          `${op} narrow range suspends pattern categories`);
      }
    } finally { game.close(); }
    checks++;
  }

  // Pattern Rework: after the win the pattern screen is the only
  // continuation — no stamp choices anywhere, one pick from the
  // decoupled palette, then Next starts the scheduler-chosen
  // exercise (here: the other operation, forwarded exactly).
  {
    const game = boot('addition', {
      active: { operation: 'addition', a: 47, b: 26, mode: null } });
    let storage, activeId, planned;
    try {
      await solveByGuess(game);
      await advanceReview(game);
      await waitFor(() => game.d.body.classList.contains('pattern-entry') &&
        game.d.querySelector('.pattern-play-choice'),
        'pattern screen with palette after the win');
      for (const stamp of ['star', 'regroup', 'chest']) {
        assert.equal(choiceButton(game, stamp), null,
          'no ' + stamp + ' stamp choice exists after the rework');
      }
      assert.equal(sessionOf(game).nextOrdinaryOperation, 'cancellation',
        'scheduler switched the next ordinary operation');
      const pick = game.d.querySelector(
        '.pattern-play-choice[data-icon="worlds/rocket"]');
      assert(pick, 'palette offers the rocket');
      pick.click();
      let session = sessionOf(game);
      assert.equal(session.patternPlay.stash, 'worlds/rocket',
        'the tapped icon is stashed for the next exercise');
      assert.deepEqual(session.patternPlay.icons, [],
        'the tapped icon lands nothing yet (decision B)');
      assert.equal(session.wins, 1, 'the win counted exactly once');
      assert.equal(session.collection.length, 1,
        'the win counted exactly once in the rewards row; ' +
        'the stash counts nothing');
      const next = game.d.querySelector('#new-mystery');
      next.click();
      assert.equal(game.w.__questForward, 'cancellation-quest.html',
        'Next forwards with theme only, no a/b in URL');
      session = sessionOf(game);
      assert.equal(session.journey.active.operation, 'cancellation');
      assert.equal(session.journey.active.choice, null,
        'the next exercise is scheduler-chosen, never a pattern choice');
      activeId = session.journey.active.id;
      planned = { a: session.journey.active.a, b: session.journey.active.b };
      next.click(); // double tap
      assert.equal(sessionOf(game).journey.active.id, activeId,
        'double tap never duplicates the committed exercise');
      assert.equal(sessionOf(game).wins, 1, 'no extra win from the double tap');
      storage = game.snapshot();
    } finally { game.close(); }

    const arrived = boot('cancellation', { storage });
    try {
      assert.equal(arrived.w.__questForward, undefined, 'arrival page stays');
      assert.deepEqual(operands(arrived), [planned.a, planned.b],
        'exact planned problem resumed, not redrawn');
      assert.equal(sessionOf(arrived).journey.active.id, activeId,
        'same exercise id across the forward');
      const cue = arrived.d.querySelector('.operation-cue');
      assert(cue && !cue.hidden, 'arrival cue shown on operation switch');
      assert.match(cue.textContent, /Now taking away/, 'cue announces taking away');
      assert.equal(cue.dataset.operation, 'cancellation');
      const minusBadge = arrived.d.querySelector('.minus-badge');
      assert(minusBadge && minusBadge.querySelector('svg path[d="M5 12h14"]'),
        'subtraction board carries its operator medallion on the seam');
      assert(minusBadge.classList.contains('operator-pulse'),
        'medallion pulses in sync with the switch cue');
      assert(fs.readFileSync('power-of-ten.js', 'utf8')
        .includes('operationCueTimer = root.setTimeout(dismissCue, 2400)'),
        'cue stays readable for 2.4s, dismissing on first tap');
      await solveByGuess(arrived);
      assert.equal(sessionOf(arrived).wins, 2, 'resumed win counted exactly once');
      assert.deepEqual(sessionOf(arrived).patternPlay.icons,
        ['worlds/rocket'],
        'the stash chosen before the forward landed when the ' +
        'forwarded exercise completed on the arrival page');
      assert.equal(sessionOf(arrived).patternPlay.stash, null,
        'the stash is consumed by its landing');
      storage = arrived.snapshot();
    } finally { arrived.close(); }

    const reloaded = boot('cancellation', { storage });
    try {
      assert.equal(sessionOf(reloaded).wins, 2, 'reload never replays the win');
      assert.equal(sessionOf(reloaded).pattern.events.length, 2,
        'exactly two victory events after reload');
      assert.deepEqual(sessionOf(reloaded).patternPlay.icons, ['worlds/rocket'],
        'the landed pattern icon survives reload');
    } finally { reloaded.close(); }
    checks++;
  }

  // Pattern Rework: a Power obligation owns its slot outright —
  // no stamp choices at the Power banner, no reservation is ever
  // created, and after the transfer the next exercise is simply
  // the scheduler's ordinary (here, the contrast operation).
  {
    const session = baseSession({ wins: 1, dueIn: 5, pending: true,
      operationRun: { operation: 'addition', count: 1 },
      nextOrdinaryOperation: 'addition',
      lastCompleted: { id: 'seed:1', operation: 'addition', a: 47, b: 26, stamp: 'star' },
      journey: { sessionId: 'seed', nextId: 10, active: null,
        obligation: { kind: 'power', operation: 'addition',
          problem: { operation: 'addition', a: 27, b: 8 } },
        reservation: null, presentation: null, reservationOperation: 'cancellation' } });
    const game = boot('addition', { session });
    let storage;
    try {
      assert.equal(game.w.__questForward, undefined, 'Power page stays');
      for (const stamp of ['star', 'regroup', 'chest']) {
        assert.equal(choiceButton(game, stamp), null,
          'no ' + stamp + ' choice at the Power banner');
      }
      const banner = game.d.querySelector('#new-mystery');
      await waitFor(() => !banner.hidden && !banner.disabled, 'Power continuation offered');
      banner.click();
      const after = sessionOf(game);
      assert.equal(after.journey.reservation, null,
        'no reservation is created at a Power banner');
      assert.equal(after.journey.active.kind, 'power', 'Power lesson starts next');
      assert.equal(after.journey.active.operation, 'addition',
        'Power stays in the triggering operation');
      storage = game.snapshot();
      // Craft the post-Power state (lesson solving is covered by the
      // Power suites): transfer owed.
      const crafted = JSON.parse(storage.session[SESSION_KEY]);
      crafted.journey.active = null;
      crafted.journey.obligation = { kind: 'transfer', operation: 'addition',
        problem: { operation: 'addition', a: 37, b: 6 } };
      crafted.wins = 2;
      crafted.lastCompleted = { id: 'seed:2', operation: 'addition', a: 27, b: 8, stamp: 'power' };
      storage.session[SESSION_KEY] = JSON.stringify(crafted);
    } finally { game.close(); }

    const transfer = boot('addition', { storage });
    try {
      const banner = transfer.d.querySelector('#new-mystery');
      await waitFor(() => !banner.hidden && !banner.disabled, 'transfer continuation offered');
      banner.click();
      assert.deepEqual(operands(transfer), [37, 6], 'transfer problem starts');
      await solveByGuess(transfer);
      await advanceReview(transfer);
      await waitFor(() => transfer.d.body.classList.contains('pattern-entry'),
        'pattern screen follows the transfer win');
      assert.equal(sessionOf(transfer).journey.reservation, null,
        'still no reservation after the transfer');
      const next = transfer.d.querySelector('#new-mystery');
      next.click();
      assert.equal(transfer.w.__questForward, 'cancellation-quest.html',
        'the scheduler ordinary forwards to the contrast page');
      const active = sessionOf(transfer).journey.active;
      assert.equal(active.kind, 'ordinary');
      assert.equal(active.operation, 'cancellation');
      assert.equal(active.choice, null, 'scheduler-chosen, not a pattern choice');
      storage = transfer.snapshot();
    } finally { transfer.close(); }

    const arrived = boot('cancellation', { storage });
    try {
      const active = sessionOf(arrived).journey.active;
      assert.deepEqual(operands(arrived), [active.a, active.b],
        'scheduler problem resumed exactly on arrival');
      await solveByGuess(arrived);
      assert.equal(sessionOf(arrived).journey.reservation, null,
        'no reservation exists to consume');
    } finally { arrived.close(); }
    checks++;
  }

  // Plain alternation (parent config: independent answers off,
  // migrated Easy range 2-20, mermaids world): the plain Next
  // alternates operations across pages, theme preserved.
  {
    const game = boot('addition', { path: '/test/', theme: 'mermaids',
      range: RANGES.easy, independentAnswers: false,
      active: { operation: 'addition', a: 5, b: 3, mode: 'normal' } });
    let storage;
    try {
      await solveByMoves(game);
      await advanceReview(game);
      const banner = game.d.querySelector('#new-mystery');
      await waitFor(() => !banner.hidden && !banner.disabled, 'plain continuation');
      banner.click();
      assert.equal(game.w.__questForward, 'cancellation-quest.html',
        'plain ordinary alternates to subtraction, theme preserved');
      assert.equal(sessionOf(game).journey.active.operation,
        'cancellation', 'plain foreign ordinary committed before forwarding');
      storage = game.snapshot();
    } finally { game.close(); }
    const arrived = boot('cancellation', { path: '/test/', storage });
    try {
      assert.equal(arrived.w.__questForward, undefined, 'plain arrival stays');
      const cue = arrived.d.querySelector('.operation-cue');
      assert(cue && !cue.hidden && /Now taking away/.test(cue.textContent),
        'plain arrival cue names taking away');
      await solveByMoves(arrived);
      await advanceReview(arrived);
      const banner = arrived.d.querySelector('#new-mystery');
      await waitFor(() => !banner.hidden && !banner.disabled, 'plain continuation back');
      banner.click();
      assert.equal(arrived.w.__questForward, 'addition-quest.html',
        'plain ordinary alternates back to addition');
    } finally { arrived.close(); }
    checks++;
  }

  // Super Mystery in normal rotation (Pattern Rework): the
  // scheduler's rotation makes the next ordinary exercise — here
  // in the other operation — a Super; it arrives hidden across
  // the forward and its win earns the chest, counted once.
  {
    const game = boot('addition', {
      session: baseSession({ superSince: 3 }),
      active: { operation: 'addition', a: 47, b: 26, mode: null } });
    let storage;
    try {
      await solveByGuess(game);
      await advanceReview(game);
      await waitFor(() => game.d.body.classList.contains('pattern-entry'),
        'pattern screen after the win');
      assert.equal(choiceButton(game, 'chest'), null,
        'Super is never a pattern choice');
      assert.equal(sessionOf(game).superNext, true,
        'the rotation armed Super for the next ordinary exercise');
      const next = game.d.querySelector('#new-mystery');
      next.click();
      assert.equal(game.w.__questForward, 'cancellation-quest.html');
      const active = sessionOf(game).journey.active;
      assert.equal(active.mode, 'super', 'super mode committed across the forward');
      assert.equal(sessionOf(game).superNext, false, 'the rotation flag is consumed');
      storage = game.snapshot();
    } finally { game.close(); }
    const arrived = boot('cancellation', { storage });
    try {
      assert(arrived.d.body.classList.contains('super-hidden'),
        'super problem arrives hidden on the other page');
      await solveByGuess(arrived);
      const events = sessionOf(arrived).pattern.events;
      assert.equal(events.at(-1).stamp, 'chest', 'hidden cross-operation win earns chest');
      assert.equal(sessionOf(arrived).wins, 2, 'the Super win counted exactly once');
    } finally { arrived.close(); }
    checks++;
  }

  // Config disabled mid-session: outstanding foreign work is
  // honoured, then the Quest runs single-operation.
  {
    const session = baseSession({ wins: 1,
      operationRun: { operation: 'cancellation', count: 1 },
      nextOrdinaryOperation: 'cancellation',
      lastCompleted: { id: 'seed:1', operation: 'addition', a: 47, b: 26, stamp: 'star' },
      journey: { sessionId: 'seed', nextId: 10,
        active: { id: 'seed:9', kind: 'ordinary', operation: 'cancellation',
          a: 44, b: 27, range: RANGES.medium, choice: null, mode: 'normal', assisted: false },
        obligation: null, reservation: null, presentation: null,
        reservationOperation: null } });
    const game = boot('cancellation', { session,
      operations: { addition: true, cancellation: false } });
    let storage;
    try {
      assert.equal(game.w.__questForward, undefined,
        'outstanding subtraction honoured despite config disabling it');
      assert.deepEqual(operands(game), [44, 27], 'outstanding problem resumed');
      await solveByGuess(game);
      await advanceReview(game);
      await waitFor(() => game.d.body.classList.contains('pattern-entry'),
        'pattern screen after the win');
      assert.equal(sessionOf(game).nextOrdinaryOperation, 'addition',
        'next ordinary is the only enabled operation');
      game.d.querySelector('#new-mystery').click();
      assert.equal(game.w.__questForward, 'addition-quest.html');
      storage = game.snapshot();
    } finally { game.close(); }
    const arrived = boot('addition', { storage });
    try {
      await solveByGuess(arrived);
      await advanceReview(arrived);
      await waitFor(() => arrived.d.body.classList.contains('pattern-entry'),
        'pattern screen after the win');
      assert.equal(sessionOf(arrived).nextOrdinaryOperation, 'addition',
        'single-operation Quest stays on addition');
      arrived.d.querySelector('#new-mystery').click();
      assert.equal(arrived.w.__questForward, undefined,
        'single-operation Next starts in place');
      await waitFor(() => arrived.d.body.dataset.phase !== 'complete',
        'next addition problem started');
    } finally { arrived.close(); }
    checks++;
  }

  // Boot forwards: foreign outstanding work and a disabled page
  // operation both forward before entry, with no resume link.
  {
    const session = baseSession({ wins: 1,
      journey: { sessionId: 'seed', nextId: 10,
        active: { id: 'seed:9', kind: 'ordinary', operation: 'cancellation',
          a: 44, b: 27, range: RANGES.medium, choice: null, mode: 'normal', assisted: false },
        obligation: null, reservation: null, presentation: null,
        reservationOperation: null } });
    const game = boot('addition', { session });
    try {
      assert.equal(game.w.__questForward, 'cancellation-quest.html',
        'foreign active forwards at boot');
      assert.equal(game.d.querySelector('.quest-resume-link'), null,
        'no resume link is ever rendered');
      assert.equal(sessionOf(game).journey.active.id, 'seed:9',
        'boot forward does not duplicate or replace the active exercise');
    } finally { game.close(); }

    const disabled = boot('cancellation', {
      operations: { addition: true, cancellation: false } });
    try {
      assert.equal(disabled.w.__questForward, 'addition-quest.html',
        'disabled page operation with nothing outstanding forwards at boot');
      assert.equal(disabled.d.querySelector('#mode-picker'), null,
        'no picker exists before the boot forward');
      assert(disabled.d.body.classList.contains('quest-initializing'),
        'initial gate stays closed while forwarding');
      assert(disabled.d.querySelector('.page').hasAttribute('inert'),
        'forwarding page remains inert');
    } finally { disabled.close(); }
    checks++;
  }

  console.log('Unified quest passed: ' + checks + ' groups — source contract, ' +
    'cross-operation planning truthfulness, pattern-visit exact resume, ' +
    'Power slot with no reservation, plain alternation, super-rotation forward, ' +
    'config-disable honouring outstanding work, boot forwards.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
