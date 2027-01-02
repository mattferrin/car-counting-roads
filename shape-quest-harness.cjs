'use strict';
/* Shape Solve suite harness — the ONE home for the page
 * boot the Shape Solve suites share: the page's HTML, its
 * script sources in load order, the wrap points in that
 * order, and the JSDOM every boot stands up. Split out of
 * shape-quest-hearing.test.cjs and
 * shape-quest-chant-voices.test.cjs when the hygiene gate
 * flagged their shared boot as a duplicate block — one
 * home, both suites require it (the quest-test-harness
 * pattern). What each suite COUNTS is its own: the
 * hearing suite wraps the Shapes door on top of this
 * boot, the chant suite wraps the shared transport. */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, 'shape-quest.html'), 'utf8');
const scripts = ['profiles.js', 'word-quest-settings.js', 'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js', 'counting-numbers.js', 'counting-bank.js',
  'reading-rotation.js', 'shapes-bank.js', 'shapes-session.js', 'shapes-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js', 'quest-celebration.js',
  'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', 'quest-progression.js',
  'power-of-ten.js', 'quest-pattern-entry.js', 'solve-pattern-host.js', 'shape-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'solve-session.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js', 'solve-submit-ledger.js', 'reading-submit.js',
  'solve-stage.js', 'answer-band.js', 'shape-stage.js', 'shape-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
const SHAPES_VOICES_IDX = 12; // shapes-voices.js, in the list's order (after the theme stack)
const COUNTING_VOICES_IDX = 39; // counting-voices.js, in the list's order (after the theme stack)

/* The one JSDOM every Shape Solve boot stands up. */
function bootDom(url) {
  return new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
}


/* The heard boot, shared by the suites that count speech at
 * the door (shape-quest-hearing and shape-quest-settled-check):
 * the page booted with the Shapes door wrapped at create — every
 * name, every prompt sentence, every submit name and every pop
 * recorded, in order, and every correct response counted — plus
 * the small drive helpers both suites use, wrongSubmit included.
 * The assertion counters stay each suite's own: the kit is built
 * over the suite's { eq, ok }, so every check lands on the
 * counting suite. (The boot itself — page, scripts, JSDOM — is
 * the harness above.) */
function makeHeardKit(A) {
  const eq = A.eq, ok = A.ok;
  function bootHeard(url) {
    const dom = bootDom(url);
    const heard = [];
    const sentences = [];
    const correct = [];
    let pops = 0;
    scripts.forEach((src, i) => {
      dom.window.eval(src);
      if (i === SHAPES_VOICES_IDX) {
        const create = dom.window.ShapesVoices.create;
        dom.window.ShapesVoices.create = function (deps) {
          const v = create(deps);
          const speakName = v.speakShapeName;
          v.speakShapeName = function (token, id, voice, done) {
            heard.push(id);
            return speakName(token, id, voice, done);
          };
          if (v.speakSubmitName) { const speakSubmit = v.speakSubmitName; // the wrong submit's narration entry: a name heard is a name heard
            v.speakSubmitName = function (token, id, voice, done) { heard.push(id); return speakSubmit(token, id, voice, done); }; }
          if (v.speakPromptSentence) {
            const speakSentence = v.speakPromptSentence;
            v.speakPromptSentence = function (token, kind, voice, done) {
              sentences.push(kind);
              return speakSentence(token, kind, voice, done);
            };
          }
          if (v.tapPop) {
            const pop = v.tapPop;
            v.tapPop = function () { pops++; return pop(); };
          }
          const speakCorrect = v.speakCorrectResponse;
          v.speakCorrectResponse = function (token, id, a, b, cbs) {
            correct.push(id);
            return speakCorrect(token, id, a, b, cbs);
          };
          return v;
        };
      }
    });
    return { dom, heard, sentences, correct, pops: () => pops };
  }
  function settle(ms) { return new Promise((r) => setTimeout(r, ms || 30)); }
  async function until(fn, label) {
    for (let i = 0; i < 200; i++) { if (fn()) return; await settle(); }
    throw new Error('timed out waiting: ' + label);
  }
  function choices(doc) { return [...doc.querySelectorAll('.sq-choice')]; }
  function chips(doc) { return [...doc.querySelectorAll('.sq-chip')]; }
  function stat(dom) { return dom.window.ShapeQuest.statText(); }
  function seat(doc) { return doc.getElementById('chant-replay'); }
  /* The wrong ✓ submit, both directions: the submitted item's name speaks exactly once (the
   * feedback), the item is spent — locked, never disabled — and the preview is consumed, hiding
   * the ✓. */
  async function wrongSubmit(rec, btn, label) {
    const doc = rec.dom.window.document;
    const before = rec.heard.length;
    doc.getElementById('sq-submit').click();
    await settle();
    eq(rec.heard.length, before + 1, label + ': the wrong submit speaks once');
    eq(rec.heard[rec.heard.length - 1], btn.dataset.shapeId,
      label + ': the wrong submit speaks the submitted name');
    ok(!btn.disabled && btn.classList.contains('locked'),
      label + ': the spent item is locked, never disabled');
    eq(doc.getElementById('submit-row').hidden, true,
      label + ': the wrong submit consumes the preview and hides the ✓');
    /* Check-stays, corrected (Matt, 2027-01-02): a wrong pick
     * keeps NO settled check — its spent face is its record.
     * The subdued check belongs to the correct answer alone,
     * after its submit (pinned in completes and in the
     * settled-check suite). */
    const marks = [...doc.querySelectorAll('.sq-settled-mark')];
    ok(!marks.some((m) => m.dataset.shapeId === btn.dataset.shapeId),
      label + ': the submitted wrong pick keeps no settled check');
    eq(marks.length, 0,
      label + ': no settled check stands after a wrong submit');
    eq(doc.getElementById('settled-row').hidden, true,
      label + ': the settled row stays hidden — never an empty shell');
  }
  return { bootHeard, settle, until, choices, chips, stat, seat, wrongSubmit };
}

module.exports = { html, scripts, SHAPES_VOICES_IDX,
  COUNTING_VOICES_IDX, bootDom, makeHeardKit };
