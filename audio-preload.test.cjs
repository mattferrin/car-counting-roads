'use strict';
/* Audio preload — the per-PAGE reload fix (Matt, 2026-12-24).
 *
 * Within one page, decoded buffers were already cached; the
 * delay was per page: mixed Solve forwards between the two
 * quest pages every few exercises, and every page load threw
 * away the AudioContext and every decoded buffer. The two
 * counting sprites (1.8MB + 1.7MB) already had the cure — the
 * early preload script fetches (force-cache) and decodes them
 * before the game scripts run, and the game adopts the decoded
 * buffers and the context through QuestClipPreload.take() —
 * but the five songs went through createJingle.loadBuffer's
 * plain fetch() under max-age=0 and were never warmed at all,
 * so the first exercise on each fresh page raced a cold
 * fetch+decode (Let's Find Out Why worst: never warmed).
 *
 * This suite pins:
 *  - preload: the opening song is fetched (force-cache) AND
 *    decoded by quest-clip-preload.js alongside the sprites,
 *    handed over exactly once via takeSong(name); the other
 *    eligible songs are idle-prefetched fetch-store only
 *    (Option G, quest-clip-preload.test.cjs pins eligibility);
 *    the game list warms eligible bytes at low priority
 *    without decoding; muted / parent-disallowed starts fetch
 *    nothing;
 *  - transport: createJingle adopts a preloaded decoded buffer
 *    (no fetch, no re-decode), falls back to a force-cache
 *    fetch when the preload reports an error / is absent, and
 *    a failed adoption never latches and never claims a slot;
 *  - headers: scripts/cloudflare/_headers carries immutable
 *    caching for the content-hashed number sprites (both
 *    slices) and for every ?h=-addressed asset extension —
 *    no song URL gets a long cache rule, and sw.js is no-store;
 *  - untouched restore (folded refinement 1): an exercise
 *    restored with zero moves and no answer entered is
 *    initial-state — the controllers reset Let's Find Out
 *    Why's per-exercise claim (incl. a tap-closed window) for
 *    it, so the song plays on return as if new; the reset is
 *    scoped to that song and that exercise;
 *  - sound-toggle hurry (folded refinement 2): a tap on
 *    #sound-toggle never reaches the controllers' any-button
 *    tap-to-end fade for the opening song — pending or
 *    sounding, the toggle's own hurry/retry/mute semantics
 *    decide (a real mute still ends the song through the
 *    handler's stopSpeech, and settles its dance at once);
 *    ordinary buttons keep the tap-to-end fade.
 * Mocked transport / jsdom establish control flow, not device
 * audio fidelity. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const MANIFEST = require('./counting-numbers');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const flush = async () => { for (let i = 0; i < 10; i++) await new Promise(setImmediate); };

let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

const SONGS = require('./quest-songs').map((s) => s.stem);
const SONG_URLS = SONGS.map((s) => 'audio/' + s + '.mp3');

/* ================= preload script ================= */
function bootPreload(page, opts) {
  opts = opts || {};
  const dom = new JSDOM('<!doctype html><body></body>', {
    url: 'https://example.test/test/' + page,
    runScripts: 'outside-only'
  });
  const w = dom.window;
  const requests = [];
  const inits = [];
  const pending = new Map();
  if (opts.audio !== false) {
    w.AudioContext = function () {
      this.state = 'suspended';
      this.decodeAudioData = async (bytes) => ({ decodedFrom: bytes });
    };
  }
  if (opts.soundOff) {
    w.localStorage.setItem(
      page.startsWith('cancellation') ? 'cq-sound'
        : page.startsWith('free-play') ? 'cp-sound' : 'aq-sound', 'off');
  }
  if (opts.soundDisallowed) {
    w.localStorage.setItem('quest-config:/test/:default',
      JSON.stringify({ version: 2, soundAllowed: false }));
  }
  w.fetch = (url, init) => {
    requests.push(url);
    inits.push(init);
    if (opts.hold) return new Promise((res) => pending.set(url, res));
    return Promise.resolve({ ok: true, arrayBuffer: async () => ({ url }) });
  };
  Object.defineProperty(w.document, 'readyState', { value: 'loading' });
  w.eval(read('quest-songs.js'));
  w.eval(read('quest-clip-preload.js'));
  return { w, requests, inits, pending, close: () => w.close() };
}

async function preloadScript() {
  {
    const t = bootPreload('addition-quest.html', { hold: true });
    const preload = t.w.QuestClipPreload;
    ok(preload.started === true, 'preload: started on a quest page');
    ok(Array.isArray(preload.songs), 'preload: the song list is exposed');
    assert.deepEqual(Array.from(preload.songs || []), SONGS,
      'preload: all five songs are queued, by file stem');
    checks++;
    assert.deepEqual(t.requests.slice(0, 2),
      ['audio/boy/' + MANIFEST.files.boy + '.mp3',
       'audio/girl/' + MANIFEST.files.girl + '.mp3'],
      'preload: the counting sprites still go first');
    checks++;
    assert.deepEqual(t.requests.slice(2), ['audio/lets-find-out-why-a-major.mp3'],
      'preload: the opening song fetches eagerly at page load, after the sprites (Option G: the rest are idle fetch-store, below)');
    t.w.QuestClipPreload.idlePrefetch();
    assert.deepEqual(t.requests.slice(3).sort(), SONG_URLS.filter((u) => !u.includes('lets-find-out-why')).sort(),
      'preload: idle prefetch fetch-stores every remaining eligible song');
    ok(t.inits.every((i) => i && i.cache === 'force-cache'),
      'preload: songs use force-cache like the hashed sprites (bytes local after first load)');
    // One-shot decoded handoff for a song.
    ok(typeof preload.takeSong === 'function', 'preload: takeSong handoff exists');
    const taken = preload.takeSong('lets-find-out-why-a-major');
    ok(!!taken, 'preload: the opening song can be taken in flight');
    ok(preload.takeSong('lets-find-out-why-a-major') === null,
      'preload: song handoff is one-shot, like the sprites');
    ok(preload.takeSong('no-such-song') === null,
      'preload: an unknown song takes nothing');
    t.pending.get('audio/lets-find-out-why-a-major.mp3')({
      ok: true, arrayBuffer: async () => ({ clip: 'song:find-out-why' })
    });
    const got = await taken;
    ok(got && got.decoded && got.decoded.decodedFrom.clip === 'song:find-out-why',
      'preload: the opening song is DECODED early, before the game scripts run');
    t.close();
  }
  {
    // Game list: warm the bytes at low priority, decode nothing
    // (the decode would be discarded on navigation).
    const t = bootPreload('games.html', {});
    ok(t.w.QuestClipPreload.started === true, 'games: warming started');
    assert.deepEqual(t.requests.slice(2), SONG_URLS,
      'games: all five songs are warmed while the child chooses');
    checks++;
    ok(t.inits.every((i) => i && i.priority === 'low' && i.cache === 'force-cache'),
      'games: song warming is low priority, force-cache');
    await flush();
    ok(t.w.QuestClipPreload.takeSong('look-again') === null,
      'games: warmed song bytes are released, the cache keeps them');
    t.close();
  }
  for (const opts of [{ soundOff: true }, { soundDisallowed: true }, { audio: false }]) {
    const t = bootPreload('addition-quest.html', opts);
    ok(t.w.QuestClipPreload.started === false && t.requests.length === 0,
      'preload: muted / disallowed / audio-less starts fetch nothing (songs included)');
    t.close();
  }
}

/* ================= transport adoption ================= */
function makeStorage() {
  const map = new Map();
  return { map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k) };
}
function freshAudio(opts) {
  opts = opts || {};
  const storage = makeStorage();
  global.sessionStorage = storage;
  global.location = { pathname: '/test/addition-quest.html' };
  global.document = { hidden: false };
  global.CountingNumbers = require('./counting-numbers');
  global.QuestSongs = require('./quest-songs');
  const log = { starts: [], stops: [], fetches: [], takeSongCalls: [] };
  class Ctx {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    decodeAudioData(bytes) {
      log.decodedBytes = bytes;
      return Promise.resolve({ duration: 3.25, sampleRate: 48000,
        length: 156000, numberOfChannels: 2, getChannelData: () => new Float32Array(8) });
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
  if (opts.preload) {
    global.QuestClipPreload = opts.preload(log);
  } else {
    delete global.QuestClipPreload;
  }
  global.fetch = (url, init) => {
    log.fetches.push({ url, init });
    if (opts.fetchImpl) return opts.fetchImpl(url, init);
    return Promise.resolve({ ok: true, arrayBuffer: async () => ({ url }) });
  };
  delete require.cache[require.resolve('./quest-audio')];
  const QuestAudio = require('./quest-audio');
  const audio = QuestAudio.create({ isSoundOn: () => true, isSoundAllowed: () => true });
  return { audio, log, storage, QuestAudio };
}
const SONG_BUFFER = { duration: 7.5, sampleRate: 48000, length: 360000,
  numberOfChannels: 2, getChannelData: () => new Float32Array(8) };

async function transport() {
  // Adoption: a preloaded decoded buffer is used as-is — no
  // fetch of the song URL, no second decode.
  {
    const w = freshAudio({ preload: (log) => ({
      context: () => null,
      take: () => null,
      takeSong: (name) => {
        log.takeSongCalls.push(name);
        return Promise.resolve({ decoded: SONG_BUFFER });
      }
    }) });
    w.audio.setJingleExercise('journey:1');
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === true, 'adopt: the opening song starts from the preload');
    ok(h.durationMs === 7500, 'adopt: duration comes from the preloaded buffer');
    assert.deepEqual(w.log.takeSongCalls, ['lets-find-out-why-a-major'],
      'adopt: the transport takes its own song from the preload');
    checks++;
    ok(w.log.fetches.filter((f) => f.url === 'audio/lets-find-out-why-a-major.mp3').length === 0,
      'adopt: the song is NOT refetched');
    ok(w.audio.findOutWhyPlayed() === true, 'adopt: the slot is claimed at the start, as before');
  }
  // Adoption is per-song: a move jingle takes its own stem.
  {
    const w = freshAudio({ preload: (log) => ({
      context: () => null,
      take: () => null,
      takeSong: (name) => {
        log.takeSongCalls.push(name);
        return Promise.resolve({ decoded: SONG_BUFFER });
      }
    }) });
    w.audio.setJingleExercise('journey:1');
    const h = w.audio.playTenInOne();
    ok(h && await h.promise === true, 'adopt: Ten in One starts from the preload');
    assert.deepEqual(w.log.takeSongCalls, ['ten-in-one-smooth'],
      'adopt: each jingle takes its own song stem');
    checks++;
  }
  // Preload hands over raw bytes (decode failed there): the
  // game decodes them on its own context, still no refetch.
  {
    const bytes = { rawSongBytes: true };
    const w = freshAudio({ preload: () => ({
      context: () => null,
      take: () => null,
      takeSong: () => Promise.resolve({ buffer: bytes })
    }) });
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === true, 'adopt-bytes: the song starts after a local decode');
    ok(w.log.decodedBytes === bytes, 'adopt-bytes: the preloaded bytes were decoded, not refetched bytes');
    ok(w.log.fetches.filter((f) => f.url === 'audio/lets-find-out-why-a-major.mp3').length === 0,
      'adopt-bytes: no refetch');
  }
  // Preload reported a transient error: one force-cache fetch
  // decides; the song still plays.
  {
    const w = freshAudio({ preload: () => ({
      context: () => null,
      take: () => null,
      takeSong: () => Promise.resolve({ error: true })
    }) });
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === true, 'fallback: a preload error falls back to a direct fetch and plays');
    const songFetch = w.log.fetches.find((f) => f.url === 'audio/lets-find-out-why-a-major.mp3');
    ok(!!songFetch, 'fallback: the song was fetched directly');
    ok(songFetch && songFetch.init && songFetch.init.cache === 'force-cache',
      'fallback: the direct fetch is force-cache (bytes may already be local from warming)');
  }
  // No preload at all (script absent / sound was off at page
  // load and turned on later): the direct fetch is force-cache
  // too, never the old plain max-age=0 fetch.
  {
    const w = freshAudio();
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === true, 'no-preload: the song still plays');
    const songFetch = w.log.fetches.find((f) => f.url === 'audio/lets-find-out-why-a-major.mp3');
    ok(songFetch && songFetch.init && songFetch.init.cache === 'force-cache',
      'no-preload: loadBuffer fetches with force-cache, not a plain fetch');
  }
  // A missing song in the preload (404): the fallback fetch
  // decides, the failure does not latch, the slot stays
  // unclaimed, and a later attempt can still sing.
  {
    let fail = true;
    const w = freshAudio({
      preload: () => ({
        context: () => null,
        take: () => null,
        takeSong: () => Promise.resolve({ missing: true })
      }),
      fetchImpl: () => fail
        ? Promise.resolve({ ok: false, status: 404 })
        : Promise.resolve({ ok: true, arrayBuffer: async () => ({}) })
    });
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === false, 'missing: a truly missing song resolves not-started');
    ok(w.audio.findOutWhyPlayed() === false, 'missing: the slot stays unclaimed');
    fail = false;
    const h2 = w.audio.playFindOutWhy();
    ok(h2 && await h2.promise === true, 'missing: a later attempt retries and plays (no latch)');
  }
}

/* ================= untouched restore ================= */
async function untouchedRestore() {
  const qa = read('quest-audio.js');
  ok(qa.includes('resetFindOutWhyClaim'), 'restore: the transport exposes a Find Out Why claim reset');
  {
    const w = freshAudio();
    ok(typeof w.audio.resetFindOutWhyClaim === 'function',
      'restore: resetFindOutWhyClaim is on the audio surface');
    w.audio.setJingleExercise('journey:1');
    const h = w.audio.playFindOutWhy();
    ok(h && await h.promise === true, 'restore: the song plays in the first presentation');
    ok(w.audio.findOutWhyPlayed() === true, 'restore: claimed after playing');
    // The return is a NEW presentation: a fresh transport on
    // the same storage (the song is no longer sounding there).
    // Its claim — the same one a tap-closed window would have
    // written — must reset, and the song must play as if new.
    const restored = w.QuestAudio.create({ isSoundOn: () => true, isSoundAllowed: () => true });
    restored.setJingleExercise('journey:1');
    ok(restored.findOutWhyPlayed() === true,
      'restore: the return presentation reads the surviving claim');
    ok(restored.playFindOutWhy() === null,
      'restore: without the reset the claimed exercise cannot replay (the old behaviour)');
    restored.resetFindOutWhyClaim();
    ok(restored.findOutWhyPlayed() === false,
      'restore: the reset clears the claim for this exercise');
    const h2 = restored.playFindOutWhy();
    ok(h2 && await h2.promise === true,
      'restore: after the reset the song plays again, as if new');
    // Scoped: the reset touches neither other songs nor
    // other exercises. (End the opening song first — the
    // no-overlap discipline defers a move song while it sounds.)
    const fowSrc = w.log.starts[w.log.starts.length - 1];
    if (fowSrc && fowSrc.onended) fowSrc.onended();
    const ht = restored.playTenInOne();
    ok(ht && await ht.promise === true, 'restore: a move song plays in the same exercise');
    restored.resetFindOutWhyClaim();
    ok(restored.tenInOnePlayed() === true,
      'restore: the reset leaves the move songs\' claims untouched');
    restored.setJingleExercise('journey:2');
    ok(restored.findOutWhyPlayed() === false,
      'restore: resetting journey:1 does not claim journey:2');
    restored.resetFindOutWhyClaim();
    restored.setJingleExercise('journey:1');
    ok(restored.findOutWhyPlayed() === false,
      'restore: journey:1 stays cleared after its own reset');
  }
  // Controller wiring (both Solve quests, mirrored): the
  // newProblem tail calls the start-of-exercise boundary
  // exactly once. Arrival Phases (2026-12-31): the boundary
  // takes no argument and attempts no song — the untouched-
  // restore claim reset is retired with the arrival song;
  // the claim reset now belongs to the visit attempt in the
  // controllers' patternSong hooks.
  for (const f of ['addition-quest.js', 'cancellation-quest.js']) {
    const src = read(f);
    ok(src.includes('startExerciseSong()'),
      f + ': the tail calls the boundary with no argument');
    ok(read('quest-keypad.js').includes('function answerEntered()'),
      f + ': the controller can tell an entered answer from an untouched exercise (answerEntered single-source in quest-keypad.js, slice 8)');
    /* startExerciseSong is single-source in quest-song-dance.js
     * (slice 10); its pins read that module. */
    ok(!read('quest-song-dance.js').includes('resetFindOutWhyClaim'),
      f + ': the boundary performs no claim reset — deals are quiet');
    ok(src.includes('questAudio.resetFindOutWhyClaim()'),
      f + ': the claim reset lives in the visit attempt (the patternSong hook)');
    ok(src.split('startExerciseSong(').length - 1 === 1 &&
       read('quest-song-dance.js').split('startExerciseSong(').length - 1 === 1,
      f + ': one definition (in quest-song-dance.js), one call site for the boundary');
  }
}

/* ================= sound-toggle hurry ================= */
function soundToggle() {
  for (const f of ['addition-quest.js', 'cancellation-quest.js']) {
    const src = read(f);
    const listenerAt = src.indexOf("document.addEventListener('click', function (e) {");
    ok(listenerAt !== -1, f + ': the any-button tap-to-end listener exists');
    const listener = src.slice(listenerAt, listenerAt + 1400);
    ok(listener.includes('sound-toggle'),
      f + ': the tap-to-end listener names the sound toggle');
    ok(listener.includes('fadeFindOutWhy'),
      f + ': the tap-to-end listener still fades the opening song for ordinary buttons');
    ok(/closest\('#sound-toggle'\)|closest\("#sound-toggle"\)|id === 'sound-toggle'|closest\('\[id=.sound-toggle.\]'\)/.test(listener) ||
       listener.includes("'#sound-toggle'"),
      f + ': a sound-toggle tap is exempted from the tap-to-end fade');
    const handlerAt = src.indexOf("soundBtn.addEventListener('click'");
    ok(handlerAt !== -1, f + ': the sound toggle handler exists');
    const handler = src.slice(handlerAt, handlerAt + 2200);
    ok(handler.includes("tap === 'hurry'") || handler.includes('tap === "hurry"'),
      f + ': a hurry tap still returns early (never mutes)');
    const muteAt = handler.indexOf('stopSpeech()');
    ok(muteAt !== -1 && !handler.includes('stopSongDance'),
      f + ': a real mute ends the song via stopSpeech — no dance remains to settle (Arrival Phases, 2026-12-31)');
  }
  // The inverse completion dance precedent this mirrors.
  ok(read('inverse-quest.js').includes("closest('#sound-toggle')"),
    'precedent: the completion-dance stopper already exempts #sound-toggle');
}

/* ================= headers ================= */
function headers() {
  const h = read('scripts/cloudflare/_headers');
  for (const prefix of ['/audio/', '/test/audio/']) {
    for (const voice of ['boy', 'girl']) {
      const rule = prefix + voice + '/numbers-*.mp3';
      ok(h.includes(rule), 'headers: immutable rule for ' + rule);
    }
  }
  ok((h.match(/Cache-Control: public, max-age=31536000, immutable/g) || []).length === 10,
    'headers: the four hashed-sprite rules plus the six ?h=-addressed asset rules are immutable (Option G)');
  // One /*.<ext> splat covers both slices (a splat matches "/"
  // too); a duplicate /test/*.<ext> rule would join a second
  // identical immutable value onto every /test/ asset.
  for (const ext of ['js', 'css', 'png', 'svg', 'ico', 'webmanifest']) {
    ok(h.includes('/*.' + ext + '\n  Cache-Control: public, max-age=31536000, immutable'),
      'headers: immutable splat rule for ?h= assets: *.' + ext);
    ok(!h.includes('/test/*.' + ext),
      'headers: no duplicate /test/ splat rule for *.' + ext);
  }
  ok(h.includes('Cache-Control: public, max-age=31536000, immutable'),
    'headers: sprites are cached for a year, immutably (the name is the version)');
  for (const swRule of ['/sw.js', '/test/sw.js']) {
    // The detach must come with the rule: /*.js also matches sw.js,
    // and joined values would serve "immutable, no-store" instead
    // of exactly no-store (matching rules run in pattern byte
    // order, so /*.js applies first and the detach removes it).
    ok(h.includes(swRule + '\n  ! Cache-Control\n  Cache-Control: no-store'),
      'headers: the worker script itself is exactly no-store: ' + swRule);
  }
  for (const song of SONGS) {
    ok(!h.includes(song), 'headers: no cache rule names the song ' + song +
      ' (a same-name song swap keeps its version-bump discipline)');
  }
  ok(h.includes('/release.json') && h.includes('Cache-Control: no-store'),
    'headers: the release files stay no-store');
}

(async () => {
  await preloadScript();
  await transport();
  await untouchedRestore();
  soundToggle();
  headers();
  console.log('audio-preload: ' + checks + ' checks passed — opening ' +
    'song fetched+decoded early and adopted via takeSong, eligible ' +
    'songs idle-prefetched, force-cache fallback, immutable hashed ' +
    'sprites and ?h= assets, sw.js no-store, untouched-restore ' +
    'claim reset, and the sound-toggle hurry exemption.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
