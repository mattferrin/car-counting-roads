'use strict';
/* Age presets (age-presets.js + parent-age.js + the Parental
 * Settings age section): the table writes the existing
 * learning settings and nothing else; the lit age is derived
 * from the live record, so a manual change below reads
 * Custom; spans merge union / oldest ceilings / youngest
 * independent answers; and no preset can violate the panel's
 * guards (a subject always stays on, each subject's group
 * keeps a part on, Solve always shows) or smuggle Power /
 * Inverse in before Arithmetic itself arrives at age 5.
 * Run: NODE_PATH=<jsdom> node age-presets.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => {
  assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m); checks++;
};
const ok = (v, m) => { assert.ok(v, m); checks++; };

const AP = require('./age-presets.js');
const QP = require('./profiles.js');
const QR = require('./quest-range.js');
const SolveSession = require('./solve-session.js');
const PlannerTable = require('./solve-planner-table.js');

const PAIRS = [];
AP.AGES.forEach((min) => AP.AGES.forEach((max) => {
  if (min <= max) PAIRS.push([min, max]);
}));

/* A snapshot re-read as a live record: the main config's
 * covered fields beside the wordQuest section, materialized
 * back — the round trip the derivation depends on. */
function asLive(snapshot) {
  const config = { modes: { guided: snapshot.guided, free: true },
    operations: snapshot.operations,
    independentAnswers: snapshot.independentAnswers,
    range: snapshot.range };
  return AP.materialize(config, snapshot.wordQuest);
}

/* ---- the table: every snapshot survives both stores ---- */
for (const [min, max] of PAIRS) {
  const snap = AP.snapshotFor(min, max);
  ok(snap, `snapshot ${min}-${max}: exists`);
  const config = { version: 2, operations: snap.operations,
    modes: { guided: true, free: false },
    independentAnswers: snap.independentAnswers,
    soundAllowed: false, theme: 'mermaids', range: snap.range,
    wordQuest: snap.wordQuest };
  const normalized = QP.normalizeConfig(config);
  deep(normalized.operations, snap.operations,
    `snapshot ${min}-${max}: operations survive normalization`);
  deep(normalized.range, snap.range,
    `snapshot ${min}-${max}: range survives the selector floor`);
  eq(normalized.independentAnswers, snap.independentAnswers,
    `snapshot ${min}-${max}: independent answers survive`);
  deep(asLive(snap), snap,
    `snapshot ${min}-${max}: materialize round-trips`);
}

/* ---- the guards: no preset can empty the panel ---- */
for (const [min, max] of PAIRS) {
  const wq = AP.snapshotFor(min, max).wordQuest;
  const tag = `guards ${min}-${max}`;
  ok(AP.SUBJECTS.some((s) => wq.categories[s]),
    `${tag}: at least one subject stays on`);
  const status = SolveSession.gameStatus(wq.categories,
    { solve: true, explore: true });
  ok(status.find((g) => g.id === 'solve').on,
    `${tag}: Solve shows in play`);
  ok(Object.values(wq.countOperations).some(Boolean),
    `${tag}: a counting part stays on`);
  ok(Object.values(wq.shapesOperations).some(Boolean),
    `${tag}: a shapes part stays on`);
  ok(Object.values(wq.operations).some(Boolean),
    `${tag}: a words part stays on`);
}

/* ---- Power / Inverse follow Arithmetic, and not before 5 ---- */
for (const age of AP.AGES) {
  const snap = AP.snapshotFor(age, age);
  const mathOps = snap.wordQuest.categories.arithmetic
    ? QP.enabledOperations({ operations: snap.operations }) : [];
  const elig = PlannerTable.guidedEligibility(QR, snap.range, mathOps);
  eq(elig.power, age >= 5, `age ${age}: Power eligible iff 5+`);
  eq(elig.pair, age >= 5, `age ${age}: Inverse pair eligible iff 5+`);
}

/* ---- the derivation ---- */
for (const [min, max] of PAIRS) {
  deep(AP.derive(asLive(AP.snapshotFor(min, max))), { min, max },
    `derive: ${min}–${max} reads as itself`);
}
{
  const seen = new Map();
  for (const [min, max] of PAIRS) {
    const key = JSON.stringify(AP.snapshotFor(min, max));
    ok(!seen.has(key),
      `derive: snapshot ${min}–${max} is distinct from ${seen.get(key)}`);
    seen.set(key, `${min}–${max}`);
  }
}
{
  const custom = AP.snapshotFor(4, 4);
  custom.wordQuest.counting.encoding = { lower: 0, upper: 9 };
  eq(AP.derive(asLive(custom)), null,
    'derive: one narrowed range reads Custom');
  eq(AP.labelFor(null), 'Custom', 'label: Custom');
  eq(AP.labelFor({ min: 5, max: 5 }), 'Age 5', 'label: single');
  eq(AP.labelFor({ min: 4, max: 6 }), 'Ages 4\u20136', 'label: span');
}

/* ---- the span merge ---- */
{
  const span = AP.snapshotFor(4, 6);
  eq(span.independentAnswers, false,
    'span 4–6: independent answers follow the youngest');
  eq(span.range.upper, 50,
    'span 4–6: arithmetic ceilings follow the oldest');
  eq(span.wordQuest.counting.encoding.upper, 10,
    'span 4–6: the counting ceiling follows the youngest');
  deep(span.wordQuest.categories,
    { arithmetic: true, counting: true, words: true, shapes: true },
    'span 4–6: subjects are the union');
  eq(span.wordQuest.maxSounds, 4,
    'span 4–6: word encoding ceiling follows the oldest');
}

/* ---- the tap rule ---- */
deep(AP.tapTarget(null, 4), { min: 4, max: 4 }, 'tap: from Custom, one age');
deep(AP.tapTarget({ min: 4, max: 4 }, 6), { min: 4, max: 6 },
  'tap: a second age widens to a span');
deep(AP.tapTarget({ min: 4, max: 6 }, 3), { min: 3, max: 3 },
  'tap: below the span selects that age alone');
deep(AP.tapTarget({ min: 4, max: 6 }, 4), { min: 4, max: 4 },
  'tap: the low end selects that age alone');
deep(AP.tapTarget({ min: 4, max: 6 }, 6), { min: 6, max: 6 },
  'tap: the high end selects that age alone');
deep(AP.tapTarget({ min: 4, max: 6 }, 7), { min: 7, max: 7 },
  'tap: above the span selects that age alone');
deep(AP.tapTarget({ min: 4, max: 6 }, 5), { min: 5, max: 5 },
  'tap: inside selects that age alone');
deep(AP.tapTarget({ min: 3, max: 7 }, 3), { min: 3, max: 3 },
  'tap: the widest span\u2019s low end selects that age alone');
deep(AP.tapTarget({ min: 3, max: 7 }, 7), { min: 7, max: 7 },
  'tap: the widest span\u2019s high end selects that age alone');
eq(AP.tapTarget({ min: 4, max: 4 }, 4), null,
  'tap: the lit age itself changes nothing');
deep(AP.tapTarget(AP.tapTarget({ min: 4, max: 6 }, 3), 5),
  { min: 3, max: 5 },
  'tap: a new span from a span costs exactly two taps');
deep(AP.tapTarget(AP.tapTarget({ min: 4, max: 4 }, 6), 6),
  { min: 6, max: 6 },
  'tap: switching a single age costs two taps (span, then collapse)');
deep(AP.tapTarget(AP.tapTarget(AP.tapTarget(
  { min: 4, max: 4 }, 6), 7), 6), { min: 6, max: 7 },
  'tap: a span leaving out the lit age costs three (add, collapse, span)');

/* ---- the panel drive ---- */
const { boot, CONFIG } =
  require('./test-helpers/word-quest-settings-harness.cjs');
const readFile = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

function bootAge(url, opts) {
  const dom = boot(url, opts);
  dom.window.eval(readFile('age-presets.js'));
  dom.window.eval(readFile('parent-age.js'));
  return dom;
}
function liveSnapshot(dom) {
  const w = dom.window;
  const config = w.QuestProfiles.loadConfig(w.location.pathname).config;
  return w.AgePresets.materialize(config, w.WordQuestSettings.read());
}
function stateText(dom) {
  return dom.window.document.querySelector('[data-age-state]').textContent;
}
function chipOn(dom, age) {
  return dom.window.document
    .querySelector(`[data-age-chip="${age}"]`)
    .getAttribute('aria-pressed') === 'true';
}

{
  const dom = bootAge('https://mathachoo.com/test/index.html',
    { seedConfig: CONFIG });
  const doc = dom.window.document;
  eq(doc.querySelectorAll('[data-age-chip]').length, 5,
    'panel: five age chips');
  eq(stateText(dom), 'Custom',
    'panel: the untouched defaults read Custom');
  doc.querySelector('[data-age-chip="4"]').click();
  deep(liveSnapshot(dom), AP.snapshotFor(4, 4),
    'panel: tapping 4 writes the age 4 snapshot');
  eq(stateText(dom), 'Age 4', 'panel: age 4 lit after the tap');
  ok(chipOn(dom, 4) && !chipOn(dom, 5) && !chipOn(dom, 3),
    'panel: only chip 4 is pressed');
  eq(doc.querySelector('[data-cat-toggle="words"]').checked, false,
    'panel: the Words card below shows off');
  eq(doc.querySelector('[data-cat-toggle="counting"]').checked, true,
    'panel: the Counting card below shows on');
  eq(doc.querySelector('[data-countenc-output="upper"]').textContent, '10',
    'panel: the counting range below shows 10');
  const wordsToggle = doc.querySelector('[data-cat-toggle="words"]');
  wordsToggle.checked = true;
  wordsToggle.dispatchEvent(new dom.window.Event('change',
    { bubbles: true }));
  eq(stateText(dom), 'Custom',
    'panel: one manual change below reads Custom');
  ok(!chipOn(dom, 4), 'panel: the chip un-lights on the manual change');
  doc.querySelector('[data-age-chip="5"]').click();
  eq(stateText(dom), 'Age 5', 'panel: tapping 5 re-lights as Age 5');
  eq(doc.querySelector('[data-range-output="upper"]').textContent, '20',
    'panel: the main range below shows 20 at age 5');
  eq(doc.querySelector('[data-sub-output="upper"]').textContent, '20',
    'panel: the subtraction range below shows 20 at age 5');
  eq(doc.querySelector('[data-dec-output="upper"]').textContent, '4',
    'panel: the word decoding span below shows 4 at age 5');
  eq(doc.querySelector('[data-operation="cancellation"]').checked, true,
    'panel: the subtraction switch below shows on at age 5');
  eq(doc.querySelector('[data-independent-answers]').checked, false,
    'panel: independent answers below show off at age 5');
  ok(Array.prototype.slice
    .call(doc.querySelectorAll('[data-shape-op-toggle]'))
    .every((t) => t.checked),
    'panel: both shapes switches below show on at age 5');
  eq(doc.querySelector('[data-game-state="solve"]').textContent, 'On',
    'panel: the Solve game row below shows On at age 5');
  doc.querySelector('[data-age-chip="6"]').click();
  eq(stateText(dom), 'Ages 5\u20136', 'panel: a second tap spans 5–6');
  ok(chipOn(dom, 5) && chipOn(dom, 6) && !chipOn(dom, 4),
    'panel: chips 5 and 6 pressed, 4 not');
  eq(liveSnapshot(dom).independentAnswers, false,
    'panel: the span holds independent answers off (youngest)');
  doc.querySelector('[data-age-chip="6"]').click();
  eq(stateText(dom), 'Age 6',
    'panel: tapping an end of the span picks that age alone');
  eq(liveSnapshot(dom).independentAnswers, true,
    'panel: age 6 alone turns independent answers on');
  dom.window.close();
}

/* ---- apply leaves the uncovered fields alone ---- */
{
  const seed = { version: 2,
    operations: { addition: true, cancellation: true },
    modes: { guided: false, free: false },
    theme: 'mermaids', soundAllowed: false };
  const dom = bootAge('https://mathachoo.com/test/index.html',
    { seedConfig: seed });
  const doc = dom.window.document;
  doc.querySelector('[data-age-chip="7"]').click();
  const config = dom.window.QuestProfiles
    .loadConfig(dom.window.location.pathname).config;
  eq(config.theme, 'mermaids', 'uncovered: the world is not written');
  eq(config.soundAllowed, false, 'uncovered: sound is not written');
  eq(config.modes.free, false,
    'uncovered: the Explore toggle is not written');
  eq(config.modes.guided, true, 'covered: Solve is written on');
  dom.window.close();
}

/* ---- the state links ---- */
{
  const dom = bootAge('https://mathachoo.com/test/index.html#agePreset=4',
    { seedConfig: CONFIG });
  eq(stateText(dom), 'Age 4', 'link #agePreset=4: age 4 applied');
  eq(dom.window.document.querySelector('.parent-settings').open, true,
    'link #agePreset=4: the panel opens on the state');
  dom.window.close();
}
{
  const dom = bootAge('https://mathachoo.com/test/index.html#agePreset=4-6',
    { seedConfig: CONFIG });
  eq(stateText(dom), 'Ages 4\u20136', 'link #agePreset=4-6: the span applied');
  ok(chipOn(dom, 4) && chipOn(dom, 5) && chipOn(dom, 6),
    'link #agePreset=4-6: chips 4, 5 and 6 lit');
  dom.window.close();
}
{
  const dom = bootAge(
    'https://mathachoo.com/test/index.html#agePreset=custom',
    { seedConfig: CONFIG });
  eq(stateText(dom), 'Custom', 'link #agePreset=custom: Custom showing');
  eq(dom.window.document
    .querySelector('[data-countenc-output="upper"]').textContent, '9',
    'link #agePreset=custom: the narrowed range is the one change');
  dom.window.close();
}
{
  const dom = bootAge('https://mathachoo.com/index.html#agePreset=4',
    { seedConfig: CONFIG });
  eq(stateText(dom), 'Custom',
    'link on production: the fragment is ignored, nothing applied');
  dom.window.close();
}

console.log('age-presets: ' + checks + ' checks passed');
