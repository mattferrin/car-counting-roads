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
  'solve-session.js', 'counting-transport.js', 'counting-voices.js', 'solve-submit-ledger.js', 'reading-submit.js',
  'solve-stage.js', 'shape-stage.js', 'shape-quest.js']
  .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
const SHAPES_VOICES_IDX = 12; // shapes-voices.js, in the list's order (after the theme stack)
const COUNTING_VOICES_IDX = 38; // counting-voices.js, in the list's order (after the theme stack)

/* The one JSDOM every Shape Solve boot stands up. */
function bootDom(url) {
  return new JSDOM(html, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
}

module.exports = { html, scripts, SHAPES_VOICES_IDX,
  COUNTING_VOICES_IDX, bootDom };
