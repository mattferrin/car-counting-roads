'use strict';
/* The Quest transport's sprite loads: a load that never
 * settles must not wedge its key for the page's life
 * (Matt, 2026-12-30: no sound at all on entering the game,
 * and muting/unmuting and tapping never recovered it).
 *
 * quest-audio.js's loadClip kept an in-flight entry until
 * the load settled, and every retry shared it — the
 * discipline its own comment states for slow loads. But
 * the failure the song loader (SONG_LOAD_TIMEOUT_MS) and
 * reading-voices (CLIP_LOAD_TIMEOUT_MS) already document
 * for iOS is not a slow load: a decodeAudioData issued on
 * a locked context can stay pending indefinitely. Shared,
 * the wedged entry made spritesDecoded() permanently
 * false — the sound control stuck at loading/hurry, every
 * tap a 'hurry' that re-shared the same pending promise,
 * and no speech or song could ever start, on every Quest
 * page, for the whole session.
 *
 * This suite pins the repair at that one shared loader:
 * past LOAD_HARD_TIMEOUT_MS the in-flight entry is
 * dropped (the load itself is never discarded — a late
 * success still fills the cache), so the next retry
 * issues a fresh fetch + decode, which lands once the
 * context is live. Driven at module level with a fake
 * context whose decode hangs until the suite says
 * otherwise. Run with NODE_PATH=<jsdom> (no jsdom needed;
 * the runner's NODE_PATH is simply the suites' shared
 * convention). */
const assert = require('node:assert/strict');
const path = require('node:path');

let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms, what) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (fn()) return;
    await sleep(50);
  }
  throw new Error('timed out waiting for: ' + what);
}

let decodeMode = 'hang'; // 'hang' | 'ok'
const CHANNEL = new Float32Array(16);
class FakeCtx {
  constructor() { this.state = 'running'; this.destination = {}; }
  resume() { this.state = 'running'; return Promise.resolve(); }
  decodeAudioData(bytes) {
    if (decodeMode === 'hang') return new Promise(() => {});
    const file = (bytes && bytes.file) || '';
    return Promise.resolve({ __file: file, sampleRate: 100,
      length: 1600, numberOfChannels: 1, duration: 16,
      getChannelData: () => CHANNEL });
  }
  createBuffer(ch, len, rate) {
    return { numberOfChannels: ch, sampleRate: rate, length: len,
      duration: len / rate, copyToChannel() {},
      getChannelData: () => new Float32Array(len) };
  }
  createBufferSource() {
    return { buffer: null, connect() {}, disconnect() {},
      start() {}, stop() {} };
  }
  createGain() {
    return { gain: { value: 1, cancelScheduledValues() {},
        setValueAtTime() {}, linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {} },
      connect() {}, disconnect() {} };
  }
}

globalThis.CountingNumbers = require(path.join(__dirname, 'counting-numbers.js'));
globalThis.QuestSongs = require(path.join(__dirname, 'quest-songs.js'));
globalThis.AudioContext = FakeCtx;
globalThis.fetch = (url) => Promise.resolve({ ok: true, status: 200,
  arrayBuffer: () => Promise.resolve({ file: String(url) }) });

const QuestAudio = require(path.join(__dirname, 'quest-audio.js'));

(async () => {
  decodeMode = 'hang';
  const audio = QuestAudio.create({
    isSoundOn: () => true,
    isSoundAllowed: () => true
  });
  audio.preloadClips();
  await sleep(300);
  ok(!audio.spritesDecoded(),
    'sprites are not decoded while the decode hangs');

  /* Past the hard bound the wedged in-flight entries are
   * dropped; a retry then issues a FRESH decode, which
   * lands once decodes succeed again. Before the fix the
   * retry shared the wedged promise and this wait timed
   * out — the session stayed silent forever. */
  await sleep(10500);
  decodeMode = 'ok';
  audio.retrySpritesNow();
  await until(() => audio.spritesDecoded(), 8000,
    'sprites decoded after the wedged load was dropped and retried');
  ok(audio.spritesDecoded(),
    'sprites decoded after retry — the session recovers');
  eq(audio.soundState(), 'ready',
    'the sound control reads ready once the voices land');
  function eq(a, b, m) { assert.equal(a, b, m); checks++; }

  console.log('audio-load-retry: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
