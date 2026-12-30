'use strict';
/* Word Solve — the keyboard state (split from word-quest.test.cjs
 * at the size cap): Hear again's state fidelity, the completion
 * board treatment, and the Shift/Caps case machine.
 *
 * The one rule under test: the keyboard's rendered state is a
 * pure reflection of the encounter state. A chant replay is
 * audio only; locked keys stay locked, filled letters stay,
 * the case state persists, and the completion state — the
 * whole board obviously off, Next the one live thing —
 * persists across a replay at completion.
 *
 * The case machine mimics a real keyboard (iOS; Gboard
 * agrees): Shift arms a one-shot; a second Shift tap inside
 * the double-tap window locks Caps, a later one disarms; the
 * Caps key locks Caps from any state and releases it; Shift
 * while Caps is locked returns to lowercase; a pick consumes
 * only the one-shot, never Caps.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-glyph-centre.js',
  'reading-decode.js', 'reading-naked.js', 'reading-alpha.js', 'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'reading-word-clips.js', 'reading-letter-clips.js', 'reading-voice-warm.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
const controllerSrc = scripts[scripts.length - 1];
const kbSrc = fs.readFileSync(path.join(__dirname, 'reading-keyboard.js'), 'utf8');
const wqCss = fs.readFileSync(path.join(__dirname, 'word-quest.css'), 'utf8');

function boot(url, plain) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: !plain });
  for (const src of scripts) dom.window.eval(src);
  return dom;
}

/* Async blocks (the canonical clip plans settle in promise
 * time) collect here; the pass line waits for all of them. */
const pending = [];

/* Boot with a WebAudio + fetch stub whose clips play the
 * instant they start, recording every clip that sounds, in
 * order — the chant suite's harness, carried here for the
 * uniform key-tap pins below. */
function bootClips(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  const w = dom.window;
  const played = [];
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    speak(u) { played.push('device:' + u.text); if (u.onend) u.onend(); },
    cancel() {},
    getVoices() { return [{ name: 'Samantha', lang: 'en-US' },
      { name: 'Daniel', lang: 'en-GB' }]; }
  };
  w.fetch = (fetchUrl) => {
    const ab = new ArrayBuffer(16);
    ab.__url = fetchUrl;
    return Promise.resolve({ ok: true,
      arrayBuffer: () => Promise.resolve(ab) });
  };
  w.AudioContext = function () { this.state = 'running'; this.destination = {}; };
  w.AudioContext.prototype.resume = function () { return Promise.resolve(); };
  w.AudioContext.prototype.decodeAudioData = function (ab) {
    return Promise.resolve({ duration: 0.4, __url: ab.__url });
  };
  w.AudioContext.prototype.createBufferSource = function () {
    return { buffer: null,
      connect() {}, disconnect() {},
      start() { played.push(this.buffer.__url); if (this.onended) this.onended(); },
      stop() {} };
  };
  for (const src of scripts) w.eval(src);
  return { dom, played };
}
async function until(fn, what) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > 5000) throw new Error('until: timed out — ' + what);
    await new Promise((r) => setTimeout(r, 25));
  }
}
function start(dom) { return dom.window.document; }
function liveLetters(doc) {
  return [...doc.querySelectorAll('.wq-key-live')]
    .map((b) => b.dataset.letter).sort().join('');
}
function keyByLetter(doc, letter) {
  return doc.querySelector(`#keyboard [data-letter="${letter}"]`);
}

/* ---- the wiring: one machine, state-derived rendering ---- */
{
  ok(html.indexOf('src="reading-keyboard.js"') >= 0 &&
     html.indexOf('src="reading-keyboard.js"') < html.indexOf('src="word-quest.js"'),
    'the page loads the keyboard module before the controller');
  ok(!controllerSrc.includes('shiftArmed') && !controllerSrc.includes('capsOn'),
    'the two independent case booleans are gone: one case state machine');
  ok(controllerSrc.includes('cur.locked[letter] = true'),
    'a wrong pick records the lock in encounter state, not just on the node');
  ok(controllerSrc.includes('cur.complete = true'),
    'completion is encounter state, set at the party choke point');
  ok(kbSrc.includes('wq-board-done'),
    'the keyboard module derives the completion look from that state');
  ok(wqCss.includes('.wq-keyboard.wq-board-done'),
    'the completed board wears its muted treatment in the page sheet');
  /* The uniform key-tap rule (Matt, 2026-12-29): every
   * encoding key tap speaks its letter's NAME — the wiring
   * that carries it, pinned at the source; the sounding
   * itself is pinned in the clip blocks at the foot. */
  ok(controllerSrc.includes('completeEncounter(false, letter)'),
    'uniform taps: the completing pick hands its letter to the completion');
  ok(controllerSrc.includes('playChant(false, letter)'),
    'uniform taps: a stage-4 advance hands its letter to the next chant');
  const plansSrc = fs.readFileSync(path.join(__dirname, 'reading-plans.js'), 'utf8');
  ok(plansSrc.includes('pushNameLead'),
    'uniform taps: the name lead is composed in the plan builders');
}

/* ---- Hear again loses nothing (encoding, CAT with its rival) ---- */
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival');
  const doc = start(dom);
  eq(doc.getElementById('trio-zone').hidden, false, 'rival: the board is up');
  const kBtn = keyByLetter(doc, 'k');
  kBtn.click(); // the rival tap: locks like a wrong tap
  eq(kBtn.disabled, true, 'the rival tap locks k');
  ok(kBtn.classList.contains('locked'), 'the locked key wears the locked class');
  const liveBefore = liveLetters(doc);
  // Case state is the encounter's too: arm Caps, then listen again.
  doc.getElementById('caps-btn').click();
  eq(keyByLetter(doc, 'c').textContent, 'C', 'caps on: labels show capitals');
  doc.getElementById('chant-replay').click();
  const kAfter = keyByLetter(doc, 'k');
  eq(kAfter.disabled, true, 'Hear again: the locked key stays locked');
  ok(kAfter.classList.contains('locked'), 'Hear again: the locked class stays');
  eq(liveLetters(doc), liveBefore, 'Hear again: the choice set is not re-rolled');
  eq(doc.getElementById('caps-btn').getAttribute('aria-pressed'), 'true',
    'Hear again: Caps stays on');
  eq(keyByLetter(doc, 'c').textContent, 'C', 'Hear again: labels keep their case');
  eq(doc.getElementById('trio-zone').hidden, false, 'Hear again: the board stays up');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'Hear again: no phantom completion');

  /* ---- completion: the board is obviously off, Next is the action ---- */
  keyByLetter(doc, 'c').click();
  eq(doc.getElementById('celebrate-banner').hidden, false, 'the right tap completes');
  const kbEl = doc.getElementById('keyboard');
  ok(kbEl.classList.contains('wq-board-done'),
    'completion: the board wears the done state');
  ok([...doc.querySelectorAll('#keyboard [data-letter]')].every((b) => b.disabled),
    'completion: every letter key is disabled');
  eq(doc.getElementById('shift-btn').disabled, true, 'completion: Shift is disabled');
  eq(doc.getElementById('caps-btn').disabled, true, 'completion: Caps is disabled');
  eq(doc.getElementById('new-mystery').disabled, false,
    'completion: Next stays live — the one thing to tap');
  doc.getElementById('chant-replay').click();
  ok(kbEl.classList.contains('wq-board-done'),
    'Hear again at completion: the done state survives the replay');
  ok([...doc.querySelectorAll('#keyboard [data-letter]')].every((b) => b.disabled),
    'Hear again at completion: no key is resurrected');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'Hear again at completion: the party still stands');
  dom.window.close();
}

/* ---- Hear again mid-word (stage 4): fills and the board survive ---- */
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=stage4');
  const doc = start(dom);
  keyByLetter(doc, 'p').click(); // PIG, letter by letter: p lands
  eq(doc.querySelectorAll('#word-equation > span')[0].textContent, 'p',
    'stage 4: the first letter is filled');
  const liveBefore = liveLetters(doc);
  ok(liveBefore.includes('i'), 'stage 4: the board moved on to the second letter');
  doc.getElementById('chant-replay').click();
  eq(doc.querySelectorAll('#word-equation > span')[0].textContent, 'p',
    'Hear again: the filled letter stays filled');
  eq(liveLetters(doc), liveBefore, 'Hear again: the board is still on the same letter');
  ok([...doc.querySelectorAll('#keyboard [data-letter]')].every((b) => !b.disabled),
    'Hear again: nothing on the live board is disabled');
  dom.window.close();
}

/* ---- the case machine: the full transition table ---- */
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival');
  const doc = start(dom);
  let now = 100000;
  const realNow = dom.window.Date.now;
  dom.window.Date.now = () => now;
  const shift = doc.getElementById('shift-btn');
  const caps = doc.getElementById('caps-btn');
  const state = () => [shift.getAttribute('aria-pressed'),
    caps.getAttribute('aria-pressed'), keyByLetter(doc, 'c').textContent];
  const expect = (s, m) => eq(state().join('/'), s, m);
  expect('false/false/c', 'machine: starts lowercase');
  shift.click();
  expect('true/false/C', 'machine: Shift arms the one-shot');
  now += 1000; // a later tap, outside the double-tap window
  shift.click();
  expect('false/false/c', 'machine: a later Shift tap just disarms the one-shot');
  shift.click(); // arms again at the new now
  now += 100; // inside the double-tap window
  shift.click();
  expect('true/true/C', 'machine: a double-tap of Shift locks Caps');
  keyByLetter(doc, liveLetters(doc).split('').find((l) => l !== 'c')).click();
  expect('true/true/C', 'machine: a pick never consumes Caps');
  shift.click();
  expect('false/false/c', 'machine: Caps + Shift returns to lowercase');
  caps.click();
  expect('true/true/C', 'machine: the Caps key locks Caps from lowercase');
  caps.click();
  expect('false/false/c', 'machine: the Caps key releases Caps');
  shift.click();
  expect('true/false/C', 'machine: Shift arms the one-shot again');
  caps.click();
  expect('true/true/C', 'machine: Caps from the one-shot locks Caps (one-shot consumed)');
  shift.click();
  expect('false/false/c', 'machine: and Caps + Shift releases to lowercase again');
  shift.click();
  keyByLetter(doc, 'c').click(); // the right pick, one-shot armed
  eq(shift.getAttribute('aria-pressed'), 'false',
    'machine: a pick consumes the one-shot');
  dom.window.Date.now = realNow;
  dom.window.close();
}

/* ---- decoding: completion settles the prompt board too ---- */
{
  // Plain boot (no pretendToBeVisual), as in reading-decode.test.cjs:
  // the trace's draw falls back to its synchronous path, so the
  // choices are up when the click lands.
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode', true);
  const doc = start(dom);
  const chips = [...doc.querySelectorAll('#decode-choices button')];
  ok(chips.length === 3, 'decode: the three picture choices are up');
  chips.find((b) => b.dataset.role === 'target').click();
  eq(doc.getElementById('celebrate-banner').hidden, false, 'decode: the target completes');
  ok(doc.getElementById('keyboard').classList.contains('wq-board-done'),
    'decode completion: the board wears the done state');
  ok([...doc.querySelectorAll('#keyboard [data-letter]')].every((b) => b.disabled),
    'decode completion: every key is disabled');
  eq(doc.getElementById('new-mystery').disabled, false,
    'decode completion: Next stays live');
  doc.getElementById('new-mystery').click();
  eq(doc.getElementById('shift-btn').disabled, false,
    'decode next: the next board revives Shift (state-derived, not stranded)');
  ok(!doc.getElementById('keyboard').classList.contains('wq-board-done'),
    'decode next: the done state belongs to the finished encounter only');
  dom.window.close();
}

/* ---- uniform key-tap feedback (Matt, 2026-12-29) ----
 * NO silent taps in encoding: every key tap speaks the
 * letter's NAME. A tap that sets a plan off — the completing
 * pick, a stage-4 unit advance — carries its name as that
 * plan's lead; a tap nothing follows (a half-spelled
 * grapheme, a wrong pick, an exploration key) speaks its
 * name on its own. The letter SOUND is never a tap's
 * feedback: it stays in the chant, the sequences and
 * decoding's free exploration. Driven on the clip harness:
 * the exact clips, in order. */
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
pending.push((async () => {
  // CAKE at its middle (Matt's own report: the far key said
  // nothing, another said something — the correct key was
  // the silent one). A wrong neighbour speaks its name as it
  // greys; the correct A speaks its name as it lands,
  // leading the completion sequence.
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=cake-middle');
  const doc = start(dom);
  await until(() => !doc.getElementById('trio-zone').hidden &&
    played.length >= 5, 'the CAKE chant completes and the keys are up');
  deep(played.slice(-5), ['audio/girl/word-cake.mp3', 'audio/boy/letter-sound-ay.mp3',
      'audio/boy/letter-sound-ay.mp3', 'audio/boy/letter-sound-ay.mp3',
      'audio/girl/word-cake.mp3'],
    'uniform taps: the opening chant is unchanged — whole / ay x3 (boy) / whole');
  const wrong = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter !== 'a');
  const base = played.length;
  wrong.click();
  await until(() => played.length > base, 'the wrong pick sounds');
  /* One alternation state for the whole page (2026-12-29):
   * the chant's lead flip carries into the taps — the wrong
   * pick is boy-led because the girl led the chant. (Two
   * flip-flops once made this tap girl-led regardless.) */
  eq(played[base], 'audio/boy/letter-name-' + wrong.dataset.letter + '.mp3',
    'uniform taps: a wrong pick speaks its letter\u2019s name');
  eq(wrong.disabled, true, 'uniform taps: the wrong pick still greys and locks');
  ok(wrong.classList.contains('locked'), 'uniform taps: the locked class stands');
  const base2 = played.length;
  keyByLetter(doc, 'a').click();
  await until(() => played.length >= base2 + 8, 'the correct response plays');
  deep(played.slice(base2), ['audio/girl/letter-name-a.mp3',
      'audio/boy/praise-good.mp3', 'audio/girl/praise-right.mp3',
      'audio/boy/word-cake.mp3',
      'audio/boy/letter-sound-ay.mp3', 'audio/boy/letter-sound-ay.mp3',
      'audio/boy/letter-sound-ay.mp3', 'audio/boy/word-cake.mp3'],
    'uniform taps: the correct A speaks its name first, then the praise and CAKE\u2019s sequence');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'uniform taps: the party still presents when the sequence ends');
  ok(!played.some((p) => p.indexOf('device:') === 0),
    'uniform taps: no device speech sounds');
  dom.window.close();
})());
pending.push((async () => {
  // PIG at its middle: the I's SOUND (ih) is the gate's
  // silent one — the chant is whole / whole — but the
  // correct tap still speaks the letter's NAME. The
  // no-silent-tap rule is uniform; the sound itself stays
  // silent, per canonical-or-silent.
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=pig-middle');
  const doc = start(dom);
  await until(() => !doc.getElementById('trio-zone').hidden &&
    played.length >= 2, 'the PIG chant completes and the keys are up');
  deep(played.slice(-2), ['audio/girl/word-pig.mp3', 'audio/boy/word-pig.mp3'],
    'uniform taps: PIG chants whole / whole — the ih middle stays silent');
  const base = played.length;
  keyByLetter(doc, 'i').click();
  await until(() => played.length >= base + 5, 'the correct response plays');
  deep(played.slice(base), ['audio/boy/letter-name-i.mp3',
      'audio/girl/praise-good.mp3', 'audio/boy/praise-right.mp3',
      'audio/girl/word-pig.mp3', 'audio/boy/word-pig.mp3'],
    'uniform taps: the correct I speaks its NAME, leading the praise and the wholes');
  ok(!played.some((p) => p.includes('letter-sound-ih')),
    'uniform taps: no ih sound sounds anywhere — the name is not the sound');
  dom.window.close();
})());
pending.push((async () => {
  // Stage 4, PIG letter by letter: each landed letter's
  // name leads the next unit's chant, and the final letter's
  // name leads the completion sequence.
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=stage4');
  const doc = start(dom);
  await until(() => !doc.getElementById('trio-zone').hidden &&
    played.length >= 4, 'the stage-4 opening chant completes');
  let base = played.length;
  keyByLetter(doc, 'p').click();
  await until(() => played.length >= base + 3, 'the advance chant plays');
  deep(played.slice(base), ['audio/boy/letter-name-p.mp3',
      'audio/girl/word-pig.mp3', 'audio/boy/word-pig.mp3'],
    'uniform taps: P lands speaking its name, leading the I unit\u2019s chant (whole / whole)');
  base = played.length;
  keyByLetter(doc, 'i').click();
  await until(() => played.length >= base + 5, 'the advance chant plays');
  deep(played.slice(base), ['audio/girl/letter-name-i.mp3',
      'audio/boy/word-pig.mp3', 'audio/girl/letter-sound-guh.mp3',
      'audio/boy/letter-sound-guh.mp3', 'audio/girl/word-pig.mp3'],
    'uniform taps: I lands speaking its name, leading the G unit\u2019s chant');
  base = played.length;
  keyByLetter(doc, 'g').click();
  await until(() => played.length >= base + 7, 'the correct response plays');
  deep(played.slice(base), ['audio/boy/letter-name-g.mp3',
      'audio/girl/praise-good.mp3', 'audio/boy/praise-right.mp3',
      'audio/girl/word-pig.mp3', 'audio/boy/letter-sound-guh.mp3',
      'audio/girl/letter-sound-guh.mp3', 'audio/boy/word-pig.mp3'],
    'uniform taps: G lands speaking its name, leading the completion sequence');
  dom.window.close();
})());
pending.push((async () => {
  // A digraph's first letter (FISH's S in sh): the tap
  // completes nothing, and still speaks its name — the one
  // correct-tap class that was silent beside the completing
  // one. The H that finishes the grapheme leads the
  // completion with its name.
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=digraph');
  const doc = start(dom);
  await until(() => !doc.getElementById('trio-zone').hidden,
    'the digraph keys are up (its chant is seeded past)');
  // Let the encounter's opening-song attempt settle into
  // `played` before the base is taken (this suite's list
  // carries the real song transport; the chant suite's does
  // not, so its boots never hear the song at all).
  await new Promise((r) => setTimeout(r, 60));
  const live = (g) => [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === g);
  let base = played.length;
  live('s').click();
  await until(() => played.length > base, 'the s name sounds');
  eq(played[base], 'audio/girl/letter-name-s.mp3',
    'uniform taps: half a grapheme still speaks its name');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'uniform taps: half a grapheme is not a completion');
  base = played.length;
  live('h').click();
  await until(() => played.length >= base + 7, 'the correct response plays');
  /* The S tap drew the shared lead (girl), so the completion
   * is boy-led under the one alternation state (2026-12-29);
   * with two flip-flops the letter tap left the plan's lead
   * untouched and this sequence was girl-led. */
  deep(played.slice(base), ['audio/boy/letter-name-h.mp3',
      'audio/girl/praise-good.mp3', 'audio/boy/praise-right.mp3',
      'audio/girl/word-fish.mp3', 'audio/boy/letter-sound-shh.mp3',
      'audio/girl/letter-sound-shh.mp3', 'audio/boy/word-fish.mp3'],
    'uniform taps: the finishing H speaks its name, leading FISH\u2019s sequence');
  dom.window.close();
})());

Promise.all(pending).then(() => {
  console.log(`word-quest-keyboard: ${checks} checks passed`);
}, (err) => { console.error(err); process.exit(1); });
