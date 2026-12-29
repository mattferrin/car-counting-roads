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
  'reading-decode.js', 'reading-naked.js', 'reading-alpha.js', 'reading-keyboard.js', 'reading-chant.js', 'reading-word-clips.js', 'reading-voice-warm.js', 'reading-letter-channel.js', 'reading-voices.js', 'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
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

console.log(`word-quest-keyboard: ${checks} checks passed`);
