'use strict';
/* Opening song, FIRST exercise only (Matt, 2026-12-24 ~18:05 PST,
 * live /test/ build 441899e): the first time in the session Ayan
 * heard Let's Find Out Why and tapped a button, the song did NOT
 * stop; in every subsequent exercise the same tap stopped it.
 *
 * Proven root cause (this suite fails on the unfixed tree at the
 * marked checks): the tap was on the SOUND TOGGLE while the song
 * was SOUNDING, in the one state that exists only on a fresh
 * page — the counting sprites (1.8MB + 1.7MB) not yet decoded,
 * while the opening song (578KB, preloaded separately) already
 * sounds. The controllers' any-button tap-to-end listener exempts
 * #sound-toggle unconditionally, delegating to the toggle's own
 * semantics; and soundTap() decides hurry vs mute from the
 * SPRITES and the context, never from a sounding song — sprites
 * undecided => 'hurry', the handler returns early, and nothing
 * fades the song. It plays on. On every later exercise the
 * sprites are decoded and the context is running, so the same
 * tap is a genuine 'mute' and stopSpeech ends the song — the
 * exact first-only pattern Matt reported.
 *
 * Dismissed on the facts (probed against the real transport
 * before this suite was written; the control drives below keep
 * two of them pinned):
 *  - a PENDING attempt (still loading, or deferred on a suspended
 *    context / draining speech tail) hit by an ordinary button
 *    tap: fadeCurrent claims (closeOnFade) and aborts it — it
 *    never starts (song-window.test.cjs pins this too);
 *  - a SOUNDING song hit by an ordinary button tap, including a
 *    tap whose pointerdown unlock starts the song mid-tap, a
 *    hundred ms before the click lands: the click fades it;
 *  - answer entry (openKeypad -> closeSongWindows): sounding
 *    fades, pending aborts + claims, in every state.
 *
 * The fix, and the settled rule it must not break:
 *  - the transport exposes findOutWhySounding() — the attempt
 *    has actually started (a source exists), distinct from
 *    findOutWhyPlaying(), which is also true while pending;
 *  - the controllers' tap-to-end listener exempts the sound
 *    toggle ONLY while the song is not sounding. A toggle tap
 *    on a sounding song fades it like any other button tap
 *    (~0.4s), while the toggle handler's own hurry/retry/mute
 *    decision for the sound preference is untouched;
 *  - a toggle tap while the song is PENDING keeps its settled
 *    rule (Matt, 2026-12-24): hurry/retry, never fade, never
 *    claim — the song it was meant to revive can still start.
 * Mocked transport / jsdom establish control flow, not device
 * audio fidelity. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { seedQuest, installVirtualTime, installCanonicalAudio } = require('./quest-test-harness.cjs');
const { freshSession } = require('./quest-progression.js');
const PatternVictories = require('./pattern-victories.js');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

const SONG_URL = 'audio/lets-find-out-why-a-major.mp3';

/* ================= transport: sounding vs pending ================= */
function makeStorage() {
  const map = new Map();
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}
function freshAudio() {
  const storage = makeStorage();
  global.sessionStorage = storage;
  global.location = { pathname: '/test/addition-quest.html' };
  global.document = { hidden: false };
  global.CountingNumbers = require('./counting-numbers');
  const log = { starts: [], stops: [] };
  class Ctx {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    decodeAudioData() {
      return Promise.resolve({ duration: 19.163, sampleRate: 48000,
        length: 919824, numberOfChannels: 2, getChannelData: () => new Float32Array(8) });
    }
    createBufferSource() {
      const src = { buffer: null, onended: null, connect() {}, disconnect() {},
        start() { log.starts.push(src); }, stop(t) { log.stops.push({ src, at: t }); } };
      return src;
    }
    createGain() {
      return { gain: { value: 1, setValueAtTime() {}, cancelScheduledValues() {},
          exponentialRampToValueAtTime() {} }, connect() {} };
    }
  }
  global.AudioContext = Ctx;
  delete global.webkitAudioContext;
  delete global.QuestClipPreload;
  global.fetch = () => Promise.resolve({ ok: true, arrayBuffer: async () => ({}) });
  delete require.cache[require.resolve('./quest-audio')];
  const QuestAudio = require('./quest-audio');
  const audio = QuestAudio.create({ isSoundOn: () => true, isSoundAllowed: () => true });
  return { audio, log };
}
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

async function transport() {
  const w = freshAudio();
  ok(typeof w.audio.findOutWhySounding === 'function',
    'transport: findOutWhySounding is exposed (sounding, distinct from playing)');
  if (typeof w.audio.findOutWhySounding !== 'function') return;
  w.audio.setJingleExercise('journey:1');
  // Pending: a speech tail is sounding, the attempt defers.
  w.audio.state.clipSources.push({ stop() {} });
  const h = w.audio.playFindOutWhy();
  ok(h, 'transport: deferred attempt is live');
  ok(w.audio.findOutWhyPlaying() === true,
    'transport: a pending attempt already reads as playing()');
  ok(w.audio.findOutWhySounding() === false,
    'transport: a pending attempt is NOT sounding');
  // The first-exercise precondition: with the sprites not yet
  // decoded, soundTap can only say hurry — it has no way to end
  // a sounding song, which is why the listener must.
  ok(w.audio.spritesDecoded() === false && w.audio.soundTap() === 'hurry',
    'transport: sprites undecided => soundTap is hurry (the first-exercise state)');
  w.audio.state.clipSources.length = 0; // tail drains, the song starts
  ok(await h.promise === true, 'transport: the deferred attempt starts when the tail drains');
  ok(w.audio.findOutWhySounding() === true,
    'transport: a started attempt IS sounding');
  w.audio.fadeFindOutWhy();
  ok(w.audio.findOutWhySounding() === false && w.audio.findOutWhyPlaying() === false,
    'transport: after the tap-to-end fade the song is neither sounding nor playing');
  await tick(50);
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
function bootQuestPage(page, active, opts) {
  opts = opts || {};
  const file = page === 'addition' ? 'addition-quest.html' : 'cancellation-quest.html';
  const dom = new JSDOM(read(file),
    { url: 'https://example.org/test/' + file + '?theme=cars',
      runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.matchMedia = (q) => ({ matches: q && String(q).includes('prefers-reduced-motion') ? true : true });
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve() }; };
  const vt = installVirtualTime(w);
  const pending = [];
  installCanonicalAudio(w, pending);
  // Fetch control: the first-exercise state is held by keeping
  // the counting sprites (numbers-*.mp3) in flight, and — for
  // the pending drive — the song itself in flight, releasable
  // by the test. Everything else resolves at once.
  const baseFetch = w.fetch;
  let releaseSong = null;
  w.fetch = (url) => {
    const u = String(url);
    if (opts.holdSprites && u.includes('numbers-')) return new Promise(() => {});
    if (opts.holdSong && u === SONG_URL) {
      return new Promise((res) => { releaseSong = () => res(baseFetch(url)); });
    }
    return baseFetch(url);
  };
  for (const id of ['left-grid', 'right-grid']) {
    Object.defineProperty(d.getElementById(id), 'clientWidth', { value: 250, configurable: true });
  }
  w.__questProfile = 'default';
  const session = seedJourney(active, null);
  if (opts.entryVisit) session.journey.active = null;
  seedQuest(w, { path: '/test/', range: { lower: 0, upper: 100 },
    independentAnswers: true, session, quest: page });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (['release-check.js', 'quest-clip-preload.js'].includes(filename)) continue;
    w.eval(read(filename));
  }
  Object.defineProperty(d, 'hidden', { value: false });
  const t = { w, d, vt, pending, songs: [], releaseSong: () => releaseSong && releaseSong(),
    close: () => dom.window.close() };
  return t;
}
async function pump(t, ms) {
  let remaining = ms || 50;
  while (remaining > 0) {
    const step = Math.min(remaining, 50);
    await t.vt.advance(step);
    remaining -= step;
    await flush();
    let u;
    while ((u = t.pending.shift())) {
      if (u.text === SONG_URL) t.songs.push(u);
      else if (u.onend) u.onend();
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

async function drives() {
  for (const page of ['addition', 'cancellation']) {
    const op = page;
    const soundKey = page === 'addition' ? 'aq-sound' : 'cq-sound';
    /* Arrival Phases (2026-12-31): the song's home is the
     * pattern visit now, so the first-exercise state this
     * suite guards is the ENTRY VISIT on a fresh page —
     * song sounding, sprites still loading. Every drive
     * below boots onto the visit. */
    /* MAIN: entry visit, sprites still loading, the song is
     * SOUNDING, and the tap lands on the sound toggle. The
     * song must stop (its source is stopped by the tap-to-end
     * fade — the toggle-while-sounding case runs BEFORE the
     * pattern-visit exemption in the listener), and the tap
     * must NOT mute the sound preference — in this state the
     * toggle's own decision is hurry, not mute. */
    {
      const t = bootQuestPage(page,
        { kind: 'ordinary', operation: op, a: 10, b: 3 },
        { holdSprites: true, entryVisit: true });
      await until(t, () => t.d.body.classList.contains('pattern-entry') && t.songs.length >= 1,
        page + ': entry visit stands with the song sounding (sprites held)');
      const songSrc = t.songs[0].source;
      ok(songSrc && !songSrc.stopped, page + ': the song is sounding before the tap');
      t.d.querySelector('#sound-toggle').click();
      await flush();
      ok(songSrc.stopped === true,
        page + ': FIRST-VISIT BUG — a sound-toggle tap on the sounding visit song stops it');
      ok(t.w.localStorage.getItem(soundKey) !== 'off',
        page + ': the hurry-state toggle tap did not mute the sound preference');
      t.close();
    }
    /* VISIT EXEMPTION: on the visit, an ordinary tap is
     * pattern selection — the song sings THROUGH it (the
     * visit is the song's home). What ends it is leaving:
     * the visit's Next stops the song at the deal. */
    {
      const t = bootQuestPage(page,
        { kind: 'ordinary', operation: op, a: 10, b: 3 },
        { holdSprites: true, entryVisit: true });
      await until(t, () => t.d.body.classList.contains('pattern-entry') && t.songs.length >= 1,
        page + ' exemption: entry visit stands with the song sounding');
      const songSrc = t.songs[0].source;
      const icon = t.d.querySelector('.pattern-entry [data-pattern], .pattern-entry button:not(#new-mystery)');
      ok(!!icon, page + ' exemption: a pattern control is offered on the visit');
      icon.click();
      await flush();
      ok(songSrc.stopped !== true,
        page + ' exemption: a selection tap on the visit leaves the song sounding');
      t.d.querySelector('#new-mystery').click();
      await until(t, () => !t.d.body.classList.contains('pattern-entry'),
        page + ' exemption: the visit exit deals the exercise');
      ok(songSrc.stopped === true,
        page + ' exemption: leaving the visit (Next) stops the song at the deal');
      t.close();
    }
    /* SETTLED RULE: the song still PENDING (its fetch held),
     * a sound-toggle tap is a hurry — it must neither fade the
     * attempt nor claim its slot; once the fetch lands the song
     * still starts, on the visit. */
    {
      const t = bootQuestPage(page,
        { kind: 'ordinary', operation: op, a: 10, b: 3 },
        { holdSprites: true, holdSong: true, entryVisit: true });
      await until(t, () => t.d.body.classList.contains('pattern-entry'),
        page + ' pending: entry visit stands with the song still loading');
      await pump(t, 300);
      ok(t.songs.length === 0, page + ' pending: nothing has sounded yet');
      t.d.querySelector('#sound-toggle').click();
      await flush();
      t.releaseSong();
      await until(t, () => t.songs.length >= 1,
        page + ' pending: after the hurry tap the song still starts when its load lands');
      ok(t.songs.length === 1,
        page + ' pending: the toggle tap neither faded nor claimed the pending song');
      t.close();
    }
    /* SPRITES DECODED: nothing held, the visit song sounding,
     * a sound-toggle tap is a genuine mute and ends the song —
     * the behaviour Matt saw working subsequently. */
    {
      const t = bootQuestPage(page,
        { kind: 'ordinary', operation: op, a: 10, b: 3 }, { entryVisit: true });
      await until(t, () => t.d.body.classList.contains('pattern-entry') && t.songs.length >= 1,
        page + ' decoded: entry visit stands with the song sounding (sprites decoded)');
      const songSrc = t.songs[0].source;
      t.d.querySelector('#sound-toggle').click();
      await flush();
      ok(songSrc.stopped === true,
        page + ' decoded: a sound-toggle tap mutes and stops the sounding song');
      ok(t.w.localStorage.getItem(soundKey) === 'off',
        page + ' decoded: the mute tap did turn the sound preference off');
      t.close();
    }
  }
}

/* ================= wiring ================= */
function wiring() {
  const qa = read('quest-audio.js');
  ok(qa.includes('findOutWhySounding:findOutWhySounding'),
    'wiring: quest-audio exports findOutWhySounding');
  for (const f of ['addition-quest.js', 'cancellation-quest.js']) {
    const src = read(f);
    const at = src.indexOf("document.addEventListener('click', function (e) {");
    ok(at !== -1, f + ': the any-button tap-to-end listener exists');
    const listener = src.slice(at, at + 1600);
    ok(listener.includes('findOutWhySounding'),
      f + ': the tap-to-end listener consults findOutWhySounding for the sound toggle');
    ok(listener.includes('fadeFindOutWhy'),
      f + ': the tap-to-end listener still fades the opening song');
  }
}

(async () => {
  wiring();
  await transport();
  await drives();
  console.log('opening-song-first-tap: ' + checks + ' checks passed — a ' +
    'sound-toggle tap stops a SOUNDING opening song even in the ' +
    'entry-visit hurry state (sprites not yet decoded), never ' +
    'fades or claims a PENDING one, and selection taps on the ' +
    'visit leave the song sounding until the visit exit.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
