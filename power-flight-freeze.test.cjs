'use strict';
/* Power lesson freeze regressions (Matt device, 2026-12-22, /test/
 * 5c5f30b, Solve Addition, Power of Ten 74 + 9): the lesson froze at
 * its completion handoff — both steps shown complete in the panel,
 * the answer never resolved, every control dead, no recovery.
 *
 * Proven root cause: power-of-ten.js carried a truncated copy of
 * the number-words table (TENS ended at 'fifty'). words(80) — the
 * lesson's anchor — returned undefined, words(74) returned
 * "undefined-four", and in the final result beat
 * cap(words(challenge.anchor)) threw a TypeError inside the async
 * advance() choreography, AFTER the last move had landed and the
 * panel had disclosed the final step (panel.dataset.stage = 2) but
 * BEFORE showFinalBox / flyResultToEquation / hooks.finished() —
 * so the celebration handoff never ran, the quest stayed solved +
 * 'celebrating' with input locked, and nothing could recover it.
 * Any Power lesson anchored at an exact ten from sixty up (or with
 * a base/answer in 60-99 spoken at a cap() beat) hit the same wall,
 * in any browser. Fix: complete the table (matching
 * CountingPlan.numberWord, including hundreds).
 *
 * Second, latent hang of the same class, found in the same audit:
 * the Power move's only pre-landing await is
 * Promise.all(flights.finished), built purely from WAAPI
 * anim.finished — a promise that does not settle while its
 * timeline is paused, which WebKit can leave behind after an
 * interruption. RoadTransit.boundedFinished now races every flight
 * (and the quests' layout settle FLIPs and cancellation's pair
 * hold) against the animation's own scheduled end + grace, the
 * same "never strands" pattern power-of-ten's convergeFusion
 * already used. The second lesson scenario below stalls every
 * WAAPI timeline during the final step and must still complete.
 *
 * Boots the real addition-quest stack (virtual time at production
 * durations, canonical recorded audio), per TESTING.md. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const PV = require('./pattern-victories.js');
const PP = require('./pattern-play.js');
const { freshSession } = require('./quest-progression.js');
const { seedQuest, installVirtualTime, installCanonicalAudio } =
  require('./quest-test-harness.cjs');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

function boot(problem, decorate) {
  const html = fs.readFileSync(path.join(__dirname, 'addition-quest.html'), 'utf8');
  const dom = new JSDOM(html, {
    url: 'https://example.org/test/addition-quest.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document, pending = [];
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  Object.defineProperty(d, 'hidden', { value: false, configurable: true });
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  let stall = false;
  w.HTMLElement.prototype.animate = function () {
    if (stall) return { finished: new Promise(() => {}), cancel() {}, finish() {} };
    return { finished: Promise.resolve(), cancel() {}, finish() {} };
  };
  const vt = installVirtualTime(w);
  installCanonicalAudio(w, pending);
  w.__questProfile = 'default';
  const session = freshSession();
  session.pattern = PV.createState();
  session.dueIn = 99; session.sincePower = 99;
  session.journey = { sessionId: 'seed', nextId: 10, active: null,
    obligation: { kind: 'power', operation: 'addition',
      problem: problem || { operation: 'addition', a: 74, b: 9 } },
    reservation: null, presentation: null, reservationOperation: null };
  if (decorate) decorate(session);
  seedQuest(w, { path: '/test/', quest: 'addition',
    range: { lower: 0, upper: 100 }, session });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js')
      w.eval(fs.readFileSync(path.join(__dirname, filename), 'utf8'));
  }
  return { dom, w, d, pending, vt,
           setStall: v => { stall = v; }, close: () => dom.window.close() };
}

/* Advance the virtual clock in small steps, ending recorded clips
 * as they start, until pred() or the bounded budget runs out. */
async function drive(t, pred, label, budgetMs = 120000) {
  let elapsed = 0;
  while (!pred()) {
    if (elapsed >= budgetMs)
      assert.fail('did not reach expected state: ' + label +
        ` after ${elapsed} virtual ms (phase=${t.d.body.dataset.phase})`);
    await t.vt.advance(50); elapsed += 50;
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
  }
  return elapsed;
}

/* Play a seeded Power lesson end to end through its own in-panel
 * choices: +distance to the anchor, then +remainder to the total.
 * With stallFinal, every WAAPI finished promise hangs during the
 * final step, as a paused WebKit timeline would. */
async function playLesson(t, sc, stallFinal) {
  const d = t.d, label = sc.a + ' + ' + sc.b;
  await drive(t, () => {
    const b = d.querySelector('#new-mystery');
    return b && !b.hidden && !b.disabled && b.dataset.powerNext === 'true';
  }, 'Power continuation offered (' + label + ')');
  d.querySelector('#new-mystery').click(); await flush();
  await drive(t, () =>
    d.querySelector('#eq-a').textContent === String(sc.a) &&
    d.querySelector('#eq-b').textContent === String(sc.b) &&
    !!d.querySelector('.power-ten'),
    'Power lesson ' + label + ' started');
  const choice = k =>
    d.querySelector('.power-ten-choices button[data-value="' + k + '"]');
  await drive(t, () => choice(String(sc.distance)),
    'first Power question offers its choices (' + label + ')');
  choice(String(sc.distance)).click(); await flush();
  await drive(t, () =>
    d.querySelectorAll('#left-grid .obj').length === sc.anchor &&
    d.body.dataset.phase === 'ready', 'first Power step landed (' + label + ')');
  eq(d.querySelectorAll('#right-grid .obj').length, sc.remainder,
     'after the anchor step the bottom garage holds the remainder (' + label + ')');
  await drive(t, () => choice(String(sc.remainder)),
    'second Power question offers its choices (' + label + ')');
  if (stallFinal) t.setStall(true);
  choice(String(sc.remainder)).click(); await flush();
  await drive(t, () => d.body.dataset.phase === 'complete',
    'final Power step completes (' + label + ')', 60000);
  if (stallFinal) t.setStall(false);
  eq(d.querySelectorAll('#left-grid .obj').length, sc.total,
     'final step lands: top garage holds ' + sc.total + ' (' + label + ')');
  eq(d.querySelectorAll('#right-grid .obj').length, 0,
     'final step lands: bottom garage empty (' + label + ')');
  /* The completion handoff releases input: the banner's
   * continuation (or review Next) becomes usable, and the lesson
   * panel marks itself complete. */
  await drive(t, () => {
    const b = d.querySelector('#new-mystery');
    const r = d.querySelector('#review-next');
    return (b && !b.hidden && !b.disabled) || (r && !r.hidden && !r.disabled);
  }, 'Power completion hands input back', 120000);
  ok(d.querySelector('.power-ten').classList.contains('power-ten-complete'),
     'lesson panel reaches its complete state');
}

(async () => {
  /* Unit contract, in a booted window: a flight whose WAAPI
   * finished never settles still completes at its scheduled end
   * plus grace, and its arrival callback fires exactly once. */
  {
    const t = boot(); await flush();
    t.setStall(true);
    let arrived = 0;
    const node = t.d.createElement('div');
    t.d.body.appendChild(node);
    const result = t.w.RoadTransit.animateUnits(
      [{ node, from: { x: 0, y: 0 }, to: { x: 0, y: 100 }, width: 30 }],
      { laneX: 0, portals: [], direction: 'down', duration: 600, delay: 0,
        onArrive: () => arrived++ });
    let resolved = false;
    result.finished.then(() => { resolved = true; });
    await t.vt.advance(600 + 350 - 10); await flush();
    eq(resolved, false, 'stalled flight has not finished before its bound');
    await t.vt.advance(50); await flush();
    eq(resolved, true, 'stalled flight finishes at its bound (duration + grace)');
    eq(arrived, 1, 'arrival fires exactly once for the stalled unit');
    t.setStall(false);
    t.close();
  }

  /* The words-table range, healthy timelines: lessons anchored at
   * 70, 80 (the device scenario) and 100 must all complete. On the
   * pre-fix table each died at a cap(words(...)) beat — 70/80 at
   * the final result beat, 100 in its hundreds form — and never
   * handed input back. */
  const scenarios = [
    { a: 65, b: 8, distance: 5, anchor: 70, remainder: 3, total: 73 },
    { a: 74, b: 9, distance: 6, anchor: 80, remainder: 3, total: 83 },
    { a: 92, b: 9, distance: 8, anchor: 100, remainder: 1, total: 101 }
  ];
  for (const sc of scenarios) {
    const t = boot({ operation: 'addition', a: sc.a, b: sc.b }); await flush();
    await playLesson(t, sc, false);
    ok(true, sc.a + ' + ' + sc.b + ' Power lesson completes (anchor ' + sc.anchor + ')');
    t.close();
  }

  /* The device lesson with final-step timelines stalled:
   * boundedFinished must carry the flight (and settle) home. */
  {
    const t = boot(); await flush();
    await playLesson(t, scenarios[1], true);
    ok(true, '74 + 9 Power lesson completes despite stalled flight timelines');
    t.close();
  }

  /* Uniform landing at a Power completion (Matt, 2026-12-25,
   * 13:33 + 13:36): the stash chosen before a Power of Ten
   * exercise lands when that exercise completes — and when
   * the completion presentation flies the win's arithmetic
   * reward, the face is her stashed symbol, not the Power
   * symbol, with the win's own stamp identity untouched.
   * The seeded pattern-play row is one heart from completing
   * star,heart at three repetitions, and the stash IS that
   * heart: the Power landing must assess and credit the
   * pattern completion exactly as an ordinary landing does.
   * Rects are stubbed after the final step so the reward
   * flight renders an element in the headless DOM. */
  {
    const t = boot({ operation: 'addition', a: 27, b: 8 }, session => {
      const play = PP.createState();
      play.proposal = { core: ['celebrations/star', 'celebrations/heart'],
        source: 'generated' };
      play.icons = ['celebrations/star', 'celebrations/heart',
        'celebrations/star', 'celebrations/heart', 'celebrations/star'];
      play.stash = 'celebrations/heart';
      play.lastPickVisit = 'win:seed';
      session.patternPlay = JSON.parse(JSON.stringify(play));
    });
    await flush();
    const d = t.d;
    await drive(t, () => {
      const b = d.querySelector('#new-mystery');
      return b && !b.hidden && !b.disabled &&
        b.dataset.powerNext === 'true';
    }, 'Power continuation offered (stash)');
    d.querySelector('#new-mystery').click(); await flush();
    await drive(t, () =>
      d.querySelector('#eq-a').textContent === '27' &&
      !!d.querySelector('.power-ten'), 'Power lesson started (stash)');
    const choice = k =>
      d.querySelector('.power-ten-choices button[data-value="' + k + '"]');
    await drive(t, () => choice('3'), 'distance choice (stash)');
    choice('3').click(); await flush();
    await drive(t, () =>
      d.querySelectorAll('#left-grid .obj').length === 30 &&
      d.body.dataset.phase === 'ready', 'anchor landed (stash)');
    await drive(t, () => choice('5'), 'remainder choice (stash)');
    choice('5').click(); await flush();
    t.w.HTMLElement.prototype.getBoundingClientRect = function () {
      return { left: 100, top: 100, width: 40, height: 40,
        right: 140, bottom: 140, x: 100, y: 100 };
    };
    let flight = null;
    await drive(t, () => {
      const el = d.querySelector('.reward-one-flight');
      if (el && !flight) {
        const stampEl = el.querySelector('.reward-one-stamp');
        flight = { stamp: el.dataset.stamp,
          face: stampEl ? stampEl.innerHTML : '' };
      }
      return !!flight;
    }, 'completion reward flight (stash)');
    ok(flight.face.includes('lt-celebrations-heart'),
      'the Power completion flies the stashed heart, not ' +
      'the Power symbol');
    ok(flight.stamp !== 'celebrations/heart',
      'the flight keeps the win\'s own stamp identity');
    const session = JSON.parse(t.w.sessionStorage.getItem(
      'counting-worlds:quest-profile:/test/:default'));
    eq(session.patternPlay.stash, null,
      'the stash is consumed by the Power landing');
    eq(session.patternPlay.completedCycles, 1,
      'the landing at the Power completion completed the ' +
      'pattern and was credited, as at any landing');
    t.close();
  }

  console.log(`Power flight freeze passed: ${checks} checks (words-table completion handoffs at anchors 70/80/100, boundedFinished unit bound, stalled-timeline lesson completion, stash landing + flown face at a Power completion).`);
})().catch(e => { console.error(e); process.exitCode = 1; });
