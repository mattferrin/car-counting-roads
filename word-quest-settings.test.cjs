'use strict';
/* Word Quest in Parental Settings (index.html + product-flags.js +
 * word-quest-settings.js): while the `wordQuest` flag is on, the
 * Operations area ("What they'll practise") gains categories —
 * Numbers (the existing Addition/Subtraction choices, untouched)
 * and Words, holding the game's block, "Sounds → Letters
 * (encoding)". The block's ONE control is the sound-count range
 * (how many sounds a word has — the app counts them), written
 * to the session settings record (session storage only) that
 * the reading page reads. The range is a two-ended slider on
 * the shared DualRange mechanism (dual-range.js) — the same
 * component the numbers range runs on: integer steps, latching,
 * the numbers slider's clamp semantics (no carry). The chant toggle and the starting-
 * stage control are gone: the chant always plays and new words
 * always start at the first sound, automatically. Flag off,
 * Parental Settings is exactly the panel as it ships today —
 * pinned here. The /test/ session override (#wordQuest=session)
 * is the flag's initializer and opens the panel; it is ignored
 * on every non-/test/ path.
 * Run: NODE_PATH=<jsdom> node word-quest-settings.test.cjs */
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
  'word-quest-settings.js'];

function boot(url, opts) {
  opts = opts || {};
  const dom = new JSDOM(indexHtml, {
    url, runScripts: 'dangerously',
    beforeParse(window) {
      if (opts.seedConfig) {
        // Both environments: a stored setup means no first-visit
        // auto-open, in whichever environment the boot lands.
        window.localStorage.setItem('quest-config:/test/:default',
          JSON.stringify(opts.seedConfig));
        window.localStorage.setItem('quest-config:/:default',
          JSON.stringify(opts.seedConfig));
      }
    }
  });
  const w = dom.window;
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
function block(doc) {
  return doc.querySelector('[data-word-quest-settings]');
}

/* ---- the store: validation, defaults, round-trip ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG });
  const S = dom.window.WordQuestSettings;
  deep(S.read(), { minSounds: 3, maxSounds: 3 },
    'no record: the clean defaults (3 to 3 sounds)');
  eq(S.validSettings(null), null, 'validator: non-object rejected');
  eq(S.validSettings({ minSounds: '3', maxSounds: 3 }), null,
    'validator: a non-number bound rejected');
  eq(S.validSettings({ minSounds: 2, maxSounds: 3 }), null,
    'validator: below the span floor rejected');
  eq(S.validSettings({ minSounds: 3, maxSounds: 6 }), null,
    'validator: above the span ceiling rejected');
  eq(S.validSettings({ minSounds: 4, maxSounds: 3 }), null,
    'validator: an inverted span rejected');
  eq(S.validSettings({ minSounds: 3.5, maxSounds: 4 }), null,
    'validator: a fractional sound count rejected');
  eq(S.validSettings({ chant: true, startStage: 1,
    words: ['cat', 'dog', 'sun'] }), null,
    'validator: the retired bank/stage shape is not this shape');
  deep(S.validSettings({ minSounds: 3, maxSounds: 5 }),
    { minSounds: 3, maxSounds: 5 }, 'validator: the full span passes');
  eq(S.write({ minSounds: 4, maxSounds: 5 }), true,
    'write: a sound record is stored');
  deep(S.read(), { minSounds: 4, maxSounds: 5 },
    'read: the stored record comes back validated');
  eq(S.write({ minSounds: 5, maxSounds: 4 }), false,
    'write: an unsound record is refused, nothing stored');
  deep(S.read(), { minSounds: 4, maxSounds: 5 },
    'read: the refused write left the record untouched');
  // A record left in the retired shape is ignored, cleanly.
  dom.window.sessionStorage.setItem('word-quest:settings',
    JSON.stringify({ chant: false, startStage: 3,
      words: ['cat', 'dog', 'pig'] }));
  deep(S.read(), { minSounds: 3, maxSounds: 3 },
    'read: a retired-shape record falls back to the defaults');
  dom.window.close();
}

/* ---- flag OFF: Parental Settings is exactly today's panel ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html',
    { seedConfig: CONFIG });
  const doc = dom.window.document;
  eq(block(doc), null, 'flag off: no Words block is added');
  eq(doc.querySelectorAll('.parent-wq-category').length, 0,
    'flag off: no category headings are added');
  const choices = doc.querySelectorAll('.parent-operations [data-operation]');
  eq(choices.length, 2, 'flag off: the two operation choices, as today');
  eq(doc.querySelector('.parent-settings').open, false,
    'flag off: the panel is not opened by this script');
  eq(dom.window.sessionStorage.getItem('word-quest:settings'), null,
    'flag off: nothing is written to any storage');
  dom.window.close();
}

/* ---- the session override is /test/-only ---- */
{
  const dom = boot('https://mathachoo.com/index.html#wordQuest=session',
    { seedConfig: CONFIG });
  eq(block(dom.window.document), null,
    'production path: #wordQuest=session is ignored');
  dom.window.close();
}

/* ---- session override on /test/: the Words category in place ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG });
  const doc = dom.window.document;
  const blk = block(doc);
  ok(blk, 'session on: the Words block is rendered');
  const fieldset = doc.querySelector('.parent-operations');
  ok(fieldset.contains(blk), 'session on: the block lives in Operations');
  const cats = [...fieldset.querySelectorAll('.parent-wq-category')]
    .map((n) => n.textContent);
  deep(cats, ['Numbers', 'Words'],
    'session on: Operations gains Numbers and Words categories');
  const grid = fieldset.querySelector('.parent-choice-grid');
  eq(grid.previousElementSibling.textContent, 'Numbers',
    'session on: Numbers heads the existing choices');
  ok(blk.querySelector('.parent-wq-title').textContent
      .includes('Sounds → Letters'),
    'session on: the block is Sounds → Letters');
  ok(blk.querySelector('.parent-wq-sub').textContent === '(encoding)',
    'session on: the parenthetical is exactly (encoding), quieter');
  ok(!blk.textContent.includes('decoding'),
    'session on: the block never claims the game is decoding, ' +
    'and no coming-later placeholder is shown');
  eq(doc.querySelector('.parent-settings').open, true,
    'session on: the state link opens the panel it shows');
  /* The slimmed block: the range is the ONLY control — the
   * same two-ended slider as the numbers range. */
  eq(blk.querySelectorAll('[data-wq-handle]').length, 2,
    'session on: the range is a two-ended slider (two thumbs)');
  eq(blk.querySelectorAll('input[type="radio"]').length, 0,
    'session on: no pick-list rows remain');
  eq(blk.querySelector('[data-wq-output="lower"]').textContent, '3',
    'session on: the span starts at 3 (the clean default)');
  eq(blk.querySelector('[data-wq-output="upper"]').textContent, '3',
    'session on: the span ends at 3 (the clean default)');
  deep([...blk.querySelectorAll('.range-tick')].map((t) => t.textContent),
    ['3', '4', '5'],
    'session on: the slider is bounded by the global span 3 to 5');
  eq(blk.querySelector('[data-wq-chant]'), null,
    'session on: no chant toggle — the chant always plays');
  eq(blk.querySelector('[data-wq-stage]'), null,
    'session on: no starting-stage control — the start is automatic');
  eq(blk.querySelector('[data-wq-word]'), null,
    'session on: no word bank — parents do not configure the words');
  dom.window.close();
}

/* ---- the one control works, in the session ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG });
  const doc = dom.window.document;
  const blk = block(doc);
  const stored = () => JSON.parse(
    dom.window.sessionStorage.getItem('word-quest:settings'));
  const lower = blk.querySelector('[data-wq-handle="lower"]');
  const upper = blk.querySelector('[data-wq-handle="upper"]');
  const key = (h, k) => h.dispatchEvent(new dom.window.KeyboardEvent(
    'keydown', { key: k, bubbles: true }));
  key(upper, 'ArrowRight');
  deep(stored(), { minSounds: 3, maxSounds: 4 },
    'controls: the upper thumb steps up by exactly 1');
  key(upper, 'ArrowRight');
  key(upper, 'ArrowRight');
  deep(stored(), { minSounds: 3, maxSounds: 5 },
    'controls: the upper thumb stops at the global max (5)');
  eq(blk.querySelector('[data-wq-output="upper"]').textContent, '5',
    'controls: the To output shows the latched value');
  key(lower, 'ArrowRight');
  key(lower, 'ArrowRight');
  key(lower, 'ArrowRight');
  deep(stored(), { minSounds: 5, maxSounds: 5 },
    'controls: the lower thumb stops at the upper value — ' +
    'the numbers slider\u2019s clamp, not a carry');
  key(upper, 'ArrowLeft');
  deep(stored(), { minSounds: 5, maxSounds: 5 },
    'controls: the upper thumb stops at the lower value');
  key(lower, 'Home');
  deep(stored(), { minSounds: 3, maxSounds: 5 },
    'controls: Home returns the lower thumb to the global min');
  /* A slow drag only ever lands on integers: stub the track
   * geometry (100px wide for a span of 2, so 50px per step) and
   * sweep the pointer across it. */
  const line = blk.querySelector('[data-wq-range-line]');
  line.getBoundingClientRect = () => ({ left: 0, width: 100 });
  const ptr = (type, x) => new dom.window.PointerEvent(type,
    { pointerId: 7, clientX: x, bubbles: true });
  lower.dispatchEvent(ptr('pointerdown', 0));
  const seen = [];
  for (let x = 0; x <= 100; x += 7) {
    lower.dispatchEvent(ptr('pointermove', x));
    seen.push(stored().minSounds);
  }
  lower.dispatchEvent(ptr('pointerup', 100));
  ok(seen.every((v) => v === 3 || v === 4 || v === 5),
    'controls: a drag only ever lands on integer sound counts');
  deep([...new Set(seen)], [3, 4, 5],
    'controls: the drag latches through 3, then 4, then 5');
  deep(stored(), { minSounds: 5, maxSounds: 5 },
    'controls: the drag ends clamped at the upper thumb');
  dom.window.close();
}

/* ---- the product flag itself turns the block on (no override) ---- */
{
  const dom = boot('https://mathachoo.com/index.html',
    { seedConfig: CONFIG, flagOn: true });
  const doc = dom.window.document;
  ok(block(doc), 'flag on: the block renders on the production path too');
  eq(doc.querySelector('.parent-settings').open, false,
    'flag on: the panel is not force-opened — only the link opens it');
  dom.window.close();
}

console.log(`word-quest-settings: ${checks} checks passed`);
