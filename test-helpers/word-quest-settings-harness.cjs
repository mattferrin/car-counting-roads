'use strict';
/* The Word Solve settings suites' shared harness
 * (word-quest-settings.test.cjs + word-quest-settings-harmony.
 * test.cjs): boot the gate, seed the parent config — the Words
 * settings record rides inside it as its `wordQuest` section —
 * and read the panel's cards. One mechanism, both suites — the
 * pattern of test-helpers/power-lesson-drive.cjs. Assertions
 * stay in the suites (each counts its own checks); this module
 * only builds worlds and finds elements. */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const indexHtml = read('index.html');
const FILES = ['theme-switch.js', 'profiles.js',
  'quest-range.js', 'dual-range.js', 'parent-settings.js',
  'subject-badges.js', 'reading-words.js', 'counting-bank.js',
  'settings-ui-kit.js', 'theme-bundle-cars.js', 'theme-bundle-mermaids.js',
  'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js', 'counting-settings-ui.js',
  'settings-op-sections.js', 'shapes-settings-ui.js',
  'solve-session.js', 'parent-games.js', 'word-quest-settings.js'];

function boot(url, opts) {
  opts = opts || {};
  /* The stored config: the caller's seed, with the Words
   * record placed in its wordQuest section when one is given
   * (on the harness CONFIG when no config seed is given). */
  let stored = opts.seedConfig
    ? JSON.parse(JSON.stringify(opts.seedConfig)) : null;
  if (opts.seedSettings) {
    if (!stored) stored = JSON.parse(JSON.stringify(CONFIG));
    stored.wordQuest = JSON.parse(JSON.stringify(opts.seedSettings));
  }
  const dom = new JSDOM(indexHtml, {
    url, runScripts: 'dangerously',
    beforeParse(window) {
      if (stored) {
        window.localStorage.setItem('quest-config:/test/:default',
          JSON.stringify(stored));
        window.localStorage.setItem('quest-config:/:default',
          JSON.stringify(stored));
      }
    }
  });
  const w = dom.window;
  for (const f of FILES) {
    w.eval(read(f));
    /* A test may extend the registry's declared subjects
     * after solve-session.js loads: the settings surface must
     * pick the new subject up with no settings-side change. */
    if (f === 'solve-session.js' && opts.extendMeta) {
      const baseMeta = w.SolveSession.subjectMeta;
      w.SolveSession.subjectMeta = () => baseMeta().concat(opts.extendMeta);
    }
  }
  return dom;
}
const CONFIG = { version: 2, operations: { addition: true, cancellation: true },
  modes: { guided: true, free: true } };
const FULL_DEFAULTS = {
  minSounds: 3, maxSounds: 3,
  decoding: { minSounds: 3, maxSounds: 4 },
  categories: { arithmetic: true, counting: true, words: false, shapes: false },
  operations: { decoding: true, encoding: true },
  sync: { arithmetic: false, words: false, counting: false },
  numbersRanges: null,
  counting: { encoding: { lower: 0, upper: 10 },
    decoding: { lower: 0, upper: 10 } },
  countOperations: { encoding: false, decoding: false },
  shapesOperations: { 'find-shape': true, 'find-name': true },
  /* The presets' working bands ride the record (age-presets.js);
   * the clean defaults carry none — no band steers until a
   * preset writes one. */
  bands: null
};
/* A complete valid record with Words deliberately ON — the
 * parent's state the panel blocks exercise (Words defaults OFF
 * until a parent turns it on; that default is pinned
 * separately). */
const WORDS_ON_RECORD = JSON.parse(JSON.stringify(FULL_DEFAULTS));
WORDS_ON_RECORD.categories = { arithmetic: true, counting: true, words: true };
function block(doc) {
  return doc.querySelector('[data-word-quest-settings]');
}
function card(doc, cat) {
  return doc.querySelector(`[data-cat-card="${cat}"]`);
}
/* The one canonical Solve description: the Solve line in the
 * modes fieldset ("Games that are on"). */
function solveDesc(doc) {
  const rowEl = doc.querySelector('.parent-modes [data-game-row="solve"]');
  return rowEl ? rowEl.querySelector('small') : null;
}
/* The Solve description is derived from the registry (the
 * subjects whose masters are on, named and joined): the
 * number subjects together, all three subjects, Words alone. */
const SOLVE_MIXED = 'Arithmetic, Counting and Words, mixed in one game. ' +
  'Every tap helps reach the answer.';
const SOLVE_NUMBERS = 'Arithmetic and Counting, mixed in one game. ' +
  'Every tap helps reach the answer.';
const SOLVE_WORDS = 'Words in one game. Every tap helps reach the answer.';

module.exports = { boot, block, card, solveDesc, CONFIG, FULL_DEFAULTS,
  WORDS_ON_RECORD, SOLVE_MIXED, SOLVE_NUMBERS, SOLVE_WORDS, read };
