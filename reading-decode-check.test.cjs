'use strict';
/* Word Solve DECODING — the selected-picture check (Matt,
 * 2026-12-31): when a picture stands as the preview, a small
 * FLAT check mark stands centred under its card, so the
 * standing choice is unmistakable — above all when a spent
 * picture is tapped to HEAR its word, which must never blur
 * which picture is really chosen. The mark is a status mark,
 * never a control: the registry check's flat twin
 * (#lt-controls-check-flat) in the board's neutral control
 * line — never the confirm green (green's only claims are
 * "press me to go" and "that was right", and a preview has
 * earned neither) — in a shallow slot reserved under EVERY
 * chip in every state, so nothing ever moves when it paints.
 * It derives from the standing-preview state alone (the ✓'s
 * discipline): one derivation paints the dashed outline and
 * the mark together, so they can never disagree; the submit
 * door's state changes (pins 6–7) settle it — softened,
 * never removed, per Matt's check-stays principle
 * (2027-01-01) — with no chip tap involved. Measured
 * geometry and computed colour
 * are drive-pinned at 390px (jsdom has no layout); this
 * suite pins the DOM, the derivation and the dress.
 * Split from reading-decode.test.cjs at the size cap.
 * Run: NODE_PATH=<jsdom> node reading-decode-check.test.cjs */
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
  'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-guide.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'reading-alpha.js', 'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'reading-submit.js', 'solve-stage.js', 'word-stage.js', 'word-equation.js', 'word-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));

function bootDecode() {
  const dom = new JSDOM(html, {
    url: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode',
    runScripts: 'dangerously' });
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function chips(doc) { return [...doc.querySelectorAll('.wq-chip')]; }
function byRole(doc, role) { return chips(doc).find((b) => b.dataset.role === role); }
function marks(doc) { return [...doc.querySelectorAll('.wq-chip-mark')]; }
function markUnder(doc, chip) {
  const slot = chip.parentElement &&
    chip.parentElement.querySelector('.wq-chip-mark-slot');
  return slot ? slot.querySelector('.wq-chip-mark') : null;
}

/* Pins 1–2: the deal reserves a slot under every chip and
 * paints nothing; a tap paints exactly one mark, under the
 * tapped chip, in the same render as its dashed outline —
 * and the mark is no kind of button. */
{
  const dom = bootDecode();
  const doc = dom.window.document;
  eq(doc.querySelectorAll('.wq-chip-mark-slot').length, 3,
    'check pin 1: dealing renders a marker slot under every choice chip');
  for (const chip of chips(doc)) {
    const slot = chip.parentElement &&
      chip.parentElement.querySelector('.wq-chip-mark-slot');
    ok(slot, 'check pin 1: every chip stands over its own slot');
    eq(chip.nextElementSibling, slot,
      'check pin 1: the slot sits directly under its chip');
    eq(slot.getAttribute('aria-hidden'), 'true',
      'check pin 1: the slot is decorative paint, hidden from AT');
  }
  eq(marks(doc).length, 0, 'check pin 1: no marker is painted at the deal');
  const other = byRole(doc, 'other');
  other.click();
  eq(marks(doc).length, 1,
    'check pin 2: tapping a picture paints exactly one marker in the document');
  const mark = marks(doc)[0];
  eq(markUnder(doc, other), mark,
    'check pin 2: the marker stands under the tapped picture');
  ok(other.classList.contains('wq-chip-preview'),
    'check pin 2: the marker and the dashed outline paint in the same render');
  eq(mark.tagName.toLowerCase(), 'svg',
    'check pin 2: the marker is an SVG, not a button element');
  eq(mark.closest('button'), null,
    'check pin 2: the marker is not inside any button — it is not a control');
  ok(!mark.hasAttribute('role') && !mark.hasAttribute('tabindex'),
    'check pin 2: the marker carries no role and is not focusable');
  eq(mark.getAttribute('aria-hidden'), 'true',
    'check pin 2: the marker is aria-hidden pure paint');
  dom.window.close();
}

/* Pins 3–5: the mark moves with the preview, stays on a
 * re-tap, and dresses the rival exactly like any preview. */
{
  const dom = bootDecode();
  const doc = dom.window.document;
  const other = byRole(doc, 'other');
  const target = byRole(doc, 'target');
  const rival = byRole(doc, 'rival');
  other.click();
  target.click();
  eq(marks(doc).length, 1, 'check pin 3: a swap still leaves exactly one marker');
  eq(markUnder(doc, target), marks(doc)[0],
    'check pin 3: the marker moved under the newly tapped picture');
  eq(markUnder(doc, other), null,
    'check pin 3: the first picture keeps no marker');
  ok(!other.classList.contains('wq-chip-preview'),
    'check pin 3: the first picture keeps no outline either — one derivation');
  target.click();
  eq(marks(doc).length, 1, 'check pin 4: a re-tap paints no second marker');
  eq(markUnder(doc, target), marks(doc)[0],
    'check pin 4: the marker stays under the re-tapped picture');
  rival.click();
  eq(markUnder(doc, rival), marks(doc)[0],
    'check pin 5: the rival preview wears the marker identically — correctness-blind');
  dom.window.close();
}

/* Pin 6 (RE-PINNED on purpose, 2027-01-01 — Matt's
 * check-stays principle supersedes the removal this pin
 * used to assert): a wrong submit SETTLES the pick's
 * mark instead of consuming it — the softened check
 * stays under the spent picture through the settled
 * state (a state change through the submit door, no
 * chip tap); afterwards the standing choice wears the
 * LIVE mark beside it, and hearing the spent picture —
 * which still speaks — moves neither: the spent pick
 * keeps its settled mark, the true choice keeps its own. */
{
  const dom = bootDecode();
  const doc = dom.window.document;
  const other = byRole(doc, 'other');
  const target = byRole(doc, 'target');
  other.click();
  eq(marks(doc).length, 1, 'check pin 6: the preview stands marked before the submit');
  doc.getElementById('wq-submit').click();
  ok(other.classList.contains('wq-chip-locked'),
    'check pin 6: the wrong submit spends the picture (the locked face)');
  eq(marks(doc).length, 1,
    'check pin 6: the mark STAYS through the submit — the check-stays principle');
  eq(markUnder(doc, other), marks(doc)[0],
    'check pin 6: the settled mark stands under the submitted pick');
  ok(marks(doc)[0].classList.contains('wq-chip-mark-settled'),
    'check pin 6: the kept mark wears its settled, softened form');
  ok(!other.classList.contains('wq-chip-preview'),
    'check pin 6: the outline still clears — only the check stays');
  target.click();
  eq(marks(doc).length, 2,
    'check pin 6: a new preview adds its LIVE mark beside the settled one');
  eq(markUnder(doc, target).classList.contains('wq-chip-mark-settled'), false,
    'check pin 6: the standing preview wears the live form');
  eq(markUnder(doc, other), marks(doc).find((m) =>
    m.classList.contains('wq-chip-mark-settled')),
    'check pin 6: the spent pick keeps its settled mark under the new preview');
  other.click(); // the spent picture: hears its word, nothing more
  eq(marks(doc).length, 2,
    'check pin 6: hearing a spent picture paints no new marker');
  eq(markUnder(doc, target).classList.contains('wq-chip-mark-settled'), false,
    'check pin 6: the live mark never leaves the true choice for a spent hearing');
  ok(markUnder(doc, other).classList.contains('wq-chip-mark-settled'),
    'check pin 6: the spent picture keeps its settled mark while it speaks');
  dom.window.close();
}

/* Pin 7 (RE-PINNED on purpose, 2027-01-01 — the same
 * principle): a correct submit settles the pick's mark
 * in the very render where the chosen picture takes its
 * correct presentation. The two DO stand together now,
 * told apart by their forms: the green ring is the
 * verdict, the softened check is the record of the pick
 * that earned it — the check stays. */
{
  const dom = bootDecode();
  const doc = dom.window.document;
  const target = byRole(doc, 'target');
  target.click();
  eq(marks(doc).length, 1, 'check pin 7: the target preview stands marked');
  doc.getElementById('wq-submit').click();
  ok(target.classList.contains('wq-chip-correct'),
    'check pin 7: the submit lands the correct presentation');
  eq(marks(doc).length, 1,
    'check pin 7: the mark STAYS in the same render — the check-stays principle');
  eq(markUnder(doc, target), marks(doc)[0],
    'check pin 7: the settled mark stands under the correct pick');
  ok(marks(doc)[0].classList.contains('wq-chip-mark-settled'),
    'check pin 7: the kept mark wears its settled, softened form — not a second live signal');
  dom.window.close();
}

/* Pin 8 (dress, source half): the mark wears the dashed
 * outline's own colour — the neutral control line — and
 * none of a button's dress: no border, no shadow, no
 * animation, never the confirm green. (Computed colour
 * equality is drive-pinned at 390px.) */
{
  const css = fs.readFileSync(path.join(__dirname, 'word-quest.css'), 'utf8');
  const markRule = /\.wq-chip-mark \{([^}]*)\}/.exec(css);
  ok(markRule, 'check pin 8: the marker has its own rule');
  ok(markRule[1].includes('color: var(--mh-control-line)'),
    'check pin 8: the marker wears the neutral control line');
  ok(css.includes('.wq-chip.wq-chip-preview { outline: 3px dashed var(--mh-control-line)'),
    'check pin 8: the dashed outline wears the same control line — one statement');
  for (const banned of ['box-shadow', 'border', 'animation', 'background', '#17643F', '#1c7a38']) {
    ok(!markRule[1].includes(banned),
      'check pin 8: the marker rule carries no ' + banned + ' — flat status paint only');
  }
  const slotRule = /\.wq-chip-mark-slot \{([^}]*)\}/.exec(css);
  ok(slotRule && /height: \d+px/.test(slotRule[1]),
    'check pin 8: the slot is a fixed-height seat — reserved in every state');
  ok(slotRule && !slotRule[1].includes('animation'),
    'check pin 8: the slot never animates — the pulse is the armed button\u2019s alone');
  ok(markRule[1].includes('width: 26px') && markRule[1].includes('height: 26px'),
    'check pin 8: the mark is 26px — visibly smaller than the \u2713 button\u2019s 40px icon');
  const settledRule = /\.wq-chip-mark\.wq-chip-mark-settled \{([^}]*)\}/.exec(css);
  ok(settledRule, 'check pin 8: the settled form has its own rule');
  ok(settledRule && /opacity: \.45/.test(settledRule[1]),
    'check pin 8: the settled form softens by opacity — the greyed, quieter dress');
  ok(settledRule && !settledRule[1].includes('color') &&
     !settledRule[1].includes('width') && !settledRule[1].includes('animation'),
    'check pin 8: the settled form changes nothing else — same mark, same seat, quieter');
}

/* Pin 9 (structure half): the chip itself is never touched
 * by the marker — the slot is the chip's sibling, the chip
 * element and its box are the same before and after a
 * preview, and the slot count never changes. (Measured
 * geometry is drive-pinned at 390px.) */
{
  const dom = bootDecode();
  const doc = dom.window.document;
  const target = byRole(doc, 'target');
  const before = target.className;
  target.click();
  eq(target.className, before + ' wq-chip-preview',
    'check pin 9: a preview adds only the outline class to the chip itself');
  ok(!target.querySelector('.wq-chip-mark-slot'),
    'check pin 9: the slot is never inside the chip — the chip\u2019s own box is untouched');
  eq(doc.querySelectorAll('.wq-chip-mark-slot').length, 3,
    'check pin 9: the slots stand in every state, preview or not');
  dom.window.close();
}

/* Pin 10: the mark derives from state, not taps — one
 * derivation (paintPreview) reads the encounter's preview
 * and is what every render of the choice row runs; the
 * creation site is single. (Behaviourally: pins 6–7 settle
 * and move it through the submit door, with no chip tap.) */
{
  const src = fs.readFileSync(path.join(__dirname, 'reading-decode.js'), 'utf8');
  eq(src.split("setAttribute('href', '#lt-controls-check-flat')").length - 1, 1,
    'check pin 10: the marker is created at exactly one site');
  const paint = /function paintPreview\(\) \{([\s\S]*?)\n\}/.exec(src);
  ok(paint, 'check pin 10: one derivation paints the preview');
  ok(paint[1].includes('S.cur()') && paint[1].includes('preview'),
    'check pin 10: the derivation reads the encounter\u2019s standing preview');
  ok(paint[1].includes('wq-chip-preview') && paint[1].includes('wq-chip-mark'),
    'check pin 10: outline and marker are the one derivation\u2019s two paints');
  ok(paint[1].includes('wq-chip-mark-settled') && paint[1].includes('excluded'),
    'check pin 10: the same derivation paints the settled form from the spent record — one source for both forms');
  const tap = /function onDecodePreview\(btn, item\) \{([\s\S]*?)\n\}/.exec(src);
  ok(tap && tap[1].includes('paintPreview()') &&
     !tap[1].includes('wq-chip-mark'),
    'check pin 10: the tap sets the state and calls the derivation — it paints no marker itself');
  const clear = /function clearDecodePreview\(\) \{([\s\S]*?)\n\}/.exec(src);
  ok(clear && clear[1].includes('paintPreview()'),
    'check pin 10: the preview\u2019s removal re-runs the same derivation');
}

/* Pin 11: the mark is the registry check — the flat twin
 * symbol in the controls sprite, the silhouette's own path
 * in currentColor, no gradient dress — and no text
 * checkmark ever appears on the board. */
{
  const dom = bootDecode();
  const doc = dom.window.document;
  byRole(doc, 'target').click();
  const use = marks(doc)[0].querySelector('use');
  eq(use.getAttribute('href'), '#lt-controls-check-flat',
    'check pin 11: the marker is an SVG use of the flat registry check');
  ok(!doc.getElementById('decode-choices').textContent.includes('\u2713'),
    'check pin 11: no text checkmark character appears on the decode board');
  dom.window.close();
  const flat = fs.readFileSync(
    path.join(__dirname, 'art/little-treasures/controls/check-flat.svg'), 'utf8');
  const dressed = fs.readFileSync(
    path.join(__dirname, 'art/little-treasures/controls/check.svg'), 'utf8');
  const silhouette = /d="(M9 34[^"]*)"/.exec(dressed)[1];
  ok(flat.includes('d="' + silhouette + '"'),
    'check pin 11: the flat twin carries the check\u2019s own silhouette path');
  ok(flat.includes('fill="currentColor"'),
    'check pin 11: the flat twin is a plain currentColor path, like the registry cross');
  ok(!flat.includes('linearGradient') && !flat.includes('#57d2c1'),
    'check pin 11: the flat twin wears none of the button\u2019s teal dress');
  const sprite = fs.readFileSync(
    path.join(__dirname, 'little-treasures-controls.js'), 'utf8');
  ok(sprite.includes('<symbol id=\\"lt-controls-check-flat\\"'),
    'check pin 11: the controls sprite carries the flat twin symbol');
}

/* ---- stage 4's live pair (Matt, 2027-01-01) ----
 * The guided steps' key↔letter pair: at the deal, the
 * guide's current letter wears the pair ring in the word
 * AND its key wears the pair ring on the board — one pair,
 * visible before any tap. A guided tap pulses BOTH ends
 * in the tap's own frame (the classes stand when the
 * click returns, rendered from the pulse the guide seated
 * before its renders). The standing pair follows the
 * guide's letter: through the gap it still names the
 * tapped letter; the next letter pairs when its
 * instruction issues. No other decode stage pairs. */
{
  const dom = new JSDOM(html, {
    url: 'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-stage4',
    runScripts: 'dangerously', pretendToBeVisual: true });
  for (const src of scripts) dom.window.eval(src);
  const doc = dom.window.document;
  const key = (g) => doc.querySelector(`[data-letter="${g}"]`);
  const slots = () => [...doc.querySelectorAll('#word-equation > span')];
  ok(slots()[0].classList.contains('wq-pair'),
    'pair pin 1: at the deal the lit letter wears the pair ring');
  ok(key('c').classList.contains('wq-key-pair'),
    'pair pin 1: at the deal the current letter\u2019s key wears the pair ring');
  ok(!key('a').classList.contains('wq-key-pair') &&
     !slots()[1].classList.contains('wq-pair'),
    'pair pin 1: exactly one pair stands — the next letter is not paired yet');
  key('c').click();
  ok(slots()[0].classList.contains('wq-pair-pulse'),
    'pair pin 2: the tap pulses the word letter in the tap\u2019s own frame');
  ok(key('c').classList.contains('wq-pair-pulse'),
    'pair pin 2: the same tap pulses the key in the same frame — one event, both ends');
  ok(key('c').classList.contains('wq-key-pair') &&
     !slots()[1].classList.contains('wq-pair'),
    'pair pin 3: through the gap the pair still names the tapped letter — it moves when the next instruction issues, not before');
  dom.window.close();
}
{
  const dom = bootDecode();
  const doc = dom.window.document;
  eq(doc.querySelectorAll('.wq-key-pair').length, 0,
    'pair pin 4: a stage-2 decode board pairs no key — the pairing is the guide\u2019s alone');
  eq(doc.querySelectorAll('.wq-pair').length, 0,
    'pair pin 4: and no letter wears the pair ring outside stage 4');
  dom.window.close();
}
/* The pair's dress, at the sheet: one token (the world's
 * action colour) on both ends, one keyframes, and the
 * counted-object grow fitted per end. */
{
  const css = fs.readFileSync(path.join(__dirname, 'word-quest.css'), 'utf8');
  ok(css.includes('.equation .wq-lit.wq-pair') &&
     css.includes('0 0 0 3px var(--mh-action)'),
    'pair pin 5: the lit letter\u2019s pair ring is the world\u2019s action colour');
  ok(css.includes('.wq-key-small.wq-key-word.wq-key-pair') &&
     css.includes('border-color: var(--mh-action)'),
    'pair pin 5: the key wears the same token on its border seat — no fill, the face stays the live white');
  ok(css.includes('@keyframes wq-pair-pop') &&
     css.includes('scale(var(--wq-pair-grow, 1.4))') &&
     css.includes('.wq-key-small.wq-pair-pulse { --wq-pair-grow: 1.18; }'),
    'pair pin 6: one pulse keyframes, fitted measures — the letter at its established 1.4 pop, the key at 1.18');
}

console.log(`reading-decode-check: ${checks} checks passed`);
