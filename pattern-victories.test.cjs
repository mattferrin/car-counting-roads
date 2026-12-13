'use strict';
/* Pattern Victories: pure ledger/detector/generator tests plus
 * real-UI integration proving a child can deliberately complete a
 * pattern through the actual banner choices in both quests. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const PV = require('./pattern-victories.js');
const Grouping = require('./grouping.js');

function lcg(seed) {
  let state = seed >>> 0;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}
const A = 'star', B = 'regroup', C = 'chest';
function play(stamps, options) {
  const state = PV.createState();
  const results = stamps.map(stamp =>
    PV.recordWin(state, { stamp, eligible: true }, options || {}));
  return { state, results };
}
function activeStamps(state) { return PV.activeEvents(state).map(e => e.stamp); }
function assertInvariants(state, label) {
  const t = PV.totals(state);
  assert.equal(t.total, t.arithmetic + t.bonuses, label + ': total = arithmetic + bonuses');
  assert.equal(t.total, t.collected + t.active, label + ': total = collected + active');
  assert(t.active <= PV.MAX_ACTIVE, label + ': active bounded by 18, got ' + t.active);
  const ids = state.events.map(e => e.id);
  assert.equal(new Set(ids).size, ids.length, label + ': unique event ids');
  const denomSum = t.denominations.reduce((sum, p) => sum + p.size * p.count, 0);
  assert.equal(denomSum, t.collected, label + ': denominations sum to collected');
  for (const e of PV.activeEvents(state)) {
    assert.equal(e.kind, 'arithmetic', label + ': only arithmetic wins stay active');
    assert(e.eligible, label + ': active wins are eligible');
  }
}

// ---- core mathematics ----
{
  assert.equal(PV.primitivePeriod([A, B, A, B]), 2);
  assert.equal(PV.primitivePeriod([A, A, B, A, A, B]), 3);
  assert(PV.isValidCore([A, B]));
  assert(!PV.isValidCore([A, B, A, B]), 'ABAB is core AB, not a 4-core');
  assert(!PV.isValidCore([A, A, A]), 'constant core never rewarded');
  assert(!PV.isValidCore([A]), 'core needs length >= 2');
  assert(PV.isValidCore([A, A, B, B, B]), 'AABBB valid');
  assert.deepEqual(PV.subgroups([A, A, B, B]), [{ start: 0, length: 2 }, { start: 2, length: 2 }]);
  assert.deepEqual(PV.subgroups([A, A, A, B, B, B]), [{ start: 0, length: 3 }, { start: 3, length: 3 }]);
  assert.deepEqual(PV.subgroups([A, B, C]), [], 'no invented subgroups');
  for (let n = 0; n <= 250; n++) {
    assert.deepEqual(PV.decompose(n), Grouping.decompose(n),
      'ledger denominations agree with grouping.js at ' + n);
  }
}

// ---- spontaneous discovery: recognition, completion, one bonus ----
for (const [core, label] of [
  [[A, B], 'AB'], [[A, A, B], 'AAB'], [[A, A, B, B], 'AABB'],
  [[A, A, B, B, B], 'AABBB'], [[A, A, A, B, B, B], 'AAABBB'],
  [[A, B, C], 'ABC']
]) {
  const p = core.length;
  const two = play([...core, ...core]);
  const info = PV.candidateInfo(two.state);
  assert(info, label + ': recognized after two units');
  assert.deepEqual(info.core, core, label + ': primitive core');
  assert.equal(info.emptySlots, p, label + ': neutral empty third unit');
  assert.equal(info.expectedNext, core[0], label + ': continuation tracked, not shown');
  assert.equal(PV.totals(two.state).bonuses, 0, label + ': no early bonus');
  const three = play([...core, ...core, ...core]);
  const t = PV.totals(three.state);
  assert.equal(t.arithmetic, 3 * p, label + ': arithmetic wins');
  assert.equal(t.bonuses, 1, label + ': exactly one bonus');
  assert.equal(t.total, 3 * p + 1, label + ': total');
  assert.equal(t.collected, 3 * p + 1, label + ': attempt + bonus collected');
  assert.equal(t.active, 0, label + ': active cleared');
  assert(three.results.at(-1).completion, label + ': completion on final win');
  assert(!three.results.at(-2).completion, label + ': no completion before third unit');
  assertInvariants(three.state, label);
}

// ---- identical stamps / false repeats: no bonus, bounded ----
{
  const { state } = play(Array(30).fill(A));
  const t = PV.totals(state);
  assert.equal(t.bonuses, 0, 'AAAAAA is not a pattern');
  assert(t.active <= 12, 'no-candidate sweep keeps newest 12, got ' + t.active);
  assert.equal(t.total, 30, 'banked wins are preserved');
  assertInvariants(state, 'identical');
  const falseRepeat = play([A, B, A, C, A, B, A, C, A, B]);
  assert.equal(PV.totals(falseRepeat.state).bonuses, 0, 'false repeat pays nothing');
}

// ---- generated invitations ----
{
  const rand = lcg(5);
  const state = PV.createState();
  const invite = PV.ensureInvitation(state, { alphabet: [A, B], rand });
  assert(invite, 'invitation offered on a fresh cycle');
  assert.deepEqual(invite.core, [A, B].slice(0, invite.core.length).length === 2
    ? invite.core : invite.core);
  assert.equal(invite.core.length, 2, 'first invitation is simple alternation');
  assert.equal(new Set(invite.core).size, 2, 'two distinct symbols');
  assert.equal(PV.totals(state).total, 0, 'example stamps contribute nothing');
  const core = invite.core.slice();
  PV.recordWin(state, { stamp: core[0], eligible: true }, { alphabet: [A, B], rand });
  assert.equal(PV.invitationInfo(state).progressIds.length, 1, 'progress tracked');
  const done = PV.recordWin(state, { stamp: core[1], eligible: true },
    { alphabet: [A, B], rand });
  assert(done.completion && done.completion.kind === 'invitation',
    'one real continuation completes the invitation');
  const t = PV.totals(state);
  assert.deepEqual([t.arithmetic, t.bonuses, t.total, t.collected], [2, 1, 3, 3],
    'two arithmetic wins + one bonus; examples paid nothing');
  assert.equal(PV.ensureInvitation(state, { alphabet: [A, B], rand }), null,
    'cooldown: no immediate re-offer after a generated reward');
  for (let i = 0; i < 5; i++) {
    PV.recordWin(state, { stamp: A, eligible: true }, { alphabet: [A, B], rand });
    assert.equal(state.invitation, null, 'still cooling down at +' + (i + 1));
  }
  PV.recordWin(state, { stamp: A, eligible: true }, { alphabet: [A, B], rand });
  assert(state.invitation, 'invitation returns after six eligible wins');
  assertInvariants(state, 'invitation');
}
{
  // Ignored invitation; the child invents a different pattern.
  const state = PV.createState();
  PV.ensureInvitation(state, { alphabet: [A, B], rand: () => 0.9 });
  const core = state.invitation.core.slice();
  const other = core[0] === A ? [B, A] : [A, B];
  // other[0] breaks the invitation prefix; build other x3. The
  // suffix may still match the invitation core partway, but a
  // spontaneous candidate takes priority and retires it.
  let completion = null;
  for (const stamp of [...other, ...other, ...other]) {
    const r = PV.recordWin(state, { stamp, eligible: true }, { alphabet: [A, B] });
    if (r.completion) completion = r.completion;
  }
  assert(completion, 'invented pattern can win');
  assert.equal(PV.totals(state).bonuses, 1, 'exactly one bonus');
  assertInvariants(state, 'invented');
}
{
  // Detector and generator succeed on the same repair: one bonus.
  const state = PV.createState();
  for (const stamp of [A, B, A, B, C, A, B]) {
    PV.recordWin(state, { stamp, eligible: true }, {});
  }
  // An invitation coexisting with the candidate (e.g. restored
  // state) must still pay only once when both would complete.
  state.invitation = { core: [A, B], offeredSeq: 0, eligibleAtOffer: 0 };
  // Active ABABCAB with candidate AB; erasing C makes ABABAB,
  // which is both a discovery completion and an invitation suffix.
  const extra = PV.activeEvents(state)[4];
  assert.equal(extra.stamp, C);
  const repaired = PV.erase(state, extra.id, {});
  assert(repaired.completion, 'repair completes');
  assert.equal(PV.totals(state).bonuses, 1, 'one bonus, one collection');
  assertInvariants(state, 'both-complete');
}
{
  // Generator feasibility across levels: valid, primitive,
  // attainable symbols only, length 2..4, no immediate repeat.
  const rand = lcg(1234);
  for (let level = 0; level <= 3; level++) {
    const state = PV.createState();
    state.generatedLevel = level;
    let lastKey = null;
    for (let i = 0; i < 40; i++) {
      state.invitation = null;
      state.candidate = null;
      state.cooldownUntilEligible = 0;
      const invite = PV.ensureInvitation(state, { alphabet: [A, B], rand });
      assert(invite, 'level ' + level + ' invitation');
      assert(PV.isValidCore(invite.core), 'generated core valid: ' + invite.core);
      assert(invite.core.length >= 2 && invite.core.length <= 4,
        'generated core length 2..4');
      assert(invite.core.every(s => s === A || s === B),
        'generated core uses only sustainably attainable stamps');
      const key = invite.core.join(',');
      assert.notEqual(key, lastKey, 'no immediate repeated invitation');
      lastKey = key;
    }
  }
  const noAlphabet = PV.createState();
  assert.equal(PV.ensureInvitation(noAlphabet, { alphabet: [A] }), null,
    'one symbol cannot invite a pattern');
  assert.equal(PV.ensureInvitation(noAlphabet, { alphabet: [] }), null);
}

// ---- unavailable expected stamp, meaningful alternatives ----
{
  // ABAB, expected A, only B/C offered; chosen C stays eligible.
  const { state } = play([A, B, A, B]);
  assert.equal(PV.candidateInfo(state).expectedNext, A);
  const r = PV.recordWin(state, { stamp: C, eligible: true }, {});
  assert(!r.completion, 'no bonus for an inexact sequence');
  assert.deepEqual(activeStamps(state), [A, B, A, B, C],
    'chosen C enters active history, not the collected groups');
  assert.equal(PV.candidateInfo(state).expectedNext, null,
    'no continuation prompt while a mismatch is in the way');
  assertInvariants(state, 'unavailable-expected');
}
{
  // Alternative discovery: ABAB then choosing C,B,C,B,C completes
  // BCBCBC (the last B of the old attempt plus the new choices) —
  // the earliest valid completion wins, no need to restore AB.
  const { state, results } = play([A, B, A, B, C, B, C, B, C, B]);
  const t = PV.totals(state);
  assert.equal(t.bonuses, 1, 'alternative pattern earns one bonus');
  assert.deepEqual(results[8].completion.core, [B, C], 'BC core completes first');
  assert.equal(t.total, 11);
  assert.equal(t.collected, 10, 'old prefix banked, attempt + bonus collected');
  assert.deepEqual(activeStamps(state), [B], 'the final chosen B starts fresh');
  assertInvariants(state, 'alternative-discovery');
}

// ---- forced / non-chosen wins bank directly, pattern freezes ----
{
  const { state } = play([A, B, A, B]);
  const before = activeStamps(state);
  for (const stamp of ['power', 'transfer', B]) {
    const r = PV.recordWin(state, { stamp, eligible: false }, {});
    assert(!r.completion);
    assert.deepEqual(activeStamps(state), before,
      stamp + ' does not advance or break the pattern');
  }
  const t = PV.totals(state);
  assert.deepEqual([t.total, t.collected, t.active], [7, 3, 4]);
  // Resume: the original attempt still completes.
  PV.recordWin(state, { stamp: A, eligible: true }, {});
  const done = PV.recordWin(state, { stamp: B, eligible: true }, {});
  assert(done.completion, 'attempt resumes after forced interruption');
  assert.equal(PV.totals(state).bonuses, 1);
  assertInvariants(state, 'forced');
}

// ---- eraser repair ----
{
  // Concrete fixture: ABABB -> erase final B -> ABAB -> A, B -> bonus.
  const { state } = play([A, B, A, B, B]);
  const totalBefore = PV.totals(state).total;
  const last = PV.activeEvents(state).at(-1);
  const erased = PV.erase(state, last.id, {});
  assert.equal(erased.erasedId, last.id);
  assert.equal(PV.totals(state).total, totalBefore, 'erase preserves the win');
  assert.deepEqual(activeStamps(state), [A, B, A, B], 'sequence compacts');
  PV.recordWin(state, { stamp: A, eligible: true }, {});
  const done = PV.recordWin(state, { stamp: B, eligible: true }, {});
  assert(done.completion, 'repaired pattern earns its bonus');
  assert.equal(PV.totals(state).bonuses, 1);
}
for (const index of [0, 2, 4]) {
  const { state } = play([A, B, A, B, C]);
  const target = PV.activeEvents(state)[index];
  const totalBefore = PV.totals(state).total;
  PV.erase(state, target.id, {});
  assert.equal(PV.totals(state).total, totalBefore,
    'erase at ' + index + ' preserves total');
  assert.equal(PV.activeEvents(state).length, 4);
  assert(!activeStamps(state).includes(undefined));
  const again = PV.erase(state, target.id, {});
  assert.equal(again.erasedId, null, 'collected stamps cannot be erased again');
  assertInvariants(state, 'erase-' + index);
}
{
  // Ignoring repair: candidate eventually retires, wins preserved,
  // a future valid pattern can still emerge.
  const { state } = play([A, B, A, B, C, C, C, C]);
  assert.equal(PV.candidateInfo(state), null, 'stale candidate retired');
  assert.equal(PV.totals(state).total, 8, 'all wins preserved');
  let completion = null;
  for (const stamp of [A, B, A, B, A, B]) {
    const r = PV.recordWin(state, { stamp, eligible: true }, {});
    if (r.completion) completion = r.completion;
  }
  assert(completion, 'future pattern emerges after retirement');
  assertInvariants(state, 'stale-retire');
}

// ---- bounded history + denomination crossings ----
{
  const rand = lcg(77);
  const state = PV.createState();
  const stamps = [A, B, C];
  for (let i = 0; i < 400; i++) {
    const roll = rand();
    if (roll < 0.08 && PV.activeEvents(state).length) {
      const active = PV.activeEvents(state);
      PV.erase(state, active[Math.floor(rand() * active.length)].id,
        { alphabet: [A, B], rand });
    } else if (roll < 0.16) {
      PV.recordWin(state, { stamp: 'power', eligible: false }, {});
    } else {
      PV.recordWin(state,
        { stamp: stamps[Math.floor(rand() * stamps.length)], eligible: true },
        { alphabet: [A, B], rand });
    }
    assertInvariants(state, 'property step ' + i);
  }
  assert(PV.totals(state).total > 300, 'property run accumulated wins');
}
for (const target of [5, 10, 50, 100]) {
  const state = PV.migrateLegacy(Array(target - 1).fill(A));
  PV.recordWin(state, { stamp: B, eligible: false }, {});
  const t = PV.totals(state);
  assert.equal(t.collected, target);
  assert.deepEqual(t.denominations, Grouping.decompose(target),
    'denominations correct crossing ' + target);
}

// ---- migration, pending choice, session-shaped state ----
{
  const migrated = PV.migrateLegacy([A, B, 'power', C]);
  const t = PV.totals(migrated);
  assert.deepEqual([t.total, t.collected, t.active, t.bonuses], [4, 4, 0, 0],
    'legacy stamps migrate collected, no retroactive bonus');
  const restored = PV.normalizeState(
    JSON.parse(JSON.stringify(migrated)), [A]);
  assert.equal(PV.totals(restored).total, 4, 'persisted ledger restores');
  const garbage = PV.normalizeState({ events: 'nope' }, [A, B]);
  assert.equal(PV.totals(garbage).total, 2, 'garbage state falls back to legacy');
  const state = PV.createState();
  PV.setPendingChoice(state,
    { stamp: B, mode: 'normal', a: 27, b: 8, operation: 'addition' });
  assert(PV.pendingMatches(state, 'addition', 27, 8, B), 'planned problem matches');
  assert(!PV.pendingMatches(state, 'addition', 27, 8, A),
    'fallback stamp does not match the advertised choice');
  assert(!PV.pendingMatches(state, 'cancellation', 27, 8, B),
    'pending choice is operation-scoped');
  PV.recordWin(state, { stamp: B, eligible: true }, {});
  assert.equal(state.pendingChoice, null, 'pending choice consumed by the win');
}

// ---- adversarial-review regressions ----
{
  // Prefix stamps are not banked at recognition: an alternative
  // attempt stays repairable.
  const { state } = play([C, A, C, A, B, A, B]);
  assert.deepEqual(activeStamps(state), [C, A, C, A, B, A, B],
    'older alternative attempt is preserved, not banked');
  assert.equal(PV.totals(state).collected, 0);
  // Erasing the later candidate's stamps re-recognizes the first.
  for (const event of PV.activeEvents(state).slice(4)) {
    PV.erase(state, event.id, {});
  }
  assert.deepEqual(PV.candidateInfo(state).core, [C, A],
    'first attempt is recognized again after repair');
}
{
  // Normalize repairs impossible stored states and adopts
  // rollback-appended collection wins.
  const raw = PV.createState();
  raw.events = [
    { id: 'v1', seq: 1, stamp: 'pattern', kind: 'bonus', status: 'active', eligible: true },
    { id: 'v2', seq: 2, stamp: A, kind: 'arithmetic', status: 'active', eligible: false },
    ...Array.from({ length: 25 }, (_, i) => ({
      id: 'v' + (i + 3), seq: i + 3, stamp: B, kind: 'arithmetic',
      status: 'active', eligible: true
    }))
  ];
  raw.nextSeq = 28;
  const restored = PV.normalizeState(raw, ['pattern', A, C]);
  const t = PV.totals(restored);
  assert(t.active <= PV.MAX_ACTIVE, 'active bound enforced on load');
  assert.equal(restored.events[0].status, 'collected', 'bonus always collected');
  assert.equal(restored.events[1].status, 'collected',
    'ineligible win never sits in the eligible sequence');
  assert.equal(t.total, 28, 'rollback-appended win adopted, none lost');
  assertInvariants(restored, 'normalize-repair');
}

// ---- truthful category planning (shared stamp classification) ----
{
  const sandbox = { window: { location: { pathname: '/test/', search: '' },
    addEventListener() {}, sessionStorage: { getItem: () => null, setItem() {} } },
    console, URLSearchParams, setTimeout, Promise };
  sandbox.window.window = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('pattern-victories.js', 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync('power-of-ten.js', 'utf8'), sandbox);
  const P = sandbox.window.PowerOfTen;
  const engines = {
    addition: require('./addition-engine.js'),
    cancellation: require('./cancellation-engine.js')
  };
  function hasRegrouping(op, a, b) {
    while (a || b) {
      if (op === 'addition' ? a % 10 + b % 10 >= 10 : a % 10 < b % 10) return true;
      a = Math.floor(a / 10); b = Math.floor(b / 10);
    }
    return false;
  }
  for (const op of ['addition', 'cancellation']) {
    for (const level of ['medium', 'big']) {
      const rand = lcg(op === 'addition' ? 31 : 37);
      for (const stamp of [A, B]) {
        for (let i = 0; i < 120; i++) {
          const p = P.planCategoryProblem(op, engines[op], level, stamp, rand);
          assert(p, op + ' ' + level + ' plans a ' + stamp + ' problem');
          assert.equal(P.stampFor(op, p.a, p.b, 'ordinary'), stamp,
            op + ' planned ' + stamp + ' really earns it: ' + p.a + ',' + p.b);
          const band = engines[op].LEVELS[level];
          assert(p.a >= band.minA && p.a <= band.maxA, 'level band preserved');
          if (op === 'addition') assert(p.b >= band.minA && p.b <= band.maxA);
          else assert(p.b >= 1 && p.b <= p.a);
          if (stamp === A) {
            assert(!hasRegrouping(op, p.a, p.b),
              'planned star keeps the no-regrouping constraint');
          }
        }
      }
      const chest = P.planCategoryProblem(op, engines[op], level, C, rand);
      assert(chest, 'chest (Super) problem planned from ordinary distribution');
    }
    assert.equal(P.planCategoryProblem(op, engines[op], 'easy', B, lcg(1)), null,
      'Easy never plans a regrouping category');
  }
  assert.deepEqual([...P.patternChoicesForLevel('medium', false)], [A, B]);
  assert.deepEqual([...P.patternChoicesForLevel('big', false)], [A, B]);
  assert.deepEqual([...P.patternChoicesForLevel('easy', false)], [],
    'Easy has no meaningful pattern alphabet');
  assert.deepEqual([...P.patternChoicesForLevel('medium', true)], [],
    'gentle profile has no pattern alphabet');
}

// ---- DOM integration: real choices in both quests ----
function patternSeed(active, options) {
  const opts = options || {};
  const state = PV.createState();
  for (const stamp of opts.collected || []) {
    PV.recordWin(state, { stamp, eligible: false }, {});
  }
  for (const stamp of active || []) {
    PV.recordWin(state, { stamp, eligible: true }, {});
  }
  state.invitation = opts.invitation || null;
  state.cooldownUntilEligible = opts.cooldown === undefined ? 999 : opts.cooldown;
  return state;
}
function boot(quest, options) {
  const opts = options || {};
  const html = fs.readFileSync(quest + '-quest.html', 'utf8');
  const path = opts.path || '/test/';
  const query = opts.query || '?theme=cars&powerReward=0';
  const dom = new JSDOM(html, {
    url: 'https://example.org' + path + quest + '-quest.html' + query,
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true });
  const timer = w.setTimeout.bind(w);
  w.setTimeout = (fn, ms, ...args) => timer(fn, Math.min(ms, 25), ...args);
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {},
    speak: u => queueMicrotask(() => u.onend && u.onend()) };
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  // Mirror the first-paint inline profile resolution.
  w.__questProfile = path.includes('/aliya/') ? 'aliya'
    : path.includes('/ayan/') ? 'ayan' : 'default';
  if (opts.session) {
    w.sessionStorage.setItem(opts.sessionKey ||
      'counting-worlds:quest-profile:/test/:default', JSON.stringify(opts.session));
  }
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(fs.readFileSync(filename, 'utf8'));
  }
  return { dom, w, d, quest, close: () => dom.window.close() };
}
async function waitFor(predicate, label) {
  for (let i = 0; i < 400; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  assert.fail('did not reach expected state: ' + (label || ''));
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
    await waitFor(() => d.querySelector('#eq-q').getAttribute('aria-disabled') === 'false',
      'guess entry enabled');
    d.querySelector('#eq-q').click();
  }
  for (const digit of String(answer)) {
    d.querySelector('.keypad-key[data-digit="' + digit + '"]').click();
  }
  d.querySelector('.keypad-key[data-digit="ok"]').click();
  await waitFor(() => d.body.dataset.phase === 'complete', 'problem complete');
  return [a, b];
}
async function solveByMoves(game) {
  const { d } = game;
  for (let i = 0; i < 60 && d.body.dataset.phase !== 'complete'; i++) {
    await waitFor(() =>
      d.querySelectorAll('.choice-btn:not(:disabled)').length ||
      d.body.dataset.phase === 'complete', 'move available');
    const available = [...d.querySelectorAll('.choice-btn:not(:disabled)')];
    if (available.length) available.at(-1).click();
  }
  assert.equal(d.body.dataset.phase, 'complete', 'solved by moves');
}
function choiceButton(game, stamp) {
  return game.d.querySelector(
    '#celebrate-banner button[data-pattern-stamp="' + stamp + '"]');
}
async function chooseAndSolve(game, stamp) {
  const button = choiceButton(game, stamp);
  assert(button && !button.hidden && !button.disabled,
    stamp + ' choice is offered at the banner');
  assert(button.querySelector('.victory-token.stamp-' + stamp),
    stamp + ' choice carries identical stamp art');
  button.click();
  await waitFor(() => game.d.body.dataset.phase !== 'complete', 'next problem started');
  const [a, b] = operands(game);
  if (stamp === A || stamp === B) {
    assert.equal(game.w.PowerOfTen.stampFor(game.quest, a, b, 'ordinary'), stamp,
      'the started problem really earns the advertised ' + stamp + ' stamp');
  }
  await solveByGuess(game);
}
function shelf(game) { return game.d.querySelector('.victory-shelf'); }
function sessionOf(game, key) {
  return JSON.parse(game.w.sessionStorage.getItem(key ||
    'counting-worlds:quest-profile:/test/:default'));
}
function startSession(pattern, wins) {
  return { wins: wins || 0, powerCount: 0, dueIn: 99, interval: 6,
    pending: false, sincePower: 99,
    collection: PV.collectedEvents(pattern).map(e => e.stamp),
    pattern };
}

(async () => {
  // End-to-end discovery through real banner choices, both quests:
  // deliberately alternate regroup/star six times -> ABABAB + bonus.
  for (const quest of ['addition', 'cancellation']) {
    const game = boot(quest, { session: startSession(patternSeed([]), 0) });
    try {
      const picker = game.d.querySelector('#mode-picker');
      if (picker && !picker.hidden) game.d.querySelector('#mode-normal').click();
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.total, '1', quest + ': first win banks');
      assert.equal(shelf(game).dataset.active, '0');
      assert(choiceButton(game, A) && choiceButton(game, B) && choiceButton(game, C),
        quest + ': star, regroup and chest choices all offered');
      assert(!shelf(game).querySelector('.pattern-fork').hidden,
        quest + ': fork arrows shown');
      const sequence = [B, A, B, A];
      for (const stamp of sequence) await chooseAndSolve(game, stamp);
      assert.equal(shelf(game).dataset.active, '4', quest + ': ABAB active');
      assert.equal(shelf(game).querySelector('.pattern-active').dataset.candidate,
        B + ',' + A, quest + ': candidate recognized after two units');
      assert.equal(shelf(game).querySelectorAll('.pattern-empty').length, 2,
        quest + ': neutral empty third unit, no answer shown');
      assert.equal(shelf(game).querySelectorAll('.pattern-unit').length, 3,
        quest + ': repeating units grouped');
      await chooseAndSolve(game, B);
      assert.equal(shelf(game).dataset.total, '6', quest + ': no bonus at five');
      await chooseAndSolve(game, A);
      assert.equal(shelf(game).dataset.total, '8',
        quest + ': 1 banked + 6 pattern wins + 1 bonus');
      assert.equal(shelf(game).dataset.collected, '8');
      assert.equal(shelf(game).dataset.active, '0');
      assert(shelf(game).querySelector('.pattern-completion .stamp-pattern'),
        quest + ': rosette bonus stamp shown with the completed pattern');
      const session = sessionOf(game);
      assert.equal(session.wins, 7, quest + ': cadence counts arithmetic only');
      assert.equal(session.pattern.events.filter(e => e.kind === 'bonus').length, 1,
        quest + ': exactly one bonus event');
    } finally { game.close(); }
  }

  // Generated invitation through real choices: two matching wins.
  {
    const pattern = patternSeed([], {
      invitation: { core: [A, B], offeredSeq: 0, eligibleAtOffer: 0 }, cooldown: 0
    });
    const game = boot('addition', { session: startSession(pattern, 0) });
    try {
      game.d.querySelector('#mode-normal').click();
      await solveByGuess(game);
      assert(shelf(game).querySelector('.pattern-invitation'),
        'invitation examples shown');
      assert.equal(shelf(game).querySelectorAll('.pattern-example').length, 4);
      await chooseAndSolve(game, A);
      assert.equal(shelf(game).dataset.total, '2', 'no bonus after one continuation stamp');
      await chooseAndSolve(game, B);
      assert.equal(shelf(game).dataset.total, '4',
        'banked first win + two continuation wins + one bonus');
      assert.equal(sessionOf(game).wins, 3, 'bonus never invokes cadence');
    } finally { game.close(); }
  }

  // Eraser repair in the real UI: ABABB -> erase extra B -> A, B.
  {
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, A, B, B]), 5)
    });
    try {
      game.d.querySelector('#mode-normal').click();
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.total, '6');
      assert.equal(shelf(game).dataset.active, '5');
      const eraser = shelf(game).querySelector('.pattern-eraser');
      assert(eraser, 'eraser offered beside the active row');
      eraser.click();
      assert.equal(shelf(game).querySelector('.pattern-eraser')
        .getAttribute('aria-pressed'), 'true', 'armed state is obvious');
      const tokens = [...shelf(game).querySelectorAll('.pattern-token')];
      tokens.at(-1).click();
      assert.equal(shelf(game).dataset.total, '6', 'erase preserves the total');
      assert.equal(shelf(game).dataset.active, '4', 'extra stamp collected');
      assert.equal(shelf(game).dataset.collected, '2');
      await chooseAndSolve(game, A);
      await chooseAndSolve(game, B);
      assert.equal(shelf(game).dataset.total, '9',
        'repaired pattern: 8 arithmetic wins + 1 bonus');
      assert.equal(shelf(game).dataset.active, '0');
    } finally { game.close(); }
  }

  // Power pending hides invitation/arrows; declining banks the
  // ordinary win and the frozen attempt resumes.
  {
    const game = boot('addition', {
      query: '?theme=cars&powerReward=1',
      session: startSession(patternSeed([A, B, A, B]), 4)
    });
    try {
      game.d.querySelector('#mode-normal').click();
      await solveByGuess(game);
      assert.equal(game.d.querySelector('#new-mystery').dataset.powerNext, 'true');
      assert(game.d.querySelector('#regroup-mystery').hidden,
        'no pattern choices while Power is offered');
      assert(shelf(game).querySelector('.pattern-fork').hidden,
        'fork arrows hidden for the forced step');
      assert(!shelf(game).querySelector('.pattern-invitation'),
        'invitation hidden for the forced step');
      assert.equal(shelf(game).dataset.active, '4', 'attempt frozen');
      game.d.querySelector('.power-ordinary-instead').click();
      await waitFor(() => game.d.body.dataset.phase !== 'complete',
        'ordinary instead started');
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.active, '4',
        'declined ordinary win banks; attempt unchanged');
      // powerReward=1 forces Power again; the fork stays hidden
      // until a non-forced banner, and the candidate survives.
      assert.equal(shelf(game).querySelector('.pattern-active').dataset.candidate,
        A + ',' + B, 'candidate survives forced steps');
    } finally { game.close(); }
  }

  // Super: solved hidden earns the chosen chest into the pattern;
  // peeking banks the fallback stamp and freezes the attempt.
  {
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, A, B]), 4)
    });
    try {
      game.d.querySelector('#mode-normal').click();
      await solveByGuess(game);
      await chooseAndSolve(game, C);
      assert.equal(shelf(game).dataset.active, '5',
        'earned chest enters the active history');
      assert(shelf(game).querySelector('.pattern-token.stamp-chest'),
        'chest stamp in the active row');
      assert.equal(shelf(game).dataset.total, '6', 'no bonus for ABABC');
    } finally { game.close(); }
  }
  {
    const game = boot('addition', {
      session: startSession(patternSeed([A, B, A, B]), 4)
    });
    try {
      game.d.querySelector('#mode-normal').click();
      await solveByGuess(game);
      const superButton = choiceButton(game, C);
      superButton.click();
      await waitFor(() => game.d.body.classList.contains('super-hidden'),
        'super problem hidden');
      game.d.querySelector('#super-peek-btn').click();
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.active, '4',
        'peek fallback banks; pattern not corrupted');
      assert.equal(shelf(game).dataset.total, '6', 'the win still counts');
      assert(!shelf(game).querySelector('.pattern-token.stamp-chest'),
        'no falsely promised chest');
    } finally { game.close(); }
  }

  // Aliya gentle profile: shells only, no pattern machinery.
  {
    const game = boot('cancellation', {
      path: '/aliya/', query: '?theme=mermaids&powerReward=0',
      sessionKey: 'counting-worlds:quest-profile:/aliya/:aliya',
      session: { wins: 0, powerCount: 0, dueIn: 4, interval: 10,
        pending: false, sincePower: 99, collection: [] }
    });
    try {
      await solveByMoves(game);
      assert.equal(shelf(game).dataset.total, '1');
      assert(shelf(game).querySelector('.victory-token.stamp-shell'),
        'Aliya collects a shell');
      assert(!shelf(game).querySelector('.pattern-active'),
        'no pattern area for the gentle profile');
      assert(!shelf(game).querySelector('.pattern-invitation'));
      assert(game.d.querySelector('#regroup-mystery').hidden,
        'no regroup choice for Aliya');
      assert(game.d.querySelector('#super-mystery').hidden,
        'no Super switch for Aliya');
    } finally { game.close(); }
  }

  // Unplanned Super (mode picker) banks; eraser hides when forced.
  {
    const game = boot('addition', { session: startSession(patternSeed([]), 0) });
    try {
      game.d.querySelector('#mode-super').click();
      await solveByGuess(game);
      assert.equal(shelf(game).dataset.total, '1');
      assert.equal(shelf(game).dataset.active, '0',
        'mode-picker chest was not a planned pattern choice; it banks');
      assert.equal(shelf(game).dataset.collected, '1');
    } finally { game.close(); }
  }
  {
    const game = boot('addition', {
      query: '?theme=cars&powerReward=1',
      session: startSession(patternSeed([A, B, A, B]), 4)
    });
    try {
      game.d.querySelector('#mode-normal').click();
      await solveByGuess(game);
      assert(!shelf(game).querySelector('.pattern-eraser'),
        'eraser hidden while Power is offered (attempt frozen)');
      assert.equal(shelf(game).dataset.active, '4');
    } finally { game.close(); }
  }

  console.log('pattern victories: ledger, detector, generator, eraser, ' +
    'truthful choices and both-quest UI passed');
})().catch(error => { console.error(error); process.exit(1); });
