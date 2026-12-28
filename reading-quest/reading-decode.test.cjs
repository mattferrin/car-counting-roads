'use strict';
/* Word Solve DECODING (reading-decode.js + the decoding half of
 * reading-words.js): the decoding data (letter sounds, decoding
 * trios with their true rivals) and the decoding page encounters
 * — the exact inverse of encoding, on the same page, keyboard,
 * rotation and streak engines. The encoding suite
 * (reading-quest.test.cjs) pins the shared page and encoding;
 * this suite pins decoding's own behaviour on it.
 * Run: NODE_PATH=<jsdom> node reading-quest/reading-decode.test.cjs */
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
  eq(W.soundLine('s', 'sss', 'SUN'), 'S says sss — SUN', 'the plain-wrong decoding line');
}

/* ---- the page and its state links ---- */
const html = fs.readFileSync(path.join(__dirname, 'reading-quest.html'), 'utf8');
const scripts = [fs.readFileSync(path.join(__dirname, '..', 'product-flags.js'), 'utf8'),
  fs.readFileSync(path.join(__dirname, '..', 'word-quest-settings.js'), 'utf8')]
  .concat(['reading-words.js', 'reading-rotation.js', 'reading-session.js', 'reading-decode.js', 'reading-quest.js']
    .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8')));

function boot(url, rngValue) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously' });
  if (rngValue !== undefined) dom.window.Math.random = () => rngValue;
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function start(dom) {
  // No start gate: booting the page IS starting the game.
  return dom.window.document;
}

/* ---- decoding: the exact inverse, on the same page ---- */
{
  const dom = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=decode');
  const doc = start(dom);
  ok(doc.getElementById('stat-line').textContent.includes('Mode: decoding'),
    'decode: the session is a decoding session');
  eq(doc.getElementById('encounter').hidden, false, 'decode: the encounter is up');
  const slots = [...doc.querySelectorAll('.rq-slot')];
  deep(slots.map((s) => s.textContent), ['c', 'a', 't'],
    'decode: the whole word is GIVEN, fully spelled — nothing blanked');
  ok(slots[0].classList.contains('lit'), 'decode stage 1: the first letter is lit');
  eq(doc.getElementById('pic-zone').hidden, true,
    'decode: NO picture before the answer — it is the reward');
  eq(doc.getElementById('chant-line').textContent, '',
    'decode: NO chant before the answer');
  // The keyboard is the prompt: all 26 keys, the word's keys
  // highlighted in place, the stage's key lit, none blown up.
  eq(doc.querySelectorAll('#keyboard [data-letter]').length, 26,
    'decode: all 26 letters on the one keyboard');
  eq(doc.querySelectorAll('.rq-opt').length, 0,
    'decode: no key is blown up — the keyboard is not the choices');
  const cKey = doc.querySelector('[data-letter="c"]');
  ok(cKey.classList.contains('rq-key-word') && cKey.classList.contains('rq-key-lit'),
    'decode: c is highlighted and lit on the keyboard');
  ok(doc.querySelector('[data-letter="a"]').classList.contains('rq-key-word'),
    'decode: a is highlighted too (the whole word is the prompt)');
  ok(!doc.querySelector('[data-letter="q"]').classList.contains('rq-key-word'),
    'decode: a non-word key is not highlighted');
  // A key tap is free exploration: it sounds, never counts.
  const q = doc.querySelector('[data-letter="q"]');
  q.click();
  eq(q.disabled, false, 'decode: a key tap never locks the key');
  eq(doc.getElementById('celebrate').hidden, true, 'decode: a key tap is never an answer');
  // The choices: three sounds carried by pictures.
  eq(doc.getElementById('decode-zone').hidden, false, 'decode: the picture choices are up');
  const chips = [...doc.querySelectorAll('.rq-chip')];
  eq(chips.length, 3, 'decode: three picture choices');
  const kite = chips.find((b) => b.dataset.word === 'kite');
  ok(kite, 'decode: KITE is among the pictures (the true rival)');
  eq(kite.dataset.role, 'rival', 'decode: kite carries the rival role');
  const other = chips.find((b) => b.dataset.role === 'other');
  other.click();
  eq(other.disabled, true, 'decode: a plain-wrong picture locks');
  ok(doc.getElementById('feedback').textContent.includes('says'),
    'decode: a plain-wrong picture speaks its sound line');
  kite.click();
  eq(kite.disabled, true, 'decode: the rival locks after its moment');
  ok(kite.classList.contains('rival-party'), 'decode: the rival is celebrated, not just wrong');
  eq(doc.getElementById('feedback').textContent,
    'Kite says kuh too! Kite takes K. This word takes C.',
    'decode: the rival speaks the settled line');
  eq(doc.getElementById('celebrate').hidden, true, 'decode: the rival does not complete the word');
  chips.find((b) => b.dataset.word === 'cat').click();
  eq(doc.getElementById('celebrate').hidden, false, 'decode: the target picture completes, in place');
  eq(doc.getElementById('pic-zone').hidden, false,
    'decode: the picture ARRIVES as the reward');
  ok(doc.getElementById('chant-line').textContent.includes('CAT'),
    'decode: the chant arrives as the reward too');
  ok(doc.getElementById('party-line').textContent.includes('Kite takes K'),
    'decode: the party carries the rival line');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=decode-rival');
  const doc = start(dom);
  eq(doc.getElementById('decode-zone').hidden, false,
    'decode-rival: the pictures are already up (trace skipped)');
  ok([...doc.querySelectorAll('.rq-chip')].some((b) => b.dataset.word === 'kite'),
    'decode-rival: straight onto the CAT/KITE moment');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=decode-stage4');
  const doc = start(dom);
  const key = (g) => doc.querySelector(`[data-letter="${g}"]`);
  eq(doc.getElementById('decode-zone').hidden, true,
    'decode stage 4: no pictures — the blend IS the answer');
  key('a').click(); // out of order: sounds, does not advance
  let slots = [...doc.querySelectorAll('.rq-slot')];
  ok(!slots[0].classList.contains('done'), 'decode stage 4: an out-of-order key does not advance the blend');
  key('c').click(); key('a').click(); key('t').click();
  eq(doc.getElementById('feedback').textContent, 'kuh-ah-tuh… cat!',
    'decode stage 4: the taps blend into the word');
  eq(doc.getElementById('celebrate').hidden, false, 'decode stage 4: the blend completes in place');
  eq(doc.getElementById('pic-zone').hidden, false, 'decode stage 4: the picture arrives as the reward');
  dom.window.close();
}
{
  const dom = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=decode-naked');
  const doc = start(dom);
  eq(doc.getElementById('naked').hidden, false, 'decode-naked: the naked screen shows');
  eq(doc.getElementById('naked-word').textContent, 'cat',
    'decode-naked: CAT alone — no light, no pictures, no arrow');
  dom.window.close();
}
{
  // Encoding is untouched by the mode split: a fresh encoding
  // link still opens on the chant, the blank and the blown-up keys.
  const dom = boot('https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = start(dom);
  ok(doc.getElementById('stat-line').textContent.includes('Mode: encoding'),
    'encoding: the fresh link is still an encoding session');
  eq(doc.getElementById('decode-zone').hidden, true, 'encoding: no picture choices');
  eq(doc.getElementById('pic-zone').hidden, false, 'encoding: the picture is still the prompt');
  dom.window.close();
}
console.log(`reading-decode: ${checks} checks passed`);
