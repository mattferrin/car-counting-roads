'use strict';
/* Ten in One — musical reinforcement for a genuine composition
 * of ten ones landing exactly on a multiple of ten (Addition
 * Solve only).
 *
 * Coverage:
 *  - eligibility: the pure plan check exposed by the Addition
 *    controller (AdditionQuestFlight.tenInOneComposeInPlan) over
 *    real CountingPlan plans — the full example table, crossing
 *    without landing, intact tens, compose-100, decomposition /
 *    subtraction, and both destination sides;
 *  - wiring: genuine-move gating in addition-quest.js (no auto
 *    verification, no Power-lesson moves, no hidden moves), the
 *    intermediate trigger and the final-move flag, and the
 *    absence of any Ten in One wiring in Explore, Subtraction
 *    Solve and the Power of Ten lesson module;
 *  - playback (quest-audio.js, mocked transport): once per
 *    exercise — the claim is keyed to the exercise identity
 *    the controllers supply (setJingleExercise), so two
 *    exercises in one session each play once, a second
 *    eligible move in the same exercise does not, and a
 *    restored presentation of the same exercise (a new
 *    QuestAudio instance scoped to the same identity) keeps
 *    the claim it already made; suitable-opportunity checks
 *    (mute, parental allow, hidden page, suspended context,
 *    speech busy), silent skip + unclaimed slot when the
 *    asset is unavailable, no stale queue after an
 *    interrupted load, fade on continuation / new narration /
 *    mute (stopSpeech / beginMove / playFragment entry), and
 *    the celebration cancel contract;
 *  - final-move substitution (quest-celebration.js in JSDOM):
 *    ordinary wins in both themes and reduced motion use the
 *    song instead of the motif; Super, Power and pattern
 *    celebrations keep their own music; a song that cannot
 *    start falls back to the ordinary motif; and proceeding
 *    (the celebration controller's cancel) cancels the song
 *    whether it is sounding or only pending — the click-past
 *    contract.
 * Mocked transport / jsdom establish control flow, not device
 * audio fidelity. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

/* ================= eligibility over real plans ================= */
function bootAddition(theme, reduced) {
  const q = theme ? `?theme=${theme}` : '';
  const dom = new JSDOM(read('addition-quest.html'),
    { url: `https://example.org/test/addition-quest.html${q}`, runScripts: 'outside-only' });
  const w = dom.window;
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.matchMedia = () => ({ matches: reduced });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  const vt = installVirtualTime(w);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => {}, speak: () => {} };
  for (const id of ['left-grid', 'right-grid']) {
    Object.defineProperty(w.document.getElementById(id), 'clientWidth', { value: 250, configurable: true });
  }
  w.__questProfile = 'default';
  seedQuest(w, { path: '/test/', quest: 'addition', range: { lower: 10, upper: 50 },
    active: { operation: 'addition', a: 27, b: 3, mode: null } });
  for (const name of ['profiles.js', 'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', 'addition-layout.js', 'theme-switch.js', 'prediction-engine.js', 'addition-moves.js', 'quest-geometry.js', 'pattern-victories.js', 'quest-progression.js', 'power-of-ten.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', 'quest-audio.js', 'road-motion.js', 'road-transit.js', 'addition-quest.js']) {
    w.eval(read(name));
  }
  return { w, vt, close: () => dom.window.close() };
}

async function eligibility() {
  for (const [theme, reduced] of [['cars', true], ['mermaids', false]]) {
    const t = bootAddition(theme, reduced);
    const w = t.w;
    await flush();
    const F = w.AdditionQuestFlight;
    ok(F && typeof F.tenInOneComposeInPlan === 'function',
      theme + ': eligibility helper exposed');
    const eligible = F.tenInOneComposeInPlan;
    const plan = (input) => w.CountingPlan.plan(input);
    const add = (left, right, amount, destSide) =>
      plan({ operation: 'addition', left, right, amount, destSide });

    // The user's example table.
    ok(eligible(add(8, 2, 2, 'left'), 'left') === true, theme + ': 8 -> 10 (+2) eligible');
    ok(eligible(add(27, 3, 3, 'left'), 'left') === true, theme + ': 27 -> 30 (+3) eligible');
    ok(eligible(add(98, 2, 2, 'left'), 'left') === true, theme + ': 98 -> 100 (+2) eligible');
    ok(eligible(add(8, 5, 5, 'left'), 'left') === false, theme + ': 8 -> 13 (+5) crossing without landing excluded');
    ok(eligible(add(20, 10, 10, 'left'), 'left') === false, theme + ': 20 -> 30 (+10) intact ten excluded');
    ok(eligible(plan({ operation: 'subtraction', left: 12, right: 12, amount: 2 }), 'left') === false,
      theme + ': 12 -> 10 (-2) subtraction/decomposition excluded');

    // Boundary classes around the table.
    ok(eligible(add(95, 5, 5, 'left'), 'left') === true,
      theme + ': 95 -> 100 by ones composes a ten (eligible)');
    ok(eligible(add(90, 10, 10, 'left'), 'left') === false,
      theme + ': 90 -> 100 by an intact ten is compose-100 only (excluded)');
    ok(eligible(add(40, 60, 60, 'left'), 'left') === false,
      theme + ': 40 -> 100 by tens is compose-100 only (excluded)');
    ok(eligible(add(2, 8, 2, 'right'), 'right') === true,
      theme + ': destination on the right side eligible');
    ok(eligible(add(8, 12, 12, 'left'), 'left') === true,
      theme + ': mixed 8 -> 20 move landing on a multiple of ten eligible');
    ok(eligible(add(8, 3, 3, 'left'), 'left') === false,
      theme + ': 8 -> 11 no composition, excluded');
    ok(eligible(add(28, 5, 5, 'left'), 'left') === false,
      theme + ': 28 -> 33 crosses no landing, excluded');
    ok(eligible(plan({ operation: 'subtraction', left: 30, right: 30, amount: 10 }), 'right') === false,
      theme + ': subtraction decompose excluded');

    // The pure contract, independent of plan generation.
    const fake = (end, grouping) => ({ operation: 'addition',
      end: { left: end, right: 0 }, beats: [{ grouping }] });
    ok(eligible(fake(30, [{ type: 'compose', size: 10, side: 'left' }]), 'left') === true,
      'compose size 10 + final multiple of ten');
    ok(eligible(fake(30, [{ type: 'compose', size: 100, side: 'left' }]), 'left') === false,
      'compose size 100 is not eligible');
    ok(eligible(fake(30, [{ type: 'decompose', size: 10, side: 'left' }]), 'left') === false,
      'decompose is not eligible');
    ok(eligible(fake(30, [{ type: 'compose', size: 10, side: 'right' }]), 'left') === false,
      'composition on the non-destination side is not eligible');
    ok(eligible(fake(33, [{ type: 'compose', size: 10, side: 'left' }]), 'left') === false,
      'final quantity not a multiple of ten is not eligible');
    ok(eligible(null, 'left') === false && eligible(undefined, 'left') === false,
      'missing plan is not eligible');
    t.close();
  }
}

/* ================= wiring (source) ================= */
function wiring() {
  const aq = read('addition-quest.js');
  ok(aq.includes('tenInOneMove = !!countPlan && !auto && !powerAmount && !superHidden'),
    'genuine-move gate: no auto verification, no Power-lesson move, no hidden move');
  ok(aq.includes('tenInOneComposeInPlan(countPlan, dstSide)'),
    'eligibility read from the move CountingPlan');
  ok(aq.includes('questAudio.warmTenInOne()'), 'eligible move warms the song during counting');
  ok(aq.includes('questAudio.playTenInOne()'), 'intermediate trigger present');
  ok(aq.includes('questAudio.setJingleExercise(currentExerciseId())'),
    'controller scopes the jingles to the current exercise on every move computation');
  ok(aq.includes('function currentExerciseId()') &&
     aq.includes('journey.active') && aq.includes('active.id'),
    'exercise identity read from the progression journey active exercise');
  ok(aq.includes('tenInOneFinal = tenInOneMove'), 'final move records eligibility for the celebration');
  ok(aq.includes("tenInOne: tenInOneFinal && winKind === 'ordinary' && !powerQuiet"),
    'substitution requested only for ordinary wins');
  ok(aq.includes('playTenInOne: function () { return questAudio.playTenInOne(); }'),
    'celebration controller receives the shared playback hook');
  const qa = read('quest-audio.js');
  ok(qa.includes('setJingleExercise'), 'audio layer exposes exercise scoping');
  ok(qa.includes("TEN_IN_ONE_URL = 'audio/ten-in-one-smooth.mp3'"), 'shared asset path in quest-audio');
  ok(fs.existsSync(path.join(__dirname, 'audio', 'ten-in-one-smooth.mp3')) &&
     fs.statSync(path.join(__dirname, 'audio', 'ten-in-one-smooth.mp3')).size > 100000,
    'asset present at audio/ten-in-one-smooth.mp3');
  const qc = read('quest-celebration.js');
  ok(qc.includes("opts.tenInOne") && qc.includes("opts.kind === 'ordinary'"),
    'celebration substitutes only for ordinary wins');
  for (const f of ['cancellation-quest.js', 'free-play-controller.js',
                   'free-play-board.js', 'power-of-ten.js']) {
    const src = read(f);
    ok(!src.includes('tenInOne') && !src.includes('ten-in-one'),
      f + ' has no Ten in One wiring (Explore / subtraction / guided Power lesson excluded)');
  }
}

/* ================= playback (mocked transport) ================= */
function makeStorage() {
  const map = new Map();
  return { map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k) };
}
let storage;
function freshAudio(opts) {
  opts = opts || {};
  storage = makeStorage();
  global.sessionStorage = storage;
  global.location = { pathname: '/test/addition-quest.html' };
  global.document = { hidden: !!opts.hidden };
  global.CountingNumbers = require('./counting-numbers');
  const log = { starts: [], stops: [], ramps: [], fetches: [] };
  class Ctx {
    constructor() {
      this.state = opts.ctxState || 'running';
      this.currentTime = 0;
      this.destination = {};
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    decodeAudioData() {
      return Promise.resolve({ duration: 6.86, sampleRate: 48000,
        length: 329280, numberOfChannels: 2, getChannelData: () => new Float32Array(8) });
    }
    createBufferSource() {
      const src = { buffer: null, onended: null,
        connect() {}, disconnect() {},
        start() { log.starts.push(src); },
        stop(t) { log.stops.push({ src, at: t }); } };
      return src;
    }
    createGain() {
      const g = { gain: { value: 1,
          setValueAtTime() {},
          cancelScheduledValues() {},
          exponentialRampToValueAtTime(v, t) { log.ramps.push({ v, t }); } },
        connect() {} };
      return g;
    }
  }
  global.AudioContext = Ctx;
  delete global.webkitAudioContext;
  delete global.QuestClipPreload;
  let fetchImpl = opts.fetch || ((url) => Promise.resolve(
    { ok: true, arrayBuffer: async () => ({ url }) }));
  global.fetch = (url, init) => { log.fetches.push(url); return fetchImpl(url, init); };
  delete require.cache[require.resolve('./quest-audio')];
  const QuestAudio = require('./quest-audio');
  let soundOn = opts.soundOn !== false;
  let allowed = opts.allowed !== false;
  const audio = QuestAudio.create({
    isSoundOn: () => soundOn,
    isSoundAllowed: () => allowed
  });
  return { audio, log, QuestAudio,
    setFetch(fn) { fetchImpl = fn; },
    setSound(v) { soundOn = v; },
    setAllowed(v) { allowed = v; } };
}

async function playback() {
  // Once per exercise (owner's direction, superseding the
  // original once-per-session rule): two eligible attempts
  // inside one exercise produce exactly one start; the claim
  // is keyed to the exercise identity, so a restored
  // presentation of the SAME exercise (a new QuestAudio
  // instance scoped to the same identity, as after a reload)
  // keeps the claim, while the next exercise in the same
  // session starts unclaimed and plays again.
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const h = w.audio.playTenInOne();
    ok(h, 'suitable opportunity returns a handle');
    ok(await h.promise === true, 'song starts');
    ok(h.started && h.durationMs === 6860, 'duration reported from the decoded asset');
    ok(w.log.starts.length === 1, 'exactly one source started');
    ok(w.log.fetches.filter((u) => u === 'audio/ten-in-one-smooth.mp3').length === 1,
      'fetched the shared asset path');
    ok(w.audio.tenInOnePlayed() === true, 'exercise slot claimed at start');
    ok([...storage.map.keys()].some((k) => k.includes('/test/') && k.includes('ten-in-one') && k.includes('journey:1')),
      'claim stored, scoped to the serving directory and the exercise');
    ok(w.audio.playTenInOne() === null, 'second eligible move in the same exercise refused');
    const restored = w.QuestAudio.create({ isSoundOn: () => true, isSoundAllowed: () => true });
    restored.setJingleExercise('journey:1');
    ok(restored.tenInOnePlayed() === true, 'restored instance reads the same exercise claim');
    ok(restored.playTenInOne() === null, 'restored presentation of the same exercise cannot replay it');
    restored.setJingleExercise('journey:2');
    ok(restored.tenInOnePlayed() === false, 'next exercise in the session starts unclaimed');
    const h2 = restored.playTenInOne();
    ok(h2 && await h2.promise === true, 'second exercise in the session gets the song');
    ok(restored.playTenInOne() === null, 'second exercise: second eligible move refused');
    ok(w.log.starts.length === 2, 'exactly one start per exercise across the session');
    restored.setJingleExercise('journey:1');
    ok(restored.tenInOnePlayed() === true, 'first exercise claim still reads claimed');
  }
  // No exercise identity supplied (a page that never scopes):
  // the claim falls back to the serving directory alone —
  // once per session at most, never more often.
  {
    const w = freshAudio();
    const h = w.audio.playTenInOne();
    ok(h && await h.promise === true, 'unscoped: first attempt plays');
    ok(w.audio.playTenInOne() === null, 'unscoped: second attempt refused (session fallback)');
  }
  // Muted: silent skip, slot unclaimed; unmuting can still use it.
  {
    const w = freshAudio({ soundOn: false });
    ok(w.audio.playTenInOne() === null, 'muted: no handle');
    ok(w.log.fetches.length === 0, 'muted: no fetch');
    w.setSound(true);
    const h = w.audio.playTenInOne();
    ok(h && await h.promise === true, 'unmuted later attempt plays');
  }
  // Parental sound restriction: same discipline.
  {
    const w = freshAudio({ allowed: false });
    ok(w.audio.playTenInOne() === null, 'parentally disallowed: no handle');
    w.setAllowed(true);
    const h = w.audio.playTenInOne();
    ok(h && await h.promise === true, 'allowed later attempt plays');
  }
  // Hidden page: no stale queue; visible later attempt plays.
  {
    const w = freshAudio({ hidden: true });
    ok(w.audio.playTenInOne() === null, 'hidden page: no handle');
    global.document.hidden = false;
    const h = w.audio.playTenInOne();
    ok(h && await h.promise === true, 'visible later attempt plays');
  }
  // Suspended context: skip silently, do not queue.
  {
    const w = freshAudio({ ctxState: 'suspended' });
    ok(w.audio.playTenInOne() === null, 'suspended context: no handle');
    w.audio.ensureAudioCtx().state = 'running';
    const h = w.audio.playTenInOne();
    ok(h && await h.promise === true, 'running later attempt plays');
  }
  // Speech sounding at the trigger instant: never overlap, and
  // the trigger is not dropped — the attempt stays live within
  // its bounded window and starts when the sound drains. (The
  // device-reported drop: 14 + 42, the +4 move landing 46 -> 50
  // as the first eligible landing of the session produced no
  // song, because a single-shot play() refused the instant and
  // nothing ever retried.)
  {
    const w = freshAudio();
    w.audio.state.cancelPlayback = () => {};
    const h = w.audio.playTenInOne();
    ok(h, 'speech in flight: a live deferred handle, not a drop');
    ok(w.log.starts.length === 0, 'nothing starts over speech');
    w.audio.state.cancelPlayback = null;
    w.audio.state.clipSources.push({ stop() {} });
    await sleep(250);
    ok(w.log.starts.length === 0, 'still nothing while a clip sounds');
    w.audio.state.clipSources.length = 0; // the counting tail drains
    ok(await h.promise === true, 'song starts once the speech drains');
    ok(w.log.starts.length === 1, 'exactly one start after the drain');
    ok(w.audio.tenInOnePlayed() === true, 'slot claimed at the deferred start');
  }
  // Deferred attempt aborted by new narration (playFragment
  // entry fades the jingles): never starts, slot unclaimed.
  {
    const w = freshAudio();
    w.audio.state.clipSources.push({ stop() {} });
    const h = w.audio.playTenInOne();
    ok(h, 'narration case: deferred attempt live');
    // The narration's own loads fail here, so the fragment never
    // starts a source of its own: any later start could only be
    // the aborted jingle (the song's fetch already happened).
    w.setFetch(() => Promise.reject(new Error('offline')));
    const p = w.audio.playFragment(
      { kind: 'boy', countSide: 'left', noSpeechFallback: true },
      'victory-got-it', w.audio.state.speechToken);
    ok(await h.promise === false, 'new narration aborts the deferred attempt');
    w.audio.state.clipSources.length = 0;
    await sleep(200);
    ok(w.log.starts.length === 0, 'aborted attempt never starts after the drain');
    ok(w.audio.tenInOnePlayed() === false, 'slot unclaimed after the narration abort');
    await p.catch(() => {});
    ok(w.log.starts.length === 0, 'no source ever started in the narration case');
  }
  // Deferred attempt aborted when speech is stopped (mute,
  // pagehide, next move all reach the jingles through here).
  {
    const w = freshAudio();
    w.audio.state.clipSources.push({ stop() {} });
    const h = w.audio.playTenInOne();
    ok(h, 'stopSpeech case: deferred attempt live');
    w.audio.stopSpeech();
    ok(await h.promise === false, 'stopSpeech aborts the deferred attempt');
    ok(w.audio.tenInOnePlayed() === false, 'slot unclaimed after the stopSpeech abort');
  }
  // The celebration cancel contract for a PENDING attempt:
  // cancel() on the handle (what the celebration controller's
  // cancelAudio reaches when the player proceeds) aborts the
  // deferred attempt outright — it never starts after the
  // drain, and the exercise slot stays unclaimed.
  {
    const w = freshAudio();
    w.audio.state.clipSources.push({ stop() {} });
    const h = w.audio.playTenInOne();
    ok(h, 'pending case: deferred attempt live');
    h.cancel();
    ok(await h.promise === false, 'handle cancel aborts the pending attempt');
    w.audio.state.clipSources.length = 0;
    await sleep(200);
    ok(w.log.starts.length === 0, 'cancelled pending attempt never starts');
    ok(w.audio.tenInOnePlayed() === false, 'slot unclaimed after the pending cancel');
  }
  // Speech that never drains: the bounded window lapses and the
  // attempt aborts silently — no stale reinforcement, and the
  // slot survives for a later eligible move.
  {
    const w = freshAudio();
    w.audio.state.clipSources.push({ stop() {} });
    const h = w.audio.playTenInOne();
    ok(h, 'lapse case: deferred attempt live');
    ok(await h.promise === false, 'undrained speech: window lapses, no start');
    ok(w.log.starts.length === 0, 'nothing sounded');
    ok(w.audio.tenInOnePlayed() === false, 'slot unclaimed after the lapse');
    w.audio.state.clipSources.length = 0;
    const h2 = w.audio.playTenInOne();
    ok(h2 && await h2.promise === true, 'a later eligible move can still use the slot');
  }
  // Asset unavailable: skip silently, slot unclaimed, retry works.
  {
    const w = freshAudio({ fetch: () => Promise.reject(new Error('offline')) });
    const h = w.audio.playTenInOne();
    ok(h && await h.promise === false, 'unavailable asset resolves not-started');
    ok(w.audio.tenInOnePlayed() === false, 'failed start does not claim the exercise slot');
    ok(w.log.starts.length === 0, 'nothing sounded');
    w.setFetch((url) => Promise.resolve({ ok: true, arrayBuffer: async () => ({ url }) }));
    const h2 = w.audio.playTenInOne();
    ok(h2 && await h2.promise === true, 'recovered asset plays at the next eligible event');
    ok(w.log.starts.length === 1, 'exactly one start after recovery');
  }
  // No stale queue: continuation during the load aborts the start
  // and leaves the slot for a later eligible move.
  {
    let releaseFetch;
    const w = freshAudio({ fetch: (url) => new Promise((res) => {
      releaseFetch = () => res({ ok: true, arrayBuffer: async () => ({ url }) });
    }) });
    const h = w.audio.playTenInOne();
    ok(h, 'loading attempt returns a handle');
    ok(w.audio.playTenInOne() === null, 'concurrent attempt refused while loading');
    w.audio.stopSpeech(); // the child moves on before the song lands
    releaseFetch();
    ok(await h.promise === false, 'superseded load never starts');
    ok(w.log.starts.length === 0, 'no stale playback');
    ok(w.audio.tenInOnePlayed() === false, 'aborted attempt leaves the slot unclaimed');
    const h2 = w.audio.playTenInOne();
    ok(h2 && await h2.promise === true, 'later eligible move still gets the song');
  }
  // Fade on continuation (beginMove) and on mute/pagehide
  // (stopSpeech), plus the celebration cancel contract.
  for (const interrupt of ['beginMove', 'stopSpeech', 'cancel']) {
    const w = freshAudio();
    const h = w.audio.playTenInOne();
    ok(h && await h.promise === true, interrupt + ': song playing');
    const src = w.log.starts[0];
    if (interrupt === 'cancel') h.cancel(); else w.audio[interrupt]();
    ok(w.log.stops.some((s) => s.src === src), interrupt + ': source stopped');
    ok(w.log.ramps.some((r) => r.v < 0.01), interrupt + ': gain faded toward zero');
    ok(w.audio.tenInOnePlaying() === false, interrupt + ': no longer playing');
  }
  // New narration (playFragment entry) fades the song at once.
  {
    const w = freshAudio();
    const h = w.audio.playTenInOne();
    ok(h && await h.promise === true, 'narration case: song playing');
    const src = w.log.starts[0];
    const p = w.audio.playFragment(
      { kind: 'boy', countSide: 'left', noSpeechFallback: true },
      'victory-got-it', w.audio.state.speechToken);
    ok(w.log.stops.some((s) => s.src === src),
      'new narration fades the song synchronously at fragment entry');
    await p.catch(() => {});
  }
}

/* ================= final-move substitution ================= */
function fakeCtx() {
  const made = [];
  return { state: 'running', currentTime: 10, destination: {}, made,
    createOscillator() {
      const o = { type: '', frequency: { setValueAtTime() {} },
        started: null, stopped: null,
        connect() {}, start(t) { o.started = t; }, stop(t) { o.stopped = t; } };
      made.push(o); return o;
    },
    createGain() {
      return { gain: { value: 0.5, setValueAtTime() {},
        exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
        connect() {} };
    },
    resume() { this.state = 'running'; return Promise.resolve(); } };
}
async function celebrationCase(opts, label) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="celebrate-banner"></div>' +
    '<svg><symbol id="car-gold" viewBox="0 0 44 26"></symbol>' +
    '<symbol id="mermaid-teal" viewBox="0 0 460 266"></symbol></svg></body>',
    { url: 'https://example.test/test/addition-quest.html', runScripts: 'outside-only' });
  const w = dom.window, d = w.document;
  const vt = installVirtualTime(w);
  const vsleep = async (ms) => {
    for (let left = ms; left > 0; left -= 50) await vt.advance(Math.min(50, left));
  };
  w.eval(read('little-treasures.js'));
  w.eval(read('quest-celebration.js'));
  const QC = w.QuestCelebration;
  const ctx = fakeCtx();
  let tenCalls = 0;
  const controller = QC.createController({
    banner: d.getElementById('celebrate-banner'),
    soundOn: () => true,
    audioContext: () => ctx,
    reducedMotion: () => !!opts.reduced,
    playTenInOne: () => {
      tenCalls++;
      if (opts.ten === 'null') return null;
      return { promise: Promise.resolve(opts.ten !== 'fail'),
        durationMs: 6860, cancel() {}, fade() {} };
    },
    seed: 42
  });
  controller.present(Object.assign(
    { kind: 'ordinary', theme: 'cars', ready: Promise.resolve() }, opts.present || {}));
  await vsleep(600);
  const stage = d.querySelector('.qc-stage');
  ok(stage && stage.classList.contains('qc-playing'), label + ': stage performs');
  ok(tenCalls === (opts.expectTenCall ? 1 : 0),
    label + ': Ten in One hook ' + (opts.expectTenCall ? 'used exactly once' : 'not used'));
  if (opts.expectMotif) {
    ok(ctx.made.length >= 8, label + ': own victory music scheduled');
  } else {
    ok(ctx.made.length === 0, label + ': ordinary motif substituted (no motif notes)');
  }
  controller.cancel();
  w.close();
}
/* Proceeding past a final-move song: when the player moves on
 * (Next / continuation), the controller reaches the celebration
 * controller's cancel(), whose clearStage -> cancelAudio
 * cancels every audio handle — including the jingle's, whether
 * the song is already sounding or only pending (deferred). */
async function clickPastCase(mode, label) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="celebrate-banner"></div>' +
    '<svg><symbol id="car-gold" viewBox="0 0 44 26"></symbol>' +
    '<symbol id="mermaid-teal" viewBox="0 0 460 266"></symbol></svg></body>',
    { url: 'https://example.test/test/addition-quest.html', runScripts: 'outside-only' });
  const w = dom.window, d = w.document;
  const vt = installVirtualTime(w);
  const vsleep = async (ms) => {
    for (let left = ms; left > 0; left -= 50) await vt.advance(Math.min(50, left));
  };
  w.eval(read('little-treasures.js'));
  w.eval(read('quest-celebration.js'));
  const QC = w.QuestCelebration;
  const ctx = fakeCtx();
  let tenCalls = 0;
  const handle = { durationMs: 6860, cancelled: false,
    promise: mode === 'pending' ? new Promise(() => {})
      : Promise.resolve(true),
    cancel() { this.cancelled = true; }, fade() {} };
  const controller = QC.createController({
    banner: d.getElementById('celebrate-banner'),
    soundOn: () => true,
    audioContext: () => ctx,
    reducedMotion: () => false,
    playTenInOne: () => { tenCalls++; return handle; },
    seed: 42
  });
  controller.present({ kind: 'ordinary', theme: 'cars',
    ready: Promise.resolve(), tenInOne: true });
  await vsleep(600);
  ok(tenCalls === 1, label + ': jingle hook used for the final move');
  controller.cancel(); // the player proceeds: Next / continuation
  ok(handle.cancelled === true,
    label + ': proceeding cancels the ' + mode + ' jingle');
  w.close();
}
async function clickPast() {
  await clickPastCase('playing', 'final-move click-past (song sounding)');
  await clickPastCase('pending', 'final-move click-past (song pending)');
}
async function substitution() {
  await celebrationCase({ present: { tenInOne: true, theme: 'cars' }, ten: 'ok', expectTenCall: true, expectMotif: false },
    'ordinary cars final');
  await celebrationCase({ present: { tenInOne: true, theme: 'mermaids' }, ten: 'ok', expectTenCall: true, expectMotif: false },
    'ordinary mermaids final');
  await celebrationCase({ present: { tenInOne: true, theme: 'cars' }, ten: 'ok', expectTenCall: true, expectMotif: false, reduced: true },
    'ordinary reduced-motion final');
  await celebrationCase({ present: { tenInOne: true, kind: 'super' }, ten: 'ok', expectTenCall: false, expectMotif: true },
    'Super final keeps its music');
  await celebrationCase({ present: { tenInOne: true, kind: 'power' }, ten: 'ok', expectTenCall: false, expectMotif: true },
    'Power final keeps its music');
  await celebrationCase({ present: { tenInOne: true,
      achievement: { stamp: 'regroup', discovery: { core: ['star', 'regroup'] } } },
    ten: 'ok', expectTenCall: false, expectMotif: true }, 'pattern discovery keeps its music');
  await celebrationCase({ present: { tenInOne: true }, ten: 'null', expectTenCall: true, expectMotif: true },
    'song unavailable: motif remains');
  await celebrationCase({ present: { tenInOne: true }, ten: 'fail', expectTenCall: true, expectMotif: true },
    'song fails to start: motif falls back');
  await celebrationCase({ present: { tenInOne: false }, ten: 'ok', expectTenCall: false, expectMotif: true },
    'ordinary win without a composed ten: motif remains');
}

(async () => {
  await eligibility();
  wiring();
  await playback();
  await substitution();
  await clickPast();
  console.log('Ten in One passed: ' + checks + ' checks — eligibility table ' +
    '(both themes, reduced + animated boots), genuine-move wiring, ' +
    'once-per-exercise playback, interruption/conflict/lifecycle rules, ' +
    'and final-move substitution with special celebrations preserved.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
