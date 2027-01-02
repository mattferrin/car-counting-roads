'use strict';
/* The TRUTHFUL SOUND STATE on the real pages (Matt,
 * 2026-12-30) — the page drives of sound-state.test.cjs's
 * promises, split out at the file cap: a failed essential
 * set on fresh entry renders the failed arrival BEFORE
 * any player interaction (icon off, no Start, Hear again
 * standing in its muted face as the recovery door — the
 * two-silences rule, 2027-01-01 — progression working
 * silently into the next exercise, which is judged on its
 * own); a healthy set renders normally and the opening
 * song actually plays — a started, advancing source, not
 * a mere attempt; a song that starts inside the locked
 * window and never sounds (Repro #8) judges FAILED on the
 * detector's bound instead of settling as if played.
 * The reopened gate's drives (Repros #9/#10, 2026-12-30
 * evening — the exact scenario links under a locked
 * context, repeated, claimed and unclaimed, and the
 * first-tap re-judgement) live in
 * sound-state-repro.test.cjs, split out at the file cap.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const { JSDOM, read, sleep, until, FakeAudioContext, fakeFetch, flush,
  ClockCtx, LockedClockCtx, UnlockableClockCtx, songSources, notFound,
  countHtml, countScripts, bootCount, toggle, toggleState,
  wordHtml, wordScripts, WordCtx, bootWord, LockedCtx, UnlockableWordCtx,
  shapeHtml, shapeScripts, bootShape } =
  require('./test-helpers/sound-state-harness.cjs');


/* Arrival Phases (2026-12-31): the Count arrival drives boot
 * the dev arrival hold (scenario=arrival), whose pattern
 * visit carries the opening song; leaving the visit deals
 * the exercise and the arrival-turn judgement lands there.
 * finishSpeech drains the question's sources so the arrival
 * can complete. */
async function finishSpeech(dom) {
  for (let i = 0; i < 200 &&
       dom.window.CountingQuest.arrivalState() !== 'open'; i++) {
    for (const ctx of FakeAudioContext.instances) {
      for (const src of ctx.sources) if (src.started && src.live) src.finish();
    }
    await sleep(20);
  }
}

async function countHealthy() {
  const dom = bootCount(null, { scenario: 'arrival' });
  const doc = dom.window.document;
  await until(() => doc.body.classList.contains('pattern-entry'),
    'healthy: the pattern visit stands on entry');
  await until(() => songSources().some((x) => x.s.live),
    'healthy: the opening song is sounding on the visit');
  eq(doc.getElementById('chant-replay').hidden, true,
    'healthy: no Start anywhere — the top seat never stands');
  const song = songSources().find((x) => x.s.live);
  doc.getElementById('new-mystery').click();
  await until(() => toggleState(dom) === 'ready',
    'healthy: the dealt exercise judges ready');
  eq(song.s.stopped, true,
    'healthy: leaving the visit stopped the song at the deal');
  eq(toggle(doc).dataset.soundState, 'ready',
    'healthy: the corner icon is on, in the ready state');
  await finishSpeech(dom);
  eq(dom.window.CountingQuest.arrivalState(), 'open',
    'healthy: the arrival completes through the question');
  eq(doc.getElementById('entry-replay').hidden, false,
    'healthy: Hear again stands once the exercise is open');
  dom.window.close();
}

/* Partial failure — the song only — fails the WHOLE
 * exercise, before any player interaction. */
async function countSongMissing() {
  let songFetches = 0;
  const dom = bootCount((url) => {
    if (String(url).includes('lets-find-out-why')) {
      songFetches++;
      return Promise.resolve(notFound);
    }
    return fakeFetch(url);
  }, { scenario: 'arrival' });
  const doc = dom.window.document;
  await until(() => doc.body.classList.contains('pattern-entry'),
    'song-missing: the pattern visit stands, silent');
  doc.getElementById('new-mystery').click();
  await until(() => toggleState(dom) === 'failed',
    'song-missing: the exercise judges failed');
  eq(toggle(doc).querySelector('use').getAttribute('href'),
    '#lt-controls-sound-off', 'song-missing: the icon shows off');
  eq(doc.getElementById('chant-replay').hidden, true,
    'song-missing: NO Start for a song that isn\u2019t there');
  /* The two silences: a FAILED verdict is not the
   * parent's silence — Hear again stands in its muted
   * face as the recovery door, and the passive note
   * stays down (the note is the hard silence's alone). */
  eq(doc.getElementById('entry-replay').hidden, false,
    'song-missing: Hear again stands under the failed verdict');
  eq(doc.getElementById('entry-replay').classList.contains('ss-seat-muted'),
    true, 'song-missing: the seat wears its muted face');
  eq(doc.getElementById('entry-muted-note').hidden, true,
    'song-missing: the passive note stays down under a failure');
  eq(dom.window.CountingQuest.arrivalState(), 'open',
    'song-missing: the arrival took the failed exit');
  eq(doc.getElementById('digit-zone').hidden, false,
    'song-missing: the exercise is open, silently');
  /* The seat's press runs the recovery: the song is
   * re-fetched (a genuine new attempt); still missing,
   * the exercise re-judges failed and the seat stands
   * honestly muted. */
  const fetchesBefore = songFetches;
  doc.getElementById('entry-replay').click();
  await until(() => songFetches > fetchesBefore,
    'song-missing: the seat press retries the load');
  await until(() => toggleState(dom) === 'failed',
    'song-missing: the unhealed recovery re-judges failed');
  eq(doc.getElementById('entry-replay').classList.contains('ss-seat-muted'),
    true, 'song-missing: the seat stands honestly muted after it');
  dom.window.close();
}

/* Full failure on fresh entry: progression works
 * silently, and the NEXT exercise is judged on its own. */
async function countFullFail() {
  const dom = bootCount(() => Promise.resolve(notFound));
  const doc = dom.window.document;
  await until(() => toggleState(dom) === 'failed',
    'full-fail: the first exercise judges failed');
  await until(() => dom.window.CountingQuest.arrivalState() === 'open',
    'full-fail: the arrival opens silently');
  const value = doc.querySelectorAll('#quantity-zone .cq-car').length;
  ok(value >= 1, 'full-fail: an exercise stands to be answered');
  for (const d of String(value).split('')) {
    doc.querySelector('#digit-pad [data-digit="' + d + '"]').click();
    await flush();
  }
  doc.querySelector('#digit-pad [data-action="ok"]').click();
  await until(() => !doc.getElementById('new-mystery').hidden,
    'full-fail: the celebration presents without sound', 20000);
  doc.getElementById('new-mystery').click(); // the pattern step
  await sleep(300);
  doc.getElementById('new-mystery').click(); // on to exercise 2
  await until(() => doc.querySelectorAll('#quantity-zone .cq-car').length >= 1 &&
      toggleState(dom) === 'failed',
    'full-fail: the second exercise is dealt and judged on its own');
  eq(doc.getElementById('digit-zone').hidden, false,
    'full-fail: the second exercise is open, silently');
  dom.window.close();
}

/* Suspended start: the song source starts, the context
 * then freezes — the arrival must take the failed exit
 * WITHOUT the song ever ending. */
async function countSuspended() {
  const dom = bootCount(null, { scenario: 'arrival' });
  const doc = dom.window.document;
  await until(() => songSources().some((x) => x.s.live),
    'suspended: the song starts on the visit');
  const live = songSources().find((x) => x.s.live);
  live.ctx.suspend();
  doc.getElementById('new-mystery').click();
  await until(() => toggleState(dom) === 'failed',
    'suspended: the suspended start judges failed on the bound');
  eq(live.s.stopped, true,
    'suspended: the song was faded by the deal itself — the exit never waited for its natural end');
  eq(dom.window.CountingQuest.arrivalState(), 'open',
    'suspended: the arrival took the failed exit');
  eq(doc.getElementById('chant-replay').hidden, true,
    'suspended: no Start — the top seat never stands');
  eq(doc.getElementById('entry-replay').hidden, false,
    'suspended: Hear again stands in its muted face');
  eq(doc.getElementById('entry-replay').classList.contains('ss-seat-muted'),
    true, 'suspended: the seat wears its muted face');
  eq(doc.getElementById('entry-muted-note').hidden, true,
    'suspended: the passive note stays down under a failure');
  dom.window.close();
}

/* The failed tap retries the load; success restores the
 * exercise's normal rendering. */
async function countRetry() {
  let failSong = true;
  const dom = bootCount((url) => failSong &&
      String(url).includes('lets-find-out-why')
    ? Promise.resolve(notFound) : fakeFetch(url), { scenario: 'arrival' });
  const doc = dom.window.document;
  await until(() => doc.body.classList.contains('pattern-entry'),
    'retry: the pattern visit stands, silent');
  doc.getElementById('new-mystery').click();
  await until(() => toggleState(dom) === 'failed',
    'retry: the exercise judges failed');
  failSong = false;
  toggle(doc).click();
  await until(() => toggleState(dom) === 'ready',
    'retry: the tap re-judges and the load now lands');
  eq(toggle(doc).querySelector('use').getAttribute('href'),
    '#lt-controls-sound-on', 'retry: the icon is back on');
  eq(doc.getElementById('entry-muted-note').hidden, true,
    'retry: the sound-off note retires');
  eq(doc.getElementById('entry-replay').hidden, false,
    'retry: Hear again returns for this exercise');
  dom.window.close();
}

/* ---------- Word: the same state on the chant page ---------- */

/* The Word visit stands on a plan landing (the harness's
 * fragment boots are direct entries): the same boot as
 * bootWord, with the Solve plan's pendingWord mark seeded
 * before the scripts run. */
function bootWordVisit(failSong, opts) {
  opts = opts || {};
  WordCtx.sounded = [];
  WordCtx.sources = [];
  WordCtx.instances = [];
  const dom = new JSDOM(wordHtml, {
    url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.AudioContext = opts.ctx || WordCtx;
  w.fetch = (url) => {
    if (failSong && String(url).includes('lets-find-out-why')) {
      return Promise.resolve(notFound);
    }
    const ab = new ArrayBuffer(16);
    ab.__url = String(url);
    const res = { ok: true, arrayBuffer: () => Promise.resolve(ab) };
    if (opts.slowWordClip && String(url).includes('word-cat')) {
      return new Promise((resolve) => setTimeout(() => resolve(res), 900));
    }
    return Promise.resolve(res);
  };
  w.sessionStorage.setItem('solve-session:/test/', JSON.stringify({
    v: 1, subjects: ['words'], turn: 0,
    mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', wordSnapshot: null, pendingWord: true,
    countMode: 'encoding', countSnapshot: null, pendingCount: false,
    shapesSnapshot: null, pendingShapes: false }));
  /* The harness's wordScripts list predates the pattern
   * machinery (no host, no visit can stand on it): the
   * visit drives eval the page's own document scripts. */
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(read(filename));
  }
  return dom;
}

async function wordHealthy() {
  const dom = bootWordVisit(false);
  const doc = dom.window.document;
  await until(() => doc.body.classList.contains('pattern-entry'),
    'word healthy: the pattern visit stands on entry');
  await until(() => WordCtx.sounded
      .some((u) => u.includes('lets-find-out-why')),
    'word healthy: the opening song sounds on the visit');
  eq(doc.getElementById('chant-replay').hidden, true,
    'word healthy: no Start anywhere — the top seat never stands');
  doc.getElementById('new-mystery').click();
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'word healthy: the dealt exercise judges ready');
  dom.window.close();
}

/* Repro #8 (Matt, 2026-12-30 16:24, build f02e3f4): the
 * song started inside the LOCKED window, never sounded,
 * and the arrival settled AS IF it had played — Start
 * vanished untapped, sound-on rendering throughout. The
 * forbidden outcome is silently-spent: on this build the
 * same window judges FAILED on the detector's bound —
 * icon off, the note standing, the encounter dealt —
 * long before the song's own duration could elapse. */
async function wordLockedWindow() {
  WordCtx.sounded = [];
  WordCtx.sources = [];
  const dom = new JSDOM(wordHtml, {
    url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.AudioContext = LockedCtx;
  w.sessionStorage.setItem('solve-session:/test/', JSON.stringify({
    v: 1, subjects: ['words'], turn: 0,
    mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', wordSnapshot: null, pendingWord: true,
    countMode: 'encoding', countSnapshot: null, pendingCount: false,
    shapesSnapshot: null, pendingShapes: false }));
  w.fetch = (url) => {
    const ab = new ArrayBuffer(16);
    ab.__url = String(url);
    return Promise.resolve({ ok: true,
      arrayBuffer: () => Promise.resolve(ab) });
  };
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(read(filename));
  }
  const doc = w.document;
  const t0 = Date.now();
  /* The visit stands under the locked context; leaving it
   * deals the encounter, whose judgement runs on the
   * never-sounded visit attempt. */
  await until(() => doc.body.classList.contains('pattern-entry'),
    'locked window: the pattern visit stands');
  doc.getElementById('new-mystery').click();
  await until(() => w.ReadingQuest.soundState() === 'failed',
    'locked window: the never-sounded song judges failed');
  ok(Date.now() - t0 < 15000,
    'locked window: judged on the detector’s bound, not the song’s duration');
  eq(doc.getElementById('sound-toggle').dataset.soundState, 'failed',
    'locked window: the icon is off — NOT sound-on rendering');
  eq(doc.getElementById('chant-replay').hidden, false,
    'locked window: Hear again stands in its muted face');
  eq(doc.getElementById('chant-replay').classList.contains('ss-seat-muted'),
    true, 'locked window: the seat wears its muted face');
  eq(doc.getElementById('wq-muted-note').hidden, true,
    'locked window: the passive note stays down under a failure');
  eq(doc.getElementById('word-equation').hidden, false,
    'locked window: the encounter is dealt, silently');
  dom.window.close();
}

async function wordSongMissing() {
  const dom = bootWordVisit(true, { slowWordClip: true });
  const doc = dom.window.document;
  await until(() => doc.body.classList.contains('pattern-entry'),
    'word song-missing: the pattern visit stands, silent');
  doc.getElementById('new-mystery').click();
  await until(() => dom.window.ReadingQuest.soundState() === 'failed',
    'word song-missing: the exercise judges failed');
  eq(doc.getElementById('chant-replay').hidden, false,
    'word song-missing: Hear again stands in its muted face');
  eq(doc.getElementById('chant-replay').classList.contains('ss-seat-muted'),
    true, 'word song-missing: the seat wears its muted face');
  eq(doc.getElementById('wq-muted-note').hidden, true,
    'word song-missing: the passive note stays down under a failure');
  eq(doc.getElementById('word-equation').hidden, false,
    'word song-missing: the encounter is dealt, silently');
  /* Repro 13 (2026-12-30): the verdict is re-derived on
   * evidence, not latched — when the encounter's chant
   * demonstrably plays on this page (the clips were
   * never the problem; only the song is missing), the
   * stale failed state clears mid-exercise with no tap:
   * Hear again returns, the note retires. The song
   * stays absent — nothing claims it played. */
  await until(() => WordCtx.sources.length > 0,
    'word song-missing: the chant demonstrably plays');
  await until(() => dom.window.ReadingQuest.soundState() === 'ready',
    'word song-missing: demonstrated playback heals the verdict');
  eq(doc.getElementById('wq-muted-note').hidden, true,
    'word song-missing: the note retires on the heal');
  eq(doc.getElementById('chant-replay').hidden, false,
    'word song-missing: Hear again returns on the heal');
  eq(doc.getElementById('chant-replay').classList.contains('ss-seat-muted'),
    false, 'word song-missing: the muted face retires on the heal');
  dom.window.close();
}

/* ---------- Shapes: the same wiring, third page ---------- */
/* This harness boots Shapes on a state link — a DIRECT
 * entry, in front of which no pattern visit stands. The
 * song belongs to visits, so its absence cannot fail a
 * direct-entry exercise: the exercise judges on its own
 * essential set (its chant clips), which is healthy. The
 * visit-side failure is pinned on Count and Word above
 * and in arrival-phases.test.cjs. */
async function shapeSongMissing() {
  const dom = bootShape((url) => String(url).includes('lets-find-out-why')
    ? Promise.resolve(notFound) : fakeFetch(url));
  const doc = dom.window.document;
  await until(() => dom.window.ShapeQuest.soundState() === 'ready',
    'shapes song-missing: a direct entry judges on its own set — ready');
  eq(doc.getElementById('sq-muted-note').hidden, true,
    'shapes song-missing: no sound-off note — nothing essential failed');
  /* The healthy arrival asks its question first: drain the
   * chant's sources and the choices open behind it. */
  for (let i = 0; i < 200 &&
       doc.getElementById('shape-choices').style.visibility !== ''; i++) {
    for (const ctx of FakeAudioContext.instances) {
      for (const src of ctx.sources) if (src.started && src.live) src.finish();
    }
    await sleep(20);
  }
  eq(doc.getElementById('shape-choices').style.visibility, '',
    'shapes song-missing: the choices open once the question has asked');
  dom.window.close();
}

async function main() {
  await countHealthy();
  await countSongMissing();
  await countFullFail();
  await countSuspended();
  await countRetry();
  await wordHealthy();
  await wordSongMissing();
  await wordLockedWindow();
  await shapeSongMissing();
  console.log('sound-state-pages.test.cjs: ' + checks + ' checks passed');
}
main().catch((e) => { console.error(e); process.exit(1); });
