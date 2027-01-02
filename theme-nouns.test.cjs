'use strict';
/* Theme nouns in Parental Settings (Matt, 2026-12-29): the
 * settings copy that names the world's countable objects —
 * the counting pair's headers and its section note — must
 * read those nouns from the themes' own declaration
 * (theme-vocab.js) and follow the world toggle in the same
 * panel, live, in both directions. A hard-coded noun names
 * one world to every family in the other, and a noun read
 * once at build time goes stale the moment the toggle
 * below it moves. This suite pins: the vocabulary is the
 * only settings-side declaration of the nouns; no settings
 * copy source carries the counting pair's themed names as
 * literals; the rendered copy follows the stored world at
 * boot and the toggle after it.
 *
 * It also pins the notice token's theme scoping (same
 * report): --mh-notice-ink is one token whose value each
 * theme block of the harmony sheet declares from its own
 * palette — the fixed brown #79500B is gone from the token.
 * And (2026-12-30) the settings range box's fill: the
 * .parent-op-section interior paints the panel's theme tint
 * token, never the fixed operation tan.
 * Run: NODE_PATH=<jsdom> node theme-nouns.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

const { boot, card, CONFIG, FULL_DEFAULTS } =
  require('./test-helpers/word-quest-settings-harness.cjs');

/* ---- the vocabulary: one declaration, the themes' words ---- */
{
  const vocab = require('./theme-vocab.js');
  eq(vocab.forTheme('cars').things, 'cars', 'cars: the plural noun');
  eq(vocab.forTheme('cars').thingsTitle, 'Cars', 'cars: the title noun');
  eq(vocab.forTheme('mermaids').things, 'mermaids', 'mermaids: the plural noun');
  eq(vocab.forTheme('mermaids').thingsTitle, 'Mermaids', 'mermaids: the title noun');
  eq(vocab.forTheme('purple').things, '', 'an unknown world resolves to no world’s nouns when none is resolved (theme-consistency redesign: no silent default world)');
}

/* ---- no settings copy source hard-codes the pair's names ---- */
{
  const COPY_SOURCES = ['counting-settings-ui.js', 'word-quest-settings.js',
    'parent-games.js', 'parent-settings.js', 'settings-ui-kit.js'];
  for (const f of COPY_SOURCES) {
    const src = read(f);
    ok(!/(Cars|Mermaids) → Number/.test(src),
      f + ': no literal "<World> → Number" copy');
    ok(!/Number → (Cars|Mermaids)/.test(src),
      f + ': no literal "Number → <World>" copy');
    ok(!/counts the (cars|mermaids)/.test(src),
      f + ': no literal "counts the <things>" copy');
  }
  for (const page of ['index.html', 'games.html']) {
    const html = read(page);
    ok(html.indexOf('theme-vocab.js') !== -1 &&
      html.indexOf('theme-vocab.js') < html.indexOf('counting-settings-ui.js'),
      page + ': theme-vocab.js loads before counting-settings-ui.js');
  }
}

/* ---- the rendered copy follows the world, boot and toggle ---- */
function countNames(doc) {
  const names = [...doc.querySelectorAll(
    '[data-cat-card="counting"] .parent-op-name')].map((n) => n.textContent.trim());
  const note = doc.querySelector('[data-cat-card="counting"] .parent-wq-note');
  const off = doc.querySelector('[data-op-off="count-encoding"]');
  return { names, note: note && note.textContent, off: off && off.textContent };
}
function expectWorld(doc, title, things, m) {
  const got = countNames(doc);
  eq(got.names[0], title + ' → Number (encoding)', m + ': encoding header');
  eq(got.names[1], 'Number → ' + title + ' (decoding)', m + ': decoding header');
  eq(got.note, 'Numbers in this range take turns. The game counts the ' + things + '.',
    m + ': the section note');
  eq(got.off, title + ' → Number off — hidden in play. Progress kept.',
    m + ': the generated off line follows too');
}
{
  const rec = JSON.parse(JSON.stringify(FULL_DEFAULTS));
  const dom = boot('https://mathachoo.com/test/index.html',
    { seedConfig: { ...CONFIG, theme: 'mermaids' }, seedSettings: rec });
  const doc = dom.window.document;
  ok(card(doc, 'counting'), 'the Counting card renders');
  expectWorld(doc, 'Mermaids', 'mermaids', 'boot in the Mermaids world');
  /* The live follow: toggle the world in the panel itself —
   * the copy above must move in the same render, no reload. */
  doc.querySelector('.world-choice[data-theme="cars"]').click();
  expectWorld(doc, 'Cars', 'cars', 'after toggling to Cars');
  doc.querySelector('.world-choice[data-theme="mermaids"]').click();
  expectWorld(doc, 'Mermaids', 'mermaids', 'after toggling back to Mermaids');
  dom.window.close();
}
{
  const rec = JSON.parse(JSON.stringify(FULL_DEFAULTS));
  const dom = boot('https://mathachoo.com/test/index.html',
    { seedConfig: { ...CONFIG, theme: 'cars' }, seedSettings: rec });
  expectWorld(dom.window.document, 'Cars', 'cars', 'boot in the Cars world');
  dom.window.close();
}

/* ---- the notice token: one token, a value per theme ---- */
{
  const css = read('mathachoo-harmony.css');
  ok(!/--mh-notice-ink:\s*#79500B/.test(css),
    'the fixed brown is no longer the notice ink anywhere');
  const merBlock = css.match(
    /body\[data-theme="mermaids"\]:has\(> :is\(#gate,#games\)[^{]*\{[^}]*--mh-notice-ink:\s*(#[0-9A-Fa-f]{6})/);
  ok(merBlock, 'the Mermaids block declares its own notice ink');
  eq(merBlock[1].toUpperCase(), '#8B3E64',
    'the Mermaids notice ink is the berry world\u2019s own ink');
  const baseBlocks = [...css.matchAll(/--mh-notice-ink:\s*(#[0-9A-Fa-f]{6})/g)]
    .map((m) => m[1].toUpperCase());
  ok(baseBlocks.length >= 2 && baseBlocks.every((v) => v === '#855C00' || v === '#8B3E64'),
    'every notice-ink declaration is one of the two theme values');
  ok(/--mh-reward-ink:\s*#79500B/.test(css),
    'the EXPERIMENTAL tag keeps its own token (reward ink), untouched');
}

/* ---- the range-box fill: the panel's theme tint token ---- */
{
  const css = read('mathachoo-harmony.css');
  const worlds = read('counting-worlds.css');
  const rule = worlds.slice(worlds.indexOf('.parent-op-section{'),
    worlds.indexOf('}', worlds.indexOf('.parent-op-section{')));
  ok(rule.includes('background:var(--mh-tint)'),
    'range box: the op-section fill is the theme tint token');
  ok(!rule.includes('--mh-op-tint'),
    'range box: the fixed operation tan no longer paints it');
  ok(css.includes('--mh-tint: var(--mh-car-tint)') &&
    css.includes('--mh-car-tint: #E3EDF5'),
    'range box: the Cars tint is the Cars palette\u2019s own tint');
  const merBlock = css.match(
    /body\[data-theme="mermaids"\]:has\(> :is\(#gate,#games\)[^{]*\{[^}]*--mh-tint:\s*var\(--mh-mer-tint\)/);
  ok(merBlock, 'range box: the Mermaids block declares its own tint');
  ok(css.includes('--mh-mer-tint: #F4E5EC'),
    'range box: the Mermaids tint is the berry palette\u2019s own tint');
  eq((css.match(/--mh-op-tint:/g) || []).length, 1,
    'operation tint: still one fixed neutral declaration — the ' +
    'operation switch, medallions and badges keep their identity');
  ok(/--mh-reward-paper:\s*#FFF5DC/.test(css) &&
    !rule.includes('--mh-reward'),
    'range box: the EXPERIMENTAL tag\u2019s reward ground is a ' +
    'different fill and is untouched by this change');
}

console.log('theme-nouns: ' + checks + ' checks passed — settings copy ' +
  'reads the world\u2019s nouns from the theme vocabulary and follows ' +
  'the toggle live; the notice ink is theme-scoped.');
