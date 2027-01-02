'use strict';
/* Word Solve — the keyboard state (split from word-quest.test.cjs
 * at the size cap): Hear again's state fidelity, the completion
 * board treatment, and the Shift/Caps case machine.
 *
 * The one rule under test: the keyboard's rendered state is a
 * pure reflection of the encounter state. A chant replay is
 * audio only; locked keys stay locked out of submitting
 * (and keep their voice), filled letters stay, the case
 * state persists, and the completion state — the
 * whole board obviously off, Next the one live thing —
 * persists across a replay at completion.
 *
 * The case machine mimics a real keyboard (iOS; Gboard
 * agrees): Shift arms a one-shot; a second Shift tap inside
 * the double-tap window locks Caps, a later one disarms; the
 * Caps key locks Caps from any state and releases it; Shift
 * while Caps is locked returns to lowercase; a tap consumes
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
  'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'reading-alpha.js', 'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'reading-word-clips.js', 'reading-letter-clips.js', 'reading-voice-warm.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'reading-submit.js', 'solve-stage.js', 'word-stage.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
const controllerSrc = scripts[scripts.length - 1];
const kbSrc = fs.readFileSync(path.join(__dirname, 'reading-keyboard.js'), 'utf8');
const submitSrc = fs.readFileSync(path.join(__dirname, 'reading-submit.js'), 'utf8');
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
  ok(submitSrc.includes('cur.locked[letter] = true'),
    'a wrong submit records the lock in encounter state, not just on the node');
  ok(controllerSrc.includes('cur.complete = true'),
    'completion is encounter state, set at the party choke point');
  ok(kbSrc.includes('wq-board-done'),
    'the keyboard module derives the completion look from that state');
  ok(!kbSrc.includes('b.disabled = done') &&
     kbSrc.includes("caps-btn').disabled = done"),
    'a letter key is never disabled — not by a lock, not by completion: only the case keys settle by disabling');
  ok(kbSrc.includes("$('trio-zone').classList.toggle('wq-board-done'") &&
     kbSrc.includes("$('decode-choices').classList.toggle('wq-board-done'"),
    'settled board: the done state rides on the trace\u2019s host and the picture row too, from the same derivation');
  ok(wqCss.includes('.wq-trio-zone.wq-board-done .wq-trace') &&
     wqCss.includes('.wq-chips.wq-board-done .wq-chip'),
    'settled board: the trace\u2019s and the picture row\u2019s mutes live in the page sheet beside the keys\u2019');
  ok(kbSrc.includes("c.preview.letter === b.dataset.letter") &&
     kbSrc.includes('wq-key-selected'),
    'selected key: the keyboard module derives the selected look from the preview');
  ok(submitSrc.includes('deps.syncKeyboardState()'),
    'selected key: a hear re-derives the board state, so the look follows the tap');
  ok(wqCss.includes('.wq-key-live.wq-key-selected') &&
     wqCss.includes('dashed'),
    'selected key: the dashed outline half lives in the page sheet, beside the chip preview');
  /* The preview letter itself (Matt's ruling, 2027-01-01, Count
   * first): FULL strength — dimmed reads as unavailable for the
   * letter she is about to submit; the uncommitted signal rides
   * the selected key's treatment above, never a faded letter. */
  const plRule = /\.equation \.q \.wq-preview-letter \{([^}]*)\}/.exec(wqCss);
  ok(plRule && !/opacity:\s*0?\.\d+/.test(plRule[1]) && !/var\(--mh-muted\)/.test(plRule[1]),
    'preview letter: full strength — no reduced opacity, no muted colour');
  const harmonySrc = fs.readFileSync(path.join(__dirname, 'mathachoo-harmony.css'), 'utf8');
  ok(harmonySrc.includes('.wq-key-live.wq-key-selected') &&
     harmonySrc.includes('box-shadow:var(--pc-pressed)'),
    'selected key: the held pressed ledge lives in the harmony state rules');
  ok(wqCss.includes('.wq-keyboard.wq-board-done'),
    'the completed board wears its muted treatment in the page sheet');
  /* The uniform submit rule (Matt, 2026-12-29, carried
   * into the separate-submit model 2026-12-30): a correct
   * SUBMIT speaks its letter's NAME as its plan's lead — the
   * wiring that carries it lives in the submit door, pinned
   * at the source; the sounding itself is pinned in the
   * clip blocks at the foot. */
  ok(submitSrc.includes('completeEncounter(letter)'),
    'uniform submits: the completing submit hands its letter to the completion');
  ok(submitSrc.includes('playChant(false, letter)'),
    'uniform submits: a stage-4 advance hands its letter to the next chant');
  const plansSrc = fs.readFileSync(path.join(__dirname, 'reading-plans.js'), 'utf8');
  ok(plansSrc.includes('pushNameLead'),
    'uniform submits: the name lead is composed in the plan builders');
}

/* ---- Hear again loses nothing (encoding, CAT with its rival) ---- */
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival');
  const doc = start(dom);
  eq(doc.getElementById('trio-zone').hidden, false, 'rival: the board is up');
  const kBtn = keyByLetter(doc, 'k');
  kBtn.click(); // the rival TAP: hears kuh and previews k — nothing locks
  eq(kBtn.disabled, false, 'the rival tap does not lock k');
  ok(!kBtn.classList.contains('locked'), 'the rival tap leaves no locked class');
  eq(doc.querySelector('.wq-preview-letter').textContent, 'k',
    'the rival tap stands k in the blank as the preview');
  eq(doc.getElementById('wq-submit').disabled, false,
    'a preview stands: the ✓ Enter key is live');
  eq(doc.getElementById('wq-submit').hidden, false,
    'a preview stands: the ✓ shows in its seat');
  ok(doc.getElementById('wq-submit').classList.contains('wq-submit-ready'),
    'a preview stands: the ✓ wears its ready face');
  doc.getElementById('wq-submit').click(); // the rival SUBMIT: Almost + the lock
  eq(kBtn.disabled, false,
    'the rival submit locks k out of submitting, never out of hearing');
  ok(kBtn.classList.contains('locked'), 'the locked key wears the locked class');
  eq(doc.getElementById('wq-submit').hidden, true,
    'the submit consumed the preview: the ✓ is gone from its seat — the seat stands empty (submit-visibility)');
  eq(doc.getElementById('wq-submit').disabled, false,
    'the ✓ is never disabled: absence is its inert state');
  kBtn.click(); // a locked key's tap: hears only — no preview, no re-arm
  eq(doc.querySelector('.wq-preview-letter'), null,
    'a locked key never previews again');
  eq(doc.getElementById('wq-submit').hidden, true,
    'a locked key never re-arms the ✓ — the seat stays empty');
  const liveBefore = liveLetters(doc);
  // Case state is the encounter's too: arm Caps, then listen again.
  doc.getElementById('caps-btn').click();
  eq(keyByLetter(doc, 'c').textContent, 'C', 'caps on: labels show capitals');
  doc.getElementById('chant-replay').click();
  const kAfter = keyByLetter(doc, 'k');
  eq(kAfter.disabled, false, 'Hear again: the locked key stays live for hearing');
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
  doc.getElementById('wq-submit').click();
  eq(doc.getElementById('celebrate-banner').hidden, false, 'the right submit completes');
  eq(doc.getElementById('wq-submit').hidden, true,
    'completion: the ✓ is gone from its seat — Next is the action');
  const kbEl = doc.getElementById('keyboard');
  ok(kbEl.classList.contains('wq-board-done'),
    'completion: the board wears the done state');
  ok([...doc.querySelectorAll('#keyboard [data-letter]')].every((b) => !b.disabled),
    'completion: every letter key stays live for hearing — the doors refuse the answers, not the disabled flag');
  eq(doc.getElementById('shift-btn').disabled, true, 'completion: Shift is disabled');
  eq(doc.getElementById('caps-btn').disabled, true, 'completion: Caps is disabled');
  eq(doc.getElementById('wq-submit').hidden, true,
    'completion: the Enter is absent, not merely quiet — its seat stands empty');
  eq(doc.getElementById('new-mystery').disabled, false,
    'completion: Next stays live — the one thing to tap');
  doc.getElementById('chant-replay').click();
  ok(kbEl.classList.contains('wq-board-done'),
    'Hear again at completion: the done state survives the replay');
  ok([...doc.querySelectorAll('#keyboard [data-letter]')].every((b) => !b.disabled),
    'Hear again at completion: the settled board keeps its voice — no key needed resurrecting');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'Hear again at completion: the party still stands');
  dom.window.close();
}

/* ---- the previewed letter's key looks selected (Matt,
 * 2026-12-30) ----
 * The preview stands in the blank and arms the ✓; the key
 * she actually picked must carry the selection too, for
 * exactly as long as the preview stands: one key at a
 * time, moving with a swap, never toggling off on a
 * re-tap (her taps are exploration), clearing with the
 * preview at the submit. */
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival');
  const doc = start(dom);
  const selected = () => [...doc.querySelectorAll('#keyboard .wq-key-selected')]
    .map((b) => b.dataset.letter).sort().join('');
  eq(selected(), '', 'selected: no key is selected before any tap');
  keyByLetter(doc, 'k').click(); // preview k
  eq(selected(), 'k', 'selected: the previewed key wears the selected look');
  ok(keyByLetter(doc, 'k').classList.contains('wq-key-live'),
    'selected: the key keeps its live skin (no size or skin change)');
  keyByLetter(doc, 'c').click(); // swap the preview to c
  eq(selected(), 'c', 'selected: a different tap moves the look to that key');
  keyByLetter(doc, 'c').click(); // re-tap the previewed key: hears again
  eq(selected(), 'c', 'selected: a re-tap never toggles the look off');
  doc.getElementById('wq-submit').click(); // the submit consumes the preview
  eq(selected(), '', 'selected: the submit clears the look with the preview');
  dom.window.close();
}

/* ---- Hear again mid-word (stage 4): fills and the board survive ---- */
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=stage4');
  const doc = start(dom);
  keyByLetter(doc, 'p').click(); // PIG, letter by letter: p previews
  doc.getElementById('wq-submit').click(); // and the submit lands it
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
  expect('true/true/C', 'machine: a tap never consumes Caps');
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
  keyByLetter(doc, 'c').click(); // the right letter's tap, one-shot armed
  eq(shift.getAttribute('aria-pressed'), 'false',
    'machine: a tap consumes the one-shot');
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
  const targetChip = chips.find((b) => b.dataset.role === 'target');
  targetChip.click();
  ok(targetChip.classList.contains('wq-chip-preview'),
    'decode: the tap previews the target picture');
  eq(doc.querySelectorAll('#keyboard .wq-key-selected').length, 0,
    'decode: a picture preview selects no letter key');
  ok([...doc.querySelectorAll('#keyboard .wq-key-word')].length > 0,
    'decode: the word keys keep their enlarged prompt skin beside the preview');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'decode: a tap alone completes nothing');
  doc.getElementById('wq-submit').click();
  eq(doc.getElementById('celebrate-banner').hidden, false, 'decode: the submit completes');
  ok(doc.getElementById('keyboard').classList.contains('wq-board-done'),
    'decode completion: the board wears the done state');
  ok([...doc.querySelectorAll('#keyboard [data-letter]')].every((b) => !b.disabled),
    'decode completion: every key stays live for hearing under the done state');
  ok(doc.getElementById('trio-zone').classList.contains('wq-board-done'),
    'decode completion: the trace\u2019s host wears the done state — the arrows settle with the board');
  ok(doc.getElementById('decode-choices').classList.contains('wq-board-done'),
    'decode completion: the picture row wears the done state');
  ok([...doc.querySelectorAll('#decode-choices button')].every((b) => !b.disabled),
    'decode completion: no picture is disabled — every picture keeps its voice');
  eq(doc.getElementById('new-mystery').disabled, false,
    'decode completion: Next stays live');
  doc.getElementById('new-mystery').click();
  eq(doc.getElementById('shift-btn').disabled, false,
    'decode next: the next board revives Shift (state-derived, not stranded)');
  ok(!doc.getElementById('keyboard').classList.contains('wq-board-done'),
    'decode next: the done state belongs to the finished encounter only');
  ok(!doc.getElementById('trio-zone').classList.contains('wq-board-done') &&
     !doc.getElementById('decode-choices').classList.contains('wq-board-done'),
    'decode next: the settled state lifts whole — no residue into live play');
  dom.window.close();
}

/* ---- uniform key feedback (Matt, 2026-12-29; the
 * separate-submit model, 2026-12-30) ----
 * A key TAP speaks the letter's SOUND — the sound it stands
 * for in this question — and stands the letter as the
 * preview; nothing else happens. A SUBMIT speaks the
 * letter's NAME: a submit that sets a plan off — the
 * completing submit, a stage-4 unit advance — carries its
 * name as that plan's lead; a submit nothing follows (a
 * half-spelled grapheme, a wrong submit) speaks its name on
 * its own. No silent submits; a tap is silent only where
 * the gate vouches no sound at all (ih — canonical or
 * silent). Driven on the clip harness: the exact clips, in
 * order. */
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
pending.push((async () => {
  // CAKE at its middle (Matt's own report: the far key said
  // nothing, another said something — the correct key was
  // the silent one). A wrong neighbour's tap speaks its
  // sound and previews it; its SUBMIT speaks its name as it
  // greys. The correct A's tap speaks ay; its submit speaks
  // its name, leading the completion sequence.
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
  await until(() => played.length > base, 'the wrong tap sounds');
  /* One alternation state for the whole page (2026-12-29):
   * the chant's lead flip carries into the taps — the wrong
   * tap is boy-led because the girl led the chant. (Two
   * flip-flops once made this tap girl-led regardless.) */
  eq(played[base], 'audio/boy/letter-sound-sss.mp3',
    'uniform taps: a wrong tap speaks the letter\u2019s sound');
  eq(wrong.disabled, false, 'uniform taps: the wrong tap locks nothing');
  eq(doc.querySelector('.wq-preview-letter').textContent, wrong.dataset.letter,
    'uniform taps: the wrong tap stands as the preview');
  const baseW = played.length;
  doc.getElementById('wq-submit').click();
  await until(() => played.length > baseW, 'the wrong submit sounds');
  eq(played[baseW], 'audio/girl/letter-name-' + wrong.dataset.letter + '.mp3',
    'uniform submits: a wrong submit speaks its letter\u2019s name');
  eq(wrong.disabled, false,
    'uniform submits: the wrong submit greys and locks — out of submitting, not out of hearing');
  ok(wrong.classList.contains('locked'), 'uniform submits: the locked class stands');
  /* Hearing is never revoked by a submit (Matt, 2026-12-30):
   * the locked key keeps its voice — its NAME, on every
   * tap — while never previewing or re-arming the ✓. */
  for (let tap = 0; tap < 2; tap++) {
    const baseL = played.length;
    wrong.click();
    await until(() => played.length > baseL, 'the locked tap sounds');
    ok(played[baseL].endsWith('letter-name-' + wrong.dataset.letter + '.mp3'),
      'locked taps: the locked key speaks its name, repeatably');
    eq(doc.querySelector('.wq-preview-letter'), null,
      'locked taps: no preview stands for a locked key');
    eq(doc.getElementById('wq-submit').hidden, true,
      'locked taps: the ✓ never re-arms for a locked key — the seat stays empty');
  }
  const base2 = played.length;
  keyByLetter(doc, 'a').click();
  await until(() => played.length > base2, 'the A tap sounds');
  eq(played[base2], 'audio/boy/letter-sound-ay.mp3',
    'uniform taps: the correct A tap speaks the unit\u2019s sound, ay');
  const base3 = played.length;
  doc.getElementById('wq-submit').click();
  await until(() => played.length >= base3 + 8, 'the correct response plays');
  /* The name lead is the BOY's even in a girl-led slot
   * (re-pinned on purpose, 2027-01-01): the girl's
   * letter-name-a take is a flat vowel that never says
   * the name — the manifest now vouches name A on the
   * boy's voice alone (NAME_SINGLE_VOICE in the
   * generator), and the plan resolution rewrites the
   * name to his clip, as it already did for the ay
   * sound. Matt's device caught it: the tap preview
   * (ay) was right, the post-submit name lead was not. */
  deep(played.slice(base3), ['audio/boy/letter-name-a.mp3',
      'audio/boy/praise-good.mp3', 'audio/girl/praise-right.mp3',
      'audio/boy/word-cake.mp3',
      'audio/boy/letter-sound-ay.mp3', 'audio/boy/letter-sound-ay.mp3',
      'audio/boy/letter-sound-ay.mp3', 'audio/boy/word-cake.mp3'],
    'uniform submits: the correct A speaks its name first, then the praise and CAKE\u2019s sequence');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'uniform submits: the party still presents when the sequence ends');
  /* The settled board keeps its voice (Matt, 2026-12-30):
   * a tap on the finished board hears the letter's sound
   * and nothing more — no preview stands, and the Enter's
   * seat stands empty. */
  eq(doc.getElementById('wq-submit').hidden, true,
    'settled board: the Enter is absent at the completion');
  const baseDone = played.length;
  keyByLetter(doc, 'a').click();
  await until(() => played.length > baseDone, 'the settled tap sounds');
  /* Re-pinned on purpose (Matt's device, 2027-01-01): the
   * settled A key used to speak the standalone ah on a
   * page teaching ay — the finished board now speaks the
   * word's own sound for a letter of the word, the
   * decoding keyboard's standing rule. The 2026-12-30
   * ruling stands: the board keeps its voice. */
  ok(played[baseDone].endsWith('letter-sound-ay.mp3'),
    'settled board: the finished board\u2019s A key speaks its sound in this word (ay in CAKE)');
  eq(doc.querySelector('.wq-preview-letter'), null,
    'settled board: no preview stands on a finished board');
  ok(!played.some((p) => p.indexOf('device:') === 0),
    'uniform taps: no device speech sounds');
  dom.window.close();
})());
pending.push((async () => {
  // PIG at its middle: the I's SOUND (ih) is the gate's
  // silent one — the chant is whole / whole — so the
  // correct tap sounds NOTHING (a tap speaks the sound, and
  // ih has none: canonical or silent); the preview still
  // stands. The SUBMIT speaks the letter's NAME, leading
  // the completion — no silent submits, and the name is
  // never the sound.
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=pig-middle');
  const doc = start(dom);
  await until(() => !doc.getElementById('trio-zone').hidden &&
    played.length >= 2, 'the PIG chant completes and the keys are up');
  deep(played.slice(-2), ['audio/girl/word-pig.mp3', 'audio/boy/word-pig.mp3'],
    'uniform taps: PIG chants whole / whole — the ih middle stays silent');
  const base = played.length;
  keyByLetter(doc, 'i').click();
  await new Promise((r) => setTimeout(r, 150));
  eq(played.length, base, 'uniform taps: the ih tap is silent — ih has no clip');
  eq(doc.querySelector('.wq-preview-letter').textContent, 'i',
    'uniform taps: the silent tap still stands as the preview');
  doc.getElementById('wq-submit').click();
  await until(() => played.length >= base + 5, 'the correct response plays');
  deep(played.slice(base), ['audio/boy/letter-name-i.mp3',
      'audio/girl/praise-good.mp3', 'audio/boy/praise-right.mp3',
      'audio/girl/word-pig.mp3', 'audio/boy/word-pig.mp3'],
    'uniform submits: the correct I speaks its NAME, leading the praise and the wholes');
  ok(!played.some((p) => p.includes('letter-sound-ih')),
    'uniform taps: no ih sound sounds anywhere — the name is not the sound');
  dom.window.close();
})());
pending.push((async () => {
  // Stage 4, PIG letter by letter: each tap speaks its
  // letter's sound (the I tap is silent — ih); each landed
  // letter's name leads the next unit's chant, and the final
  // letter's name leads the completion sequence.
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=stage4');
  const doc = start(dom);
  await until(() => !doc.getElementById('trio-zone').hidden &&
    played.length >= 4, 'the stage-4 opening chant completes');
  let base = played.length;
  keyByLetter(doc, 'p').click();
  await until(() => played.length > base, 'the p tap sounds');
  eq(played[base], 'audio/boy/letter-sound-puh.mp3',
    'uniform taps: the P tap speaks its sound');
  base = played.length;
  doc.getElementById('wq-submit').click();
  await until(() => played.length >= base + 3, 'the advance chant plays');
  deep(played.slice(base), ['audio/girl/letter-name-p.mp3',
      'audio/boy/word-pig.mp3', 'audio/girl/word-pig.mp3'],
    'uniform submits: P lands speaking its name, leading the I unit\u2019s chant (whole / whole)');
  base = played.length;
  keyByLetter(doc, 'i').click();
  await new Promise((r) => setTimeout(r, 150));
  eq(played.length, base, 'uniform taps: the stage-4 I tap is silent — ih again');
  doc.getElementById('wq-submit').click();
  await until(() => played.length >= base + 5, 'the advance chant plays');
  deep(played.slice(base), ['audio/boy/letter-name-i.mp3',
      'audio/girl/word-pig.mp3', 'audio/boy/letter-sound-guh.mp3',
      'audio/girl/letter-sound-guh.mp3', 'audio/boy/word-pig.mp3'],
    'uniform submits: I lands speaking its name, leading the G unit\u2019s chant');
  base = played.length;
  keyByLetter(doc, 'g').click();
  await until(() => played.length > base, 'the g tap sounds');
  eq(played[base], 'audio/girl/letter-sound-guh.mp3',
    'uniform taps: the G tap speaks its sound');
  base = played.length;
  doc.getElementById('wq-submit').click();
  await until(() => played.length >= base + 7, 'the correct response plays');
  deep(played.slice(base), ['audio/boy/letter-name-g.mp3',
      'audio/girl/praise-good.mp3', 'audio/boy/praise-right.mp3',
      'audio/girl/word-pig.mp3', 'audio/boy/letter-sound-guh.mp3',
      'audio/girl/letter-sound-guh.mp3', 'audio/boy/word-pig.mp3'],
    'uniform submits: G lands speaking its name, leading the completion sequence');
  dom.window.close();
})());
pending.push((async () => {
  // A digraph, entered letter by letter and submitted as
  // ONE unit (Matt's seats, then his submit-together
  // amendment, 2027-01-01 — the Count keypad model): 'sh'
  // renders one seat per letter, the asked seat gold with
  // its '?', the waiting seat smaller and unquestioned.
  // Tapping S stands it in its seat (sss sounds) and the
  // '?' moves to H's seat on the tap itself — no submit
  // between the letters. Tapping H stands it too (huh
  // sounds). ONE submit judges the pair: the finishing
  // H's name leads the completion and the pair reveals
  // as the one sound shh.
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=digraph');
  const doc = start(dom);
  await until(() => !doc.getElementById('trio-zone').hidden,
    'the digraph keys are up (its chant is seeded past)');
  await new Promise((r) => setTimeout(r, 60));
  const live = (g) => [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === g);
  const eqKids = () => [...doc.getElementById('word-equation').children];
  const seatQ = () => eqKids().filter((s) => s.classList.contains('q'));
  const seatWait = () => eqKids().filter((s) => s.classList.contains('q-wait'));
  eq(seatQ().length, 1,
    'digraph seats: exactly one asked box stands at the deal');
  eq(seatQ()[0].textContent.trim(), '?',
    'digraph seats: the asked box carries the question mark');
  eq(seatWait().length, 1,
    'digraph seats: the second letter waits in its own seat');
  eq(seatWait()[0].textContent.includes('?'), false,
    'digraph seats: the waiting seat has no question mark yet');
  let base = played.length;
  live('s').click();
  await until(() => played.length > base, 'the s sound sounds');
  eq(played[base], 'audio/girl/letter-sound-sss.mp3',
    'digraph entry: the S tap speaks its own sound (sss — the key is the letter S, not the unit sh)');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'digraph entry: half a grapheme entered is not a completion');
  eq(seatQ().length, 2,
    'digraph entry: both seats are boxes once S stands in its seat');
  eq(seatQ()[0].querySelector('.wq-preview-letter').textContent.toLowerCase(), 's',
    'digraph entry: the entered S stands in its seat in the preview treatment');
  eq(seatQ()[1].textContent.trim(), '?',
    'digraph entry: the question mark moved to the H seat on the tap');
  eq(seatWait().length, 0,
    'digraph entry: no waiting seat once the second letter is asked');
  eq(doc.getElementById('wq-submit').hidden, true,
    'digraph entry: a partial pair cannot be submitted — the ✓ arms only on a full entry');
  base = played.length;
  live('h').click();
  await until(() => played.length > base, 'the h sound sounds');
  ok(played[base].endsWith('letter-sound-huh.mp3'),
    'digraph entry: the H tap speaks its own sound');
  eq(doc.getElementById('wq-submit').hidden, false,
    'digraph entry: the ✓ arms when every seat stands filled');
  base = played.length;
  doc.getElementById('wq-submit').click();
  await until(() => played.length >= base + 7, 'the correct response plays');
  deep(played.slice(base).map((p) => p.split('/').pop()),
    ['letter-name-h.mp3', 'praise-good.mp3', 'praise-right.mp3',
      'word-fish.mp3', 'letter-sound-shh.mp3', 'letter-sound-shh.mp3',
      'word-fish.mp3'],
    'digraph submit: ONE submit judges the pair — the finishing H speaks its name, leading FISH\u2019s sequence (the voices alternate from wherever the entry left them; the order of parts is the pin)');
  dom.window.close();
})());
pending.push((async () => {
  // A wrong pair, judged once (the same amendment): a
  // wrong first letter and the right second, submitted
  // together, fail as ONE unit — the entry clears, the
  // seats reset, the wrongly-seated letter locks, and
  // the correctly-seated H does not lock for its partner.
  const { dom, played } = bootClips(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=digraph');
  const doc = start(dom);
  await until(() => !doc.getElementById('trio-zone').hidden,
    'the digraph keys are up (wrong-pair drive)');
  await new Promise((r) => setTimeout(r, 60));
  const live = (g) => [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === g);
  await until(() => [...doc.querySelectorAll('.wq-key-live')]
      .some((b) => !'sh'.includes(b.dataset.letter)),
    'a wrong live key stands for the pair');
  const wrongKey = [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => !'sh'.includes(b.dataset.letter));
  const wrongLetter = wrongKey.dataset.letter;
  wrongKey.click();
  live('h').click();
  const base = played.length;
  doc.getElementById('wq-submit').click();
  await until(() => played.length > base, 'the wrong pair is answered');
  ok(played[base].endsWith('letter-name-' + wrongLetter + '.mp3'),
    'digraph wrong pair: the feedback names the entry\u2019s lead letter');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'digraph wrong pair: no completion');
  const eqKids = () => [...doc.getElementById('word-equation').children];
  const seatQ = () => eqKids().filter((s) => s.classList.contains('q'));
  const seatWait = () => eqKids().filter((s) => s.classList.contains('q-wait'));
  eq(seatQ().length, 1,
    'digraph wrong pair: the seats reset — one asked box again');
  eq(seatQ()[0].textContent.trim(), '?',
    'digraph wrong pair: the first seat asks again');
  eq(seatWait().length, 1,
    'digraph wrong pair: the second seat waits again');
  const keyEl = (g) => doc.querySelector('[data-letter="' + g + '"]');
  ok(keyEl(wrongLetter).classList.contains('locked'),
    'digraph wrong pair: the wrongly-seated letter locks');
  ok(!keyEl('h').classList.contains('locked'),
    'digraph wrong pair: the correctly-seated H does not lock for its partner');
  dom.window.close();
})());

Promise.all(pending).then(() => {
  console.log(`word-quest-keyboard: ${checks} checks passed`);
}, (err) => { console.error(err); process.exit(1); });
