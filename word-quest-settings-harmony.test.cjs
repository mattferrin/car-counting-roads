'use strict';
/* Parental Settings harmonization pins (index.html +
 * word-quest-settings.js + counting-worlds.css +
 * mathachoo-harmony.css): the flag-on layer's colours are the
 * app's harmony tokens in both worlds, the sync bridge's final
 * form, Words' default-OFF state, and the EXPERIMENTAL tag —
 * split from word-quest-settings.test.cjs at the size cap; the
 * store/panel behaviour pins live there.
 * Run: NODE_PATH=<jsdom> node word-quest-settings-harmony.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
/* Objects returned by the page live in the jsdom realm; the JSON
 * round-trip brings them into this realm for deep comparison. */
const deep = (a, b, m) => {
  assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m); checks++;
};
const ok = (v, m) => { assert.ok(v, m); checks++; };

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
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

(async () => {
/* ---- Words defaults OFF on a fresh flag-on session ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG });
  const doc = dom.window.document;
  const words = card(doc, 'words');
  const numbers = card(doc, 'numbers');
  eq(words.querySelector('[data-cat-toggle]').checked, false,
    'fresh session: the Words master starts OFF (a parent turns it on)');
  eq(words.querySelector('[data-cat-state]').textContent, 'Off',
    'fresh session: the Words state reads Off');
  eq(words.querySelector('[data-cat-body]').hidden, true,
    'fresh session: the Words body is curtained');
  eq(words.querySelector('[data-cat-off]').hidden, false,
    'fresh session: the Words off line shows (hidden in play, progress kept)');
  eq(numbers.querySelector('[data-cat-toggle]').checked, true,
    'fresh session: Numbers starts on — Solve presents as numbers only');
  eq(solveDesc(doc).textContent, SOLVE_NUMBERS,
    'fresh session: the Solve description is the numbers-only line');
  words.querySelector('[data-cat-toggle]').click();
  eq(words.querySelector('[data-cat-toggle]').checked, true,
    'deliberate turn-on: the Words master flips on');
  eq(solveDesc(doc).textContent, SOLVE_MIXED,
    'deliberate turn-on: the description becomes the mixed line at once');
  dom.window.close();
}

/* ---- the EXPERIMENTAL tag: Words header only ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG, seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const tag = card(doc, 'words').querySelector('[data-exp-tag]');
  ok(tag && tag.classList.contains('wq-exp-tag'),
    'tag: the Words header carries the shared EXPERIMENTAL tag');
  eq(tag.textContent, 'Experimental', 'tag: its text is Experimental');
  eq(card(doc, 'numbers').querySelector('[data-exp-tag]'), null,
    'tag: the Numbers header carries none');
  eq(doc.querySelectorAll('[data-exp-tag]').length, 1,
    'tag: exactly one in the whole panel');
  dom.window.close();
  const page = read('word-quest.html');
  ok(!page.includes('wq-exp-tag'),
    'tag: never inside the child exercise surface (word-quest.html)');
}

/* ---- the sync bridge: switch leads, then icon, then label ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG, seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  for (const cat of ['numbers', 'words']) {
    const kids = [...card(doc, cat)
      .querySelector('.parent-sync-bridge').children];
    ok(kids[0].matches('input.parent-switch-sm'),
      `bridge (${cat}): the small switch leads the pill`);
    ok(kids[1].classList.contains('parent-sync-icon'),
      `bridge (${cat}): the link icon follows the switch`);
    ok(kids[2].classList.contains('parent-sync-label'),
      `bridge (${cat}): the label closes the pill`);
  }
  dom.window.close();
}

/* ---- harmonization: settings colours are harmony tokens ---- */
{
  const css = read('counting-worlds.css');
  const browns = ['#fdf0d5', '#f0ebe0', '#d9d2bf', '#e3ddcf', '#EAE6DA',
    '#7a6a4f', '#fff8ec', '#e6a756', '#9a4a00'];
  for (const hex of browns) {
    ok(!css.includes(hex),
      `harmony: no hard-coded brown/tan survives (${hex})`);
  }
  const rule = (sel) => {
    const i = css.indexOf(sel);
    return i < 0 ? '' : css.slice(i, css.indexOf('}', i));
  };
  ok(rule('.parent-settings-header-band').includes('background:var(--mh-tint)'),
    'harmony: the panel header band is the tint token');
  ok(rule('.parent-cat-head{').includes('background:var(--mh-tint)'),
    'harmony: the category header band is the tint token');
  ok(rule('.parent-cat-cards').includes('background:transparent'),
    'harmony: the cards tray is removed — cards sit on the panel paper');
  ok(rule('.parent-cat-card{').includes('border:2px solid var(--mh-line)'),
    'harmony: the category card edge is the line token');
  ok(rule('.parent-op-section{').includes('background:var(--mh-op-tint)')
    && rule('.parent-op-section{').includes('border:1px solid var(--mh-line)'),
    'harmony: op sections are the op-tint + line tokens');
  ok(rule('.parent-wq-sub').includes('color:var(--mh-muted)'),
    'harmony: the operation sub-label is the muted token (brown gone)');
  ok(rule('.parent-switch-input{appearance:none')
    .includes('background:var(--mh-track)'),
    'harmony: the switch OFF track is the track token');
  ok(rule('.parent-switch-input:checked').includes('background:var(--mh-action)'),
    'harmony: the switch ON state is the world action token');
  ok(!css.includes('.parent-switch-input:checked{background:#'),
    'harmony: no per-theme switch override remains — the token carries it');
  ok(rule('.parent-sync-bridge{').includes('background:var(--mh-paper)')
    && rule('.parent-sync-bridge{').includes('border:1.5px solid var(--mh-line)'),
    'harmony: the bridge face/edge are paper + line tokens');
  ok(rule('.parent-sync-bridge:has(input:checked){')
    .includes('border-color:var(--mh-control-line)'),
    'harmony: the engaged bridge takes the control line token');
  ok(rule('.parent-resolution{').includes('background:var(--mh-reward-paper)')
    && rule('.parent-resolution{').includes('border:1px solid var(--mh-reward-edge)'),
    'harmony: the resolution card uses the warm-attention tokens');
  ok(rule('.parent-range-examples').includes('background:#fff'),
    'harmony: the examples pill is a solid white readout');
  const harmony = read('mathachoo-harmony.css');
  ok(harmony.includes('.wq-exp-tag{')
    && harmony.includes('background:var(--mh-reward-paper)')
    && harmony.includes('color:var(--mh-reward-ink)'),
    'harmony: the EXPERIMENTAL tag is one token-bound component');
  ok(harmony.includes('border-color:var(--pc-rim)')
    && !harmony.includes('#A7B7BE'),
    'harmony: the slider track border is the rim token');
  eq(harmony.split('--mh-reward-paper: #FFF5DC').length - 1, 2,
    'harmony: the warm-attention tokens are defined in BOTH scopes ' +
    '(quest and gate/games) — the tag and resolution card resolve them');
}

  console.log(`word-quest-settings-harmony: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
