'use strict';
/* Word Solve DECODING (reading-decode.js + the decoding half of
 * reading-words.js): the decoding data (letter sounds, decoding
 * trios with their true rivals) and the decoding page encounters
 * — the exact inverse of encoding, on the same page, keyboard,
 * rotation and streak engines. The encoding suite
 * (word-quest.test.cjs) pins the shared page and encoding;
 * this suite pins decoding's own behaviour on it.
 * Run: NODE_PATH=<jsdom> node reading-decode.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const W = require('./reading-words.js');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---- decoding word data ---- */
{
  const cat = W.wordById('cat');
  const sun = W.wordById('sun');
  /* Decoding trios: target + true rival's word + other sounds.
   * The rival is a WORD (KITE), never a bare letter, and never
   * KITTEN — its picture would collide with a cat. */
  eq(cat.decodeRival.id, 'kite', 'cat decoding rival is KITE');
  eq(cat.decodeRival.line, 'Kite says kuh too! Kite takes K. This word takes C.',
    'the decoding rival line is the settled one');
  const dt = W.decodeTrio(cat, 0, mulberry(4));
  eq(dt.items.length, 3, 'decoding trio has exactly three pictures');
  deep(dt.items.map((i) => i.role).sort(), ['other', 'rival', 'target'],
    'decoding trio is target + rival + one other');
  eq(dt.items.find((i) => i.role === 'rival').id, 'kite', 'the rival picture is kite');
  eq(dt.items.find((i) => i.role === 'target').id, 'cat', 'the target picture is cat');
  const dtMid = W.decodeTrio(cat, 1, mulberry(4));
  ok(!dtMid.items.some((i) => i.role === 'rival'),
    'no decoding rival at a position that has none — never faked');
  eq(dtMid.items.filter((i) => i.role === 'other').length, 2,
    'a rival-less position gets two other-sound pictures');
  const dtDog = W.decodeTrio(W.wordById('dog'), 0, mulberry(4));
  ok(!dtDog.items.some((i) => i.role === 'rival'), 'dog decoding has no rival');
  ok(dtDog.items.some((i) => i.id === 'dog'), 'dog decoding trio carries dog');
  eq(W.decodeTrio(sun, 0, mulberry(4)).items.find((i) => i.role === 'rival').id,
    'city', 'sun decoding rival is CITY (c says sss too)');
  eq(W.blendText(cat), 'kuh-ah-tuh… cat!', 'the blend joins the sounds, then the word');
  eq(W.letterSound('k'), 'kuh', 'letter sound map: k');
  eq(W.letterSound('s'), 'sss', 'letter sound map: s');
  eq(typeof W.soundLine, 'undefined',
    'the plain-wrong decoding line is retired — a wrong tap earns no line');
}

/* ---- the word keys' treatment and the centred word (CSS) ---- */
const wqCss = fs.readFileSync(path.join(__dirname, 'word-quest.css'), 'utf8');
{
  const wordRule = /\.wq-key-small\.wq-key-word \{([^}]*)\}/.exec(wqCss);
  ok(wordRule, 'decode keys: the word-key rule exists');
  ok(wordRule[1].includes('width: 86px') && wordRule[1].includes('height: 96px'),
    'decode keys: word keys take the live keys\' size (86x96) — prominence by size');
  ok(!wordRule[1].includes('background') && !wordRule[1].includes('color') &&
     !wordRule[1].includes('box-shadow'),
    'decode keys: the word-key rule paints nothing — the minor skin shows through');
  ok(!wqCss.includes('wq-key-lit'),
    'decode keys: no filled lit-key style remains anywhere');
  ok(wqCss.includes('.equation.wq-eq-centred { justify-content: center; }'),
    'decode: the whole word is centred in the question bar');
}

/* ---- the page and its state links ---- */
const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-decode.js', 'reading-naked.js', 'reading-alpha.js', 'reading-keyboard.js', 'reading-voices.js', 'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

function boot(url, rngValue, spoken) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously' });
  if (rngValue !== undefined) dom.window.Math.random = () => rngValue;
  if (spoken) {
    // A recording speech synthesiser: every spoken line lands
    // in `spoken`, so a test can prove a tap said NOTHING.
    // Utterances end as soon as they are spoken, so chained
    // speech (the reward chant) runs to completion.
    dom.window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    dom.window.speechSynthesis = {
      speak: function (u) {
        spoken.push(u.text);
        if (u.onstart) u.onstart();
        if (u.onend) u.onend();
      },
      cancel: function () {},
      getVoices: function () { return []; },
      addEventListener: function () {},
    };
  }
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function start(dom) {
  // No start gate: booting the page IS starting the game.
  return dom.window.document;
}

/* ---- decoding: the exact inverse, on the same page ---- */
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode');
  const doc = start(dom);
  ok(dom.window.ReadingQuest.statText().includes('Mode: decoding'),
    'decode: the session is a decoding session');
  eq(doc.getElementById('encounter').hidden, false, 'decode: the encounter is up');
  const slots = [...doc.querySelectorAll('#word-equation > span')];
  deep(slots.map((s) => s.textContent), ['c', 'a', 't'],
    'decode: the whole word is GIVEN, fully spelled — nothing blanked');
  ok(slots[0].classList.contains('wq-lit'), 'decode stage 1: the first letter is lit');
  eq(doc.getElementById('pic-zone').hidden, true,
    'decode: NO picture before the answer — it is the reward');
  eq(dom.window.ReadingQuest.chantText(), '',
    'decode: NO chant before the answer');
  eq(doc.getElementById('chant-line'), null,
    'decode: the chant has no text element at all — it is spoken only');
  // The keyboard is the prompt: all 26 keys, the word's keys
  // enlarged in place in the minor skin, none of them a live
  // button, none wearing a filled "current" treatment.
  eq(doc.querySelectorAll('#keyboard [data-letter]').length, 26,
    'decode: all 26 letters on the one keyboard');
  eq(doc.querySelectorAll('.wq-key-live').length, 0,
    'decode: no key is a live button — the keyboard is not the choices');
  const cKey = doc.querySelector('[data-letter="c"]');
  ok(cKey.classList.contains('wq-key-word') && cKey.classList.contains('wq-key-small'),
    'decode: c is a word key — enlarged, in the minor keys\' skin');
  ok(!cKey.classList.contains('wq-key-lit'),
    'decode: the stage\'s key wears no filled treatment — the trace does the pointing');
  eq(doc.querySelectorAll('.wq-key-lit').length, 0,
    'decode: no key anywhere wears a filled lit treatment');
  ok(doc.querySelector('[data-letter="a"]').classList.contains('wq-key-word'),
    'decode: a is a word key too (the whole word is the prompt)');
  ok(!doc.querySelector('[data-letter="q"]').classList.contains('wq-key-word'),
    'decode: a non-word key is not enlarged');
  ok(doc.getElementById('word-equation').classList.contains('wq-eq-centred'),
    'decode: the equation bar centres the word group');
  // A key tap is free exploration: it sounds, never counts.
  const q = doc.querySelector('[data-letter="q"]');
  q.click();
  eq(q.disabled, false, 'decode: a key tap never locks the key');
  eq(doc.getElementById('celebrate-banner').hidden, true, 'decode: a key tap is never an answer');
  // The choices: three sounds carried by pictures.
  eq(doc.getElementById('decode-zone').hidden, false, 'decode: the picture choices are up');
  const chips = [...doc.querySelectorAll('.wq-chip')];
  eq(chips.length, 3, 'decode: three picture choices');
  const kite = chips.find((b) => b.dataset.word === 'kite');
  ok(kite, 'decode: KITE is among the pictures (the true rival)');
  eq(kite.dataset.role, 'rival', 'decode: kite carries the rival role');
  const other = chips.find((b) => b.dataset.role === 'other');
  other.click();
  eq(other.disabled, false,
    'decode: a plain-wrong picture is NOT accepted — it stays live (Power of Ten rules)');
  ok(!other.classList.contains('locked'), 'decode: a wrong picture never greys or locks');
  eq(doc.getElementById('captions').textContent, '',
    'decode: a wrong picture shows no line');
  kite.click();
  eq(kite.disabled, false,
    'decode: the rival is NOT accepted either — it stays live');
  ok(!kite.classList.contains('rival-party'),
    'decode: the rival earns no celebration from a wrong tap');
  eq(doc.getElementById('captions').textContent, '',
    'decode: the rival tap shows no line — its answer is spoken clips, never text');
  eq(doc.getElementById('celebrate-banner').hidden, true, 'decode: wrong taps do not complete the word');
  chips.find((b) => b.dataset.word === 'cat').click();
  eq(doc.getElementById('celebrate-banner').hidden, false, 'decode: the target picture completes, in place');
  ok(dom.window.ReadingQuest.statText().includes('First-tap completions: 1'),
    'decode: the wrong taps left the encounter untouched — the completion counts as first-tap');
  eq(doc.getElementById('pic-zone').hidden, false,
    'decode: the picture ARRIVES as the reward');
  ok(dom.window.ReadingQuest.chantText().includes('CAT'),
    'decode: the chant arrives as the reward too');
  eq(doc.getElementById('cheer').textContent, '',
    'decode: the completion banner carries no prose — the party is spoken only');
  eq(doc.getElementById('cheer').hidden, true,
    'decode: the cheer stays empty and hidden, exactly as on the Solve pages');
  ok(!doc.getElementById('cheer').textContent.includes('Kite'),
    'decode: the completion party never mentions the rival — its moment was the tap');
  dom.window.close();
}
{
  // The same wrong taps, heard: with a recording synthesiser,
  // a wrong picture produces NO device speech at all — the
  // rival's answer is the canonical clip response (praise +
  // the rival word's chant), which this harness cannot play,
  // so it settles in silence; device speech is never the
  // substitute. The encounter completes as if the taps never
  // happened. Its completion chant is the TARGET's alone —
  // the canonical clips in the real flow (the chant suite
  // pins them sounding); this harness loads no clip
  // manifest, so here it settles in silence too: since the
  // device channel retired (2026-12-28), NOTHING in the
  // encounter speaks on the device voice, completion
  // included.
  const spoken = [];
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode', undefined, spoken);
  const doc = start(dom);
  eq(doc.getElementById('decode-zone').hidden, false, 'decode (heard): the picture choices are up');
  eq(spoken.length, 0, 'decode (heard): nothing is said before the answer');
  const chips = [...doc.querySelectorAll('.wq-chip')];
  chips.find((b) => b.dataset.role === 'other').click();
  chips.find((b) => b.dataset.role === 'rival').click();
  eq(spoken.length, 0, 'decode (heard): wrong taps — the rival included — say NOTHING on the device voice');
  eq(doc.getElementById('captions').textContent, '',
    'decode (heard): wrong taps show no line');
  ok(chips.every((b) => !b.disabled && !b.classList.contains('locked')),
    'decode (heard): every choice stays live after wrong taps');
  chips.find((b) => b.dataset.role === 'target').click();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'decode (heard): the target still completes after wrong taps');
  ok(!spoken.some((t) => t.includes('Kite')),
    'decode (heard): the completion never mentions the rival — its moment was the tap');
  eq(doc.getElementById('cheer').textContent, '',
    'decode (heard): the completion carries no prose at all');
  ok(dom.window.ReadingQuest.statText().includes('First-tap completions: 1'),
    'decode (heard): the completion counts as first-tap — the state was untouched');
  deep(spoken, [],
    'decode (heard): the completion speaks nothing on the device voice — its chant is the target\'s canonical clips or silence, and the rival is never mentioned');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-rival');
  const doc = start(dom);
  eq(doc.getElementById('decode-zone').hidden, false,
    'decode-rival: the pictures are already up (trace skipped)');
  ok([...doc.querySelectorAll('.wq-chip')].some((b) => b.dataset.word === 'kite'),
    'decode-rival: straight onto the CAT/KITE moment');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-stage4');
  const doc = start(dom);
  const key = (g) => doc.querySelector(`[data-letter="${g}"]`);
  eq(doc.getElementById('decode-zone').hidden, true,
    'decode stage 4: no pictures — the blend IS the answer');
  key('a').click(); // out of order: sounds, does not advance
  let slots = [...doc.querySelectorAll('#word-equation > span')];
  ok(!slots[0].classList.contains('wq-done'), 'decode stage 4: an out-of-order key does not advance the blend');
  key('c').click(); key('a').click(); key('t').click();
  eq(doc.getElementById('captions').textContent, 'kuh-ah-tuh… cat!',
    'decode stage 4: the taps blend into the word');
  eq(doc.getElementById('celebrate-banner').hidden, false, 'decode stage 4: the blend completes in place');
  eq(doc.getElementById('pic-zone').hidden, false, 'decode stage 4: the picture arrives as the reward');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-naked');
  const doc = start(dom);
  eq(doc.getElementById('naked').hidden, false, 'decode-naked: the naked screen shows');
  eq(doc.getElementById('word-equation').textContent, 'cat',
    'decode-naked: CAT alone — no light, no pictures, no arrow');
  dom.window.close();
}
{
  // Encoding is untouched by the mode split: a fresh encoding
  // link still opens on the chant, the blank and the blown-up keys.
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = start(dom);
  ok(dom.window.ReadingQuest.statText().includes('Mode: encoding'),
    'encoding: the fresh link is still an encoding session');
  eq(doc.getElementById('decode-zone').hidden, true, 'encoding: no picture choices');
  eq(doc.getElementById('pic-zone').hidden, false, 'encoding: the picture is still the prompt');
  dom.window.close();
}
{
  // Key taps, heard: the letter SOUNDS a tap speaks are the
  // canonical letter clips now — with no clip harness in this
  // boot they settle in silence, and the device voice is
  // NEVER the substitute: a recording synthesiser hears
  // nothing at all from the keys, in or out of the word.
  const spoken = [];
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode', undefined, spoken);
  const doc = start(dom);
  const key = (g) => doc.querySelector(`[data-letter="${g}"]`);
  key('c').click(); key('a').click(); key('t').click();
  key('z').click(); // not in the word: its default sound — still no device voice
  deep(spoken, [], 'decode (heard): key taps speak NO device speech — letter clips or silence');
  dom.window.close();
}
{
  // The stage-4 blend, heard: the written blend still lands
  // in the captions, but the spoken blend is the letter
  // clips joined, never the device voice reading the line.
  const spoken = [];
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-stage4', undefined, spoken);
  const doc = start(dom);
  const key = (g) => doc.querySelector(`[data-letter="${g}"]`);
  key('c').click(); key('a').click(); key('t').click();
  eq(doc.getElementById('captions').textContent, 'kuh-ah-tuh… cat!',
    'decode stage 4 (heard): the written blend still shows for a sound-off room');
  ok(!spoken.some((t) => t.includes('kuh-ah-tuh')),
    'decode stage 4 (heard): the blend is never device-spoken');
  dom.window.close();
}
console.log(`reading-decode: ${checks} checks passed`);
