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
 *    the handle cancel contract;
 *  - final-move delivery (full-page drives + celebration
 *    source): the song belongs to the move, not the
 *    celebration — a final eligible move attempts it in the
 *    controller's move path, at the same point an intermediate
 *    move plays it (counting finished, the composed ten
 *    visibly established), and the win sequence (answer
 *    narration, collection, celebration) waits for the song's
 *    moment before it begins: while the song sounds, no
 *    narration has started and the celebration banner is not
 *    shown; when the song ends, the win sequence proceeds
 *    exactly as for a win without the song. A song that
 *    cannot start releases the win sequence with no added
 *    delay; an interruption that stops the song (pagehide)
 *    releases it too; and the gate's absolute bound releases
 *    it even if the song never ends — the win is never held
 *    hostage. The celebration itself contains no jingle path
 *    at all: a win presented with stale jingle flags performs
 *    identically to one without them, for every celebration
 *    kind (ordinary, Super, Power, transfer, pattern), theme
 *    and motion setting, and a jingle hook installed on the
 *    celebration controller is never called;
 *  - Power follow-up practice rounds (full-page drives): a
 *    seeded transfer exercise plays like an ordinary Solve
 *    exercise — an intermediate eligible move sings, a final
 *    eligible move sings at the move, before its win
 *    sequence, and its claim scope is its own exercise
 *    identity, independent of the lesson exercise that
 *    preceded it;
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
  for (const name of ['profiles.js', 'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', 'addition-layout.js', 'theme-switch.js', 'prediction-engine.js', 'addition-moves.js', 'quest-geometry.js', 'pattern-victories.js', 'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', 'quest-songs.js', 'quest-audio.js', 'road-motion.js', 'road-transit.js', 'quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js','addition-quest.js']) {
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
  const qAttempt = read('quest-attempt.js');
  ok(qAttempt.includes('function currentExerciseId()') &&
     qAttempt.includes('journey.active') && qAttempt.includes('active.id'),
    'exercise identity read from the progression journey active exercise (single-source in quest-attempt.js, slice 5)');
  ok(aq.includes('if (tenInOneMove) await tenInOneMoment(questAudio.playTenInOne());'),
    'final move attempts the song in the move path, before the win sequence');
  ok(aq.includes('function tenInOneMoment(handle)'),
    'the win sequence waits for the final-move song moment (bounded gate)');
  ok(!aq.includes('tenInOneFinal') && !aq.includes('tenInOne:'),
    'no jingle flag is recorded for, or passed to, the celebration any more');
  /* startRequired is single-source in quest-planners.js (slice 11);
   * its powerFollowUp: kind === 'transfer' mapping moved verbatim
   * inside the shared body — pin intent unchanged. */
  const qp = read('quest-planners.js');
  ok(aq.includes('powerFollowUp = !!(opts && opts.powerFollowUp)') &&
     qp.includes("powerFollowUp: kind === 'transfer'"),
    'follow-up practice rounds enter as transfer exercises under their own controller flag');
  ok(aq.includes("finished: function () { return celebrate({ power: true }); }"),
    'the guided lesson celebrates through the powerQuiet path (its exclusion seam)');
  const qa = read('quest-audio.js');
  ok(qa.includes('setJingleExercise'), 'audio layer exposes exercise scoping');
  ok(qa.includes("TEN_IN_ONE_URL = songEntry('ten-in-one').url") &&
     require('./quest-songs').find((s) => s.key === 'ten-in-one').url === 'audio/ten-in-one-smooth.mp3',
    'shared asset path derives from the quest-songs table');
  ok(fs.existsSync(path.join(__dirname, 'audio', 'ten-in-one-smooth.mp3')) &&
     fs.statSync(path.join(__dirname, 'audio', 'ten-in-one-smooth.mp3')).size > 100000,
    'asset present at audio/ten-in-one-smooth.mp3');
  const qc = read('quest-celebration.js');
  ok(!qc.includes('tenInOne') && !qc.includes('stillTen') &&
     !qc.includes('jingleFirst') && !qc.includes('playTenInOne') &&
     !qc.includes('playStillTen'),
    'the celebration contains no jingle path at all — the song lives in the move path only');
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
  // Suspended context: the shared transport kicks ONE bounded
  // resume through the unlock machinery instead of giving up
  // instantly (the counting voices' recovery); a resumable
  // context revives and the song starts, claimed at the start.
  {
    const w = freshAudio({ ctxState: 'suspended' });
    const h = w.audio.playTenInOne();
    ok(h, 'suspended but resumable context: the attempt returns a handle');
    ok(await h.promise === true, 'the bounded resume revives the context and the song starts');
    ok(w.audio.tenInOnePlayed() === true, 'slot claimed at the actual start');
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
  // The handle cancel contract for a PENDING attempt:
  // cancel() aborts the deferred attempt outright — it never
  // starts after the drain, and the exercise slot stays
  // unclaimed.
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
  // (stopSpeech), plus the handle cancel contract.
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

/* ================= final-move delivery ================= */
/* The celebration carries no song. These cases present wins
 * WITH stale jingle flags (the pre-rework controllers passed
 * tenInOne into present()) on a controller that even has a
 * jingle hook installed: the performance must begin at its
 * ordinary time, with its own music scheduled, and the hook
 * must never be called — the flags are simply not read, for
 * every celebration kind, theme and motion setting. The song
 * itself is delivered by the controllers' move path; the
 * full-page drives further below pin that behaviour. */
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
  w.eval(read('theme-bundle-cars.js'));
  w.eval(read('theme-bundle-mermaids.js'));
  w.eval(read('theme-bundle-shared.js'));
  w.eval(read('theme-runtime.js'));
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
      return { promise: Promise.resolve(true),
        durationMs: 6860, cancel() {}, fade() {} };
    },
    seed: 42
  });
  controller.present(Object.assign(
    { kind: 'ordinary', theme: 'cars', ready: Promise.resolve() }, opts.present || {}));
  /* The performance must begin promptly — at its ordinary
   * time, far inside either song's length (4940/6860ms): a
   * celebration that still held itself for a song would not
   * be playing yet at this bound. */
  let stage = null;
  for (let waited = 0; waited <= 3000; waited += 100) {
    stage = d.querySelector('.qc-stage');
    if (stage && stage.classList.contains('qc-playing')) break;
    await vsleep(100);
  }
  ok(!!stage, label + ': stage staged');
  ok(stage.classList.contains('qc-playing'),
    label + ': performance begins at its ordinary time, jingle flags ignored');
  ok(tenCalls === 0, label + ': the celebration never calls a jingle hook');
  /* The celebration's own music is scheduled with the
   * performance, in its immediate slot (fake ctx currentTime
   * is fixed at 10, so its first note lands at ~10.0s). */
  const starts = ctx.made.map((o) => o.started)
    .filter((t) => typeof t === 'number');
  const firstNote = starts.length ? Math.min.apply(null, starts) : null;
  ok(ctx.made.length >= 8, label + ': own celebration music scheduled');
  ok(firstNote !== null && firstNote < 12,
    label + ': celebration music in its immediate slot, no added delay (first note at ' + firstNote + ')');
  controller.cancel();
  w.close();
}
async function delivery() {
  await celebrationCase({ present: { tenInOne: true, theme: 'cars' } },
    'ordinary cars win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { tenInOne: true, theme: 'mermaids' } },
    'ordinary mermaids win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { tenInOne: true, theme: 'cars' }, reduced: true },
    'ordinary reduced-motion win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { tenInOne: true, kind: 'super' } },
    'Super win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { tenInOne: true, kind: 'power' } },
    'Power-kind win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { tenInOne: true, kind: 'transfer' } },
    'transfer (Power follow-up) win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { tenInOne: true,
      achievement: { stamp: 'regroup', discovery: { core: ['star', 'regroup'] } } } },
    'pattern discovery win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { tenInOne: true,
      achievement: { stamp: 'regroup', completion: { core: ['regroup', 'star'], kind: 'invitation' } } } },
    'pattern completion win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { theme: 'cars' } },
    'ordinary win without any flag: celebration only (identical baseline)');
}

/* ============ final moves at the move moment (full page) ============
 * Ordinary exercises driven end to end. The final eligible
 * move attempts the song in the move path: the drives below
 * hold the song's sounding entry un-ended and observe the win
 * sequence waiting behind it, then release it (or interrupt
 * it, or let the gate's bound lapse) and observe the win
 * proceed. */
const SONG_URL = 'audio/ten-in-one-smooth.mp3';
const VICTORY_CLIP = 'victory-got-it';
/* Click the offered move, ending every sounding entry as
 * usual EXCEPT the song: stop as soon as the song has started,
 * holding its entry un-ended. Resolves with the held entry. */
async function clickHoldingSong(t, heard) {
  const btn = t.d.querySelector('.choice-btn');
  ok(!!btn, 'a move choice is offered');
  btn.click();
  let song = null;
  for (let elapsed = 0; elapsed < 30000 && !song; elapsed += 50) {
    await flush();
    const u = t.pending.shift();
    if (u) {
      heard.push(u.text);
      if (u.text === SONG_URL) { song = u; continue; }
      if (u.onend) u.onend();
      continue;
    }
    await t.vt.advance(50);
  }
  ok(!!song, 'the song starts at the final move itself');
  return song;
}
async function finalMoves() {
  /* The owner's scenario, ordinary addition: 8 + 2 by ones —
   * the solving move (9 -> 10) composes a ten. The song
   * starts at the move; while it sounds, the win sequence has
   * NOT begun (no victory narration heard, banner still
   * hidden, phase still celebrating); when the song ends, the
   * narration follows it and the win completes. */
  {
    const t = bootQuestPage(
      { kind: 'ordinary', operation: 'addition', a: 8, b: 2 }, null);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await driveMove(t, heard); // 8 -> 9
    heard.length = 0;
    const song = await clickHoldingSong(t, heard); // 9 -> 10: final, composing
    ok(t.d.body.dataset.phase === 'celebrating',
      'while the song sounds the win sequence has not begun (phase still celebrating)');
    ok(t.d.querySelector('#celebrate-banner').hidden === true,
      'while the song sounds the celebration banner is not shown yet');
    ok(!heard.some((x) => String(x).includes(VICTORY_CLIP)),
      'no answer narration before the song ends');
    ok(t.w.sessionStorage.getItem(TEN_CLAIM + 'test-session:1') === '1',
      'the final move claims the exercise slot at the move');
    song.onend();
    await drainUntil(t, heard,
      () => t.d.body.dataset.phase === 'complete' && !t.pending.length,
      'win sequence proceeds once the song ends');
    ok(heard.filter((x) => x === SONG_URL).length === 1, 'exactly one song for the final move');
    const songAt = heard.indexOf(SONG_URL);
    const narrationAt = heard.findIndex((x) => String(x).includes(VICTORY_CLIP));
    ok(narrationAt > songAt, 'answer narration starts only after the song');
    ok(t.d.querySelector('#celebrate-banner').hidden === false,
      'the celebration follows the song, intact');
    t.close();
  }
  /* The gate's absolute bound: the song starts and never
   * ends (its entry is held forever) — the win sequence must
   * still proceed once the bounded wait lapses, with the
   * narration and the completed phase, and no second song. */
  {
    const t = bootQuestPage(
      { kind: 'ordinary', operation: 'addition', a: 8, b: 2 }, null);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await driveMove(t, heard); // 8 -> 9
    heard.length = 0;
    await clickHoldingSong(t, heard); // the song starts; never ended
    await drainUntil(t, heard,
      () => t.d.body.dataset.phase === 'complete',
      'a never-ending song still releases the win at the bounded wait', 30000);
    ok(heard.some((x) => String(x).includes(VICTORY_CLIP)),
      'narration proceeds after the bounded wait');
    ok(heard.filter((x) => x === SONG_URL).length === 1, 'still exactly one song');
    t.close();
  }
  /* Interruption during the wait: pagehide stops the song
   * (the transport's usual interruption — the same stopSpeech
   * a new problem begins with). The gate releases at once and
   * the win sequence proceeds; the song's entry is never
   * ended by the drive, and nothing from the win is lost or
   * doubled. */
  {
    const t = bootQuestPage(
      { kind: 'ordinary', operation: 'addition', a: 8, b: 2 }, null);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await driveMove(t, heard); // 8 -> 9
    heard.length = 0;
    await clickHoldingSong(t, heard);
    t.w.dispatchEvent(new t.w.Event('pagehide'));
    await drainUntil(t, heard,
      () => t.d.body.dataset.phase === 'complete' && !t.pending.length,
      'win sequence proceeds after the interruption, song un-ended', 30000);
    ok(heard.some((x) => String(x).includes(VICTORY_CLIP)),
      'narration proceeds after the interruption');
    ok(heard.filter((x) => x === SONG_URL).length === 1,
      'the interrupted song never restarts');
    t.close();
  }
  /* A song that cannot start (its asset fails to load)
   * releases the win sequence with no added delay: no song is
   * heard, the narration and the celebration proceed. */
  {
    const t = bootQuestPage(
      { kind: 'ordinary', operation: 'addition', a: 8, b: 2 }, null);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await driveMove(t, heard); // 8 -> 9
    heard.length = 0;
    const pageFetch = t.w.fetch;
    t.w.fetch = (url) => String(url).includes('ten-in-one')
      ? Promise.reject(new Error('offline')) : pageFetch(url);
    await driveMove(t, heard); // 9 -> 10: final, composing, asset unavailable
    ok(!heard.includes(SONG_URL), 'unavailable asset: no song');
    ok(heard.some((x) => String(x).includes(VICTORY_CLIP)),
      'narration proceeds with no added delay');
    ok(t.d.body.dataset.phase === 'complete', 'win completes with no added delay');
    t.close();
  }
  /* Claim interplay: this exercise's slot is already claimed
   * (an earlier eligible move in the same exercise sang — the
   * claim is pre-seeded under this exercise's identity), so
   * the final eligible move attempts and is refused at the
   * move: no second song, and the win proceeds at once. */
  {
    const t = bootQuestPage(
      { kind: 'ordinary', operation: 'addition', a: 8, b: 2 }, null,
      [TEN_CLAIM + 'test-session:1']);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await driveMove(t, heard); // 8 -> 9
    await driveMove(t, heard); // 9 -> 10: final, composing, slot already claimed
    ok(!heard.includes(SONG_URL),
      'a final move does not sing again in an exercise that already sang');
    ok(heard.some((x) => String(x).includes(VICTORY_CLIP)),
      'the win proceeds at once behind the refused attempt');
    ok(t.d.body.dataset.phase === 'complete', 'win completes');
    t.close();
  }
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
  const dom = new JSDOM(read('addition-quest.html'),
    { url: 'https://example.org/test/addition-quest.html?theme=cars', runScripts: 'outside-only', pretendToBeVisual: true });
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
  seedQuest(w, { path: '/test/', quest: 'addition', range: { lower: 0, upper: 100 },
    independentAnswers: true, session: seedJourney(active, obligation) });
  for (const key of preClaims || []) w.sessionStorage.setItem(key, '1');
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    /* addition-moves omitted: guided one-engine-move play, as
     * in the quest-completion harness. */
    if (['release-check.js', 'quest-clip-preload.js', 'addition-moves.js'].includes(filename)) continue;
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
const TEN_CLAIM = 'mathachoo:ten-in-one-played:/test/#';

async function followUps() {
  /* Intermediate: 27 + 8 played by ones — the third move lands
   * 29 -> 30, a genuine composition mid-exercise. The lesson
   * exercise's claim (a different exercise identity) is
   * pre-seeded: the follow-up round's own slot is independent
   * of it, so the song still plays, exactly once. */
  {
    const t = bootQuestPage(
      { kind: 'transfer', operation: 'addition', a: 27, b: 8 },
      { kind: 'transfer', operation: 'addition',
        problem: { operation: 'addition', a: 27, b: 8 } },
      [TEN_CLAIM + 'test-session:0']);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'follow-up round rests ready');
    ok(storedSession(t).journey.active.kind === 'transfer',
      'the round in play is the transfer (follow-up) exercise');
    ok(t.d.querySelector('#eq-a').textContent === '27' &&
       t.d.querySelector('#eq-b').textContent === '8',
      'follow-up problem on the board');
    await driveMove(t, heard); // 27 -> 28
    await driveMove(t, heard); // 28 -> 29
    ok(!heard.includes('audio/ten-in-one-smooth.mp3'),
      'no song before the composing move');
    await driveMove(t, heard); // 29 -> 30: intermediate composition
    ok(heard.filter((x) => x === 'audio/ten-in-one-smooth.mp3').length === 1,
      'intermediate eligible move in a follow-up round sings, despite the lesson claim');
    ok(t.w.sessionStorage.getItem(TEN_CLAIM + 'test-session:1') === '1',
      'the claim is made under the follow-up exercise identity');
    for (let i = 0; i < 5; i++) await driveMove(t, heard); // 30 -> 35, solving
    ok(heard.filter((x) => x === 'audio/ten-in-one-smooth.mp3').length === 1,
      'once per follow-up exercise: no second song');
    ok(t.d.body.dataset.phase === 'complete', 'follow-up round completed');
    t.close();
  }
  /* Final: 8 + 2 by ones — the solving move (9 -> 10) is the
   * only eligible move, and it is the final move: the song
   * plays at the move itself, before the round's win
   * sequence, and the celebration itself then proceeds
   * (banner, completed phase). */
  {
    const t = bootQuestPage(
      { kind: 'transfer', operation: 'addition', a: 8, b: 2 },
      { kind: 'transfer', operation: 'addition',
        problem: { operation: 'addition', a: 8, b: 2 } });
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'follow-up round rests ready');
    await driveMove(t, heard); // 8 -> 9
    ok(!heard.includes('audio/ten-in-one-smooth.mp3'), 'no song on the non-composing move');
    await driveMove(t, heard); // 9 -> 10: final, composing
    await drainUntil(t, heard,
      () => heard.includes('audio/ten-in-one-smooth.mp3'),
      'final eligible move in a follow-up round sings at the move');
    ok(heard.filter((x) => x === 'audio/ten-in-one-smooth.mp3').length === 1,
      'exactly one song for the follow-up final');
    ok(heard.indexOf('audio/ten-in-one-smooth.mp3') <
       heard.findIndex((x) => String(x).includes('victory-got-it')),
      'the follow-up final song precedes the answer narration');
    ok(t.d.body.dataset.phase === 'complete', 'follow-up celebration completed the round');
    ok(storedSession(t).journey.presentation.win.kind === 'transfer',
      'the win is the transfer win');
    t.close();
  }
  /* The guided Power of Ten lesson itself (27 + 8, the same
   * crossing problem): the lesson drives its bridging move
   * with Power moves and celebrates powerQuiet. No song is
   * fetched, started or claimed at any point. */
  {
    const t = bootQuestPage(
      { kind: 'power', operation: 'addition', a: 27, b: 8 },
      { kind: 'power', operation: 'addition',
        problem: { operation: 'addition', a: 27, b: 8 } });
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
    pick(3); // distance to the ten
    await drainUntil(t, heard, () => panel().dataset.beat === 'question2',
      'guided lesson reaches its second question');
    pick(5); // remainder
    await drainUntil(t, heard,
      () => panel().classList.contains('power-ten-complete'),
      'guided lesson completes');
    ok(!heard.includes('audio/ten-in-one-smooth.mp3'),
      'guided Power of Ten lesson: the song never sounds');
    const claimKeys = [];
    for (let i = 0; i < t.w.sessionStorage.length; i++) {
      const k = t.w.sessionStorage.key(i);
      if (k && k.indexOf('mathachoo:ten-in-one-played:') === 0) claimKeys.push(k);
    }
    ok(claimKeys.length === 0, 'guided lesson: no Ten in One claim written');
    t.close();
  }
}

(async () => {
  await eligibility();
  wiring();
  await playback();
  await delivery();
  await finalMoves();
  await followUps();
  console.log('Ten in One passed: ' + checks + ' checks — eligibility table ' +
    '(both themes, reduced + animated boots), genuine-move wiring, ' +
    'once-per-exercise playback, interruption/conflict/lifecycle rules, ' +
    'final-move delivery at the move moment with the win sequence ' +
    'gated behind the song (the celebration carrying no song at ' +
    'all), Power follow-up rounds eligible with ' +
    'an independent claim, and the guided Power lesson excluded.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
