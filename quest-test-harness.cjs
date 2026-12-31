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

module.exports = { envProfile, seedParentConfig, seedSession, seedQuest, sessionKey,
  installVirtualTime, seedRandom, deferred, installCanonicalAudio,
  FREE_PLAY_SCRIPTS, bootFreePlay };
