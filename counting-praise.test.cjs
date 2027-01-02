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
 *  2. WRONG PICK: no response at all (Matt's near-miss
 *     correction, 2026-12-29, superseding the rebalance's
 *     first Count draft, which answered a rival pick with
 *     "Almost!" + a true fact + the rival's chant). A
 *     digit either is the count or it isn't — no partial
 *     knowledge, no ceremony: the picked number speaks
 *     its own name once through speakName, and that is
 *     the whole feedback. The module does not even carry
 *     a rival response to wire up. Exclusivity survives
 *     and widens: no praise-* file is fetched or played
 *     anywhere in a wrong pick's feedback — and neither
 *     is any almost or rel-* phrase; the old fused
 *     phrases (praise-almost / praise-great) are fetched
 *     or played by NO response — they survive only as
 *     the slices' vouched sources in the manifest.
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
 * from praise-great (the generator's PHRASE_SLICES).
 * These bytes ARE Word Solve's correct-answer clips —
 * the same files. */
const SLICE_SHA256 = {
  'boy/praise-good': 'f35353d64f333d7a5257b4cbd76868cf1540b6c09849cc9b3f572311f467fdc8',
  'girl/praise-good': '6d2381015bade8a8ee9802d163ef13049dd0a117d86d0b6a2ccdbac2bee23977',
  'boy/praise-right': 'd62cc23e47a687e769057cbb98c44bd0500fafbfcb379ed772d835d2a06659b3',
  'girl/praise-right': '63f759a686e4809c62c0a44bb339c53800858b33227c928f231f6650254c8d3a',
};
for (const [stem, want] of Object.entries(SLICE_SHA256)) {
  const bytes = fs.readFileSync(
    path.join(__dirname, 'audio', stem + '.mp3'));
  eq(crypto.createHash('sha256').update(bytes).digest('hex'), want,
    `clips: ${stem}.mp3 is byte-for-byte the vouched slice`);
}

/* The manifest vouches every phrase the ladder speaks —
 * and still vouches the slices' sources. (The almost
 * slice and the rel-* phrases stay vouched recordings in
 * the manifest, unspoken by any Count response since the
 * near-miss correction — the same standing praise-almost
 * itself has always had as a slice source.) */
global.self = globalThis;
(0, eval)(fs.readFileSync(path.join(__dirname, 'reading-word-clips.js'), 'utf8'));
const phrases = globalThis.ReadingWordClips.phrases;
for (const id of ['praise-good', 'praise-right',
  'praise-almost', 'praise-great']) {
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

/* ---- the count-off: the encoding submit's sequence ----
 * (Matt, 2027-01-02 — a closed ruling, scoped to the
 * encoding submit alone): with the bank's count-off plan
 * passed, the response's counted sequence is the PURE
 * count — zero, one, two, …, N, by ones, every number
 * sounding once, in order, in the counting voice — with
 * NO whole-number bookends: the target is not announced
 * before the count and not repeated after it; the
 * count's last word is the answer. The praise before it
 * is untouched (a separate beat, not a bookend — the
 * same two clips, in the same order, as correctSection
 * pins). The separation stands beside it: correctSection
 * above passes NO plan and pins the chant shape
 * ([5, 1, 2, 3, 4, 5, 5]) — that is decoding's reward,
 * unchanged; the chant itself is untouched too. */
async function countOffSection(voices, token, Numbers) {
  const range = (n) => Array.from({ length: n + 1 }, (_, v) => v);
  const sliceLen = (voice, v) => Math.floor(Numbers[voice][v][1] * 100);
  /* A teen target: 17. */
  played.length = 0; fetched.length = 0;
  const heard17 = [];
  let done17 = false;
  voices.speakCorrectResponse(token, 17, 'boy', 'girl', {
    onStep: (v) => heard17.push(v),
    done: () => { done17 = true; } },
    globalThis.CountingBank.countOffPlan(17));
  await endAll();
  eq(done17, true, 'count-off (17): the response completes');
  deep(voices.info().lastPlan, range(17),
    'count-off (17): the plan is the pure count from zero by ones — no bookends');
  deep(heard17, range(17),
    'count-off (17): onStep marches from zero — the light starts at none and climbs by ones');
  deep(played.filter((p) => p.file).map((p) => p.file),
    ['audio/boy/praise-good.mp3', 'audio/boy/praise-right.mp3'],
    'count-off (17): praise stands first, intact — a separate beat, not a bookend');
  deep(played.filter((p) => p.sliceLen),
    range(17).map((v) => ({ sliceLen: sliceLen('girl', v) })),
    'count-off (17): every number 0–17 sounds once, in order, in the counting voice — nothing frames it');
  /* A sub-ten target: 7. */
  played.length = 0;
  const heard7 = [];
  let done7 = false;
  voices.speakCorrectResponse(token, 7, 'boy', 'girl', {
    onStep: (v) => heard7.push(v),
    done: () => { done7 = true; } },
    globalThis.CountingBank.countOffPlan(7));
  await endAll();
  eq(done7, true, 'count-off (7): the response completes');
  deep(voices.info().lastPlan, range(7),
    'count-off (7): the plan is the pure count from zero by ones');
  deep(heard7, range(7), 'count-off (7): onStep marches from zero');
  deep(played.filter((p) => p.sliceLen),
    range(7).map((v) => ({ sliceLen: sliceLen('girl', v) })),
    'count-off (7): every number 0–7 sounds once, in order');
}

/* ---- the wrong pick: its own name, and nothing else ----
 * A near miss (6 picked for 5) is the case that used to
 * earn the ceremony. Now the module does not know the
 * target at all: speakName speaks the picked number's
 * name, once, and the feedback is over. The pins are
 * behavioural: exactly one sprite slice sounds (the
 * picked value's, told by the manifest's own duration),
 * and NO phrase file of any kind is fetched — no praise
 * (the exclusivity the rebalance pinned), no almost, no
 * rel-* glue (the correction's wider ban). */
async function wrongPickSection(voices, token, Numbers) {
  eq(typeof voices.speakRivalResponse, 'undefined',
    'wrong pick: the module carries no rival response to wire up');
  ok(!('lastOpening' in voices.info()),
    'wrong pick: no opening is composed or noted, ever');
  played.length = 0; fetched.length = 0;
  let nameDone = false;
  voices.speakName(token, 6, 'girl', () => { nameDone = true; });
  await endAll();
  eq(nameDone, true, 'wrong pick: the name\u2019s done fires at its end');
  const sliceLen = (voice, v) => Math.floor(Numbers[voice][v][1] * 100);
  deep(played, [{ sliceLen: sliceLen('girl', 6) }],
    'wrong pick: exactly the picked number\u2019s name sounds, once');
  ok(!fetched.some((u) => /praise-|almost|rel-/.test(u)),
    'wrong pick EXCLUSIVITY: no praise, almost or fact phrase is fetched');
  ok(!played.some((p) => p.file),
    'wrong pick EXCLUSIVITY: no phrase clip sounds at all');
}

async function main() {
  globalThis.CountingBank = require('./counting-bank.js');
  const Numbers = require('./counting-numbers.js');
  globalThis.CountingNumbers = Numbers;
  globalThis.fetch = fakeFetch;
  globalThis.AudioContext = FakeAudioContext;
  require('./counting-transport.js');
      require('./narration-hold.js');
      require('./counting-voices.js');
  const token = 0;
  const voices = globalThis.CountingVoices.create({
    soundOn: () => true, chantToken: () => token, report: () => {} });
  voices.warm();
  await until(() => voices.spritesReady(), 'voices: sprites ready');
  await correctSection(voices, token);
  await countOffSection(voices, token, Numbers);
  await wrongPickSection(voices, token, Numbers);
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
