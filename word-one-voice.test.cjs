'use strict';
/* Word Solve — ONE VOICE AT A TIME at Word's door,
 * as the audit finds it (Matt, 2027-01-01; the rule
 * is Shape Solve's, adopted here from the single
 * source, with this door's entries classified by
 * their own settled rulings):
 *
 *   - HOLD-TAKING (narration): the stage-4 blend and
 *     the guide's Hear again replay. While either
 *     sounds, the door's tap speech (a letter key's
 *     sound or name, a word chip's chant, a guided
 *     tap) yields at the door: dropped, never queued,
 *     the narration never cut; the instant it
 *     settles, taps speak again exactly as they did.
 *   - BEGINS (supersede, never hold): the two submit
 *     responses — correct and rival alike — and the
 *     question chant. Word's post-submit sequences
 *     are interruptible BY DESIGN (Matt, 2026-12-29:
 *     a tap during the sequence is heard and
 *     pre-empts, and the party lands the interrupted,
 *     songless kind — the framing suite's Drives F
 *     and G pin it at the page for the rival and the
 *     correct response respectively), so a response
 *     takes no hold: it only supersedes, releasing
 *     any hold standing at its begin, like every
 *     other begin through this door.
 *
 * The hold itself is single-sourced in
 * narration-hold.js (ONE home for all three Solve
 * doors; its own pins live in narration-hold.test.cjs).
 * What this suite pins is THIS door's adoption:
 *   - the blend and the replay take the hold through
 *     the shared module's narrate() wrap and release
 *     it exactly once at their end, on the completion
 *     path and on the cut path alike;
 *   - the tap entries yield while the hold stands
 *     (settling at once, loading and sounding
 *     nothing), and a burst queues no backlog;
 *   - both responses behave as begins at the door:
 *     a tap during either is heard and pre-empts it
 *     (its end fires interrupted, exactly once), and
 *     either landing during a standing hold releases
 *     that hold at its begin;
 *   - a question begin supersedes (arrival rule,
 *     constraint 3): the question chant — Hear
 *     again's replay path — landing during a held
 *     blend sounds at once; the blend's end fires
 *     exactly once at the begin; the replay is never
 *     queued behind the bound or dropped;
 *   - the door's stop (and so the channel's, and the
 *     page stopSpeech a Sing start's preemption runs
 *     through) releases the hold with the chain;
 *   - the hold is bounded by the shared namespace
 *     bound, shortened here the way suites shorten
 *     SolveParty's;
 *   - and the page's standing-token discipline
 *     (adopted 2027-01-02, closing the seam the
 *     convergence recorded): Word's tap call sites
 *     once pre-bumped the chant token the channel's
 *     step guard reads as its cut signal, so a
 *     yielded tap ended a multi-clip held narration
 *     at its next clip boundary; the tap entries now
 *     pass the standing token, like Count's and
 *     Shapes' pages, and the blend window drive
 *     pins the blend running out whole past them.
 *
 * Method: the real door and the real letter channel
 * over a fake AudioContext whose sources the suite
 * ends by hand (the narration window is exactly as
 * long as the suite holds it) and a fetch stub that
 * hands every clip invented bytes tagged with its URL,
 * so speech is counted at the sources that actually
 * started, by the clip they carry. The page's token
 * discipline is modelled as the page keeps it: every
 * entry call carries a freshly bumped token, and
 * tap entries carry the standing one. Run with
 * NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 10));

function bootDoor(boundMs) {
  const dom = new JSDOM('<!doctype html><body></body>', {
    url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'outside-only'
  });
  const w = dom.window;
  for (const f of ['tap-speech-dedupe.js', 'narration-hold.js',
    'reading-word-clips.js', 'reading-letter-clips.js',
    'reading-voice-warm.js', 'reading-words.js',
    'reading-plans.js', 'reading-letter-channel.js',
    'reading-voices.js']) {
    w.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
  }
  if (boundMs) w.NarrationHold.BOUND_MS = boundMs;
  const sounded = [];
  const live = [];
  function FakeSource() { this.buffer = null; this.onended = null; }
  FakeSource.prototype.connect = function () {};
  FakeSource.prototype.disconnect = function () {};
  FakeSource.prototype.start = function () {
    sounded.push(this.buffer && this.buffer.url);
    live.push(this);
  };
  FakeSource.prototype.stop = function () {
    const f = this.onended;
    if (f) { this.onended = null; f(); }
  };
  function FakeCtx() { this.state = 'running'; this.destination = {}; }
  FakeCtx.prototype.resume = function () {
    this.state = 'running'; return Promise.resolve();
  };
  FakeCtx.prototype.close = function () {
    this.state = 'closed'; return Promise.resolve();
  };
  FakeCtx.prototype.decodeAudioData = function (bytes) {
    return Promise.resolve({ duration: 0.4, url: bytes.__url });
  };
  FakeCtx.prototype.createBufferSource = function () {
    return new FakeSource();
  };
  w.AudioContext = FakeCtx;
  w.fetch = function (url) {
    const bytes = new ArrayBuffer(8);
    bytes.__url = url;
    return Promise.resolve({
      ok: true, arrayBuffer: () => Promise.resolve(bytes) });
  };
  /* The page's token discipline, modelled as the page
   * keeps it (2027-01-02): a BEGIN carries a freshly
   * bumped token (T), a TAP entry carries the standing
   * one (S) — the door reads the current token through
   * chantToken either way. */
  let tok = 0;
  const door = w.ReadingVoices.create({
    soundOn: () => true, chantToken: () => tok,
    bumpToken: () => ++tok,
    report: () => {}, onSound: () => {} });
  const T = () => ++tok;
  const S = () => tok;
  const endOne = async () => {
    const src = live.shift();
    ok(!!src, 'a clip is sounding to end');
    src.stop();
    await tick();
  };
  const untilSounded = async (n) => {
    for (let i = 0; i < 100 && sounded.length < n; i++) await tick(5);
    eq(sounded.length >= n, true, 'a clip started sounding');
  };
  return { w, door, T, S, sounded, live, endOne, untilSounded };
}

/* The door's own contract, undisturbed: with no tap
 * landing in the window, the blend runs out whole —
 * unit sounds, then the whole word — and settles
 * plainly, and taps speak again after it. */
async function blendRunsWhole() {
  const { w, door, T, S, sounded, endOne, untilSounded } = bootDoor();
  let letterEnd = null;
  door.speakLetter(S(), 'sound', 'kuh', null,
    (cut) => { letterEnd = cut; }, null);
  await untilSounded(1);
  ok(/letter-sound-kuh\.mp3$/.test(sounded[0]),
    'baseline: a letter key speaks its sound when no narration stands');
  await endOne();
  eq(letterEnd, false, 'baseline: the letter’s end settles clean');

  const hammer = w.ReadingWords.wordById('hammer');
  let blendEnds = 0, blendCut = null;
  door.speakBlend(T(), hammer,
    (cut) => { blendEnds++; blendCut = cut; }, null);
  await untilSounded(2);
  ok(/letter-sound-huh\.mp3$/.test(sounded[1]),
    'the blend opens with its first unit sounding');
  for (let i = 0; i < 40 && !blendEnds; i++) await endOne();
  eq(blendEnds, 1, 'the blend settles its end exactly once');
  eq(blendCut, false, 'undisturbed: the blend ends plainly, not cut');
  ok(sounded.some((u) => /word-hammer\.mp3$/.test(u)),
    'the blend’s whole word sounded inside the window, uncut');
  door.speakLetter(S(), 'sound', 'kuh', null, () => {}, null);
  await untilSounded(sounded.length + 1);
  ok(/letter-sound-kuh\.mp3$/.test(sounded[sounded.length - 1]),
    'after the blend: the same tap speaks again');
  await endOne();
}

/* The window itself: while the blend sounds, the
 * tap entries yield at the door (settling at once,
 * sounding and loading nothing) and a burst queues
 * no backlog — and the blend runs out WHOLE past
 * them. That last clause is the page's standing-
 * token discipline (2027-01-02): the tap entries
 * carry the token the blend's own begin bumped to,
 * so the channel's step guard never reads a cut.
 * (Before the page adopted it, the taps' pre-bump
 * ended the blend at its next clip boundary — the
 * seam this drive pinned as friction until it
 * landed; the single-clip replay was immune either
 * way, having no next boundary.) */
async function blendWindowYields() {
  const { w, door, T, S, sounded, endOne, untilSounded } = bootDoor();
  const hammer = w.ReadingWords.wordById('hammer');
  let blendEnds = 0, blendCut = null;
  door.speakBlend(T(), hammer,
    (cut) => { blendEnds++; blendCut = cut; }, null);
  await untilSounded(1);
  ok(/letter-sound-huh\.mp3$/.test(sounded[0]),
    'the blend opens with its first unit sounding');

  let yielded = 0;
  door.speakLetter(S(), 'sound', 'ah', null, () => { yielded++; }, null);
  door.speakWord(S(), 'cat', () => { yielded++; }, null, null);
  for (let i = 0; i < 3; i++) {
    door.speakLetter(S(), 'name', 'c', null, () => { yielded++; }, null);
  }
  await tick();
  eq(yielded, 5, 'window: every yielded tap settles at once');
  eq(sounded.length, 1, 'window: the yielded taps and the burst sound nothing');

  await endOne(); // the first unit ends; the step guard reads the standing token
  await tick();
  eq(blendEnds, 0,
    'standing token: the blend does NOT settle at the boundary — the yielded taps cut nothing');
  for (let i = 0; i < 40 && !blendEnds; i++) await endOne();
  eq(blendEnds, 1, 'standing token: the blend settles its end exactly once, at its own end');
  eq(blendCut, false,
    'standing token: the blend ends plainly, not cut — the page’s taps pass the standing token (2027-01-02)');
  ok(sounded.some((u) => /word-hammer\.mp3$/.test(u)),
    'standing token: the blend’s whole word sounds past the yielded taps');
  const settledCount = sounded.length;
  await tick(30);
  eq(sounded.length, settledCount,
    'after the window: the burst never replays as a backlog');
  door.speakLetter(T(), 'sound', 'kuh', null, () => {}, null);
  await untilSounded(settledCount + 1);
  ok(/letter-sound-kuh\.mp3$/.test(sounded[sounded.length - 1]),
    'after the blend: taps speak again — the hold released at the settle');
  await endOne();
}

/* The guide's Hear again replay holds the same way:
 * a letter tap yields inside its (short) window and
 * speaks again at its settle. */
async function replayHolds() {
  const { door, T, sounded, endOne, untilSounded } = bootDoor();
  let replayEnds = 0;
  door.speakReplay(T(), 'c', 'kuh', 'girl',
    () => { replayEnds++; });
  await untilSounded(1);
  ok(/tap-letter-c\.mp3$/.test(sounded[0]),
    'the replay opens with its instruction phrase sounding');
  let yielded = false;
  door.speakLetter(T(), 'sound', 'ah', null,
    () => { yielded = true; }, null);
  await tick();
  eq(yielded, true, 'replay window: the yielded tap settles at once');
  eq(sounded.length, 1, 'replay window: the yielded tap sounds nothing');
  await endOne();
  eq(replayEnds, 1, 'the replay settles its end exactly once');
  door.speakLetter(T(), 'sound', 'ah', null, () => {}, null);
  await untilSounded(2);
  ok(/letter-sound-ah\.mp3$/.test(sounded[1]),
    'after the replay: taps speak again');
  await endOne();
}

/* The correct response is a BEGIN (the header's
 * classification; the framing suite's Drive G at the
 * door): a letter tap landing during it is HEARD —
 * it sounds, and pre-empts the response, whose end
 * fires interrupted exactly once. */
async function correctIsABegin() {
  const { w, door, T, sounded, endOne, untilSounded } = bootDoor();
  const cat = w.ReadingWords.wordById('cat');
  let responseEnds = 0, responseCut = null;
  door.speakCorrectResponse(T(), cat, 0,
    (cut) => { responseEnds++; responseCut = cut; }, null, null, null);
  await untilSounded(1);
  ok(/\/praise-good\.mp3$/.test(sounded[0]),
    'the response opens with its praise sounding');
  door.speakLetter(T(), 'sound', 'ah', null, () => {}, null);
  await untilSounded(2);
  ok(/letter-sound-ah\.mp3$/.test(sounded[1]),
    'response window: the tap is HEARD during the correct response — no yield here');
  await tick(30);
  eq(responseEnds, 1, 'response window: the pre-empted response settles its end exactly once');
  eq(responseCut, true, 'response window: the tap pre-empts the response (its end is a cut)');
  await endOne();
}

/* The rival response is the same kind of begin
 * (Drive F at the door), and as a begin it
 * supersedes: landing while a blend's hold stands,
 * it releases that hold at its begin — the blend's
 * end fires exactly once — and takes none. */
async function rivalIsABegin() {
  const { w, door, T, sounded, endOne, untilSounded } = bootDoor();
  let rivalEnds = 0, rivalCut = null;
  door.speakRivalResponse(T(), 'city',
    (cut) => { rivalEnds++; rivalCut = cut; }, null, 'almost-city');
  await untilSounded(1);
  ok(/\/almost-city\.mp3$/.test(sounded[0]),
    'the rival response opens with its almost line sounding');
  door.speakLetter(T(), 'sound', 'sss', null, () => {}, null);
  await untilSounded(2);
  ok(/letter-sound-sss\.mp3$/.test(sounded[1]),
    'rival window: the tap is HEARD during the rival response — no yield here');
  await tick(30);
  eq(rivalEnds, 1, 'rival window: the pre-empted response settles its end exactly once');
  eq(rivalCut, true, 'rival window: the tap pre-empts the response (its end is a cut)');
  await endOne();

  const hammer = w.ReadingWords.wordById('hammer');
  let blendEnds = 0;
  door.speakBlend(T(), hammer, () => { blendEnds++; }, null);
  await untilSounded(sounded.length + 1);
  let rivalEnds2 = 0;
  door.speakRivalResponse(T(), 'city',
    () => { rivalEnds2++; }, null, 'almost-city');
  await tick(30);
  eq(blendEnds, 1,
    'rival as begin: the standing hold’s blend settles exactly once at the begin');
  for (let i = 0; i < 40 && !rivalEnds2; i++) await endOne();
  eq(rivalEnds2, 1, 'rival as begin: the rival response settles its own end once');
  door.speakLetter(T(), 'sound', 'sss', null, () => {}, null);
  await untilSounded(sounded.length + 1);
  ok(/letter-sound-sss\.mp3$/.test(sounded[sounded.length - 1]),
    'rival as begin: no hold lingered behind it — taps speak');
  await endOne();
}

/* A question begin supersedes (constraint 3): Hear
 * again's replay — the question chant — landing
 * during a held blend sounds at once as a begin, and
 * the cut blend's end fires exactly once at the
 * begin; the hold does not outlive it. */
async function beginSupersedes() {
  const { w, door, T, S, sounded, endOne, untilSounded } = bootDoor();
  const hammer = w.ReadingWords.wordById('hammer');
  let blendEnds = 0;
  door.speakBlend(T(), hammer, () => { blendEnds++; }, null);
  await untilSounded(1);
  const cat = w.ReadingWords.wordById('cat');
  let chantEnds = 0;
  door.speakChantFor(T(), cat, 0, () => { chantEnds++; }, null, null);
  await tick(30);
  eq(blendEnds, 1,
    'supersede: the cut blend’s end fires exactly once, at the begin');
  ok(sounded.length > 1,
    'supersede: the replay sounds at once — never queued, never dropped');
  for (let i = 0; i < 40 && !chantEnds; i++) await endOne();
  eq(chantEnds, 1, 'supersede: the replay settles its own end once');
  door.speakLetter(S(), 'sound', 'kuh', null, () => {}, null);
  await untilSounded(sounded.length + 1);
  ok(/letter-sound-kuh\.mp3$/.test(sounded[sounded.length - 1]),
    'supersede: after the replay, taps speak — no hold lingered');
  await endOne();
}

/* The door's stop releases the hold with the chain:
 * the preemption stop IS the one release. */
async function stopReleases() {
  const { w, door, T, sounded, endOne, untilSounded } = bootDoor();
  const hammer = w.ReadingWords.wordById('hammer');
  let blendEnds = 0;
  door.speakBlend(T(), hammer, () => { blendEnds++; }, null);
  await untilSounded(1);
  let yielded = false;
  door.speakLetter(T(), 'sound', 'ah', null,
    () => { yielded = true; }, null);
  await tick();
  eq(yielded, true, 'stop: a tap yields while the blend stands');
  door.stop();
  await tick(30);
  eq(blendEnds, 1, 'stop: the stopped blend’s end fires exactly once');
  door.speakLetter(T(), 'sound', 'ah', null, () => {}, null);
  await untilSounded(sounded.length + 1);
  ok(/letter-sound-ah\.mp3$/.test(sounded[sounded.length - 1]),
    'stop: after the door stops, taps speak — the hold left with the chain');
  await endOne();
}

/* The hold is bounded by the shared namespace bound:
 * a chain that never settles (its clip never ends —
 * the dead-audio hang) keeps the voice only for the
 * bound, never for the page's life. */
async function holdIsBounded() {
  const { w, door, T, sounded, untilSounded } = bootDoor(250);
  const hammer = w.ReadingWords.wordById('hammer');
  door.speakBlend(T(), hammer, () => {}, null);
  await untilSounded(1);
  let yielded = false;
  door.speakLetter(T(), 'sound', 'ah', null,
    () => { yielded = true; }, null);
  await tick();
  eq(yielded, true, 'bounded hold: a tap yields while the hung blend is young');
  eq(sounded.length, 1, 'bounded hold: the yielded tap sounds nothing');
  await tick(500);
  door.speakLetter(T(), 'sound', 'ah', null, () => {}, null);
  await untilSounded(2);
  ok(/letter-sound-ah\.mp3$/.test(sounded[1]),
    'bounded hold: past the bound the voice is free again, chain or no chain');
  door.stop();
}

(async () => {
  await blendRunsWhole();
  await blendWindowYields();
  await replayHolds();
  await correctIsABegin();
  await rivalIsABegin();
  await beginSupersedes();
  await stopReleases();
  await holdIsBounded();
  console.log(`word-one-voice.test.cjs: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
