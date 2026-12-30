'use strict';
/* Count Solve in Parental Settings (index.html +
 * word-quest-settings.js): counting's pair — Cars → Number
 * (encoding) and Number → Cars (decoding) — lives INSIDE the
 * Numbers category card, in the category's own grammar: one
 * boxed section per operation with its own switch and its own
 * range slider on the shared DualRange mechanism, and the
 * category sync bridge ("Use the same range for both") on the
 * seam between them. The spans live in the one settings record
 * beside Words' (counting / countOperations), default 0–10 —
 * the four-year-old's range — and the operations default OFF:
 * a parent turns them on deliberately, the EXPERIMENTAL
 * discipline Words carries. There is no flag: the sections
 * are part of Parental Settings for everyone, persisted in
 * the parent configuration's wordQuest section.
 * Run: NODE_PATH=<jsdom> node counting-settings.test.cjs */
const assert = require('node:assert/strict');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => {
  assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m); checks++;
};
const ok = (v, m) => { assert.ok(v, m); checks++; };

const { boot, card, CONFIG, FULL_DEFAULTS } =
  require('./test-helpers/word-quest-settings-harness.cjs');

function countToggle(doc, op) {
  return doc.querySelector(`[data-count-op-toggle="${op}"]`);
}

/* ---- the store: defaults, validation, back-compat ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html',
    { seedConfig: CONFIG });
  const S = dom.window.WordQuestSettings;
  deep(S.read(), FULL_DEFAULTS,
    'no record: clean defaults — counting spans 0–10, both operations off');
  deep(S.read().counting, { encoding: { lower: 0, upper: 10 },
    decoding: { lower: 0, upper: 10 } },
    'the counting default is the four-year-old\u2019s range, 0–10');
  deep(S.validSettings({ minSounds: 3, maxSounds: 3, counting: { encoding: { lower: 5, upper: 25 },
    decoding: { lower: 0, upper: 10 } } }).counting.encoding,
    { lower: 5, upper: 25 }, 'a sound counting span passes through');
  eq(S.validSettings({ minSounds: 3, maxSounds: 3, counting: { encoding: { lower: 8, upper: 2 } } }),
    null, 'an inverted counting span is rejected — the record\u2019s one grammar');
  eq(S.validSettings({ minSounds: 3, maxSounds: 3, counting: { encoding: { lower: 0, upper: 101 } } }),
    null, 'a span past the ceiling is rejected');
  eq(S.validSettings({ minSounds: 3, maxSounds: 3, counting: { encoding: { lower: 1.5, upper: 9 } } }),
    null, 'a fractional bound is rejected');
  eq(S.validSettings({ minSounds: 3, maxSounds: 3, countOperations: { encoding: true } })
    .countOperations.encoding, true, 'an operation switch passes through');
  eq(S.validSettings({ minSounds: 3, maxSounds: 3, countOperations: { encoding: 'yes' } }),
    null, 'a non-boolean operation switch is rejected, like the categories\u2019');
  eq(S.validSettings({ minSounds: 3, maxSounds: 3, sync: { counting: true } }).sync.counting, true,
    'the counting sync switch passes through');
  dom.window.close();
}
{
  // A record from before counting existed: the rest of the
  // record is untouched, counting arrives at its defaults.
  const old = JSON.parse(JSON.stringify(FULL_DEFAULTS));
  delete old.counting; delete old.countOperations; delete old.sync.counting;
  const dom = boot('https://mathachoo.com/test/index.html',
    { seedConfig: CONFIG, seedSettings: old });
  deep(dom.window.WordQuestSettings.read(), FULL_DEFAULTS,
    'a pre-counting record reads back with counting defaulted in');
  dom.window.close();
}
{
  // A stored counting span round-trips.
  const rec = JSON.parse(JSON.stringify(FULL_DEFAULTS));
  rec.counting.encoding = { lower: 11, upper: 40 };
  const dom = boot('https://mathachoo.com/test/index.html',
    { seedConfig: CONFIG, seedSettings: rec });
  deep(dom.window.WordQuestSettings.read().counting.encoding,
    { lower: 11, upper: 40 }, 'a stored counting span comes back');
  dom.window.close();
}

/* ---- the gate: counting sections inside Numbers ---- */
{
  const dom = boot('https://mathachoo.com/test/index.html',
    { seedConfig: CONFIG });
  const doc = dom.window.document;
  const numbers = card(doc, 'counting');
  ok(numbers, 'the Counting card renders for everyone — no flag');
  ok(countToggle(doc, 'encoding'), 'Cars → Number has its switch');
  ok(countToggle(doc, 'decoding'), 'Number → Cars has its switch');
  eq(countToggle(doc, 'encoding').checked, false,
    'encoding defaults OFF — a parent turns it on');
  eq(countToggle(doc, 'decoding').checked, false,
    'decoding defaults OFF — a parent turns it on');
  ok(doc.querySelector('[data-countenc-handle="lower"]'),
    'encoding\u2019s range rides the shared slider');
  ok(doc.querySelector('[data-countdec-handle="lower"]'),
    'decoding\u2019s range rides the shared slider');
  eq(doc.querySelector('[data-countenc-examples]').textContent,
    'Examples: 0 · 5 · 10', 'encoding\u2019s examples name the span\u2019s numbers');
  eq(doc.querySelector('[data-countdec-examples]').textContent,
    'Examples: 0 · 5 · 10', 'decoding\u2019s examples name the span\u2019s numbers');
  /* Range copy (Matt, 2026-12-29): for counting, the
   * "Numbers they'll see" legend is the whole copy — the
   * between-two-numbers explanation is Arithmetic's range
   * contract, accidentally copied here by cloning, and
   * Counting's declaration now carries no explanation. */
  for (const p of ['countenc', 'countdec']) {
    const fsEl = doc.querySelector(`[data-${p}-handle="lower"]`)
      .closest('fieldset');
    eq(fsEl.querySelector('legend').textContent, "Numbers they'll see",
      `${p}: the legend is the whole copy`);
    ok(!fsEl.querySelector('[data-range-explanation]'),
      `${p}: no explanation element on the counting selector`);
    ok(!fsEl.textContent.includes('Problems start between'),
      `${p}: none of Arithmetic\u2019s explanation shows`);
  }
  /* Arithmetic's own selectors keep their explanation —
   * it is correct there (the range contract). */
  const addFs = doc.querySelector('[data-range-handle="lower"]')
    .closest('fieldset');
  eq(addFs.querySelector('[data-range-explanation]').textContent,
    'Problems start between these two numbers. ' +
    'Answers stay at or below the higher one.',
    'addition: Arithmetic\u2019s explanation stays');
  const subFs = doc.querySelector('[data-sub-handle="lower"]')
    .closest('fieldset');
  eq(subFs.querySelector('[data-range-explanation]').textContent,
    'Problems start between these two numbers. ' +
    'Answers stay at or below the higher one.',
    'subtraction: Arithmetic\u2019s explanation stays, from its declaration');
  ok(doc.querySelector('[data-sync-for="counting"]'),
    'the pair has the category\u2019s sync bridge');
  const S = dom.window.WordQuestSettings;
  countToggle(doc, 'encoding').click();
  eq(S.read().countOperations.encoding, true,
    'the encoding switch writes the record');
  countToggle(doc, 'encoding').click();
  eq(S.read().countOperations.encoding, true,
    'the last Counting part refuses to turn off (the group guard)');
  eq(doc.querySelector('[data-group-note="count-encoding"]').hidden, false,
    'the refusal note shows at the counting toggle');
  countToggle(doc, 'decoding').click();
  countToggle(doc, 'encoding').click();
  eq(S.read().countOperations.encoding, false,
    'and back off once the other part is on — independent');
  dom.window.close();
}
{
  // The placement state link drops straight into the open
  // panel on /test/; off /test/ it opens nothing.
  const dom = boot('https://mathachoo.com/test/index.html#countQuest=session',
    { seedConfig: CONFIG });
  eq(dom.window.document.querySelector('.parent-settings').open, true,
    'the state link drops straight into the open panel');
  dom.window.close();
  const prod = boot('https://mathachoo.com/index.html#countQuest=session',
    { seedConfig: CONFIG });
  eq(prod.window.document.querySelector('.parent-settings').open, false,
    'the counting fragment opens the panel on /test/ paths only');
  prod.window.close();
}

console.log(`counting-settings: ${checks} checks passed`);
