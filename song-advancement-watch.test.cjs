'use strict';
/* The wedged celebration song (device play, 2027-01-02):
 * the song never sounded while its Sing seat stood at
 * Stop; Sing presses and mute/unmute never recovered it;
 * a later attempt on a healthy context played fine. The
 * attempt had STARTED — the seat's Stop is the proof —
 * on a context that read 'running' while its clock never
 * advanced (the iOS 'interrupted' shape: resume()
 * resolves, the state reads running, no frame renders).
 * startNow latched the handle started and only
 * src.onended could settle it, and onended cannot fire
 * on a clock that does not move: sounding() read true
 * forever, the controller's latch held, the song window
 * stayed occupied, and the latched source even exempted
 * the proof watch (it stands in clipSources).
 *
 * The fix (quest-audio.js): every started song arms the
 * advancement watch — the shared clock read through the
 * ONE advancing probe (probeClockAdvancing, the proof
 * watch's own test and gap). Zero advancement since the
 * start across a sample that reads 'running' proves the
 * source rendered nothing, and the release is stop()
 * first (so it can never sound later if the context
 * resumes), then the natural-end settlement. An
 * advancing song is never touched; an honestly paused
 * context is re-probed within the proof watch's
 * conviction horizon; an unmeasurable clock never
 * convicts. These pins drive the transport with a clock
 * the suite controls — frozen at a reading, advancing
 * with wall time, suspended, unmeasurable — and pin
 * each outcome, including the celebration song itself
 * (Look Again, the field report's song). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = __dirname;
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

let failures = 0;
function ok(cond, msg) {
  if (cond) console.log('  ok - ' + msg);
  else { failures++; console.error('  FAIL - ' + msg); }
}
function eq(a, b, msg) {
  if (Object.is(a, b)) console.log('  ok - ' + msg);
  else {
    failures++;
    console.error('  FAIL - ' + msg + ' (got ' + a + ', want ' + b + ')');
  }
}
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, cap) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > (cap || 5000)) throw new Error('until: ' + what);
    await tick(15);
  }
}

/* A context whose clock the suite conducts: 'advancing'
 * reads wall time since construction, 'frozen' holds one
 * reading forever, 'unmeasurable' has no finite time at
 * all. State is the suite's hand too (suspend/resume).
 * Sources log starts and stops; stop() sets the stopped
 * flag the pins read, and finish() is the suite firing
 * the natural end. */
function freshTransport(mode) {
  const storage = new Map();
  global.sessionStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k) };
  global.location = { pathname: '/test/count-quest.html' };
  global.document = { hidden: false };
  const log = { starts: [], stops: [] };
  const world = { log };
  class Ctx {
    constructor() {
      this.state = 'running';
      this.mode = mode;
      this._t0 = Date.now();
      this.destination = {};
    }
    get currentTime() {
      if (this.mode === 'advancing') return (Date.now() - this._t0) / 1000;
      if (this.mode === 'unmeasurable') return undefined;
      return 3.25;
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    decodeAudioData() {
      return Promise.resolve({ duration: 19.163, sampleRate: 48000,
        length: 919824, numberOfChannels: 2,
        getChannelData: () => new Float32Array(8) });
    }
    createBufferSource() {
      const src = { buffer: null, onended: null, stopped: false,
        connect() {}, disconnect() {},
        start() { log.starts.push(src); },
        stop(t) { src.stopped = true; log.stops.push({ src, at: t }); },
        finish() { if (src.onended) src.onended(); } };
      return src;
    }
    createGain() {
      return { gain: { value: 1, setValueAtTime() {},
          cancelScheduledValues() {},
          exponentialRampToValueAtTime() {} }, connect() {} };
    }
  }
  world.ctxClass = Ctx;
  global.AudioContext = Ctx;
  delete global.webkitAudioContext;
  delete global.QuestClipPreload;
  global.fetch = () => Promise.resolve({ ok: true,
    arrayBuffer: async () => ({}) });
  for (const mod of ['counting-numbers', 'quest-songs', 'quest-audio']) {
    delete require.cache[require.resolve('./' + mod)];
  }
  global.CountingNumbers = require('./counting-numbers');
  global.QuestSongs = require('./quest-songs');
  const QuestAudio = require('./quest-audio');
  world.audio = QuestAudio.create({ isSoundOn: () => true,
    isSoundAllowed: () => true });
  world.audio.setJingleExercise('watch-exercise-1');
  world.ctx = () => world.audio.state.audioCtx;
  return world;
}

/* (a) + (e): a start on a running-but-frozen clock is
 * released within the probe bound — stopped FIRST with
 * an immediate stop, then settled — and never sounds
 * later when the context comes back to life. */
async function frozenRelease() {
  const w = freshTransport('frozen');
  const h = w.audio.playFindOutWhy();
  ok(h, 'frozen: the attempt stands');
  eq(await h.promise, true, 'frozen: the attempt resolves started');
  eq(w.audio.findOutWhySounding(), true,
    'frozen: the latch reads sounding at the start (the field shape)');
  eq(w.log.starts.length, 1, 'frozen: one source started');
  await until(() => !w.audio.findOutWhySounding(),
    'frozen: the watch releases the latched song');
  eq(w.audio.findOutWhyPlaying(), false,
    'frozen: nothing reads playing after the release');
  eq(w.audio.findOutWhyAttempt(), null,
    'frozen: no attempt stands after the release');
  eq(w.log.stops.length, 1, 'frozen: the release stops the source');
  eq(w.log.stops[0].src, w.log.starts[0],
    'frozen: the stopped source is the started one');
  eq(w.log.stops[0].at, undefined,
    'frozen: the stop is immediate (no scheduled time a resumed clock could reach)');
  eq(w.log.starts[0].stopped, true,
    'frozen: the source carries the stopped flag');
  /* The context comes back to life: nothing resurrects,
   * and the watch arms no self-retry. */
  w.ctx().mode = 'advancing';
  await tick(700);
  eq(w.audio.findOutWhySounding(), false,
    'frozen: a resumed, advancing context does not resurrect the song');
  eq(w.log.starts.length, 1, 'frozen: no self-retry start after the release');
}

/* (d): while the latch stands, the window is occupied —
 * a fresh attempt is refused, exactly as the field
 * found it. After the release, the seat's own door
 * (claim reset, then play — the Sing press's shape)
 * starts a fresh attempt: the window is no longer
 * wedged shut. */
async function occupiedThenRecoverable() {
  const w = freshTransport('frozen');
  const h = w.audio.playFindOutWhy();
  eq(await h.promise, true, 'occupied: the first attempt starts');
  eq(w.audio.playFindOutWhy(), null,
    'occupied: a second attempt is refused while the latch stands');
  await until(() => !w.audio.findOutWhySounding(),
    'occupied: the watch releases the latch');
  w.ctx().mode = 'advancing';
  w.audio.resetFindOutWhyClaim();
  const retry = w.audio.playFindOutWhy();
  ok(retry, 'occupied: a fresh attempt stands after the release');
  eq(await retry.promise, true, 'occupied: the fresh attempt starts');
  eq(w.log.starts.length, 2, 'occupied: the retry starts a new source');
  await tick(1000);
  eq(w.audio.findOutWhySounding(), true,
    'occupied: the retry sounds on the advancing clock, untouched by the watch');
  w.log.starts[1].finish();
}

/* (b): the owed retry through the layer's own door —
 * after a frozen release, a later genuine trigger on a
 * healthy context plays the song for real. */
async function owedRetrySucceeds() {
  const w = freshTransport('frozen');
  const h = w.audio.playLookAgain();
  ok(h, 'retry: the celebration attempt stands');
  eq(await h.promise, true, 'retry: the celebration attempt resolves started');
  eq(w.audio.lookAgainPlaying(), true,
    'retry: the celebration latch reads playing at the start');
  await until(() => !w.audio.lookAgainPlaying(),
    'retry: the watch releases the celebration latch');
  w.ctx().mode = 'advancing';
  w.audio.resetLookAgainClaim();
  const retry = w.audio.playLookAgain();
  ok(retry, 'retry: the seat-door retry stands');
  eq(await retry.promise, true, 'retry: the retry starts the song');
  await tick(1000);
  eq(w.audio.lookAgainPlaying(), true,
    'retry: the retried song is still playing past the probe bound');
  eq(w.log.stops.filter((s) => s.src === w.log.starts[1]).length, 0,
    'retry: the watch never stops the healthy retry');
  w.log.starts[1].finish();
  eq(w.audio.lookAgainPlaying(), false,
    'retry: the retried song still ends naturally');
}

/* (c): a song on an advancing clock is never released,
 * however long it sounds past the bound. */
async function advancingUntouched() {
  const w = freshTransport('advancing');
  const h = w.audio.playFindOutWhy();
  eq(await h.promise, true, 'advancing: the attempt starts');
  await tick(1200);
  eq(w.audio.findOutWhySounding(), true,
    'advancing: still sounding well past the probe bound');
  eq(w.log.stops.length, 0, 'advancing: the watch never stops it');
  w.log.starts[0].finish();
  eq(w.audio.findOutWhySounding(), false,
    'advancing: the natural end still settles it');
}

/* An honestly paused context at the samples is
 * re-probed, not convicted: suspended from just after
 * the start, then resumed advancing inside the horizon
 * — the song was paused, never wedged, and plays on. */
async function pausedThenResumes() {
  const w = freshTransport('advancing');
  const h = w.audio.playFindOutWhy();
  eq(await h.promise, true, 'paused: the attempt starts');
  const ctx = w.ctx();
  ctx.mode = 'frozen';
  await ctx.suspend();
  await tick(700);
  eq(w.audio.findOutWhySounding(), true,
    'paused: still latched mid-horizon (re-probing, not released)');
  ctx.mode = 'advancing';
  await ctx.resume();
  await tick(1100);
  eq(w.audio.findOutWhySounding(), true,
    'paused: the resumed song is never released');
  eq(w.log.stops.length, 0, 'paused: the watch never stops it');
  w.log.starts[0].finish();
}

/* Paused from the start and never resumed: zero
 * advancement since the start across the whole horizon
 * is the verdict — the source has rendered nothing, so
 * it is released rather than latched for the page's
 * life. */
async function pausedForeverReleases() {
  const w = freshTransport('advancing');
  const h = w.audio.playFindOutWhy();
  eq(await h.promise, true, 'paused-forever: the attempt starts');
  const ctx = w.ctx();
  ctx.mode = 'frozen';
  await ctx.suspend();
  await until(() => !w.audio.findOutWhySounding(),
    'paused-forever: the horizon verdict releases it', 5000);
  eq(w.log.starts[0].stopped, true,
    'paused-forever: the released source is stopped');
  eq(w.log.stops[0].at, undefined,
    'paused-forever: the stop is immediate');
}

/* A clock that cannot be measured never convicts: the
 * song stands until its natural end, exactly as the
 * proof watch stands down on the same shape. */
async function unmeasurableStands() {
  const w = freshTransport('unmeasurable');
  const h = w.audio.playFindOutWhy();
  eq(await h.promise, true, 'unmeasurable: the attempt starts');
  await tick(1000);
  eq(w.audio.findOutWhySounding(), true,
    'unmeasurable: still sounding past the bound — never convicted');
  eq(w.log.stops.length, 0, 'unmeasurable: the watch never stops it');
  w.log.starts[0].finish();
  eq(w.audio.findOutWhySounding(), false,
    'unmeasurable: the natural end still settles it');
}

(async () => {
  await frozenRelease();
  await occupiedThenRecoverable();
  await owedRetrySucceeds();
  await advancingUntouched();
  await pausedThenResumes();
  await pausedForeverReleases();
  await unmeasurableStands();
  if (failures) {
    console.error('song-advancement-watch: ' + failures + ' FAILURES');
    process.exit(1);
  }
  console.log('song-advancement-watch: all pins pass');
})().catch((e) => { console.error(e); process.exit(1); });
