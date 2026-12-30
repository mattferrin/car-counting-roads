'use strict';
/* Count Solve — the speech door and the tap-result lock
 * (Matt's device verdict, 2026-12-29, second round; the
 * lock refined by his near-miss correction, same day).
 *
 * Three behaviours, pinned with a fake AudioContext whose
 * sources the suite ends by hand, so playback lifetimes are
 * exact rather than timed:
 *
 *  1. THE DOOR (counting-voices.js, module level): one
 *     utterance at a time. A new entry — a digit's name,
 *     the correct response, a fresh chant — stops the
 *     previous utterance's sources and retires its chain,
 *     so two of the page's sounds can never be heard
 *     together, whatever the controller's token does
 *     (tap results reuse the chant's token; the token
 *     alone could not serialise them, and the pile-up was
 *     real: five rapid wrong taps sounded four names at
 *     once). The module carries no rival response at all.
 *  2. THE SPLIT (the page, encoding + decoding): a WRONG
 *     pick — the rival included — speaks only the picked
 *     number's name, UNLOCKED: every input stays live, no
 *     key or chip wears .cq-result, and any next tap cuts
 *     the name at the door and lands (a speaking tap
 *     supersedes it; the silent intermediate-digit tap
 *     cuts it through the controller's feedback cut). The
 *     tap-result LOCK holds for the correct answer's
 *     sequence alone: inputs disabled, the tapped key or
 *     chip wearing .cq-result, releasing from the
 *     sequence's own done — never a fixed delay. A wrong
 *     encoding key still retires itself (the ordinary
 *     wrong-tap rule); that is the key's own state, not
 *     the lock.
 *  3. THE TRANSITION: answering through to the party and
 *     taking Next leaves nothing of the outgoing exercise
 *     sounding or yet to start — beginTurn stops the
 *     speech, and the party only ever presents after the
 *     correct response has ended.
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
/* The arrival's Start handoff: the tap fades the song and
 * the exercise's question sounds (count-arrival.js). */
async function startHandoff(doc, from) {
  doc.getElementById('chant-replay').click();
  await until(() => liveSpeech(from).length === 1,
    'arrival: the question sounds after the Start handoff');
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
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js', 'counting-cars.js', 'count-pad.js', 'count-arrival.js', 'count-quest.js']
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

/* A wrong pick's name is sounding; the correct response
 * supersedes it — the name is cut at the door and its done
 * still answers, so nothing that tracked the name can be
 * stranded. And the module surface itself is pinned: no
 * rival response exists to wire up. */
async function doorSupersedeSection(voices, from, token) {
  eq(typeof voices.speakRivalResponse, 'undefined',
    'door: the module carries no rival response');
  let nameDone = false;
  voices.speakName(token, 2, 'boy', () => { nameDone = true; });
  await until(() => liveSpeech(from).length === 1,
    'door: the wrong pick\u2019s name is sounding');
  const nameSrc = liveSpeech(from)[0];
  let correctDone = false;
  voices.speakCorrectResponse(token, 2, 'boy', 'girl',
    { done: () => { correctDone = true; } });
  eq(nameSrc.stopped, true,
    'door: the correct response stops the name at once');
  await flush();
  eq(nameDone, true,
    'door: a cut name\u2019s done still fires');
  await endAllSpeech(from);
  eq(correctDone, true,
    'door: the correct response’s done fires at its end');
  eq(liveSpeech(from).length, 0, 'door: quiet at the end');
}

/* ================= 2. the split, encoding ================= */
async function encodingSection() {
    const from = FakeAudioContext.instances.length;
    const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=fresh');
    const doc = dom.window.document;
    await until(() => dom.window.CountingQuest.chantVoices &&
      dom.window.CountingQuest.chantVoices.sprites === 'ready',
      'encoding: sprites ready');
    // The arrival owns the first exercise (count-arrival.js):
    // the Start tap hands off to the chant; ending it opens.
    eq(dom.window.CountingQuest.arrivalState(), 'song',
      'arrival: the session opens in the song state');
    await startHandoff(doc, from);
    await endAllSpeech(from);
    await flush();
    eq(dom.window.CountingQuest.arrivalState(), 'open',
      'arrival: the exercise opens when its question ends');

    // A wrong small key: its name sounds, UNLOCKED.
    key(doc, '7').click();
    await until(() => liveSpeech(from).length === 1, 'encoding: the name sounds');
    const name7 = liveSpeech(from)[0];
    eq(key(doc, '8').disabled, false,
      'unlocked: the pad stays live while a wrong name sounds');
    eq(key(doc, '1').disabled, false,
      'unlocked: the correct key stays live, above all');
    eq(key(doc, '7').disabled, true,
      'unlocked: the wrong key itself retires (the ordinary wrong-tap rule)');
    eq(doc.querySelectorAll('.cq-result').length, 0,
      'unlocked: no key wears the result emphasis for a wrong pick');

    // A mash tap LANDS now: it cuts the sounding name at
    // the door and speaks its own.
    key(doc, '8').click();
    await flush();
    eq(name7.stopped, true,
      'interrupt: the next tap cuts the sounding name at the door');
    await until(() => liveSpeech(from).length === 1,
      'interrupt: the new name sounds, alone');
    eq(key(doc, '8').disabled, true,
      'interrupt: the second wrong key retires too');
    eq(key(doc, '1').disabled, false,
      'interrupt: the pad is still live');
    liveSpeech(from)[0].finish();
    await flush();

    // A stop ends the name: the sound toggle mid-name.
    key(doc, '3').click(); // a near digit: its name sounds
    await until(() => liveSpeech(from).length === 1, 'mute: the name sounds');
    doc.getElementById('sound-toggle').click();
    await flush();
    eq(liveSpeech(from).length, 0, 'mute: the name is stopped');
    doc.getElementById('sound-toggle').click(); // sound back on

    await encodingRivalSection(doc, from);
    return { dom, doc, from };
}

/* The rival key: no ceremony at all — its name alone,
 * unlocked, exactly like any wrong key. The correct tap
 * lands DURING the name: it cuts the name at the door,
 * and the lock engages for the correct sequence alone,
 * the tapped key wearing the emphasis until the sequence
 * ends and the party presents. */
async function encodingRivalSection(doc, from) {
  const before = speechSources(from).length;
  key(doc, '2').click();
  await until(() => liveSpeech(from).length === 1, 'rival: its name sounds');
  const nameSrc = liveSpeech(from)[0];
  const started = speechSources(from).slice(before);
  eq(started.length, 1, 'rival: exactly one sound starts for the pick');
  ok(!started[0].buffer || !started[0].buffer.__file,
    'rival: the one sound is a number name, not a phrase clip');
  eq(key(doc, '1').disabled, false,
    'rival: the pad stays live — no lock for a wrong pick');
  eq(doc.querySelectorAll('.cq-result').length, 0,
    'rival: no emphasis for a wrong pick');
  key(doc, '1').click(); // the correct tap, mid-name
  await flush();
  eq(nameSrc.stopped, true,
    'interrupt: the correct tap cuts the rival\u2019s name at once');
  await until(() => liveSpeech(from).length >= 1, 'correct: the ladder sounds');
  ok(allKeysDisabled(doc),
    'correct lock: every pad key is disabled during the correct sequence');
  ok(key(doc, '1').classList.contains('cq-result'),
    'correct lock: the correct key wears the emphasis');
  await endAllSpeech(from);
  await flush();
  eq(doc.querySelectorAll('.cq-result').length, 0,
    'correct lock: the emphasis is gone with the sequence');
}

/* ============ 3. the transition, same page ============ */
async function transitionSection({ dom, doc, from }) {
    // The encoding section ended with the correct sequence
    // finished and the party presented.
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

/* ================= 2b. the split, decoding ================= */
async function decodingSection() {
    const from = FakeAudioContext.instances.length;
    const dom = boot('https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=decode');
    const doc = dom.window.document;
    await until(() => dom.window.CountingQuest.chantVoices &&
      dom.window.CountingQuest.chantVoices.sprites === 'ready',
      'decoding: sprites ready');
    // The arrival, decoding side: Start hands off to the prompt.
    await startHandoff(doc, from);
    liveSpeech(from)[0].finish();
    await flush();
    eq(dom.window.CountingQuest.arrivalState(), 'open',
      'decoding arrival: the choices open when the prompt ends');
    const chips = [...doc.querySelectorAll('.cq-chip')];
    const rival = chips.find((c) => c.dataset.role === 'rival');
    const other = chips.find((c) => c.dataset.role === 'other');
    const target = chips.find((c) => c.dataset.role === 'target');

    // A wrong quantity: its name alone, UNLOCKED.
    rival.click();
    await until(() => liveSpeech(from).length === 1,
      'decoding: the rival\u2019s name sounds');
    const rivalName = liveSpeech(from)[0];
    ok(!rivalName.buffer || !rivalName.buffer.__file,
      'decoding: the one sound is a number name, not a phrase clip');
    ok(chips.every((c) => !c.disabled),
      'decoding unlocked: every choice stays live during a wrong name');
    eq(doc.querySelectorAll('.cq-result').length, 0,
      'decoding unlocked: no chip wears the emphasis for a wrong pick');
    rivalName.finish();
    await flush();
    eq(rival.disabled, false,
      'decoding unlocked: the rival choice is live again after its name');

    // The other wrong quantity behaves identically — and
    // the target tap lands DURING its name, cuts it at the
    // door, and takes the lock for the correct sequence
    // alone.
    other.click();
    await until(() => liveSpeech(from).length === 1,
      'decoding: the other name sounds');
    const otherName = liveSpeech(from)[0];
    target.click();
    await flush();
    eq(otherName.stopped, true,
      'decoding interrupt: the target tap cuts the sounding name');
    ok(chips.every((c) => c.disabled),
      'decoding lock: every choice is disabled during the correct sequence');
    ok(target.classList.contains('cq-result'),
      'decoding lock: the target chip wears the emphasis');
    await endAllSpeech(from);
    await flush();
    eq(doc.getElementById('celebrate-banner').hidden, false,
      'decoding: the party presents after the correct sequence');
    eq(rival.disabled, false,
      'decoding lock: the lock released with the sequence');
    eq(doc.querySelectorAll('.cq-result').length, 0,
      'decoding lock: the emphasis is gone with the sequence');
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
