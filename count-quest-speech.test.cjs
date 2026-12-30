'use strict';
/* Count Solve — the speech door and the tap-result lock
 * (Matt's device verdict, 2026-12-29, second round).
 *
 * Three behaviours, pinned with a fake AudioContext whose
 * sources the suite ends by hand, so playback lifetimes are
 * exact rather than timed:
 *
 *  1. THE DOOR (counting-voices.js, module level): one
 *     utterance at a time. A new entry — a digit's name, a
 *     rival response, the correct response, a fresh chant —
 *     stops the previous utterance's sources and retires
 *     its chain, so two of the page's sounds can never be
 *     heard together, whatever the controller's token does
 *     (tap results reuse the chant's token; the token alone
 *     could not serialise them, and the pile-up was real:
 *     five rapid wrong taps sounded four names at once).
 *  2. THE LOCK (the page, encoding + decoding): while a
 *     tap's spoken result plays, the exercise's inputs are
 *     disabled and the tapped key/chip wears .cq-result;
 *     the lock releases from the result's own done — never
 *     a fixed delay — and a stop (the sound toggle) releases
 *     it too. A rival chip is live again afterwards: the
 *     lock is a pause, never the permanent lock a wrong
 *     encoding key earns.
 *  3. THE TRANSITION: answering through the rival's
 *     response to the party and taking Next leaves nothing
 *     of the outgoing exercise sounding or yet to start —
 *     beginTurn stops the speech, and the party only ever
 *     presents after the correct response has ended.
 *
 * The icon half of the same verdict (the banner Next's
 * unconstrained sparkles) is pinned in count-quest.test.cjs
 * (the page links the icon sheet) and measured in the
 * real-browser acceptance drive; jsdom applies no
 * stylesheets here, so no geometry is asserted in this
 * suite. Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* ---------- fake audio ----------
 * A running context. decodeAudioData hands back a
 * 400-second fake at 100 samples/second (the real sprite
 * manifest's offsets run to ~305s), tagged with its file
 * so the suite can tell the voices context (the one that
 * decoded a numbers- sprite) from the celebration
 * transport's. Sources end only when the suite ends them,
 * or when stop() ends them — WebAudio's ended-on-stop,
 * which is what resolves the transport's play promises. */
const CHANNEL = new Float32Array(40000);
class FakeSource {
  constructor() {
    this.buffer = null; this.onended = null;
    this.started = false; this.stopped = false;
    this.ended = false; this.live = false;
  }
  connect() {}
  disconnect() {}
  start() { this.started = true; this.live = true; }
  stop() { this.stopped = true; this.finish(); }
  finish() {
    if (this.ended) return;
    this.ended = true; this.live = false;
    if (this.onended) this.onended();
  }
}
class FakeAudioContext {
  constructor() {
    this.state = 'running'; this.destination = {};
    this.sources = []; this.voicesCtx = false;
    FakeAudioContext.instances.push(this);
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
  decodeAudioData(bytes) {
    const file = (bytes && bytes.file) || '';
    if (file.includes('numbers-')) this.voicesCtx = true;
    return Promise.resolve({ __file: file, sampleRate: 100,
      length: 40000, numberOfChannels: 1, duration: 400,
      getChannelData: () => CHANNEL });
  }
  createBuffer(ch, len, rate) {
    return { __slice: true, numberOfChannels: ch, sampleRate: rate,
      length: len, duration: len / rate, copyToChannel() {},
      getChannelData: () => new Float32Array(len) };
  }
  createBufferSource() {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
}
FakeAudioContext.instances = [];

function fakeFetch(url) {
  return Promise.resolve({ ok: true,
    arrayBuffer: () => Promise.resolve({ file: String(url) }) });
}
/* The page's speech sources: everything the voices
 * context started (its slices and its praise phrases —
 * both are made on that one context). */
function speechSources(fromInstance) {
  const out = [];
  for (const ctx of FakeAudioContext.instances.slice(fromInstance || 0)) {
    if (!ctx.voicesCtx) continue;
    for (const s of ctx.sources) if (s.started) out.push(s);
  }
  return out;
}
const liveSpeech = (from) => speechSources(from).filter((s) => s.live);

const flush = async () => {
  for (let i = 0; i < 12; i++) await new Promise(setImmediate);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what) {
  for (let i = 0; i < 300; i++) {
    if (fn()) return;
    await sleep(10);
  }
  throw new Error('timed out waiting for: ' + what);
}
/* End live speech sources one at a time, letting each
 * chain step start the next, until the door is quiet. */
async function endAllSpeech(from) {
  for (let i = 0; i < 40; i++) {
    await flush();
    const live = liveSpeech(from);
    if (!live.length) return;
    live[0].finish();
  }
  throw new Error('speech never settled');
}

/* ---------- the page boot (count-quest.test.cjs's own
 * script list, with the fake audio installed) ---------- */
const html = fs.readFileSync(path.join(__dirname, 'count-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'counting-cars.js', 'count-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

function boot(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  dom.window.Math.random = () => 0;
  dom.window.AudioContext = FakeAudioContext;
  dom.window.fetch = fakeFetch;
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function key(doc, d) {
  return doc.querySelector(`#digit-pad [data-digit="${d}"]`);
}
const allKeysDisabled = (doc) =>
  [...doc.querySelectorAll('#digit-pad [data-digit]')].every((b) => b.disabled);

/* ================= 1. the door, module level ================= */
async function doorSection() {
    const from = FakeAudioContext.instances.length;
    globalThis.CountingBank = require('./counting-bank.js');
    globalThis.CountingNumbers = require('./counting-numbers.js');
    const savedFetch = globalThis.fetch;
    const savedAC = globalThis.AudioContext;
    globalThis.fetch = fakeFetch;
    globalThis.AudioContext = FakeAudioContext;
    try {
      require('./counting-voices.js');
      const CountingVoices = globalThis.CountingVoices;
      let token = 0;
      const voices = CountingVoices.create({
        soundOn: () => true, chantToken: () => token, report: () => {} });
      voices.warm();
      await until(() => voices.spritesReady(), 'door: sprites ready');

      // A chant starts; a digit's name supersedes it — the
      // chant's sounding buffer is stopped, never overlapped.
      voices.speakChantFor(token, 5, 'boy', 'girl', {});
      await until(() => liveSpeech(from).length === 1, 'door: chant sounding');
      const chantSrc = liveSpeech(from)[0];
      let nameDone = false;
      voices.speakName(token, 3, 'boy', () => { nameDone = true; });
      eq(chantSrc.stopped, true,
        'door: the name stops the chant\u2019s sounding buffer at once');
      await until(() => liveSpeech(from).length === 1 && !nameDone,
        'door: the name is sounding, alone');
      eq(liveSpeech(from).length, 1, 'door: exactly one utterance at a time');
      liveSpeech(from)[0].finish();
      await flush();
      eq(nameDone, true, 'door: the name\u2019s done fires when it ends');

      await doorSupersedeSection(voices, from, token);
    } finally {
      globalThis.fetch = savedFetch;
      globalThis.AudioContext = savedAC;
    }
}

/* A rival response starts; the correct response supersedes
 * it mid-chant — the rival chain is cut and its done still
 * answers (a lock held on it would be released, never
 * stranded). */
async function doorSupersedeSection(voices, from, token) {
  let rivalDone = false;
  voices.speakRivalResponse(token, 2, 'boy', 'girl',
    { done: () => { rivalDone = true; } });
  await until(() => liveSpeech(from).length === 1,
    'door: the rival opening is sounding');
  liveSpeech(from)[0].finish(); // the opening ends; the rival chant begins
  await until(() => liveSpeech(from).length === 1,
    'door: the rival chant is sounding');
  const rivalSrc = liveSpeech(from)[0];
  let correctDone = false;
  voices.speakCorrectResponse(token, 2, 'boy', 'girl',
    { done: () => { correctDone = true; } });
  eq(rivalSrc.stopped, true,
    'door: the correct response stops the rival chant at once');
  await flush();
  eq(rivalDone, true,
    'door: a superseded response’s done still fires');
  await endAllSpeech(from);
  eq(correctDone, true,
    'door: the correct response’s done fires at its end');
  eq(liveSpeech(from).length, 0, 'door: quiet at the end');
}

/* ================= 2. the lock, encoding ================= */
async function encodingSection() {
    const from = FakeAudioContext.instances.length;
    const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh');
    const doc = dom.window.document;
    await until(() => dom.window.CountingQuest.chantVoices &&
      dom.window.CountingQuest.chantVoices.sprites === 'ready',
      'encoding: sprites ready');
    // The opening chant paced out in silence at boot (the
    // sprites were still loading); let its march finish.
    await sleep(2200);

    // A wrong small key: its name is the tap's result.
    key(doc, '7').click();
    await until(() => liveSpeech(from).length === 1, 'encoding: the name sounds');
    ok(allKeysDisabled(doc),
      'lock: every pad key is disabled while the result plays');
    ok(key(doc, '7').classList.contains('cq-result'),
      'lock: the tapped key wears the result emphasis');
    const startedDuringLock = speechSources(from).length;
    key(doc, '8').click(); // a mash tap: it cannot land
    await flush();
    eq(speechSources(from).length, startedDuringLock,
      'lock: a tap during the result starts no new sound');
    liveSpeech(from)[0].finish();
    await flush();
    eq(key(doc, '8').disabled, false,
      'lock: the pad is live again the moment the result ends');
    eq(key(doc, '7').disabled, true,
      'lock: the wrong key itself stays locked (the ordinary wrong-tap rule)');
    eq(doc.querySelectorAll('.cq-result').length, 0,
      'lock: the emphasis is gone with the result');

    await encodingRivalSection(doc, from);

    // A stop releases the lock: the sound toggle mid-result
    // ends the result and frees the pad with it.
    key(doc, '3').click(); // a near digit: its name is the result
    await until(() => liveSpeech(from).length === 1, 'mute: the name sounds');
    ok(allKeysDisabled(doc), 'mute: the pad is held for the result');
    doc.getElementById('sound-toggle').click();
    await flush();
    eq(liveSpeech(from).length, 0, 'mute: the result is stopped');
    eq(key(doc, '8').disabled, false, 'mute: the lock releases with the stop');
    doc.getElementById('sound-toggle').click(); // sound back on
    return { dom, doc, from };
}

/* The rival key: "Almost!" + the true fact + the rival's
 * whole chant, the pad held for all of it — the correct
 * tap cannot land mid-response, and the pad is live again
 * at its end. */
async function encodingRivalSection(doc, from) {
  key(doc, '2').click();
  await until(() => liveSpeech(from).length === 1, 'rival: the opening sounds');
  ok(allKeysDisabled(doc), 'rival: the pad is held for the response');
  ok(key(doc, '2').classList.contains('cq-result'),
    'rival: the rival key wears the emphasis');
  key(doc, '1').click();
  await flush();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'rival: the correct tap cannot land during the response');
  await endAllSpeech(from);
  await flush();
  eq(key(doc, '1').disabled, false,
    'rival: the pad is live again when the response ends');
  eq(doc.querySelectorAll('.cq-result').length, 0,
    'rival: the emphasis is gone with the response');
}

/* ============ 3. the transition, same page ============ */
async function transitionSection({ dom, doc, from }) {
    key(doc, '1').click(); // the correct response, then the party
    await endAllSpeech(from);
    await flush();
    eq(doc.getElementById('celebrate-banner').hidden, false,
      'transition: the party presents after the correct response');
    const preNext = speechSources(from);
    ok(preNext.length > 0 && preNext.every((s) => !s.live),
      'transition: nothing is sounding when Next is offered');
    doc.getElementById('new-mystery').click();
    await flush();
    ok(doc.body.classList.contains('pattern-entry'),
      'transition: Next presents the pattern step, as after every win');
    ok(preNext.every((s) => !s.live),
      'transition: nothing from the outgoing exercise is live after Next');
    const startedAtNext = speechSources(from).length;
    doc.getElementById('new-mystery').click(); // leave the visit: a new exercise
    await flush();
    ok(speechSources(from).slice(0, startedAtNext).every((s) => !s.live),
      'transition: no outgoing source starts late, either');
    eq(dom.window.CountingQuest.statText().includes('Encounters completed: 1'),
      true, 'transition: the completed exercise stands counted');
    dom.window.close();
}

/* ================= 2b. the lock, decoding ================= */
async function decodingSection() {
    const from = FakeAudioContext.instances.length;
    const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode');
    const doc = dom.window.document;
    await until(() => dom.window.CountingQuest.chantVoices &&
      dom.window.CountingQuest.chantVoices.sprites === 'ready',
      'decoding: sprites ready');
    const chips = [...doc.querySelectorAll('.cq-chip')];
    const rival = chips.find((c) => c.dataset.role === 'rival');
    const target = chips.find((c) => c.dataset.role === 'target');
    rival.click();
    await until(() => liveSpeech(from).length === 1, 'decoding: the opening sounds');
    ok(chips.every((c) => c.disabled),
      'decoding lock: every choice is disabled during the response');
    ok(rival.classList.contains('cq-result'),
      'decoding lock: the rival chip wears the emphasis');
    target.click();
    await flush();
    eq(doc.getElementById('celebrate-banner').hidden, true,
      'decoding lock: the target tap cannot land during the response');
    await endAllSpeech(from);
    await flush();
    eq(rival.disabled, false,
      'decoding lock: the rival choice is live again — the lock was a pause, not a lockout');
    eq(doc.querySelectorAll('.cq-result').length, 0,
      'decoding lock: the emphasis is gone with the response');
    target.click();
    await endAllSpeech(from);
    await flush();
    eq(doc.getElementById('celebrate-banner').hidden, false,
      'decoding: the target completes once the response has ended');
    dom.window.close();
}

async function main() {
  await doorSection();
  const ctx = await encodingSection();
  await transitionSection(ctx);
  await decodingSection();
  console.log(`count-quest-speech: ${checks} checks passed`);
}

const watchdog = setTimeout(() => {
  console.error('count-quest-speech: timed out');
  process.exit(1);
}, 60000);
main().then(() => clearTimeout(watchdog))
  .catch((e) => { console.error(e); process.exit(1); });
