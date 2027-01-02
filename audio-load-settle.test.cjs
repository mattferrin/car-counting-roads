'use strict';
/* A load that never settles must never wedge sound — or the
 * game — for the page's life (Matt, 2026-12-30: no sound at
 * all on entry, mute/unmute and taps never recovering it, and
 * a Shapes correct answer soft-locked with no Next).
 *
 * The failure mode is the one the codebase already documents
 * for iOS in reading-voices.js and for the songs in
 * quest-audio.js: a decodeAudioData issued on a locked
 * context can stay pending until a gesture — in the worst
 * case indefinitely. Two loaders were never given that
 * bound: the counting transport (counting-voices.js — the
 * shared machinery under Count Solve AND Shape Solve) raced
 * nothing and latched failures as permanent, and the praise
 * chain Shape Solve's commit contract (solve-party.js
 * celebrateCommitted) awaits runs through it: one hung
 * praise load meant done never fired, present() never ran,
 * and no Next ever appeared.
 *
 * This suite pins the audio-side guarantee at that shared
 * transport: every load the progression path can await
 * settles — buffer, genuinely-missing, or a bounded
 * transient failure — a transient failure is never latched
 * (the next acquire retries), a hung load trips a short
 * breaker so the rest of a chain fails fast into paced
 * silence instead of paying the bound per clip, and once
 * the breaker lapses a healthy decode is picked up again.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function within(promise, ms, what) {
  let id;
  const timeout = new Promise((_, reject) => {
    id = setTimeout(() => reject(new Error('never settled: ' + what)), ms);
  });
  try { return await Promise.race([promise, timeout]); }
  finally { clearTimeout(id); }
}

const CHANNEL = new Float32Array(40000);
let decodeMode = 'hang'; // 'hang' | 'ok' | 'reject'
class FakeSource {
  constructor() { this.buffer = null; this.onended = null; this.live = false; }
  connect() {} disconnect() {}
  start() { this.live = true; const s = this; setTimeout(() => { s.live = false; if (s.onended) s.onended(); }, 5); }
  stop() { this.live = false; if (this.onended) this.onended(); }
}
class FakeCtx {
  constructor() { this.state = 'running'; this.destination = {}; this.sources = []; }
  resume() { this.state = 'running'; return Promise.resolve(); }
  decodeAudioData(bytes) {
    if (decodeMode === 'hang') return new Promise(() => {});
    if (decodeMode === 'reject') return Promise.reject(new Error('decode failed'));
    const file = (bytes && bytes.file) || '';
    return Promise.resolve({ __file: file, sampleRate: 100, length: 40000,
      numberOfChannels: 1, duration: 400, getChannelData: () => CHANNEL });
  }
  createBuffer(ch, len, rate) {
    return { numberOfChannels: ch, sampleRate: rate, length: len,
      duration: len / rate, copyToChannel() {}, getChannelData: () => new Float32Array(len) };
  }
  createBufferSource() { const s = new FakeSource(); this.sources.push(s); return s; }
}

function boot() {
  const dom = new JSDOM('<!doctype html><body></body>', {
    url: 'https://example.test/test/shape-quest.html',
    runScripts: 'outside-only'
  });
  const w = dom.window;
  w.AudioContext = FakeCtx;
  w.fetch = (url) => Promise.resolve({ ok: true, status: 200,
    arrayBuffer: () => Promise.resolve({ file: String(url) }) });
  for (const f of ['counting-numbers.js', 'counting-bank.js',
    'shapes-bank.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js', 'shapes-voices.js']) {
    w.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
  }
  return w;
}

(async () => {
  /* ---- the transport itself: a hung sprite load settles
   * as a transient failure, and is NOT latched ---- */
  decodeMode = 'hang';
  let w = boot();
  let transport = w.CountingVoices.transport({ soundOn: () => true });
  const t0 = Date.now();
  const spriteResult = await within(Promise.all([
      // warm + a phrase load are the observable doors — the
      // phrase load stands for every load this transport
      // issues.
      transport.loadPhrase('boy', 'praise-good')
    ]), 9000, 'phrase load under a hung decode');
  ok(Date.now() - t0 < 9000, 'hung phrase load settled inside the bound');
  eq(spriteResult[0], null, 'hung load resolves as silence, not a buffer');

  /* ---- the progression contract: Shape Solve's correct
   * response (the praise chain celebrateCommitted awaits)
   * settles its done even when every decode hangs ---- */
  let token = 1;
  const voices = w.ShapesVoices.create({
    soundOn: () => true, chantToken: () => token });
  const doneAt = await within(new Promise((resolve) => {
    const start = Date.now();
    voices.speakCorrectResponse(token, 'circle', 'boy', 'girl', {
      done: () => resolve(Date.now() - start)
    });
  }), 12000, 'shapes correct response under a hung decode');
  ok(doneAt < 12000,
    'correct response settled (done fired) despite dead audio: ' + doneAt + 'ms');

  /* A second response in the same dead session fails fast
   * through the breaker — it must not pay the load bound
   * per clip again. */
  const doneAt2 = await within(new Promise((resolve) => {
    const start = Date.now();
    voices.speakCorrectResponse(token, 'circle', 'boy', 'girl', {
      done: () => resolve(Date.now() - start)
    });
  }), 6000, 'second correct response under a hung decode');
  ok(doneAt2 < 4000,
    'second response failed fast through the breaker: ' + doneAt2 + 'ms');

  /* ---- recovery: once the breaker lapses and decodes
   * succeed again, loads deliver buffers again — the dead
   * session was never latched. ---- */
  decodeMode = 'ok';
  await sleep(7000);
  const recovered = await within(
    transport.loadPhrase('boy', 'praise-good'), 5000,
    'phrase load after the breaker lapsed');
  ok(recovered && recovered.__file && recovered.__file.includes('praise-good'),
    'loads recover after the breaker lapses: a healthy decode lands');

  /* ---- a REJECTED decode is transient too: it settles,
   * and does not latch the clip as missing ---- */
  decodeMode = 'reject';
  w = boot();
  transport = w.CountingVoices.transport({ soundOn: () => true });
  const rejected = await within(
    transport.loadPhrase('girl', 'praise-right'), 9000,
    'phrase load under a rejecting decode');
  eq(rejected, null, 'rejected load resolves as silence');
  decodeMode = 'ok';
  await sleep(7000);
  const afterReject = await within(
    transport.loadPhrase('girl', 'praise-right'), 5000,
    'phrase load after a rejected decode');
  ok(afterReject && afterReject.__file,
    'a rejected decode was not latched: the retry lands the clip');

  console.log('audio-load-settle: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
