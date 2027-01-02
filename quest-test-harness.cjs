'use strict';
/* Shared jsdom seeding for Quest suites.
 *
 * URLs no longer carry a specific problem, level, or reward draw:
 * parent configuration comes from localStorage and a specific
 * exercise is an already-committed journey exercise in
 * sessionStorage. Suites seed those real surfaces instead of
 * relying on retired URL overrides. */
const PV = require('./pattern-victories.js');
const { freshSession } = require('./quest-progression.js');

function envProfile(pathname) {
  const path = pathname || '/test/';
  if (path.includes('/test/')) return { env: '/test/', profile: 'default' };
  return { env: '/', profile: 'default' };
}

function seedParentConfig(w, options = {}) {
  const { env, profile } = envProfile(options.path);
  const operations = options.operations || (options.quest
    ? { addition: options.quest === 'addition', cancellation: options.quest === 'cancellation' }
    : { addition: true, cancellation: true });
  const config = {
    version: 2,
    operations,
    modes: options.modes || { guided: true, free: true },
    independentAnswers: options.independentAnswers !== false,
    range: options.range || { lower: 0, upper: 100 },
    theme: options.theme || new URLSearchParams(w.location.search).get('theme') || 'cars'
  };
  if (options.needsResolution) config.needsResolution = options.needsResolution;
  if (options.wordQuest) config.wordQuest = options.wordQuest;
  w.localStorage.setItem(`quest-config:${env}:${profile}`, JSON.stringify(config));
  /* Production first paint runs the theme resolver (inlined by
   * the assembler) before any deferred script; suites boot with
   * runScripts:'outside-only', so the harness runs the same
   * resolver and bundle stack here, right after the config it
   * reads exists — window.__theme, <body data-theme> and
   * ThemeRuntime are then exactly what production leaves
   * behind (theme-consistency redesign, 2027-01-01). */
  if (typeof w.eval === 'function' && w.document && w.document.body) {
    const fs = require('node:fs');
    const path = require('node:path');
    for (const name of ['theme-resolver.js', 'theme-bundle-cars.js',
      'theme-bundle-mermaids.js', 'theme-bundle-shared.js',
      'theme-runtime.js']) {
      w.eval(fs.readFileSync(path.join(__dirname, name), 'utf8'));
    }
  }
  return config;
}

function sessionKey(pathname) {
  const { env, profile } = envProfile(pathname);
  return `counting-worlds:quest-profile:${env}:${profile}`;
}

function seedSession(w, options = {}) {
  const key = options.sessionKey || sessionKey(options.path);
  let session = options.session;
  if (!session) {
    session = freshSession();
    session.pattern = PV.createState();
    session.dueIn = options.dueIn === undefined ? 99 : options.dueIn;
    session.sincePower = 99;
  }
  if (options.pattern) session.pattern = options.pattern;
  if (options.dueIn !== undefined) session.dueIn = options.dueIn;
  if (options.active) {
    const active = options.active;
    session.journey = session.journey || {};
    session.journey.sessionId = session.journey.sessionId || 'test-session';
    session.journey.nextId = Math.max(session.journey.nextId || 1, 2);
    session.journey.active = {
      id: `${session.journey.sessionId}:1`,
      kind: active.kind || 'ordinary',
      operation: active.operation,
      a: active.a,
      b: active.b,
      mode: active.mode === undefined ? null : active.mode,
      range: active.range || options.range || { lower: 0, upper: 100 },
      choice: active.choice || null,
      assisted: !!active.assisted
    };
    session.journey.obligation = active.obligation || null;
    session.journey.reservation = active.reservation || null;
    session.journey.presentation = active.presentation || null;
    session.journey.reservationOperation = active.reservationOperation || null;
    session.nextOrdinaryOperation = active.operation;
    session.operationRun = { operation: active.operation, count: 1 };
  }
  w.sessionStorage.setItem(key, JSON.stringify(session));
  return session;
}

function seedQuest(w, options = {}) {
  seedParentConfig(w, options);
  if (options.session || options.active || options.pattern || options.dueIn !== undefined) {
    return seedSession(w, options);
  }
  return null;
}

/* Deterministic virtual time (@sinonjs/fake-timers), installed into one
 * execution realm: a jsdom window (the realm game code runs in) or, for
 * suites that require() a module directly, the Node global object.
 *
 * Install BEFORE evaluating game scripts in that realm, so every timer,
 * Date.now(), performance.now() and requestAnimationFrame the game sees
 * is virtual. Production timing constants stay untouched: a suite
 * advances exactly the milliseconds it means to observe, including
 * boundaries (advance(7999), assert not fired; advance(1), assert
 * fired). External events (speech end, audio load, fetch) stay under
 * the suite's control and are fired explicitly, independently of clock
 * advancement. setImmediate/nextTick are NOT faked, so promise and
 * microtask ordering is preserved and tickAsync can yield to the real
 * event loop between timers. Do not cap, zero or drain timers: advance
 * bounded amounts and assert intermediate states.
 *
 * Returns { clock, advance, runUntil, uninstall }:
 *   advance(ms)            -> clock.tickAsync(ms)
 *   runUntil(pred, opts)   -> advance in opts.step (default 30ms) until
 *                             pred() is true; throws with opts.label and
 *                             the virtual elapsed time after opts.limit
 *                             virtual ms (default 60000). onStep, if
 *                             given, runs after each advance (e.g. to
 *                             complete a pending utterance).
 *   uninstall()            -> restore the realm's real timers.
 */
function installVirtualTime(target, options = {}) {
  let FakeTimers;
  try {
    FakeTimers = require('@sinonjs/fake-timers');
  } catch (err) {
    throw new Error('virtual time needs @sinonjs/fake-timers on NODE_PATH ' +
      '(CI installs it pinned alongside jsdom): ' + err.message);
  }
  // jsdom without pretendToBeVisual has no rAF; provide placeholders so
  // fake-timers can install its virtual rAF (game code that feature-
  // detects rAF then exercises the same path a browser would).
  if (typeof target.requestAnimationFrame !== 'function') {
    target.requestAnimationFrame = () => 0;
    target.cancelAnimationFrame = () => {};
  }
  const clock = FakeTimers.withGlobal(target).install({
    // Start at real now so date-dependent behavior (seasonal accents)
    // matches the calendar the suite runs on, as it did with real
    // timers; pass options.now to pin a specific date instead.
    now: options.now === undefined ? Date.now() : options.now,
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
      'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'],
    shouldAdvanceTime: false
  });
  // Advance in small synchronous chunks, yielding to the real event
  // loop (microtasks + setImmediate) between chunks. tickAsync yields
  // after every single timer firing, which dominates suite CPU when
  // production choreography schedules thousands of timers/rAF frames;
  // chunking preserves firing times exactly (fake-timers fires each
  // timer at its scheduled virtual time) and promise ordering at
  // chunk granularity (<=25 virtual ms).
  const advance = async (ms) => {
    let remaining = ms;
    while (remaining > 0) {
      const chunk = Math.min(remaining, 25);
      clock.tick(chunk);
      remaining -= chunk;
      await new Promise((resolve) => setImmediate(resolve));
    }
    if (ms === 0) await new Promise((resolve) => setImmediate(resolve));
  };
  async function runUntil(predicate, opts = {}) {
    const step = opts.step === undefined ? 30 : opts.step;
    const limit = opts.limit === undefined ? 60000 : opts.limit;
    let elapsed = 0;
    while (!predicate()) {
      if (elapsed >= limit) {
        throw new Error(`virtual time: ${opts.label || 'condition'} not met ` +
          `after ${elapsed} virtual ms (limit ${limit}ms)`);
      }
      await advance(step);
      elapsed += step;
      if (opts.onStep) opts.onStep();
    }
    return elapsed;
  }
  return { clock, advance, runUntil, uninstall: () => clock.uninstall() };
}

/* Deterministic Math.random for one realm (mulberry32). Returns a
 * restore function. Use when a suite's outcome depends on random draws
 * and must be repeatable; seed explicitly per scenario. */
function seedRandom(target, seed) {
  const original = target.Math.random;
  let state = (seed === undefined ? 1 : seed) >>> 0;
  target.Math.random = function () {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => { target.Math.random = original; };
}

/* A manually controlled promise for external events (fetch, audio)
 * that a suite resolves/rejects explicitly, independent of the clock. */
function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

/* Warm canonical counting audio for suites that drive spoken
 * sequences: both recorded sprites fetch/decode instantly and the
 * context is running, so sequences voice with the recordings.
 * (Counting is canonical-or-silent; a harness with only device
 * speech would count silently.) Each started clip is pushed to
 * `pending` as {text, onend, onerror} — text is the spoken word
 * recovered from the slice offset in the number manifest, or the
 * clip path for victory phrases — and the suite ends it by
 * calling onend(), exactly as it ended utterances before.
 * Device speech remains available for the dynamic wrong-guess
 * line and also lands in `pending`. */
const COUNTING_NUMBERS = require('./counting-numbers.js');
const COUNTING_PLAN = require('./counting-plan.js');
function installCanonicalAudio(w, pending) {
  const RATE = 1000;
  function wordFor(buffer) {
    if (!buffer) return '';
    if (buffer.bytes && buffer.bytes.path) return buffer.bytes.path;
    if (buffer._startSample === undefined) return '';
    const offset = buffer._startSample / RATE;
    for (const kind of ['boy', 'girl']) {
      const entries = COUNTING_NUMBERS[kind];
      for (const value of Object.keys(entries)) {
        if (Math.abs(entries[value][0] - offset) < 0.002) {
          return COUNTING_PLAN.numberWord(Number(value));
        }
      }
    }
    return '';
  }
  w.AudioContext = class {
    constructor() { this.state = 'running'; this.destination = {}; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    decodeAudioData(bytes) {
      const data = new Float32Array(RATE * 310);
      return Promise.resolve({ sampleRate: RATE, length: data.length,
        numberOfChannels: 1, duration: 310,
        getChannelData: () => data, bytes });
    }
    createBuffer(channels, length, rate) {
      const data = new Float32Array(length);
      const buffer = { sampleRate: rate, length, numberOfChannels: channels,
        duration: length / rate, getChannelData: () => data,
        copyToChannel(src) {
          buffer._startSample = src.byteOffset / 4;
          data.set(src.subarray(0, length));
        } };
      return buffer;
    }
    createBufferSource() {
      const src = { detune: { value: 0 },
        connect() {}, disconnect() {}, stop() { src.stopped = true; },
        start() {
          pending.push({ text: wordFor(src.buffer), source: src,
            onend: () => { if (src.onended) src.onended(); },
            onerror: () => { if (src.onended) src.onended(); } });
        } };
      return src;
    }
    createStereoPanner() { return { pan: { value: 0 }, connect() {} }; }
    createGain() { return { gain: { value: 1 }, connect() {} }; }
    createOscillator() {
      return { type: '', frequency: { value: 0 }, connect() {},
        start() {}, stop() {} };
    }
  };
  w.fetch = (url) => Promise.resolve({
    ok: true, arrayBuffer: async () => ({ path: String(url) })
  });
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [],
    cancel: () => { pending.length = 0; },
    speak: (u) => { pending.push(u); if (u.onstart) u.onstart(); } };
}

/* The Explore page stack, booted whole in jsdom: the one
 * boot every Explore page suite shares (it was copy-pasted
 * per suite until the hygiene gate flagged the duplication,
 * 2026-12-31). Options: range (parent-config range),
 * soundOff (seed the muted preference), noHasOwn (delete
 * Object.hasOwn from the window first — the old-engine
 * shape the hasOwn hardening is pinned against). */
const FREE_PLAY_SCRIPTS = ['quest-range.js', 'profiles.js', 'theme-switch.js',
  'quest-geometry.js', 'cancellation-board.js', 'counting-plan.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js',
  'theme-bundle-shared.js', 'theme-runtime.js',
  'counting-presentation.js', 'counting-numbers.js', 'quest-songs.js', 'quest-audio.js',
  'free-play-state.js', 'road-controls.js', 'road-motion.js',
  'road-transit.js', 'free-play-board.js', 'free-play-controller.js'];
function bootFreePlay(root, options = {}) {
  const fs = require('node:fs');
  const path = require('node:path');
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(fs.readFileSync(path.join(root, 'free-play.html'), 'utf8'),
    { url: 'https://example.org/test/free-play.html', runScripts: 'outside-only' });
  const w = dom.window, d = w.document, pending = [];
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  let hidden = false;
  Object.defineProperty(d, 'hidden', { get: () => hidden, configurable: true });
  w.matchMedia = () => ({ matches: true, addEventListener() {}, addListener() {} });
  w.HTMLElement.prototype.animate = function () {
    return { finished: Promise.resolve(), cancel() {} };
  };
  if (options.noHasOwn) delete w.Object.hasOwn;
  const vt = installVirtualTime(w);
  installCanonicalAudio(w, pending);
  seedParentConfig(w, { path: '/test/', range: options.range || { lower: 0, upper: 20 } });
  if (options.soundOff) w.localStorage.setItem('cp-sound', 'off');
  for (const name of FREE_PLAY_SCRIPTS) w.eval(fs.readFileSync(path.join(root, name), 'utf8'));
  return { w, d, pending, vt, close: () => dom.window.close(),
           setHidden: (v) => { hidden = v; } };
}

/* The keypad-quest stack (the addition/cancellation pages and
 * their answer keypad), booted whole in jsdom: the one boot the
 * keypad suites share (keypad-answer-speaker and
 * keypad-digit-speech carried copy-pasted boots until the
 * hygiene gate flagged the duplication, 2026-12-31).
 * playFragment calls are recorded by wrapping QuestAudio.create
 * so frag/kind/pan/detune/fallback are asserted exactly, and
 * audioControl gives a suite command of prepareFragments (the
 * speaker's preflight): count calls, fail the next prepares, or
 * hold one open so a test can tap during the preflight window. */
function keypadRangeFor(a, b) {
  for (const range of [{ lower: 2, upper: 20 }, { lower: 10, upper: 50 }, { lower: 20, upper: 100 }]) {
    if (a >= range.lower && a <= range.upper && b >= range.lower && b <= range.upper) return range;
  }
  return { lower: 0, upper: Math.max(a, b) };
}

function keypadQuestScripts(game) {
  return ['little-treasures.js', 'profiles.js', 'quest-range.js',
    'addition-engine.js', 'cancellation-engine.js', game + '-layout.js',
    ...(game === 'cancellation' ? ['cancellation-board.js'] : []),
    'quest-geometry.js', 'theme-switch.js', 'prediction-engine.js',
    'pattern-victories.js', 'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js',
    'quest-celebration.js', 'counting-plan.js', 'counting-numbers.js',
    'counting-presentation.js', 'quest-songs.js', 'quest-audio.js', 'quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js', game + '-quest.js'];
}

/* Wrap one QuestAudio instance for the keypad suites: record
 * every playFragment call, and put prepareFragments under the
 * suite's audioControl (see bootKeypadQuest). */
function wrapKeypadAudio(api, playCalls, audioControl) {
  const origPlay = api.playFragment;
  api.playFragment = function (p, frag, token) {
    playCalls.push({ p, frag, token });
    return origPlay(p, frag, token);
  };
  const origPrepare = api.prepareFragments;
  api.prepareFragments = function (pairs, graceMs) {
    audioControl.prepareCalls++;
    if (audioControl.failPrepare) return Promise.resolve(false);
    if (audioControl.holdPrepare) {
      return new Promise(resolve => {
        audioControl.releasePrepare = () => {
          audioControl.holdPrepare = false;
          resolve(origPrepare(pairs, graceMs));
        };
      });
    }
    return origPrepare(pairs, graceMs);
  };
  return api;
}

function bootKeypadQuest(root, game, theme, a, b, opts) {
  const fs = require('node:fs');
  const path = require('node:path');
  const { JSDOM } = require('jsdom');
  const read = f => fs.readFileSync(path.join(root, f), 'utf8');
  opts = opts || {};
  const dom = new JSDOM(read(game + '-quest.html'), {
    url: `https://example.test/test/${game}-quest.html?theme=${theme}`,
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document, pending = [], playCalls = [];
  const audioControl = { prepareCalls: 0, failPrepare: false,
    holdPrepare: false, releasePrepare: null };
  const vt = installVirtualTime(w);
  w.scrollTo = () => {}; // jsdom does not implement it; browsers do
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true }); // reduced motion in tests
  w.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve() });
  const style = d.createElement('style');
  style.textContent = read('counting-base.css') + '\n' + read('keypad-modal.css') +
    '\n' + read(game + '-quest.css') + '\n' + read('storybook.css');
  d.head.append(style);
  installCanonicalAudio(w, pending);
  w.__questProfile = 'default';
  seedQuest(w, {
    path: '/test/', quest: game, range: keypadRangeFor(a, b),
    independentAnswers: true,
    active: { operation: game, a, b, mode: 'normal' }
  });
  if (opts.muted) {
    w.localStorage.setItem('aq-sound', 'off');
    w.localStorage.setItem('cq-sound', 'off');
  }
  if (opts.hardSilent) {
    /* The parent's HARD silence (Parental settings "Allow
     * sound" off, the two-silences model): rewrite the
     * seeded parent config before any script reads it. */
    for (let i = 0; i < w.localStorage.length; i++) {
      const k = w.localStorage.key(i);
      if (k && k.indexOf('quest-config:') === 0) {
        const cfg = JSON.parse(w.localStorage.getItem(k));
        cfg.soundAllowed = false;
        w.localStorage.setItem(k, JSON.stringify(cfg));
      }
    }
  }
  for (const f of keypadQuestScripts(game)) {
    w.eval(read(f));
    if (f === 'quest-audio.js') {
      const origCreate = w.QuestAudio.create;
      w.QuestAudio.create = function (createOpts) {
        return wrapKeypadAudio(origCreate(createOpts), playCalls, audioControl);
      };
    }
  }
  return { w, d, pending, playCalls, vt, audioControl, close: () => w.close() };
}

const keypadTick = () => new Promise(setImmediate);
/* Advance a booted keypad quest until it rests (ready, or
 * complete with its next step live), ending harness clips as
 * they surface — the drive every keypad suite shares. */
async function driveKeypadQuest(t, maxMs, want) {
  const limit = maxMs || 120000;
  for (let elapsed = 0; elapsed < limit; elapsed += 100) {
    t.vt.advance(100);
    const u = t.pending.shift();
    if (u) u.onend();
    await keypadTick();
    const phase = t.d.body.dataset.phase;
    const review = t.d.querySelector('#review-next');
    const resting = phase === 'ready' ||
      (phase === 'complete' && (!t.d.querySelector('#new-mystery').disabled ||
        (review && !review.hidden && !review.disabled)));
    if (want) { if (phase === want && resting && !t.pending.length) return phase; }
    else if (resting && !t.pending.length) return phase;
  }
  throw Error('Quest failed to settle: ' + t.d.body.dataset.phase);
}

function keypadSheet(t) { return t.d.querySelector('#keypad-sheet'); }
function keypadQ(t) { return t.d.querySelector('#keypad-equation .q'); }
function keypadDigits(t) { return t.d.querySelector('#keypad-equation .keypad-answer-digits'); }
function keypadSpeaker(t) { return t.d.querySelector('#keypad-equation .keypad-answer-speaker'); }
function keypadKey(t, digit) { return t.d.querySelector(`.keypad-key[data-digit="${digit}"]`); }
function keypadType(t, str) { for (const ch of str) keypadKey(t, ch).click(); }
function keypadDimmed(t) {
  return [...t.d.querySelectorAll('.attempt-treasure')].map(el => el.classList.contains('dimmed'));
}
/* Advance until the speaker clip has actually started (its clip
 * is pending and the digits carry the reading highlight), without
 * ending the clip. */
async function pumpSpeakerPlaying(t) {
  for (let elapsed = 0; elapsed < 20000; elapsed += 100) {
    t.vt.advance(100);
    await keypadTick();
    if (t.pending.length && keypadDigits(t) && keypadDigits(t).classList.contains('keypad-speaking')) return;
  }
  throw Error('speaker clip never started');
}

module.exports = { envProfile, seedParentConfig, seedSession, seedQuest, sessionKey,
  installVirtualTime, seedRandom, deferred, installCanonicalAudio,
  FREE_PLAY_SCRIPTS, bootFreePlay,
  bootKeypadQuest, driveKeypadQuest, keypadSheet, keypadQ, keypadDigits,
  keypadSpeaker, keypadKey, keypadType, keypadDimmed, pumpSpeakerPlaying };
