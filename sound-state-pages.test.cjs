'use strict';
/* The TRUTHFUL SOUND STATE on the real pages (Matt,
 * 2026-12-30) — the page drives of sound-state.test.cjs's
 * promises, split out at the file cap: a failed essential
 * set on fresh entry renders the muted arrival BEFORE any
 * player interaction (icon off, no Start, no Hear again,
 * the sound-off note standing, progression working
 * silently into the next exercise, which is judged on its
 * own); a healthy set renders normally and the opening
 * song actually plays — a started, advancing source, not
 * a mere attempt; a song that starts inside the locked
 * window and never sounds (Repro #8) judges FAILED on the
 * detector's bound instead of settling as if played.
 * The reopened gate's drives (Repros #9/#10, 2026-12-30
 * evening — the exact scenario links under a locked
 * context, repeated, claimed and unclaimed, and the
 * first-tap re-judgement) live in
 * sound-state-repro.test.cjs, split out at the file cap.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, cap) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > (cap || 12000)) throw new Error('until: ' + what);
    await sleep(20);
  }
}

/* ================= 4. the real pages ================= */
const { FakeAudioContext, fakeFetch, flush } =
  require('./test-helpers/count-fake-audio.cjs');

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

const countHtml = read('count-quest.html');
const countScripts = ['profiles.js', 'word-quest-settings.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-clip-preload.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-sound-judge.js',
  'solve-party.js', 'solve-framing.js',
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js',
  'count-arrival.js', 'count-seed.js', 'solve-stage.js', 'count-next.js', 'solve-session.js', 'count-quest.js']
  .map(read);
function bootCount(fetchImpl, opts) {
  opts = opts || {};
  FakeAudioContext.instances = [];
  const dom = new JSDOM(countHtml, {
    url: 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=' +
      (opts.scenario || 'fresh'),
    runScripts: 'dangerously', pretendToBeVisual: true });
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
  for (const src of countScripts) dom.window.eval(src);
  return dom;
}
const toggle = (doc) => doc.getElementById('sound-toggle');
const toggleState = (dom) => dom.window.CountingQuest.soundState();

/* Healthy fresh entry: the song actually plays (a live
 * source on an advancing clock) and the state is ready. */
async function countHealthy() {
  const dom = bootCount();
  const doc = dom.window.document;
  await until(() => songSources().some((x) => x.s.live),
    'healthy: the opening song is sounding on entry');
  await until(() => toggleState(dom) === 'ready',
    'healthy: the dealt exercise judges ready');
  eq(toggle(doc).dataset.soundState, 'ready',
    'healthy: the corner icon is on, in the ready state');
  eq(doc.getElementById('chant-replay').hidden, false,
    'healthy: Start stands while the song plays');
  const song = songSources().find((x) => x.s.live);
  song.s.finish();
  await until(() => dom.window.CountingQuest.arrivalState() === 'open',
    'healthy: the arrival completes through the question', 20000);
  eq(doc.getElementById('entry-replay').hidden, false,
    'healthy: Hear again stands once the exercise is open');
  dom.window.close();
}

/* Partial failure — the song only — fails the WHOLE
 * exercise, before any player interaction. */
async function countSongMissing() {
  const dom = bootCount((url) => String(url).includes('lets-find-out-why')
    ? Promise.resolve(notFound) : fakeFetch(url));
  const doc = dom.window.document;
  await until(() => toggleState(dom) === 'failed',
    'song-missing: the exercise judges failed');
  eq(toggle(doc).querySelector('use').getAttribute('href'),
    '#lt-controls-sound-off', 'song-missing: the icon shows off');
  eq(doc.getElementById('chant-replay').hidden, true,
    'song-missing: NO Start for a song that isn\u2019t there');
  eq(doc.getElementById('entry-replay').hidden, true,
    'song-missing: no Hear again anywhere');
  eq(doc.getElementById('entry-muted-note').hidden, false,
    'song-missing: the sound-off note stands in the lower seat');
  eq(dom.window.CountingQuest.arrivalState(), 'open',
    'song-missing: the arrival took the failed exit');
  eq(doc.getElementById('digit-zone').hidden, false,
    'song-missing: the exercise is open, silently');
  dom.window.close();
}

/* Full failure on fresh entry: progression works
 * silently, and the NEXT exercise is judged on its own. */
async function countFullFail() {
  const dom = bootCount(() => Promise.resolve(notFound));
  const doc = dom.window.document;
  await until(() => toggleState(dom) === 'failed',
    'full-fail: the first exercise judges failed');
  await until(() => dom.window.CountingQuest.arrivalState() === 'open',
    'full-fail: the arrival opens silently');
  const value = doc.querySelectorAll('#quantity-zone .cq-car').length;
  ok(value >= 1, 'full-fail: an exercise stands to be answered');
  for (const d of String(value).split('')) {
    doc.querySelector('#digit-pad [data-digit="' + d + '"]').click();
    await flush();
  }
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  await until(() => !doc.getElementById('new-mystery').hidden,
    'full-fail: the celebration presents without sound', 20000);
  doc.getElementById('new-mystery').click(); // the pattern step
  await sleep(300);
  doc.getElementById('new-mystery').click(); // on to exercise 2
  await until(() => doc.querySelectorAll('#quantity-zone .cq-car').length >= 1 &&
      toggleState(dom) === 'failed',
    'full-fail: the second exercise is dealt and judged on its own');
  eq(doc.getElementById('digit-zone').hidden, false,
    'full-fail: the second exercise is open, silently');
  dom.window.close();
}

/* Suspended start: the song source starts, the context
 * then freezes — the arrival must take the failed exit
 * WITHOUT the song ever ending. */
async function countSuspended() {
  const dom = bootCount();
  const doc = dom.window.document;
  await until(() => songSources().some((x) => x.s.live),
    'suspended: the song starts');
  const live = songSources().find((x) => x.s.live);
  live.ctx.suspend();
  await until(() => toggleState(dom) === 'failed',
    'suspended: the suspended start judges failed on the bound');
  eq(live.s.live, true,
    'suspended: the song never ended — the exit did not wait for it');
  eq(dom.window.CountingQuest.arrivalState(), 'open',
    'suspended: the arrival took the failed exit');
  eq(doc.getElementById('chant-replay').hidden, true,
    'suspended: Start is gone');
  eq(doc.getElementById('entry-muted-note').hidden, false,
    'suspended: the sound-off note stands');
  dom.window.close();
}

/* The failed tap retries the load; success restores the
 * exercise's normal rendering. */
async function countRetry() {
  let failSong = true;
  const dom = bootCount((url) => failSong &&
      String(url).includes('lets-find-out-why')
    ? Promise.resolve(notFound) : fakeFetch(url));
  const doc = dom.window.document;
  await until(() => toggleState(dom) === 'failed',
    'retry: the exercise judges failed');
  failSong = false;
  toggle(doc).click();
  await until(() => toggleState(dom) === 'ready',
    'retry: the tap re-judges and the load now lands');
  eq(toggle(doc).querySelector('use').getAttribute('href'),
    '#lt-controls-sound-on', 'retry: the icon is back on');
  eq(doc.getElementById('entry-muted-note').hidden, true,
    'retry: the sound-off note retires');
  eq(doc.getElementById('entry-replay').hidden, false,
    'retry: Hear again returns for this exercise');
  dom.window.close();
}

/* ---------- Word: the same state on the chant page ---------- */
const wordHtml = read('word-quest.html');
const wordScripts = ['profiles.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-decode.js', 'reading-naked.js', 'reading-alpha.js',
  'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'word-arrival.js',
  'reading-word-clips.js', 'reading-letter-clips.js',
  'reading-voice-warm.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js',
  'quest-songs.js', 'quest-clip-preload.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'word-quest-celebration.js',
  'solve-sound.js', 'solve-sound-judge.js', 'solve-party.js', 'reading-submit.js',
  'solve-session.js', 'solve-stage.js', 'word-stage.js', 'word-quest.js']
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
     * word's clips slowed, the failed verdict stands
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
  for (const src of wordScripts) w.eval(src);
  return dom;
}

async function wordHealthy() {
  const dom = bootWord(false);
  const doc = dom.window.document;
  await until(() => WordCtx.sounded
      .some((u) => u.includes('lets-find-out-why')),
    'word healthy: the opening song sounds on entry');
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'word healthy: the dealt exercise judges ready');
  eq(doc.getElementById('chant-replay').hidden, false,
    'word healthy: Start stands while the song plays');
  eq(doc.getElementById('chant-replay')
      .querySelector('span').textContent, 'Start',
    'word healthy: and it reads Start');
  dom.window.close();
}

/* Repro #8 (Matt, 2026-12-30 16:24, build f02e3f4): the
 * song started inside the LOCKED window, never sounded,
 * and the arrival settled AS IF it had played — Start
 * vanished untapped, sound-on rendering throughout. The
 * forbidden outcome is silently-spent: on this build the
 * same window judges FAILED on the detector's bound —
 * icon off, the note standing, the encounter dealt —
 * long before the song's own duration could elapse. */
class LockedCtx extends WordCtx {
  constructor() {
    super();
    this.state = 'suspended';
    this._frozenVal = 0;
  }
  resume() { return Promise.resolve(); } // never takes: no gesture yet
}
async function wordLockedWindow() {
  WordCtx.sounded = [];
  WordCtx.sources = [];
  const dom = new JSDOM(wordHtml, {
    url: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.AudioContext = LockedCtx;
  w.fetch = (url) => {
    const ab = new ArrayBuffer(16);
    ab.__url = String(url);
    return Promise.resolve({ ok: true,
      arrayBuffer: () => Promise.resolve(ab) });
  };
  for (const src of wordScripts) w.eval(src);
  const doc = w.document;
  const t0 = Date.now();
  await until(() => w.ReadingQuest.soundState() === 'failed',
    'locked window: the never-sounded song judges failed');
  ok(Date.now() - t0 < 15000,
    'locked window: judged on the detector’s bound, not the song’s duration');
  eq(doc.getElementById('sound-toggle').dataset.soundState, 'failed',
    'locked window: the icon is off — NOT sound-on rendering');
  eq(doc.getElementById('chant-replay').hidden, true,
    'locked window: Start is gone');
  eq(doc.getElementById('wq-muted-note').hidden, false,
    'locked window: the sound-off note stands in its seat');
  eq(doc.getElementById('word-equation').hidden, false,
    'locked window: the encounter is dealt, silently');
  dom.window.close();
}

async function wordSongMissing() {
  const dom = bootWord(true, { slowWordClip: true });
  const doc = dom.window.document;
  await until(() => dom.window.ReadingQuest.soundState() === 'failed',
    'word song-missing: the exercise judges failed');
  eq(doc.getElementById('chant-replay').hidden, true,
    'word song-missing: no Start for a song that isn\u2019t there');
  eq(doc.getElementById('wq-muted-note').hidden, false,
    'word song-missing: the sound-off note stands');
  eq(doc.getElementById('word-equation').hidden, false,
    'word song-missing: the encounter is dealt, silently');
  /* Repro 13 (2026-12-30): the verdict is re-derived on
   * evidence, not latched — when the encounter's chant
   * demonstrably plays on this page (the clips were
   * never the problem; only the song is missing), the
   * stale failed state clears mid-exercise with no tap:
   * Hear again returns, the note retires. The song
   * stays absent — nothing claims it played. */
  await until(() => WordCtx.sources.length > 0,
    'word song-missing: the chant demonstrably plays');
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'word song-missing: demonstrated playback heals the verdict');
  eq(doc.getElementById('wq-muted-note').hidden, true,
    'word song-missing: the note retires on the heal');
  eq(doc.getElementById('chant-replay').hidden, false,
    'word song-missing: Hear again returns on the heal');
  dom.window.close();
}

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
  'solve-session.js', 'counting-voices.js', 'solve-submit-ledger.js', 'reading-submit.js', 'solve-stage.js', 'shape-stage.js', 'shape-quest.js']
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
  for (const src of shapeScripts) dom.window.eval(src);
  return dom;
}

async function shapeSongMissing() {
  const dom = bootShape((url) => String(url).includes('lets-find-out-why')
    ? Promise.resolve(notFound) : fakeFetch(url));
  const doc = dom.window.document;
  await until(() => dom.window.ShapeQuest.soundState() === 'failed',
    'shapes song-missing: the exercise judges failed');
  eq(doc.getElementById('chant-replay').hidden, true,
    'shapes song-missing: no Start, no Hear again');
  eq(doc.getElementById('sq-muted-note').hidden, false,
    'shapes song-missing: the sound-off note stands');
  eq(doc.getElementById('shape-choices').style.visibility, '',
    'shapes song-missing: the choices are open, silently');
  dom.window.close();
}

async function main() {
  await countHealthy();
  await countSongMissing();
  await countFullFail();
  await countSuspended();
  await countRetry();
  await wordHealthy();
  await wordSongMissing();
  await wordLockedWindow();
  await shapeSongMissing();
  console.log('sound-state-pages.test.cjs: ' + checks + ' checks passed');
}
main().catch((e) => { console.error(e); process.exit(1); });
