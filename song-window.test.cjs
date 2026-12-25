'use strict';
/* Song-window closure (Matt, 2026-12-24, device build a92e183):
 * ALL songs are treated the same — the opening song (Let's Find
 * Out Why) and the three move jingles (Ten in One, Still Ten,
 * Here to Stay). Clicking to solve independently ("I know!" /
 * opening the keypad / entering an answer) closes that song's
 * window for the exercise:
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
      return Promise.resolve({ duration: 18.1, sampleRate: 48000,
        length: 868800, numberOfChannels: 2, getChannelData: () => new Float32Array(8) });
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
  /* C. Middle jingle SOUNDING + solve independently
   * (closeSongWindows, the answer-entry surface): the song
   * fades/stops at once and cannot restart this exercise. */
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    const h = w.audio.playTenInOne();
    ok(h && await h.promise === true, 'C: Ten in One sounding');
    const src = w.log.starts[0];
    closeWindows(w);
    ok(w.log.stops.some((s) => s.src === src),
      'C: solving independently stops the sounding jingle at once');
    ok(w.audio.tenInOnePlaying() === false, 'C: jingle no longer playing');
    ok(w.audio.playTenInOne() === null,
      'C: the jingle cannot restart in this exercise after answer entry');
  }
  /* D. Middle jingle PENDING (hasn't transitioned to singing
   * — the extremely fast click) + solve independently: abort
   * it, close its window, it can never start later. */
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    w.audio.state.clipSources.push({ stop() {} }); // counting tail still sounding
    const h = w.audio.playTenInOne();
    ok(h, 'D: deferred Ten in One attempt is live (not yet singing)');
    closeWindows(w); // the fast "I know!" click lands now
    w.audio.state.clipSources.length = 0; // counting tail drains
    ok(await h.promise === false, 'D: pending jingle aborted by answer entry');
    await tick(300);
    ok(w.log.starts.length === 0,
      'D: the pending jingle never starts after answer entry');
    ok(w.audio.tenInOnePlayed() === true,
      'D: answer entry CLOSED the jingle window for this exercise');
    ok(w.audio.playTenInOne() === null,
      'D: no later trigger in this exercise can start it');
  }
  /* E. Answer entry BEFORE any jingle attempt closes every
   * song window for the exercise — and only that exercise. */
  {
    const w = freshAudio();
    w.audio.setJingleExercise('journey:1');
    closeWindows(w);
    ok(w.audio.playTenInOne() === null && w.audio.playStillTen() === null &&
       w.audio.playHereToStay() === null && w.audio.playFindOutWhy() === null,
      'E: after answer entry, no song can start in this exercise');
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
  /* H. Controller wiring (source pins, both Solve quests). */
  {
    const qa = read('quest-audio.js');
    ok(qa.includes('closeSongWindows:closeSongWindows'),
      'H: quest-audio exports closeSongWindows');
    const keypadSrc = read('quest-keypad.js');
    for (const f of ['addition-quest.js', 'cancellation-quest.js']) {
      const src = read(f);
      /* openKeypad is single-source in quest-keypad.js (slice 8);
       * its closeSongWindows call moved verbatim inside the
       * shared body — pin intent unchanged. */
      const open = keypadSrc.slice(keypadSrc.indexOf('function openKeypad('),
        keypadSrc.indexOf('function openKeypad(') + 1100);
      ok(open.includes('closeSongWindows'),
        f + ': opening the keypad (answer entry) closes the song windows');
      /* applySuperToCurrentProblem is single-source in
       * quest-super.js (slice 11); its openKeypad(true) auto-open
       * moved verbatim inside the shared body — pin intent
       * unchanged: the two auto-opens per quest are onClipsReady's
       * (still in the controller) and applySuperToCurrentProblem's
       * (now in quest-super.js). */
      const superSrc = read('quest-super.js');
      ok((src.match(/openKeypad\(true\)/g) || []).length +
         (superSrc.match(/openKeypad\(true\)/g) || []).length === 2 &&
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
