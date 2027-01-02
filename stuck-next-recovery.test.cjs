'use strict';
/* Stuck Next / Back-to-gate recovery (device report, 2026-12-24):
 * a completed subtraction Solve (63 − 9 = 54, transfer stamp
 * earned) was left idle for a long time; on return the board was
 * exactly as left but the win banner's Next was flat, grey and
 * dead — indefinitely — and the header Back landed on the
 * landing gate instead of the game picker.
 *
 * Two defects, one per symptom:
 *  1. Continuation liveness lived entirely inside the win's own
 *     beats: the celebration receipt (finishPresentation), the
 *     reward flights and the review watchdog are in-page timers
 *     and promises. A page that loses those beats while idle
 *     (iOS suspends/discards timers, animations and audio in a
 *     backgrounded tab) kept the pending presentation forever,
 *     because nothing re-examined it on return. PowerOfTen now
 *     exposes recoverOnReturn(): the controllers call it on
 *     visibility/pageshow returns, a short grace is armed BY the
 *     return, and whatever is still pending settles to the
 *     committed state (exactly once, no duplicated rewards).
 *     The same shape sits one step earlier in the win sequence:
 *     the final move's place-value song moment (stillTenMoment /
 *     tenInOneMoment) parks the win behind a poll, an audio
 *     promise and one absolute-bound timer; the controllers keep
 *     that wait and release it on return once the song has
 *     stopped or its bound has lapsed.
 *  2. The entry marker is written exactly once, by the gate's
 *     Play forward, but a restored session can carry a live
 *     journey in a session where the marker is absent (reload /
 *     BFCache / relaunch arrivals never bounce and never mark).
 *     That session's first fresh navigation — Back to the
 *     picker, a cross-operation forward — bounced to the gate
 *     mid-game. adult-nav's bounce is now journey-aware: an
 *     arrival carrying a journey in progress restores the
 *     marker and never bounces; the picker also accepts an
 *     established session; a fresh arrival with no journey
 *     still bounces to the gate exactly as before.
 *
 * The idle model used here is timer destruction (the virtual
 * clock is reset at the win, as a discard destroys the page's
 * timers): with merely frozen timers the old code recovered on
 * its own, so destruction is the case that must be proven. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { seedQuest, seedParentConfig, installVirtualTime, installCanonicalAudio } =
  require('./quest-test-harness.cjs');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

/* ---------- shared game-boot helpers (mirroring idle-restore) ---------- */
function dumpStorage(w) {
  const snap = { session: {}, local: {} };
  for (let i = 0; i < w.sessionStorage.length; i++) {
    const k = w.sessionStorage.key(i); snap.session[k] = w.sessionStorage.getItem(k);
  }
  for (let i = 0; i < w.localStorage.length; i++) {
    const k = w.localStorage.key(i); snap.local[k] = w.localStorage.getItem(k);
  }
  return snap;
}
function sessionOf(w) {
  const key = Object.keys(dumpStorage(w).session)
    .find(k => k.startsWith('counting-worlds:'));
  return JSON.parse(w.sessionStorage.getItem(key));
}
async function step(t, ms) {
  for (let e = 0; e < ms; e += 100) {
    await t.vt.advance(100);
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
  }
}
async function settle(t, maxMs = 60000) {
  for (let e = 0; e < maxMs; e += 100) {
    await step(t, 100);
    const phase = t.w.document.body.dataset.phase;
    if (phase === 'ready' || phase === 'complete') return phase;
  }
  return t.w.document.body.dataset.phase;
}
function liveNext(t) {
  const d = t.w.document;
  const rn = d.querySelector('#review-next');
  if (rn && !rn.hidden && !rn.disabled) return rn;
  const nm = d.querySelector('#new-mystery');
  if (nm && !nm.hidden && !nm.disabled) return nm;
  return null;
}
/* Hide the page, destroy every pending timer the way an iOS
 * discard destroys a backgrounded page's beats, then return. */
async function idleDestroyAndReturn(t) {
  const w = t.w;
  Object.defineProperty(w.document, 'hidden', { value: true, configurable: true });
  w.document.dispatchEvent(new w.Event('visibilitychange'));
  await flush();
  t.vt.clock.reset();
  t.vt.clock.setSystemTime(Date.now());
  Object.defineProperty(w.document, 'hidden', { value: false, configurable: true });
  w.document.dispatchEvent(new w.Event('visibilitychange'));
  w.dispatchEvent(new w.Event('pageshow'));
  await flush();
}

function bootCancellation(a, b) {
  const dom = new JSDOM(read('cancellation-quest.html'),
    { url: 'https://example.org/test/cancellation-quest.html?theme=cars', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, pending = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: false });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  const vt = installVirtualTime(w);
  installCanonicalAudio(w, pending);
  seedQuest(w, { path: '/test/', quest: 'cancellation', range: { lower: 0, upper: 100 },
    independentAnswers: true, active: { operation: 'cancellation', a, b, mode: null } });
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (!['release-check.js', 'quest-clip-preload.js', 'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js', 'little-treasures-holiday.js', 'holiday-effects.js', 'quantity-annotations.js', 'grouping.js', 'quest-grouping.js'].includes(filename) && filename !== 'strategic-moves.js') {
      w.eval(read(filename));
    }
  }
  return { w, pending, vt, close: () => dom.window.close() };
}
async function solveCancellation(t) {
  for (let i = 0; i < 12; i++) {
    if (t.w.document.body.dataset.phase === 'complete') return;
    const btns = [...t.w.document.querySelectorAll('.choice-btn')]
      .filter(b => !b.disabled && !b.hidden);
    if (!btns.length) { await step(t, 500); continue; }
    btns[0].click();
    await step(t, 300);
    for (let e = 0; e < 30000 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); e += 100) {
      await step(t, 100);
    }
  }
}

function bootAddition(a, b) {
  const dom = new JSDOM(read('addition-quest.html'),
    { url: 'https://example.org/test/addition-quest.html', runScripts: 'outside-only' });
  const w = dom.window, pending = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.matchMedia = () => ({ matches: true });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  const vt = installVirtualTime(w);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); } };
  for (const id of ['left-grid', 'right-grid']) {
    Object.defineProperty(w.document.getElementById(id), 'clientWidth', { value: 250, configurable: true });
  }
  w.__questProfile = 'default';
  seedQuest(w, { path: '/test/', quest: 'addition', range: { lower: 0, upper: 20 },
    active: { operation: 'addition', a, b, mode: null } });
  for (const name of ['profiles.js', 'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', 'addition-layout.js', 'theme-switch.js', 'prediction-engine.js', 'addition-moves.js', 'quest-geometry.js', 'pattern-victories.js', 'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', 'quest-songs.js', 'quest-audio.js', 'road-motion.js', 'road-transit.js', 'quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js','addition-quest.js']) {
    w.eval(read(name));
  }
  return { w, pending, vt, close: () => dom.window.close() };
}
async function solveAddition(t) {
  for (let i = 0; i < 8; i++) {
    if (t.w.document.body.dataset.phase === 'complete') return;
    const btn = [...t.w.document.querySelectorAll('.choice-btn')]
      .find(b => b.dataset.choiceK === '1' && !b.disabled && !b.hidden);
    if (!btn) { await step(t, 500); continue; }
    btn.click();
    for (let e = 0; e < 30000 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); e += 100) {
      await step(t, 100);
    }
  }
}

/* ---------- adult-nav boots ---------- */
function bootPage(file, urlPath, seed) {
  const dom = new JSDOM(read(file),
    { url: 'https://example.org' + urlPath, runScripts: 'outside-only' });
  const w = dom.window;
  if (seed) seed(w);
  w.eval(read('adult-nav.js'));
  return { dom, w, nav: w.MathachooAdultNav };
}
const JOURNEY_KEY = 'counting-worlds:quest-profile:/test/:default';
const MARKER_KEY = 'mathachoo:entered:/test/';
function seedJourney(w, journey, extra) {
  w.sessionStorage.setItem(JOURNEY_KEY, JSON.stringify(Object.assign({
    wins: 0, collection: [], lastCompleted: null,
    journey: Object.assign({ sessionId: 's1', nextId: 3, active: null,
      presentation: null, obligation: null, reservation: null }, journey || {})
  }, extra || {})));
}
function setNavType(w, type) {
  w.performance.getEntriesByType = () => [{ type }];
}

(async () => {
  /* ===== A. Subtraction: win, idle-destroy, return -> Next lives ===== */
  {
    const t = bootCancellation(47, 26);
    await settle(t);
    await solveCancellation(t);
    eq(t.w.document.body.dataset.phase, 'complete', 'A: exercise solved');
    const before = sessionOf(t.w);
    eq(before.wins, 1, 'A: one win committed');
    ok(before.journey.presentation, 'A: presentation pending at the win');
    ok(!liveNext(t), 'A: no live Next while the celebration runs');
    await idleDestroyAndReturn(t);
    await step(t, 30000);
    const after = sessionOf(t.w);
    ok(!after.journey.presentation,
      'A: return settles the pending presentation');
    ok(liveNext(t), 'A: a Next is live again after the return');
    eq(after.wins, before.wins, 'A: recovery does not duplicate the win');
    eq((after.collection || []).length, (before.collection || []).length,
      'A: recovery does not duplicate the reward');
    const next = liveNext(t);
    next.click();
    await step(t, 30000);
    const proceeded = sessionOf(t.w);
    ok(proceeded.journey.active ||
       t.w.document.body.classList.contains('pattern-entry') ||
       t.w.document.body.dataset.phase !== 'complete',
      'A: the recovered Next actually proceeds');
    eq(proceeded.wins, 1, 'A: proceeding does not re-record the win');
    t.close();
  }

  /* ===== B. Addition: same destruction, same recovery ===== */
  {
    const t = bootAddition(12, 3);
    await settle(t);
    await solveAddition(t);
    eq(t.w.document.body.dataset.phase, 'complete', 'B: exercise solved');
    const before = sessionOf(t.w);
    ok(before.journey.presentation, 'B: presentation pending at the win');
    await idleDestroyAndReturn(t);
    await step(t, 30000);
    const after = sessionOf(t.w);
    ok(!after.journey.presentation,
      'B: return settles the pending presentation');
    ok(liveNext(t), 'B: a Next is live again after the return');
    eq(after.wins, before.wins, 'B: no duplicated win');
    t.close();
  }

  /* ===== C. Uninterrupted win: recovery is a no-op, flow unchanged ===== */
  {
    const t = bootCancellation(47, 26);
    await settle(t);
    /* A return with nothing pending changes nothing. */
    t.w.dispatchEvent(new t.w.Event('pageshow'));
    await step(t, 10000);
    eq(t.w.document.body.dataset.phase, 'ready',
      'C: idle return with nothing pending leaves play untouched');
    await solveCancellation(t);
    await step(t, 30000);
    /* Nothing auto-continues on any finish (2027-01-02
     * amendment, superseding the same-day one-post-win-screen
     * settle): the uninterrupted win's finished screen stands
     * at its review — the pattern visit does NOT land on its
     * own; the standing review Next is the only road on. */
    ok(!t.w.document.body.classList.contains('pattern-entry'),
      'C: uninterrupted win does not settle into the pattern visit on its own');
    ok(t.w.document.body.classList.contains('quest-review-ready'),
      'C: the finished screen stands at its review');
    ok(liveNext(t), 'C: uninterrupted win has a live Next');
    const before = sessionOf(t.w);
    liveNext(t).click();
    await step(t, 30000);
    ok(t.w.document.body.classList.contains('pattern-entry'),
      'C: the review Next tap lands the pattern visit on the win\u2019s own screen');
    eq(sessionOf(t.w).wins, before.wins,
      'C: proceeding records nothing twice');
    t.close();
  }

  /* ===== D. Back to the picker: journey-aware bounce ===== */
  {
    /* D1: fresh arrival, no journey, no marker -> still bounces. */
    for (const [file, url] of [['games.html', '/test/games.html'],
        ['cancellation-quest.html', '/test/cancellation-quest.html']]) {
      const { dom, w, nav } = bootPage(file, url);
      setNavType(w, 'navigate');
      eq(nav.bounceIfNotEntered(), true,
        'D1: fresh arrival with no journey bounces (' + file + ')');
      eq(w.sessionStorage.getItem(MARKER_KEY), null,
        'D1: bounce does not invent a marker (' + file + ')');
      dom.window.close();
    }
    /* D2: picker, journey in progress, no marker -> stays, marker restored. */
    {
      const { dom, w, nav } = bootPage('games.html', '/test/games.html', w2 => {
        seedJourney(w2, { presentation: { id: 's1:2', operation: 'cancellation' } },
          { wins: 1, lastCompleted: { operation: 'cancellation', a: 63, b: 9 } });
      });
      setNavType(w, 'navigate');
      eq(nav.bounceIfNotEntered(), false,
        'D2: picker does not bounce a session with a win in progress');
      eq(w.sessionStorage.getItem(MARKER_KEY), '1',
        'D2: the restored session re-marks entry');
      dom.window.close();
    }
    /* D3: picker, established session only (win done, nothing in
     * progress) -> stays: the picker is Back's own destination. */
    {
      const { dom, w, nav } = bootPage('games.html', '/test/games.html', w2 => {
        seedJourney(w2, {}, { wins: 2,
          lastCompleted: { operation: 'cancellation', a: 63, b: 9 } });
      });
      setNavType(w, 'navigate');
      eq(nav.bounceIfNotEntered(), false,
        'D3: picker accepts an established session');
      eq(w.sessionStorage.getItem(MARKER_KEY), '1',
        'D3: established picker arrival re-marks entry');
      dom.window.close();
    }
    /* D4: gameplay page, established-only session -> still bounces:
     * a relaunch landing in gameplay with nothing in progress
     * belongs to the gate, as designed. */
    {
      const { dom, w, nav } = bootPage('cancellation-quest.html',
        '/test/cancellation-quest.html', w2 => {
          seedJourney(w2, {}, { wins: 2,
            lastCompleted: { operation: 'cancellation', a: 63, b: 9 } });
        });
      setNavType(w, 'navigate');
      eq(nav.bounceIfNotEntered(), true,
        'D4: gameplay relaunch with nothing in progress still bounces');
      dom.window.close();
    }
    /* D5: gameplay page, journey in progress -> stays (the game's
     * own cross-operation forward must not eject a live game). */
    {
      const { dom, w, nav } = bootPage('cancellation-quest.html',
        '/test/cancellation-quest.html', w2 => {
          seedJourney(w2, { active: { id: 's1:2', operation: 'addition' } },
            { wins: 1 });
        });
      setNavType(w, 'navigate');
      eq(nav.bounceIfNotEntered(), false,
        'D5: gameplay arrival with a journey in progress stays');
      eq(w.sessionStorage.getItem(MARKER_KEY), '1',
        'D5: in-progress arrival re-marks entry');
      dom.window.close();
    }
    /* D6: bounce-exempt arrival (reload) with a live journey and
     * no marker restores the marker, so the session's NEXT fresh
     * navigation (Back) does not bounce either. */
    {
      const { dom, w, nav } = bootPage('cancellation-quest.html',
        '/test/cancellation-quest.html', w2 => {
          seedJourney(w2, { presentation: { id: 's1:2', operation: 'cancellation' } },
            { wins: 1 });
        });
      setNavType(w, 'reload');
      eq(nav.bounceIfNotEntered(), false, 'D6: reload never bounces');
      eq(w.sessionStorage.getItem(MARKER_KEY), '1',
        'D6: reload with a live journey restores the marker');
      setNavType(w, 'navigate');
      eq(nav.bounceIfNotEntered(), false,
        'D6: the restored session\'s Back navigation stays too');
      dom.window.close();
    }
    /* D7: picker with Explore-only history -> stays. */
    {
      const { dom, w, nav } = bootPage('games.html', '/test/games.html', w2 => {
        w2.sessionStorage.setItem(
          'mathachoo:explore:quest-profile:/test/:default',
          JSON.stringify({ left: 14, right: 2, operation: 'addition' }));
      });
      setNavType(w, 'navigate');
      eq(nav.bounceIfNotEntered(), false,
        'D7: picker accepts an Explore-only session');
      dom.window.close();
    }
  }

  /* ===== E. The final-move song wait: destroyed while idle,
   * released on return =====
   * Mirrors the ten-in-one suite's full-page addition boot:
   * 8 + 2 by ones, the solving move (9 -> 10) composes a ten,
   * so the win sequence parks behind tenInOneMoment while the
   * song sounds. Destroying the page's timers there strands
   * the win before the celebration even begins — unless the
   * return releases the wait. */
  {
    const PatternVictories = require('./pattern-victories.js');
    const SONG_URL = 'audio/ten-in-one-smooth.mp3';
    function seedJourneyE(active) {
      const session = { wins: 0, collection: [], lastCompleted: null,
        pattern: PatternVictories.createState(), dueIn: 99, sincePower: 99,
        journey: { sessionId: 'test-session', nextId: 2,
          active: Object.assign({ id: 'test-session:1', mode: 'normal',
            range: { lower: 0, upper: 100 }, choice: null, assisted: false }, active),
          obligation: null, reservation: null, presentation: null,
          reservationOperation: null },
        nextOrdinaryOperation: active.operation,
        operationRun: { operation: active.operation, count: 1 } };
      return session;
    }
    const dom = new JSDOM(read('addition-quest.html'),
      { url: 'https://example.org/test/addition-quest.html?theme=cars', runScripts: 'outside-only', pretendToBeVisual: true });
    const w = dom.window, d = w.document, pending = [];
    Object.defineProperty(d, 'readyState', { value: 'complete' });
    Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
    Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
    w.matchMedia = () => ({ matches: true });
    w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
    const vt = installVirtualTime(w);
    installCanonicalAudio(w, pending);
    for (const id of ['left-grid', 'right-grid']) {
      Object.defineProperty(d.getElementById(id), 'clientWidth', { value: 250, configurable: true });
    }
    w.__questProfile = 'default';
    seedQuest(w, { path: '/test/', quest: 'addition', range: { lower: 0, upper: 100 },
      independentAnswers: true,
      session: seedJourneyE({ kind: 'ordinary', operation: 'addition', a: 8, b: 2 }) });
    for (const script of d.querySelectorAll('script[src]')) {
      const filename = new URL(script.src).pathname.split('/').pop();
      if (['release-check.js', 'quest-clip-preload.js', 'addition-moves.js'].includes(filename)) continue;
      w.eval(read(filename));
    }
    Object.defineProperty(d, 'hidden', { value: false, configurable: true });
    const t = { w, d, vt, pending };
    const heard = [];
    async function drainUntil(pred, label, cap) {
      for (let elapsed = 0; elapsed < (cap || 90000); elapsed += 50) {
        await flush();
        const u = pending.shift();
        if (u) { heard.push(u.text); if (u.onend) u.onend(); continue; }
        if (pred()) return;
        await vt.advance(50);
      }
      ok(pred(), label);
    }
    async function driveMove() {
      const btn = d.querySelector('.choice-btn');
      ok(!!btn, 'E: a move choice is offered');
      btn.click();
      await drainUntil(
        () => ['ready', 'complete'].includes(d.body.dataset.phase) && !pending.length,
        'E: move settles');
    }
    await drainUntil(() => d.body.dataset.phase === 'ready', 'E: exercise rests ready');
    await driveMove(); // 8 -> 9
    heard.length = 0;
    /* Final move 9 -> 10, holding the song's entry un-ended so
     * the win sequence stays parked in the moment wait. */
    const finalBtn = d.querySelector('.choice-btn');
    ok(!!finalBtn, 'E: the final move choice is offered');
    finalBtn.click();
    let song = null;
    for (let elapsed = 0; elapsed < 30000 && !song; elapsed += 50) {
      await flush();
      const u = pending.shift();
      if (u) {
        heard.push(u.text);
        if (u.text === SONG_URL) { song = u; continue; }
        if (u.onend) u.onend();
        continue;
      }
      await vt.advance(50);
    }
    ok(!!song, 'E: the song starts at the final move itself');
    eq(d.body.dataset.phase, 'celebrating',
      'E: the win sequence is parked behind the song');
    ok(d.querySelector('#celebrate-banner').hidden === true,
      'E: the celebration has not begun while the song sounds');
    /* Idle: hide, destroy every timer, return long after the
     * wait's bound has lapsed. */
    Object.defineProperty(d, 'hidden', { value: true, configurable: true });
    d.dispatchEvent(new w.Event('visibilitychange'));
    await flush();
    vt.clock.reset();
    vt.clock.setSystemTime(Date.now() + 60000);
    Object.defineProperty(d, 'hidden', { value: false, configurable: true });
    d.dispatchEvent(new w.Event('visibilitychange'));
    w.dispatchEvent(new w.Event('pageshow'));
    await flush();
    await drainUntil(() => d.body.dataset.phase === 'complete',
      'E: the return releases the parked win sequence', 60000);
    await drainUntil(() => !!liveNext(t),
      'E: the recovered win reaches a live Next', 60000);
    eq(sessionOf(w).wins, 1, 'E: the win is recorded exactly once');
    eq(heard.filter(x => x === SONG_URL).length, 1,
      'E: the song is neither restarted nor doubled');
    dom.window.close();
  }

  console.log(`Stuck Next recovery: a win whose beats die while idle settles on return in both Solve operations, a final-move song wait destroyed by idle is released on return, the picker no longer ejects a restored session, and fresh arrivals still bounce — ${checks} checks passed.`);
})().catch(err => { console.error(err); process.exit(1); });
