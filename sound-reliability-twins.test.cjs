'use strict';
/* SOUND RELIABILITY ON THE QUEST TWINS (Matt, 2026-12-31,
 * build b65b7e6, his device): "I can't hear anything and
 * the speaker is showing as active and when I mute and
 * unmute it doesn't recover sound — and recovering sound
 * is supposed to be a non-negotiable thing... I did
 * unmute once and it did go back to like the reload
 * symbol, but I don't think it's done that the second
 * time or the third time I unmute."
 *
 * The #362 truthful-sound build landed on the Solve
 * subject pages only (solve-sound.js + the judge). The
 * twins kept the Dec-24 model, which fails his report in
 * three places, all pinned here against the real pages:
 *
 *  1. THE ICON LIES. soundState() paints 'ready' (the
 *     coloured WORKING face) from the voice sprites being
 *     decoded alone — "whatever the context is doing" —
 *     so a wedged context (iOS 'interrupted': resume()
 *     resolves and the state never changes) shows WORKING
 *     over total, persistent silence, and on a settled
 *     board nothing ever demotes it.
 *  2. UN-MUTE NEVER RESETS. The twins' toggle handler
 *     answers an un-mute with resetUnlock + unlockAudio
 *     (a plain resume race) — resetAudio(), the door that
 *     closes a wedged context and replaces it, is never
 *     called, so no number of un-mutes can recover an
 *     interrupted context. Worse, while the context is
 *     not running every tap is classified 'hurry', so the
 *     page cannot even be muted.
 *  3. THE OPENING SONG DIES SILENTLY. The arrival attempt
 *     runs once, at page load, against a suspended
 *     context; its one gesture-less resume kick cannot
 *     take, the 2.5s defer window lapses, and play()
 *     aborts silently — slot unclaimed, nothing re-tries
 *     it when the first tap unlocks the context moments
 *     later. Every page arrival repeats it (the Solve
 *     flow crosses a page per exercise), while tap-driven
 *     audio in the same session works.
 *
 * The wedge model is sound-state-recovery.test.cjs's:
 * while WedgeCtx.wedged stands, every context's resume()
 * is a no-op that resolves (the interrupted lie); only a
 * close() clears it, so only the reset's close-and-
 * replace can recover — in-page, on every attempt.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { seedQuest } = require('./quest-test-harness.cjs');
const { FakeAudioContext, fakeFetch } =
  require('./test-helpers/count-fake-audio.cjs');
const { ClockCtx } = require('./test-helpers/sound-state-harness.cjs');

let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }
function eq(a, b, label) { assert.equal(a, b, label); checks++; }
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

/* A wedged clock context: suspended, clock frozen,
 * resume() resolves without ever taking — until some
 * context is CLOSED, which clears the wedge for every
 * later context (the reset's close-and-replace is the
 * only recovery, exactly as on device). */
class WedgeCtx extends ClockCtx {
  constructor() {
    super();
    this.state = 'suspended';
    this._frozen = 0;
  }
  resume() {
    if (!WedgeCtx.wedged) this.state = 'running';
    return Promise.resolve();
  }
  close() {
    WedgeCtx.wedged = false;
    this.state = 'closed';
    return Promise.resolve();
  }
}
WedgeCtx.wedged = true;

/* A locked context whose resume takes once the suite
 * says a gesture happened (the first-tap shape). */
class UnlockableCtx extends ClockCtx {
  constructor() {
    super();
    this.state = 'suspended';
    this._frozen = 0;
  }
  resume() {
    if (UnlockableCtx.gesture) this.state = 'running';
    return Promise.resolve();
  }
}
UnlockableCtx.gesture = false;

const AQ_SCRIPTS = ['profiles.js', 'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', 'addition-layout.js', 'theme-switch.js', 'prediction-engine.js', 'addition-moves.js', 'grouping.js', 'quest-grouping.js', 'quest-geometry.js', 'quantity-annotations.js', 'pattern-victories.js', 'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', 'quest-songs.js', 'quest-audio.js', 'inverse-quest.js', 'celebration-fallback.js', 'quest-celebration.js', 'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js', 'road-motion.js', 'road-transit.js', 'quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js', 'solve-planner-table.js', 'solve-planner.js', 'solve-session.js', 'solve-plan.js', 'solve-stage.js', 'quest-stage.js', 'addition-quest.js'];
const CQ_SCRIPTS = AQ_SCRIPTS.map((s) => s === 'addition-quest.js' ? 'cancellation-quest.js' : s);
CQ_SCRIPTS.splice(CQ_SCRIPTS.indexOf('inverse-quest.js'), 0, 'cancellation-board.js');
CQ_SCRIPTS.splice(CQ_SCRIPTS.indexOf('addition-layout.js') + 1, 0, 'cancellation-layout.js');

function boot(page, CtxClass, opts) {
  const html = fs.readFileSync(path.join(__dirname, page + '.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'https://example.org/test/' + page + '.html',
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.matchMedia = () => ({ matches: true });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => {},
    speak: (u) => { if (u.onstart) u.onstart(); if (u.onend) u.onend(); } };
  for (const id of ['left-grid', 'right-grid']) {
    const g = w.document.getElementById(id);
    if (g) Object.defineProperty(g, 'clientWidth', { value: 250, configurable: true });
  }
  w.__questProfile = 'default';
  FakeAudioContext.instances = [];
  w.AudioContext = CtxClass;
  w.fetch = fakeFetch;
  const quest = page === 'addition-quest' ? 'addition' : 'cancellation';
  /* The seeds the pages' own suites boot with (a plain
   * ordinary exercise, no Power/inverse obligation).
   * The seed's active exercise makes the boot a RESUME
   * (straight to Play under Arrival Phases); opts.fresh
   * skips the seed so the boot is a genuine first entry
   * and the pattern visit stands. */
  if (opts && opts.fresh) {
    /* Config and a fresh session (no active exercise,
     * nothing due): a genuine first entry. */
    if (quest === 'addition') {
      seedQuest(w, { path: '/test/', quest,
        range: { lower: 10, upper: 50 }, dueIn: 99 });
    } else {
      seedQuest(w, { path: '/test/', quest,
        range: { lower: 0, upper: 100 }, independentAnswers: true, dueIn: 99 });
    }
  } else if (quest === 'addition') {
    seedQuest(w, { path: '/test/', quest,
      range: { lower: 10, upper: 50 },
      active: { operation: 'addition', a: 47, b: 26, mode: null } });
  } else {
    seedQuest(w, { path: '/test/', quest,
      range: { lower: 0, upper: 100 }, independentAnswers: true,
      active: { operation: 'cancellation', a: 47, b: 26, mode: null } });
  }
  const scripts = page === 'addition-quest' ? AQ_SCRIPTS : CQ_SCRIPTS;
  for (const name of scripts) w.eval(fs.readFileSync(path.join(__dirname, name), 'utf8'));
  return { w, close: () => dom.window.close() };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function settle(t) {
  for (let i = 0; i < 600 && t.w.document.body.dataset.phase !== 'ready'; i++) {
    await flush();
    await sleep(50);
  }
  await flush();
}

/* A fresh entry settles on the pattern visit, not on the
 * ready phase (the visit is the arrival — no board phase
 * follows until Next), so the fresh drives wait for the
 * visit itself instead of burning settle's whole bound. */
async function settleVisit(t) {
  for (let i = 0; i < 300 && !t.w.document.body.classList.contains('pattern-entry'); i++) {
    await flush();
    await sleep(50);
  }
  await flush();
}

/* Advance virtual time while ending live sources as
 * they start — on device a clip ends by itself; the
 * fake sources end only when the suite ends them, and
 * an un-ended clip trips the transport's hung-source
 * watchdog into a degradation that is the harness's
 * artifact, not the page's behaviour. */
async function pump(t, ms) {
  for (let elapsed = 0; elapsed < ms; elapsed += 60) {
    await flush();
    for (const ctx of FakeAudioContext.instances) {
      for (const s of ctx.sources) if (s.live) s.finish();
    }
    await sleep(60);
  }
  await flush();
}

function songSources() {
  const out = [];
  for (const ctx of FakeAudioContext.instances) {
    for (const s of ctx.sources) {
      if (s.buffer && String(s.buffer.__file).includes('lets-find-out-why')) out.push(s);
    }
  }
  return out;
}
function songContexts() {
  const out = [];
  for (const ctx of FakeAudioContext.instances) {
    if (ctx.sources.some((s) => s.buffer && String(s.buffer.__file).includes('lets-find-out-why'))) out.push(ctx);
  }
  return out;
}
function anyLiveSource() {
  for (const ctx of FakeAudioContext.instances) {
    for (const s of ctx.sources) if (s.live) return true;
  }
  return false;
}
const toggleOf = (t) => t.w.document.getElementById('sound-toggle');
const toggleStateOf = (t) => toggleOf(t).dataset.soundState;

/* The wedged page: the icon must stop claiming WORKING
 * once the page has had gestures and playback is
 * demonstrably absent; the toggle tap must run the
 * genuine reset (a context is closed and replaced) and
 * recover demonstrated playback; and three mute/unmute
 * cycles across re-wedges must EACH recover. */
async function wedgedRecovery(page) {
  WedgeCtx.wedged = true;
  const t = boot(page, WedgeCtx);
  await settle(t);
  const d = t.w.document;
  eq(toggleStateOf(t), 'ready',
    page + ' wedge: arrival paint is calm ready before any gesture (no spinner regression)');
  /* The child taps the board: the unlock is refused by
   * the wedge, nothing can sound. */
  d.dispatchEvent(new t.w.Event('pointerdown', { bubbles: true }));
  await pump(t, 4000);
  eq(toggleStateOf(t), 'unavailable',
    page + ' wedge: after gestures with demonstrably no playback the icon leaves WORKING');
  const contextsBefore = FakeAudioContext.instances.length;
  toggleOf(t).click();
  await pump(t, 3000);
  ok(FakeAudioContext.instances.length > contextsBefore,
    page + ' wedge: the toggle tap runs the reset — a fresh context replaces the wedged one');
  eq(toggleStateOf(t), 'ready',
    page + ' wedge: WORKING returns only once the reset has run');
  /* Three mute/unmute cycles, re-wedging before the
   * second and third un-mute: every un-mute re-enters
   * the reset and recovers. */
  for (let cycle = 1; cycle <= 3; cycle++) {
    toggleOf(t).click(); // mute (the context is running now, so this is a true mute)
    await pump(t, 300);
    eq(toggleStateOf(t), 'off', page + ' cycle ' + cycle + ': mute paints off');
    if (cycle > 1) {
      /* iOS interrupts again mid-session. */
      WedgeCtx.wedged = true;
      for (const ctx of FakeAudioContext.instances) {
        if (ctx.state === 'running') ctx.suspend();
      }
    }
    const before = FakeAudioContext.instances.length;
    toggleOf(t).click(); // un-mute
    await pump(t, 3000);
    if (cycle > 1) {
      ok(FakeAudioContext.instances.length > before,
        page + ' cycle ' + cycle + ': the un-mute re-enters the reset (fresh context)');
    }
    eq(toggleStateOf(t), 'ready',
      page + ' cycle ' + cycle + ': the un-mute recovers WORKING on demonstrated playback');
    ok(FakeAudioContext.instances.some((c) => c.state === 'running'),
      page + ' cycle ' + cycle + ': a running context stands after the un-mute');
  }
  t.close();
}

/* The opening song on a locked arrival (Arrival
 * Phases): the song's home is the pattern visit, so a
 * fresh entry stands the visit and its load-time attempt
 * dies against the suspended context; the first gesture
 * — the tap that unlocks the page — must sound it (the
 * owed attempt), demonstrably: a started source on a
 * running context, claimed for the visit. (A resume
 * boot owes nothing: it goes straight to Play, no song
 * and no visit — that is the design, not a gap.) */
async function owedOpeningSong(page) {
  UnlockableCtx.gesture = false;
  const t = boot(page, UnlockableCtx, { fresh: true });
  await settleVisit(t);
  ok(t.w.document.body.classList.contains('pattern-entry'),
    page + ' owed: the fresh entry stands the pattern visit');
  await pump(t, 6000); // the defer window and the gate bound both lapse
  eq(songSources().filter((s) => s.started).length, 0,
    page + ' owed: no song source started while the context was locked');
  UnlockableCtx.gesture = true;
  t.w.document.dispatchEvent(new t.w.Event('pointerdown', { bubbles: true }));
  await pump(t, 4000);
  const started = songSources().filter((s) => s.started);
  ok(started.length >= 1,
    page + ' owed: the first gesture sounds the opening song');
  /* Sounding, not just started: the song's context is
   * running and its clock is advancing (pump has ended
   * the source itself by now — a clip's end is the
   * harness's hand, so liveness is read off the clock). */
  const songCtx = songContexts()[0];
  ok(songCtx && songCtx.state === 'running',
    page + ' owed: the opening song started on a running context');
  const t0 = songCtx.currentTime;
  await sleep(150);
  ok(songCtx.currentTime > t0,
    page + ' owed: the song clock advances — the song is actually sounding');
  t.close();
}

/* The icon standard (Matt, 2026-12-31): one state, one
 * face, everywhere. The sprite is one registry source;
 * its state treatment must be ONE shared rule set keyed
 * on the button's own data-sound-state — never scoped
 * to a page's board (the scoping was the bug: the Solve
 * boards greyed the OFF face flat while the twins and
 * Explore, missing the treatment, showed the sprite's
 * raw colours with its pink-red cross) — and no other
 * stylesheet may carry a competing treatment. */
function iconStandard() {
  const harmony = fs.readFileSync(path.join(__dirname, 'mathachoo-harmony.css'), 'utf8');
  for (const st of ['failed', 'muted', 'off', 'unavailable', 'loading']) {
    ok(harmony.includes('#sound-toggle[data-sound-state="' + st + '"]'),
      'icon: the shared faces cover the ' + st + ' state');
  }
  ok(!harmony.includes('grayscale'),
    'icon: no state face is greyed — the grey treatment is retired (2027-01-02); the sprite\u2019s pink cross carries OFF, a state, not an error');
  ok(!/body:has\(> \.page \.(cq|wq|sq)-board\)[^{]*data-sound-state/.test(harmony) &&
     !/body:has\(> \.page \.stacked-garages\)[^{]*data-sound-state/.test(harmony),
    'icon: no per-board sound-face rule remains in harmony');
  ok(harmony.includes('#sound-toggle[data-sound-state="loading"]::after') &&
     harmony.includes('mh-sound-spin'),
    'icon: the loading ring (mh-sound-spin) is the ONE shared loading face, keyed on the button\u2019s own state (2027-01-02) — Explore\u2019s once-private ring, now universal');
  const countingBase = fs.readFileSync(path.join(__dirname, 'counting-base.css'), 'utf8');
  ok(!/\.pill\.sound\.ready\s*\{[^}]*opacity/.test(countingBase),
    'icon: the twins\u2019 private loading dim (counting-base) is retired');
  for (const f of fs.readdirSync(__dirname)) {
    if (!f.endsWith('.css') || f === 'mathachoo-harmony.css') continue;
    const css = fs.readFileSync(path.join(__dirname, f), 'utf8');
    ok(!/\.pill\.sound\[data-sound-state/.test(css),
      'icon: no competing sound-face treatment in ' + f);
  }
}

/* The tap-to-end door must cover the board's own tap
 * surface (Matt, 2026-12-31, build 51cc260): on a
 * 25 + 48 exercise the opening song was sounding, he
 * tapped the "20" quantity card — a plain element, not
 * a <button> — and the song played on, because the
 * controllers' tap-to-end listener only fired for taps
 * inside a button element. The quest boards' primary
 * interaction surfaces (cars, counting/quantity cards,
 * lanes) are not buttons, so the song sat outside the
 * shared fade surface for exactly the taps the
 * exercise is made of. The door's trigger is the
 * interaction, not the element type: any tap while the
 * song sounds fades it on its standard fade, the
 * sound-toggle's pending-song exemption aside. */
async function pumpKeepSong(t, ms) {
  for (let elapsed = 0; elapsed < ms; elapsed += 60) {
    await flush();
    for (const ctx of FakeAudioContext.instances) {
      for (const s of ctx.sources) {
        if (s.live && !(s.buffer && String(s.buffer.__file).includes('lets-find-out-why'))) s.finish();
      }
    }
    await sleep(60);
  }
  await flush();
}
/* The visit's tap rules (Arrival Phases): the opening
 * song sings over the Pick, so a tap on the pattern
 * surface is a pick, not an ending — the song sings
 * through it. The sound toggle is the one tap that
 * always ends a sounding song, on the visit exactly as
 * everywhere else (the 2026-12-24 first-exercise rule:
 * the toggle must never read as a dead button while a
 * song sounds). */
async function boardTapEndsSong(page) {
  const t = boot(page, ClockCtx, { fresh: true });
  await settleVisit(t);
  const d = t.w.document;
  ok(d.body.classList.contains('pattern-entry'),
    page + ' tap rules: the fresh entry stands the pattern visit');
  /* Let the visit song actually start, keeping it
   * sounding. */
  let song = null;
  for (let i = 0; i < 160 && !song; i++) {
    await pumpKeepSong(t, 120);
    song = songSources().find((s) => s.live) || null;
  }
  ok(!!song, page + ' tap rules: the opening song is sounding on the visit before the taps');
  /* A tap on the visit's own surface: the victory shelf
   * on the pattern banner — never a button. On the visit
   * this is a pattern pick: the song keeps singing. */
  const target = d.querySelector('#celebrate-banner .victory-shelf, #celebrate-banner .victory-shelf *');
  ok(!!target, page + ' tap rules: a non-button pattern-surface element exists to tap');
  ok(!target.closest('button'), page + ' tap rules: the tap target is not inside a button');
  target.dispatchEvent(new t.w.MouseEvent('click', { bubbles: true, cancelable: true }));
  await pumpKeepSong(t, 1400);
  ok(song.live, page + ' tap rules: a board tap on the visit leaves the song singing (the Pick is forgiving)');
  /* The toggle tap ends it, on its standard fade. */
  toggleOf(t).dispatchEvent(new t.w.MouseEvent('click', { bubbles: true, cancelable: true }));
  await pumpKeepSong(t, 1400);
  ok(!song.live, page + ' tap rules: the sound-toggle tap fades the sounding visit song');
  t.close();
}

(async () => {
  iconStandard();
  await wedgedRecovery('addition-quest');
  await wedgedRecovery('cancellation-quest');
  await owedOpeningSong('addition-quest');
  await owedOpeningSong('cancellation-quest');
  await boardTapEndsSong('addition-quest');
  await boardTapEndsSong('cancellation-quest');
  console.log('sound-reliability-twins: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
