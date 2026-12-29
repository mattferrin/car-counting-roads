'use strict';
/* Song windows and the dialog rule (Matt, 2026-12-24, device
 * build a92e183; dialog rule same day, superseding the
 * open-time claim):
 * ALL songs are treated the same — the opening song (Let's Find
 * Out Why) and the three move jingles (Ten in One, Still Ten,
 * Here to Stay).
 *
 * A COMMITTED answer closes that song's window for the
 * exercise (closeSongWindows, called from the keypad's 'ok'
 * commitment):
 *   - a sounding song fades/stops at once (its usual fade);
 *   - a pending / loading / deferred song is aborted AND its
 *     once-per-exercise window is closed (claimed), so it can
 *     never start later in that exercise;
 *   - answer entry, counting and narration never overlap it
 *     afterwards.
 * The same closure applies to the opening song when any
 * interaction, move or speech supersedes it: on device the song
 * was heard sounding over counting after a tap, because the
 * transport's only protections were per-path fades of the
 * then-current handle — an attempt faded while still pending
 * left its slot unclaimed, and a later re-trigger in the same
 * exercise could start the song after counting had begun.
 * Routine supersession of a MOVE jingle (narration / move
 * fades) is NOT a window closure: its slot stays unclaimed so a
 * later eligible move in the same exercise can still sing —
 * that distinction is pinned here too.
 *
 * A DIALOG VISIT is not a commitment (Matt, 2026-12-24): the
 * keypad opened and closed without a committed answer,
 * Parental settings, Privacy — a temporary interruption, not
 * a claim on the exercise's songs. Opening such a dialog
 * (openKeypad -> interruptSongWindows) cancels ONLY the
 * specific jingle instance already sounding or pending from
 * the move just made, and claims nothing: every unplayed
 * jingle keeps its slot, so it re-arms on dialog exit and a
 * later eligible trigger in the same exercise can still sing
 * it. Before this rule, openKeypad called closeSongWindows
 * and a child who peeked at the keypad and backed out
 * silently lost every unplayed jingle for the exercise.
 * Sections I/J/K pin the dialog rule; C/D/E now pin the
 * committed-answer surface they always exercised at the
 * transport level.
 *
 * Secondary (same device session): after leaving the app and
 * returning, the sound button painted the sound-off icon even
 * though the user's sound preference was on, because
 * audioDegradedShown stayed set until the next successful
 * sound. beginMove() and the return-from-background recovery
 * now clear it, so the button reads loading/ready — never
 * muted-looking — while recovery runs. */

const fs = require('node:fs');
const path = require('node:path');
const ROOT = __dirname;
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

let failures = 0, checks = 0;
function ok(cond, msg) {
  checks++;
  if (!cond) { failures++; console.error('FAIL: ' + msg); }
}

/* ---- mocked transport, mirroring find-out-why.test.cjs ---- */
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
  global.document = { hidden: false };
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
  global.fetch = (url) => { log.fetches.push(url); return Promise.resolve(
    { ok: true, arrayBuffer: async () => ({ url }) }); };
  delete require.cache[require.resolve('./quest-audio')];
  const QuestAudio = require('./quest-audio');
  const audio = QuestAudio.create({
    isSoundOn: () => true,
    isSoundAllowed: () => true
  });
  return { audio, log };
}
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
function closeWindows(w) {
  ok(typeof w.audio.closeSongWindows === 'function',
    'closeSongWindows is exposed by the transport');
  if (w.audio.closeSongWindows) w.audio.closeSongWindows();
}
function interruptWindows(w) {
  ok(typeof w.audio.interruptSongWindows === 'function',
    'interruptSongWindows is exposed by the transport');
  if (w.audio.interruptSongWindows) w.audio.interruptSongWindows();
}

async function main() {
  /* A. Opening song: a PENDING (deferred) attempt ended by a
   * tap (the controllers' fadeFindOutWhy surface) closes the
   * window — a later re-trigger in the same exercise must
   * never start it. This is the device overlap: song heard
   * sounding after the tap, over counting. */
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    w.audio.state.clipSources.push({ stop() {} }); // speech tail sounding
    const h = w.audio.playFindOutWhy();
    ok(h, 'A: deferred opening-song attempt is live');
    w.audio.fadeFindOutWhy(); // the tap
    w.audio.state.clipSources.length = 0; // speech drains
    ok(await h.promise === false, 'A: tapped pending attempt resolves not-started');
    await tick(300);
    ok(w.log.starts.length === 0, 'A: tapped pending attempt never starts');
    ok(w.audio.findOutWhyPlayed() === true,
      'A: the tap CLOSED the opening-song window for this exercise');
    ok(w.audio.playFindOutWhy() === null,
      'A: a re-trigger after the tap is refused — the song cannot start over counting');
    await tick(150);
    ok(w.log.starts.length === 0, 'A: still nothing sounded after the re-trigger attempt');
  }
  /* B. Opening song: counting beginning (beginMove) after a
   * pending attempt closes the window the same way. */
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    w.audio.state.clipSources.push({ stop() {} });
    const h = w.audio.playFindOutWhy();
    ok(h, 'B: deferred opening-song attempt is live');
    w.audio.beginMove(); // a move / counting begins
    w.audio.state.clipSources.length = 0;
    ok(await h.promise === false, 'B: pending attempt aborted by the move');
    ok(w.audio.findOutWhyPlayed() === true,
      'B: the move CLOSED the opening-song window for this exercise');
    ok(w.audio.playFindOutWhy() === null,
      'B: no start after counting has begun in this exercise');
  }
  /* C. Middle jingle SOUNDING + a committed answer
   * (closeSongWindows, the commitment surface): the song
   * fades/stops at once and cannot restart this exercise. */
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const h = w.audio.playTenInOne();
    ok(h && await h.promise === true, 'C: Ten in One sounding');
    const src = w.log.starts[0];
    closeWindows(w);
    ok(w.log.stops.some((s) => s.src === src),
      'C: a committed answer stops the sounding jingle at once');
    ok(w.audio.tenInOnePlaying() === false, 'C: jingle no longer playing');
    ok(w.audio.playTenInOne() === null,
      'C: the jingle cannot restart in this exercise after a committed answer');
  }
  /* D. Middle jingle PENDING (hasn't transitioned to singing
   * — the extremely fast click) + a committed answer: abort
   * it, close its window, it can never start later. */
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    w.audio.state.clipSources.push({ stop() {} }); // counting tail still sounding
    const h = w.audio.playTenInOne();
    ok(h, 'D: deferred Ten in One attempt is live (not yet singing)');
    closeWindows(w); // the commitment lands now
    w.audio.state.clipSources.length = 0; // counting tail drains
    ok(await h.promise === false, 'D: pending jingle aborted by the committed answer');
    await tick(300);
    ok(w.log.starts.length === 0,
      'D: the pending jingle never starts after a committed answer');
    ok(w.audio.tenInOnePlayed() === true,
      'D: the committed answer CLOSED the jingle window for this exercise');
    ok(w.audio.playTenInOne() === null,
      'D: no later trigger in this exercise can start it');
  }
  /* E. A committed answer BEFORE any jingle attempt closes
   * every song window for the exercise — and only that
   * exercise. */
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    closeWindows(w);
    ok(w.audio.playTenInOne() === null && w.audio.playStillTen() === null &&
       w.audio.playHereToStay() === null && w.audio.playFindOutWhy() === null,
      'E: after a committed answer, no song can start in this exercise');
    w.audio.setJingleExercise('journey:2');
    const h = w.audio.playTenInOne();
    ok(h && await h.promise === true,
      'E: the NEXT exercise starts with its windows open again');
  }
  /* F. Routine supersession is NOT a closure for the move
   * jingles: a pending Ten in One aborted by a narration fade
   * leaves its slot unclaimed, so a later eligible move in
   * the same exercise can still sing (pre-existing spec). */
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    w.audio.state.clipSources.push({ stop() {} });
    const h = w.audio.playTenInOne();
    ok(h, 'F: deferred Ten in One attempt is live');
    w.audio.fadeTenInOne(); // routine fade (narration supersession)
    w.audio.state.clipSources.length = 0;
    ok(await h.promise === false, 'F: routine fade aborts the pending attempt');
    ok(w.audio.tenInOnePlayed() === false,
      'F: routine fade leaves the move-jingle slot unclaimed');
    const h2 = w.audio.playTenInOne();
    ok(h2 && await h2.promise === true,
      'F: a later eligible move in the same exercise can still sing');
  }
  /* G. Secondary: beginMove clears the shown-degraded flag,
   * so after a backgrounding the sound button cannot stay
   * muted-looking until the next successful sound. */
  {
    const w = freshAudio();
    w.audio.state.audioDegraded = true;
    w.audio.state.audioDegradedShown = true;
    ok(w.audio.soundState() === 'unavailable',
      'G: precondition — degraded-shown paints unavailable (sound-off icon)');
    w.audio.beginMove();
    ok(w.audio.state.audioDegradedShown === false,
      'G: beginMove clears audioDegradedShown');
    ok(w.audio.soundState() !== 'unavailable',
      'G: after a move begins the button no longer reads unavailable');
  }
  /* I. DIALOG RULE (a): keypad opened and closed WITHOUT a
   * committed answer (openKeypad's interruptSongWindows, then
   * the visit simply ends — nothing is claimed, so exit needs
   * no re-arm step). A jingle SOUNDING from the move just made
   * stops; every UNPLAYED jingle keeps its slot and still
   * plays afterwards in the same exercise. */
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const h = w.audio.playTenInOne();
    ok(h && await h.promise === true, 'I: Ten in One sounding from the move just made');
    const src = w.log.starts[0];
    interruptWindows(w); // "I know!" — the keypad opens
    ok(w.log.stops.some((s) => s.src === src),
      'I: opening the dialog stops the sounding jingle instance at once');
    ok(w.audio.tenInOnePlaying() === false, 'I: the sounding instance is cancelled');
    /* The visit ends with no committed answer. The unplayed
     * jingles were never claimed, so they still play. */
    ok(w.audio.stillTenPlayed() === false && w.audio.hereToStayPlayed() === false &&
       w.audio.findOutWhyPlayed() === false,
      'I: the dialog visit claimed no unplayed jingle');
    const h2 = w.audio.playStillTen();
    ok(h2 && await h2.promise === true,
      'I: an unplayed jingle still plays after the dialog visit');
    const stillSrc = w.log.starts[1];
    if (stillSrc && stillSrc.onended) stillSrc.onended(); // it ends, its sound drains
    const h3 = w.audio.playFindOutWhy();
    ok(h3 && await h3.promise === true,
      'I: the unplayed opening song still plays after the dialog visit');
  }
  /* I2. DIALOG RULE (a, pending case): a jingle PENDING from
   * the move just made is aborted by the dialog opening, but
   * its slot is NOT claimed — a later eligible move in the
   * same exercise can still sing it. This is the exact loss
   * the blanket closeSongWindows caused. */
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    w.audio.state.clipSources.push({ stop() {} }); // counting tail still sounding
    const h = w.audio.playTenInOne();
    ok(h, 'I2: deferred Ten in One attempt is live (not yet singing)');
    interruptWindows(w); // the keypad opens
    w.audio.state.clipSources.length = 0; // counting tail drains
    ok(await h.promise === false, 'I2: the pending instance is cancelled by the dialog opening');
    await tick(300);
    ok(w.log.starts.length === 0, 'I2: the cancelled instance never starts');
    ok(w.audio.tenInOnePlayed() === false,
      'I2: the pending jingle slot was NOT claimed by the dialog visit');
    const h2 = w.audio.playTenInOne();
    ok(h2 && await h2.promise === true,
      'I2: a later eligible move in the same exercise can still sing it');
  }
  /* J. DIALOG RULE (b): a committed answer is not a dialog
   * visit. The keypad sequence — interrupt at the open, claim
   * at the commitment (keypadPress 'ok' -> closeSongWindows)
   * — ends in exactly the pre-rule answer-entry state: no
   * song can start afterwards in this exercise. */
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const h = w.audio.playTenInOne();
    ok(h && await h.promise === true, 'J: Ten in One sounding from the move just made');
    interruptWindows(w); // the keypad opens
    closeWindows(w); // the child commits an answer
    ok(w.audio.playTenInOne() === null && w.audio.playStillTen() === null &&
       w.audio.playHereToStay() === null && w.audio.playFindOutWhy() === null,
      'J: after a committed answer, no song can start in this exercise (unchanged)');
    w.audio.setJingleExercise('journey:2');
    const h2 = w.audio.playTenInOne();
    ok(h2 && await h2.promise === true,
      'J: the NEXT exercise starts with its windows open again');
  }
  /* K. DIALOG RULE (c): Parental settings / Privacy visits.
   * The shared adult-nav overlay is the one settings/privacy
   * surface on every page; it holds no audio transport and no
   * claim surface at all, so a visit can at most interrupt —
   * and interruption claims nothing. Pin both halves: the
   * source carries no window-closing call, and an
   * interruption during a visit leaves every unplayed jingle
   * playable afterwards. */
  {
    const nav = read('adult-nav.js');
    ok(!nav.includes('closeSongWindows') && !nav.includes('markPlayed') &&
       !nav.includes('closeTenInOne') && !nav.includes('closeFindOutWhy'),
      'K: the shared Parental settings / Privacy overlay never closes a song window');
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const h = w.audio.playHereToStay();
    ok(h && await h.promise === true, 'K: Here to Stay sounding from the move just made');
    const src = w.log.starts[0];
    interruptWindows(w); // the most a dialog visit may do
    ok(w.log.stops.some((s) => s.src === src),
      'K: the visit cancels the sounding instance');
    ok(w.audio.tenInOnePlayed() === false && w.audio.stillTenPlayed() === false &&
       w.audio.findOutWhyPlayed() === false,
      'K: the visit claimed no unplayed jingle');
    const h2 = w.audio.playTenInOne();
    ok(h2 && await h2.promise === true,
      'K: an unplayed jingle still plays after the settings/privacy visit');
  }
  /* H. Controller wiring (source pins, both Solve quests). */
  {
    const qa = read('quest-audio.js');
    ok(qa.includes('closeSongWindows:closeSongWindows'),
      'H: quest-audio exports closeSongWindows');
    ok(qa.includes('interruptSongWindows:interruptSongWindows'),
      'H: quest-audio exports interruptSongWindows');
    const keypadSrc = read('quest-keypad.js');
    for (const f of ['addition-quest.js', 'cancellation-quest.js']) {
      const src = read(f);
      /* openKeypad is single-source in quest-keypad.js (slice 8).
       * Dialog rule: its open-time call is the interruption
       * (cancel the instance of the moment, claim nothing); the
       * closeSongWindows claim lives at the commitment in
       * keypadPress — pin both halves of the wiring. */
      const open = keypadSrc.slice(keypadSrc.indexOf('function openKeypad('),
        keypadSrc.indexOf('function closeKeypad('));
      ok(open.includes('interruptSongWindows') && !open.includes('closeSongWindows'),
        f + ': opening the keypad interrupts the jingles and claims no song window');
      const press = keypadSrc.slice(keypadSrc.indexOf('function keypadPress('),
        keypadSrc.indexOf('return {', keypadSrc.indexOf('function keypadPress(')));
      ok(press.includes('closeSongWindows'),
        f + ': a committed answer (keypadPress ok) closes the song windows');
      /* applySuperToCurrentProblem is single-source in
       * quest-super.js (slice 11); its openKeypad(true) auto-open
       * moved verbatim inside the shared body — pin intent
       * unchanged: the auto-opens per quest are onClipsReady's
       * (still in the controller) and quest-super.js's Super
       * openings. Since the 2026-12-28 promise screen there are
       * three of the latter — applySuperToCurrentProblem's
       * preview-dialog shortcut, showSuperPromise's no-overlay
       * fallback, and dismissSuperPromise (the promise's go tap
       * IS the exercise's opening, not a solve-independently
       * click) — and EVERY openKeypad call in quest-super.js
       * must be an auto-open, so no Super opening can ever
       * claim the opening song's window. */
      const superSrc = read('quest-super.js');
      const superOpens = superSrc.match(/openKeypad\([^)]*\)/g) || [];
      ok((src.match(/openKeypad\(true\)/g) || []).length === 1 &&
         superOpens.length === 3 &&
         superOpens.every((c) => c === 'openKeypad(true)') &&
         open.includes('autoOpen !== true'),
        f + ': a Super exercise auto-open is not a solve-independently click (opening song keeps its window)');
      const vis = src.slice(src.indexOf("addEventListener('visibilitychange'"),
        src.indexOf("addEventListener('visibilitychange'") + 1400);
      ok(vis.includes('audioDegradedShown = false'),
        f + ': return-from-background recovery clears the shown-degraded flag');
    }
  }

  console.log('song-window: ' + (checks - failures) + '/' + checks + ' checks passed');
  if (failures) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
