'use strict';
/* The game-list picker, booted whole — the ONE boot the
 * picker suites share (unified-solve.test.cjs,
 * solve-subtitle.test.cjs): games.html in jsdom with the
 * page's own scripts (profiles, the settings store, the
 * capability registry, the picker wiring), an optional
 * stored parent record, and the card/art/subtitle readers
 * both suites assert through. A suite that needs a
 * different seed shapes it through boot's opts, never a
 * second copy of this boot. */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('games.html');
const scripts = ['profiles.js', 'word-quest-settings.js',
  'solve-session.js', 'games.js'].map(read);

/* The stored WordQuest record for a set of categories: the
 * shape word-quest-settings.js writes, with both word and
 * counting operations on. */
const RECORD = (cats) => ({
  minSounds: 3, maxSounds: 3,
  decoding: { minSounds: 3, maxSounds: 4 },
  categories: cats,
  operations: { decoding: true, encoding: true },
  sync: { arithmetic: false, words: false, counting: false },
  numbersRanges: null,
  counting: { encoding: { lower: 0, upper: 10 },
    decoding: { lower: 0, upper: 10 } },
  countOperations: { encoding: true, decoding: true }
});

function boot(opts) {
  opts = opts || {};
  const dom = new JSDOM(html,
    { url: opts.url || 'https://mathachoo.com/test/games.html',
      runScripts: 'dangerously' });
  const w = dom.window;
  let stored = opts.storedConfig
    ? JSON.parse(JSON.stringify(opts.storedConfig)) : null;
  if (opts.cats) {
    if (!stored) stored = { version: 2 };
    stored.wordQuest = RECORD(opts.cats);
  }
  if (stored) {
    w.localStorage.setItem('quest-config:/test/:default',
      JSON.stringify(stored));
  }
  for (const src of scripts) w.eval(src);
  return dom;
}

const cards = (doc) => [...doc.querySelectorAll('article.choose-game')]
  .map((c) => c.dataset.card);
const glyphs = (doc) =>
  [...doc.querySelectorAll('.card-art-glyph')].map((t) => t.textContent);
const visibleCards = (doc) =>
  [...doc.querySelectorAll('article.choose-game')]
    .filter((c) => !c.hidden).map((c) => c.dataset.card);
const emptyState = (doc) => doc.querySelector('[data-empty-state]');
const shapeMarks = (doc) =>
  [...doc.querySelectorAll('.card-art-shape')].map((n) => n.dataset.shape);
const solveSubtitleEl = (doc) =>
  doc.querySelector('[data-card="solve"] [data-solve-subtitle]');

module.exports = { boot, cards, glyphs, visibleCards, emptyState,
  shapeMarks, solveSubtitleEl, html, RECORD };
