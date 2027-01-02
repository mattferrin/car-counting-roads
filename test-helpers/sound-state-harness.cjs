'use strict';
/* The shared harness for the truthful-sound-state suites
 * (sound-state-pages / sound-state-repro /
 * sound-state-recovery): the fake audio contexts (a
 * clock that advances only while the context runs; a
 * genuinely locked variant whose resume never takes —
 * the iOS link-open shape; an unlockable variant whose
 * resume takes once the suite says a gesture happened)
 * and the three real Solve pages' boots, with the
 * scenario/claim/proof sessionStorage seeds. One source
 * for all three suites (the hygiene gate's duplication
 * rule): a harness fix lands here once. */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, cap) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > (cap || 12000)) throw new Error('until: ' + what);
    await sleep(20);
  }
}

const { FakeAudioContext, fakeFetch, flush } =
  require('./count-fake-audio.cjs');

/* The fake contexts, with a clock: currentTime advances
 * while the context runs and freezes while it does not —
 * the property the song watch reads. suspend() is the
 * suite's own hand on the context (the transport only
 * ever resumes). */
class ClockCtx extends FakeAudioContext {
  constructor() {
    super();
    this._t0 = Date.now();
    this._frozen = 0;
    const self = this;
    Object.defineProperty(this, 'currentTime', {
      get() {
        return self.state === 'running'
          ? (Date.now() - self._t0) / 1000 : self._frozen;
      } });
  }
  suspend() {
    this._frozen = (Date.now() - this._t0) / 1000;
    this.state = 'suspended';
    return Promise.resolve();
  }
}
/* A genuinely locked context (Repros 9/10): created
 * suspended, its clock frozen, and resume() — called
 * programmatically, with no gesture — never takes. This
 * is the iOS link-open shape. (The Word section's first
 * locked class redefined currentTime on a context whose
 * constructor had already defined it, so constructing
 * one THREW and its drive was unknowingly testing a
 * no-context page; the frozen value now rides a field
 * the getter consults, on both sections' classes.) */
class LockedClockCtx extends ClockCtx {
  constructor() {
    super();
    this.state = 'suspended';
    this._frozen = 0;
  }
  resume() { return Promise.resolve(); }
}
function songSources() {
  const out = [];
  for (const ctx of ClockCtx.instances) {
    for (const s of ctx.sources) {
      if (s.buffer && String(s.buffer.__file)
          .includes('lets-find-out-why')) out.push({ ctx, s });
    }
  }
  return out;
}
const notFound = { ok: false, status: 404,
  arrayBuffer: () => Promise.reject(new Error('404')) };

/* The count boot assembles the page's first paint exactly as
 * the deploy does (theme-consistency redesign): the resolver
 * is inlined and the parent configuration seeded in
 * beforeParse, and the script list carries the theme bundle
 * stack in the page's own order, ahead of profiles.js — the
 * celebration's actor table is bundle data now, and a boot
 * without the bundles leaves it empty. */
const countHtml = require('../scripts/assemble-pages.cjs')
  .themeResolverInline(read('count-quest.html'), path.join(__dirname, '..'));
const countScripts = ['theme-bundle-cars.js', 'theme-bundle-mermaids.js',
  'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js',
  'profiles.js', 'word-quest-settings.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-clip-preload.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-sound-judge.js',
  'solve-party.js', 'solve-framing.js',
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js',
  'count-arrival.js', 'count-seed.js', 'solve-stage.js', 'count-next.js', 'solve-session.js', 'count-prompt.js', 'count-quest.js']
  .map(read);
function bootCount(fetchImpl, opts) {
  opts = opts || {};
  FakeAudioContext.instances = [];
  const dom = new JSDOM(countHtml, {
    url: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=' +
      (opts.scenario || 'fresh'),
    runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(window) {
      window.localStorage.setItem('quest-config:/test/:default',
        JSON.stringify({ version: 2, theme: 'cars' }));
    } });
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = opts.ctx || ClockCtx;
  dom.window.fetch = fetchImpl || fakeFetch;
  if (opts.claim) {
    /* The opening song's once-per-exercise claim, as a
     * previous document in this tab left it in
     * sessionStorage (the arrival exercise ids are
     * deterministic — see playOpeningFresh). */
    dom.window.sessionStorage.setItem(
      'mathachoo:find-out-why-played:/test/#cq-arrival-1', '1');
  }
  if (opts.proof) {
    dom.window.sessionStorage.setItem('mathachoo:sound-proven', '1');
  }
  for (const src of countScripts) dom.window.eval(src);
  return dom;
}
const toggle = (doc) => doc.getElementById('sound-toggle');
const toggleState = (dom) => dom.window.CountingQuest.soundState();

/* Healthy fresh entry: the song actually plays (a live
 * source on an advancing clock) and the state is ready. */

/* A locked context whose resume DOES take once the
 * suite says a gesture has happened (the class flag):
 * the first-tap shape — locked at entry, unlocked by
 * the child's own tap. */
class UnlockableClockCtx extends ClockCtx {
  constructor() {
    super();
    this.state = 'suspended';
    this._frozen = 0;
  }
  resume() {
    if (UnlockableClockCtx.gesture) this.state = 'running';
    return Promise.resolve();
  }
}
UnlockableClockCtx.gesture = false;

/* ---------- Word: the same state on the chant page ---------- */
const wordHtml = read('word-quest.html');
const wordScripts = ['profiles.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'arrow-render.js', 'reading-trace-geometry.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'reading-alpha.js',
  'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'word-arrival.js',
  'reading-word-clips.js', 'reading-letter-clips.js',
  'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js',
  'quest-songs.js', 'quest-clip-preload.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'word-quest-celebration.js',
  'solve-sound.js', 'solve-sound-judge.js', 'solve-party.js', 'reading-submit.js',
  'solve-session.js', 'solve-stage.js', 'word-stage.js', 'word-equation.js', 'word-quest.js']
  .map(read);
/* A word-page context: running, its clock advancing with
 * real time; clips end after their duration, songs sound
 * until stopped (the framing harness's shapes). The clock
 * getter consults _frozenVal first, so a locked subclass
 * freezes the clock by setting a field — the previous
 * locked class REDEFINED currentTime after this
 * constructor had defined it non-configurably, its
 * constructor threw, and the locked-window drive below
 * was testing a page whose AudioContext constructor
 * always failed (a no-context page), not a suspended
 * start. */
class WordCtx {
  constructor() {
    this.state = 'running';
    this.destination = {};
    this._t0 = Date.now();
    this._listeners = {};
    const self = this;
    Object.defineProperty(this, 'currentTime', {
      get() { return self._frozenVal !== undefined
        ? self._frozenVal : (Date.now() - self._t0) / 1000; } });
    WordCtx.instances.push(this);
  }
  addEventListener(type, fn) {
    (this._listeners[type] = this._listeners[type] || []).push(fn);
  }
  removeEventListener() {}
  resume() { this.state = 'running'; return Promise.resolve(); }
  decodeAudioData(ab) {
    const u = (ab && ab.__url) || '';
    const song = /lets-find-out-why|look-again/.test(u);
    return Promise.resolve({ duration: song ? 19 : 0.4, __url: u,
      sampleRate: 100, length: 4000, numberOfChannels: 1,
      getChannelData: () => new Float32Array(4000) });
  }
  createBuffer(ch, len, rate) {
    return { duration: len / rate, numberOfChannels: ch,
      sampleRate: rate, length: len,
      getChannelData: () => new Float32Array(len), copyToChannel() {} };
  }
  createBufferSource() {
    const src = { buffer: null, onended: null, stopped: false,
      connect() {}, disconnect() {},
      start() {
        WordCtx.sounded.push(this.buffer.__url);
        WordCtx.sources.push(this);
        if (this.buffer.duration < 1) {
          setTimeout(() => { if (this.onended) this.onended(); },
            this.buffer.duration * 1000);
        }
      },
      stop() {
        this.stopped = true;
        const s = this;
        setTimeout(() => { if (s.onended) s.onended(); }, 0);
      } };
    return src;
  }
  createGain() {
    return { gain: { value: 1, setValueAtTime() {},
        cancelScheduledValues() {}, exponentialRampToValueAtTime() {} },
      connect() {}, disconnect() {} };
  }
}
WordCtx.instances = [];
WordCtx.sounded = [];
WordCtx.sources = [];
function bootWord(failSong, opts) {
  opts = opts || {};
  WordCtx.sounded = [];
  WordCtx.sources = [];
  WordCtx.instances = [];
  const dom = new JSDOM(wordHtml, {
    url: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=' +
      (opts.scenario || 'fresh'),
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.AudioContext = opts.ctx || WordCtx;
  w.fetch = (url) => {
    if (failSong && String(url).includes('lets-find-out-why')) {
      return Promise.resolve(notFound);
    }
    const ab = new ArrayBuffer(16);
    ab.__url = String(url);
    const res = { ok: true,
      arrayBuffer: () => Promise.resolve(ab) };
    /* The Repro-13 window, made observable: with the
     * word's clips slowed, a failed verdict stands
     * before the chant can demonstrably play. */
    if (opts.slowWordClip && String(url).includes('word-cat')) {
      return new Promise((resolve) => setTimeout(() => resolve(res), 900));
    }
    return Promise.resolve(res);
  };
  if (opts.claim) {
    /* The opening song's claim under the arrival's
     * deterministic first-encounter id, as a previous
     * document in this tab left it. */
    w.sessionStorage.setItem(
      'mathachoo:find-out-why-played:/test/#wq-1-cat', '1');
  }
  if (opts.proof) {
    /* A previous page in this session demonstrated
     * playback (Repro 16): the proof stands at boot. */
    w.sessionStorage.setItem('mathachoo:sound-proven', '1');
  }
  for (const src of wordScripts) w.eval(src);
  return dom;
}


/* The first-tap shape for the word page: locked until
 * the suite's gesture flag, then resume takes. */
class LockedCtx extends WordCtx {
  constructor() {
    super();
    this.state = 'suspended';
    this._frozenVal = 0;
  }
  resume() { return Promise.resolve(); } // never takes: no gesture yet
}
class UnlockableWordCtx extends WordCtx {
  constructor() {
    super();
    this.state = 'suspended';
    this._frozenVal = 0;
  }
  resume() {
    if (UnlockableWordCtx.gesture) {
      this.state = 'running';
      this._frozenVal = undefined;
      this._t0 = Date.now();
    }
    return Promise.resolve();
  }
}
UnlockableWordCtx.gesture = false;

/* ---------- Shapes: the same wiring, third page ---------- */
const shapeHtml = read('shape-quest.html');
const shapeScripts = ['profiles.js', 'word-quest-settings.js', 'counting-numbers.js', 'counting-bank.js',
  'reading-rotation.js', 'shapes-bank.js', 'shapes-session.js', 'shapes-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-clip-preload.js', 'quest-audio.js', 'celebration-fallback.js', 'quest-celebration.js',
  'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', 'quest-progression.js',
  'power-of-ten.js', 'quest-pattern-entry.js', 'solve-pattern-host.js', 'shape-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-sound-judge.js', 'solve-party.js', 'solve-framing.js',
  'solve-session.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js', 'reading-submit.js', 'solve-submit-ledger.js', 'solve-stage.js', 'shape-stage.js', 'shape-quest.js']
  .map(read);
function bootShape(fetchImpl, opts) {
  opts = opts || {};
  FakeAudioContext.instances = [];
  const dom = new JSDOM(shapeHtml, {
    url: 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=circle&dir=find-shape',
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = opts.ctx || ClockCtx;
  dom.window.fetch = fetchImpl || fakeFetch;
  if (opts.claim) {
    dom.window.sessionStorage.setItem(
      'mathachoo:find-out-why-played:/test/#sq-arrival-circle', '1');
  }
  if (opts.proof) {
    dom.window.sessionStorage.setItem('mathachoo:sound-proven', '1');
  }
  for (const src of shapeScripts) dom.window.eval(src);
  return dom;
}



module.exports = { JSDOM, read, sleep, until, FakeAudioContext, fakeFetch, flush,
  ClockCtx, LockedClockCtx, UnlockableClockCtx, songSources, notFound,
  countHtml, countScripts, bootCount, toggle, toggleState,
  wordHtml, wordScripts, WordCtx, bootWord, LockedCtx, UnlockableWordCtx,
  shapeHtml, shapeScripts, bootShape };
