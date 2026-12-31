'use strict';
/* Here to Stay — musical reinforcement for a subtraction move
 * that leaves only whole tens to subtract, with one or more
 * unmatched ones remaining on the larger side (Subtraction
 * Solve only).
 *
 * Coverage:
 *  - eligibility: the pure plan check exposed by the Subtraction
 *    controller (CancellationQuestAnimation.hereToStayInPlan)
 *    over real CountingPlan plans — the full example table,
 *    entering vs already-in the state, solving moves, and the
 *    pure contract on synthetic start/end plans;
 *  - wiring: genuine-move gating in cancellation-quest.js (no
 *    auto verification, no Power-lesson moves, no hidden moves,
 *    and no inverse/transfer condition of any kind), the
 *    intermediate trigger with its both-qualify priority rule,
 *    the shared-transport surface in quest-audio.js, and the
 *    absence of any Here to Stay wiring in Addition Solve,
 *    Explore, the Power of Ten lesson module and the
 *    celebration;
 *  - playback (quest-audio.js, mocked transport): once per
 *    exercise under Here to Stay's OWN claim, keyed to the
 *    exercise identity the controllers supply
 *    (setJingleExercise); independent of BOTH other songs'
 *    claims in both orders; the transport no-overlap discipline;
 *    suitable-opportunity checks (mute, parental allow, hidden
 *    page, suspended context), silent skip + unclaimed slot when
 *    the asset is unavailable, the pending-attempt cancel
 *    contract, and fade on continuation / new narration / mute;
 *  - full-page drives (strategic moves included): an ordinary
 *    strategic exercise, the both-qualify priority move and the
 *    re-entry fallback to Still Ten, a Power follow-up
 *    (transfer) round, and the guided Power of Ten lesson
 *    excluded. Inverse follow-ups are pinned at the gate and
 *    progression level only — see the note at drive (d) for why
 *    a full-page drive of one cannot run in this harness.
 * Mocked transport / jsdom establish control flow, not device
 * audio fidelity. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { seedQuest, installVirtualTime, installCanonicalAudio, sessionKey } = require('./quest-test-harness.cjs');
const { freshSession } = require('./quest-progression.js');
const PatternVictories = require('./pattern-victories.js');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

/* ================= eligibility over real plans ================= */
function bootCancellation(theme, reduced) {
  const q = theme ? `?theme=${theme}` : '';
  const dom = new JSDOM(read('cancellation-quest.html'),
    { url: `https://example.org/test/cancellation-quest.html${q}`, runScripts: 'outside-only' });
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
  seedQuest(w, { path: '/test/', quest: 'cancellation', range: { lower: 10, upper: 50 },
    active: { operation: 'cancellation', a: 30, b: 1, mode: null } });
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (['release-check.js', 'quest-clip-preload.js', 'little-treasures-registry.js',
         'little-treasures-controls.js', 'little-treasures-quest.js',
         'little-treasures-holiday.js', 'holiday-effects.js',
         'quantity-annotations.js', 'grouping.js', 'quest-grouping.js',
         'strategic-moves.js'].includes(filename)) continue;
    w.eval(read(filename));
  }
  return { w, vt, close: () => dom.window.close() };
}

async function eligibility() {
  for (const [theme, reduced] of [['cars', true], ['mermaids', false]]) {
    const t = bootCancellation(theme, reduced);
    const w = t.w;
    await flush();
    const A = w.CancellationQuestAnimation;
    ok(A && typeof A.hereToStayInPlan === 'function',
      theme + ': eligibility helper exposed');
    const eligible = A.hereToStayInPlan;
    const plan = (input) => w.CountingPlan.plan(input);
    const sub = (left, right, amount) =>
      plan({ operation: 'subtraction', left, right, amount });

    // The full example table.
    ok(eligible(sub(37, 24, 4)) === true, theme + ': 37-24 by 4 -> 33-20 (eligible)');
    ok(eligible(sub(37, 24, 14)) === true, theme + ': 37-24 by 14 -> 23-10 (eligible)');
    ok(eligible(sub(44, 41, 1)) === true, theme + ': 44-41 by 1 -> 43-40, right lands exactly on a ten (eligible)');
    ok(eligible(sub(42, 33, 3)) === true, theme + ': 42-33 by 3 -> 39-30 (eligible)');
    ok(eligible(sub(43, 25, 5)) === true, theme + ': 43-25 by 5 -> 38-20, re-entry after leaving the state (eligible)');
    ok(eligible(sub(100, 64, 4)) === true, theme + ': 100-64 by 4 -> 96-60 (eligible)');
    ok(eligible(sub(37, 24, 3)) === false, theme + ': 37-24 by 3 -> 34-21, ones remain to subtract (excluded)');
    ok(eligible(sub(37, 24, 24)) === false, theme + ': 37-24 by 24 -> 13-0, no subtraction remains (excluded)');
    ok(eligible(sub(33, 20, 10)) === false, theme + ': 33-20 by 10 -> 23-10, already in the state at move start (excluded)');
    ok(eligible(sub(37, 20, 10)) === false, theme + ': 37-20 by 10 -> 27-10, started in the state (excluded)');
    ok(eligible(sub(30, 20, 10)) === false, theme + ': 30-20 by 10 -> 20-10, no unmatched ones at the end (excluded)');
    ok(eligible(sub(33, 20, 20)) === false, theme + ': 33-20 by 20 -> 13-0, solving move (excluded)');
    ok(eligible(plan({ operation: 'addition', left: 8, right: 2, amount: 2, destSide: 'left' })) === false,
      theme + ': addition plan is not eligible');
    ok(eligible(null) === false && eligible(undefined) === false,
      theme + ': missing plan is not eligible');

    // The pure contract, independent of plan generation.
    const fake = (operation, start, end) => ({ operation, start, end });
    ok(eligible(fake('subtraction', { left: 37, right: 24 }, { left: 33, right: 20 })) === true,
      'synthetic entering plan eligible');
    ok(eligible(fake('subtraction', { left: 33, right: 20 }, { left: 23, right: 10 })) === false,
      'synthetic already-in-state plan excluded');
    ok(eligible(fake('subtraction', { left: 37, right: 24 }, { left: 34, right: 21 })) === false,
      'synthetic end state with ones remaining excluded');
    ok(eligible(fake('subtraction', { left: 30, right: 20 }, { left: 20, right: 10 })) === false,
      'synthetic end state with no unmatched ones excluded');
    ok(eligible(fake('subtraction', { left: 33, right: 20 }, { left: 13, right: 0 })) === false,
      'synthetic solving plan excluded');
    ok(eligible(fake('addition', { left: 8, right: 2 }, { left: 10, right: 0 })) === false,
      'synthetic addition plan excluded');
    ok(eligible({ operation: 'subtraction' }) === false,
      'plan missing start/end is not eligible');
    ok(eligible({ operation: 'subtraction', start: { left: 37, right: 24 } }) === false,
      'plan missing end is not eligible');
    ok(eligible({ operation: 'subtraction', end: { left: 33, right: 20 } }) === false,
      'plan missing start is not eligible');
    t.close();
  }
}

/* ================= wiring (source) ================= */
function wiring() {
  const cq = read('cancellation-quest.js');
  ok(cq.includes('hereToStayMove = !!countPlan && !auto && !powerAmount && !superHidden'),
    'genuine-move gate: no auto verification, no Power-lesson move, no hidden move');
  ok(cq.includes('hereToStayInPlan(countPlan)'),
    'eligibility read from the move CountingPlan');
  ok(cq.includes('hereToStayInPlan: hereToStayInPlan'),
    'predicate exposed for tests via CancellationQuestAnimation');
  ok(cq.includes('questAudio.warmHereToStay()'), 'eligible move warms the song during counting');
  ok(cq.includes('questAudio.playHereToStay()'), 'intermediate trigger present');
  ok(cq.includes('if (!questAudio.playHereToStay() && stillTenMove) singStillTen();'),
    'both-qualify priority: Here to Stay first, Still Ten only when Here returns no handle (via the sing wrapper, which makes the unchanged transport attempt)');
  ok(cq.includes('} else if (stillTenMove) {'),
    'Still Ten keeps its own intermediate path when Here to Stay does not qualify');
  ok(cq.split('playHereToStay()').length - 1 === 1,
    'exactly one playHereToStay call site: the intermediate branch only (no final-move or celebration path)');
  ok(cq.includes('questAudio.setJingleExercise(currentExerciseId())'),
    'controller scopes the jingles to the current exercise on every move computation');
  // The gate carries no inverse or transfer condition of any
  // kind: follow-up exercises are ordinary moves through this
  // path and are eligible.
  const gateAt = cq.indexOf('hereToStayMove =');
  const gateText = cq.slice(gateAt, cq.indexOf(';', gateAt));
  ok(!/inverse|transfer|powerFollowUp/.test(gateText),
    'the Here to Stay gate contains no inverse/transfer condition');
  const qp = read('quest-progression.js');
  ok(qp.includes("kind: 'ordinary', operation: op,") &&
     qp.includes("a: op === 'addition' ? 10 : 10 + inverseOnes, b: inverseOnes") &&
     qp.includes('inverse: follow ? 2 : 1'),
    'progression commits inverse follow-ups as ordinary exercises (the ordinary controller path carries them)');
  const qa = read('quest-audio.js');
  ok(qa.includes('setJingleExercise'), 'audio layer exposes exercise scoping');
  ok(qa.includes("HERE_TO_STAY_URL = songEntry('here-to-stay').url") &&
     require('./quest-songs').find((s) => s.key === 'here-to-stay').url === 'audio/here-to-stay.mp3',
    'shared asset path derives from the quest-songs table');
  ok(qa.includes("HERE_TO_STAY_SESSION_KEY = songEntry('here-to-stay').claim") &&
     require('./quest-songs').find((s) => s.key === 'here-to-stay').claim === 'mathachoo:here-to-stay-played:',
    'Here to Stay has its own session key, from the quest-songs table');
  ok(qa.includes("STILL_TEN_SESSION_KEY = songEntry('still-ten').claim"),
    'Still Ten session key unchanged, from the quest-songs table');
  ok(qa.includes("TEN_IN_ONE_SESSION_KEY = songEntry('ten-in-one').claim"),
    'Ten in One session key unchanged, from the quest-songs table');
  ok(qa.includes('playHereToStay:playHereToStay') && qa.includes('warmHereToStay:warmHereToStay') &&
     qa.includes('fadeHereToStay:fadeHereToStay') && qa.includes('hereToStayPlayed:hereToStayPlayed') &&
     qa.includes('hereToStayPlaying:hereToStayPlaying') && qa.includes('HERE_TO_STAY_URL:HERE_TO_STAY_URL'),
    'quest-audio exports the full Here to Stay surface');
  ok(qa.includes('hereToStayJingle.scopeExercise(id)'),
    'setJingleExercise scopes Here to Stay alongside the other jingles');
  ok(qa.includes('function fadeJingles() { fadeTenInOne(); fadeStillTen(); fadeHereToStay(); fadeLookAgain(); fadeFindOutWhy(); fadeInverseCues(); }'),
    'fadeJingles fades all five songs and the inverse sliced family (Look Again and the start song both joined the set) — the Power family is dominant and stands on no shared sweep');
  ok(fs.existsSync(path.join(__dirname, 'audio', 'here-to-stay.mp3')) &&
     fs.statSync(path.join(__dirname, 'audio', 'here-to-stay.mp3')).size > 100000,
    'asset present at audio/here-to-stay.mp3');
  const qc = read('quest-celebration.js');
  ok(!qc.includes('hereToStay') && !qc.includes('here-to-stay') && !qc.includes('playHereToStay'),
    'the celebration contains no Here to Stay handling at all — the song is intermediate-only');
  for (const f of ['addition-quest.js', 'free-play-controller.js',
                   'free-play-board.js', 'power-of-ten.js']) {
    const src = read(f);
    ok(!src.includes('hereToStay') && !src.includes('here-to-stay'),
      f + ' has no Here to Stay wiring (Addition / Explore / guided Power lesson excluded)');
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
  global.location = { pathname: '/test/cancellation-quest.html' };
  global.document = { hidden: !!opts.hidden };
  global.CountingNumbers = require('./counting-numbers');
  global.QuestSongs = require('./quest-songs');
  const log = { starts: [], stops: [], ramps: [], fetches: [] };
  class Ctx {
    constructor() {
      this.state = opts.ctxState || 'running';
      this.currentTime = 0;
      this.destination = {};
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    decodeAudioData() {
      return Promise.resolve({ duration: 7.35, sampleRate: 48000,
        length: 352800, numberOfChannels: 2, getChannelData: () => new Float32Array(8) });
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
  // Once per exercise under its OWN claim key.
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const h = w.audio.playHereToStay();
    ok(h, 'suitable opportunity returns a handle');
    ok(await h.promise === true, 'song starts');
    ok(h.started && h.durationMs === 7350, 'duration reported from the decoded asset (7.35s)');
    ok(w.log.starts.length === 1, 'exactly one source started');
    ok(w.log.fetches.filter((u) => u === 'audio/here-to-stay.mp3').length === 1,
      'fetched the shared asset path');
    ok(w.audio.hereToStayPlayed() === true, 'exercise slot claimed at start');
    ok([...storage.map.keys()].some((k) => k.includes('/test/') && k.includes('here-to-stay') && k.includes('journey:1')),
      'claim stored, scoped to the serving directory and the exercise');
    ok(w.audio.playHereToStay() === null, 'second eligible move in the same exercise refused');
    const restored = w.QuestAudio.create({ isSoundOn: () => true, isSoundAllowed: () => true });
    restored.setJingleExercise('journey:1');
    ok(restored.hereToStayPlayed() === true, 'restored instance reads the same exercise claim');
    ok(restored.playHereToStay() === null, 'restored presentation of the same exercise cannot replay it');
    restored.setJingleExercise('journey:2');
    ok(restored.hereToStayPlayed() === false, 'next exercise in the session starts unclaimed');
    const h2 = restored.playHereToStay();
    ok(h2 && await h2.promise === true, 'second exercise in the session gets the song');
    ok(restored.playHereToStay() === null, 'second exercise: second eligible move refused');
    ok(w.log.starts.length === 2, 'exactly one start per exercise across the session');
    restored.setJingleExercise('journey:1');
    ok(restored.hereToStayPlayed() === true, 'first exercise claim still reads claimed');
  }
  // No exercise identity supplied: session-wide fallback.
  {
    const w = freshAudio();
    const h = w.audio.playHereToStay();
    ok(h && await h.promise === true, 'unscoped: first attempt plays');
    ok(w.audio.playHereToStay() === null, 'unscoped: second attempt refused (session fallback)');
  }
  // Independence from BOTH other songs, order 1: Here first.
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const hh = w.audio.playHereToStay();
    ok(hh && await hh.promise === true, 'here to stay plays first');
    ok(w.audio.stillTenPlayed() === false && w.audio.tenInOnePlayed() === false,
      'both other slots untouched by here to stay');
    w.log.starts[0].onended();
    const hs = w.audio.playStillTen();
    ok(hs && await hs.promise === true, 'still ten plays later in the same exercise');
    ok(w.audio.hereToStayPlayed() === true && w.audio.stillTenPlayed() === true,
      'here and still claims made, independently');
    w.log.starts[1].onended();
    const ht = w.audio.playTenInOne();
    ok(ht && await ht.promise === true, 'ten in one plays later in the same exercise');
    ok([...storage.map.keys()].filter((k) => k.includes('played')).length === 3,
      'three distinct claim keys stored');
    w.log.starts[2].onended();
    w.audio.setJingleExercise('journey:2');
    ok(w.audio.hereToStayPlayed() === false && w.audio.stillTenPlayed() === false &&
       w.audio.tenInOnePlayed() === false,
      'next exercise: all three jingles unclaimed');
  }
  // Independence, order 2: the other songs first, Here last.
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const ht = w.audio.playTenInOne();
    ok(ht && await ht.promise === true, 'ten in one plays first');
    ok(w.audio.hereToStayPlayed() === false, 'here slot untouched by ten in one');
    w.log.starts[0].onended();
    const hs = w.audio.playStillTen();
    ok(hs && await hs.promise === true, 'still ten plays second');
    ok(w.audio.hereToStayPlayed() === false, 'here slot untouched by still ten');
    w.log.starts[1].onended();
    const hh = w.audio.playHereToStay();
    ok(hh && await hh.promise === true, 'here to stay plays later in the same exercise');
  }
  // No-overlap discipline: a second song attempted while one
  // sounds defers and never overlaps.
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const hh = w.audio.playHereToStay();
    ok(hh && await hh.promise === true, 'no-overlap case: here to stay sounding');
    const hs = w.audio.playStillTen();
    ok(hs, 'second song attempted while one sounds returns a deferred handle');
    ok(w.log.starts.length === 1, 'no overlap: second song has not started');
    w.log.starts[0].onended();
    ok(await hs.promise === true, 'second song starts once the first ends');
    ok(w.log.starts.length === 2, 'exactly one start each, never overlapping');
  }
  // Muted: silent skip, slot unclaimed; unmuting can still use it.
  {
    const w = freshAudio({ soundOn: false });
    ok(w.audio.playHereToStay() === null, 'muted: no handle');
    ok(w.log.fetches.length === 0, 'muted: no fetch');
    ok(w.audio.hereToStayPlayed() === false, 'muted: slot unclaimed');
    w.setSound(true);
    const h = w.audio.playHereToStay();
    ok(h && await h.promise === true, 'unmuted later attempt plays');
  }
  // Parental sound restriction: same discipline.
  {
    const w = freshAudio({ allowed: false });
    ok(w.audio.playHereToStay() === null, 'parentally disallowed: no handle');
    ok(w.audio.hereToStayPlayed() === false, 'disallowed: slot unclaimed');
    w.setAllowed(true);
    const h = w.audio.playHereToStay();
    ok(h && await h.promise === true, 'allowed later attempt plays');
  }
  // Hidden page: no stale queue; visible later attempt plays.
  {
    const w = freshAudio({ hidden: true });
    ok(w.audio.playHereToStay() === null, 'hidden page: no handle');
    ok(w.audio.hereToStayPlayed() === false, 'hidden: slot unclaimed');
    global.document.hidden = false;
    const h = w.audio.playHereToStay();
    ok(h && await h.promise === true, 'visible later attempt plays');
  }
  // Suspended context: the shared transport kicks ONE bounded
  // resume through the unlock machinery instead of giving up
  // instantly (the counting voices' recovery); a resumable
  // context revives and the song starts, claimed at the start.
  {
    const w = freshAudio({ ctxState: 'suspended' });
    const h = w.audio.playHereToStay();
    ok(h, 'suspended but resumable context: the attempt returns a handle');
    ok(await h.promise === true, 'the bounded resume revives the context and the song starts');
    ok(w.audio.hereToStayPlayed() === true, 'slot claimed at the actual start');
  }
  // Asset unavailable: skip silently, slot unclaimed, retry works.
  {
    const w = freshAudio({ fetch: () => Promise.reject(new Error('offline')) });
    const h = w.audio.playHereToStay();
    ok(h && await h.promise === false, 'unavailable asset resolves not-started');
    ok(w.audio.hereToStayPlayed() === false, 'failed start does not claim the exercise slot');
    ok(w.log.starts.length === 0, 'nothing sounded');
    w.setFetch((url) => Promise.resolve({ ok: true, arrayBuffer: async () => ({ url }) }));
    const h2 = w.audio.playHereToStay();
    ok(h2 && await h2.promise === true, 'recovered asset plays at the next eligible event');
    ok(w.log.starts.length === 1, 'exactly one start after recovery');
  }
  // The handle cancel contract for a PENDING attempt.
  {
    const w = freshAudio();
    w.audio.state.clipSources.push({ stop() {} });
    const h = w.audio.playHereToStay();
    ok(h, 'pending case: deferred attempt live');
    h.cancel();
    ok(await h.promise === false, 'handle cancel aborts the pending attempt');
    w.audio.state.clipSources.length = 0;
    await new Promise((r) => setTimeout(r, 200));
    ok(w.log.starts.length === 0, 'cancelled pending attempt never starts');
    ok(w.audio.hereToStayPlayed() === false, 'slot unclaimed after the pending cancel');
  }
  // Fade on continuation (beginMove) and on mute/pagehide
  // (stopSpeech), plus the handle cancel contract.
  for (const interrupt of ['beginMove', 'stopSpeech', 'cancel']) {
    const w = freshAudio();
    const h = w.audio.playHereToStay();
    ok(h && await h.promise === true, interrupt + ': song playing');
    const src = w.log.starts[0];
    if (interrupt === 'cancel') h.cancel(); else w.audio[interrupt]();
    ok(w.log.stops.some((s) => s.src === src), interrupt + ': source stopped');
    ok(w.log.ramps.some((r) => r.v < 0.01), interrupt + ': gain faded toward zero');
    ok(w.audio.hereToStayPlaying() === false, interrupt + ': no longer playing');
  }
  // New narration (playFragment entry) fades the song at once.
  {
    const w = freshAudio();
    const h = w.audio.playHereToStay();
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

/* ============ full-page drives (strategic moves) ============ */
const SONG_URL = 'audio/here-to-stay.mp3';
const STILL_URL = 'audio/still-ten.mp3';
const HERE_CLAIM = 'mathachoo:here-to-stay-played:/test/#';
const STILL_CLAIM = 'mathachoo:still-ten-played:/test/#';

function seedJourney(active, obligation) {
  const session = freshSession(false);
  session.pattern = PatternVictories.createState();
  session.dueIn = 99; session.sincePower = 99;
  session.journey = { sessionId: 'test-session', nextId: 2,
    active: Object.assign({ id: 'test-session:1', mode: 'normal',
      range: { lower: 0, upper: 100 }, choice: null, assisted: false }, active),
    obligation: obligation || null, reservation: null,
    presentation: null, reservationOperation: null };
  session.nextOrdinaryOperation = active.operation;
  session.operationRun = { operation: active.operation, count: 1 };
  return session;
}
function bootQuestPage(active, obligation, preClaims) {
  const dom = new JSDOM(read('cancellation-quest.html'),
    { url: 'https://example.org/test/cancellation-quest.html?theme=cars', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.matchMedia = () => ({ matches: true });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  const vt = installVirtualTime(w);
  const pending = [];
  installCanonicalAudio(w, pending);
  for (const id of ['left-grid', 'right-grid']) {
    Object.defineProperty(d.getElementById(id), 'clientWidth', { value: 250, configurable: true });
  }
  w.__questProfile = 'default';
  seedQuest(w, { path: '/test/', quest: 'cancellation', range: { lower: 0, upper: 100 },
    independentAnswers: true, session: seedJourney(active, obligation) });
  for (const key of preClaims || []) w.sessionStorage.setItem(key, '1');
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    /* strategic-moves.js IS included: the triggering moves in
     * these drives are strategic choices. */
    if (['release-check.js', 'quest-clip-preload.js'].includes(filename)) continue;
    w.eval(read(filename));
  }
  Object.defineProperty(d, 'hidden', { value: false });
  return { w, d, vt, pending, close: () => dom.window.close() };
}
async function drainUntil(t, heard, pred, label, cap) {
  for (let elapsed = 0; elapsed < (cap || 90000); elapsed += 50) {
    await flush();
    const u = t.pending.shift();
    if (u) { heard.push(u.text); if (u.onend) u.onend(); continue; }
    if (pred()) return;
    await t.vt.advance(50);
  }
  ok(pred(), label);
}
async function clickChoice(t, heard, k, label) {
  const btn = t.d.querySelector(`.choice-btn[data-choice-k="${k}"]`);
  ok(!!btn, label + ': choice ' + k + ' offered (offered: ' +
    [...t.d.querySelectorAll('.choice-btn')].map((b) => b.dataset.choiceK).join(',') + ')');
  btn.click();
  await drainUntil(t, heard,
    () => ['ready', 'complete'].includes(t.d.body.dataset.phase) && !t.pending.length,
    label + ': move settles');
}
function boardIs(t, left, right, label) {
  ok(t.d.querySelector('#left-num').textContent === String(left) &&
     t.d.querySelector('#right-num').textContent === String(right),
     label + ': board rests at ' + left + '-' + right + ' (saw ' +
     t.d.querySelector('#left-num').textContent + '-' +
     t.d.querySelector('#right-num').textContent + ')');
}

async function drives() {
  /* (a) Ordinary strategic 37-24: the move by 4 enters the
   * state; the song is heard exactly once, the board rests at
   * 33-20 ready (no celebration, no victory narration), the
   * claim is written under the exercise id, and later tens
   * moves produce no second song. */
  {
    const t = bootQuestPage(
      { kind: 'ordinary', operation: 'cancellation', a: 37, b: 24 }, null);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await clickChoice(t, heard, 4, 'ordinary 37-24 by 4');
    ok(heard.filter((x) => x === SONG_URL).length === 1,
      'ordinary: song heard exactly once at the entering move');
    boardIs(t, 33, 20, 'ordinary');
    ok(t.d.body.dataset.phase === 'ready', 'ordinary: phase ready after the song move (no celebration)');
    ok(t.d.querySelector('#celebrate-banner').hidden === true,
      'ordinary: celebration banner not shown');
    ok(!heard.some((x) => String(x).includes('victory-got-it')),
      'ordinary: no victory narration yet');
    ok(t.w.sessionStorage.getItem(HERE_CLAIM + 'test-session:1') === '1',
      'ordinary: claim written under the exercise id');
    await clickChoice(t, heard, 10, 'ordinary 33-20 by 10');
    boardIs(t, 23, 10, 'ordinary after tens move');
    await clickChoice(t, heard, 10, 'ordinary 23-10 by 10 (solving)');
    ok(heard.filter((x) => x === SONG_URL).length === 1,
      'ordinary: tens moves and the solving move produce no second song');
    ok(t.d.body.dataset.phase === 'complete', 'ordinary: exercise completed');
    t.close();
  }
  /* (b) Both-qualify priority + re-entry fallback, strategic
   * 52-34 -> 48-30 (a total move of 4, driven as two offered
   * 2 moves — 4 itself is not among the strategic offers at
   * 52-34, which are 1, 2, 10, 30; the second 2 move, 50-32 ->
   * 48-30, is the both-qualify entering move): Here to Stay
   * plays and Still Ten does not start and is not claimed.
   * By 8 -> 40-22 (no song). By 2 -> 38-20 decomposes AND
   * re-enters the Here state, but Here's slot is claimed, so
   * Still Ten now plays exactly once. Order: Here before Still. */
  {
    const t = bootQuestPage(
      { kind: 'ordinary', operation: 'cancellation', a: 52, b: 34 }, null);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await clickChoice(t, heard, 2, 'both-qualify 52-34 by 2 (first half)');
    boardIs(t, 50, 32, 'both-qualify first half');
    ok(!heard.includes(SONG_URL) && !heard.includes(STILL_URL),
      'both-qualify: no song on the first 2 move (50-32 is not in the state)');
    await clickChoice(t, heard, 2, 'both-qualify 50-32 by 2 (entering move)');
    boardIs(t, 48, 30, 'both-qualify');
    ok(heard.filter((x) => x === SONG_URL).length === 1,
      'both-qualify: Here to Stay plays on the shared move');
    ok(!heard.includes(STILL_URL),
      'both-qualify: Still Ten does not start on that move');
    ok(t.w.sessionStorage.getItem(STILL_CLAIM + 'test-session:1') === null,
      'both-qualify: Still Ten claim stays unwritten');
    ok(t.w.sessionStorage.getItem(HERE_CLAIM + 'test-session:1') === '1',
      'both-qualify: Here to Stay claim written');
    /* By 8 -> 40-22: this move's own plan decomposes a ten on
     * the RIGHT side (30 -> 29 establishes ten ones — verified
     * directly against CountingPlan), so it is a genuine Still
     * Ten move in its own right and Still Ten plays there, on
     * the ordinary else-if path. (An earlier draft of this
     * scenario expected no song on this move; the plan says
     * otherwise, and the existing Still Ten predicate — either
     * side — is the authority.) By 2 -> 38-20 then decomposes
     * at 40 -> 39 AND re-enters the Here state, but both slots
     * are claimed by then, so neither song plays again. */
    await clickChoice(t, heard, 8, 'both-qualify 48-30 by 8');
    boardIs(t, 40, 22, 'both-qualify after by 8');
    ok(heard.filter((x) => x === SONG_URL).length === 1,
      'by 8 -> 40-22: Here to Stay does not play again (slot claimed)');
    ok(heard.filter((x) => x === STILL_URL).length === 1,
      'by 8 -> 40-22: Still Ten plays on its own right-side decomposition');
    await clickChoice(t, heard, 2, 're-entry 40-22 by 2');
    boardIs(t, 38, 20, 're-entry');
    ok(heard.filter((x) => x === SONG_URL).length === 1,
      're-entry: Here to Stay does not play again (slot claimed)');
    ok(heard.filter((x) => x === STILL_URL).length === 1,
      'each song heard exactly once total');
    ok(heard.indexOf(SONG_URL) < heard.indexOf(STILL_URL),
      'order: Here to Stay before Still Ten');
    t.close();
  }
  /* (b2) The re-entry fallback itself, pinned directly: this
   * exercise's Here to Stay slot is already claimed (pre-seeded
   * under this exercise's identity, as an earlier entry into
   * the state in the same exercise would have claimed it), so
   * on the both-qualify entering move (52-34 -> 48-30, driven
   * as two offered 2 moves) the Here attempt returns no handle
   * and Still Ten gets its chance on that same move. */
  {
    const t = bootQuestPage(
      { kind: 'ordinary', operation: 'cancellation', a: 52, b: 34 }, null,
      [HERE_CLAIM + 'test-session:1']);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await clickChoice(t, heard, 2, 'fallback 52-34 by 2 (first half)');
    await clickChoice(t, heard, 2, 'fallback 50-32 by 2 (entering move)');
    boardIs(t, 48, 30, 'fallback');
    ok(!heard.includes(SONG_URL),
      'fallback: Here to Stay does not play (its slot was already claimed)');
    ok(heard.filter((x) => x === STILL_URL).length === 1,
      'fallback: Still Ten plays exactly once on the entering move');
    ok(t.w.sessionStorage.getItem(STILL_CLAIM + 'test-session:1') === '1',
      'fallback: Still Ten claim written by the fallback attempt');
    t.close();
  }
  /* (c) Power follow-up (transfer) round 37-24: an ordinary
   * move through the follow-up path plays the song once,
   * claimed under the transfer exercise's own identity. */
  {
    const t = bootQuestPage(
      { kind: 'transfer', operation: 'cancellation', a: 37, b: 24 },
      { kind: 'transfer', operation: 'cancellation',
        problem: { operation: 'cancellation', a: 37, b: 24 } });
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'transfer round rests ready');
    ok(t.d.querySelector('#eq-a').textContent === '37' &&
       t.d.querySelector('#eq-b').textContent === '24',
      'transfer: follow-up problem on the board');
    await clickChoice(t, heard, 4, 'transfer 37-24 by 4');
    ok(heard.filter((x) => x === SONG_URL).length === 1,
      'transfer: song plays once in a Power follow-up round');
    ok(t.w.sessionStorage.getItem(HERE_CLAIM + 'test-session:1') === '1',
      'transfer: claim made under the transfer exercise identity');
    boardIs(t, 33, 20, 'transfer');
    t.close();
  }
  /* (d) Inverse follow-up exercises — pinned at the gate and
   * progression level, NOT by a full-page drive, after a real
   * attempt: seeding an inverse: 2 exercise at 37-24 and
   * clicking the entering move throws inside the harness in
   * inverse-quest.js's trail beat() (its routes are built for
   * the pair's drawn ones part — totals 12–19 — and indexed
   * from beat.after.left, so a 37-24 beat destructures an
   * undefined route). A scheduled inverse pair's right side is
   * its ones part (2–9), which can never hold a whole ten, so
   * no inverse exercise the game itself schedules can meet the
   * trigger anyway. What can be pinned is inclusion: the gate
   * carries no inverse condition (asserted in wiring()), and
   * the progression commits inverse follow-ups as ordinary
   * exercises through the same controller path (asserted in
   * wiring() against quest-progression.js). */
  /* (e) The guided Power of Ten lesson itself (31-3): the
   * lesson drives its bridging move with Power moves and
   * celebrates powerQuiet. No song is fetched, started or
   * claimed at any point. */
  {
    const t = bootQuestPage(
      { kind: 'power', operation: 'cancellation', a: 31, b: 3 },
      { kind: 'power', operation: 'cancellation',
        problem: { operation: 'cancellation', a: 31, b: 3 } });
    const heard = [];
    const fetches = [];
    const pageFetch = t.w.fetch;
    t.w.fetch = (url) => { fetches.push(String(url)); return pageFetch(url); };
    const panel = () => t.d.querySelector('.power-ten');
    await drainUntil(t, heard,
      () => panel() && !panel().hidden && panel().dataset.beat === 'question1',
      'guided lesson reaches its first question');
    ok(t.d.body.classList.contains('power-ten-playing'), 'the guided lesson is live');
    const pick = (v) => {
      const b = Array.from(t.d.querySelectorAll('.power-ten-choices button'))
        .find((n) => n.dataset.value === String(v));
      ok(!!b, 'lesson offers the answer ' + v);
      b.click();
    };
    pick(1);
    await drainUntil(t, heard, () => panel().dataset.beat === 'question2',
      'guided lesson reaches its second question');
    pick(2);
    await drainUntil(t, heard,
      () => panel().classList.contains('power-ten-complete'),
      'guided lesson completes');
    ok(!heard.includes(SONG_URL), 'guided Power of Ten lesson: the song never sounds');
    ok(!fetches.some((u) => u.includes('here-to-stay')),
      'guided Power of Ten lesson: the song is never fetched');
    const claimKeys = [];
    for (let i = 0; i < t.w.sessionStorage.length; i++) {
      const k = t.w.sessionStorage.key(i);
      if (k && k.indexOf('mathachoo:here-to-stay-played:') === 0) claimKeys.push(k);
    }
    ok(claimKeys.length === 0, 'guided lesson: no Here to Stay claim written');
    t.close();
  }
}

(async () => {
  await eligibility();
  wiring();
  await playback();
  await drives();
  console.log('Here to Stay passed: ' + checks + ' checks — eligibility table ' +
    '(both themes, reduced + animated boots, plus the synthetic contract), ' +
    'genuine-move wiring with the both-qualify priority rule, ' +
    'once-per-exercise playback independent of both other songs, ' +
    'interruption/conflict/lifecycle rules, and strategic full-page drives ' +
    '(ordinary, both-qualify + re-entry fallback, Power follow-up, ' +
    'guided Power lesson excluded; inverse follow-ups pinned at the ' +
    'gate/progression level — see drive (d) note).');
})().catch((e) => { console.error(e); process.exitCode = 1; });
