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
 *    handle cancel contract;
 *  - final-move delivery (full-page drives + celebration
 *    source): the song belongs to the move, not the
 *    celebration — a final eligible move attempts it in the
 *    controller's move path, at the same point an intermediate
 *    move plays it (counting finished, the opened ten's ones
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
 *    at all: a win presented with stale jingle flags (either
 *    song's) performs identically to one without them, for
 *    every celebration kind (ordinary, Super, Power, transfer,
 *    pattern), theme and motion setting, and jingle hooks
 *    installed on the celebration controller are never called;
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

/* The opened ten itself, from the same plans: the decompose
 * beat's before-quantity Q on the decomposing side names it —
 * removal is bottom-first in initial-id order, so the objects
 * standing at quantity Q are ids 0..Q-1 and the ten that opens
 * is the last of them, ids Q-10..Q-1 in that side's own id
 * namespace. Left (the minuend's ten, the song's subject) wins
 * when both sides decompose in one move: the song sings ONE
 * ten, so the emphasis names exactly one. */
async function openedTenTable() {
  const t = bootCancellation('cars', false);
  const w = t.w;
  await flush();
  const A = w.CancellationQuestAnimation;
  const opened = A.stillTenOpenedTen;
  ok(typeof opened === 'function', 'opened-ten helper exposed');
  const plan = (input) => w.CountingPlan.plan(input);
  const sub = (left, right, amount) =>
    plan({ operation: 'subtraction', left, right, amount });
  const ids = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const ot = (l, r, a) => opened(sub(l, r, a));
  ok(JSON.stringify(ot(30, 30, 1)) === JSON.stringify({ side: 'left', ids: ids(20, 29) }),
    '30 -> 29 opens the left ten 20..29 (both sides decompose; left wins)');
  ok(JSON.stringify(ot(23, 7, 5)) === JSON.stringify({ side: 'left', ids: ids(10, 19) }),
    '23 - 5 crossing 20 opens the ten 10..19 (the 3 loose ones are not part of it)');
  ok(JSON.stringify(ot(20, 4, 4)) === JSON.stringify({ side: 'left', ids: ids(10, 19) }),
    '20 -> 16 opens the ten 10..19');
  ok(JSON.stringify(ot(10, 7, 7)) === JSON.stringify({ side: 'left', ids: ids(0, 9) }),
    '10 -> 3 opens the only ten 0..9');
  ok(ot(52, 3, 1) === null, '52 -> 51 opens nothing (no decompose beat)');
  ok(JSON.stringify(ot(38, 21, 2)) === JSON.stringify({ side: 'right', ids: ids(10, 19) }),
    '38/21 cancel 2 decomposes only on the right: the right ten 10..19');
  ok(JSON.stringify(ot(60, 25, 25)) === JSON.stringify({ side: 'left', ids: ids(30, 39) }),
    '60 - 25 (tens then ones) opens the ten 30..39 at Q=40');
  ok(JSON.stringify(ot(100, 1, 1)) === JSON.stringify({ side: 'left', ids: ids(90, 99) }),
    '100 -> 99 opens the ten 90..99');
  ok(opened(sub(25, 3, 3)) === null && opened(sub(30, 10, 10)) === null &&
     opened(sub(100, 10, 10)) === null && opened(null) === null,
    'no decompose-size-10 beat, no opened ten');
  ok(opened(plan({ operation: 'addition', left: 8, right: 2, amount: 2, destSide: 'left' })) === null,
    'addition has no opened ten');
  t.close();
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
  const qAttempt = read('quest-attempt.js');
  ok(qAttempt.includes('function currentExerciseId()') &&
     qAttempt.includes('journey.active') && qAttempt.includes('active.id'),
    'exercise identity read from the progression journey active exercise (single-source in quest-attempt.js, slice 5)');
  ok(cq.includes('if (stillTenMove) await stillTenMoment(singStillTen());'),
    'final move attempts the song in the move path, before the win sequence');
  /* The song's picture (Matt, 2026-12-31): while Still Ten plays,
   * exactly the ten split units carry a per-unit emphasis —
   * stronger than the number lines/brackets, which are untouched —
   * so a child can point-count the ten the song says is still ten.
   * The emphasis is a class on the unit nodes themselves, never a
   * box drawn around them (a box would merge them into one blob
   * and double-box against the kept brackets). */
  ok(cq.includes('function singStillTen()') &&
     cq.includes('var handle = questAudio.playStillTen();'),
    'every play site routes through the sing wrapper (the transport call itself is unchanged)');
  ok(cq.includes('stillTenOpenedTen(countPlan)'),
    'the opened ten is captured from the move plan at move time');
  ok(cq.includes("!questAudio.stillTenPlayed()"),
    'capture arms only while the exercise song slot is unclaimed');
  ok(cq.includes("classList.add('still-ten-unit')") &&
     cq.includes("classList.remove('still-ten-unit')"),
    'emphasis is a per-unit class added and removed on the unit nodes');
  ok(!cq.includes('still-ten-box') && !cq.includes('stillTenBox'),
    'no container/box element is created for the emphasis (blob guard)');
  const cqc = read('cancellation-quest.css');
  ok(cqc.includes('.still-ten-unit'),
    'the unit emphasis style lives in the cancellation page sheet (both themes share .obj)');
  ok(/prefers-reduced-motion: reduce\)[^}]*\.still-ten-unit[^}]*animation: none/.test(cqc) ||
     /\.still-ten-unit[^}]*animation: none/.test(cqc.slice(cqc.indexOf('prefers-reduced-motion'))),
    'reduced motion: the emphasis is static (no pulse animation)');
  const qaSrc = read('quest-audio.js');
  ok(!qaSrc.includes('still-ten-unit') && !qaSrc.includes('stillTenUnit'),
    'the shared audio transport carries no emphasis code (five other songs untouched)');
  const qan = read('quantity-annotations.js');
  ok(!qan.includes('still-ten') && !qan.includes('stillTen'),
    'the number lines/brackets module is untouched by the emphasis');
  ok(cq.includes('function stillTenMoment(handle)'),
    'the win sequence waits for the final-move song moment (bounded gate)');
  ok(!cq.includes('stillTenFinal') && !cq.includes('stillTen:'),
    'no jingle flag is recorded for, or passed to, the celebration any more');
  ok(cq.includes('powerFollowUp = !!(opts && opts.powerFollowUp)') &&
     read('quest-planners.js').includes("powerFollowUp: kind === 'transfer'"),
    'follow-up practice rounds enter as transfer exercises under their own controller flag');
  ok(cq.includes("finished: function () { return celebrate({ power: true }); }"),
    'the guided lesson celebrates through the powerQuiet path (its exclusion seam)');
  const qa = read('quest-audio.js');
  ok(qa.includes('setJingleExercise'), 'audio layer exposes exercise scoping');
  ok(qa.includes("STILL_TEN_URL = songEntry('still-ten').url") &&
     require('./quest-songs').find((s) => s.key === 'still-ten').url === 'audio/still-ten.mp3',
    'shared asset path derives from the quest-songs table');
  ok(qa.includes("STILL_TEN_SESSION_KEY = songEntry('still-ten').claim") &&
     require('./quest-songs').find((s) => s.key === 'still-ten').claim === 'mathachoo:still-ten-played:',
    'Still Ten has its own session key, from the quest-songs table');
  ok(qa.includes("TEN_IN_ONE_SESSION_KEY = songEntry('ten-in-one').claim") &&
     require('./quest-songs').find((s) => s.key === 'ten-in-one').claim === 'mathachoo:ten-in-one-played:',
    'Ten in One session key unchanged, from the quest-songs table');
  ok(fs.existsSync(path.join(__dirname, 'audio', 'still-ten.mp3')) &&
     fs.statSync(path.join(__dirname, 'audio', 'still-ten.mp3')).size > 100000,
    'asset present at audio/still-ten.mp3');
  const qc = read('quest-celebration.js');
  ok(!qc.includes('stillTen') && !qc.includes('tenInOne') &&
     !qc.includes('jingleFirst') && !qc.includes('playStillTen') &&
     !qc.includes('playTenInOne'),
    'the celebration contains no jingle path at all — the song lives in the move path only');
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
  // Suspended context: the shared transport kicks ONE bounded
  // resume through the unlock machinery instead of giving up
  // instantly (the counting voices' recovery); a resumable
  // context revives and the song starts, claimed at the start.
  {
    const w = freshAudio({ ctxState: 'suspended' });
    const h = w.audio.playStillTen();
    ok(h, 'suspended but resumable context: the attempt returns a handle');
    ok(await h.promise === true, 'the bounded resume revives the context and the song starts');
    ok(w.audio.stillTenPlayed() === true, 'slot claimed at the actual start');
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
  // The handle cancel contract for a PENDING attempt:
  // cancel() aborts the deferred attempt outright — it never
  // starts after the drain, and the exercise slot stays
  // unclaimed.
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
  // (stopSpeech), plus the handle cancel contract.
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
/* The celebration carries no song. These cases present wins
 * WITH stale jingle flags (the pre-rework controllers passed
 * stillTen into present()) on a controller that even has both
 * jingle hooks installed: the performance must begin at its
 * ordinary time, with its own music scheduled, and neither
 * hook must ever be called — the flags are simply not read,
 * for every celebration kind, theme and motion setting. The
 * song itself is delivered by the controllers' move path;
 * the full-page drives further below pin that behaviour. */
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
  w.eval(read('theme-bundle-cars.js'));
  w.eval(read('theme-bundle-mermaids.js'));
  w.eval(read('theme-bundle-shared.js'));
  w.eval(read('theme-runtime.js'));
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
      return { promise: Promise.resolve(true),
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
  ok(stillCalls === 0 && tenCalls === 0,
    label + ': the celebration never calls a jingle hook');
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
  await celebrationCase({ present: { stillTen: true, theme: 'cars' } },
    'ordinary cars win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { stillTen: true, theme: 'mermaids' } },
    'ordinary mermaids win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { stillTen: true, theme: 'cars' }, reduced: true },
    'ordinary reduced-motion win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { stillTen: true, kind: 'super' } },
    'Super win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { stillTen: true, kind: 'power' } },
    'Power-kind win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { stillTen: true, kind: 'transfer' } },
    'transfer (Power follow-up) win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { stillTen: true,
      achievement: { stamp: 'regroup', discovery: { core: ['star', 'regroup'] } } } },
    'pattern discovery win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { stillTen: true,
      achievement: { stamp: 'regroup', completion: { core: ['regroup', 'star'], kind: 'invitation' } } } },
    'pattern completion win with a stale jingle flag: celebration only');
  await celebrationCase({ present: { tenInOne: true, theme: 'cars' } },
    'win carrying the other song\'s stale flag: celebration only');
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
const SONG_URL = 'audio/still-ten.mp3';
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
/* The emphasised units as (side, id) pairs: a unit's side is its
 * grid while it stands, and its stamped data-side once it has
 * been preserved into the corridor. */
function emphasisedUnits(t) {
  return Array.from(t.d.querySelectorAll('.still-ten-unit')).map((n) => {
    let side = null;
    if (n.closest('#left-grid')) side = 'left';
    else if (n.closest('#right-grid')) side = 'right';
    else if (n.closest('#corridor-pairs')) side = n.dataset.side || null;
    return side + ':' + n.dataset.id;
  }).sort();
}
function expectOpenedTen(t, side, lo, hi, label) {
  const want = [];
  for (let i = lo; i <= hi; i++) want.push(side + ':' + i);
  const got = emphasisedUnits(t);
  ok(got.length === 10, label + ': exactly ten units emphasised (got ' + got.length + ')');
  ok(JSON.stringify(got) === JSON.stringify(want.sort()),
    label + ': the emphasised units are exactly the opened ten ' +
    lo + '..' + hi + ' on the ' + side + ' (got ' + got.join(',') + ')');
  ok(Array.from(t.d.querySelectorAll('.still-ten-unit'))
    .every((n) => n.classList.contains('obj')),
    label + ': the emphasis sits on the unit nodes themselves, never a box or band');
}
async function finalMoves() {
  /* The owner's scenario, ordinary subtraction: 63 - 9
   * reaches its decomposition on the solving move; here
   * 52 - 3 by ones — the solving move (50 -> 49) opens a ten.
   * The song starts at the move; while it sounds, the win
   * sequence has NOT begun (no victory narration heard,
   * banner still hidden, phase still celebrating); when the
   * song ends, the narration follows it and the win
   * completes. */
  {
    const t = bootQuestPage(
      { kind: 'ordinary', operation: 'cancellation', a: 52, b: 3 }, null);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await driveMove(t, heard); // 52 -> 51
    await driveMove(t, heard); // 51 -> 50: lands on the ten, opens nothing
    ok(!heard.includes(SONG_URL), 'no song before the decomposing move');
    heard.length = 0;
    const song = await clickHoldingSong(t, heard); // 50 -> 49: final, decomposing
    ok(t.d.body.dataset.phase === 'celebrating',
      'while the song sounds the win sequence has not begun (phase still celebrating)');
    ok(t.d.querySelector('#celebrate-banner').hidden === true,
      'while the song sounds the celebration banner is not shown yet');
    ok(!heard.some((x) => String(x).includes(VICTORY_CLIP)),
      'no answer narration before the song ends');
    ok(t.w.sessionStorage.getItem(STILL_CLAIM + 'test-session:1') === '1',
      'the final move claims the exercise slot at the move');
    /* While the song sounds, its picture stands: the opened ten
     * (50 -> 49 breaks the ten 40..49) is emphasised unit by unit —
     * the 9 survivors in the left grid and the 1 cancelled unit in
     * the corridor — while the units cancelled by the earlier moves
     * (50, 51) and every right-side unit stay plain. */
    await flush();
    expectOpenedTen(t, 'left', 40, 49, 'final move, song sounding');
    song.onend();
    await drainUntil(t, heard,
      () => t.d.body.dataset.phase === 'complete' && !t.pending.length,
      'win sequence proceeds once the song ends');
    ok(t.d.querySelectorAll('.still-ten-unit').length === 0,
      'the emphasis is gone once the song ends and the win proceeds');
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
      { kind: 'ordinary', operation: 'cancellation', a: 52, b: 3 }, null);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await driveMove(t, heard); // 52 -> 51
    await driveMove(t, heard); // 51 -> 50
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
      { kind: 'ordinary', operation: 'cancellation', a: 52, b: 3 }, null);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await driveMove(t, heard); // 52 -> 51
    await driveMove(t, heard); // 51 -> 50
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
      { kind: 'ordinary', operation: 'cancellation', a: 52, b: 3 }, null);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await driveMove(t, heard); // 52 -> 51
    await driveMove(t, heard); // 51 -> 50
    heard.length = 0;
    const pageFetch = t.w.fetch;
    t.w.fetch = (url) => String(url).includes('still-ten')
      ? Promise.reject(new Error('offline')) : pageFetch(url);
    await driveMove(t, heard); // 50 -> 49: final, decomposing, asset unavailable
    ok(!heard.includes(SONG_URL), 'unavailable asset: no song');
    ok(heard.some((x) => String(x).includes(VICTORY_CLIP)),
      'narration proceeds with no added delay');
    ok(t.d.body.dataset.phase === 'complete', 'win completes with no added delay');
    t.close();
  }
  /* The same final move in the Mermaids theme: the emphasised
   * units are the same ten .obj nodes (the theme changes the
   * artwork, never the identities), and the emphasis clears
   * with the song exactly as in Cars. */
  {
    const t = bootQuestPage(
      { kind: 'ordinary', operation: 'cancellation', a: 52, b: 3 }, null, null, 'mermaids');
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await driveMove(t, heard); // 52 -> 51
    await driveMove(t, heard); // 51 -> 50
    heard.length = 0;
    const song = await clickHoldingSong(t, heard); // 50 -> 49: final, decomposing
    await flush();
    expectOpenedTen(t, 'left', 40, 49, 'mermaids final move, song sounding');
    song.onend();
    await drainUntil(t, heard,
      () => t.d.body.dataset.phase === 'complete' && !t.pending.length,
      'mermaids win sequence proceeds once the song ends');
    ok(t.d.querySelectorAll('.still-ten-unit').length === 0,
      'mermaids: the emphasis is gone once the song ends');
    t.close();
  }
  /* Claim interplay: this exercise's slot is already claimed
   * (an earlier eligible move in the same exercise sang — the
   * claim is pre-seeded under this exercise's identity), so
   * the final eligible move attempts and is refused at the
   * move: no second song, and the win proceeds at once. */
  {
    const t = bootQuestPage(
      { kind: 'ordinary', operation: 'cancellation', a: 52, b: 3 }, null,
      [STILL_CLAIM + 'test-session:1']);
    const heard = [];
    await drainUntil(t, heard, () => t.d.body.dataset.phase === 'ready', 'exercise rests ready');
    await driveMove(t, heard); // 52 -> 51
    await driveMove(t, heard); // 51 -> 50
    await driveMove(t, heard); // 50 -> 49: final, decomposing, slot already claimed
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
function bootQuestPage(active, obligation, preClaims, theme) {
  const dom = new JSDOM(read('cancellation-quest.html'),
    { url: 'https://example.org/test/cancellation-quest.html?theme=' + (theme || 'cars'), runScripts: 'outside-only', pretendToBeVisual: true });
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
    const song = await clickHoldingSong(t, heard); // 50 -> 49: intermediate decomposition
    ok(heard.filter((x) => x === 'audio/still-ten.mp3').length === 1,
      'intermediate eligible move in a follow-up round sings, despite the lesson claim');
    await flush();
    expectOpenedTen(t, 'left', 40, 49, 'intermediate move, song sounding');
    song.onend();
    /* The emphasis watcher polls on the same 100 ms cadence as
     * the moment gate: give it its ticks (the move itself had
     * already settled — an intermediate song never gates play). */
    for (let waited = 0; waited < 1000; waited += 50) {
      await flush();
      const u = t.pending.shift();
      if (u) { heard.push(u.text); if (u.onend) u.onend(); continue; }
      await t.vt.advance(50);
    }
    ok(t.d.body.dataset.phase === 'ready', 'intermediate move settled after the song');
    ok(t.d.querySelectorAll('.still-ten-unit').length === 0,
      'intermediate: the emphasis clears when the song ends, before the next move');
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
   * song plays at the move itself, before the round's win
   * sequence, and the celebration itself then proceeds. */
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
      'final eligible move in a follow-up round sings at the move');
    ok(heard.filter((x) => x === 'audio/still-ten.mp3').length === 1,
      'exactly one song for the follow-up final');
    ok(heard.indexOf('audio/still-ten.mp3') <
       heard.findIndex((x) => String(x).includes('victory-got-it')),
      'the follow-up final song precedes the answer narration');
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
  await openedTenTable();
  wiring();
  await playback();
  await delivery();
  await finalMoves();
  await followUps();
  console.log('Still Ten passed: ' + checks + ' checks — eligibility table ' +
    '(both themes, reduced + animated boots), genuine-move wiring, ' +
    'the opened-ten resolver and the song\'s per-unit countable emphasis ' +
    '(exactly the ten split units, both themes, clearing with the song), ' +
    'once-per-exercise playback independent of Ten in One, ' +
    'interruption/conflict/lifecycle rules, final-move delivery at ' +
    'the move moment with the win sequence gated behind the song ' +
    '(the celebration carrying no song at all), ' +
    'Power follow-up rounds eligible with an independent claim, ' +
    'and the guided Power lesson excluded.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
