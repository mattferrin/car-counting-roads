'use strict';
/* Word Solve, integrated: migration, persistence, and Matt's
 * acceptance flow, driven end to end across the three pages
 * that share the parent configuration.
 *
 * The Words settings record used to live in session storage
 * behind the (now deleted) wordQuest product flag. It now rides
 * the parent configuration as its `wordQuest` section. These
 * boots pin:
 *  - migration: a saved config from before the section existed
 *    loads with its math state exactly as it was and gains no
 *    invented section; the store reads the Words defaults. A
 *    junk section falls back to the defaults and is replaced
 *    by the first good write, math untouched.
 *  - persistence: what a parent sets in Parental Settings is
 *    in the config afterwards, survives a full reload of every
 *    page, and cannot be clobbered by the config's other
 *    writer (parent-settings.js takes the section from storage
 *    at save time — pinned by saving a math change after a
 *    Words change in the same visit).
 *  - the flow: fresh load → Words card present (off,
 *    EXPERIMENTAL) → Words ON + Numbers OFF → the picker offers
 *    the one unified Solve only (no Explore: it supports Numbers
 *    only) → a word encounter plays → reload → the settings are
 *    exactly as set. And the inverse: Words off, Numbers on
 *    restores a numbers-only Solve + Explore picker.
 * The retired session key is never written by any page.
 * Run: NODE_PATH=<jsdom> node word-quest-integration.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => {
  assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m); checks++;
};
const ok = (v, m) => { assert.ok(v, m); checks++; };

const { FULL_DEFAULTS } =
  require('./test-helpers/word-quest-settings-harness.cjs');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const GATE_FILES = ['theme-switch.js', 'profiles.js', 'quest-range.js',
  'dual-range.js', 'parent-settings.js', 'subject-badges.js',
  'reading-words.js', 'settings-ui-kit.js', 'theme-vocab.js', 'counting-settings-ui.js',
  'settings-op-sections.js', 'shapes-settings-ui.js',
  'counting-bank.js', 'solve-session.js', 'parent-games.js',
  'word-quest-settings.js'];
const GAMES_FILES = ['profiles.js', 'word-quest-settings.js',
  'solve-session.js', 'games.js'];
const WORD_FILES = ['profiles.js', 'solve-session.js', 'word-quest-settings.js',
  'reading-words.js', 'reading-rotation.js', 'reading-session.js',
  'reading-glyph-centre.js',
  'solve-submit-ledger.js', 'arrow-render.js', 'reading-trace-geometry.js', 'reading-trace.js', 'reading-decode.js', 'reading-naked.js', 'reading-alpha.js',
  'reading-keyboard.js', 'solve-framing.js', 'reading-chant.js', 'word-arrival.js', 'reading-word-clips.js', 'reading-voice-warm.js', 'narration-hold.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'reading-submit.js', 'solve-stage.js', 'word-stage.js', 'word-equation.js', 'word-quest.js'];
const CONFIG_KEY = 'quest-config:/test/:default';
const SESSION_KEY = 'word-quest:settings';

function seed(dom, snap) {
  if (!snap) return;
  for (const k of Object.keys(snap)) {
    dom.window.localStorage.setItem(k, snap[k]);
  }
}
function snapshot(w) {
  const out = {};
  for (let i = 0; i < w.localStorage.length; i++) {
    const k = w.localStorage.key(i);
    out[k] = w.localStorage.getItem(k);
  }
  return out;
}
function bootGate(snap, url) {
  const dom = new JSDOM(read('index.html'),
    { url: url || 'https://mathachoo.com/test/index.html',
      runScripts: 'dangerously' });
  seed(dom, snap);
  for (const f of GATE_FILES) dom.window.eval(read(f));
  return dom;
}
function bootGames(snap, url) {
  const dom = new JSDOM(read('games.html'),
    { url: url || 'https://mathachoo.com/test/games.html',
      runScripts: 'dangerously' });
  seed(dom, snap);
  for (const f of GAMES_FILES) dom.window.eval(read(f));
  return dom;
}
function bootWord(snap, url) {
  const dom = new JSDOM(read('word-quest.html'),
    { url: url || 'https://mathachoo.com/test/word-quest.html',
      runScripts: 'dangerously', pretendToBeVisual: true });
  seed(dom, snap);
  for (const f of WORD_FILES) dom.window.eval(read(f));
  return dom;
}
const storedConfig = (w) => JSON.parse(w.localStorage.getItem(CONFIG_KEY));
const wordsCard = (doc) => doc.querySelector('[data-cat-card="words"]');
const numbersCard = (doc) => doc.querySelector('[data-cat-card="arithmetic"]');
const countingCard = (doc) => doc.querySelector('[data-cat-card="counting"]');
const pickerCards = (doc) => [...doc.querySelectorAll('article.choose-game')]
  .map((c) => c.dataset.card);

/* ---- migration: a pre-section config loads, math exact ---- */
{
  const QP = require('./profiles.js');
  const backing = {};
  const storage = {
    getItem: (k) => (k in backing ? backing[k] : null),
    setItem: (k, v) => { backing[k] = String(v); },
    removeItem: (k) => { delete backing[k]; }
  };
  const before = { version: 2,
    operations: { addition: true, cancellation: false },
    modes: { guided: true, free: false },
    independentAnswers: false, soundAllowed: false,
    theme: 'mermaids', range: { lower: 5, upper: 50 } };
  backing[CONFIG_KEY] = JSON.stringify(before);
  const loaded = QP.loadConfig('/test/index.html', storage);
  eq(loaded.config.wordQuest, undefined,
    'migration: no wordQuest section is invented on load');
  deep({ operations: loaded.config.operations, modes: loaded.config.modes,
    independentAnswers: loaded.config.independentAnswers,
    soundAllowed: loaded.config.soundAllowed, theme: loaded.config.theme,
    range: loaded.config.range }, {
    operations: before.operations, modes: before.modes,
    independentAnswers: false, soundAllowed: false,
    theme: 'mermaids', range: { lower: 5, upper: 50 } },
    'migration: the math state loads exactly as it was saved');
  QP.saveConfig('/test/index.html', 'default', loaded.config, storage);
  eq(JSON.parse(backing[CONFIG_KEY]).wordQuest, undefined,
    'migration: a plain re-save still carries no section');
  deep(JSON.parse(backing[CONFIG_KEY]).range, { lower: 5, upper: 50 },
    'migration: the re-saved math state is unchanged');
  /* The store reads the same config as the Words defaults. */
  const dom = bootGate({ [CONFIG_KEY]: backing[CONFIG_KEY] });
  deep(dom.window.WordQuestSettings.read(), FULL_DEFAULTS,
    'migration: the store reads the Words defaults for a pre-section config');
  eq(wordsCard(dom.window.document)
    .querySelector('[data-cat-toggle]').checked, false,
    'migration: the Words card stands off for a pre-section config');
  dom.window.close();
}

/* ---- migration: a junk section falls back, then is replaced ---- */
{
  const junk = { version: 2, range: { lower: 5, upper: 50 },
    wordQuest: { minSounds: 'many', categories: { words: 'yes' } } };
  const dom = bootGate({ [CONFIG_KEY]: JSON.stringify(junk) });
  const S = dom.window.WordQuestSettings;
  deep(S.read(), FULL_DEFAULTS,
    'junk section: the store falls back to the defaults');
  const next = JSON.parse(JSON.stringify(FULL_DEFAULTS));
  next.categories = { arithmetic: true, counting: true, words: true, shapes: false };
  eq(S.write(next), true, 'junk section: a good write lands');
  deep(storedConfig(dom.window).wordQuest, next,
    'junk section: the write replaced the section wholesale');
  deep(storedConfig(dom.window).range, { lower: 5, upper: 50 },
    'junk section: the math range is untouched by the Words write');
  dom.window.close();
}

/* ---- Matt's flow, end to end ---- */
let flowSnap;
{
  /* Fresh load: the Words card is there, off, EXPERIMENTAL. */
  const dom = bootGate(null);
  const doc = dom.window.document;
  const words = wordsCard(doc);
  ok(words, 'flow: the Words card is in Parental Settings on a fresh load');
  eq(words.querySelector('.wq-exp-tag').textContent, 'Experimental',
    'flow: the Words card carries the EXPERIMENTAL label');
  eq(words.querySelector('[data-cat-toggle]').checked, false,
    'flow: Words starts OFF');
  eq(numbersCard(doc).querySelector('[data-cat-toggle]').checked, true,
    'flow: Arithmetic starts on');
  eq(countingCard(doc).querySelector('[data-cat-toggle]').checked, true,
    'flow: Counting starts on');
  deep(dom.window.WordQuestSettings.read(), FULL_DEFAULTS,
    'flow: a fresh load reads the clean defaults');
  /* Turn Words ON and both number subjects OFF, by hand. */
  words.querySelector('[data-cat-toggle]').click();
  numbersCard(doc).querySelector('[data-cat-toggle]').click();
  countingCard(doc).querySelector('[data-cat-toggle]').click();
  const cfg = storedConfig(dom.window);
  deep(cfg.wordQuest.categories,
    { arithmetic: false, counting: false, words: true, shapes: false },
    'flow: the flips persisted into the config\u2019s wordQuest section');
  deep(cfg.operations, { addition: true, cancellation: true },
    'flow: the math operation selections are untouched by the flips');
  eq(dom.window.sessionStorage.getItem(SESSION_KEY), null,
    'flow: the retired session key is never written');
  flowSnap = snapshot(dom.window);
  dom.window.close();
}
{
  /* The picker offers the one unified Solve — and no Explore:
   * Explore supports Numbers only, and Numbers are off. */
  const dom = bootGames(flowSnap);
  const doc = dom.window.document;
  deep(pickerCards(doc), ['solve', 'free-play'],
    'flow: the picker carries the unified Solve card and Explore');
  eq(doc.querySelector('[data-card="solve"]').hidden, false,
    'flow: the one Solve card shows (Words on)');
  eq(doc.querySelector('[data-card="free-play"]').hidden, true,
    'flow: Explore is hidden — Numbers are off and it serves ' +
    'Numbers only (capability registry, solve-session.js)');
  eq(doc.querySelector('[data-card="word-quest"]'), null,
    'flow: there is no separate Word Solve card');
  eq(doc.querySelectorAll('.wq-exp-tag').length, 0,
    'flow: no EXPERIMENTAL tag anywhere on the picker');
  eq(dom.window.sessionStorage.getItem(SESSION_KEY), null,
    'flow: the picker writes no session record either');
  dom.window.close();
}
{
  /* A word encounter plays from an ordinary arrival. */
  const dom = bootWord(flowSnap);
  const doc = dom.window.document;
  eq(doc.getElementById('encounter').hidden, false,
    'flow: the first word encounter is up');
  ok(dom.window.ReadingQuest.chantText().includes('CAT'),
    'flow: the encounter is the bank\u2019s first word at the default span');
  dom.window.close();
}
{
  /* Reload: the settings are exactly as set. */
  const dom = bootGate(flowSnap);
  const doc = dom.window.document;
  eq(wordsCard(doc).querySelector('[data-cat-toggle]').checked, true,
    'reload: Words is still ON');
  eq(numbersCard(doc).querySelector('[data-cat-toggle]').checked, false,
    'reload: Arithmetic is still OFF');
  eq(countingCard(doc).querySelector('[data-cat-toggle]').checked, false,
    'reload: Counting is still OFF');
  eq(wordsCard(doc).querySelector('[data-wq-output="upper"]').textContent, '3',
    'reload: encoding still ends at 3 sounds');
  eq(wordsCard(doc).querySelector('[data-dec-output="upper"]').textContent, '4',
    'reload: decoding still ends at 4 sounds');
  deep(dom.window.WordQuestSettings.read().categories,
    { arithmetic: false, counting: false, words: true, shapes: false },
    'reload: the persisted categories are exactly as set');
  dom.window.close();
}

/* ---- the other writer cannot clobber the section ---- */
{
  const dom = bootGate(flowSnap);
  const doc = dom.window.document;
  /* A math save in the same visit (the Addition selection routes
   * through parent-settings' own update/save): */
  numbersCard(doc).querySelector('[data-operation="addition"]').click();
  const cfg = storedConfig(dom.window);
  eq(cfg.operations.addition, false,
    'clobber: the math save landed (Addition now off)');
  deep(cfg.wordQuest.categories,
    { arithmetic: false, counting: false, words: true, shapes: false },
    'clobber: the Words section survived the math save — ' +
    'parent-settings took it from storage, not its stale draft');
  dom.window.close();
}

/* ---- the inverse: Words off, Numbers on — Solve + Explore ---- */
{
  const dom = bootGate(flowSnap);
  const doc = dom.window.document;
  wordsCard(doc).querySelector('[data-cat-toggle]').click();
  numbersCard(doc).querySelector('[data-cat-toggle]').click();
  const snap = snapshot(dom.window);
  dom.window.close();
  const games = bootGames(snap);
  const gdoc = games.window.document;
  deep(pickerCards(gdoc), ['solve', 'free-play'],
    'inverse: the card set is the unified Solve and Explore');
  eq(gdoc.querySelector('[data-card="solve"]').hidden, false,
    'inverse: Solve shows (Numbers on)');
  eq(gdoc.querySelector('[data-card="free-play"]').hidden, false,
    'inverse: Explore shows (Numbers on)');
  eq(gdoc.querySelectorAll('.card-art-glyph').length, 2,
    'inverse: the Solve card art carries the numbers glyphs');
  games.window.close();
}

/* ---- both on: Solve presents every enabled operation ---- */
{
  const dom = bootGate(null);
  wordsCard(dom.window.document).querySelector('[data-cat-toggle]').click();
  const snap = snapshot(dom.window);
  dom.window.close();
  const games = bootGames(snap);
  const gdoc = games.window.document;
  deep(pickerCards(gdoc), ['solve', 'free-play'],
    'both on: one Solve card and Explore — never two Solve cards');
  eq(gdoc.querySelector('[data-card="solve"]').hidden, false,
    'both on: Solve shows');
  eq(gdoc.querySelector('[data-card="free-play"]').hidden, false,
    'both on: Explore shows (Numbers on)');
  eq(gdoc.querySelectorAll('.card-art-glyph').length, 2,
    'both on: the Solve card art mixes a digit and a letter ' +
    '(Counting adds no mark — no counting operation is on)');
  games.window.close();
}

console.log(`word-quest-integration: ${checks} checks passed`);
