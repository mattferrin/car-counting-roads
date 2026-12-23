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
const { freshSession } = require('./quest-progression.js');
const { seedQuest, installVirtualTime, installCanonicalAudio } =
  require('./quest-test-harness.cjs');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

function boot() {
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
      problem: { operation: 'addition', a: 74, b: 9 } },
    reservation: null, presentation: null, reservationOperation: null };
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

/* Play the seeded 74 + 9 Power lesson end to end through its own
 * in-panel choices (+6 to the anchor 80, then +3 to 83). With
 * stallFinal, every WAAPI finished promise hangs during the final
 * step, as a paused WebKit timeline would. */
async function playLesson(t, stallFinal) {
  const d = t.d;
  await drive(t, () => {
    const b = d.querySelector('#new-mystery');
    return b && !b.hidden && !b.disabled && b.dataset.powerNext === 'true';
  }, 'Power continuation offered');
  d.querySelector('#new-mystery').click(); await flush();
  await drive(t, () =>
    d.querySelector('#eq-a').textContent === '74' &&
    d.querySelector('#eq-b').textContent === '9' &&
    !!d.querySelector('.power-ten'),
    'Power lesson 74 + 9 started');
  const choice = k =>
    d.querySelector('.power-ten-choices button[data-value="' + k + '"]');
  await drive(t, () => choice('6'), 'first Power question offers its choices');
  choice('6').click(); await flush();
  await drive(t, () =>
    d.querySelectorAll('#left-grid .obj').length === 80 &&
    d.body.dataset.phase === 'ready', 'first Power step landed (+6 -> 80)');
  eq(d.querySelectorAll('#right-grid .obj').length, 3,
     'after +6 the bottom garage holds 3');
  await drive(t, () => choice('3'), 'second Power question offers its choices');
  if (stallFinal) t.setStall(true);
  choice('3').click(); await flush();
  await drive(t, () => d.body.dataset.phase === 'complete',
    'final Power step completes', 60000);
  if (stallFinal) t.setStall(false);
  eq(d.querySelectorAll('#left-grid .obj').length, 83,
     'final step lands: top garage holds 83');
  eq(d.querySelectorAll('#right-grid .obj').length, 0,
     'final step lands: bottom garage empty');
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

  /* The device scenario, healthy timelines: 74 + 9 must complete.
   * On the pre-fix words table this died at the final result beat
   * with a TypeError and never handed input back. */
  {
    const t = boot(); await flush();
    await playLesson(t, false);
    ok(true, '74 + 9 Power lesson completes with healthy timelines');
    t.close();
  }

  /* Same lesson, final-step timelines stalled: boundedFinished
   * must carry the flight (and settle) home anyway. */
  {
    const t = boot(); await flush();
    await playLesson(t, true);
    ok(true, '74 + 9 Power lesson completes despite stalled flight timelines');
    t.close();
  }

  console.log(`Power flight freeze passed: ${checks} checks (words-table completion handoff at anchor 80, boundedFinished unit bound, stalled-timeline lesson completion).`);
})().catch(e => { console.error(e); process.exitCode = 1; });
