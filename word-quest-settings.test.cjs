'use strict';
/* Word Quest in Parental Settings (index.html + product-flags.js +
 * word-quest-settings.js): while the `wordQuest` flag is on, the
 * Operations area ("What they'll practise") groups its
 * operations into two sibling category CARDS of identical
 * grammar — Numbers and Words — each with a glyph-circle
 * header, a master on/off switch (off collapses the card to
 * its header plus "…off — hidden in play. Progress kept."), and
 * operation rows of one format: name, the operation's own
 * switch, its own range slider on the shared DualRange
 * mechanism. Numbers' switches are the existing operation
 * selections re-presented, and its Addition slider is the
 * existing numbers range; Words holds Letters → Sounds
 * (decoding) first — a real settings row whose defaults sit one
 * step ahead of encoding's — then Sounds → Letters (encoding).
 * Each category's two ranges can be locked together with "Use
 * the same range for both". All of it lives in the session
 * settings record (session storage only). Flag off, Parental
 * Settings is exactly the panel as it ships today — pinned
 * here. The /test/ session override (#wordQuest=session) is the
 * flag's initializer and opens the panel; it is ignored on
 * every non-/test/ path.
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

/* ---- the store: validation, defaults, round-trip ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG });
  const S = dom.window.WordQuestSettings;
  deep(S.read(), FULL_DEFAULTS,
    'no record: the clean defaults (encoding 3–3, decoding 3–4)');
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
    { ...FULL_DEFAULTS, minSounds: 3, maxSounds: 5 },
    'validator: a span-only record passes, the rest defaulted');
  eq(S.validSettings({ minSounds: 3, maxSounds: 3,
    categories: { numbers: 'yes' } }), null,
    'validator: a non-boolean category switch rejected');
  eq(S.write({ minSounds: 4, maxSounds: 5 }), true,
    'write: a sound record is stored');
  deep(S.read(), { ...FULL_DEFAULTS, minSounds: 4, maxSounds: 5 },
    'read: the stored record comes back validated');
  eq(S.write({ minSounds: 5, maxSounds: 4 }), false,
    'write: an unsound record is refused, nothing stored');
  deep(S.read(), { ...FULL_DEFAULTS, minSounds: 4, maxSounds: 5 },
    'read: the refused write left the record untouched');
  dom.window.sessionStorage.setItem('word-quest:settings',
    JSON.stringify({ chant: false, startStage: 3,
      words: ['cat', 'dog', 'pig'] }));
  deep(S.read(), FULL_DEFAULTS,
    'read: a retired-shape record falls back to the defaults');
  dom.window.close();
}

/* ---- flag OFF: Parental Settings is exactly today's panel ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html',
    { seedConfig: CONFIG });
  const doc = dom.window.document;
  eq(block(doc), null, 'flag off: no Words card is added');
  eq(doc.querySelectorAll('[data-cat-card]').length, 0,
    'flag off: no category cards are added');
  ok(doc.querySelector('.parent-choice-grid'),
    'flag off: the choice grid stands as today');
  const choices = doc.querySelectorAll('.parent-operations [data-operation]');
  eq(choices.length, 2, 'flag off: the two operation choices, as today');
  eq(doc.querySelector('.parent-settings').open, false,
    'flag off: the panel is not opened by this script');
  eq(dom.window.sessionStorage.getItem('word-quest:settings'), null,
    'flag off: nothing is written to any storage');
  eq(doc.querySelector('.parent-modes-framing'), null,
    'flag off: no second Solve description is added to Games that are on');
  eq(solveDesc(doc).textContent, SOLVE_NUMBERS,
    'flag off: the Solve description is the restored pre-Words line ' +
    '(Numbers is the only subject that exists)');
  eq(solveDesc(doc).hidden, false, 'flag off: the description shows');
  eq(doc.querySelectorAll('.wq-badge').length, 0,
    'flag off: no subject badges are added anywhere');
  eq(doc.querySelectorAll('[data-wq-examples],[data-dec-examples]').length, 0,
    'flag off: no Words examples pills are added');
  dom.window.close();
}

/* ---- the session override is /test/-only ---- */
{
  const dom = boot('https://mathachoo.com/index.html#wordQuest=session',
    { seedConfig: CONFIG,
      seedSettings: WORDS_ON_RECORD });
  eq(block(dom.window.document), null,
    'production path: #wordQuest=session is ignored');
  dom.window.close();
}

/* ---- session override on /test/: the two cards in place ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG,
      seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const fieldset = doc.querySelector('.parent-operations');
  const cards = [...fieldset.querySelectorAll('[data-cat-card]')];
  eq(cards.length, 2, 'session on: exactly two category cards');
  deep(cards.map((c) => c.dataset.catCard), ['numbers', 'words'],
    'session on: Numbers first, then Words, under the one heading');
  eq(fieldset.querySelector('.parent-choice-grid'), null,
    'session on: the flat choice grid is replaced by the cards');
  eq(doc.querySelector('.parent-modes-framing'), null,
    'session on: no second Solve description is added — the modes ' +
    'fieldset\u2019s Solve line is the one canonical text');
  eq(solveDesc(doc).textContent, SOLVE_MIXED,
    'session on: both subjects on — the description is the mixed line');
  eq(solveDesc(doc).hidden, false, 'session on: the description shows');
  for (const [cat, glyphs, name] of
      [['numbers', '2 3', 'Numbers'], ['words', 'a c', 'Words']]) {
    const c = card(doc, cat);
    eq(c.querySelector('.parent-cat-medallion').textContent, glyphs,
      `session on: the ${name} header carries its glyph circle`);
    eq(c.querySelector('.parent-cat-name').textContent, name,
      `session on: the ${name} header label`);
    eq(c.querySelector('[data-cat-state]').textContent, 'On',
      `session on: the ${name} state reads On`);
    eq(c.querySelector('[data-cat-toggle]').checked, true,
      `session on: the ${name} master switch starts on`);
    ok(c.querySelector(`[data-sync-for="${cat}"]`),
      `session on: ${name} (two operations) shows the sync toggle`);
  }
  /* Subject badges: a header badge leads its name; a row badge trails. */
  const headBadge = (cat) =>
    card(doc, cat).querySelector('.parent-cat-head .wq-badge');
  eq(headBadge('numbers').querySelectorAll('circle').length, 1,
    'badges: the Numbers header badge is one circle');
  eq(headBadge('numbers').textContent, '3',
    'badges: the Numbers header badge carries a digit');
  eq(headBadge('words').textContent, 'a',
    'badges: the Words header badge carries a letter');
  for (const cat of ['numbers', 'words']) {
    const head = card(doc, cat).querySelector('.parent-cat-head');
    const badge = head.querySelector('.wq-badge');
    const name = head.querySelector('.parent-cat-name');
    ok(badge.compareDocumentPosition(name) &
      badge.DOCUMENT_POSITION_FOLLOWING,
      `badges: the ${cat} header badge leads the name`);
  }
  const solveBadge = doc.querySelector('.parent-modes [data-mode="guided"]')
    .closest('label').querySelector('.wq-badge');
  eq(solveBadge.querySelectorAll('circle').length, 2,
    'badges: both subjects on — the Solve badge is the two circles together');
  eq(solveBadge.textContent, '3a',
    'badges: the mixed badge is the digit and the letter, side by side');
  ok(!/[·×+−]/.test(solveBadge.innerHTML),
    'badges: no operator anywhere in the mixed badge — coexistence, not computation');
  const exploreBadge = doc.querySelector('.parent-modes [data-mode="free"]')
    .closest('label').querySelector('.wq-badge');
  eq(exploreBadge.textContent, '3',
    'badges: Explore wears the numbers badge (it is numbers-only today)');
  /* Numbers rows: the existing selections, re-presented. */
  const numbers = card(doc, 'numbers');
  const add = numbers.querySelector('[data-operation="addition"]');
  const sub = numbers.querySelector('[data-operation="cancellation"]');
  ok(add && sub, 'numbers: both existing operation inputs are in the card');
  ok(add.classList.contains('parent-switch-input'),
    'numbers: Addition\u2019s own switch is its existing selection input');
  ok(numbers.querySelector('[data-range-line]'),
    'numbers: the Addition slider is the existing numbers range');
  eq(numbers.querySelectorAll('[data-sub-handle]').length, 2,
    'numbers: Subtraction has its own two-ended slider');
  /* Words rows: decoding first, in the identical format. */
  const words = card(doc, 'words');
  const rows = [...words.querySelectorAll('.parent-op-row')]
    .map((r) => r.textContent.replace(/\s+/g, ' ').trim());
  deep(rows, ['Letters → Sounds (decoding)', 'Sounds → Letters (encoding)'],
    'words: decoding first, then encoding, one row format');
  ok(!words.textContent.includes('Turning sounds into letters'),
    'words: no Words-only explainer paragraph (the cards parse identically)');
  for (const cat of ['numbers', 'words']) {
    ok(card(doc, cat).querySelector(`[data-sync-for="${cat}"]`)
      .classList.contains('parent-switch-sm'),
      `session on: the ${cat} sync switch carries the small size class`);
    eq(card(doc, cat).querySelectorAll('.parent-op-section').length, 2,
      `session on: ${cat} holds two boxed operation sections`);
    eq(card(doc, cat).querySelectorAll('[data-sync-for]').length, 1,
      `session on: the ${cat} sync control exists exactly once`);
    eq(card(doc, cat).querySelector('.parent-sync-row'), null,
      `session on: the ${cat} sync footer row is gone`);
    const bridge = card(doc, cat).querySelector('.parent-sync-bridge');
    ok(bridge && bridge.querySelector('svg'),
      `session on: the ${cat} sync bridge is a pill with the link icon`);
    const kids = [...card(doc, cat).querySelector('[data-cat-body]').children];
    const secs = card(doc, cat).querySelectorAll('.parent-op-section');
    ok(kids.indexOf(secs[0]) < kids.indexOf(bridge)
      && kids.indexOf(bridge) < kids.indexOf(secs[1]),
      `session on: the ${cat} sync bridge sits between the two sections`);
  }
  ok(numbers.querySelector('.parent-op-section [data-range-line]'),
    'numbers: the Addition section frames its row and its slider');
  ok(numbers.querySelectorAll('.parent-op-section')[1]
    .querySelector('[data-sub-handle]'),
    'numbers: the Subtraction section frames its row and its slider');
  eq(words.querySelector('[data-dec-output="lower"]').textContent, '3',
    'words: decoding starts at 3 sounds');
  eq(words.querySelector('[data-dec-output="upper"]').textContent, '4',
    'words: decoding\u2019s default sits one step ahead (to 4)');
  eq(words.querySelector('[data-wq-output="lower"]').textContent, '3',
    'words: encoding starts at 3 sounds');
  eq(words.querySelector('[data-wq-output="upper"]').textContent, '3',
    'words: encoding ends at 3 (the clean default)');
  deep([...words.querySelectorAll('[data-wq-handle]')].length, 2,
    'words: the encoding range is a two-ended slider (two thumbs)');
  eq(doc.querySelector('.parent-settings').open, true,
    'session on: the state link opens the panel it shows');
  dom.window.close();
}

/* ---- the encoding slider works, in the session ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG,
      seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const blk = block(doc);
  const stored = () => JSON.parse(
    dom.window.sessionStorage.getItem('word-quest:settings'));
  const lower = blk.querySelector('[data-wq-handle="lower"]');
  const upper = blk.querySelector('[data-wq-handle="upper"]');
  const key = (h, k) => h.dispatchEvent(new dom.window.KeyboardEvent(
    'keydown', { key: k, bubbles: true }));
  key(upper, 'ArrowRight');
  eq(stored().maxSounds, 4, 'controls: the upper thumb steps up by exactly 1');
  key(upper, 'ArrowRight');
  key(upper, 'ArrowRight');
  eq(stored().maxSounds, 5,
    'controls: the upper thumb stops at the global max (5)');
  key(lower, 'ArrowRight');
  key(lower, 'ArrowRight');
  key(lower, 'ArrowRight');
  deep([stored().minSounds, stored().maxSounds], [5, 5],
    'controls: the lower thumb stops at the upper value — clamp, not carry');
  key(lower, 'Home');
  deep([stored().minSounds, stored().maxSounds], [3, 5],
    'controls: Home returns the lower thumb to the global min');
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
  dom.window.close();
}

/* ---- category switches: curtain, not reset ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG,
      seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const stored = () => JSON.parse(
    dom.window.sessionStorage.getItem('word-quest:settings'));
  const words = card(doc, 'words');
  const upper = words.querySelector('[data-wq-handle="upper"]');
  upper.dispatchEvent(new dom.window.KeyboardEvent('keydown',
    { key: 'ArrowRight', bubbles: true }));
  eq(stored().maxSounds, 4, 'curtain setup: encoding widened to 4');
  words.querySelector('[data-cat-toggle]').click();
  eq(stored().categories.words, false, 'curtain: Words off is written');
  eq(words.querySelector('[data-cat-body]').hidden, true,
    'curtain: the Words body collapses to the header');
  eq(words.querySelector('[data-cat-off]').hidden, false,
    'curtain: the off line shows in place of the controls');
  eq(words.querySelector('[data-cat-off]').textContent,
    'Words off — hidden in play. Progress kept.',
    'curtain: the line names the subject, the hiding, the kept progress');
  eq(words.querySelector('[data-cat-state]').textContent, 'Off',
    'curtain: the header state reads Off');
  eq(solveDesc(doc).textContent, SOLVE_NUMBERS,
    'description: Words off — the line reads as Numbers alone ' +
    '(the restored pre-Words text), live on the flip');
  words.querySelector('[data-cat-toggle]').click();
  eq(words.querySelector('[data-cat-body]').hidden, false,
    'curtain: back on restores the body');
  eq(words.querySelector('[data-wq-output="upper"]').textContent, '4',
    'curtain: the setting inside survived the off period untouched');
  eq(solveDesc(doc).textContent, SOLVE_MIXED,
    'description: Words back on — the mixed line returns, live');
  const numbers = card(doc, 'numbers');
  numbers.querySelector('[data-cat-toggle]').click();
  eq(solveDesc(doc).textContent, SOLVE_WORDS,
    'description: Numbers off — the line reads as Words alone, live');
  words.querySelector('[data-cat-toggle]').click();
  eq(solveDesc(doc).hidden, true,
    'description: both off — the line hides (Solve is not offered; ' +
    'Only Explore will show covers the state)');
  eq(doc.querySelector('[data-cat-both-off]').hidden, false,
    'both off: the settings line shows');
  eq(doc.querySelector('[data-cat-both-off]').textContent,
    'Only Explore will show.', 'both off: the line is exact');
  dom.window.close();
}

/* ---- operation switches and the Words sync ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG,
      seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const stored = () => JSON.parse(
    dom.window.sessionStorage.getItem('word-quest:settings'));
  const words = card(doc, 'words');
  const decEx = words.querySelector('[data-dec-examples]');
  const encEx = words.querySelector('[data-wq-examples]');
  words.querySelector('[data-op-toggle="encoding"]').click();
  eq(stored().operations.encoding, false,
    'operations: the encoding switch is a real persisted preference');
  words.querySelector('[data-op-toggle="decoding"]').click();
  eq(stored().operations.decoding, false,
    'operations: the decoding switch is a real persisted preference');
  const key = (h, k) => h.dispatchEvent(new dom.window.KeyboardEvent(
    'keydown', { key: k, bubbles: true }));
  const encUpper = words.querySelector('[data-wq-handle="upper"]');
  const decUpper = words.querySelector('[data-dec-handle="upper"]');
  key(decUpper, 'ArrowLeft');
  deep(stored().decoding, { minSounds: 3, maxSounds: 3 },
    'sync off: decoding moves alone');
  words.querySelector('[data-sync-for="words"]').click();
  eq(stored().sync.words, true, 'sync: the Words sync preference is written');
  deep(stored().decoding, { minSounds: 3, maxSounds: 3 },
    'sync on: decoding takes encoding\u2019s span (3–3 at this moment)');
  eq(decEx.textContent, 'Examples: bus · fish',
    'words examples: sync on — decoding\u2019s pill follows the shared span (3–3)');
  eq(encEx.textContent, 'Examples: _us · _ish',
    'words examples: encoding\u2019s pill at the shared span (3–3)');
  key(encUpper, 'ArrowRight');
  deep([stored().maxSounds, stored().decoding.maxSounds], [4, 4],
    'sync on: moving encoding moves decoding with it, exactly');
  eq(decEx.textContent, 'Examples: bed · train',
    'words examples: sync on — both pills reflect the shared span (3–4)');
  eq(encEx.textContent, 'Examples: _ed · _rain',
    'words examples: sync on — encoding\u2019s pill at the shared span (3–4)');
  key(decUpper, 'ArrowRight');
  deep([stored().maxSounds, stored().decoding.maxSounds], [5, 5],
    'sync on: moving decoding moves encoding with it, exactly');
  eq(decEx.textContent, 'Examples: moon · nest',
    'words examples: sync on — decoding\u2019s pill at the shared span (3–5)');
  eq(encEx.textContent, 'Examples: _oon · _est',
    'words examples: sync on — encoding\u2019s pill at the shared span (3–5)');
  words.querySelector('[data-sync-for="words"]').click();
  key(encUpper, 'ArrowLeft');
  deep([stored().maxSounds, stored().decoding.maxSounds], [4, 5],
    'sync off again: independent, values stay where they were');
  eq(encEx.textContent, 'Examples: _ed · _rain',
    'words examples: sync off — encoding\u2019s pill back to its own span (3–4)');
  eq(decEx.textContent, 'Examples: moon · nest',
    'words examples: sync off — decoding\u2019s pill keeps its own span (3–5)');
  dom.window.close();
}

/* ---- Numbers: real selections, Subtraction slider, sync ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG,
      seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const stored = () => JSON.parse(
    dom.window.sessionStorage.getItem('word-quest:settings'));
  const config = () => JSON.parse(dom.window.localStorage
    .getItem('quest-config:/test/:default'));
  const numbers = card(doc, 'numbers');
  numbers.querySelector('[data-operation="addition"]').click();
  eq(config().operations.addition, false,
    'numbers: the Addition switch drives the real operation selection');
  numbers.querySelector('[data-operation="addition"]').click();
  const key = (h, k) => h.dispatchEvent(new dom.window.KeyboardEvent(
    'keydown', { key: k, bubbles: true }));
  const subUpper = numbers.querySelector('[data-sub-handle="upper"]');
  eq(numbers.querySelector('[data-sub-output="upper"]').textContent, '20',
    'numbers: Subtraction starts from the config range (0–20)');
  key(subUpper, 'ArrowRight');
  deep(stored().numbersRanges.subtraction, { lower: 0, upper: 21 },
    'numbers: the Subtraction slider writes its own span');
  deep(config().range, { lower: 0, upper: 20 },
    'numbers: the config range is untouched by Subtraction alone');
  dom.window.close();
}

/* ---- per-operation examples ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG,
      seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const numbers = card(doc, 'numbers');
  const addEx = numbers.querySelector('.parent-range-examples');
  const subEx = numbers.querySelector('[data-sub-examples]');
  ok(addEx && subEx, 'examples: each operation has its own examples line');
  ok(addEx.textContent.startsWith('Examples: ')
    && addEx.textContent.includes('+') && !addEx.textContent.includes('\u2212'),
    'examples: Addition shows additions only');
  ok(subEx.textContent.startsWith('Examples: ')
    && subEx.textContent.includes('\u2212') && !subEx.textContent.includes('+'),
    'examples: Subtraction shows subtractions only');
  const key = (h, k) => h.dispatchEvent(new dom.window.KeyboardEvent(
    'keydown', { key: k, bubbles: true }));
  const before = subEx.textContent;
  key(numbers.querySelector('[data-sub-handle="upper"]'), 'ArrowRight');
  ok(subEx.textContent !== before && !subEx.textContent.includes('+'),
    'examples: Subtraction re-renders, still subtractions only, when its slider moves');
  for (const m of subEx.textContent.matchAll(/(\d+) \u2212 (\d+)/g)) {
    ok(Number(m[1]) - Number(m[2]) >= 0 && Number(m[1]) <= 21,
      'examples: Subtraction examples honour its own range (0–21 now)');
  }
  dom.window.close();
}

/* ---- the Solve badge follows the masters; Words examples ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG,
      seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const badge = () => doc.querySelector('.parent-modes [data-mode="guided"]')
    .closest('label').querySelector('.wq-badge');
  const words = card(doc, 'words');
  const decEx = words.querySelector('[data-dec-examples]');
  const encEx = words.querySelector('[data-wq-examples]');
  ok(decEx && encEx, 'words examples: each Words operation has its pill');
  eq(decEx.textContent, 'Examples: bed · train',
    'words examples: decoding shows whole words from its own span (3–4)');
  eq(encEx.textContent, 'Examples: _us · _ish',
    'words examples: encoding blanks the first letter, its own span (3–3)');
  const key = (h, k) => h.dispatchEvent(new dom.window.KeyboardEvent(
    'keydown', { key: k, bubbles: true }));
  key(words.querySelector('[data-wq-handle="upper"]'), 'ArrowRight');
  eq(encEx.textContent, 'Examples: _ed · _rain',
    'words examples: encoding re-renders when its own slider moves (3–4)');
  eq(decEx.textContent, 'Examples: bed · train',
    'words examples: decoding is untouched by encoding\u2019s slider');
  key(words.querySelector('[data-dec-handle="upper"]'), 'ArrowRight');
  eq(decEx.textContent, 'Examples: moon · nest',
    'words examples: decoding re-renders when its own slider moves (3–5)');
  words.querySelector('[data-cat-toggle]').click();
  eq(badge().querySelectorAll('circle').length, 1,
    'badges: Words off — the Solve badge narrows to one circle');
  eq(badge().textContent, '3', 'badges: Words off — the digit alone');
  words.querySelector('[data-cat-toggle]').click();
  card(doc, 'numbers').querySelector('[data-cat-toggle]').click();
  eq(badge().textContent, 'a',
    'badges: Numbers off — the Solve badge is the letter alone');
  words.querySelector('[data-cat-toggle]').click();
  eq(badge().hidden, true,
    'badges: both off — the Solve badge hides with the description');
  dom.window.close();
}

/* ---- Numbers sync, both directions (observer is async) ---- */
(async () => {
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG,
      seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const stored = () => JSON.parse(
    dom.window.sessionStorage.getItem('word-quest:settings'));
  const config = () => JSON.parse(dom.window.localStorage
    .getItem('quest-config:/test/:default'));
  const numbers = card(doc, 'numbers');
  const key = (h, k) => h.dispatchEvent(new dom.window.KeyboardEvent(
    'keydown', { key: k, bubbles: true }));
  const subUpper = numbers.querySelector('[data-sub-handle="upper"]');
  key(subUpper, 'ArrowRight'); // subtraction 0–21, config still 0–20
  numbers.querySelector('[data-sync-for="numbers"]').click();
  eq(stored().sync.numbers, true, 'numbers sync: the preference is written');
  deep(stored().numbersRanges.subtraction, { lower: 0, upper: 20 },
    'numbers sync on: Subtraction takes the live (Addition) span');
  key(numbers.querySelector('[data-range-handle="upper"]'), 'ArrowRight');
  deep(config().range, { lower: 0, upper: 21 },
    'numbers sync: Addition moved the config range');
  await new Promise((r) => setTimeout(r, 30));
  eq(numbers.querySelector('[data-sub-output="upper"]').textContent, '21',
    'numbers sync on: Subtraction followed Addition exactly');
  const addEx = numbers.querySelector('.parent-range-examples').textContent;
  const subEx = numbers.querySelector('[data-sub-examples]').textContent;
  ok(addEx.includes('+') && !addEx.includes('\u2212'),
    'examples: sync on — Addition still shows additions only');
  ok(subEx.includes('\u2212') && !subEx.includes('+'),
    'examples: sync on — Subtraction follows the shared range, subtractions only');
  /* Subtraction → Addition through the pointer bridge: stub the
   * Addition track geometry so jsdom positions resolve. */
  numbers.querySelector('[data-range-line]')
    .getBoundingClientRect = () => ({ left: 0, width: 200 });
  key(subUpper, 'ArrowRight');
  deep(config().range, { lower: 0, upper: 22 },
    'numbers sync on: a Subtraction move drives Addition too');
  dom.window.close();

  /* ---- the product flag itself turns the cards on ---- */
  {
    const dom2 = boot('https://mathachoo.com/index.html',
      { seedConfig: CONFIG, flagOn: true });
    const doc2 = dom2.window.document;
    ok(block(doc2), 'flag on: the cards render on the production path too');
    eq(doc2.querySelector('.parent-settings').open, false,
      'flag on: the panel is not force-opened — only the link opens it');
    dom2.window.close();
  }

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

  console.log(`word-quest-settings: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
