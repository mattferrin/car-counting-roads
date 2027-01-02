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
  /* No trio ever carries the same word twice: the rival was
   * once left in the others pool and could be drawn again as
   * a plain "other" — two copies of one picture, two roles. */
  for (let seed = 1; seed <= 40; seed++) {
    for (const w of [cat, sun]) {
      const t = W.decodeTrio(w, 0, mulberry(seed));
      eq(new Set(t.items.map((i) => i.id)).size, t.items.length,
        'decode trio (seed ' + seed + ', ' + w.id + '): every picture appears once, with one role');
    }
  }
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
  ok(wordRule[1].includes('flex: 0 1 86px') && wordRule[1].includes('min-width: 50px') &&
     wordRule[1].includes('height: 96px'),
    'decode keys: word keys take the live keys\' size — the 86px flex basis at 96px tall, prominence by size, funded to a 50px floor before any row can overflow (the one funding rule, 2027-01-01)');
  ok(!wordRule[1].includes('background') && !wordRule[1].includes('color') &&
     !wordRule[1].includes('box-shadow'),
    'decode keys: the word-key rule paints nothing — the shared live face shows through');
  /* The live raised treatment (Matt, 2026-12-31, Drop 9):
   * a word key is TAPPED to hear its sound and it is the
   * live path of the exercise, so it wears the LIVE face —
   * "they can't be grey and they need to be raised": grey
   * reads as disabled in this app's language. There is
   * therefore NO word-key face rule anywhere: no grey
   * variant in the harmony sheet, no variant in the
   * pressable registry — the word keys resolve to the
   * wq-key-small base face (white, raised ledge, muted
   * ink), which the pressable contract resolves for every
   * state. Their geometry, the trace and the sounds are
   * unchanged. */
  const harmonyCss = fs.readFileSync(path.join(__dirname, 'mathachoo-harmony.css'), 'utf8');
  ok(!harmonyCss.includes('.wq-key-small.wq-key-word'),
    'decode keys: NO grey word-key variant rule in the harmony sheet — the word keys wear the live whites face');
  ok(!wqCss.includes('wq-key-word {') ||
     !/\.wq-key-small\.wq-key-word \{[^}]*background/.test(wqCss),
    'decode keys: no sheet repaints the word keys\' face');
  ok(!wqCss.includes('wq-key-lit'),
    'decode keys: no filled lit-key style remains anywhere');
  ok(wqCss.includes('.equation.wq-eq-centred { justify-content: center; }'),
    'decode: the whole word is centred in the question bar');
  /* The correct pick's marks (Matt, 2026-12-29): the ring is
   * Pattern's green ring — the same outline values
   * power-of-ten.css rings a right pick with — and the hero
   * and recede move by transform/opacity only, so no chip
   * face is ever repainted. */
  ok(wqCss.includes('.wq-chip.wq-chip-correct { outline: 3px solid #1c7a38; outline-offset: 2px; }'),
    'decode: the correct chip wears Pattern\u2019s green ring, same values');
  const heroRule = /\.wq-chip\.wq-chip-hero \{([^}]*)\}/.exec(wqCss);
  ok(heroRule && heroRule[1].includes('transform:') &&
     !heroRule[1].includes('background') && !heroRule[1].includes('box-shadow'),
    'decode: the hero lift is transform only — the chip\u2019s face is untouched');
  const recedeRule = /\.wq-chip\.wq-chip-recede \{([^}]*)\}/.exec(wqCss);
  ok(recedeRule && recedeRule[1].includes('opacity:') &&
     !recedeRule[1].includes('background') && !recedeRule[1].includes('box-shadow'),
    'decode: the recede is opacity/transform only — no face is repainted');
  ok(wqCss.includes('.equation.wq-eq-won .wq-lit-pulse { animation: wq-lit-pulse-pop'),
    'decode: the anchor letter\u2019s pulse is a named animation the step events restart');
  /* The spent chip (the universal submit rule, 2026-12-30):
   * the locked keys' muted face — opacity and cursor only,
   * so the chip's registered face is never repainted. */
  const lockedRule = /\.wq-chip\.wq-chip-locked \{([^}]*)\}/.exec(wqCss);
  ok(lockedRule && lockedRule[1].includes('opacity: .35') &&
     !lockedRule[1].includes('background') && !lockedRule[1].includes('box-shadow'),
    'decode: the spent chip wears the locked face — opacity/cursor only, no face repainted');
  ok(wqCss.includes('@keyframes wq-lit-pulse-pop') &&
     !/\.wq-lit-pulse \{[^}]*wq-lit-pop[^-]/.test(wqCss),
    'decode: the pulse keyframes are its OWN — a shared name would only retime the finished won pop, never restart it');
  /* The decoding ✓'s hidden state (Matt, 2026-12-30): the
   * seat stands EMPTY by visibility, never display:none —
   * the seat is load-bearing geometry (the home row flexes
   * around it, the trace measures the keys' true places),
   * so appearing/disappearing must never move a key. */
  const submitHiddenRule = /\.wq-submit\[hidden\] \{([^}]*)\}/.exec(wqCss);
  ok(submitHiddenRule && submitHiddenRule[1].includes('visibility: hidden') &&
     !submitHiddenRule[1].includes('display'),
    'decode: the hidden ✓ is an empty seat — visibility only, its geometry unmoved');
  /* The board's order in the page itself: the pictures'
   * zone precedes the keyboard's zone (the layout is the
   * markup's, not a runtime rearrangement). */
  const htmlSrc = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
  ok(htmlSrc.indexOf('id="decode-zone"') > -1 &&
     htmlSrc.indexOf('id="decode-zone"') < htmlSrc.indexOf('id="trio-zone"'),
    'decode: the page markup seats the pictures above the keyboard');
}

/* ---- the page and its state links ---- */
const html = fs.readFileSync(path.join(__dirname, 'word-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-glyph-centre.js',
  'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-guide.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'reading-alpha.js', 'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'reading-submit.js', 'solve-stage.js', 'word-stage.js', 'word-quest.js']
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
  const litGlyph = slots[0].querySelector('.wq-glyph');
  ok(litGlyph && litGlyph.textContent === 'c',
    'decode stage 1: the lit letter rides in the glyph span (.wq-glyph) — the module pins it to the word\'s shared baseline');
  ok(!slots[1].querySelector('.wq-glyph'),
    'decode stage 1: unlit letters carry no glyph span — the treatment belongs to the lit letter only');
  const gcSrc = fs.readFileSync(path.join(__dirname, 'reading-glyph-centre.js'), 'utf8');
  ok(gcSrc.includes('centreOnBaseline') && gcSrc.includes('centreBox') &&
    gcSrc.includes("classList.contains('wq-lit')"),
    'glyph centring: the module keeps its two treatments distinct — a letter alone in a box is ink-centred (centreBox), a letter in a word is pinned to the shared baseline (centreOnBaseline), routed by the .wq-lit class');
  eq(doc.getElementById('pic-zone').hidden, true,
    'decode: NO picture before the answer — it is the reward');
  eq(dom.window.ReadingQuest.chantText(), '',
    'decode: NO chant before the answer');
  eq(doc.getElementById('chant-line'), null,
    'decode: the chant has no text element at all — it is spoken only');
  // The keyboard is the prompt: all 26 keys, the word's keys
  // enlarged in place in the minor keys' pale raised skin,
  // none of them a live (choice) button, none wearing a
  // filled "current" treatment.
  eq(doc.querySelectorAll('#keyboard [data-letter]').length, 26,
    'decode: all 26 letters on the one keyboard');
  eq(doc.querySelectorAll('.wq-key-live').length, 0,
    'decode: no key is a live button — the keyboard is not the choices');
  const cKey = doc.querySelector('[data-letter="c"]');
  ok(cKey.classList.contains('wq-key-word') && cKey.classList.contains('wq-key-small'),
    'decode: c is a word key — enlarged, in the minor keys\' raised skin');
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
  // The pictures lead the board (Matt, 2026-12-30): word,
  // pictures, keyboard — the eye finishes at the pictures,
  // so the pictures stand where the eye lands and the
  // keyboard demonstrates underneath them.
  const boardKids = [...doc.getElementById('board').children];
  ok(boardKids.indexOf(doc.getElementById('decode-zone')) <
     boardKids.indexOf(doc.getElementById('trio-zone')),
    'decode: the pictures stand ABOVE the keyboard in the board');
  eq(doc.getElementById('wq-submit').hidden, true,
    'decode: no preview stands — the ✓ does not appear on the decoding surface');
  const chips = [...doc.querySelectorAll('.wq-chip')];
  eq(chips.length, 3, 'decode: three picture choices');
  const kite = chips.find((b) => b.dataset.word === 'kite');
  ok(kite, 'decode: KITE is among the pictures (the true rival)');
  eq(kite.dataset.role, 'rival', 'decode: kite carries the rival role');
  const other = chips.find((b) => b.dataset.role === 'other');
  other.click();
  eq(other.disabled, false,
    'decode: a plain-wrong picture tap is only a hearing — it stays live');
  ok(!other.classList.contains('wq-chip-locked'),
    'decode: a wrong picture TAP never greys or locks — taps only hear and preview');
  ok(other.classList.contains('wq-chip-preview'),
    'decode: the tapped picture stands as the preview (dashed, not chosen)');
  eq(doc.getElementById('captions').textContent, '',
    'decode: a wrong picture shows no line');
  eq(doc.getElementById('wq-submit').disabled, false,
    'decode: the ✓ is live while a preview stands');
  eq(doc.getElementById('wq-submit').hidden, false,
    'decode: the ✓ APPEARS in its seat while a preview stands — hidden until submittable');
  ok(doc.getElementById('wq-submit').classList.contains('wq-submit-ready'),
    'decode: the appeared ✓ wears the shared ready face (the breathing pulse rides that class)');
  eq(doc.getElementById('wq-submit').closest('.wq-krow').dataset.row, 'asdfghjkl',
    'decode: the ✓ keeps its Enter seat on the decoding board too');
  doc.getElementById('wq-submit').click();
  eq(other.disabled, false,
    'decode: a plain-wrong SUBMIT never disables the picture — its hearing survives the submit');
  ok(other.classList.contains('wq-chip-locked'),
    'decode: a plain-wrong SUBMIT spends the picture — it wears the locked face');
  ok(!other.classList.contains('wq-chip-preview'),
    'decode: the unaccepted submit clears the preview');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'decode: an unaccepted submit completes nothing');
  other.click();
  ok(!other.classList.contains('wq-chip-preview'),
    'decode: a spent picture never stands as the preview again');
  eq(doc.getElementById('wq-submit').disabled, false,
    'decode: the ✓ never arms for a spent picture — and is never disabled: absence, not inertness, is what a spent picture meets');
  eq(doc.getElementById('wq-submit').hidden, true,
    'decode: a spent picture summons no ✓ — its taps only hear its word');
  kite.click();
  ok(kite.classList.contains('wq-chip-preview'),
    'decode: the rival tap previews the rival');
  eq(doc.getElementById('wq-submit').hidden, false,
    'decode: the ✓ appears for the rival preview exactly as for any other — the invitation never grades the choice');
  ok(doc.getElementById('wq-submit').classList.contains('wq-submit-ready'),
    'decode: the rival preview wears the same ready face — correctness-blind');
  doc.getElementById('wq-submit').click();
  eq(kite.disabled, false,
    'decode: the rival submit is not accepted as the answer — and never disables the picture');
  ok(kite.classList.contains('wq-chip-locked'),
    'decode: the rival submit spends the rival — its Almost moment cannot be replayed by a re-submit');
  kite.click();
  ok(!kite.classList.contains('wq-chip-preview'),
    'decode: the spent rival only hears on re-tap — no preview stands for it');
  eq(doc.getElementById('wq-submit').disabled, false,
    'decode: the ✓ never re-arms for the spent rival — and is never disabled either');
  eq(doc.getElementById('wq-submit').hidden, true,
    'decode: the ✓ withdraws when the rival submit consumes the preview');
  ok(!kite.classList.contains('rival-party'),
    'decode: the rival earns no celebration from its submit');
  eq(doc.getElementById('captions').textContent, '',
    'decode: the rival shows no line — its answer is spoken clips, never text');
  eq(doc.getElementById('celebrate-banner').hidden, true, 'decode: wrong submits do not complete the word');
  chips.find((b) => b.dataset.word === 'cat').click();
  doc.getElementById('wq-submit').click();
  eq(doc.getElementById('celebrate-banner').hidden, false, 'decode: the target submit completes, in place');
  eq(doc.getElementById('wq-submit').hidden, true,
    'decode: the ✓ is gone once the encounter completes — its presence was the armed state alone');
  eq(doc.getElementById('wq-submit').disabled, false,
    'decode: the completed ✓ is absent, not inert — the derivation re-ran at the completion');
  ok(doc.getElementById('trio-zone').classList.contains('wq-board-done'),
    'decode: the trace\u2019s host wears the done state at the completion — the arrows settle with the board');
  ok(doc.getElementById('decode-choices').classList.contains('wq-board-done'),
    'decode: the picture row wears the done state at the completion');
  ok(chips.every((b) => !b.disabled),
    'decode: at the completion no picture is disabled — every picture keeps its voice');
  chips.find((b) => b.dataset.word === 'cat').click();
  ok(!doc.querySelector('.wq-chip.wq-chip-preview'),
    'decode: a picture tap on the finished board previews nothing — it only hears');
  ok(dom.window.ReadingQuest.statText().includes('First-submit completions: 1'),
    'decode: the wrong taps and submits left the encounter untouched — the completion counts as first-submit');
  eq(doc.getElementById('pic-zone').hidden, false,
    'decode: the picture ARRIVES as the reward');
  ok(dom.window.ReadingQuest.chantText().includes('CAT'),
    'decode: the chant arrives as the reward too');
  eq(doc.getElementById('cheer').textContent, '',
    'decode: the completion banner carries no prose — the party is spoken only');
  eq(doc.getElementById('cheer').hidden, true,
    'decode: the cheer stays empty and hidden, exactly as on the Solve pages');
  ok(!doc.getElementById('cheer').textContent.includes('Kite'),
    'decode: the completion party never mentions the rival — its moment was the submit');
  dom.window.close();
}
{
  /* The universal submit rule's memory (2026-12-30): the
   * SHARED ledger (solve-submit-ledger.js) — the same one
   * Count's pad and decoding consume — is the only memory
   * of a wrong submit. Decoding's commit spends into it and
   * decoding's preview door reads it; no second, local
   * memory exists on this surface. A ledger is born with
   * its encounter and dies with it, so a fresh exercise
   * starts clean by construction. */
  require('./solve-submit-ledger.js');
  const Ledger = globalThis.SolveSubmitLedger;
  ok(Ledger, 'ledger: the shared submit ledger loads');
  const curA = {}, curB = {};
  Ledger.forCur(curA).recordWrong('kite');
  ok(Ledger.forCur(curA).excluded('kite'),
    'ledger: a wrong submit excludes its value for the rest of the exercise');
  ok(!Ledger.forCur(curA).excluded('cat'),
    'ledger: only the submitted value is spent — the target stays submittable');
  ok(!Ledger.forCur(curB).excluded('kite'),
    'ledger: a fresh encounter starts with a clean ledger');
  ok(Ledger.forCur(curA) === Ledger.forCur(curA),
    'ledger: one ledger per encounter — the same memory every surface reads');
  const submitSrc = fs.readFileSync(path.join(__dirname, 'reading-submit.js'), 'utf8');
  const decodeSrc = fs.readFileSync(path.join(__dirname, 'reading-decode.js'), 'utf8');
  ok(submitSrc.includes('deps.ledger().recordWrong(item.id)'),
    'ledger: decoding\u2019s commit spends a wrong picture in the shared ledger');
  ok(decodeSrc.includes('S.ledger().excluded(item.id)'),
    'ledger: decoding\u2019s preview door reads the same ledger — no second memory');
  ok(decodeSrc.includes("classList.toggle('wq-chip-locked'"),
    'ledger: the spent face is derived from the ledger at render');
}
{
  /* The correct pick is obvious in the very frame it lands
   * (Matt, 2026-12-29): before this, the pick changed
   * nothing she could see — the praise and the sequence
   * played over a static screen. These assertions run
   * synchronously in the submit's own frame (this harness
   * settles the sequence at once, so anything visible here
   * was set by the submit itself, not by the party that
   * follows). Wrong and rival taps mark nothing but the
   * preview; the target tap marks nothing at all — the
   * marks belong to the correct SUBMIT alone. */
  const dom = boot('https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode');
  const doc = start(dom);
  const chips = [...doc.querySelectorAll('.wq-chip')];
  chips.find((b) => b.dataset.role === 'other').click();
  chips.find((b) => b.dataset.role === 'rival').click();
  ok(chips.every((b) => !b.classList.contains('wq-chip-correct') &&
      !b.classList.contains('wq-chip-hero') && !b.classList.contains('wq-chip-recede')),
    'decode: wrong and rival taps mark nothing — the marks belong to the correct submit alone');
  ok(!doc.getElementById('word-equation').classList.contains('wq-eq-won'),
    'decode: the word wears no won state before the correct submit');
  const target = chips.find((b) => b.dataset.role === 'target');
  target.click();
  ok(target.classList.contains('wq-chip-preview') &&
     !target.classList.contains('wq-chip-correct'),
    'decode: the target tap only previews — dashed, not yet chosen');
  doc.getElementById('wq-submit').click();
  ok(target.classList.contains('wq-chip-correct'),
    'decode: the chosen picture wears the green ring in the submit\u2019s own frame');
  ok(target.classList.contains('wq-chip-hero'),
    'decode: the chosen picture lifts into its hero place in the same frame');
  ok(!target.classList.contains('wq-chip-preview'),
    'decode: the submit consumes the preview — no dashed outline over the ring');
  ok(chips.every((b) => b === target || b.classList.contains('wq-chip-recede')),
    'decode: the pictures not chosen recede in the same frame — the choice reads as made');
  ok(doc.getElementById('word-equation').classList.contains('wq-eq-won'),
    'decode: the word reacts in the submit\u2019s own frame (its won state)');
  ok(doc.getElementById('pic-zone').classList.contains('wq-scaffold'),
    'decode: the reward picture fades in (the scaffold fade), not a silent pop');
  dom.window.close();
}
/* Async blocks (the voices step-event block below settles
 * in promise time) collect here; the pass line waits. */
const pending = [];
{
  /* The pulses ride the sequence's own step events: a
   * voices channel created directly (its own deps, the
   * clip stubs of the chant suite's shape) reports every
   * part of the correct response AS IT STARTS, so the
   * visual layer bound to those events — the anchor
   * letter's pops — is driven by the audio itself and
   * cannot drift from it. The letter-sound parts are
   * exactly the repeats the letter pulses answer. */
  const w = new JSDOM('', { url: 'https://mathachoo.com/test/word-quest.html',
    runScripts: 'dangerously' }).window;
  const playedSrc = [];
  w.fetch = (u) => Promise.resolve({ ok: true,
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(16)) });
  w.AudioContext = function () { this.state = 'running'; this.destination = {}; };
  w.AudioContext.prototype.resume = function () { return Promise.resolve(); };
  w.AudioContext.prototype.decodeAudioData = function () {
    return Promise.resolve({ duration: 0.4 });
  };
  w.AudioContext.prototype.createBufferSource = function () {
    return { buffer: { duration: 0.4 }, connect() {}, disconnect() {},
      start() { playedSrc.push(1); if (this.onended) this.onended(); },
      stop() {} };
  };
  for (const f of ['reading-word-clips.js', 'reading-letter-clips.js', 'reading-voice-warm.js',
      'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js']) {
    w.eval(fs.readFileSync(path.join(__dirname, f), 'utf8'));
  }
  const steps = [];
  const cat = { id: 'cat', units: [
    { g: 'c', sound: 'kuh' }, { g: 'a', sound: 'ah' }, { g: 't', sound: 'tuh' }] };
  const doneP = new Promise((resolve) => {
    const voices = w.ReadingVoices.create({
      chantToken: () => 3, soundOn: () => true, report: () => {} });
    voices.speakCorrectResponse(3, cat, 0,
      function () { resolve(); }, null,
      function (part, i) { steps.push([i, part[1], part[2]]); });
  });
  pending.push(doneP.then(() => {
    deep(steps, [[0, 'praise-good', 'phrase'], [1, 'praise-right', 'phrase'],
        [2, 'cat', 'whole'],
        [3, 'letter-sound-kuh', 'phrase'], [4, 'letter-sound-kuh', 'phrase'],
        [5, 'cat', 'whole']],
      'decode: the step events are the sequence itself — praise ("Good job!" + "You\'re right."), whole, the sound repeated, whole');
    eq(steps.filter((s) => s[1].indexOf('letter-sound-') === 0).length, 2,
      'decode: exactly the two sound repeats would pulse the anchor letter (edge sound, twice)');
    eq(playedSrc.length, 6, 'decode: every reported step actually sounded');
  }));
}
{
  // The same wrong taps, heard: with a recording synthesiser,
  // a wrong picture produces NO device speech at all — the
  // rival's answer is the canonical clip response (the
  // almost line + the rival word's chant), which this
  // harness cannot play,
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
  ok(chips.every((b) => !b.disabled && !b.classList.contains('wq-chip-locked')),
    'decode (heard): every choice stays live after wrong taps');
  doc.getElementById('wq-submit').click(); // the rival's submit
  eq(spoken.length, 0, 'decode (heard): the rival submit answers in canonical clips too — never the device voice');
  ok(chips.find((b) => b.dataset.role === 'rival').classList.contains('wq-chip-locked'),
    'decode (heard): the rival submit spends the rival — the locked face, its hearing intact');
  eq(doc.getElementById('celebrate-banner').hidden, true,
    'decode (heard): the rival submit completes nothing');
  chips.find((b) => b.dataset.role === 'target').click();
  doc.getElementById('wq-submit').click();
  eq(doc.getElementById('celebrate-banner').hidden, false,
    'decode (heard): the target submit still completes after wrong taps');
  ok(!spoken.some((t) => t.includes('Kite')),
    'decode (heard): the completion never mentions the rival — its moment was the submit');
  eq(doc.getElementById('cheer').textContent, '',
    'decode (heard): the completion carries no prose at all');
  ok(dom.window.ReadingQuest.statText().includes('First-submit completions: 1'),
    'decode (heard): the completion counts as first-submit — the state was untouched');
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
  eq(doc.getElementById('pic-zone').hidden, true, 'decode-naked: the card\u2019s picture is put away — the bare word means bare');
  ok(fs.readFileSync(path.join(__dirname, 'reading-naked.js'), 'utf8').includes("$('pic-zone').hidden = true"), 'decode-naked: the naked start itself hides the card\u2019s picture, so a word dealt after a normal encounter cannot inherit it');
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
Promise.all(pending).then(() => {
  console.log(`reading-decode: ${checks} checks passed`);
}, (err) => { console.error(err); process.exit(1); });
