'use strict';
/* Word Solve in Parental Settings (index.html +
 * word-quest-settings.js): the Operations area ("What they'll
 * practise") groups its operations into two sibling category
 * CARDS of identical grammar — Numbers and Words — each with a
 * glyph-circle header, a master on/off switch (off collapses
 * the card to its header plus "…off — hidden in play. Progress
 * kept."), and operation rows of one format: name, the
 * operation's own switch, its own range slider on the shared
 * DualRange mechanism. Numbers' switches are the existing
 * operation selections re-presented, and its Addition slider
 * is the existing numbers range; Words holds Letters → Sounds
 * (decoding) first — a real settings row whose defaults sit
 * one step ahead of encoding's — then Sounds → Letters
 * (encoding). Each category's two ranges can be locked
 * together with "Use the same range for both". All of it lives
 * in the parent configuration as its `wordQuest` section —
 * persisted, exactly like the Numbers settings; the cards are
 * part of the panel for everyone (there is no flag), Words
 * defaulting OFF until a parent turns it on. The legacy
 * #wordQuest=session fragment gates nothing; on /test/ it
 * still opens the panel a state link lands on.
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

const { boot, block, card, solveDesc, CONFIG, FULL_DEFAULTS,
  WORDS_ON_RECORD, SOLVE_MIXED, SOLVE_NUMBERS, SOLVE_WORDS } =
  require('./test-helpers/word-quest-settings-harness.cjs');

/* ---- the store: validation, defaults, round-trip ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html',
    { seedConfig: CONFIG });
  const S = dom.window.WordQuestSettings;
  deep(S.read(), FULL_DEFAULTS,
    'no section: the clean defaults (encoding 3–3, decoding 3–4)');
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
  const storedConfig = () => JSON.parse(dom.window.localStorage
    .getItem('quest-config:/test/:default'));
  deep(storedConfig().wordQuest,
    { ...FULL_DEFAULTS, minSounds: 4, maxSounds: 5 },
    'write: the record persists as the config\u2019s wordQuest section');
  eq(storedConfig().operations.addition, true,
    'write: the config\u2019s own fields are untouched by a Words write');
  eq(dom.window.sessionStorage.getItem('word-quest:settings'), null,
    'write: nothing is written to session storage — the session ' +
    'record is gone');
  eq(S.write({ minSounds: 5, maxSounds: 4 }), false,
    'write: an unsound record is refused, nothing stored');
  deep(S.read(), { ...FULL_DEFAULTS, minSounds: 4, maxSounds: 5 },
    'read: the refused write left the record untouched');
  dom.window.localStorage.setItem('quest-config:/test/:default',
    JSON.stringify({ version: 2, wordQuest: { chant: false,
      startStage: 3, words: ['cat', 'dog', 'pig'] } }));
  deep(S.read(), FULL_DEFAULTS,
    'read: a retired-shape section falls back to the defaults');
  dom.window.sessionStorage.setItem('word-quest:settings',
    JSON.stringify(WORDS_ON_RECORD));
  deep(S.read(), FULL_DEFAULTS,
    'read: a record under the retired session key is never read — ' +
    'the config section is the record\u2019s only home');
  dom.window.close();
}

/* ---- defaults: the panel before Words is ever touched ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html',
    { seedConfig: CONFIG });
  const doc = dom.window.document;
  eq(doc.querySelectorAll('[data-cat-card]').length, 2,
    'defaults: the two category cards are part of the panel');
  const wordsCard = card(doc, 'words');
  ok(wordsCard, 'defaults: the Words card is there');
  eq(wordsCard.querySelector('[data-cat-toggle]').checked, false,
    'defaults: the Words master starts OFF — a parent turns it on');
  eq(wordsCard.querySelector('[data-cat-state]').textContent, 'Off',
    'defaults: the Words header state reads Off');
  eq(wordsCard.querySelector('[data-cat-body]').hidden, true,
    'defaults: the Words body starts collapsed to its header');
  eq(wordsCard.querySelector('[data-cat-off]').textContent,
    'Words off — hidden in play. Progress kept.',
    'defaults: the off line names the subject and the hiding');
  eq(wordsCard.querySelector('.wq-exp-tag').textContent, 'Experimental',
    'defaults: the Words card carries the EXPERIMENTAL label');
  eq(card(doc, 'numbers').querySelector('[data-cat-toggle]').checked,
    true, 'defaults: the Numbers master starts on, as today');
  eq(doc.querySelector('.parent-settings').open, false,
    'defaults: the panel is not opened by this script');
  eq(dom.window.sessionStorage.getItem('word-quest:settings'), null,
    'defaults: nothing is written to session storage');
  eq(doc.querySelector('.parent-modes-framing'), null,
    'defaults: no second Solve description is added to Games that are on');
  eq(solveDesc(doc).textContent, SOLVE_NUMBERS,
    'defaults: Words off — the Solve description is the Numbers line');
  eq(solveDesc(doc).hidden, false, 'defaults: the description shows');
  const solveBadge = doc.querySelector('.parent-modes [data-game-row="solve"] .wq-badge');
  eq(solveBadge.textContent, '3',
    'defaults: the Solve badge is the numbers badge while Words is off');
  ok(wordsCard.querySelector('[data-wq-examples]')
    && wordsCard.querySelector('[data-dec-examples]'),
    'defaults: the Words examples pills exist inside the collapsed card');
  dom.window.close();
}

/* ---- the legacy fragment gates nothing, on any path ---- */
{
  const dom = boot('https://mathachoo.com/index.html#wordQuest=session',
    { seedConfig: CONFIG, seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  ok(block(doc),
    'production path: the cards render — the fragment is a no-op, ' +
    'not a gate, and the panel needs no fragment anywhere');
  eq(doc.querySelector('.parent-settings').open, false,
    'production path: the fragment does not open the panel off /test/');
  dom.window.close();
}

/* ---- the two cards in place (a state-link arrival) ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG, seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const fieldset = doc.querySelector('.parent-operations');
  const cards = [...fieldset.querySelectorAll('[data-cat-card]')];
  eq(cards.length, 2, 'state link: exactly two category cards');
  deep(cards.map((c) => c.dataset.catCard), ['numbers', 'words'],
    'state link: Numbers first, then Words, under the one heading');
  eq(fieldset.querySelector('.parent-choice-grid'), null,
    'state link: the flat choice grid is replaced by the cards');
  eq(doc.querySelector('.parent-modes-framing'), null,
    'state link: no second Solve description is added — the modes ' +
    'fieldset\u2019s Solve line is the one canonical text');
  eq(solveDesc(doc).textContent, SOLVE_MIXED,
    'state link: both subjects on — the description is the mixed line');
  eq(solveDesc(doc).hidden, false, 'state link: the description shows');
  for (const [cat, glyphs, name] of
      [['numbers', '2 3', 'Numbers'], ['words', 'a c', 'Words']]) {
    const c = card(doc, cat);
    eq(c.querySelector('.parent-cat-medallion').textContent, glyphs,
      `state link: the ${name} header carries its glyph circle`);
    eq(c.querySelector('.parent-cat-name').textContent, name,
      `state link: the ${name} header label`);
    eq(c.querySelector('[data-cat-state]').textContent, 'On',
      `state link: the ${name} state reads On`);
    eq(c.querySelector('[data-cat-toggle]').checked, true,
      `state link: the ${name} master switch starts on`);
    ok(c.querySelector(`[data-sync-for="${cat}"]`),
      `state link: ${name} (two operations) shows the sync toggle`);
  }
  /* One glyph per subject header (2026-12-29): the pair
   * medallion is the header's only glyph element — the single
   * badge that used to duplicate it is gone at the source, and
   * this pin keeps the duplication from returning. */
  for (const [cat, glyphs] of [['numbers', '2 3'], ['words', 'a c']]) {
    const head = card(doc, cat).querySelector('.parent-cat-head');
    eq(head.querySelectorAll('.wq-badge').length, 0,
      `one glyph: the ${cat} header carries no badge`);
    const medallions = head.querySelectorAll('.parent-cat-medallion');
    eq(medallions.length, 1,
      `one glyph: the ${cat} header carries exactly one medallion`);
    eq(medallions[0].textContent, glyphs,
      `one glyph: the ${cat} medallion is the pair (${glyphs})`);
  }
  const solveBadge = doc.querySelector('.parent-modes [data-game-row="solve"] .wq-badge');
  eq(solveBadge.querySelectorAll('circle').length, 2,
    'badges: both subjects on — the Solve badge is the two circles together');
  eq(solveBadge.textContent, '3a',
    'badges: the mixed badge is the digit and the letter, side by side');
  ok(!/[·×+−]/.test(solveBadge.innerHTML),
    'badges: no operator anywhere in the mixed badge — coexistence, not computation');
  const exploreBadge = doc.querySelector('.parent-modes [data-game-row="explore"] .wq-badge');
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
      `state link: the ${cat} sync switch carries the small size class`);
    eq(card(doc, cat).querySelectorAll('.parent-op-section').length,
      cat === 'numbers' ? 4 : 2,
      `state link: ${cat} holds its boxed operation sections`);
    eq(card(doc, cat).querySelectorAll('[data-sync-for]').length,
      cat === 'numbers' ? 2 : 1,
      `state link: the ${cat} sync control count (Numbers also bridges the counting pair)`);
    eq(card(doc, cat).querySelector('.parent-sync-row'), null,
      `state link: the ${cat} sync footer row is gone`);
    const bridge = card(doc, cat).querySelector('.parent-sync-bridge');
    ok(bridge && bridge.querySelector('svg'),
      `state link: the ${cat} sync bridge is a pill with the link icon`);
    const kids = [...card(doc, cat).querySelector('[data-cat-body]').children];
    const secs = card(doc, cat).querySelectorAll('.parent-op-section');
    ok(kids.indexOf(secs[0]) < kids.indexOf(bridge)
      && kids.indexOf(bridge) < kids.indexOf(secs[1]),
      `state link: the ${cat} sync bridge sits between the two sections`);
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
    'state link: the state link opens the panel it shows');
  dom.window.close();
}

/* ---- the encoding slider works, in the session ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG, seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const blk = block(doc);
  const stored = () => JSON.parse(dom.window.localStorage
    .getItem('quest-config:/test/:default')).wordQuest;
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
    { seedConfig: CONFIG, seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const stored = () => JSON.parse(dom.window.localStorage
    .getItem('quest-config:/test/:default')).wordQuest;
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
  /* Words is now the last subject on: its master refuses, so
   * both-off is unreachable from the toggles. */
  words.querySelector('[data-cat-toggle]').click();
  eq(solveDesc(doc).textContent, SOLVE_WORDS,
    'description: the last subject refuses — Words alone stands');
  eq(doc.querySelector('[data-cat-both-off]').hidden, true,
    'both off: unreachable from the toggles, the line stays hidden');
  dom.window.close();
}

/* An arrived both-off record: the description hides and the
 * derived summary line covers the state. */
{
  const bothOffRecord = JSON.parse(JSON.stringify(FULL_DEFAULTS));
  bothOffRecord.categories = { numbers: false, words: false, shapes: false };
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG, seedSettings: bothOffRecord });
  const doc = dom.window.document;
  eq(solveDesc(doc).hidden, true,
    'description: both off — the line hides (Solve is not offered; ' +
    'the both-off line below covers the state)');
  eq(doc.querySelector('[data-cat-both-off]').hidden, false,
    'both off: the settings line shows');
  eq(doc.querySelector('[data-cat-both-off]').textContent,
    'Nothing will show in play.',
    'both off: the line is the registry-derived summary — no game ' +
    'serves a disabled subject, so nothing shows (the retired ' +
    '"Only Explore will show" was wrong: Explore serves Numbers only)');
  dom.window.close();
}

/* ---- operation switches and the Words sync ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG, seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const stored = () => JSON.parse(dom.window.localStorage
    .getItem('quest-config:/test/:default')).wordQuest;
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
    { seedConfig: CONFIG, seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const stored = () => JSON.parse(dom.window.localStorage
    .getItem('quest-config:/test/:default')).wordQuest;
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
    { seedConfig: CONFIG, seedSettings: WORDS_ON_RECORD });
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
    { seedConfig: CONFIG, seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const badge = () => doc.querySelector('.parent-modes [data-game-row="solve"] .wq-badge');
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
  eq(badge().textContent, 'a',
    'badges: the last subject refuses — the letter alone stands');
  eq(badge().hidden, false, 'badges: the badge stays with Solve on');
  dom.window.close();
}

/* An arrived both-off record hides the Solve badge with the
 * description. */
{
  const bothOffRecord = JSON.parse(JSON.stringify(FULL_DEFAULTS));
  bothOffRecord.categories = { numbers: false, words: false, shapes: false };
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG, seedSettings: bothOffRecord });
  const doc = dom.window.document;
  const badge = doc.querySelector('.parent-modes [data-game-row="solve"] .wq-badge');
  eq(badge.hidden, true,
    'badges: both off — the Solve badge hides with the description');
  dom.window.close();
}

/* ---- Numbers sync, both directions (observer is async) ---- */
(async () => {
  const dom = boot('https://mathachoo.com/test/index.html#wordQuest=session',
    { seedConfig: CONFIG, seedSettings: WORDS_ON_RECORD });
  const doc = dom.window.document;
  const stored = () => JSON.parse(dom.window.localStorage
    .getItem('quest-config:/test/:default')).wordQuest;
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

  /* ---- the cards are simply part of the panel, everywhere ---- */
  {
    const dom2 = boot('https://mathachoo.com/index.html',
      { seedConfig: CONFIG });
    const doc2 = dom2.window.document;
    ok(block(doc2), 'integrated: the cards render on the production ' +
      'path too — no flag, no fragment, nothing to switch them on');
    eq(doc2.querySelector('.parent-settings').open, false,
      'integrated: the panel is not force-opened — only a state ' +
      'link opens it');
    dom2.window.close();
  }

  /* ---- the Subjects row and the derived Games list ---- */
  {
    const dom = boot('https://mathachoo.com/test/index.html',
      { seedConfig: CONFIG });
    const doc = dom.window.document;
    const storedModes = () => JSON.parse(dom.window.localStorage
      .getItem('quest-config:/test/:default')).modes;
    const chip = (id) => doc.querySelector(`[data-subject-chip="${id}"]`);
    const gameState = (id) =>
      doc.querySelector(`[data-game-row="${id}"] [data-game-state]`).textContent;
    const gameRow = (id) => doc.querySelector(`[data-game-row="${id}"]`);
    /* The row renders one chip per declared subject — Shapes
     * included, by its registry declaration alone. */
    deep([...doc.querySelectorAll('[data-subject-chip]')]
      .map((c) => c.dataset.subjectChip), ['numbers', 'words', 'shapes'],
      'subjects row: one chip per declared subject, Shapes by declaration');
    eq(chip('numbers').getAttribute('aria-pressed'), 'true',
      'subjects row: Numbers starts on');
    eq(chip('words').getAttribute('aria-pressed'), 'false',
      'subjects row: Words starts off');
    eq(chip('shapes').getAttribute('aria-pressed'), 'false',
      'subjects row: Shapes starts off');
    /* No per-game toggles remain anywhere in the panel. */
    eq(doc.querySelectorAll('[data-mode]').length, 0,
      'games list: the per-game toggles are gone');
    /* Defaults: both games derived On; the modes mirror agrees. */
    eq(gameState('solve'), 'On', 'games list: Solve derived On');
    eq(gameState('explore'), 'On', 'games list: Explore derived On');
    deep(storedModes(), { guided: true, free: true },
      'games list: the derived modes mirror is persisted');
    /* Words only: the chip drives the same category as the
     * card master; Explore dulls and names what it needs in
     * settings, while Solve stays On. */
    chip('words').click();
    chip('numbers').click();
    eq(gameState('explore'), 'Needs Numbers',
      'words only: Explore is labelled with its missing subject');
    ok(gameRow('explore').classList.contains('parent-game-off'),
      'words only: the Explore row is dulled in settings');
    eq(gameState('solve'), 'On', 'words only: Solve stays On');
    deep(storedModes(), { guided: true, free: false },
      'words only: the modes mirror follows the subjects');
    eq(doc.querySelector('[data-cat-toggle="numbers"]').checked, false,
      'words only: the card master mirrors the chip');
    /* The last subject cannot be turned off: with Words the
     * only subject on, its chip refuses and says so at the
     * chip itself; the record never changes. */
    chip('words').click();
    eq(gameState('solve'), 'On', 'last subject: the refusal changes nothing');
    eq(chip('words').getAttribute('aria-pressed'), 'true',
      'last subject: the chip stays on');
    eq(doc.querySelector('[data-chip-note="words"]').hidden, false,
      'last subject: the reason shows at the chip');
    eq(doc.querySelector('[data-chip-note="words"]').textContent,
      'One subject stays on.', 'last subject: the note copy');
    dom.window.close();
  }

  /* An ARRIVED both-off record (an older save, a state link)
   * still derives honestly in settings — the guard governs
   * toggling, not what a stored record may say. */
  {
    const bothOff = JSON.parse(JSON.stringify(CONFIG));
    bothOff.wordQuest = JSON.parse(JSON.stringify(FULL_DEFAULTS));
    bothOff.wordQuest.categories =
      { numbers: false, words: false, shapes: false };
    const dom = boot('https://mathachoo.com/test/index.html',
      { seedConfig: bothOff });
    const doc = dom.window.document;
    const storedModes = () => JSON.parse(dom.window.localStorage
      .getItem('quest-config:/test/:default')).modes;
    const gameState = (id) =>
      doc.querySelector(`[data-game-row="${id}"] [data-game-state]`).textContent;
    eq(gameState('solve'), 'Needs Numbers or Words',
      'both off: Solve names every missing subject');
    eq(doc.querySelector('.parent-independent').hidden, true,
      'both off: independent answers hide with Solve');
    deep(storedModes(), { guided: false, free: false },
      'both off: the modes mirror is fully derived off');
    doc.querySelector('[data-subject-chip="numbers"]').click();
    eq(doc.querySelector('.parent-independent').hidden, false,
      'numbers back on: independent answers return with Solve');
    dom.window.close();
  }

  /* ---- the last-subject guard, at both toggle surfaces ---- */
  {
    const dom = boot('https://mathachoo.com/test/index.html',
      { seedConfig: CONFIG });
    const doc = dom.window.document;
    const S = dom.window.WordQuestSettings;
    const chip = (id) => doc.querySelector(`[data-subject-chip="${id}"]`);
    /* Numbers is the only subject on: its chip refuses. */
    chip('numbers').click();
    eq(S.read().categories.numbers, true,
      'guard: the last subject stays on (chip)');
    eq(doc.querySelector('[data-chip-note="numbers"]').hidden, false,
      'guard: the chip note shows at the chip');
    /* Its card master refuses the same way, at the card. */
    const master = doc.querySelector('[data-cat-toggle="numbers"]');
    master.click();
    eq(master.checked, true, 'guard: the card master stays checked');
    eq(S.read().categories.numbers, true,
      'guard: the last subject stays on (card master)');
    eq(doc.querySelector('[data-cat-note="numbers"]').hidden, false,
      'guard: the card note shows at the card');
    /* With a second subject on, turning one off works and the
     * refusal note clears. */
    chip('words').click();
    chip('numbers').click();
    eq(S.read().categories.numbers, false,
      'guard: two on — one turns off normally');
    eq(doc.querySelector('[data-chip-note="numbers"]').hidden, true,
      'guard: a successful change clears the note');
    /* Shapes counts as a subject like any other: it toggles
     * freely, holds the floor for Numbers, and is itself
     * refused as the last subject on. */
    chip('numbers').click();
    chip('words').click();
    chip('shapes').click();
    eq(S.read().categories.shapes, true, 'guard: Shapes turns on');
    chip('numbers').click();
    eq(S.read().categories.numbers, false,
      'guard: with Shapes on, Numbers turns off normally');
    chip('shapes').click();
    eq(S.read().categories.shapes, true,
      'guard: Shapes as the last subject is refused too');
    eq(doc.querySelector('[data-chip-note="shapes"]').hidden, false,
      'guard: the refusal shows at the Shapes chip');
    dom.window.close();
  }

  /* A subject declared later joins the surface by declaration
   * alone: chip, persisted category, no settings-code change. */
  {
    const dom = boot('https://mathachoo.com/test/index.html',
      { seedConfig: CONFIG, extendMeta: [{ id: 'colors', title: 'Colors', glyphs: null }] });
    const doc = dom.window.document;
    const chip = doc.querySelector('[data-subject-chip="colors"]');
    ok(chip, 'declared later: the new subject renders a chip');
    eq(chip.getAttribute('aria-pressed'), 'false',
      'declared later: the new subject starts off');
    chip.click();
    eq(dom.window.WordQuestSettings.read().categories.colors, true,
      'declared later: toggling the chip persists its category');
    dom.window.close();
  }

  console.log(`word-quest-settings: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
