'use strict';
/* THE FINISHED SCREEN STANDS (Matt, 2027-01-02, the
 * ruling restated literally the same day): nothing
 * auto-continues on any finish — not the song's end,
 * not a Stop press, not the celebration performance's
 * end. The finished screen stands for as long as the
 * child cares to look at it; the child's own Continue
 * tap is what moves on to the pattern selection.
 *
 * The day's first build keyed the post-win landing on
 * the shared done() gate, whose final-celebration form
 * also waits for the celebration song to settle — so a
 * song's natural ending, and even a Stop press, could
 * move the screen by themselves (device reports,
 * 2027-01-02: the app advanced when the song finished,
 * and advanced when Stop was pressed). The decoupling
 * gave the shared celebration controller a performance
 * door — performanceDone() — resolving on the
 * performance term alone, and pointed both settle arms
 * at it. The amendment then cut the arms themselves:
 * the subjects' watcher (solve-party.js) and the
 * arithmetic review's arm (power-of-ten.js) are gone;
 * the pages' Next handlers' manual presentVisit path —
 * always live beside the watcher — is the only way the
 * visit lands, and the review Next's tap is the twins'
 * only way in. performanceDone() remains, unchanged,
 * as the performance's finish line for its other
 * readers; done() is unchanged for its other waiters.
 * A re-presentation (the seat's replay) mints a fresh
 * door; a superseded door settles as cancelled, so no
 * reader is left waiting on a performance that will
 * not finish.
 *
 * Pins here: the door's semantics at the controller
 * level (virtual time, a mocked song), and the subjects'
 * standing behaviour end-to-end on the real Count page
 * (the performance ends with the song still sounding;
 * the song ends early; a replay re-presents — in every
 * case the screen stands until the Next tap lands the
 * visit). The arithmetic side's standing pin lives in
 * sing-one-sing-math.test.cjs, beside the seat pins it
 * neighbours. Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { installVirtualTime } = require('./quest-test-harness.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

/* ============ the controller door (mocked song) ============ */
function fakeCtx() {
  const made = [];
  return {
    state: 'running', currentTime: 10, destination: {},
    made,
    createOscillator() {
      const o = { type: '', frequency: { setValueAtTime() {} },
        started: null, stopped: null,
        connect() {}, start(t) { o.started = t; },
        stop(t) { o.stopped = t; } };
      made.push(o); return o;
    },
    createGain() {
      return { gain: { value: 0.5, setValueAtTime() {},
        exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
        connect() {} };
    },
    resume() { this.state = 'running'; return Promise.resolve(); }
  };
}
function bootController(opts) {
  opts = opts || {};
  const dom = new JSDOM('<!DOCTYPE html><body><div id="celebrate-banner"></div>' +
    '<svg><symbol id="car-gold" viewBox="0 0 44 26"></symbol>' +
    '<symbol id="mermaid-teal" viewBox="0 0 460 266"></symbol></svg></body>',
    { url: 'https://example.test/test/addition-quest.html', runScripts: 'outside-only' });
  const w = dom.window, d = w.document;
  const vt = installVirtualTime(w);
  w.eval(read('little-treasures.js'));
  w.eval(read('theme-bundle-cars.js'));
  w.eval(read('theme-bundle-mermaids.js'));
  w.eval(read('theme-bundle-shared.js'));
  w.eval(read('theme-runtime.js'));
  w.eval(read('quest-celebration.js'));
  const QC = w.QuestCelebration;
  const ctx = fakeCtx();
  const song = { plays: 0, playing: false };
  const hooks = {
    banner: d.getElementById('celebrate-banner'),
    soundOn: () => true,
    audioContext: () => ctx,
    reducedMotion: () => false,
    seed: 42,
    celebrationSong: {
      play: () => {
        song.plays++;
        if (opts.playNullFirst && song.plays === 1) return null;
        song.playing = true;
        return { promise: Promise.resolve(true) };
      },
      isPlaying: () => song.playing,
      stop: () => { song.playing = false; }
    }
  };
  const controller = QC.createController(hooks);
  return { w, d, vt, QC, ctx, song, controller, close: () => w.close() };
}
function presentFinal(t) {
  const comp = t.controller.present({ kind: 'ordinary', theme: 'cars',
    finalCelebration: true, ready: Promise.resolve() });
  return comp;
}

async function doorSongStillSounding() {
  const t = bootController();
  const comp = presentFinal(t);
  const dur = comp.durationMs;
  ok(dur > 1000, 'Door: the drawn performance has a real duration');
  let perf = false, done = false;
  t.controller.performanceDone().then(() => { perf = true; });
  t.controller.done().then(() => { done = true; });
  const attempt = t.controller.playCelebrationSong();
  await t.vt.runUntil(() => t.song.plays === 1, { label: 'the song attempt fires' });
  ok(await attempt === true, 'Door: the song starts at the performance start');
  await t.vt.advance(Math.max(0, dur - 600));
  ok(!perf, 'Door: the performance door holds before the performance ends');
  await t.vt.advance(1500);
  ok(perf, 'Door: the performance door resolves as the performance ends, the song still sounding');
  ok(t.song.playing, 'Door: the song is still sounding over the settled performance');
  ok(!done, 'Door: done() still holds for the sounding song (its own waiters unchanged)');
  t.song.playing = false;
  await t.vt.runUntil(() => done, { label: 'done resolves at the song end' });
  ok(done, 'Door: done() resolves when the song ends');
  t.close();
}

async function doorSongEndsEarly() {
  const t = bootController();
  const comp = presentFinal(t);
  const dur = comp.durationMs;
  let perf = false, done = false;
  t.controller.performanceDone().then(() => { perf = true; });
  t.controller.done().then(() => { done = true; });
  const attempt = t.controller.playCelebrationSong();
  await t.vt.runUntil(() => t.song.plays === 1, { label: 'the song attempt fires' });
  ok(await attempt === true, 'Door/early end: the song starts');
  /* The song ends (or is stopped) well before the
   * performance does: nothing may settle on that event. */
  t.song.playing = false;
  await t.vt.advance(Math.max(0, dur - 600));
  ok(!perf, 'Door/early end: a song that ended early settles nothing — the door holds');
  ok(!done, 'Door/early end: done() holds too, on the performance term');
  await t.vt.advance(1500);
  ok(perf, 'Door/early end: the door resolves at the performance end');
  ok(done, 'Door/early end: done() resolves with it (the song already settled)');
  t.close();
}

async function doorRetryAtPerformanceEnd() {
  const t = bootController({ playNullFirst: true });
  const comp = presentFinal(t);
  const dur = comp.durationMs;
  let perf = false, done = false;
  t.controller.performanceDone().then(() => { perf = true; });
  t.controller.done().then(() => { done = true; });
  const attempt = t.controller.playCelebrationSong();
  await t.vt.runUntil(() => t.song.plays === 1, { label: 'the first attempt fires' });
  ok(await attempt === false, 'Retry: the first attempt never starts');
  await t.vt.runUntil(() => t.song.plays === 2,
    { label: 'the retry fires at the performance end' });
  await flush();
  eq(t.song.plays, 2, 'Retry: exactly one retry, fired by the gate at the performance end');
  ok(perf, 'Retry: the performance door resolves at that same beat — the retried song starts over the standing screen');
  ok(t.song.playing, 'Retry: the retried song is sounding');
  ok(!done, 'Retry: done() holds for the retried song, as before');
  await t.vt.advance(1200);
  ok(!done, 'Retry: done() still holds while the retried song sounds');
  t.song.playing = false;
  await t.vt.runUntil(() => done, { label: 'done resolves at the retried song end' });
  ok(done, 'Retry: done() resolves when the retried song ends');
  t.close();
}

async function doorRebindAcrossReplay() {
  const t = bootController();
  const comp = presentFinal(t);
  const dur = comp.durationMs;
  const first = t.controller.performanceDone();
  let firstSettled = false;
  first.then(() => { firstSettled = true; });
  const attempt = t.controller.playCelebrationSong();
  await t.vt.runUntil(() => t.song.plays === 1, { label: 'the song attempt fires' });
  ok(await attempt === true, 'Rebind: the song starts');
  await t.vt.advance(500);
  ok(!firstSettled, 'Rebind: the first door is still open mid-performance');
  /* A replay tap re-presents: the standing door settles
   * as its presentation is cancelled, and the controller
   * mints a fresh one — the identity a reader checks to
   * know which presentation a door belongs to. */
  presentFinal(t);
  await flush();
  ok(firstSettled, 'Rebind: the superseded door settles as the replay re-presents');
  const second = t.controller.performanceDone();
  ok(second !== first, 'Rebind: the re-presentation mints a fresh performance door');
  let secondSettled = false;
  second.then(() => { secondSettled = true; });
  await t.vt.advance(Math.max(0, dur - 600));
  ok(!secondSettled, 'Rebind: the fresh door holds for the re-presented performance');
  await t.vt.advance(1500);
  ok(secondSettled, 'Rebind: the fresh door resolves at the re-presented performance end');
  t.close();
}

/* ============ the subjects' standing screen (the real Count page) ============ */
const { flush: cFlush, sleep, until, singOf, celebSingOf, absent,
  faceOf, FakeAudioContext, fakeFetch, speechSources, openingOf,
  closingOf, liveOf, endAllSpeech, banner, visitStands } =
  require('./test-helpers/sing-suite-helpers.cjs');
const countHtml = read('count-quest.html');
const countScripts = ['profiles.js', 'word-quest-settings.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js', 'count-prompt.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js', 'solve-stage.js', 'count-quest.js']
  .map(read);
function bootCount() {
  const dom = new JSDOM(countHtml, { url: 'https://mathachoo.com/test/count-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  dom.window.scrollTo = () => {}; /* jsdom: not implemented */
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  for (const src of countScripts) dom.window.eval(src);
  return dom;
}
/* Drive a fresh Count page to its party: the visit, the
 * exercise, the correct answer — the banner presents and
 * the celebration song sounds (the fake transport's
 * sources end only when the suite ends them, so the song
 * sounds until the pin says otherwise). Reports the
 * performance duration the stage declares. */
async function driveToParty() {
  const from = FakeAudioContext.instances.length;
  const dom = bootCount();
  const doc = dom.window.document;
  await until(() => dom.window.CountingQuest.chantVoices &&
    dom.window.CountingQuest.chantVoices.sprites === 'ready',
    'count sprites ready');
  await until(() => visitStands(doc), 'the first visit stands');
  doc.getElementById('new-mystery').click();
  await until(() => speechSources(from).some((s) => s.live), 'the question asks');
  await endAllSpeech(from);
  await until(() => dom.window.CountingQuest.arrivalState() === 'open',
    'the exercise opens');
  const value = doc.querySelectorAll('#quantity-zone .cq-car').length;
  for (const d of String(value).split('')) {
    doc.querySelector('#digit-pad [data-digit="' + d + '"]').click();
    await cFlush();
  }
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  await cFlush();
  await endAllSpeech(from);
  const t0 = Date.now();
  await until(() => banner(doc).hidden === false &&
    liveOf(closingOf(from)).length === 1, 'the party presents, the song sounds');
  const stage = doc.querySelector('#celebrate-banner .qc-stage');
  const durMs = parseInt((stage &&
    stage.style.getPropertyValue('--qc-dur')) || '0', 10);
  ok(durMs > 1000, 'Arm: the party performance declares its duration');
  return { dom, doc, from, durMs, t0 };
}
const visitLanded = (doc) => doc.body.classList.contains('pattern-entry');

async function armSongStillSounding() {
  const { dom, doc, from, durMs, t0 } = await driveToParty();
  /* The song is never ended, and the performance runs
   * out: NOTHING lands. The finished screen stands — the
   * stage unretired, the visit unpresented, no exercise
   * dealt — however long it stands (the amendment,
   * 2027-01-02: nothing auto-continues on any finish;
   * only the child's own tap moves on). */
  await sleep(durMs + 1500);
  ok(Date.now() - t0 > durMs,
    'Arm: the performance has run out');
  ok(!visitLanded(doc),
    'Arm: the performance ending landed nothing — the finished screen stands');
  ok(!!doc.querySelector('#celebrate-banner .qc-stage'),
    'Arm: the celebration stage still stands, unretired');
  eq(liveOf(closingOf(from)).length, 1,
    'Arm: the celebration song is still sounding over the standing screen');
  const sing = celebSingOf(doc);
  await until(() => faceOf(sing) === 'singing',
    'Arm: the seat wears Stop for the still-sounding song');
  /* The Stop press on the standing screen: it stops the
   * song and advances nothing — the screen still stands,
   * no visit, no exercise. (The device report's other
   * half: Stop used to complete the old gate and move
   * the screen by itself.) */
  sing.click();
  await until(() => liveOf(closingOf(from)).length === 0,
    'Arm: the Stop press stops the song');
  await sleep(700);
  ok(!visitLanded(doc),
    'Arm: after Stop, the screen still stands — nothing advanced');
  /* The child's own Next tap is what moves on: it lands
   * the visit in place on this screen, through the page
   * Next handler's manual path. */
  doc.getElementById('new-mystery').click();
  await until(() => visitLanded(doc),
    'Arm: the Next tap lands the visit in place');
  ok(visitStands(doc),
    'Arm: after the tap, the banner carries the visit (no exercise dealt over it)');
  dom.window.close();
}

async function armSongEndsEarly() {
  const { dom, doc, from, durMs } = await driveToParty();
  /* The song ends almost at once; the performance has
   * barely begun. The ending settles nothing — and when
   * the performance itself ends, that settles nothing
   * either: the screen stands until the tap. */
  liveOf(closingOf(from))[0].finish();
  await sleep(900);
  ok(!visitLanded(doc),
    'Arm/early end: the song ending landed nothing');
  await sleep(durMs + 600);
  ok(!visitLanded(doc),
    'Arm/early end: the performance ending landed nothing either — the screen stands');
  ok(!!doc.querySelector('#celebrate-banner .qc-stage'),
    'Arm/early end: the celebration stage still stands, unretired');
  doc.getElementById('new-mystery').click();
  await until(() => visitLanded(doc),
    'Arm/early end: the Next tap lands the visit in place');
  dom.window.close();
}

async function armReplayStandsUntilTap() {
  const { dom, doc, from } = await driveToParty();
  const sing = celebSingOf(doc);
  /* End the song, then replay it from the seat: the tap
   * re-presents the party. Nothing may retire the party
   * that just re-staged — not at the tap, and not when
   * the re-presented performance ends: the screen stands
   * until the Next tap. */
  liveOf(closingOf(from))[0].finish();
  await until(() => faceOf(sing) === 'quiet',
    'Replay: the seat settles quiet after the song ends');
  const before = closingOf(from).length;
  sing.click();
  await until(() => closingOf(from).length > before &&
    liveOf(closingOf(from)).length === 1,
    'Replay: the tap re-presents and the song sounds again');
  const restaged = doc.querySelector('#celebrate-banner .qc-stage');
  ok(!!restaged, 'Replay: the re-presented stage stands');
  const dur2 = parseInt((restaged &&
    restaged.style.getPropertyValue('--qc-dur')) || '0', 10);
  ok(dur2 > 1000, 'Replay: the re-presented performance declares its duration');
  await sleep(700);
  ok(!visitLanded(doc),
    'Replay: the visit did not land at the replay tap');
  await sleep(dur2 + 900);
  ok(!visitLanded(doc),
    'Replay: the re-presented performance ending landed nothing — the screen stands');
  doc.getElementById('new-mystery').click();
  await until(() => visitLanded(doc),
    'Replay: the Next tap lands the visit in place');
  dom.window.close();
}

(async () => {
  await doorSongStillSounding();
  await doorSongEndsEarly();
  await doorRetryAtPerformanceEnd();
  await doorRebindAcrossReplay();
  await armSongStillSounding();
  await armSongEndsEarly();
  await armReplayStandsUntilTap();
  console.log('settle-song-decouple: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
