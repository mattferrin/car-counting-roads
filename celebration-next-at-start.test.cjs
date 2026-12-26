'use strict';
/* Celebration Next at performance start (device report, Matt,
 * 2026-12-24): while Ayan was playing, one celebration began and
 * its Next was NOT live — he had to wait for the celebration to
 * finish before he could tap onward, while in other places Next
 * was tappable the moment the celebration started. The rule:
 * once a celebration performance starts, the forward control for
 * that state is enabled and its click works, in EVERY place.
 *
 * Proven divergence on the unfixed base: the gate over every
 * banner continuation is the celebration receipt, and
 * quest-celebration's presentRequired acknowledged that receipt
 * for a character celebration after a short visible beat
 * (450ms) but for a pattern completion/discovery only once the
 * performance had FULLY finished (done === 'finished'). So a
 * pattern win's Next (or its review Next) stayed locked for the
 * whole dance + song, while an ordinary win's Next went live at
 * performance start. One receipt beat for every kind is the fix.
 *
 * This suite drives real wins in both quests and asserts, at
 * performance start (stage playing, bounded well below the
 * performance's own length), that the forward control is live
 * and that clicking it advances exactly once to the same
 * destination the settled flow would reach, with the win and
 * its rewards counted exactly once. The character/review and
 * plain-banner cases pin the already-correct kinds so the rule
 * is proven uniform, not just pattern-patched.
 *
 * Pattern Rework (2026-12-25): the stamp-pattern completion and
 * discovery performances this suite was built around no longer
 * exist — wins never build stamp patterns. Their successors are
 * the Pattern Play discovery/completion banners on the pattern
 * screen, and the same rule applies there in its strongest
 * form: the banner never gates anything, so the pattern
 * screen's Next is live the moment the celebration shows.
 * Sections 1-2 pin that; sections 3-5 are unchanged. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const PV = require('./pattern-victories.js');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const A = 'star', B = 'regroup';
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

function patternSeed(active) {
  const state = PV.createState();
  for (const stamp of active || []) {
    PV.recordWin(state, { stamp, eligible: true }, {});
  }
  state.exploration = true;
  return state;
}
function startSession(pattern, wins) {
  return { wins: wins || 0, powerCount: 0, dueIn: 99, interval: 6,
    pending: false, sincePower: 99,
    collection: PV.collectedEvents(pattern).map(e => e.stamp),
    pattern };
}
function boot(quest, opts) {
  const o = opts || {};
  const dom = new JSDOM(read(quest + '-quest.html'), {
    url: 'https://example.org/test/' + quest + '-quest.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true }); // reduced motion, like the pattern suite
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  /* jsdom rects are zero; the receipt's visible beat needs the
   * celebration stage to read as on-screen, as on a device. */
  const zeroRect = w.HTMLElement.prototype.getBoundingClientRect;
  w.HTMLElement.prototype.getBoundingClientRect = function () {
    return this.classList && this.classList.contains('qc-stage')
      ? { x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 200, width: 320, height: 200 }
      : zeroRect.call(this);
  };
  const vt = installVirtualTime(w);
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {},
    speak: u => queueMicrotask(() => u.onend && u.onend()) };
  w.__questProfile = 'default';
  const session = o.session || startSession(patternSeed([]), 0);
  const active = o.active !== undefined ? o.active
    : { operation: quest, a: quest === 'addition' ? 47 : 44,
        b: quest === 'addition' ? 26 : 27, mode: 'normal' };
  seedQuest(w, { path: '/test/', quest,
    range: o.range || { lower: 0, upper: 100 },
    independentAnswers: true, session, active });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(read(filename));
  }
  return { dom, w, d, quest, vt, close: () => dom.window.close() };
}
async function waitFor(t, predicate, label, capMs) {
  const cap = capMs || 300000;
  for (let e = 0; e < cap; e += 25) {
    if (predicate()) return e;
    await t.vt.advance(25);
  }
  assert.fail('did not reach expected state: ' + label);
}
function sessionOf(t) {
  return JSON.parse(t.w.sessionStorage.getItem(
    'counting-worlds:quest-profile:/test/:default'));
}
function operands(t) {
  return [Number(t.d.querySelector('#eq-a').textContent),
    Number(t.d.querySelector('#eq-b').textContent)];
}
async function solveByGuess(t) {
  const { d } = t;
  const [a, b] = operands(t);
  const answer = t.quest === 'addition' ? a + b : a - b;
  if (d.querySelector('#keypad-sheet').hidden) {
    await waitFor(t, () => !d.querySelector('#i-know').disabled, 'I know! live');
    d.querySelector('#i-know').click();
  }
  for (const digit of String(answer)) {
    d.querySelector('.keypad-key[data-digit="' + digit + '"]').click();
  }
  d.querySelector('.keypad-key[data-digit="ok"]').click();
  await waitFor(t, () => d.body.dataset.phase === 'complete', 'problem complete');
}
function liveForward(t) {
  const rn = t.d.querySelector('#review-next');
  if (rn && !rn.hidden && !rn.disabled) return rn;
  const nm = t.d.querySelector('#new-mystery');
  if (nm && !nm.hidden && !nm.disabled) return nm;
  return null;
}
function playingStage(t) {
  const s = t.d.querySelector('#celebrate-banner .qc-stage');
  return s && s.classList.contains('qc-playing') ? s : null;
}
/* The heart of the suite: from the moment the celebration stage
 * starts playing, the forward control must go live within one
 * shared visible beat (the receipt's 450ms, plus polling slack)
 * — never at performance end — while the stage is still up. */
async function assertNextLiveAtPerformanceStart(t, label) {
  await waitFor(t, () => !!playingStage(t), label + ': performance starts');
  const stage = playingStage(t);
  let live = null, elapsed = 0;
  for (; elapsed < 1500; elapsed += 25) {
    live = liveForward(t);
    if (live) break;
    await t.vt.advance(25);
  }
  ok(!!live, label + ': forward control live at performance start ' +
    '(not live within 1500ms of the stage playing)');
  ok(elapsed <= 1500, label + ': live within the shared beat, took ' + elapsed + 'ms');
  ok(stage.isConnected && !!playingStage(t),
    label + ': the performance is still underway when Next goes live');
  ok(!sessionOf(t).journey.presentation,
    label + ': the presentation receipt has settled at performance start');
  return live;
}
/* Advance the arithmetic review (setup helper): waits for the
 * settled review Next and taps it into the pattern-only view. */
async function advanceReview(t, label) {
  await waitFor(t, () => {
    const r = t.d.querySelector('#review-next');
    return r && !r.hidden && !r.disabled;
  }, label + ': review Next ready');
  t.d.querySelector('#review-next').click();
  await waitFor(t, () => t.d.body.classList.contains('pattern-entry'),
    label + ': pattern-only view entered');
}
function choiceButton(t, stamp) {
  return t.d.querySelector(
    '#celebrate-banner button[data-pattern-stamp="' + stamp + '"]');
}
async function chooseStamp(t, stamp, label) {
  await waitFor(t, () => {
    const b = choiceButton(t, stamp);
    return b && !b.hidden && !b.disabled;
  }, label + ': ' + stamp + ' choice offered');
  choiceButton(t, stamp).click();
  await waitFor(t, () => t.d.body.dataset.phase !== 'complete',
    label + ': chosen problem started');
}

(async () => {
  /* ===== 1. Pattern Play completion, both quests: the
   * completing pick credits the completion (model state —
   * the final wireframe has no banner row) and the pattern
   * screen's Next is live at that same moment; a tap
   * advances exactly once and every win counted exactly once. */
  for (const quest of ['addition', 'cancellation']) {
    const t = boot(quest, { session: startSession(patternSeed([]), 0) });
    try {
      let completed = false, wins = 0;
      for (let visit = 0; visit < 12 && !completed; visit++) {
        await solveByGuess(t); wins++;
        await advanceReview(t, quest + ' completion drive');
        const next = t.d.querySelector('.pattern-play').dataset.expectedNext;
        ok(next, quest + ': the pattern always names the next icon');
        t.d.querySelector(
          '.pattern-play-choice[data-icon="' + next + '"]').click();
        if (sessionOf(t).patternPlay.completedCycles > 0) {
          completed = true;
        } else {
          t.d.querySelector('#new-mystery').click();
          await waitFor(t, () => t.d.body.dataset.phase !== 'complete',
            quest + ': next problem started');
        }
      }
      ok(completed, quest + ': following the pattern completes it');
      eq(t.d.querySelector('.pattern-play-celebration'), null,
        quest + ': no celebration banner row exists in the display');
      const nm = t.d.querySelector('#new-mystery');
      ok(nm && !nm.hidden && !nm.disabled,
        quest + ': Next is live on the completing pick\'s screen');
      nm.click();
      await waitFor(t, () => t.d.body.dataset.phase !== 'complete',
        quest + ': tap starts the next problem');
      eq(sessionOf(t).wins, wins, quest + ': every win counted exactly once');
      /* The completion awards its emblem on top of the wins
       * (Matt, 2026-12-25 17:52): the collection holds every
       * win's prize exactly once, plus the one pattern bonus
       * for the one completed cycle. */
      eq(sessionOf(t).collection.length, wins + 1,
        quest + ': every prize counted exactly once, plus the pattern emblem');
      eq(sessionOf(t).pattern.events
        .filter(e => e.kind === 'bonus' && e.stamp === 'pattern').length, 1,
        quest + ': exactly one pattern emblem awarded');
      eq(sessionOf(t).patternPlay.icons.length, 0,
        quest + ': completion collected and reset the pattern');
      eq(sessionOf(t).patternPlay.completedCycles, 1,
        quest + ': exactly one completed cycle');
    } finally { t.close(); }
  }

  /* ===== 2. Pattern Play discovery, both quests: same rule at
   * the first repetition of the followed proposal. Discovery
   * is credited in the model (discoveredKeys); the wireframe
   * display has no banner row. ===== */
  for (const quest of ['addition', 'cancellation']) {
    const t = boot(quest, { session: startSession(patternSeed([]), 0) });
    try {
      let discovered = false, wins = 0;
      for (let visit = 0; visit < 6 && !discovered; visit++) {
        await solveByGuess(t); wins++;
        await advanceReview(t, quest + ' discovery drive');
        const next = t.d.querySelector('.pattern-play').dataset.expectedNext;
        t.d.querySelector(
          '.pattern-play-choice[data-icon="' + next + '"]').click();
        if (sessionOf(t).patternPlay.discoveredKeys.length > 0) {
          discovered = true;
        } else {
          t.d.querySelector('#new-mystery').click();
          await waitFor(t, () => t.d.body.dataset.phase !== 'complete',
            quest + ': next problem started');
        }
      }
      ok(discovered, quest + ': following the pattern discovers it');
      ok(/@proposal$/.test(
          sessionOf(t).patternPlay.discoveredKeys[0] || ''),
        quest + ': discovery on the proposal path');
      const nm = t.d.querySelector('#new-mystery');
      ok(nm && !nm.hidden && !nm.disabled,
        quest + ': Next is live on the discovering pick\'s screen');
      nm.click();
      await waitFor(t, () => t.d.body.dataset.phase !== 'complete',
        quest + ': tap starts the next problem');
      eq(sessionOf(t).wins, wins, quest + ': discovery — wins counted once');
      eq(sessionOf(t).patternPlay.completedCycles, 0,
        quest + ': discovery alone completes nothing');
    } finally { t.close(); }
  }

  /* ===== 3. Ordinary character win through the review, both
   * quests: the review Next is the forward control and it is
   * live at performance start (the already-correct kind, pinned
   * so the rule is uniform). ===== */
  for (const quest of ['addition', 'cancellation']) {
    const t = boot(quest, { session: startSession(patternSeed([]), 0) });
    try {
      await solveByGuess(t);
      const live = await assertNextLiveAtPerformanceStart(t,
        quest + ' ordinary review');
      eq(live.id, 'review-next',
        quest + ': ordinary review — the review Next is the forward control');
      live.click();
      await waitFor(t, () => t.d.body.classList.contains('pattern-entry'),
        quest + ' ordinary review: tap reaches the pattern-only view');
      eq(sessionOf(t).wins, 1, quest + ': ordinary — win counted once');
    } finally { t.close(); }
  }

  /* ===== 4. Plain win in the tiniest range: the pattern step
   * follows anyway (Pattern Rework — no range ever suspends
   * it). The review Next is live at performance start; the
   * pattern screen's Next then starts the next problem. ===== */
  for (const quest of ['addition', 'cancellation']) {
    const t = boot(quest, {
      range: { lower: 0, upper: 2 },
      session: startSession(patternSeed([]), 0),
      active: { operation: quest, a: quest === 'addition' ? 1 : 2,
        b: 1, mode: 'normal' } });
    try {
      await solveByGuess(t);
      const live = await assertNextLiveAtPerformanceStart(t,
        quest + ' plain banner Next');
      eq(live.id, 'review-next',
        quest + ': plain win — the review Next is the forward control');
      live.click();
      await waitFor(t, () => t.d.body.classList.contains('pattern-entry'),
        quest + ' plain win: tap reaches the pattern view even in range 0-2');
      ok(t.d.querySelector('.pattern-play-choice'),
        quest + ': the palette is offered even in the tiniest range');
      t.d.querySelector('#new-mystery').click();
      await waitFor(t, () => t.d.body.dataset.phase !== 'complete',
        quest + ' plain win: pattern Next starts the next problem');
      eq(sessionOf(t).wins, 1, quest + ': plain win counted once');
    } finally { t.close(); }
  }

  /* ===== 5. Inverse pair stage 1 (addition page): the stage-1
   * win's Next is live at performance start and its click
   * restores the mirror stage. ===== */
  {
    const session = startSession(patternSeed([]), 0);
    session.journey = { sessionId: 'seed', nextId: 10,
      active: { id: 'seed:1', kind: 'ordinary', operation: 'addition',
        a: 10, b: 3, range: { lower: 0, upper: 100 }, inverse: 1,
        mode: 'normal', choice: null, assisted: false },
      obligation: null, reservation: null, presentation: null,
      reservationOperation: null };
    /* Hand the controller the complete session (active: null):
     * the harness's active rebuild would drop the inverse mark. */
    const t = boot('addition', { session, active: null });
    try {
      await solveByGuess(t); // 10 + 3, stage 1 of the pair
      /* A pair win's continuation is the mirror stage itself —
       * no arithmetic review stands in front of it — so the
       * banner Next is the forward control, live at performance
       * start, and its click restores stage 2 in place. */
      const live = await assertNextLiveAtPerformanceStart(t,
        'inverse stage 1');
      eq(live.id, 'new-mystery',
        'inverse stage 1: the banner Next is the forward control');
      live.click();
      await waitFor(t, () => {
        const [a, b] = operands(t);
        return a === 13 && b === 3 &&
          t.d.body.dataset.phase !== 'complete';
      }, 'inverse stage 1: tap restores the mirror stage (13 - 3)');
      eq(sessionOf(t).wins, 1, 'inverse stage 1: win counted once');
    } finally { t.close(); }
  }

  console.log('Celebration Next at performance start: Pattern ' +
    'Play completion and discovery banners never gate Next, and ' +
    'ordinary review, the tiny-range win and the inverse pair ' +
    'stage all release their forward control at the shared ' +
    'performance-start beat in both quests; a tap there ' +
    'advances exactly once — ' + checks + ' checks passed.');
})().catch(err => { console.error(err); process.exit(1); });
