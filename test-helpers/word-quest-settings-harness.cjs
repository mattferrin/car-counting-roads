'use strict';
/* The Word Solve settings suites' shared harness
 * (word-quest-settings.test.cjs + word-quest-settings-harmony.
 * test.cjs): boot the gate with the flag on or off, seed the
 * parent config and the session settings record, and read the
 * panel's cards. One mechanism, both suites — the pattern of
 * test-helpers/power-lesson-drive.cjs. Assertions stay in the
 * suites (each counts its own checks); this module only builds
 * worlds and finds elements. */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const indexHtml = read('index.html');
const FILES = ['product-flags.js', 'theme-switch.js', 'profiles.js',
  'quest-range.js', 'dual-range.js', 'parent-settings.js',
  'subject-badges.js', 'reading-words.js',
  'word-quest-settings.js'];

function boot(url, opts) {
  opts = opts || {};
  const dom = new JSDOM(indexHtml, {
    url, runScripts: 'dangerously',
    beforeParse(window) {
      if (opts.seedConfig) {
        window.localStorage.setItem('quest-config:/test/:default',
          JSON.stringify(opts.seedConfig));
        window.localStorage.setItem('quest-config:/:default',
          JSON.stringify(opts.seedConfig));
      }
    }
  });
  const w = dom.window;
  if (opts.seedSettings) {
    w.sessionStorage.setItem('word-quest:settings',
      JSON.stringify(opts.seedSettings));
  }
  for (const f of FILES) {
    w.eval(read(f));
    if (f === 'product-flags.js' && opts.flagOn) {
      w.ProductFlags.wordQuest = true;
    }
  }
  return dom;
}
const CONFIG = { version: 2, operations: { addition: true, cancellation: true },
  modes: { guided: true, free: true } };
const FULL_DEFAULTS = {
  minSounds: 3, maxSounds: 3,
  decoding: { minSounds: 3, maxSounds: 4 },
  categories: { numbers: true, words: false },
  operations: { decoding: true, encoding: true },
  sync: { numbers: false, words: false },
  numbersRanges: null
};
/* A complete valid record with Words deliberately ON — the
 * parent's state the panel blocks exercise (Words defaults OFF
 * on a fresh session; that default is pinned separately). */
const WORDS_ON_RECORD = JSON.parse(JSON.stringify(FULL_DEFAULTS));
WORDS_ON_RECORD.categories = { numbers: true, words: true };
function block(doc) {
  return doc.querySelector('[data-word-quest-settings]');
}
function card(doc, cat) {
  return doc.querySelector(`[data-cat-card="${cat}"]`);
}
/* The one canonical Solve description: the Solve line in the
 * modes fieldset ("Games that are on"). */
function solveDesc(doc) {
  const input = doc.querySelector('.parent-modes [data-mode="guided"]');
  const label = input && input.closest('label');
  return label ? label.querySelector('small') : null;
}
const SOLVE_MIXED = 'Numbers and Words, mixed in one game. ' +
  'Every tap helps reach the answer.';
const SOLVE_NUMBERS = 'Every move helps solve the problem.';
const SOLVE_WORDS = 'Words in one game. Every tap helps reach the answer.';

module.exports = { boot, block, card, solveDesc, CONFIG, FULL_DEFAULTS,
  WORDS_ON_RECORD, SOLVE_MIXED, SOLVE_NUMBERS, SOLVE_WORDS, read };
