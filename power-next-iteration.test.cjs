'use strict';
/* Next iteration: in-flow Power cadence, transfer selection,
 * victory collection counting, session definition, identity. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');
let activeVt=null; // virtual time
const { freshSession } = require('./quest-progression.js');
const PV = require('./pattern-victories.js');

// ---- pure module, loaded against a stub window ----
// QuestRange is part of the stub: on the real quest pages it
// loads before power-of-ten.js, and the shared draw primitives
// (drawByKey) live there now.
const sandbox = { window: { location: { pathname: '/test/', search: '' },
  addEventListener() {}, sessionStorage: { getItem: () => null, setItem() {} },
  QuestRange: require('./quest-range.js') },
  console, URLSearchParams, setTimeout, Promise };
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('power-of-ten.js', 'utf8'), sandbox);
const P = { ...sandbox.window.PowerOfTen, ...require('./quest-progression.js') };
assert(P, 'PowerOfTen exported');

function lcg(seed) {
  let state = seed >>> 0;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

// ---- cadence bounds ----
{
  const rand = lcg(42);
  let s = P.freshSession(false);
  s = P.cadenceWin(s, 'ordinary', false, rand);
  assert.equal(s.pending, false, 'no Power after 1 win');
  s = P.cadenceWin(s, 'ordinary', false, rand);
  assert.equal(s.pending, true, 'first Power after 2 ordinary wins');
  assert.equal(s.powerCount, 0, 'an outstanding offer has earned no Power stamp');
  s = P.cadenceWin(s, 'power', false, rand);
  assert.equal(s.powerCount, 1);
  assert.equal(s.pending, false, 'never back-to-back');
  assert(s.interval >= 5 && s.interval <= 7, 'interval 6±1: ' + s.interval);
  s = P.cadenceWin(s, 'transfer', false, rand);
  assert.equal(s.pending, false, 'transfer never offers Power');
  // >= 2 ordinary after transfer before any offer.
  s.dueIn = 1;
  s = P.cadenceWin(s, 'ordinary', false, rand);
  assert.equal(s.pending, false, 'one ordinary after transfer is not enough');
  s = P.cadenceWin(s, 'ordinary', false, rand);
  assert.equal(s.pending, true, 'offer returns after 2 ordinary post-transfer');
  // Power is non-optional: no decline path exists at all.
  assert.equal(P.cadenceDecline, undefined, 'no decline API');
  assert.equal(s.pending, true, 'offer stands until taken');
  // Max 2 per session.
  let m = P.freshSession(false);
  for (let round = 0; round < 2; round++) {
    m.dueIn = 1; m.sincePower = 99;
    m = P.cadenceWin(m, 'ordinary', false, rand);
    assert.equal(m.pending, true);
    m = P.cadenceWin(m, 'power', false, rand);
    m = P.cadenceWin(m, 'transfer', false, rand);
  }
  m.dueIn = 1; m.sincePower = 99;
  m = P.cadenceWin(m, 'ordinary', false, rand);
  assert.equal(m.pending, false, 'max 2 Powers per session');
  assert.equal(m.powerCount, 2);
  // Gentle (Aliya): first after 4, interval 10±2.
  let g = P.freshSession(true);
  for (let i = 1; i <= 4; i++) {
    g = P.cadenceWin(g, 'ordinary', true, rand);
    assert.equal(g.pending, i === 4, 'gentle first Power after 4 wins');
  }
  g = P.cadenceWin(g, 'power', true, rand);
  assert(g.interval >= 8 && g.interval <= 12, 'gentle interval 10±2: ' + g.interval);
  // Interval distribution stays in bounds over many draws.
  for (let i = 0; i < 500; i++) {
    let t = P.freshSession(false);
    t = P.cadenceWin(t, 'power', false, rand);
    assert(t.interval >= 5 && t.interval <= 7);
  }
}

// ---- transfer selection: same need, different remainder/decade ----
for (const op of ['addition', 'cancellation']) {
  const rand = lcg(op === 'addition' ? 7 : 11);
  for (let base = 2; base <= 49; base++) {
    for (let operand = 2; operand <= 9; operand++) {
      const spec = P.plan(op, base, operand);
      if (!spec) continue;
      for (let draw = 0; draw < 6; draw++) {
        const next = P.transferProblem(op, spec, { lower: 0, upper: 100 }, { rand });
        const nextSpec = P.plan(op, next.a, next.b);
        assert(nextSpec, 'transfer is a crossing problem');
        assert.equal(nextSpec.distance, spec.distance, 'same need');
        // Need 8 forces operand 9 / remainder 1: different remainder
        // is impossible there, different decade still holds.
        if (spec.distance < 8) assert.notEqual(nextSpec.remainder, spec.remainder,
          `different remainder ${op} ${base},${operand} -> ${next.a},${next.b}`);
        assert.notEqual(nextSpec.anchor, spec.anchor,
          `different decade ${op} ${base},${operand} -> ${next.a},${next.b}`);
      }
      // Gentle Power itself is first-ten, so only those specs occur.
      if (spec.base >= (op === 'addition' ? 10 : 20)) continue;
      const gentleNext = P.transferProblem(op, spec, { lower: 0, upper: 20 }, { gentle: true, rand });
      const gentleSpec = P.plan(op, gentleNext.a, gentleNext.b);
      assert(Math.abs(gentleSpec.distance - spec.distance) <= 1,
        'gentle transfer same need, or nearest when none exists');
      assert(gentleSpec.base < (op === 'addition' ? 10 : 20), 'gentle transfer first ten only');
    }
  }
  // The worked example shape: 27+8 need 3 remainder 5 -> need 3, other remainder/decade.
  if (op === 'addition') {
    const spec = P.plan(op, 27, 8);
    const next = P.plan(op, ...Object.values(P.transferProblem(op, spec, { lower: 0, upper: 100 }, { rand: lcg(3) })));
    assert.equal(next.distance, 3);
    assert.notEqual(next.remainder, 5);
    assert.notEqual(next.anchor, 30);
  }
}

// ---- Power numbers: ~60% first ten, answers drawn uniformly ----
// (Was "smaller operands weighted": the (10 - operand) weighting
// concentrated ~32% of lessons on answers 11 and 12. The draw now
// picks the answer uniformly within the tier, so the operand mean
// rises to the unweighted ~6.65 and no answer dominates; the
// distribution itself is asserted in power-range.test.cjs.)
{
  const rand = lcg(99);
  let first = 0, operandSum = 0;
  const draws = 3000;
  for (let i = 0; i < draws; i++) {
    const p = P.freshProblem('addition', { a: 34, b: 4 }, { lower: 0, upper: 100 }, { rand });
    const spec = P.plan('addition', p.a, p.b);
    assert(spec);
    if (spec.base < 10) first++;
    operandSum += spec.operand;
  }
  const share = first / draws;
  assert(share > 0.54 && share < 0.66, 'first-ten share ~60%: ' + share);
  assert(operandSum / draws > 6.2 && operandSum / draws < 7.1,
    'operands no longer weighted small: ' + operandSum / draws);
}

// ---- stamps + denominations counting integrity ----
{
  assert.equal(P.stampFor('addition', 34, 4, 'ordinary'), 'star');
  assert.equal(P.stampFor('addition', 27, 8, 'ordinary'), 'regroup');
  assert.equal(P.stampFor('addition', 96, 7, 'ordinary'), 'hundred');
  assert.equal(P.stampFor('cancellation', 103, 7, 'ordinary'), 'hundred');
  assert.equal(P.stampFor('addition', 27, 8, 'power'), 'power');
  assert.equal(P.stampFor('addition', 37, 6, 'transfer'), 'transfer');
  assert.equal(P.stampFor('addition', 34, 4, 'super'), 'chest');
  assert.equal(P.stampFor('addition', 27, 8, 'converted'), 'regroup');
  for (let total = 0; total <= 250; total++) {
    const d = P.denominations(total);
    assert.equal(d.hundreds * 100 + d.tens * 10 + d.ones, total, 'denominations sum to total');
    assert(d.ones < 10 && d.tens < 10);
  }
  assert.deepEqual({ ...P.denominations(10) }, { hundreds: 0, tens: 1, ones: 0, total: 10 });
  assert.deepEqual({ ...P.denominations(100) }, { hundreds: 1, tens: 0, ones: 0, total: 100 });
}

// ---- identity + no-modal source contracts ----
{
  const css = fs.readFileSync('power-of-ten.css', 'utf8');
  const js = fs.readFileSync('power-of-ten.js', 'utf8');
  assert(!js.includes("createElement('dialog')"), 'invitation dialog abolished');
  assert(css.includes('body.power-identity-power .quantities'), 'Power frame');
  assert(css.includes('body.power-identity-transfer .quantities'), 'transfer echo frame');
  assert(css.includes('power-echo-faded'), 'echo fades after bridging move');
  assert(css.includes('.new-mystery.power-next'), 'gold Power Mystery button');
  assert(js.includes('sessionStorage'), 'session-based state');
  assert(js.includes('transferProblem(problem.operation, spec, currentRange()'), 'range-aware same-need transfer planner');
  assert(js.includes('powerPair(op, previous, currentRange()'), 'range-aware lesson pair planner');
  const bonus = js.slice(js.indexOf('function bonusWrapEl()'),
    js.indexOf('function unitRowEl('));
  assert(bonus.includes("iconHtml('controls/arrow-right'"),
    'pattern bonus arrow renders the custom arrow-right artwork');
  assert(!bonus.includes('textContent'),
    'pattern bonus arrow has no OS-font text form');
  assert.equal((js.match(/\\u2192/g) || []).length, 1,
    'the only Power arrow escape is the fusion fallback');
  const fusionPaint = js.slice(js.indexOf('function paintFusionEquation('),
    js.indexOf('function fusionGroup('));
  assert(fusionPaint.includes("iconHtml('controls/arrow-right'"),
    'fusion equation renders the custom arrow-right artwork');
  assert(fusionPaint.includes("equationText(false) + ' \\u2192'"),
    'fusion equation keeps its text fallback beside equationText');
  assert(css.includes('.pattern-arrow .lt-icon') &&
    css.includes('width: 18px; height: 18px'),
    'pattern arrow artwork is sized at 18px');
  for (const quest of ['addition-quest.js', 'cancellation-quest.js']) {
    const src = fs.readFileSync(quest, 'utf8');
    assert(fs.readFileSync('quest-super.js', 'utf8').includes('powerPending()'), quest + ' starts Power in-flow');
    assert(!src.includes('convertPowerExit'), quest + ' has no Power exit bypass');
    assert(fs.readFileSync('win-sequence.js', 'utf8').includes('commitExercise(deps.exercise().id'), quest + ' submits verified exercise completion');
    assert(!src.includes('transferProblem('), quest + ' cannot choose the owed transfer');
  }
}

// ---- DOM: seed bundle at 10 and 100, session reset, token once ----
function boot(victories = 0) {
  const dom = new JSDOM(fs.readFileSync('addition-quest.html', 'utf8'), {
    url: 'https://example.org/test/addition-quest.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true });
  const vt = installVirtualTime(w); activeVt = vt; // production durations, virtual clock
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {},
    speak: u => queueMicrotask(() => u.onend && u.onend()) };
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  /* Pin to addition via the v2 parent config (guided + free,
   * independent answers on, range covering 34 + 4): this suite
   * exercises the addition Power flow; mixing is
   * unified-quest.test.cjs. The specific problem is seeded as an
   * already-committed active exercise (mode null resumes
   * directly as normal), prior victories as the session collection, and a
   * far-off dueIn keeps Power out of these bundle checks. */
  const session = freshSession(false);
  session.wins = victories;
  session.collection = Array.from({ length: victories }, () => 'star');
  session.pattern = PV.normalizeState(null, session.collection);
  session.dueIn = 99;
  w.__questProfile = 'default'; // mirror first-paint profile resolution
  seedQuest(w, { path: '/test/', quest: 'addition',
    range: { lower: 0, upper: 50 }, session,
    active: { operation: 'addition', a: 34, b: 4, mode: null } });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(fs.readFileSync(filename, 'utf8'));
  }
  return { dom, w, d, vt, close: () => dom.window.close() };
}
async function waitFor(predicate) {
  for (let i = 0; i < 12000; i++) { // bounded: 300 virtual seconds
    if (predicate()) return;
    await activeVt.advance(25);
  }
  assert.fail('did not reach expected state');
}
async function guess38(game) {
  const { d } = game;
  await waitFor(() => !d.querySelector('#i-know').disabled);
  d.querySelector('#i-know').click();
  for (const digit of '38') d.querySelector(`.keypad-key[data-digit="${digit}"]`).click();
  d.querySelector('.keypad-key[data-digit="ok"]').click();
  await waitFor(() => d.body.dataset.phase === 'complete');
}
async function toPatternScreen(game) {
  /* Nothing auto-continues on any finish (2027-01-02
   * amendment): the finished win screen stands at its
   * review until the child taps the standing review Next;
   * the tap lands the pattern visit in place on that same
   * screen, where the palette stands. */
  await waitFor(() => {
    const r = game.d.querySelector('#review-next');
    return r && !r.hidden && !r.disabled;
  });
  game.d.querySelector('#review-next').click();
  await waitFor(() => game.d.body.classList.contains('pattern-entry'));
}

(async () => {
  // New session starts at zero. Pattern Rework: the win's prize
  // is counted at the pattern step — pick or Next — never before.
  {
    const game = boot();
    try {
      assert.equal(game.d.querySelector('.victory-shelf').dataset.total, '0');
      assert.equal(game.d.querySelector('.victory-chip').hidden, true);
      await guess38(game);
      const shelf = game.d.querySelector('.victory-shelf');
      assert.equal(shelf.dataset.total, '1', 'one token for the win, exactly once');
      assert.equal(game.d.querySelectorAll('.reward-groups .victory-denom.denom-1').length, 0,
        'the displayed count waits for the pattern step');
      await toPatternScreen(game);
      assert(game.d.querySelector('.pattern-play-choice'),
        'the palette is offered on the pattern screen');
      assert(!shelf.querySelector('.pattern-invitation'),
        'no stamp-pattern invitation exists any more');
      assert.equal(shelf.querySelectorAll('.pattern-example').length, 0,
        'no stamp example units');
      assert.equal(game.d.querySelector('#new-mystery').dataset.patternStamp, undefined,
        'New Mystery carries no pattern stamp');
      assert.equal(game.d.querySelector('#regroup-mystery').dataset.patternStamp, undefined,
        'no regroup choice exists');
      game.d.querySelector('#new-mystery').click();
      await waitFor(() =>
        game.d.querySelectorAll('.reward-groups .victory-denom.denom-1').length === 1);
      assert.equal(game.d.querySelectorAll('.reward-groups .victory-denom.denom-1').length, 1,
        'Next with no pick still banks the win as one collected one');
      assert.equal(shelf.dataset.collected, '1');
      const session = JSON.parse(game.w.sessionStorage
        .getItem('counting-worlds:quest-profile:/test/:default'));
      assert.equal(session.collection.length, 1);
      assert.equal(session.wins, 1);
    } finally { game.close(); }
  }
  // Seed 9 -> the pattern step settles the win into a ten
  // denomination (regrouping preserved through the deferral).
  {
    const game = boot(9);
    try {
      assert.equal(game.d.querySelector('.victory-shelf').dataset.total, '9');
      await guess38(game);
      const shelf = game.d.querySelector('.victory-shelf');
      assert.equal(shelf.dataset.total, '10', 'the ledger total is exact at once');
      assert(!game.d.querySelector('.reward-groups .victory-ten-bar'),
        'the ten bundle waits for the pattern step');
      await toPatternScreen(game);
      game.d.querySelector('#new-mystery').click();
      await waitFor(() => game.d.querySelector('.reward-groups .victory-ten-bar'));
      assert.equal(shelf.dataset.tens, '1');
      assert.equal(shelf.dataset.ones, '0');
      assert.equal(shelf.dataset.collected, '10');
      assert.equal(shelf.querySelectorAll('.victory-bay').length, 0,
        'no fixed ten-element row in the pattern design');
    } finally { game.close(); }
  }
  // Seed 99 -> the pattern step settles the win into a hundred.
  {
    const game = boot(99);
    try {
      await guess38(game);
      const shelf = game.d.querySelector('.victory-shelf');
      assert.equal(shelf.dataset.total, '100');
      await toPatternScreen(game);
      game.d.querySelector('#new-mystery').click();
      await waitFor(() => game.d.querySelector('.reward-groups .victory-hundred'));
      assert.equal(shelf.dataset.hundreds, '1');
      assert.equal(shelf.dataset.tens, '0');
      assert.equal(shelf.dataset.ones, '0');
    } finally { game.close(); }
  }
  console.log('power next-iteration: cadence, transfer, stamps, denominations, bundle, session passed');
})().catch(error => { console.error(error); process.exit(1); });
