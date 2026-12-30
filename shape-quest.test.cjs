'use strict';
/* Shape Solve (shape-quest.html): a first-class Solve page —
 * shapes as the subject of the shared machinery. Direction A
 * (find-shape): the name is shown and spoken, three shapes
 * stand as choices (target + true rival + one other,
 * introduced only). Direction B (find-name): the shape is
 * shown, three name chips speak on exploration taps and
 * commit on a second tap. A wrong pick speaks the picked
 * shape's name once and nothing else (the shared Count rule);
 * the correct answer takes the praise + chant sequence under
 * the tap-result lock, then the shared party. Pattern is the
 * shared session's strand, hosted as on every Solve page.
 * Run with NODE_PATH=<jsdom>. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const html = fs.readFileSync(path.join(__dirname, 'shape-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'shapes-bank.js', 'shapes-session.js', 'shapes-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'shape-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js',
  'solve-framing.js', 'solve-session.js', 'counting-voices.js', 'shape-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
const controllerSrc = scripts[scripts.length - 1];
const voicesSrc = scripts[7]; // shapes-voices.js, in the list's order

function boot(url) {
  const dom = new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  for (const src of scripts) dom.window.eval(src);
  return dom;
}
function settle() { return new Promise((r) => setTimeout(r, 30)); }
async function until(fn, label) {
  for (let i = 0; i < 200; i++) { if (fn()) return; await settle(); }
  throw new Error('timed out waiting: ' + label);
}
function choices(doc) {
  return [...doc.querySelectorAll('.sq-choice')];
}
function chips(doc) {
  return [...doc.querySelectorAll('.sq-chip')];
}

function contracts() {
  /* ---- static contracts ---- */
  {
    ok(!controllerSrc.includes('speechSynthesis') &&
       !voicesSrc.includes('speechSynthesis'),
      'no device voice anywhere: canonical clips or silence');
    ok(html.includes('quest-shared.css') && html.includes('mathachoo-harmony.css'),
      'the page wears the shared quest sheets and the harmony token system');
    ok(html.includes('solve-pattern-host.js') && html.includes('shape-quest-pattern.js'),
      'Pattern is the shared session strand, hosted — not a page fork');
    ok(html.includes('solve-framing.js'),
      'the arrival runs through the shared framing gate');
    ok(!html.includes('car-group') && !controllerSrc.includes('CountingCars'),
      'no car machinery on the shapes page: shapes are the content in every theme');
  }

  /* ---- state-link parsing ---- */
  {
    const dom = boot('https://mathachoo.com/test/shape-quest.html');
    const P = dom.window.ShapeQuest.parseScenario;
    eq(P('#v=1&kind=shapes&shape=star&dir=find-name', '/test/shape-quest.html').shape,
      'star', 'a well-formed link seeds its shape');
    eq(P('#v=1&kind=shapes&shape=star&dir=find-name', '/shape-quest.html'),
      null, 'state links are /test/ only');
    eq(P('#v=1&kind=shapes&shape=hexagon&dir=find-name', '/test/shape-quest.html'),
      null, 'hexagon is not a Stage 1 link');
    eq(P('#v=1&kind=shapes&shape=star&shape=star&dir=find-name', '/test/shape-quest.html'),
      null, 'a duplicated key is not a state link');
    eq(P('#v=1&kind=shapes&shape=star', '/test/shape-quest.html'),
      null, 'a link without a direction is not a state link');
    dom.window.close();
  }

}

async function main() {
  contracts();
  /* ---- Direction A, ordinary arrival: Circle first ---- */
  {
    const dom = boot('https://mathachoo.com/test/shape-quest.html');
    const doc = dom.window.document;
    await settle();
    eq(doc.getElementById('encounter').hidden, false,
      'the ordinary session opens on the exercise');
    eq(doc.getElementById('shape-prompt').textContent, 'Circle',
      'the first shape is Circle, and find-shape shows its name');
    eq(choices(doc).length, 3, 'three shape choices stand');
    ok(choices(doc).some((b) => b.dataset.shapeId === 'circle'),
      'the target is among the choices');
    ok(!choices(doc).some((b) => b.dataset.shapeId === 'oval'),
      'the rival Oval is absent before its introduction');
    /* Wrong pick: the Count rule — nothing completes, every
     * input stays live, no banner. */
    const wrong = choices(doc).find((b) => b.dataset.shapeId !== 'circle');
    wrong.click();
    await settle();
    eq(doc.getElementById('celebrate-banner').hidden, true,
      'a wrong pick earns no celebration');
    ok(choices(doc).every((b) => !b.disabled),
      'a wrong pick locks nothing: every choice stays live');
    eq(dom.window.ShapeQuest.statText().includes('Encounters completed: 0'), true,
      'a wrong pick completes nothing');
    /* Correct pick: praise + chant under the lock, then the
     * shared party; the chant is the zero chant. */
    choices(doc).find((b) => b.dataset.shapeId === 'circle').click();
    await settle(); await settle();
    eq(dom.window.ShapeQuest.chantText(),
      'Circle — zero sides, zero corners — circle!',
      'the correct answer runs the shape\u2019s chant');
    ok(dom.window.ShapeQuest.statText().includes('Encounters completed: 1'),
      'the completion counts as an exercise');
    await until(() => !doc.getElementById('celebrate-banner').hidden,
      'the party presents');
    eq(doc.getElementById('celebrate-banner').hidden, false,
      'the shared party presents after the praise chain settles (the commit contract)');
    dom.window.close();
  }

}

async function main2() {
  /* ---- Direction B via state link: Pentagon, find-name ---- */
  {
    const dom = boot('https://mathachoo.com/test/shape-quest.html' +
      '#v=1&kind=shapes&shape=pentagon&dir=find-name');
    const doc = dom.window.document;
    await settle();
    eq(doc.getElementById('display-zone').hidden, false,
      'find-name shows the shape itself');
    eq(doc.querySelectorAll('#display-art .sq-seg').length, 5,
      'the displayed pentagon carries five traceable sides');
    eq(chips(doc).length, 3, 'three name chips stand');
    ok(chips(doc).some((b) => b.dataset.shapeId === 'pentagon'),
      'the target name is among the chips');
    /* Exploration: a tap speaks and selects — it is never a
     * pick. */
    const other = chips(doc).find((b) => b.dataset.shapeId !== 'pentagon');
    other.click();
    await settle();
    eq(other.getAttribute('aria-pressed'), 'true',
      'an exploration tap selects the chip');
    eq(dom.window.ShapeQuest.statText().includes('Encounters completed: 0'), true,
      'an exploration tap answers nothing');
    /* A second tap on the selected chip commits it — wrong
     * here: it deselects and completes nothing. */
    other.click();
    await settle();
    eq(other.getAttribute('aria-pressed'), 'false',
      'a wrong commit deselects the chip');
    eq(dom.window.ShapeQuest.statText().includes('Encounters completed: 0'), true,
      'a wrong commit completes nothing');
    ok(chips(doc).every((b) => !b.disabled),
      'a wrong commit locks nothing');
    /* Select then commit the target. */
    const target = chips(doc).find((b) => b.dataset.shapeId === 'pentagon');
    target.click();
    await settle();
    target.click();
    await settle(); await settle();
    eq(dom.window.ShapeQuest.chantText(),
      'Pentagon — one, two, three, four, five sides — pentagon!',
      'the committed correct name runs the pentagon chant');
    ok(dom.window.ShapeQuest.statText().includes('Encounters completed: 1'),
      'the find-name completion counts as an exercise');
    dom.window.close();
  }

  /* ---- production arrival: the fragment seeds nothing ---- */
  {
    const dom = boot('https://mathachoo.com/shape-quest.html' +
      '#v=1&kind=shapes&shape=pentagon&dir=find-name');
    const doc = dom.window.document;
    await settle();
    eq(doc.getElementById('shape-prompt').textContent, 'Circle',
      'production plays the ordinary session from Circle');
    dom.window.close();
  }

  console.log(`shape-quest.test.cjs: ${checks} checks passed`);
}

(async () => { await main(); await main2(); })().catch((e) => { console.error(e); process.exit(1); });
