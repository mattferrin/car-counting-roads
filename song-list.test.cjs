'use strict';
/* Song-list single source of truth.
 *
 * The createJingle songs used to be enumerated four times:
 * the SONGS array in quest-clip-preload.js, the five _URL /
 * _SESSION_KEY constant pairs + createJingle instances in
 * quest-audio.js, and one restated copy each in
 * audio-preload.test.cjs and quest-clip-preload.test.cjs. Adding
 * a song in one place and missing another passed or failed by
 * luck of which suite ran, and a song added to the transport but
 * not the preload silently lost its early fetch+decode (the
 * PR #91 cold-load class). The set grew from five to nine on
 * 2026-12-26 with the inverse pair's four stage cues, added the
 * same way as every song before them: one entry each in the
 * quest-songs.js table, nothing restated anywhere else. The
 * inverse song redesign later the same day (Matt) replaced
 * those four clip entries with ONE entry — the whole
 * recording — because every cue, segment and arrangement the
 * family sings is an interval of it, sliced from the decoded
 * buffer in the transport: six entries, nothing restated
 * anywhere else. "Make a Ten" (2026-12-28) grew the set the
 * same way — one entry for the whole recording, its lesson
 * pieces sliced from the decoded buffer in the transport:
 * seven entries, nothing restated anywhere else.
 *
 * Now quest-songs.js is the ONLY enumeration: preload and
 * transport both build from it, and the test suites derive their
 * lists from it. This suite is the lock after that dedup — it
 * fails if a song-set enumeration reappears in a consumer or a
 * test copy, if a page stops loading quest-songs.js before the
 * preload, or if the table drifts from the assets on disk.
 * Individual songs named one at a time in a suite's drives are
 * legitimate one-off references, not enumerations. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

const SONGS = require('./quest-songs');
const KEYS = ['ten-in-one', 'still-ten', 'here-to-stay',
  'find-out-why', 'look-again', 'now-we-go-up-down', 'make-a-ten'];

/* A quoted song enumeration in a source: a quoted song URL or
 * claim prefix (the per-song data only the table may spell
 * out), or an array literal naming three or more song stems
 * (the hand-list shape). Individual songs referenced one at a
 * time by key — songEntry('still-ten'), a createJingle fetch
 * name — are consumption, not enumeration, and prose in
 * comments names songs unquoted. */
function quotedSongLiterals(src) {
  const hits = [];
  for (const s of SONGS) {
    for (const lit of ["'" + s.url + "'", "'" + s.claim + "'"]) {
      if (src.includes(lit)) hits.push(lit);
    }
  }
  const arrays = src.match(/\[[^\]]*\]/g) || [];
  for (const arr of arrays) {
    const stems = SONGS.filter((s) =>
      arr.includes("'" + s.stem + "'") || arr.includes('"' + s.stem + '"'));
    if (stems.length >= 3) hits.push('array of ' + stems.length + ' stems');
  }
  return hits;
}

(async () => {
  /* ---- the table itself ---- */
  ok(Array.isArray(SONGS) && SONGS.length === 7,
    'quest-songs: exactly seven songs');
  assert.deepEqual(SONGS.map((s) => s.key), KEYS,
    'quest-songs: the seven songs, in preload/transport order');
  checks++;
  for (const s of SONGS) {
    ok(s.url === 'audio/' + s.stem + '.mp3',
      'quest-songs: ' + s.key + ' url derives from its stem');
    ok(s.claim === 'mathachoo:' + s.key + '-played:',
      'quest-songs: ' + s.key + ' claim derives from its key');
    const asset = path.join(__dirname, s.url);
    /* The size floor proves a real asset, not a stub: every
     * entry is a full song of 100KB and up (the inverse
     * recording included) — the floor is 10KB so a truncated
     * or placeholder file still fails. */
    ok(fs.existsSync(asset) && fs.statSync(asset).size > 10000,
      'quest-songs: asset present at ' + s.url);
  }
  /* The two stems that are not their song's key — the historical
   * reason a name list and a claim list could drift. */
  const byKey = Object.fromEntries(SONGS.map((s) => [s.key, s]));
  ok(byKey['ten-in-one'].stem === 'ten-in-one-smooth',
    'quest-songs: Ten in One keeps its -smooth stem');
  ok(byKey['find-out-why'].stem === 'lets-find-out-why-a-major',
    'quest-songs: Find Out Why keeps its lets- stem');

  /* ---- consumers derive, never restate ---- */
  for (const f of ['quest-clip-preload.js', 'quest-audio.js']) {
    const hits = quotedSongLiterals(read(f));
    ok(hits.length === 0,
      f + ': no quoted song enumeration (found ' + hits.join(', ') + ')');
  }
  ok(read('quest-clip-preload.js').includes('QuestSongs'),
    'preload: builds from QuestSongs');
  ok(read('quest-audio.js').includes('QuestSongs'),
    'transport: builds from QuestSongs');

  /* ---- the former test copies are gone ---- */
  for (const f of ['audio-preload.test.cjs', 'quest-clip-preload.test.cjs']) {
    const src = read(f);
    ok(src.includes("require('./quest-songs')"),
      f + ': derives its song list from quest-songs');
    ok(!/'ten-in-one-smooth',\s*'still-ten'/.test(src),
      f + ': no restated song list');
  }

  /* ---- pages load the source before the preload ---- */
  for (const page of ['addition-quest.html', 'cancellation-quest.html',
      'free-play.html', 'games.html']) {
    const html = read(page);
    const songsAt = html.indexOf('src="quest-songs.js"');
    const preloadAt = html.indexOf('src="quest-clip-preload.js"');
    ok(songsAt !== -1 && preloadAt !== -1 && songsAt < preloadAt,
      page + ': quest-songs.js loads before quest-clip-preload.js');
    ok(!html.includes('src="quest-songs.js" defer'),
      page + ': quest-songs.js is not deferred (preload needs it)');
  }

  /* ---- negative control: the scan catches a re-introduced list ---- */
  {
    const synthetic = "var SONGS = ['ten-in-one-smooth', 'still-ten', 'look-again'];";
    ok(quotedSongLiterals(synthetic).length > 0,
      'negative control: a restated list in a consumer would fail');
    const syntheticClaim = "var K = 'mathachoo:look-again-played:';";
    ok(quotedSongLiterals(syntheticClaim).length > 0,
      'negative control: a restated claim prefix would fail');
  }

  /* ---- behaviour: preload and transport expose the table ---- */
  {
    const dom = new JSDOM('<!doctype html><body></body>', {
      url: 'https://example.test/test/addition-quest.html',
      runScripts: 'outside-only'
    });
    const w = dom.window;
    w.AudioContext = function () {
      this.state = 'suspended';
      this.decodeAudioData = async (bytes) => ({ decodedFrom: bytes });
    };
    w.fetch = () => Promise.resolve({
      ok: true, arrayBuffer: async () => ({})
    });
    w.eval(read('quest-songs.js'));
    w.eval(read('quest-clip-preload.js'));
    assert.deepEqual(Array.from(w.QuestClipPreload.songs),
      SONGS.map((s) => s.stem),
      'preload: songs exposed are the table stems, in order');
    checks++;
    w.close();
  }
  {
    global.QuestSongs = SONGS;
    global.CountingNumbers = require('./counting-numbers');
    delete require.cache[require.resolve('./quest-audio')];
    const QuestAudio = require('./quest-audio');
    const audio = QuestAudio.create({
      isSoundOn: () => true, isSoundAllowed: () => true });
    ok(audio.TEN_IN_ONE_URL === byKey['ten-in-one'].url,
      'transport: TEN_IN_ONE_URL is the table url');
    ok(audio.STILL_TEN_URL === byKey['still-ten'].url,
      'transport: STILL_TEN_URL is the table url');
    ok(audio.HERE_TO_STAY_URL === byKey['here-to-stay'].url,
      'transport: HERE_TO_STAY_URL is the table url');
    ok(audio.FIND_OUT_WHY_URL === byKey['find-out-why'].url,
      'transport: FIND_OUT_WHY_URL is the table url');
    ok(audio.LOOK_AGAIN_URL === byKey['look-again'].url,
      'transport: LOOK_AGAIN_URL is the table url');
    ok(audio.FIND_OUT_WHY_FADE_SEC === 0.4,
      'transport: the opening song keeps its declared 0.4s fade');
    delete global.QuestSongs;
  }

  console.log('song-list: ' + checks + ' checks passed — one song ' +
    'enumeration in quest-songs.js, consumed by preload, transport ' +
    'and tests; re-introduced lists fail');
})().catch((e) => { console.error(e); process.exitCode = 1; });
