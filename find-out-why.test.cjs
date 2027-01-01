'use strict';
/* Let's Find Out Why — the start-of-exercise song for Solve.
 *
 * Coverage:
 *  - wiring: the shared-transport surface in quest-audio.js
 *    (own asset, own per-exercise claim, the longer tap-to-end
 *    fade passed to createJingle), the start trigger in both
 *    Solve controllers (newProblem's tail, guarded against
 *    display boards and mid-exercise restores; the guided
 *    Power lesson is included since 2026-12-31), the
 *    any-button tap-to-end click listener in
 *    both controllers, and the absence of any wiring in
 *    Explore, the celebration, the Power of Ten lesson module
 *    and the inverse board module (its stage changes funnel
 *    through the controllers' newProblem);
 *  - playback (quest-audio.js, mocked transport): once per
 *    exercise under the song's OWN claim, keyed to the
 *    exercise identity the controllers supply
 *    (setJingleExercise); the warm call sites that land its
 *    load ahead of the first exercise (boot preload gate,
 *    win sequence) and the warm contract (one load kicked,
 *    nothing started, nothing claimed, no latch on failure);
 *    independence from the move songs'
 *    claims; the transport no-overlap discipline; suitable-
 *    opportunity checks (mute, parental allow, hidden page,
 *    suspended context), silent skip + unclaimed slot when
 *    the asset is unavailable, the pending-attempt cancel
 *    contract, the ~0.4s tap-to-end fade (handle fade, handle
 *    cancel and the fadeFindOutWhy surface all peter out over
 *    the same 0.4s — where the move songs fade in 0.15s /
 *    cancel in 0.06s), and fade on continuation / new
 *    narration / mute / page hide (beginMove / stopSpeech /
 *    playFragment entry);
 *  - full-page drives: an ordinary Addition exercise and an
 *    ordinary Subtraction exercise each sing once at the
 *    beginning (the song is sounding over the fresh board,
 *    a move tap stops it, later moves never restart it), the
 *    next exercise after Next sings again under its own
 *    identity, a reload of an untouched exercise (claim
 *    already written, but no move made and no answer
 *    entered) replays it as if new — its claim resets on
 *    the untouched restore — while a reload with board
 *    progress restored does not replay it, a Power follow-up (transfer) round
 *    sings at its beginning, the guided Power of Ten lesson
 *    sings at its beginning like every other exercise
 *    (2026-12-31: Matt directed the standard frame songs
 *    for every kind, superseding the PR #67 withholding
 *    this suite pinned until now), a replayed presentation board does not
 *    sing, and an inverse pair sings at stage 1 and again at
 *    the in-place stage 2 under the second stage's own
 *    identity.
 * Mocked transport / jsdom establish control flow, not device
 * audio fidelity; the fade's feel is a device verdict. */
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

const SONG_URL = 'audio/lets-find-out-why-a-major.mp3';
const CLAIM = 'mathachoo:find-out-why-played:/test/#';

/* ================= wiring (source) ================= */
function wiring() {
  const qa = read('quest-audio.js');
  ok(qa.includes("FIND_OUT_WHY_URL = songEntry('find-out-why').url") &&
     require('./quest-songs').find((s) => s.key === 'find-out-why').url === 'audio/lets-find-out-why-a-major.mp3',
    'shared asset path derives from the quest-songs table');
  /* The frame table (2026-12-31): one declared place maps
   * each exercise kind to its opening and closing song;
   * today every kind names the standard pair. */
  {
    const QS = require('./quest-songs');
    ok(QS.frameFor('standard').opening === 'find-out-why' &&
       QS.frameFor('standard').closing === 'look-again' &&
       QS.frameFor('power').opening === 'find-out-why' &&
       QS.frameFor('power').closing === 'look-again',
      'frame table: every kind names the standard opening and closing songs');
    ok(QS.frameFor('anything-else') === QS.frameFor('standard'),
      'frame table: an unknown kind falls back to the standard frame');
    for (const f of ['addition-quest.js', 'cancellation-quest.js']) {
      ok(read(f).includes("window.QuestSongs.frameFor(powerChallenge ? 'power' : 'standard')"),
        f + ': the celebration song binding reads the kind\u2019s closing song from the frame table');
    }
  }
  ok(qa.includes("FIND_OUT_WHY_SESSION_KEY = songEntry('find-out-why').claim") &&
     require('./quest-songs').find((s) => s.key === 'find-out-why').claim === 'mathachoo:find-out-why-played:',
    'the start song has its own session key, from the quest-songs table');
  ok(qa.includes('FIND_OUT_WHY_FADE_SEC = 0.4'), 'the tap-to-end fade is 0.4s');
  ok(qa.includes("createJingle(FIND_OUT_WHY_URL, FIND_OUT_WHY_SESSION_KEY,"),
    'the start song is a createJingle instance on the shared transport');
  ok(qa.includes("'find-out-why', { fadeSec: FIND_OUT_WHY_FADE_SEC, cancelSec: FIND_OUT_WHY_FADE_SEC,") &&
     qa.includes('closeOnFade: true, owedOnUnlock: true })'),
    'its fade() and cancel() both use the longer tap-to-end fade, and any supersession closes its window (closeOnFade); a load-time attempt that died against a never-running context is owed a retry at the first unlocking gesture (owedOnUnlock)');
  ok(qa.includes('transportOpts && transportOpts.fadeSec') &&
     qa.includes('transportOpts && transportOpts.cancelSec'),
    'createJingle takes per-song fade durations, defaulting to the move songs\' 0.15s / 0.06s');
  ok(qa.includes('findOutWhyJingle.scopeExercise(id)'),
    'setJingleExercise scopes the start song alongside the move songs');
  ok(qa.includes('function fadeJingles() { fadeTenInOne(); fadeStillTen(); fadeHereToStay(); fadeLookAgain(); fadeFindOutWhy(); fadeInverseCues(); }'),
    'fadeJingles fades the start song with the others — the Power family is dominant and stands on no shared sweep');
  ok(qa.includes('playFindOutWhy:playFindOutWhy') && qa.includes('warmFindOutWhy:warmFindOutWhy') &&
     qa.includes('fadeFindOutWhy:fadeFindOutWhy') && qa.includes('findOutWhyPlayed:findOutWhyPlayed') &&
     qa.includes('findOutWhyPlaying:findOutWhyPlaying') && qa.includes('FIND_OUT_WHY_URL:FIND_OUT_WHY_URL') &&
     qa.includes('FIND_OUT_WHY_FADE_SEC:FIND_OUT_WHY_FADE_SEC'),
    'quest-audio exports the full start-song surface');
  ok(fs.existsSync(path.join(__dirname, 'audio', 'lets-find-out-why-a-major.mp3')) &&
     fs.statSync(path.join(__dirname, 'audio', 'lets-find-out-why-a-major.mp3')).size > 100000,
    'asset present at audio/lets-find-out-why-a-major.mp3');
  /* startExerciseSong / beginSongDance / stopSongDance /
   * applySongDanceBeat are single-source in quest-song-dance.js
   * (slice 10); the pins for the moved bodies read that module,
   * intent unchanged — the call-site pins below still read the
   * controllers. */
  const sd = read('quest-song-dance.js');
  for (const f of ['addition-quest.js', 'cancellation-quest.js']) {
    const src = read(f);
    ok(sd.includes('function startExerciseSong(untouchedRestore, kind)'), f + ': start trigger helper present');
    ok(sd.includes('questAudio.playFindOutWhy()'), f + ': trigger attempts the song');
    ok(sd.includes('questAudio.setJingleExercise(currentExerciseId())'),
      f + ': trigger scopes the song to the current exercise first');
    ok(sd.includes('window.QuestSongs.frameFor(kind)'),
      f + ': the trigger reads the kind\u2019s opening song from the one declared frame table (quest-songs.js FRAME)');
    ok(src.includes("startExerciseSong(!!opts.resume && !restoredBoard && !answerEntered(),") &&
       src.includes("opts.powerChallenge ? 'power' : 'standard'"),
      f + ': newProblem tail trigger — every kind sings (the guided Power lesson included since 2026-12-31), mid-exercise restores excluded, untouched restores marked for the claim reset');
    ok(read('quest-keypad.js').includes('function answerEntered()') &&
       sd.includes('questAudio.resetFindOutWhyClaim()'),
      f + ': untouched-restore detection (no answer entered; answerEntered single-source in quest-keypad.js, slice 8) and the claim reset are wired');
    ok(src.includes("document.addEventListener('click', function (e) {") &&
       !src.includes("t.closest && t.closest('button')") && src.includes('questAudio.fadeFindOutWhy()'),
      f + ': any-tap tap-to-end click listener present — the trigger is the interaction, not a <button> element (the board\u2019s cars and counting/quantity cards are plain elements; 2026-12-31)');
    ok(sd.includes('FIND_OUT_WHY_BEAT_MS = 574'),
      f + ': the beat grid is 574ms (~104 BPM)');
    ok(sd.includes('function beginSongDance(durationMs)') &&
       sd.includes('function stopSongDance()') &&
       sd.includes('if (started) beginSongDance(handle.durationMs);'),
      f + ': the dance begins from the transport handle\'s start resolution, anchored to actual playback');
    ok(sd.includes('if (reducedMotion()) return;'),
      f + ': reduced motion never dances');
    ok(src.includes('stopSongDance(); // the tap ends the dance with the song'),
      f + ': a button tap stops the dance with the song');
    ok(src.includes("stopSongDance(); // a new problem ends any previous exercise's beat dance"),
      f + ': a new problem stops any previous dance');
    ok(src.split('startExerciseSong(').length - 1 === 1 &&
       sd.split('startExerciseSong(').length - 1 === 1,
      f + ': exactly one definition (in quest-song-dance.js, slice 10) and one trigger call site (the newProblem tail)');
  }
  /* Warming (2026-12-25, entry-song device fix): the opening
   * song is the one song whose trigger is an exercise's first
   * instant, so it is warmed ahead of that instant at the two
   * shared points that precede a first exercise — the boot
   * preload gate (page load; precedes the entry pattern step)
   * and the win sequence (precedes every later pattern step).
   * The move songs warm during counting and Look Again at the
   * exercise's start and at the win; the opening song's warm
   * was exported by the transport but had no caller at all, so
   * on a cold page its fetch+decode began only at the first
   * exercise's presentation and landed mid-exercise. */
  const qb = read('quest-boot.js');
  const gateBody = qb.slice(qb.indexOf('function startPreloadGate()'),
    qb.indexOf('startPreloadGate: startPreloadGate'));
  ok(gateBody.includes('if (deps.questAudio.warmFindOutWhy) deps.questAudio.warmFindOutWhy();'),
    'the boot preload gate warms the opening song as the page opens (both quests, one shared factory)');
  const ws = read('win-sequence.js');
  const celebrateBody = ws.slice(ws.indexOf('async function celebrate(opts)'),
    ws.indexOf('function presentCommitted'));
  ok(celebrateBody.includes('if (deps.questAudio().warmLookAgain) deps.questAudio().warmLookAgain();') &&
     celebrateBody.includes('if (deps.questAudio().warmFindOutWhy) deps.questAudio().warmFindOutWhy();'),
    'the win sequence warms the next exercise\'s opening song beside the celebration song');
  const qc = read('quest-celebration.js');
  ok(!qc.includes('findOutWhy') && !qc.includes('find-out-why'),
    'the celebration has no start-song handling — the song belongs to exercise beginnings only');
  const base = read('counting-base.css');
  ok(base.includes('.equation.eq-dancing > span.eq-featured') &&
     base.includes('.equation.eq-dancing.eq-accent > span') &&
     base.includes('perspective(300px) translateY(-.09em) rotateY(-15deg) rotate(-2deg) scale(1.07)'),
    'counting-base.css carries the gentle transform-only dance (featured wave + phrase accent), angled in depth');
  ok(base.includes('@media (prefers-reduced-motion: reduce)'),
    'the dance CSS is reduced-motion guarded');
  ok(!read('free-play-controller.js').includes('eq-dancing') &&
     !read('free-play-controller.js').includes('songDance'),
    'Explore has no beat-dance wiring');
  for (const f of ['free-play-controller.js', 'free-play-board.js',
                   'power-of-ten.js', 'inverse-quest.js']) {
    const src = read(f);
    ok(!src.includes('findOutWhy') && !src.includes('find-out-why') &&
       !src.includes('lets-find-out-why-a-major'),
      f + ' has no start-song wiring of its own (Explore / the Power lesson module / the inverse board module — the controllers\u2019 deal triggers the song for every kind, lessons included)');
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
      return Promise.resolve({ duration: 19.163, sampleRate: 48000,
        length: 919824, numberOfChannels: 2, getChannelData: () => new Float32Array(8) });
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
    ok(w.audio.FIND_OUT_WHY_FADE_SEC === 0.4 &&
       w.audio.FIND_OUT_WHY_FADE_SEC >= 0.35 && w.audio.FIND_OUT_WHY_FADE_SEC <= 0.5,
      'exported tap-to-end fade is 0.4s, inside the 350-500ms range');
    w.audio.setJingleExercise('journey:1');
    const h = w.audio.playFindOutWhy();
    ok(h, 'suitable opportunity returns a handle');
    ok(await h.promise === true, 'song starts');
    ok(h.started && h.durationMs === 19163, 'duration reported from the decoded asset (19.163s)');
    ok(w.log.starts.length === 1, 'exactly one source started');
    ok(w.log.fetches.filter((u) => u === SONG_URL).length === 1,
      'fetched the shared asset path');
    ok(w.audio.findOutWhyPlayed() === true, 'exercise slot claimed at start');
    ok([...storage.map.keys()].some((k) => k.includes('/test/') && k.includes('find-out-why') && k.includes('journey:1')),
      'claim stored, scoped to the serving directory and the exercise');
    ok(w.audio.playFindOutWhy() === null, 'a second attempt in the same exercise is refused');
    const restored = w.QuestAudio.create({ isSoundOn: () => true, isSoundAllowed: () => true });
    restored.setJingleExercise('journey:1');
    ok(restored.findOutWhyPlayed() === true, 'restored instance reads the same exercise claim');
    ok(restored.playFindOutWhy() === null, 'restored presentation of the same exercise cannot replay it');
    restored.setJingleExercise('journey:2');
    ok(restored.findOutWhyPlayed() === false, 'next exercise in the session starts unclaimed');
    const h2 = restored.playFindOutWhy();
    ok(h2 && await h2.promise === true, 'second exercise in the session gets the song');
    ok(restored.playFindOutWhy() === null, 'second exercise: second attempt refused');
    ok(w.log.starts.length === 2, 'exactly one start per exercise across the session');
    restored.setJingleExercise('journey:1');
    ok(restored.findOutWhyPlayed() === true, 'first exercise claim still reads claimed');
  }
  // No exercise identity supplied: session-wide fallback.
  {
    const w = freshAudio();
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === true, 'unscoped: first attempt plays');
    ok(w.audio.playFindOutWhy() === null, 'unscoped: second attempt refused (session fallback)');
  }
  // Independence from the move songs, both orders.
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const ht = w.audio.playTenInOne();
    ok(ht && await ht.promise === true, 'ten in one plays first');
    ok(w.audio.findOutWhyPlayed() === false, 'start-song slot untouched by ten in one');
    w.log.starts[0].onended();
    const hf = w.audio.playFindOutWhy();
    ok(hf && await hf.promise === true, 'start song plays later in the same exercise');
    ok([...storage.map.keys()].filter((k) => k.includes('played')).length === 2,
      'two distinct claim keys stored');
  }
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const hf = w.audio.playFindOutWhy();
    ok(hf && await hf.promise === true, 'start song plays first');
    ok(w.audio.tenInOnePlayed() === false && w.audio.stillTenPlayed() === false &&
       w.audio.hereToStayPlayed() === false,
      'move-song slots untouched by the start song');
  }
  // No-overlap discipline: a move song attempted while the
  // start song sounds defers and never overlaps; and the
  // start song attempted while speech sounds defers too.
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const hf = w.audio.playFindOutWhy();
    ok(hf && await hf.promise === true, 'no-overlap case: start song sounding');
    const ht = w.audio.playTenInOne();
    ok(ht, 'move song attempted while the start song sounds returns a deferred handle');
    ok(w.log.starts.length === 1, 'no overlap: move song has not started');
    w.log.starts[0].onended();
    ok(await ht.promise === true, 'move song starts once the start song ends');
    ok(w.log.starts.length === 2, 'exactly one start each, never overlapping');
  }
  // Muted: silent skip, slot unclaimed; unmuting can still use it.
  {
    const w = freshAudio({ soundOn: false });
    ok(w.audio.playFindOutWhy() === null, 'muted: no handle');
    ok(w.log.fetches.length === 0, 'muted: no fetch');
    ok(w.audio.findOutWhyPlayed() === false, 'muted: slot unclaimed');
    w.setSound(true);
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === true, 'unmuted later attempt plays');
  }
  // Parental sound restriction: same discipline.
  {
    const w = freshAudio({ allowed: false });
    ok(w.audio.playFindOutWhy() === null, 'parentally disallowed: no handle');
    ok(w.audio.findOutWhyPlayed() === false, 'disallowed: slot unclaimed');
    w.setAllowed(true);
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === true, 'allowed later attempt plays');
  }
  // Hidden page: no stale queue; visible later attempt plays.
  {
    const w = freshAudio({ hidden: true });
    ok(w.audio.playFindOutWhy() === null, 'hidden page: no handle');
    ok(w.audio.findOutWhyPlayed() === false, 'hidden: slot unclaimed');
    global.document.hidden = false;
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === true, 'visible later attempt plays');
  }
  // Suspended context: the shared transport kicks ONE bounded
  // resume through the unlock machinery instead of giving up
  // instantly (the discipline the Look Again fix gave all five
  // songs). A resumable context revives and the song starts,
  // claimed at the start. On a fresh load a gesture-less resume
  // cannot flip a real context to running, so the accepted
  // first-load skip is unchanged there — the attempt simply
  // aborts unclaimed at its window, and any tap fades/cancels
  // a still-pending attempt before it could sound late.
  {
    const w = freshAudio({ ctxState: 'suspended' });
    const h = w.audio.playFindOutWhy();
    ok(h, 'suspended but resumable context: the attempt returns a handle');
    ok(await h.promise === true, 'the bounded resume revives the context and the song starts');
    ok(w.audio.findOutWhyPlayed() === true, 'slot claimed at the actual start');
  }
  // Asset unavailable: skip silently, slot unclaimed, retry works.
  {
    const w = freshAudio({ fetch: () => Promise.reject(new Error('offline')) });
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === false, 'unavailable asset resolves not-started');
    ok(w.audio.findOutWhyPlayed() === false, 'failed start does not claim the exercise slot');
    ok(w.log.starts.length === 0, 'nothing sounded');
    w.setFetch((url) => Promise.resolve({ ok: true, arrayBuffer: async () => ({ url }) }));
    const h2 = w.audio.playFindOutWhy();
    ok(h2 && await h2.promise === true, 'recovered asset plays at the next attempt');
    ok(w.log.starts.length === 1, 'exactly one start after recovery');
  }
  // The handle cancel contract for a PENDING attempt.
  {
    const w = freshAudio();
    w.audio.state.clipSources.push({ stop() {} });
    const h = w.audio.playFindOutWhy();
    ok(h, 'pending case: deferred attempt live');
    h.cancel();
    ok(await h.promise === false, 'handle cancel aborts the pending attempt');
    w.audio.state.clipSources.length = 0;
    await new Promise((r) => setTimeout(r, 200));
    ok(w.log.starts.length === 0, 'cancelled pending attempt never starts');
    ok(w.audio.findOutWhyPlayed() === false, 'slot unclaimed after the pending cancel');
  }
  // THE TAP-TO-END FADE: a sounding start song peters out
  // over 0.4s — via the handle fade, via the handle cancel,
  // and via the fadeFindOutWhy surface the controllers'
  // any-button listener calls. The move songs keep their
  // short 0.15s fade / 0.06s cancel for contrast.
  for (const ender of ['fade', 'cancel', 'surface']) {
    const w = freshAudio();
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === true, ender + ': song playing');
    const src = w.log.starts[0];
    if (ender === 'fade') h.fade();
    else if (ender === 'cancel') h.cancel();
    else w.audio.fadeFindOutWhy();
    const stop = w.log.stops.find((s) => s.src === src);
    ok(!!stop, ender + ': source stopped');
    ok(Math.abs(stop.at - 0.45) < 1e-9,
      ender + ': stop scheduled after the 0.4s fade (+0.05 tail), saw ' + stop.at);
    ok(w.log.ramps.some((r) => r.v < 0.01 && Math.abs(r.t - 0.4) < 1e-9),
      ender + ': gain ramped to zero over exactly 0.4s');
    ok(w.audio.findOutWhyPlaying() === false, ender + ': no longer playing');
    ok(w.audio.playFindOutWhy() === null,
      ender + ': a faded song never restarts for that exercise (slot claimed)');
  }
  {
    const w = freshAudio();
    const ht = w.audio.playTenInOne();
    ok(ht && await ht.promise === true, 'contrast case: move song playing');
    const src = w.log.starts[0];
    ht.fade();
    const stop = w.log.stops.find((s) => s.src === src);
    ok(!!stop && Math.abs(stop.at - 0.2) < 1e-9,
      'contrast: the move songs keep their 0.15s fade (stop at 0.2), saw ' + (stop && stop.at));
  }
  // Fade on continuation (beginMove) and on mute/pagehide
  // (stopSpeech): both stop the sounding song with the 0.4s
  // ramp.
  for (const interrupt of ['beginMove', 'stopSpeech']) {
    const w = freshAudio();
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === true, interrupt + ': song playing');
    const src = w.log.starts[0];
    w.audio[interrupt]();
    const stop = w.log.stops.find((s) => s.src === src);
    ok(!!stop && Math.abs(stop.at - 0.45) < 1e-9,
      interrupt + ': source stopped after the 0.4s fade');
    ok(w.log.ramps.some((r) => r.v < 0.01), interrupt + ': gain faded toward zero');
    ok(w.audio.findOutWhyPlaying() === false, interrupt + ': no longer playing');
  }
  // New narration (playFragment entry) fades the song at once.
  {
    const w = freshAudio();
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === true, 'narration case: song playing');
    const src = w.log.starts[0];
    const p = w.audio.playFragment(
      { kind: 'boy', countSide: 'left', noSpeechFallback: true },
      'victory-got-it', w.audio.state.speechToken);
    ok(w.log.stops.some((s) => s.src === src),
      'new narration fades the song synchronously at fragment entry');
    await p.catch(() => {});
  }
  // Warming (2026-12-25): the boot gate and the win sequence
  // warm the opening song ahead of its exercise. A warm kicks
  // the load exactly once, starts nothing, claims nothing; the
  // exercise's own trigger then starts from the landed buffer
  // with no second fetch — the first exercise sings at its
  // first instant like every later one.
  {
    const w = freshAudio();
    w.audio.setJingleExercise('ex-warm');
    w.audio.warmFindOutWhy();
    w.audio.warmFindOutWhy();
    await flush();
    ok(w.log.fetches.filter((u) => u === SONG_URL).length === 1,
      'warm: the song load is kicked exactly once (a second warm is a no-op)');
    ok(w.log.starts.length === 0, 'warm: nothing starts');
    ok(w.audio.findOutWhyPlayed() === false &&
       ![...storage.map.keys()].some((k) => k.startsWith(CLAIM)),
      'warm: the exercise slot stays unclaimed');
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === true, 'warm: the exercise trigger starts the song');
    ok(w.log.fetches.filter((u) => u === SONG_URL).length === 1,
      'warm: the start reuses the warmed buffer — no second fetch');
    ok(w.audio.findOutWhyPlayed() === true,
      'warm: the claim lands at the start, as for an unwarmed start');
  }
  // A failed warm load never latches: the win-path re-warm
  // retries, and the retry's buffer serves the next exercise.
  {
    const w = freshAudio();
    w.audio.setJingleExercise('ex-warm-retry');
    w.setFetch(() => Promise.reject(new Error('offline')));
    w.audio.warmFindOutWhy();
    await flush();
    ok(w.log.starts.length === 0 && w.audio.findOutWhyPlayed() === false,
      'warm failure: nothing started, nothing claimed');
    w.setFetch((url) => Promise.resolve(
      { ok: true, arrayBuffer: async () => ({ url }) }));
    w.audio.warmFindOutWhy();
    await flush();
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === true,
      'warm failure: the re-warm retry lands and the song starts');
  }
}

/* ================= full-page drives ================= */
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
function bootQuestPage(page, active, obligation, opts) {
  opts = opts || {};
  const file = page === 'addition' ? 'addition-quest.html' : 'cancellation-quest.html';
  const dom = new JSDOM(read(file),
    { url: 'https://example.org/test/' + file + (opts.query || '?theme=cars'),
      runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.matchMedia = (q) => ({ matches: q && String(q).includes('prefers-reduced-motion')
    ? !opts.fullMotion : true });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  const vt = installVirtualTime(w);
  const pending = [];
  installCanonicalAudio(w, pending);
  for (const id of ['left-grid', 'right-grid']) {
    Object.defineProperty(d.getElementById(id), 'clientWidth', { value: 250, configurable: true });
  }
  w.__questProfile = 'default';
  const seedOpts = { path: '/test/', range: { lower: 0, upper: 100 },
    independentAnswers: true,
    session: opts.sessionOverride || seedJourney(active, obligation) };
  if (opts.operations) seedOpts.operations = opts.operations;
  else seedOpts.quest = page;
  seedQuest(w, seedOpts);
  for (const key of opts.preClaims || []) w.sessionStorage.setItem(key, '1');
  if (opts.applyStorage) opts.applyStorage(w);
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (['release-check.js', 'quest-clip-preload.js'].includes(filename)) continue;
    w.eval(read(filename));
  }
  Object.defineProperty(d, 'hidden', { value: false });
  const t = { w, d, vt, pending, songs: [], heard: [],
    close: () => dom.window.close() };
  return t;
}
/* One pump step: advance a little virtual time, then drain
 * pending audio. Song entries are collected into t.songs and
 * left sounding unless t.endSongs is set; everything else is
 * ended at once, as a listener would hear it finish. */
async function pump(t, ms) {
  let remaining = ms || 50;
  while (remaining > 0) {
    const step = Math.min(remaining, 50);
    await t.vt.advance(step);
    remaining -= step;
    await flush();
    let u;
    while ((u = t.pending.shift())) {
      if (u.text === SONG_URL) {
        t.songs.push(u);
        if (t.endSongs && u.onend) u.onend();
      } else {
        t.heard.push(u.text);
        if (u.onend) u.onend();
      }
    }
    await flush();
  }
}
async function until(t, pred, label, cap) {
  for (let elapsed = 0; elapsed < (cap || 90000); elapsed += 50) {
    if (pred()) return;
    await pump(t, 50);
  }
  ok(pred(), label);
}
function claimKeys(t) {
  const keys = [];
  for (let i = 0; i < t.w.sessionStorage.length; i++) {
    const k = t.w.sessionStorage.key(i);
    if (k && k.indexOf('mathachoo:find-out-why-played:') === 0) keys.push(k);
  }
  return keys;
}
function dumpStorage(w) {
  const snap = { session: {}, local: {} };
  for (let i = 0; i < w.sessionStorage.length; i++) {
    const k = w.sessionStorage.key(i); snap.session[k] = w.sessionStorage.getItem(k);
  }
  for (let i = 0; i < w.localStorage.length; i++) {
    const k = w.localStorage.key(i); snap.local[k] = w.localStorage.getItem(k);
  }
  return snap;
}
function applySnap(w, snap) {
  for (const [k, v] of Object.entries(snap.local)) w.localStorage.setItem(k, v);
  for (const [k, v] of Object.entries(snap.session)) w.sessionStorage.setItem(k, v);
}

async function drives() {
  /* (a) Ordinary Addition 10+3: the song starts once over
   * the fresh board; a move tap stops it (its source is
   * stopped, the fade scheduled by the transport); it never
   * restarts in the exercise, not even at the celebration;
   * and the next exercise after Next sings again under its
   * own identity. */
  {
    const t = bootQuestPage('addition',
      { kind: 'ordinary', operation: 'addition', a: 10, b: 3 }, null);
    await until(t, () => t.d.body.dataset.phase === 'ready' && t.songs.length >= 1,
      'addition: exercise rests ready with the song sounding');
    ok(t.songs.length === 1, 'addition: start song heard exactly once at the beginning');
    ok(t.w.sessionStorage.getItem(CLAIM + 'test-session:1') === '1',
      'addition: claim written under the exercise id');
    ok(t.d.querySelector('#left-num').textContent === '10' &&
       t.d.querySelector('#right-num').textContent === '3',
      'addition: board shows the fresh problem while the song sounds');
    const songSrc = t.songs[0].source;
    ok(songSrc && !songSrc.stopped, 'addition: song is sounding before any tap');
    const btn = t.d.querySelector('.choice-btn');
    ok(!!btn, 'addition: a move choice is offered');
    btn.click();
    await flush();
    ok(songSrc.stopped === true, 'addition: the move tap stops the song (tap-to-end fade)');
    await until(t, () => t.d.body.dataset.phase === 'ready', 'addition: move settles');
    ok(t.songs.length === 1, 'addition: no restart after the move');
    t.endSongs = true;
    for (let i = 0; i < 24 && t.d.body.dataset.phase !== 'complete'; i++) {
      const b = [...t.d.querySelectorAll('.choice-btn')].find((x) => !x.disabled);
      if (!b) { await pump(t, 100); continue; }
      b.click();
      await until(t, () => ['ready', 'complete'].includes(t.d.body.dataset.phase),
        'addition: solving move settles');
    }
    ok(t.d.body.dataset.phase === 'complete', 'addition: exercise completed');
    ok(t.songs.length === 1, 'addition: no song at the celebration');
    await until(t, () => {
      const r = t.d.querySelector('#review-next');
      return (r && !r.hidden && !r.disabled) || !t.d.querySelector('#new-mystery').disabled;
    }, 'addition: banner settles to review or continuation');
    const reviewNext = t.d.querySelector('#review-next');
    if (reviewNext && !reviewNext.hidden && !reviewNext.disabled) reviewNext.click();
    await until(t, () => !t.d.querySelector('#new-mystery').disabled,
      'addition: Next enabled after the celebration');
    t.d.querySelector('#new-mystery').click();
    await until(t, () => t.songs.length === 2 || t.w.__questForward,
      'addition: the next exercise begins');
    if (t.w.__questForward) {
      ok(true, 'addition: next exercise continues on the other Solve page (' +
        t.w.__questForward + ') — its beginning sings there under the same trigger');
    } else {
      ok(t.songs.length === 2, 'addition: the next exercise sings again');
      ok(claimKeys(t).length === 2, 'addition: two exercises, two claims');
    }
    t.close();
  }
  /* (b) Ordinary Subtraction 13-3: same shape on the
   * cancellation controller. */
  {
    const t = bootQuestPage('cancellation',
      { kind: 'ordinary', operation: 'cancellation', a: 13, b: 3 }, null);
    await until(t, () => t.d.body.dataset.phase === 'ready' && t.songs.length >= 1,
      'subtraction: exercise rests ready with the song sounding');
    ok(t.songs.length === 1, 'subtraction: start song heard exactly once at the beginning');
    ok(t.w.sessionStorage.getItem(CLAIM + 'test-session:1') === '1',
      'subtraction: claim written under the exercise id');
    const songSrc = t.songs[0].source;
    const btn = t.d.querySelector('.choice-btn');
    ok(!!btn, 'subtraction: a move choice is offered');
    btn.click();
    await flush();
    ok(songSrc.stopped === true, 'subtraction: the move tap stops the song (tap-to-end fade)');
    await until(t, () => t.d.body.dataset.phase === 'ready', 'subtraction: move settles');
    ok(t.songs.length === 1, 'subtraction: no restart after the move');
    t.close();
  }
  /* (c) Reloads of the same exercise: (c1) the claim is
   * already written but the exercise is UNTOUCHED (the song
   * played, no move made, no answer entered) — that is an
   * initial-state restore, so the claim resets and the song
   * replays as if new (Matt, 2026-12-24); (c2) board
   * progress was restored mid-exercise — that restore stays
   * silent. Both boot a fresh window on the exact storage
   * the first window left behind. */
  {
    const t = bootQuestPage('addition',
      { kind: 'ordinary', operation: 'addition', a: 10, b: 3 }, null);
    await until(t, () => t.d.body.dataset.phase === 'ready' && t.songs.length >= 1,
      'reload c1: exercise rests ready with the song sounding');
    ok(t.songs.length === 1, 'reload c1: song played in the first window');
    const snap = dumpStorage(t.w);
    t.close();
    const t2 = bootQuestPage('addition',
      { kind: 'ordinary', operation: 'addition', a: 10, b: 3 }, null,
      { applyStorage: (w) => applySnap(w, snap) });
    await until(t2, () => t2.d.body.dataset.phase === 'ready' && t2.songs.length >= 1,
      'reload c1: untouched restore rests ready with the song sounding again');
    ok(t2.songs.length === 1,
      'reload c1: the untouched restore replays the song (its claim reset on return)');
    ok(t2.w.sessionStorage.getItem(CLAIM + 'test-session:1') === '1',
      'reload c1: the replay re-claims the exercise slot at its start');
    t2.close();
  }
  {
    const t = bootQuestPage('addition',
      { kind: 'ordinary', operation: 'addition', a: 10, b: 3 }, null);
    await until(t, () => t.d.body.dataset.phase === 'ready' && t.songs.length >= 1,
      'reload c2: exercise rests ready with the song sounding');
    ok(t.songs.length === 1, 'reload c2: song played in the first window');
    const btn = t.d.querySelector('.choice-btn');
    btn.click();
    await until(t, () => t.d.body.dataset.phase === 'ready', 'reload c2: move settles');
    const leftAfter = t.d.querySelector('#left-num').textContent;
    const rightAfter = t.d.querySelector('#right-num').textContent;
    ok(leftAfter !== '10' || rightAfter !== '3', 'reload c2: the move changed the board');
    const snap = dumpStorage(t.w);
    t.close();
    const t2 = bootQuestPage('addition',
      { kind: 'ordinary', operation: 'addition', a: 10, b: 3 }, null,
      { applyStorage: (w) => applySnap(w, snap) });
    await until(t2, () => t2.d.body.dataset.phase === 'ready', 'reload c2: restored exercise rests ready');
    await pump(t2, 500);
    ok(t2.songs.length === 0, 'reload c2: mid-exercise restore does not replay the song');
    ok(t2.d.querySelector('#left-num').textContent === leftAfter &&
       t2.d.querySelector('#right-num').textContent === rightAfter,
      'reload c2: board restored where the child left it (' + leftAfter + '/' + rightAfter + ')');
    t2.close();
  }
  /* (d) Power follow-up (transfer) round 37-24 in
   * Subtraction: an ordinary exercise through the follow-up
   * path, so its beginning sings, claimed under the
   * transfer exercise's own identity. */
  {
    const t = bootQuestPage('cancellation',
      { kind: 'transfer', operation: 'cancellation', a: 37, b: 24 },
      { kind: 'transfer', operation: 'cancellation',
        problem: { operation: 'cancellation', a: 37, b: 24 } });
    await until(t, () => t.d.body.dataset.phase === 'ready' && t.songs.length >= 1,
      'transfer: round rests ready with the song sounding');
    ok(t.d.querySelector('#eq-a').textContent === '37' &&
       t.d.querySelector('#eq-b').textContent === '24',
      'transfer: follow-up problem on the board');
    ok(t.songs.length === 1, 'transfer: start song plays at the follow-up round\'s beginning');
    ok(t.w.sessionStorage.getItem(CLAIM + 'test-session:1') === '1',
      'transfer: claim made under the transfer exercise identity');
    t.close();
  }
  /* (e) The guided Power of Ten lesson itself (31-3): the
   * standard opening song sounds at its beginning, fetched,
   * started and claimed like any other exercise's arrival.
   * Until 2026-12-31 this section pinned the opposite —
   * the PR #67 withholding ("its own spoken questions own
   * the beginning"); Matt's 2026-12-31 direction gives
   * every exercise kind the same opening and closing
   * songs, so the lesson sings. The lesson still reaches
   * its first question underneath the song. */
  {
    const t = bootQuestPage('cancellation',
      { kind: 'power', operation: 'cancellation', a: 31, b: 3 },
      { kind: 'power', operation: 'cancellation',
        problem: { operation: 'cancellation', a: 31, b: 3 } });
    const panel = () => t.d.querySelector('.power-ten');
    await until(t, () => t.songs.length >= 1,
      'guided lesson: the opening song sounds at its beginning');
    ok(t.songs.length === 1, 'guided Power of Ten lesson: the song sounds exactly once');
    ok(claimKeys(t).length === 1, 'guided lesson: the start-song claim is written under its own identity');
    await until(t, () => panel() && !panel().hidden && panel().dataset.beat === 'question1',
      'guided lesson reaches its first question');
    t.close();
  }
  /* (f) Display/presentation boards are not beginnings: a
   * committed win replayed for review (newProblem with
   * display:true, reached via the journey presentation)
   * does not sing. Pinned at the wiring level plus this
   * boot: the seeded journey carries a presentation for a
   * completed exercise, and showing it writes no claim and
   * starts no song. */
  {
    const session = seedJourney(
      { kind: 'ordinary', operation: 'addition', a: 10, b: 3 }, null);
    session.journey.active = null;
    session.journey.presentation = { type: 'arithmetic',
      win: { id: 'test-session:0', kind: 'ordinary', operation: 'addition',
        a: 10, b: 3, theme: 'cars' } };
    const dom = new JSDOM(read('addition-quest.html'),
      { url: 'https://example.org/test/addition-quest.html?theme=cars',
        runScripts: 'outside-only', pretendToBeVisual: true });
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
      independentAnswers: true, session });
    for (const script of d.querySelectorAll('script[src]')) {
      const filename = new URL(script.src).pathname.split('/').pop();
      if (['release-check.js', 'quest-clip-preload.js'].includes(filename)) continue;
      w.eval(read(filename));
    }
    Object.defineProperty(d, 'hidden', { value: false });
    const t = { w, d, vt, pending, songs: [], heard: [], close: () => dom.window.close() };
    await pump(t, 3000);
    ok(t.songs.length === 0, 'presentation: a replayed win board does not sing');
    ok(claimKeys(t).length === 0, 'presentation: no start-song claim written');
    t.close();
  }

  /* (g) An inverse pair (10+3 on the Addition page, the
   * canonical fixed pair): stage 1 sings at its beginning;
   * solving it and tapping Next changes stage in place, and
   * stage 2 — a new exercise under its own identity —
   * sings again. Two beginnings, two claims. */
  {
    const session = freshSession(false);
    session.pattern = PatternVictories.createState();
    session.dueIn = 99; session.sincePower = 99;
    const t = bootQuestPage('addition',
      { kind: 'ordinary', operation: 'addition', a: 10, b: 3 }, null,
      { query: '?theme=cars&inverse=add',
        operations: { addition: true, cancellation: true },
        sessionOverride: session });
    await until(t, () => t.d.body.dataset.phase === 'ready' && t.songs.length >= 1,
      'inverse: stage 1 rests ready with the song sounding');
    ok(t.songs.length === 1, 'inverse: stage 1 sings at its beginning');
    ok(t.d.querySelector('.quantities').dataset.inverseStage === '1',
      'inverse: stage 1 on the board');
    ok(claimKeys(t).length === 1, 'inverse: one claim after stage 1');
    const move3 = t.d.querySelector('.choice-btn[data-choice-k="3"]');
    ok(!!move3, 'inverse: the full move is offered');
    move3.click();
    await until(t, () => t.d.body.dataset.phase === 'complete',
      'inverse: stage 1 completes', 120000);
    ok(t.songs.length === 1, 'inverse: no second song at the stage 1 celebration');
    await until(t, () => {
      const r = t.d.querySelector('#review-next');
      return (r && !r.hidden && !r.disabled) || !t.d.querySelector('#new-mystery').disabled;
    }, 'inverse: banner settles to review or continuation');
    const reviewNext = t.d.querySelector('#review-next');
    if (reviewNext && !reviewNext.hidden && !reviewNext.disabled) reviewNext.click();
    await until(t, () => !t.d.querySelector('#new-mystery').disabled,
      'inverse: Next enabled after stage 1');
    t.d.querySelector('#new-mystery').click();
    await until(t, () => t.songs.length >= 2, 'inverse: stage 2 sings at its beginning', 60000);
    ok(t.songs.length === 2, 'inverse: stage 2 sings again');
    ok(t.d.querySelector('.quantities').dataset.inverseStage === '2',
      'inverse: stage 2 on the same board');
    const keys = claimKeys(t);
    ok(keys.length === 2 && keys[0] !== keys[1],
      'inverse: two claims under the two stages\' own identities');
    t.close();
  }
  /* (h) The beat dance: while the song sounds, the equation
   * steps on the 574ms grid anchored to the song's actual
   * start — wave a → op → b → = → ?, a rest beat, one
   * all-together phrase accent, a rest, then the cycle
   * repeats. A button tap settles it with the song; the
   * song's natural end settles it too. No song → no dance;
   * reduced motion → the song plays but never dances. */
  function danceState(t) {
    const eqEl = t.d.querySelector('.equation');
    const els = [t.d.querySelector('#eq-a'),
      t.d.querySelector('.equation .op-sign'),
      t.d.querySelector('#eq-b'),
      t.d.querySelector('.equation .op:not(.op-sign)'),
      t.d.querySelector('#eq-q')];
    return {
      dancing: !!(eqEl && eqEl.classList.contains('eq-dancing')),
      accent: !!(eqEl && eqEl.classList.contains('eq-accent')),
      featured: els.findIndex((n) => n && n.classList.contains('eq-featured')),
    };
  }
  {
    const t = bootQuestPage('addition',
      { kind: 'ordinary', operation: 'addition', a: 10, b: 3 }, null,
      { fullMotion: true });
    await until(t, () => t.d.body.dataset.phase === 'ready' && t.songs.length >= 1 &&
      danceState(t).dancing, 'dance: exercise ready, song sounding, dance started');
    let s = danceState(t);
    ok(s.dancing && s.featured === 0 && !s.accent,
      'dance: beat 0 features the first operand, anchored to the song start');
    const expected = [1, 2, 3, 4, -1, -2, -1, 0];
    for (let i = 0; i < expected.length; i++) {
      await pump(t, 574);
      s = danceState(t);
      if (expected[i] === -2) {
        ok(s.dancing && s.accent && s.featured === -1,
          'dance: the phrase accent pulses everything together, nothing singled out');
      } else if (expected[i] === -1) {
        ok(s.dancing && !s.accent && s.featured === -1,
          'dance: beat ' + (i + 1) + ' rests — no element featured, no accent');
      } else {
        ok(s.dancing && !s.accent && s.featured === expected[i],
          'dance: beat ' + (i + 1) + ' features element ' + expected[i] + ' on the 574ms grid');
      }
    }
    const songSrc = t.songs[0].source;
    t.d.querySelector('#sound-toggle').click();
    await flush();
    s = danceState(t);
    ok(!s.dancing && s.featured === -1 && !s.accent,
      'dance: a button tap settles the dance at once, inside the tap-to-end fade');
    ok(songSrc.stopped === true, 'dance: the same tap stopped the song');
    t.close();
  }
  {
    const t = bootQuestPage('addition',
      { kind: 'ordinary', operation: 'addition', a: 10, b: 3 }, null,
      { fullMotion: true });
    await until(t, () => t.d.body.dataset.phase === 'ready' && t.songs.length >= 1 &&
      danceState(t).dancing, 'dance-end: song sounding, dance running');
    await pump(t, 1200);
    ok(danceState(t).dancing, 'dance-end: still dancing mid-song');
    if (t.songs[0].onend) t.songs[0].onend();
    await pump(t, 400);
    const s = danceState(t);
    ok(!s.dancing && s.featured === -1 && !s.accent,
      'dance-end: the song ending settles the dance to exact rest');
    t.close();
  }
  {
    // A claimed exercise presented again MID-exercise (board
    // progress restored) stays silent — the untouched-restore
    // reset does not apply — so there is no dance either.
    const t = bootQuestPage('addition',
      { kind: 'ordinary', operation: 'addition', a: 10, b: 3 }, null,
      { fullMotion: true, preClaims: [CLAIM + 'test-session:1'],
        applyStorage: (w) => w.sessionStorage.setItem(
          'mathachoo:board:quest-profile:/test/:default:test-session:1',
          JSON.stringify({ moves: [3] })) });
    await until(t, () => t.d.body.dataset.phase === 'ready',
      'dance-nosong: mid-exercise restore rests ready');
    await pump(t, 2500);
    ok(t.songs.length === 0, 'dance-nosong: the mid-exercise restore stays silent');
    const s = danceState(t);
    ok(!s.dancing && s.featured === -1 && !s.accent,
      'dance-nosong: no song, no dance');
    t.close();
  }
  {
    const t = bootQuestPage('addition',
      { kind: 'ordinary', operation: 'addition', a: 10, b: 3 }, null);
    await until(t, () => t.d.body.dataset.phase === 'ready' && t.songs.length >= 1,
      'dance-rm: the song plays under reduced motion');
    await pump(t, 1500);
    const s = danceState(t);
    ok(!s.dancing && s.featured === -1 && !s.accent,
      'dance-rm: reduced motion never dances');
    t.close();
  }
}

(async () => {
  wiring();
  await playback();
  await drives();
  console.log('Find Out Why passed: ' + checks + ' checks — wiring, ' +
    'once-per-exercise transport with the 0.4s tap-to-end fade, and ' +
    'full-page drives (ordinary addition + subtraction beginnings, ' +
    'next exercise, both reload shapes, Power follow-up included, ' +
    'guided Power lesson and presentation boards excluded, inverse ' +
    'pair singing at both stages, and the 574ms beat dance: the ' +
    'equation wave on the song\'s grid, tap/end settle, no dance ' +
    'without the song or under reduced motion).');
})().catch((e) => { console.error(e); process.exitCode = 1; });
