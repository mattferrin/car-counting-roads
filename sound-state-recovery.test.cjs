'use strict';
/* TRUTHFUL SOUND STATE — RECOVERY (Repros #12–#17, Matt,
 * 2026-12-30 evening). The acceptance Matt named: "as
 * many times as I mute and unmute, I cannot get it to
 * work on this particular page" must be unsayable of
 * every Solve page.
 *
 * THE WEDGE: a context that resume() will never run —
 * the iOS 'interrupted' shape (call, Siri, lock, app
 * switch) — modelled as a context class whose instances
 * stay suspended until one of them has been CLOSED:
 * only replacement runs. The old retry re-asked the
 * wedged thing (no latch reset, no resume, no
 * replacement), so recovery was incidental. The reset
 * retry (the failed tap, the un-mute, the first tap)
 * must restore DEMONSTRATED playback in-page, without a
 * reload, on Count, Word AND Shapes alike (parity,
 * Repro 17), repeatedly.
 *
 * Also pinned: Repro 13's heal on the real Word page
 * (a chant that demonstrably plays clears a landed
 * failed verdict with no tap), Repro 14's
 * inexpressibility (a tap on the off face is a reset
 * retry, never a mute — the mute is reachable only from
 * the working display the heal restores), Repro 15's
 * first-tap standard (a true mute's un-mute restores
 * demonstrated playback on the FIRST tap), and Repro
 * 16's session flow (a proven session's next page
 * presents WORKING, never OFF, even with its own song
 * locked out; and a fresh page's un-mute works first
 * tap).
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
    dom.window.sessionStorage.setItem(
      'mathachoo:find-out-why-played:/test/#cq-arrival-1', '1');
  }
  if (opts.proof) {
    /* A previous page in this session demonstrated
     * playback (Repro 16): the proof stands at boot. */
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
    return Promise.resolve({ ok: true,
      arrayBuffer: () => Promise.resolve(ab) });
  };
  if (opts.claim) {
    w.sessionStorage.setItem(
      'mathachoo:find-out-why-played:/test/#wq-1-cat', '1');
  }
  if (opts.proof) {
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
  'solve-session.js', 'counting-voices.js', 'reading-submit.js', 'solve-submit-ledger.js', 'solve-stage.js', 'shape-stage.js', 'shape-quest.js']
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

/* A wedged context (the iOS 'interrupted' shape):
 * created suspended, resume() never takes — until some
 * context has been CLOSED, after which replacements are
 * created running. Only the reset's close-and-replace
 * can clear it; nothing else in the page can. */
class WedgeCtx extends ClockCtx {
  constructor() {
    super();
    this.state = WedgeCtx.replaced ? 'running' : 'suspended';
    if (!WedgeCtx.replaced) this._frozen = 0;
  }
  resume() {
    if (WedgeCtx.replaced) this.state = 'running';
    return Promise.resolve();
  }
  close() {
    WedgeCtx.replaced = true;
    this.state = 'closed';
    return Promise.resolve();
  }
}
WedgeCtx.replaced = false;
class WedgeWordCtx extends WordCtx {
  constructor() {
    super();
    this.state = WedgeWordCtx.replaced ? 'running' : 'suspended';
    if (!WedgeWordCtx.replaced) this._frozenVal = 0;
  }
  resume() {
    if (WedgeWordCtx.replaced) {
      this.state = 'running';
      this._frozenVal = undefined;
      this._t0 = Date.now();
    }
    return Promise.resolve();
  }
  close() {
    WedgeWordCtx.replaced = true;
    this.state = 'closed';
    return Promise.resolve();
  }
}
WedgeWordCtx.replaced = false;
function startedSources() {
  let n = 0;
  for (const ctx of FakeAudioContext.instances) n += ctx.sources.length;
  return n;
}
function wedgeAll() {
  WedgeCtx.replaced = false;
  for (const ctx of FakeAudioContext.instances) {
    if (ctx.state === 'running') ctx.suspend();
  }
}

/* Repros 12/17, Count: from the wedged state, the
 * un-mute/retry gesture restores DEMONSTRATED playback
 * in-page — twice, the second time after a mid-page
 * re-wedge and a full mute cycle. */
async function countWedgeRecovery() {
  WedgeCtx.replaced = false;
  const dom = bootCount(null, { ctx: WedgeCtx });
  const doc = dom.window.document;
  await until(() => toggleState(dom) === 'failed',
    'wedge count: the wedged entry judges failed');
  toggle(doc).click();
  eq(toggleState(dom), 'loading',
    'wedge count: LOADING from the tap');
  await until(() => toggleState(dom) === 'ready',
    'wedge count: the reset restores WORKING', 15000);
  let before = startedSources();
  doc.getElementById('chant-replay').click();
  await until(() => startedSources() > before,
    'wedge count: Hear again demonstrably sounds after recovery');
  /* wedge it again, mid-page */
  wedgeAll();
  toggle(doc).click();
  eq(toggleState(dom), 'muted',
    'wedge count: the mute from a working display still mutes');
  toggle(doc).click();
  await until(() => toggleState(dom) === 'ready',
    'wedge count: the un-mute resets and restores WORKING again', 15000);
  before = startedSources();
  doc.getElementById('chant-replay').click();
  await until(() => startedSources() > before,
    'wedge count: Hear again sounds after the second recovery');
  dom.window.close();
}

/* Repros 12/17, Word: the same recovery on the chant
 * page — its voices ride their own context, its song
 * the transport's; the one reset path clears both. */
async function wordWedgeRecovery() {
  WedgeWordCtx.replaced = false;
  const dom = bootWord(false, { ctx: WedgeWordCtx });
  const doc = dom.window.document;
  await until(() => dom.window.ReadingQuest.soundState() === 'failed',
    'wedge word: the wedged entry judges failed');
  doc.getElementById('sound-toggle').click();
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'wedge word: the reset restores WORKING', 15000);
  await until(() => doc.querySelector('[data-letter]'),
    'wedge word: the keyboard is built', 15000);
  const before = WordCtx.sources.length;
  doc.querySelector('[data-letter]').click();
  await until(() => WordCtx.sources.length > before,
    'wedge word: a letter demonstrably sounds after recovery');
  dom.window.close();
}

/* Repro 17, Shapes: the page whose lever was dead on
 * device. The same wedged recovery must hold here —
 * parity, not a per-page accident. */
async function shapeWedgeRecovery() {
  WedgeCtx.replaced = false;
  const dom = bootShape(null, { ctx: WedgeCtx });
  const doc = dom.window.document;
  await until(() => dom.window.ShapeQuest.soundState() === 'failed',
    'wedge shapes: the wedged entry judges failed');
  doc.getElementById('sound-toggle').click();
  await until(() => dom.window.ShapeQuest.soundState() === 'ready',
    'wedge shapes: the reset restores WORKING', 15000);
  const before = startedSources();
  doc.querySelector('#shape-choices button').click();
  await until(() => startedSources() > before,
    'wedge shapes: a choice demonstrably sounds after recovery');
  dom.window.close();
}

/* Repros 13+14+15 on the real Word page: the chant
 * demonstrably plays under a landed failed verdict —
 * the verdict heals with no tap on the icon; the icon,
 * now truthfully showing WORKING, mutes on tap (the
 * only mute there is); one un-mute tap restores
 * demonstrated playback. */
async function wordHealThenTap() {
  UnlockableWordCtx.gesture = false;
  const dom = bootWord(false, { ctx: UnlockableWordCtx });
  const doc = dom.window.document;
  await until(() => dom.window.ReadingQuest.soundState() === 'failed',
    'heal: the locked arrival judges failed');
  UnlockableWordCtx.gesture = true;
  await until(() => doc.querySelector('[data-letter]'),
    'heal: the keyboard is built', 15000);
  doc.querySelector('[data-letter]').click();
  await until(() => WordCtx.sources.length > 0,
    'heal: the letter demonstrably sounds under the failed state');
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'heal: the verdict clears with NO tap on the icon (Repro 13)');
  eq(doc.getElementById('wq-muted-note').hidden, true,
    'heal: the note retires');
  eq(doc.getElementById('chant-replay').hidden, false,
    'heal: Hear again returns');
  doc.getElementById('sound-toggle').click();
  eq(dom.window.ReadingQuest.soundState(), 'muted',
    'tap: from the WORKING display the tap mutes (Repro 14)');
  doc.getElementById('sound-toggle').click();
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'tap: ONE un-mute tap restores WORKING (Repro 15)');
  const beforeTap = WordCtx.sources.length;
  doc.querySelector('[data-letter]').click();
  await until(() => WordCtx.sources.length > beforeTap,
    'tap: sound demonstrably plays after the un-mute');
  UnlockableWordCtx.gesture = false;
  dom.window.close();
}

/* Repro 16: WORKING is a session fact. Page A proves
 * sound and writes the proof; page B (Shapes, its own
 * song locked out) inherits it — WORKING, never OFF,
 * its Start seat kept. */
async function sessionFlow() {
  const a = bootWord(false, {});
  await until(() => a.window.ReadingQuest.soundState() === 'ready',
    'session: page A proves sound');
  eq(a.window.sessionStorage.getItem('mathachoo:sound-proven'), '1',
    'session: page A writes the proof');
  a.window.close();
  const dom = bootShape(null, { ctx: LockedClockCtx, proof: true });
  const doc = dom.window.document;
  let sawFailed = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 9000) {
    const st = dom.window.ShapeQuest.soundState();
    if (st === 'failed') { sawFailed = true; break; }
    if (st === 'ready') break;
    await sleep(25);
  }
  eq(sawFailed, false, 'session: page B never presents OFF');
  await until(() => dom.window.ShapeQuest.soundState() === 'ready',
    'session: page B presents WORKING on the inherited proof');
  await until(() => doc.getElementById('chant-replay').hidden === false,
    'session: page B keeps its Start seat (no failed exit)', 15000);
  dom.window.close();
}

/* Repro 16(b): a FRESH page (no proof) judged failed —
 * one un-mute tap on the icon restores demonstrated
 * playback, first tap, on Shapes. */
async function shapesFreshUnmute() {
  UnlockableClockCtx.gesture = false;
  const dom = bootShape(null, { ctx: UnlockableClockCtx });
  const doc = dom.window.document;
  await until(() => dom.window.ShapeQuest.soundState() === 'failed',
    'fresh shapes: the locked entry judges failed');
  UnlockableClockCtx.gesture = true;
  doc.getElementById('sound-toggle').click();
  await until(() => dom.window.ShapeQuest.soundState() === 'ready',
    'fresh shapes: ONE un-mute tap restores WORKING', 15000);
  const before = startedSources();
  doc.querySelector('#shape-choices button').click();
  await until(() => startedSources() > before,
    'fresh shapes: a choice demonstrably sounds after the tap');
  UnlockableClockCtx.gesture = false;
  dom.window.close();
}

async function main() {
  await countWedgeRecovery();
  await wordWedgeRecovery();
  await shapeWedgeRecovery();
  await wordHealThenTap();
  await sessionFlow();
  await shapesFreshUnmute();
  console.log('sound-state-recovery.test.cjs: ' + checks + ' checks passed');
}
main().catch((e) => { console.error(e); process.exit(1); });
