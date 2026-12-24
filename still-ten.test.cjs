'use strict';
/* Still Ten — musical reinforcement for a genuine decomposition
 * of one ten into ten ones (Subtraction Solve only), the exact
 * inverse of Ten in One (ten-in-one.test.cjs).
 *
 * Coverage:
 *  - eligibility: the pure plan check exposed by the Subtraction
 *    controller (CancellationQuestAnimation
 *    .stillTenDecomposeInPlan) over real CountingPlan plans —
 *    the full example table, intact tens, decompose-100, landing
 *    on a ten, and composition / addition;
 *  - wiring: genuine-move gating in cancellation-quest.js (no
 *    auto verification, no Power-lesson moves, no hidden moves),
 *    the intermediate trigger and the final-move flag, the
 *    shared-transport surface in quest-audio.js, and the absence
 *    of any Still Ten wiring in Addition Solve, Explore and the
 *    Power of Ten lesson module;
 *  - playback (quest-audio.js, mocked transport): once per
 *    exercise under Still Ten's OWN claim, keyed to the
 *    exercise identity the controllers supply
 *    (setJingleExercise) — two exercises in one session each
 *    play once, a second eligible move in the same exercise
 *    does not, and a restored presentation of the same
 *    exercise keeps the claim it already made; independent of
 *    the Ten in One claim in both orders and across exercises;
 *    the two songs never overlap; suitable-opportunity checks
 *    (mute, parental allow, hidden page, suspended context,
 *    speech busy), silent skip + unclaimed slot when the
 *    asset is unavailable, no stale queue after an interrupted
 *    load, fade on continuation / new narration / mute
 *    (stopSpeech / beginMove / playFragment entry), and the
 *    celebration cancel contract;
 *  - final-move delivery (quest-celebration.js in JSDOM): the
 *    song is its own moment, never a substitute — on a final
 *    move it plays first, over the finished board, while the
 *    celebration stage stays waiting (no qc-playing, no
 *    dance, no celebration music scheduled); when the song
 *    ends the whole celebration performance begins intact —
 *    reveal, dance and motif together — uniformly for
 *    ordinary, Super, Power, transfer (Power follow-up) and
 *    pattern celebrations in both themes and reduced motion;
 *    a song that cannot start leaves the celebration exactly
 *    where it was, with no added delay; the Ten in One route
 *    through the same generalized code delivers the same way;
 *    and proceeding (the celebration controller's cancel)
 *    during the song cancels the song whether it is sounding
 *    or only pending, and the held performance never begins;
 *  - Power follow-up practice rounds (full-page drives): a
 *    seeded transfer exercise plays like an ordinary Solve
 *    exercise — an intermediate eligible move sings, a final
 *    eligible move sings into its celebration, and its claim
 *    scope is its own exercise identity, independent of the
 *    lesson exercise that preceded it;
 *  - guided Power of Ten lessons (full-page drive): the lesson
 *    drives its bridging move with Power moves and celebrates
 *    powerQuiet — no song is fetched, started or claimed.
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
    ok(A && typeof A.stillTenDecomposeInPlan === 'function',
      theme + ': eligibility helper exposed');
    const eligible = A.stillTenDecomposeInPlan;
    const plan = (input) => w.CountingPlan.plan(input);
    const sub = (left, right, amount) =>
      plan({ operation: 'subtraction', left, right, amount });

    // The user's example table.
    ok(eligible(sub(30, 30, 1)) === true, theme + ': 30 -> 29 by one decomposes (eligible)');
    ok(eligible(sub(23, 7, 7)) === true, theme + ': 23 - 7 passes 20 -> 19 (eligible)');
    ok(eligible(sub(42, 5, 5)) === true, theme + ': 42 - 5 passes 40 -> 39 (eligible)');
    ok(eligible(sub(25, 3, 3)) === false, theme + ': 25 -> 22 by ones, no decomposition (excluded)');
    ok(eligible(sub(30, 10, 10)) === false, theme + ': 30 -> 20 intact ten (excluded)');
    ok(eligible(sub(100, 10, 10)) === false, theme + ': 100 -> 90 tens move decomposes a hundred at size 100 (excluded)');
    ok(eligible(sub(12, 2, 2)) === false, theme + ': 12 -> 10 landing on a ten opens nothing (excluded)');

    // Boundary classes around the table.
    ok(eligible(sub(20, 1, 1)) === true, theme + ': 20 -> 19 by one decomposes (eligible)');
    ok(eligible(sub(50, 9, 9)) === true, theme + ': 50 - 9 passes 50 -> 49 (eligible)');
    ok(eligible(sub(100, 1, 1)) === true,
      theme + ': 100 -> 99 by one opens one of its tens into ones (eligible)');
    ok(eligible(sub(37, 2, 2)) === false, theme + ': 37 -> 35 inside a decade (excluded)');
    ok(eligible(sub(40, 10, 10)) === false, theme + ': 40 -> 30 intact ten (excluded)');
    ok(eligible(sub(60, 25, 25)) === true,
      theme + ': 60 - 25 by tens then ones passes 60 -> 59 (eligible)');
    ok(eligible(plan({ operation: 'addition', left: 8, right: 2, amount: 2, destSide: 'left' })) === false,
      theme + ': addition composition is not a decomposition');

    // The pure contract, independent of plan generation.
    const fake = (operation, grouping) => ({ operation, beats: [{ grouping }] });
    ok(eligible(fake('subtraction', [{ type: 'decompose', size: 10, side: 'left' }])) === true,
      'decompose size 10 eligible');
    ok(eligible(fake('subtraction', [{ type: 'decompose', size: 10, side: 'right' }])) === true,
      'decompose size 10 on the right side eligible');
    ok(eligible(fake('subtraction', [{ type: 'decompose', size: 100, side: 'left' }])) === false,
      'decompose size 100 is not eligible');
    ok(eligible(fake('subtraction', [{ type: 'compose', size: 10, side: 'left' }])) === false,
      'compose is not eligible');
    ok(eligible(fake('addition', [{ type: 'decompose', size: 10, side: 'left' }])) === false,
      'a decompose-shaped event in an addition plan is not eligible');
    ok(eligible(null) === false && eligible(undefined) === false,
      'missing plan is not eligible');
    t.close();
  }
}

/* ================= wiring (source) ================= */
function wiring() {
  const cq = read('cancellation-quest.js');
  ok(cq.includes('stillTenMove = !!countPlan && !auto && !powerAmount && !superHidden'),
    'genuine-move gate: no auto verification, no Power-lesson move, no hidden move');
  ok(cq.includes('stillTenDecomposeInPlan(countPlan)'),
    'eligibility read from the move CountingPlan');
  ok(cq.includes('questAudio.warmStillTen()'), 'eligible move warms the song during counting');
  ok(cq.includes('questAudio.playStillTen()'), 'intermediate trigger present');
  ok(cq.includes('questAudio.setJingleExercise(currentExerciseId())'),
    'controller scopes the jingles to the current exercise on every move computation');
  ok(cq.includes('function currentExerciseId()') &&
     cq.includes('journey.active') && cq.includes('active.id'),
    'exercise identity read from the progression journey active exercise');
  ok(cq.includes('stillTenFinal = stillTenMove'), 'final move records eligibility for the celebration');
  ok(cq.includes('stillTen: stillTenFinal && !powerQuiet'),
    'final-move song requested for every Solve win kind; the powerQuiet guided-lesson win is the only exclusion');
  ok(cq.includes('playStillTen: function () { return questAudio.playStillTen(); }'),
    'celebration controller receives the shared playback hook');
  ok(cq.includes('powerFollowUp = !!(opts && opts.powerFollowUp)') &&
     cq.includes("powerFollowUp: kind === 'transfer'"),
    'follow-up practice rounds enter as transfer exercises under their own controller flag');
  ok(cq.includes("finished: function () { return celebrate({ power: true }); }"),
    'the guided lesson celebrates through the powerQuiet path (its exclusion seam)');
  const qa = read('quest-audio.js');
  ok(qa.includes('setJingleExercise'), 'audio layer exposes exercise scoping');
  ok(qa.includes("STILL_TEN_URL = 'audio/still-ten.mp3'"), 'shared asset path in quest-audio');
  ok(qa.includes("STILL_TEN_SESSION_KEY = 'mathachoo:still-ten-played:'"),
    'Still Ten has its own session key');
  ok(qa.includes("TEN_IN_ONE_SESSION_KEY = 'mathachoo:ten-in-one-played:'"),
    'Ten in One session key unchanged');
  ok(fs.existsSync(path.join(__dirname, 'audio', 'still-ten.mp3')) &&
     fs.statSync(path.join(__dirname, 'audio', 'still-ten.mp3')).size > 100000,
    'asset present at audio/still-ten.mp3');
  const qc = read('quest-celebration.js');
  ok(qc.includes('opts.stillTen') && qc.includes('hooks.playStillTen') &&
     qc.includes('function jingleFirst') &&
     qc.includes('jingleFirst(gen, opts, beginPerformance)') &&
     qc.includes('jingleFirst(gen, opts, beginPatternPerformance)'),
    'celebration holds the whole performance for the song\'s own moment, then begins it intact (stage and pattern branches)');
  ok(!qc.includes("opts.kind === 'ordinary'"),
    'no ordinary-only gate on the final-move song');
  ok(qc.includes('opts.tenInOne') && qc.includes('hooks.playTenInOne'),
    'Ten in One celebration route intact');
  for (const f of ['addition-quest.js', 'free-play-controller.js',
                   'free-play-board.js', 'power-of-ten.js']) {
    const src = read(f);
    ok(!src.includes('stillTen') && !src.includes('still-ten'),
      f + ' has no Still Ten wiring (Addition / Explore / guided Power lesson excluded)');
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
  const log = { starts: [], stops: [], ramps: [], fetches: [] };
  class Ctx {
    constructor() {
      this.state = opts.ctxState || 'running';
      this.currentTime = 0;
      this.destination = {};
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    decodeAudioData() {
      return Promise.resolve({ duration: 4.94, sampleRate: 48000,
        length: 237120, numberOfChannels: 2, getChannelData: () => new Float32Array(8) });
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
    const h = w.audio.playStillTen();
    ok(h, 'suitable opportunity returns a handle');
    ok(await h.promise === true, 'song starts');
    ok(h.started && h.durationMs === 4940, 'duration reported from the decoded asset');
    ok(w.log.starts.length === 1, 'exactly one source started');
    ok(w.log.fetches.filter((u) => u === 'audio/still-ten.mp3').length === 1,
      'fetched the shared asset path');
    ok(w.audio.stillTenPlayed() === true, 'exercise slot claimed at start');
    ok([...storage.map.keys()].some((k) => k.includes('/test/') && k.includes('still-ten') && k.includes('journey:1')),
      'claim stored, scoped to the serving directory and the exercise');
    ok(w.audio.playStillTen() === null, 'second eligible move in the same exercise refused');
    const restored = w.QuestAudio.create({ isSoundOn: () => true, isSoundAllowed: () => true });
    restored.setJingleExercise('journey:1');
    ok(restored.stillTenPlayed() === true, 'restored instance reads the same exercise claim');
    ok(restored.playStillTen() === null, 'restored presentation of the same exercise cannot replay it');
    restored.setJingleExercise('journey:2');
    ok(restored.stillTenPlayed() === false, 'next exercise in the session starts unclaimed');
    const h2 = restored.playStillTen();
    ok(h2 && await h2.promise === true, 'second exercise in the session gets the song');
    ok(restored.playStillTen() === null, 'second exercise: second eligible move refused');
    ok(w.log.starts.length === 2, 'exactly one start per exercise across the session');
    restored.setJingleExercise('journey:1');
    ok(restored.stillTenPlayed() === true, 'first exercise claim still reads claimed');
  }
  // No exercise identity supplied (a page that never scopes):
  // the claim falls back to the serving directory alone —
  // once per session at most, never more often.
  {
    const w = freshAudio();
    const h = w.audio.playStillTen();
    ok(h && await h.promise === true, 'unscoped: first attempt plays');
    ok(w.audio.playStillTen() === null, 'unscoped: second attempt refused (session fallback)');
  }
  // Independence, order 1: Still Ten playing does not consume
  // the Ten in One slot — both may play in one exercise, and
  // both slots reopen for the next exercise.
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const hs = w.audio.playStillTen();
    ok(hs && await hs.promise === true, 'still ten plays first');
    ok(w.audio.tenInOnePlayed() === false, 'ten in one slot untouched by still ten');
    const ht = w.audio.playTenInOne();
    ok(ht, 'ten in one defers rather than overlapping the sounding still ten');
    ok(w.log.starts.length === 1, 'no overlap: ten in one has not started');
    w.log.starts[0].onended(); // the song ends naturally
    ok(await ht.promise === true, 'ten in one starts once still ten ends');
    ok(w.audio.tenInOnePlayed() === true && w.audio.stillTenPlayed() === true,
      'both exercise claims made, independently');
    ok([...storage.map.keys()].filter((k) => k.includes('played')).length === 2,
      'two distinct claim keys stored');
    // The next exercise: both slots are fresh again.
    w.log.starts[1].onended();
    w.audio.setJingleExercise('journey:2');
    ok(w.audio.tenInOnePlayed() === false && w.audio.stillTenPlayed() === false,
      'next exercise: both jingles unclaimed');
    const hs2 = w.audio.playStillTen();
    ok(hs2 && await hs2.promise === true, 'next exercise: still ten plays again');
    w.log.starts[w.log.starts.length - 1].onended();
    const ht2 = w.audio.playTenInOne();
    ok(ht2 && await ht2.promise === true, 'next exercise: ten in one plays again');
    ok(w.audio.tenInOnePlayed() === true && w.audio.stillTenPlayed() === true,
      'next exercise: both claims made again, independently');
  }
  // Independence, order 2: Ten in One first, Still Ten after.
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const ht = w.audio.playTenInOne();
    ok(ht && await ht.promise === true, 'ten in one plays first');
    ok(w.audio.stillTenPlayed() === false, 'still ten slot untouched by ten in one');
    w.log.starts[0].onended();
    const hs = w.audio.playStillTen();
    ok(hs && await hs.promise === true, 'still ten plays later in the same exercise');
  }
  // Muted: silent skip, slot unclaimed; unmuting can still use it.
  {
    const w = freshAudio({ soundOn: false });
    ok(w.audio.playStillTen() === null, 'muted: no handle');
    ok(w.log.fetches.length === 0, 'muted: no fetch');
    w.setSound(true);
    const h = w.audio.playStillTen();
    ok(h && await h.promise === true, 'unmuted later attempt plays');
  }
  // Parental sound restriction: same discipline.
  {
    const w = freshAudio({ allowed: false });
    ok(w.audio.playStillTen() === null, 'parentally disallowed: no handle');
    w.setAllowed(true);
    const h = w.audio.playStillTen();
    ok(h && await h.promise === true, 'allowed later attempt plays');
  }
  // Hidden page: no stale queue; visible later attempt plays.
  {
    const w = freshAudio({ hidden: true });
    ok(w.audio.playStillTen() === null, 'hidden page: no handle');
    global.document.hidden = false;
    const h = w.audio.playStillTen();
    ok(h && await h.promise === true, 'visible later attempt plays');
  }
  // Suspended context: skip silently, do not queue.
  {
    const w = freshAudio({ ctxState: 'suspended' });
    ok(w.audio.playStillTen() === null, 'suspended context: no handle');
    w.audio.ensureAudioCtx().state = 'running';
    const h = w.audio.playStillTen();
    ok(h && await h.promise === true, 'running later attempt plays');
  }
  // Speech sounding at the trigger instant: never overlap, and
  // the trigger is not dropped — the attempt stays live within
  // its bounded window and starts when the sound drains (the
  // shared-transport fix for the Ten in One device drop).
  {
    const w = freshAudio();
    w.audio.state.cancelPlayback = () => {};
    const h = w.audio.playStillTen();
    ok(h, 'speech in flight: a live deferred handle, not a drop');
    ok(w.log.starts.length === 0, 'nothing starts over speech');
    w.audio.state.cancelPlayback = null;
    w.audio.state.clipSources.push({ stop() {} });
    await new Promise((r) => setTimeout(r, 250));
    ok(w.log.starts.length === 0, 'still nothing while a clip sounds');
    w.audio.state.clipSources.length = 0; // the counting tail drains
    ok(await h.promise === true, 'song starts once the speech drains');
    ok(w.log.starts.length === 1, 'exactly one start after the drain');
    ok(w.audio.stillTenPlayed() === true, 'slot claimed at the deferred start');
  }
  // The celebration cancel contract for a PENDING attempt:
  // cancel() on the handle (what the celebration controller's
  // cancelAudio reaches when the player proceeds) aborts the
  // deferred attempt outright — it never starts after the
  // drain, and the exercise slot stays unclaimed.
  {
    const w = freshAudio();
    w.audio.state.clipSources.push({ stop() {} });
    const h = w.audio.playStillTen();
    ok(h, 'pending case: deferred attempt live');
    h.cancel();
    ok(await h.promise === false, 'handle cancel aborts the pending attempt');
    w.audio.state.clipSources.length = 0;
    await new Promise((r) => setTimeout(r, 200));
    ok(w.log.starts.length === 0, 'cancelled pending attempt never starts');
    ok(w.audio.stillTenPlayed() === false, 'slot unclaimed after the pending cancel');
  }
  // Speech that never drains: the bounded window lapses and the
  // attempt aborts silently — no stale reinforcement.
  {
    const w = freshAudio();
    w.audio.state.clipSources.push({ stop() {} });
    const h = w.audio.playStillTen();
    ok(h, 'lapse case: deferred attempt live');
    ok(await h.promise === false, 'undrained speech: window lapses, no start');
    ok(w.log.starts.length === 0, 'nothing sounded');
    ok(w.audio.stillTenPlayed() === false, 'slot unclaimed after the lapse');
  }
  // Asset unavailable: skip silently, slot unclaimed, retry works.
  {
    const w = freshAudio({ fetch: () => Promise.reject(new Error('offline')) });
    const h = w.audio.playStillTen();
    ok(h && await h.promise === false, 'unavailable asset resolves not-started');
    ok(w.audio.stillTenPlayed() === false, 'failed start does not claim the exercise slot');
    ok(w.log.starts.length === 0, 'nothing sounded');
    w.setFetch((url) => Promise.resolve({ ok: true, arrayBuffer: async () => ({ url }) }));
    const h2 = w.audio.playStillTen();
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
    const h = w.audio.playStillTen();
    ok(h, 'loading attempt returns a handle');
    ok(w.audio.playStillTen() === null, 'concurrent attempt refused while loading');
    w.audio.stopSpeech(); // the child moves on before the song lands
    releaseFetch();
    ok(await h.promise === false, 'superseded load never starts');
    ok(w.log.starts.length === 0, 'no stale playback');
    ok(w.audio.stillTenPlayed() === false, 'aborted attempt leaves the slot unclaimed');
    const h2 = w.audio.playStillTen();
    ok(h2 && await h2.promise === true, 'later eligible move still gets the song');
  }
  // Fade on continuation (beginMove) and on mute/pagehide
  // (stopSpeech), plus the celebration cancel contract.
  for (const interrupt of ['beginMove', 'stopSpeech', 'cancel']) {
    const w = freshAudio();
    const h = w.audio.playStillTen();
    ok(h && await h.promise === true, interrupt + ': song playing');
    const src = w.log.starts[0];
    if (interrupt === 'cancel') h.cancel(); else w.audio[interrupt]();
    ok(w.log.stops.some((s) => s.src === src), interrupt + ': source stopped');
    ok(w.log.ramps.some((r) => r.v < 0.01), interrupt + ': gain faded toward zero');
    ok(w.audio.stillTenPlaying() === false, interrupt + ': no longer playing');
  }
  // New narration (playFragment entry) fades the song at once.
  {
    const w = freshAudio();
    const h = w.audio.playStillTen();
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

/* ================= final-move delivery ================= */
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
    { url: 'https://example.test/test/cancellation-quest.html', runScripts: 'outside-only' });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'hidden', { value: false, configurable: true });
  const vt = installVirtualTime(w);
  const vsleep = async (ms) => {
    for (let left = ms; left > 0; left -= 50) await vt.advance(Math.min(50, left));
  };
  w.eval(read('little-treasures.js'));
  w.eval(read('quest-celebration.js'));
  const QC = w.QuestCelebration;
  const ctx = fakeCtx();
  let stillCalls = 0, tenCalls = 0;
  const controller = QC.createController({
    banner: d.getElementById('celebrate-banner'),
    soundOn: () => true,
    audioContext: () => ctx,
    reducedMotion: () => !!opts.reduced,
    playStillTen: () => {
      stillCalls++;
      if (opts.still === 'null') return null;
      return { promise: Promise.resolve(opts.still !== 'fail'),
        durationMs: 4940, cancel() {}, fade() {} };
    },
    playTenInOne: () => {
      tenCalls++;
      return { promise: Promise.resolve(true),
        durationMs: 6860, cancel() {}, fade() {} };
    },
    seed: 42
  });
  controller.present(Object.assign(
    { kind: 'ordinary', theme: 'cars', ready: Promise.resolve() }, opts.present || {}));
  /* Which song this win routes to, and its fake duration:
   * Ten in One (6860) when the win carries tenInOne, Still Ten
   * (4940) when it carries stillTen. */
  const songMs = opts.present && opts.present.tenInOne ? 6860 : 4940;
  const songStarts = (opts.expectStillCall && opts.still === 'ok') ||
    !!opts.expectTenCall;
  await vsleep(600);
  const stage = d.querySelector('.qc-stage');
  ok(!!stage, label + ': stage staged');
  ok(stillCalls === (opts.expectStillCall ? 1 : 0),
    label + ': Still Ten hook ' + (opts.expectStillCall ? 'used exactly once' : 'not used'));
  ok(tenCalls === (opts.expectTenCall ? 1 : 0),
    label + ': Ten in One hook ' + (opts.expectTenCall ? 'used exactly once' : 'not used'));
  if (songStarts) {
    /* The song's own moment comes FIRST: while it sounds, the
     * celebration stage stays in its waiting state — no
     * qc-playing reveal, no dance — and none of the
     * celebration's own music is scheduled. Only when the song
     * ends does the performance begin, whole and synchronized:
     * reveal + dance + motif together, the motif in its
     * immediate slot relative to the performance start (fake
     * ctx currentTime is fixed at 10, so its first note lands
     * at ~10.0s whenever it is scheduled with no delay). */
    ok(!stage.classList.contains('qc-playing'),
      label + ': stage still waiting while the song plays');
    ok(ctx.made.length === 0,
      label + ': no celebration music scheduled during the song');
    await vsleep(songMs - 600 - 100);
    ok(!stage.classList.contains('qc-playing'),
      label + ': stage still waiting just before the song ends');
    ok(ctx.made.length === 0,
      label + ': celebration music still unscheduled just before the song ends');
    await vsleep(1000);
  }
  ok(stage.classList.contains('qc-playing'), label + ': stage performs');
  /* The celebration's own music is ALWAYS scheduled once the
   * performance begins — the song is an added moment before
   * it, never a substitute — and it is scheduled with no delay
   * relative to the performance start: when the song could not
   * start, that is the pre-song timing exactly, no added wait. */
  const starts = ctx.made.map((o) => o.started)
    .filter((t) => typeof t === 'number');
  const firstNote = starts.length ? Math.min.apply(null, starts) : null;
  if (opts.expectMotif) {
    ok(ctx.made.length >= 8, label + ': own celebration music scheduled as well');
    ok(firstNote !== null && firstNote < 12,
      label + ': celebration music in its immediate slot at the performance start, no added delay (first note at ' + firstNote + ')');
  } else {
    ok(ctx.made.length === 0, label + ': no celebration music scheduled');
  }
  controller.cancel();
  w.close();
}
/* Proceeding past a final-move song: when the player moves on
 * (Next / continuation) during the song's own moment, the
 * controller reaches the celebration controller's cancel(),
 * whose clearStage -> cancelAudio cancels the jingle handle —
 * whether the song is already sounding or only pending
 * (deferred) — and the held celebration performance never
 * begins: the child clicked past both. */
async function clickPastCase(mode, label) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="celebrate-banner"></div>' +
    '<svg><symbol id="car-gold" viewBox="0 0 44 26"></symbol>' +
    '<symbol id="mermaid-teal" viewBox="0 0 460 266"></symbol></svg></body>',
    { url: 'https://example.test/test/cancellation-quest.html', runScripts: 'outside-only' });
  const w = dom.window, d = w.document;
  const vt = installVirtualTime(w);
  const vsleep = async (ms) => {
    for (let left = ms; left > 0; left -= 50) await vt.advance(Math.min(50, left));
  };
  w.eval(read('little-treasures.js'));
  w.eval(read('quest-celebration.js'));
  const QC = w.QuestCelebration;
  const ctx = fakeCtx();
  let stillCalls = 0;
  const handle = { durationMs: 4940, cancelled: false,
    promise: mode === 'pending' ? new Promise(() => {})
      : Promise.resolve(true),
    cancel() { this.cancelled = true; }, fade() {} };
  const controller = QC.createController({
    banner: d.getElementById('celebrate-banner'),
    soundOn: () => true,
    audioContext: () => ctx,
    reducedMotion: () => false,
    playStillTen: () => { stillCalls++; return handle; },
    seed: 42
  });
  controller.present({ kind: 'ordinary', theme: 'cars',
    ready: Promise.resolve(), stillTen: true });
  await vsleep(600);
  ok(stillCalls === 1, label + ': jingle hook used for the final move');
  /* While the song sounds (or is still pending), the
   * celebration performance has NOT begun: the stage is still
   * waiting and no celebration music is scheduled. */
  const stage = d.querySelector('.qc-stage');
  ok(!!stage && !stage.classList.contains('qc-playing'),
    label + ': performance still waiting while the song is ' +
      (mode === 'playing' ? 'sounding' : 'pending'));
  ok(ctx.made.length === 0,
    label + ': no celebration music scheduled while the song is ' + mode);
  controller.cancel(); // the player proceeds: Next / continuation
  ok(handle.cancelled === true,
    label + ': proceeding cancels the ' + mode + ' jingle');
  /* Nothing may start late afterwards: the held performance
   * never begins and no music is ever scheduled. */
  await vsleep(7000);
  ok(!d.querySelector('.qc-stage.qc-playing'),
    label + ': held performance never starts after proceeding');
  ok(ctx.made.length === 0,
    label + ': no celebration music scheduled late after proceeding');
  w.close();
}
async function clickPast() {
  await clickPastCase('playing', 'final-move click-past (song sounding)');
  await clickPastCase('pending', 'final-move click-past (song pending)');
}
/* The presentation-receipt path (presentRequired) must read
 * the song's moment as an intentional wait, not a stalled
 * performance: its non-pattern stall bound (3800ms) is shorter
 * than the song, so without the registered wait the receipt
 * would abandon the stage mid-song and hand over to the
 * fallback beat. In jsdom's layout-less DOM the receipt still
 * ends in the fallback beat — but only AFTER the performance
 * has played, exactly as a win without the song. */
async function requiredCase() {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="celebrate-banner"></div>' +
    '<svg><symbol id="car-gold" viewBox="0 0 44 26"></symbol>' +
    '<symbol id="mermaid-teal" viewBox="0 0 460 266"></symbol></svg></body>',
    { url: 'https://example.test/test/cancellation-quest.html', runScripts: 'outside-only' });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'hidden', { value: false, configurable: true });
  const vt = installVirtualTime(w);
  const vsleep = async (ms) => {
    for (let left = ms; left > 0; left -= 50) await vt.advance(Math.min(50, left));
  };
  w.eval(read('little-treasures.js'));
  w.eval(read('quest-celebration.js'));
  const QC = w.QuestCelebration;
  const ctx = fakeCtx();
  const controller = QC.createController({
    banner: d.getElementById('celebrate-banner'),
    soundOn: () => true,
    audioContext: () => ctx,
    reducedMotion: () => false,
    playStillTen: () => ({ promise: Promise.resolve(true),
      durationMs: 4940, cancel() {}, fade() {} }),
    seed: 42
  });
  let ack = null;
  const pending = controller.presentRequired(
    { kind: 'ordinary', theme: 'cars', ready: Promise.resolve(), stillTen: true },
    (s) => { ack = s; });
  pending.then(() => {}, () => {});
  await vsleep(4500); // past the 3800ms stall bound; the song still sounds
  ok(ack === null, 'required: no receipt while the song plays, past the stall bound');
  ok(!d.querySelector('.qc-fallback-celebration'),
    'required: no fallback handover during the song');
  const stage = d.querySelector('.qc-stage');
  ok(!!stage && !stage.classList.contains('qc-playing'),
    'required: stage still waiting during the song');
  ok(ctx.made.length === 0, 'required: no celebration music during the song');
  await vsleep(4940 - 4500 + 1200);
  ok(stage.classList.contains('qc-playing'),
    'required: performance begins when the song ends');
  ok(ctx.made.length >= 8,
    'required: celebration music scheduled at the performance start');
  for (let t = 0; t < 12000 && ack === null; t += 50) await vsleep(50);
  ok(ack === 'fallback',
    'required: receipt completes through the performance (jsdom layout ends in the fallback beat), got ' + ack);
  controller.cancel();
  w.close();
}
async function delivery() {
  await celebrationCase({ present: { stillTen: true, theme: 'cars' }, still: 'ok', expectStillCall: true, expectMotif: true },
    'ordinary cars final: song first, then the whole celebration');
  await celebrationCase({ present: { stillTen: true, theme: 'mermaids' }, still: 'ok', expectStillCall: true, expectMotif: true },
    'ordinary mermaids final: song first, then the whole celebration');
  await celebrationCase({ present: { stillTen: true, theme: 'cars' }, still: 'ok', expectStillCall: true, expectMotif: true, reduced: true },
    'ordinary reduced-motion final: song first, then the whole celebration');
  await celebrationCase({ present: { stillTen: true, kind: 'super' }, still: 'ok', expectStillCall: true, expectMotif: true },
    'Super final: song first, then its own celebration');
  await celebrationCase({ present: { stillTen: true, kind: 'power' }, still: 'ok', expectStillCall: true, expectMotif: true },
    'Power-kind final: song first, then its own celebration');
  await celebrationCase({ present: { stillTen: true, kind: 'transfer' }, still: 'ok', expectStillCall: true, expectMotif: true },
    'transfer (Power follow-up) final: song first, then its own celebration');
  await celebrationCase({ present: { stillTen: true,
      achievement: { stamp: 'regroup', discovery: { core: ['star', 'regroup'] } } },
    still: 'ok', expectStillCall: true, expectMotif: true },
    'pattern discovery final: song first, then the pattern celebration');
  await celebrationCase({ present: { stillTen: true,
      achievement: { stamp: 'regroup', completion: { core: ['regroup', 'star'], kind: 'invitation' } } },
    still: 'ok', expectStillCall: true, expectMotif: true },
    'pattern completion final: song first, then the pattern celebration');
  await celebrationCase({ present: { stillTen: true }, still: 'null', expectStillCall: true, expectMotif: true },
    'song unavailable: celebration proceeds at once, no added delay');
  await celebrationCase({ present: { stillTen: true }, still: 'fail', expectStillCall: true, expectMotif: true },
    'song fails to start: celebration proceeds at once, no added delay');
  await celebrationCase({ present: { stillTen: false }, still: 'ok', expectStillCall: false, expectMotif: true },
    'ordinary win without a decomposed ten: celebration only');
  await celebrationCase({ present: { tenInOne: true, theme: 'cars' }, still: 'ok', expectTenCall: true, expectMotif: true },
    'Ten in One route through the generalized code: song first, then the whole celebration');
}

/* ============ Power follow-up rounds + guided lesson (full page) ============
 * The follow-up practice round is a progression exercise of
 * kind 'transfer', entered through newProblem's powerFollowUp
 * flag: a full Solve exercise the child plays with ordinary
 * moves (no powerAmount — that path is the guided lesson's
 * alone). Seeding the exact persisted journey state the game
 * itself produces (active transfer exercise + matching
 * transfer obligation) resumes the round in place. */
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
    /* strategic-moves omitted: guided one-engine-move play, as
     * in the quest-completion harness. */
    if (['release-check.js', 'quest-clip-preload.js', 'strategic-moves.js'].includes(filename)) continue;
    w.eval(read(filename));
  }
  Object.defineProperty(d, 'hidden', { value: false });
  return { w, d, vt, pending, close: () => dom.window.close() };
}
async function drainUntil(t, heard, pred, label) {
  for (let elapsed = 0; elapsed < 90000; elapsed += 50) {
    await flush();
    const u = t.pending.shift();
    if (u) { heard.push(u.text); if (u.onend) u.onend(); continue; }
    if (pred()) return;
    await t.vt.advance(50);
  }
  ok(pred(), label);
}
async function driveMove(t, heard) {
  const btn = t.d.querySelector('.choice-btn');
  ok(!!btn, 'a move choice is offered');
  btn.click();
  await drainUntil(t, heard,
    () => ['ready', 'complete'].includes(t.d.body.dataset.phase) && !t.pending.length,
    'move settles');
}
function storedSession(t) {
  return JSON.parse(t.w.sessionStorage.getItem(sessionKey('/test/')));
}
const STILL_CLAIM = 'mathachoo:still-ten-played:/test/#';

async function followUps() {
  /* Intermediate: 52 - 8 played by ones — the third move
   * (50 -> 49) opens a ten mid-exercise: the owner's exact
   * scenario, in a follow-up round. The lesson exercise's
   * claim (a different exercise identity) is pre-seeded: the
   * follow-up round's own slot is independent of it, so the
   * song still plays, exactly once. */
  {
    const t = bootQuestPage(
      { kind: 'transfer', operation: 'cancellation', a: 52, b: 8 },
      { kind: 'transfer', operation: 'cancellation',
        problem: { operation: 'cancellation', a: 52, b: 8 } },
      [STILL_CLAIM + 'test-session:0']);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'follow-up round rests ready');
    ok(storedSession(t).journey.active.kind === 'transfer',
      'the round in play is the transfer (follow-up) exercise');
    ok(t.d.querySelector('#eq-a').textContent === '52' &&
       t.d.querySelector('#eq-b').textContent === '8',
      'follow-up problem on the board');
    await driveMove(t, heard); // 52 -> 51
    await driveMove(t, heard); // 51 -> 50: lands on the ten, opens nothing
    ok(!heard.includes('audio/still-ten.mp3'),
      'no song before the decomposing move (landing on a ten is not a decomposition)');
    await driveMove(t, heard); // 50 -> 49: intermediate decomposition
    ok(heard.filter((x) => x === 'audio/still-ten.mp3').length === 1,
      'intermediate eligible move in a follow-up round sings, despite the lesson claim');
    ok(t.w.sessionStorage.getItem(STILL_CLAIM + 'test-session:1') === '1',
      'the claim is made under the follow-up exercise identity');
    for (let i = 0; i < 5; i++) await driveMove(t, heard); // 49 -> 44, solving
    ok(heard.filter((x) => x === 'audio/still-ten.mp3').length === 1,
      'once per follow-up exercise: no second song');
    ok(t.d.body.dataset.phase === 'complete', 'follow-up round completed');
    t.close();
  }
  /* Final: 52 - 3 by ones — the solving move (50 -> 49) is
   * the only decomposing move, and it is the final move: the
   * song plays as the celebration's own first moment and the
   * celebration itself proceeds. */
  {
    const t = bootQuestPage(
      { kind: 'transfer', operation: 'cancellation', a: 52, b: 3 },
      { kind: 'transfer', operation: 'cancellation',
        problem: { operation: 'cancellation', a: 52, b: 3 } });
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'follow-up round rests ready');
    await driveMove(t, heard); // 52 -> 51
    await driveMove(t, heard); // 51 -> 50
    ok(!heard.includes('audio/still-ten.mp3'), 'no song before the decomposing move');
    await driveMove(t, heard); // 50 -> 49: final, decomposing
    await drainUntil(t, heard,
      () => heard.includes('audio/still-ten.mp3'),
      'final eligible move in a follow-up round sings into its celebration');
    ok(heard.filter((x) => x === 'audio/still-ten.mp3').length === 1,
      'exactly one song for the follow-up final');
    ok(t.d.body.dataset.phase === 'complete', 'follow-up celebration completed the round');
    ok(storedSession(t).journey.presentation.win.kind === 'transfer',
      'the win is the transfer win');
    t.close();
  }
  /* The guided Power of Ten lesson itself (31 - 3): the
   * lesson drives its bridging move with Power moves and
   * celebrates powerQuiet. No song is fetched, started or
   * claimed at any point. */
  {
    const t = bootQuestPage(
      { kind: 'power', operation: 'cancellation', a: 31, b: 3 },
      { kind: 'power', operation: 'cancellation',
        problem: { operation: 'cancellation', a: 31, b: 3 } });
    const heard = [];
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
    pick(1); // distance to the ten
    await drainUntil(t, heard, () => panel().dataset.beat === 'question2',
      'guided lesson reaches its second question');
    pick(2); // remainder
    await drainUntil(t, heard,
      () => panel().classList.contains('power-ten-complete'),
      'guided lesson completes');
    ok(!heard.includes('audio/still-ten.mp3'),
      'guided Power of Ten lesson: the song never sounds');
    const claimKeys = [];
    for (let i = 0; i < t.w.sessionStorage.length; i++) {
      const k = t.w.sessionStorage.key(i);
      if (k && k.indexOf('mathachoo:still-ten-played:') === 0) claimKeys.push(k);
    }
    ok(claimKeys.length === 0, 'guided lesson: no Still Ten claim written');
    t.close();
  }
}

(async () => {
  await eligibility();
  wiring();
  await playback();
  await delivery();
  await clickPast();
  await requiredCase();
  await followUps();
  console.log('Still Ten passed: ' + checks + ' checks — eligibility table ' +
    '(both themes, reduced + animated boots), genuine-move wiring, ' +
    'once-per-exercise playback independent of Ten in One, ' +
    'interruption/conflict/lifecycle rules, final-move delivery as ' +
    'its own moment before every Solve celebration performance ' +
    '(which then begins whole), ' +
    'Power follow-up rounds eligible with an independent claim, ' +
    'and the guided Power lesson excluded.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
