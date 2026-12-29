'use strict';
/* Word Solve — the chant and its surface (split from
 * word-quest.test.cjs at the size cap, 2026-12-28): the
 * chant's alternating voices in the DEFAULT flow (reading-
 * voices.js), its Hear again control, the case keys' SVG
 * icons, and the post-answer alphabet line (reading-
 * alpha.js). Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
const scripts = ['product-flags.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-decode.js', 'reading-naked.js', 'reading-alpha.js',
  'reading-voices.js', 'celebration-fallback.js',
  'quest-celebration.js',
  'word-quest-celebration.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

function boot(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function start(dom) { return dom.window.document; }

/* Boot with a speech backend whose utterances end as soon as
 * they are spoken, and a chosen voice list: the chant chain
 * then runs to completion inside the boot, and every utterance
 * it made is in `heard`, in order. */
function bootVoices(url, voices) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  const w = dom.window;
  const heard = [];
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = {
    speak(u) { heard.push(u); if (u.onstart) u.onstart(); if (u.onend) u.onend(); },
    cancel() {},
    getVoices() { return voices; }
  };
  for (const src of scripts) w.eval(src);
  return { dom, heard };
}

/* ---- Shift/Caps wear SVG icons; Hear again (Matt, 2026-12-28) ----
 * The case keys carry icons, not words: Shift the family's
 * up-arrow, Caps the same arrow over a base bar — the standard
 * caps-lock mark in the sprite's own stroke language. The chant
 * replay is the app's shared speaker artwork (the Little
 * Treasures controls/speak symbol the keypad speaker and the
 * celebration's Speak button use) plus two early-reader words. */
{
  ok(html.includes('id="icon-caps"'), 'icons: the page sprite carries a caps symbol');
  const capsSym = /<symbol id="icon-caps"[\s\S]*?<\/symbol>/.exec(html)[0];
  eq((capsSym.match(/<path/g) || []).length, 2,
    'icons: caps is the arrow over a base bar (two strokes, one symbol)');
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh');
  const doc = start(dom);
  const caps = doc.getElementById('caps-btn');
  const shift = doc.getElementById('shift-btn');
  eq(caps.querySelector('use').getAttribute('href'), '#icon-caps',
    'icons: Caps wears the caps mark');
  eq(shift.querySelector('use').getAttribute('href'), '#icon-shift',
    'icons: Shift wears the up-arrow');
  eq(caps.textContent.trim(), '', 'icons: no text label rides the Caps key');
  eq(shift.textContent.trim(), '', 'icons: no text label rides the Shift key');
  eq(caps.getAttribute('aria-label'), 'Caps lock',
    'icons: Caps keeps its name for assistive tech');
  eq(shift.getAttribute('aria-label'), 'Shift',
    'icons: Shift keeps its name for assistive tech');
  const replay = doc.getElementById('chant-replay');
  eq(replay.textContent.trim(), 'Hear again',
    'hear again: the label is two early-reader words');
  eq(replay.querySelector('use').getAttribute('href'), '#lt-controls-speak',
    'hear again: the shared speaker artwork, one source');
  dom.window.close();
}

/* ---- the chant's voices alternate in the DEFAULT flow ----
 * Matt, 2026-12-28: the alternation is part of the game, not
 * an experiment — every chant speaks its repetitions girl,
 * guy, girl (the way Solve alternates its recorded voices on
 * the answer), on any ordinary link. The respelled spellings
 * (kuh/ah/tuh) are untouched: the respelling is the precision
 * technique, because synthesis has no IPA. */
{
  const { dom, heard } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }]);
  const doc = start(dom);
  const w = dom.window;
  deep(heard.map((u) => u.text), ['CAT', 'kuh kuh CAT', 'CAT'],
    'voices: the ordinary chant speaks its three parts in turn, spellings as respelled');
  deep(heard.map((u) => u.voice && u.voice.name), ['Samantha', 'Daniel', 'Samantha'],
    'voices: the repetitions alternate girl, guy, girl');
  eq(w.ReadingQuest.chantVoices.mode, 'named',
    'voices: the chant reports the named-voice mode it used');
  eq(w.ReadingQuest.chantVoices.girl, 'Samantha',
    'voices: the chant reports its girl voice');
  eq(w.ReadingQuest.chantVoices.guy, 'Daniel',
    'voices: the chant reports its guy voice');
  eq(doc.getElementById('trio-zone').hidden, false,
    'voices: the chained chant completes and the choices appear');
  dom.window.close();
}
{
  // No recognisable pair on this device: the fallback is one
  // voice at two pitches, and the report says so — never faked.
  const { dom, heard } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    [{ name: 'Google US English', lang: 'en-US' }]);
  const w = dom.window;
  deep(heard.map((u) => u.pitch), [1.15, 0.85, 1.15],
    'voices fallback: the parts alternate pitch instead');
  eq(w.ReadingQuest.chantVoices.mode, 'pitch',
    'voices fallback: the report names the pitch mode');
  dom.window.close();
}
{
  // No voices at all (a headless browser): still the pitch
  // fallback on the default voice, honestly reported.
  const { dom } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    []);
  eq(dom.window.ReadingQuest.chantVoices.mode, 'pitch',
    'voices fallback: an empty voice list still reports pitch mode');
  dom.window.close();
}

/* ---- the alphabet line (Matt, 2026-12-28): post-answer ----
 * Promoted from the scenario=alpha experiment into the game,
 * with a new placement: the line is NEVER there while the
 * question is open — when the word is completed and stays in
 * place, the faint alphabet fades in across it, crossing at
 * the letter just answered. The alpha link remains, seeding
 * CAT with its chant skipped, so the placement is one tap
 * from the link. */
function pickLive(doc, letter) {
  [...doc.querySelectorAll('.wq-key-live')]
    .find((b) => b.dataset.letter === letter).click();
}
{
  const { dom } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=alpha',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }]);
  const doc = start(dom);
  const w = dom.window;
  eq(w.ReadingSession.parseScenario(
    '#v=1&kind=reading&scenario=alpha', '/test/word-quest.html').scenario,
    'alpha', 'alpha: the state link parses');
  ok(w.ReadingSession.SCENARIOS.includes('alpha'),
    'alpha: the scenario is registered');
  eq(doc.getElementById('trio-zone').hidden, false,
    'alpha: the link lands on the encounter, choices up (chant seeded past)');
  eq(doc.querySelector('.wq-alpha'), null,
    'alpha: no line while the question is open');
  pickLive(doc, 'c');
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'alpha: the tap completes the word');
  const line = doc.querySelector('.wq-alpha');
  ok(line, 'alpha: the alphabet line fades in over the completed word');
  const spans = [...line.querySelectorAll('.wq-alpha-strip span')];
  eq(spans.length, 26, 'alpha: the line is the whole alphabet');
  eq(spans.map((s) => s.textContent).join(''), 'abcdefghijklmnopqrstuvwxyz',
    'alpha: a to z, in order');
  eq(spans[2].className, 'wq-alpha-target',
    'alpha: the answered letter (c, for CAT) stands at full strength');
  eq(spans[1].className, 'wq-alpha-near', 'alpha: b neighbours the crossing');
  eq(spans[3].className, 'wq-alpha-near', 'alpha: d neighbours the crossing');
  eq(spans[0].className, '', 'alpha: the rest of the line stays faint');
  dom.window.close();
}
{
  // The line is the game's, not the link's: an ordinary
  // encounter earns it the same way, and Next — the game's
  // only way on — leaves it behind with the finished word.
  const { dom } = bootVoices(
    'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
    [{ name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }]);
  const doc = start(dom);
  eq(doc.querySelector('.wq-alpha'), null,
    'alpha: the ordinary question carries no line either');
  pickLive(doc, 'c');
  ok(doc.querySelector('.wq-alpha'),
    'alpha: the ordinary completion earns the line');
  doc.getElementById('new-mystery').click();
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'alpha: Next moves on from the completed word');
  eq(doc.querySelector('.wq-alpha'), null,
    'alpha: the next question opens without the line');
  dom.window.close();
}

console.log(`word-quest-chant: ${checks} checks passed`);
