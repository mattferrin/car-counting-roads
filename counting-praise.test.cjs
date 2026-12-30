'use strict';
/* Count Solve — the praise rebalance (Matt, 2026-12-29),
 * pinned at the voices module with a fake AudioContext
 * whose sources the suite ends by hand.
 *
 * The old ladder (the divergence this build closes): the
 * correct answer spoke "Great job. You're right."
 * (praise-great) and the rival spoke "Good job — almost!"
 * (praise-almost) — and Aliya preferred the rival's
 * response, because "Good job" is the familiar phrase and
 * its delivery out-praised the correct answer's. Word
 * Solve shipped the rebalance in PR #282; this suite pins
 * Count's mirror of it:
 *
 *  1. CORRECT: "Good job!" + "You're right." — praise-good
 *     then praise-right, in the lead voice, ahead of the
 *     number's own chant: the EXACT vouched slices Word
 *     speaks, pinned byte-for-byte below (sha256 of the
 *     shipped files — a regenerated delivery fails here
 *     until it is re-vouched on purpose).
 *  2. RIVAL: NO praise, ever. "Almost!" (the vouched tail
 *     slice of praise-almost), then the true fact composed
 *     of vouched units — the landed number's sprite name,
 *     the relation phrase, the target's sprite name — then
 *     the rival's chant, exactly as before. Exclusivity is
 *     behavioural: no praise-* file is fetched or played
 *     anywhere in a rival response, and the old fused
 *     phrases (praise-almost / praise-great) are fetched
 *     or played by NEITHER response — they survive only
 *     as the slices' vouched sources in the manifest.
 *  3. The fact's shape is data (counting-bank.js's
 *     rivalOpeningPlan, pinned in counting-bank.test.cjs);
 *     here the played order is pinned against it through
 *     the transport's noted opening.
 *
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* ---------- the byte-for-byte pins ----------
 * sha256 of the shipped slice files: praise-good is cut
 * from the vouched praise-almost take and praise-right
 * from praise-great (the generator's PHRASE_SLICES);
 * almost is praise-almost's tail. These bytes ARE Word
 * Solve's correct-answer clips — the same files. */
const SLICE_SHA256 = {
  'boy/praise-good': 'f35353d64f333d7a5257b4cbd76868cf1540b6c09849cc9b3f572311f467fdc8',
  'girl/praise-good': '6d2381015bade8a8ee9802d163ef13049dd0a117d86d0b6a2ccdbac2bee23977',
  'boy/praise-right': 'd62cc23e47a687e769057cbb98c44bd0500fafbfcb379ed772d835d2a06659b3',
  'girl/praise-right': '63f759a686e4809c62c0a44bb339c53800858b33227c928f231f6650254c8d3a',
  'boy/almost': 'ff14bfe6cdadf9c2bcb9f26e02f0ed7b800f91c9a6884bf980b40d85f3639285',
  'girl/almost': '3cad13c028ebe0797faf389509b01bcc9e672ee707caee5242b4402caa54bfc3',
};
for (const [stem, want] of Object.entries(SLICE_SHA256)) {
  const bytes = fs.readFileSync(
    path.join(__dirname, 'audio', stem + '.mp3'));
  eq(crypto.createHash('sha256').update(bytes).digest('hex'), want,
    `clips: ${stem}.mp3 is byte-for-byte the vouched slice`);
}

/* The manifest vouches every phrase the ladder speaks —
 * and still vouches the slices' sources. */
global.self = globalThis;
(0, eval)(fs.readFileSync(path.join(__dirname, 'reading-word-clips.js'), 'utf8'));
const phrases = globalThis.ReadingWordClips.phrases;
for (const id of ['praise-good', 'praise-right', 'almost',
  'rel-one-more', 'rel-one-less', 'rel-ten-more', 'rel-ten-less',
  'rel-swap', 'praise-almost', 'praise-great']) {
  eq(phrases[id], true, `clips: the manifest vouches ${id}`);
}

/* ---------- fake audio (count-quest-speech.test.cjs's) ----------
 * decodeAudioData tags each buffer with its file, so a
 * played phrase names itself; sprite slices are buffers
 * the context made, tagged with their length, which the
 * real manifest maps back to a number value. */
const CHANNEL = new Float32Array(40000);
const fetched = [];
const played = []; // { file } for phrases, { sliceLen } for slices
class FakeSource {
  constructor() { this.buffer = null; this.onended = null; this.live = false; this.ended = false; }
  connect() {}
  disconnect() {}
  start() {
    this.live = true;
    played.push(this.buffer && this.buffer.__file
      ? { file: this.buffer.__file } : { sliceLen: this.buffer.length });
  }
  stop() { this.finish(); }
  finish() {
    if (this.ended) return;
    this.ended = true; this.live = false;
    if (this.onended) this.onended();
  }
}
class FakeAudioContext {
  constructor() { this.state = 'running'; this.destination = {}; this.sources = []; }
  resume() { this.state = 'running'; return Promise.resolve(); }
  decodeAudioData(bytes) {
    const file = (bytes && bytes.file) || '';
    return Promise.resolve({ __file: file, sampleRate: 100,
      length: 40000, numberOfChannels: 1, duration: 400,
      getChannelData: () => CHANNEL });
  }
  createBuffer(ch, len, rate) {
    return { numberOfChannels: ch, sampleRate: rate, length: len,
      duration: len / rate, copyToChannel() {},
      getChannelData: () => new Float32Array(len) };
  }
  createBufferSource() { const s = new FakeSource(); this.sources.push(s); return s; }
}
function fakeFetch(url) {
  fetched.push(String(url));
  return Promise.resolve({ ok: true,
    arrayBuffer: () => Promise.resolve({ file: String(url) }) });
}
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what) {
  for (let i = 0; i < 300; i++) { if (fn()) return; await sleep(10); }
  throw new Error('timed out waiting for: ' + what);
}

/* End every sounding source, one at a time, letting each
 * chain step start the next, until quiet. */
async function endAll() {
  for (let i = 0; i < 60; i++) {
    await flush();
    const s = liveRegistry.find((x) => x.live);
    if (!s) return;
    s.finish();
  }
  throw new Error('speech never settled');
}

/* ---- the correct answer: the praise is here ---- */
async function correctSection(voices, token) {
  played.length = 0; fetched.length = 0;
  let correctDone = false;
  voices.speakCorrectResponse(token, 5, 'boy', 'girl',
    { done: () => { correctDone = true; } });
  await endAll();
  eq(correctDone, true, 'correct: the response completes');
  const correctPhrases = played.filter((p) => p.file).map((p) => p.file);
  deep(correctPhrases,
    ['audio/boy/praise-good.mp3', 'audio/boy/praise-right.mp3'],
    'correct: "Good job!" then "You\u2019re right.", in the lead voice, in order');
  ok(!fetched.some((u) => /praise-(great|almost)/.test(u)),
    'correct: the old fused phrases are never even fetched');
  deep(voices.info().lastPlan, [5, 1, 2, 3, 4, 5, 5],
    'correct: the number\u2019s own chant follows the praise, as before');
}

/* ---- the rival: "Almost!" + the true fact, no praise ---- */
async function rivalSection(voices, token, Numbers) {
  played.length = 0; fetched.length = 0;
  let rivalDone = false;
  voices.speakRivalResponse(token, 6, 'boy', 'girl',
    { done: () => { rivalDone = true; } }, 5);
  await endAll();
  eq(rivalDone, true, 'rival: the response completes');
  deep(voices.info().lastOpening,
    [{ phrase: 'almost' }, { value: 6 },
     { phrase: 'rel-one-more' }, { value: 5 }],
    'rival: the opening is "Almost! Six is one more than five."');
  const rivalPhrases = played.filter((p) => p.file).map((p) => p.file);
  deep(rivalPhrases,
    ['audio/girl/almost.mp3', 'audio/girl/rel-one-more.mp3'],
    'rival: the almost and the relation sound in the other voice, in order');
  ok(!fetched.some((u) => u.includes('praise-')),
    'rival EXCLUSIVITY: no praise clip is fetched, let alone played');
  ok(!played.some((p) => p.file && p.file.includes('praise-')),
    'rival EXCLUSIVITY: no praise clip sounds in a near-miss response');
  /* The fact's two names are sprite slices, in order:
   * landed (6) before target (5), told apart by the
   * manifest's own durations. */
  const sliceLen = (voice, v) => Math.floor(Numbers[voice][v][1] * 100);
  assert.notEqual(sliceLen('girl', 6), sliceLen('girl', 5),
    'precondition: 5 and 6 slice apart in the girl sprite');
  const factSlices = [];
  let seenAlmost = false, seenRel = false;
  for (const p of played) {
    if (p.file && p.file.includes('almost')) seenAlmost = true;
    else if (p.file && p.file.includes('rel-')) seenRel = true;
    else if (seenAlmost && !seenRel && p.sliceLen !== undefined) factSlices.push(p.sliceLen);
    else if (seenRel && p.sliceLen !== undefined && factSlices.length < 2) factSlices.push(p.sliceLen);
  }
  deep(factSlices, [sliceLen('girl', 6), sliceLen('girl', 5)],
    'rival: the fact names the landed number, then the target');
  deep(voices.info().lastPlan, [6, 1, 2, 3, 4, 5, 6, 6],
    'rival: the rival\u2019s own chant follows the fact, as before');
}

/* ---- the swap fact, decoding's other rival shape ---- */
async function swapSection(voices, token) {
  played.length = 0; fetched.length = 0;
  voices.speakRivalResponse(token, 43, 'boy', 'girl',
    { done: () => {} }, 34);
  await endAll();
  deep(voices.info().lastOpening,
    [{ phrase: 'almost' }, { value: 43 },
     { phrase: 'rel-swap' }, { value: 34 }],
    'rival (swap): "Almost! Forty-three swaps the digits of thirty-four."');
  ok(!fetched.some((u) => u.includes('praise-')),
    'rival (swap) EXCLUSIVITY: no praise clip is fetched');
}

async function main() {
  globalThis.CountingBank = require('./counting-bank.js');
  const Numbers = require('./counting-numbers.js');
  globalThis.CountingNumbers = Numbers;
  globalThis.fetch = fakeFetch;
  globalThis.AudioContext = FakeAudioContext;
  require('./counting-voices.js');
  const token = 0;
  const voices = globalThis.CountingVoices.create({
    soundOn: () => true, chantToken: () => token, report: () => {} });
  voices.warm();
  await until(() => voices.spritesReady(), 'voices: sprites ready');
  await correctSection(voices, token);
  await rivalSection(voices, token, Numbers);
  await swapSection(voices, token);
  console.log(`counting-praise: ${checks} checks passed`);
}

/* Register every fake source as it is created, so the
 * suite can end what is sounding. */
const origCreate = FakeAudioContext.prototype.createBufferSource;
FakeAudioContext.prototype.createBufferSource = function () {
  const s = origCreate.call(this);
  main.registry.push(s);
  return s;
};
main.registry = [];
const liveRegistry = main.registry;

const watchdog = setTimeout(() => {
  console.error('counting-praise: timed out');
  process.exit(1);
}, 60000);
main().then(() => clearTimeout(watchdog))
  .catch((e) => { console.error(e); process.exit(1); });
