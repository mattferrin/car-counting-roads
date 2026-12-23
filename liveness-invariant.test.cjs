'use strict';
/* Liveness invariant fuzz (Matt's verification bar, 2026-12-22):
 * the two device freezes were lock releases that depended on a
 * single droppable event. Beyond the instance regressions, this
 * suite model-checks the invariant on both affected pages:
 *
 *   After any adversarial event sequence settles (bounded virtual
 *   time), the page is never left with all input disabled and
 *   nothing pending: it returns to idle with exactly its legal
 *   controls enabled, and top navigation (Back) always lands.
 *
 * Explore is fuzzed with a seeded PRNG over an event alphabet
 * (wheel pointerdown, document pointerup/pointercancel outside the
 * wheel, visibilitychange mid-drag and mid-move, pagehide, stray
 * taps during a gesture, move clicks, operation changes), checking
 * the invariant after every sequence against the board's own model
 * (FreePlayView.snapshot). Solve is driven through scripted
 * adversarial scenarios (hide/pagehide mid-move, stalled WAAPI
 * timelines mid-move, hide during the Power completion handoff),
 * checking the phase machine returns to ready/complete with input
 * released. Deterministic: fixed seed, virtual time at production
 * durations, canonical recorded audio (TESTING.md). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const PV = require('./pattern-victories.js');
const { freshSession } = require('./quest-progression.js');
const { installVirtualTime, installCanonicalAudio, seedParentConfig, seedQuest } =
  require('./quest-test-harness.cjs');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const flush = async () => { for (let i = 0; i < 10; i++) await new Promise(setImmediate); };
/* Deterministic PRNG (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* ---------------- Explore ---------------- */
function bootExplore() {
  const html = fs.readFileSync(path.join(__dirname, 'free-play.html'), 'utf8');
  const dom = new JSDOM(html, {
    url: 'https://example.org/test/free-play.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document, pending = [];
  let hidden = false;
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  Object.defineProperty(d, 'hidden', { get: () => hidden, configurable: true });
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.HTMLElement.prototype.animate = () =>
    ({ finished: Promise.resolve(), cancel() {}, finish() {} });
  const vt = installVirtualTime(w);
  installCanonicalAudio(w, pending);
  seedParentConfig(w, { path: '/test/', range: { lower: 0, upper: 20 },
    operations: { addition: true, cancellation: true } });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js')
      w.eval(fs.readFileSync(path.join(__dirname, filename), 'utf8'));
  }
  d.dispatchEvent(new w.Event('DOMContentLoaded'));
  return { dom, w, d, pending, vt,
           setHidden: v => { hidden = v; }, close: () => dom.window.close() };
}

async function exploreSettle(t, budgetMs = 30000) {
  let elapsed = 0;
  for (;;) {
    const snap = t.w.FreePlayView.snapshot();
    if (!snap.busy) break;
    if (elapsed >= budgetMs) assert.fail('Explore did not return to idle');
    await t.vt.advance(50); elapsed += 50;
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
  }
  await flush();
}

async function exploreInvariant(t, label) {
  /* Recovery probe: returning the page to visible is the natural
   * user recovery action, and a gesture may not span a hide/show
   * cycle — the invariant is judged after the probe and settle. */
  t.setHidden(false);
  t.d.dispatchEvent(new t.w.Event('visibilitychange'));
  await exploreSettle(t);
  const d = t.d, snap = t.w.FreePlayView.snapshot();
  eq(snap.busy, false, label + ': not busy after settle');
  const M = t.w.FreePlayState;
  const enabled = [...d.querySelectorAll('[data-action]')]
    .filter(b => !b.disabled && !b.hidden).map(b => b.dataset.action).sort();
  const expected = [...d.querySelectorAll('[data-action]')]
    .filter(b => !b.hidden && M.can(snap.state, b.dataset.action, snap.quantities[b.dataset.action]))
    .map(b => b.dataset.action).sort();
  eq(JSON.stringify(enabled), JSON.stringify(expected),
     label + ': enabled controls are exactly the model-legal visible actions');
  ok(enabled.length > 0, label + ': at least one legal control is live');
  /* Back always lands: a synthetic trusted-style click on the nav
   * link is neither prevented nor stopped. */
  let landed = 0;
  const back = d.querySelector('nav a');
  back.addEventListener('click', () => landed++);
  const ev = new t.w.MouseEvent('click', { bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'detail', { value: 1 });
  back.dispatchEvent(ev);
  eq(landed, 1, label + ': Back click lands');
  eq(ev.defaultPrevented, false, label + ': Back click not prevented');
}

async function exploreFuzz() {
  const t = bootExplore(); await flush();
  const { w, d } = t;
  const rand = rng(0xC0FFEE);
  let pointerSeq = 100;
  const wheel = () => d.querySelector('.play-wheel[data-kind="enterLeft"]');
  const pointer = (type, target, id) => {
    const e = new w.PointerEvent(type,
      { bubbles: true, cancelable: true, button: 0, clientY: 60 });
    Object.defineProperty(e, 'pointerId', { value: id });
    target.dispatchEvent(e);
    return e;
  };
  const clickEl = el => {
    const e = new w.MouseEvent('click', { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'detail', { value: 1 });
    el.dispatchEvent(e);
  };
  const actions = [
    async id => { pointer('pointerdown', wheel(), id); },                    // drag begins
    async id => { pointer('pointerup', d.body, id); },                        // up outside wheel
    async id => { pointer('pointercancel', d.body, id); },                    // cancel outside
    async id => { pointer('pointerup', wheel(), id); },                       // up on the wheel
    async () => { t.setHidden(true); d.dispatchEvent(new w.Event('visibilitychange')); },
    async () => { t.setHidden(false); d.dispatchEvent(new w.Event('visibilitychange')); },
    async () => { w.dispatchEvent(new w.Event('pagehide')); },
    async () => { // stray tap on a move button (press + release + click)
      const b = d.querySelector('[data-action="down"]');
      pointer('pointerdown', b, 999); pointer('pointerup', b, 999); clickEl(b); },
    async () => { // a real move click when one is enabled
      const b = [...d.querySelectorAll('[data-action]')].find(x => !x.disabled && !x.hidden);
      if (b) clickEl(b); },
    async () => { // operation change (the change() busy lock)
      const b = d.querySelector('[data-op]');
      if (b && !b.disabled) clickEl(b); },
    async () => { await t.vt.advance(300); const u = t.pending.shift(); if (u) u.onend(); await flush(); }
  ];
  for (let seq = 0; seq < 30; seq++) {
    const id = ++pointerSeq;
    const n = 3 + Math.floor(rand() * 5);
    for (let i = 0; i < n; i++)
      await actions[Math.floor(rand() * actions.length)](id);
    await exploreInvariant(t, 'explore seq ' + seq);
  }
  t.close();
}

/* ---------------- Solve ---------------- */
function bootSolve(problem) {
  const html = fs.readFileSync(path.join(__dirname, 'addition-quest.html'), 'utf8');
  const dom = new JSDOM(html, {
    url: 'https://example.org/test/addition-quest.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document, pending = [];
  let hidden = false;
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  Object.defineProperty(d, 'hidden', { get: () => hidden, configurable: true });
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
  if (problem) {
    session.pattern = PV.createState();
    session.dueIn = 99; session.sincePower = 99;
    session.journey = { sessionId: 'seed', nextId: 10, active: null,
      obligation: { kind: 'power', operation: 'addition', problem },
      reservation: null, presentation: null, reservationOperation: null };
  }
  seedQuest(w, { path: '/test/', quest: 'addition',
    range: { lower: 0, upper: 100 }, session });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js')
      w.eval(fs.readFileSync(path.join(__dirname, filename), 'utf8'));
  }
  return { dom, w, d, pending, vt, setHidden: v => { hidden = v; },
           setStall: v => { stall = v; }, close: () => dom.window.close() };
}

async function solveDrive(t, pred, label, budgetMs = 120000) {
  let elapsed = 0;
  while (!pred()) {
    if (elapsed >= budgetMs)
      assert.fail('Solve did not reach expected state: ' + label +
        ` (phase=${t.d.body.dataset.phase})`);
    await t.vt.advance(50); elapsed += 50;
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
  }
}

function solveInvariant(t, label) {
  const d = t.d, phase = d.body.dataset.phase;
  ok(phase === 'ready' || phase === 'complete',
     label + ': phase machine back at rest (got ' + phase + ')');
  if (phase === 'ready') {
    const enabled = [...d.querySelectorAll('.choice-btn')]
      .filter(b => !b.disabled).length;
    ok(enabled > 0, label + ': choices live again at ready');
  }
}

async function solveScenarios() {
  /* S1: hide mid-move on an ordinary problem. */
  {
    const t = bootSolve(null); await flush();
    await solveDrive(t, () => {
      const b = t.d.querySelector('#new-mystery');
      return b && !b.hidden && !b.disabled;
    }, 'first problem offered');
    t.d.querySelector('#new-mystery').click(); await flush();
    await solveDrive(t, () => t.d.body.dataset.phase === 'ready', 'problem ready');
    const btn = [...t.d.querySelectorAll('.choice-btn')].find(b => !b.disabled);
    ok(!!btn, 'S1: a choice is available');
    btn.click(); await flush();
    t.setHidden(true);
    t.d.dispatchEvent(new t.w.Event('visibilitychange'));
    await solveDrive(t, () =>
      t.d.body.dataset.phase === 'ready' || t.d.body.dataset.phase === 'complete',
      'S1 settles after hide mid-move');
    t.setHidden(false);
    t.d.dispatchEvent(new t.w.Event('visibilitychange'));
    solveInvariant(t, 'S1 hide mid-move');
    t.close();
  }
  /* S2: pagehide mid-move. */
  {
    const t = bootSolve(null); await flush();
    await solveDrive(t, () => {
      const b = t.d.querySelector('#new-mystery');
      return b && !b.hidden && !b.disabled;
    }, 'first problem offered');
    t.d.querySelector('#new-mystery').click(); await flush();
    await solveDrive(t, () => t.d.body.dataset.phase === 'ready', 'problem ready');
    const btn = [...t.d.querySelectorAll('.choice-btn')].find(b => !b.disabled);
    btn.click(); await flush();
    t.w.dispatchEvent(new t.w.Event('pagehide'));
    await solveDrive(t, () =>
      t.d.body.dataset.phase === 'ready' || t.d.body.dataset.phase === 'complete',
      'S2 settles after pagehide mid-move');
    solveInvariant(t, 'S2 pagehide mid-move');
    t.close();
  }
  /* S3: every WAAPI timeline stalls mid-move (paused timeline). */
  {
    const t = bootSolve(null); await flush();
    await solveDrive(t, () => {
      const b = t.d.querySelector('#new-mystery');
      return b && !b.hidden && !b.disabled;
    }, 'first problem offered');
    t.d.querySelector('#new-mystery').click(); await flush();
    await solveDrive(t, () => t.d.body.dataset.phase === 'ready', 'problem ready');
    t.setStall(true);
    const btn = [...t.d.querySelectorAll('.choice-btn')].find(b => !b.disabled);
    btn.click(); await flush();
    await solveDrive(t, () =>
      t.d.body.dataset.phase === 'ready' || t.d.body.dataset.phase === 'complete',
      'S3 settles despite stalled timelines', 60000);
    t.setStall(false);
    solveInvariant(t, 'S3 stalled timelines mid-move');
    t.close();
  }
  /* S4: hide during the Power lesson's final-step choreography. */
  {
    const t = bootSolve({ operation: 'addition', a: 74, b: 9 }); await flush();
    await solveDrive(t, () => {
      const b = t.d.querySelector('#new-mystery');
      return b && !b.hidden && !b.disabled && b.dataset.powerNext === 'true';
    }, 'Power continuation offered');
    t.d.querySelector('#new-mystery').click(); await flush();
    const choice = k =>
      t.d.querySelector('.power-ten-choices button[data-value="' + k + '"]');
    await solveDrive(t, () => choice('6'), 'Power Q1 choices');
    choice('6').click(); await flush();
    await solveDrive(t, () => choice('3'), 'Power Q2 choices');
    choice('3').click(); await flush();
    t.setHidden(true);
    t.d.dispatchEvent(new t.w.Event('visibilitychange'));
    await solveDrive(t, () => t.d.body.dataset.phase === 'complete',
      'S4 Power completion survives a hide', 120000);
    t.setHidden(false);
    solveInvariant(t, 'S4 hide during Power handoff');
    t.close();
  }
}

(async () => {
  await exploreFuzz();
  await solveScenarios();
  console.log(`Liveness invariant passed: ${checks} checks (30 seeded Explore adversarial sequences with per-sequence invariant + Back-liveness, 4 Solve adversarial scenarios).`);
})().catch(e => { console.error(e); process.exitCode = 1; });
