'use strict';
/* Age bands + remembered graduation (the age-presets audit,
 * 2026-12-31): a preset places the child in a WORKING BAND —
 * the rotation seeds its opening trio from the band's entry
 * rung and refills from the band — and per-item graduation
 * PERSISTS across play sessions, so Tuesday starts where
 * Monday ended. Matt's fear, named in plain words as this
 * suite's Part 5: "the kid always gets the same type of
 * experience" — two fresh sessions on different days at the
 * same age must provably NOT be the same experience.
 *
 * Run: NODE_PATH=<jsdom> node age-band-scheduler.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => {
  assert.deepEqual(JSON.parse(JSON.stringify(a)),
    JSON.parse(JSON.stringify(b)), m); checks++;
};
const ok = (v, m) => { assert.ok(v, m); checks++; };

const AP = require('./age-presets.js');
const CountingBank = require('./counting-bank.js');
const ReadingWords = require('./reading-words.js');
const ShapesBank = require('./shapes-bank.js');
const QP = require('./profiles.js');

const readFile = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
/* rotation-progress.js is filtered in only when it exists, so
 * this suite also runs against the pre-change tree — where it
 * must FAIL on its assertions (the negative control), not on a
 * missing file. The session creators treat its absence as
 * "no persistence", exactly as a page without the script does. */
const FILES = ['counting-bank.js', 'reading-words.js', 'shapes-bank.js',
  'reading-rotation.js', 'rotation-progress.js', 'age-presets.js',
  'counting-session.js', 'reading-session.js', 'shapes-session.js']
  .filter((f) => fs.existsSync(path.join(__dirname, f)));

/* One browser window over a shared localStorage-shaped store:
 * a new window over the same store is a new day. */
function makeWindow(store) {
  const dom = new JSDOM('', {
    url: 'https://mathachoo.com/test/count-quest.html',
    runScripts: 'dangerously' });
  const w = dom.window;
  let seed = 1234567;
  let forced = null;
  w.Math.random = () => {
    if (forced !== null) return forced;
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  /* The rotations capture Math.random at creation, so a test
   * forces later draws through this hook, not by replacing
   * Math.random (which the captured reference would not see). */
  w.__forceRandom = (v) => { forced = v; };
  const stub = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
    clear: () => { store.clear(); },
    key: (i) => Array.from(store.keys())[i] || null,
    get length() { return store.size; },
  };
  Object.defineProperty(w, 'localStorage', { value: stub });
  for (const f of FILES) w.eval(readFile(f));
  return w;
}

function ageSettings(age) {
  return JSON.parse(JSON.stringify(AP.snapshotFor(age, age).wordQuest));
}
function useSettings(w, settings) {
  w.WordQuestSettings = { read: () => settings };
}
function freshSessions(w) {
  return {
    wordsEnc: w.ReadingSession.create({ scenario: 'fresh' }, 'encoding'),
    wordsDec: w.ReadingSession.create({ scenario: 'decode' }, 'decoding'),
    countEnc: w.CountingSession.create({ scenario: 'fresh' }, 'encoding'),
    countDec: w.CountingSession.create({ scenario: 'decode' }, 'decoding'),
    shapes: w.ShapesSession.create(null),
  };
}
const trio = (rotation) => rotation.active.map((e) => e.id);

/* Drive an item to graduation through the rotation's own
 * record door: three banked clean completions per stage,
 * four stages. A stage-5 entry is never driven here. */
function graduate(rotation, id) {
  for (let i = 0; i < 40 && !rotation.retired.includes(id); i++) {
    const e = rotation.entry(id);
    ok(e, `graduate: ${id} is active while being driven`);
    eq(e.stage < 5, true, `graduate: ${id} driven below stage 5`);
    rotation.record(id, { firstTap: true, naked: false });
  }
  ok(rotation.retired.includes(id), `graduate: ${id} retired`);
}
function promote(rotation, id, times) {
  for (let i = 0; i < times; i++) {
    rotation.record(id, { firstTap: true, naked: false });
  }
}

/* ================= Part 1 — the preset expansion ==============
 * Pin (e): today's settings fields are byte-identical to the
 * pre-change table for every age; the ONLY addition is the
 * working-band field, and it round-trips through both stores
 * (materialize + derive) like every other field. */
const EXPECTED = {
  3: { arith: 5, count: 5, enc: 3, dec: 3, independent: false },
  4: { arith: 10, count: 10, enc: 3, dec: 3, independent: false },
  5: { arith: 20, count: 20, enc: 3, dec: 4, independent: false },
  6: { arith: 50, count: 30, enc: 4, dec: 5, independent: true },
  7: { arith: 100, count: 50, enc: 5, dec: 5, independent: true },
};
for (const age of AP.AGES) {
  const snap = AP.snapshotFor(age, age);
  const x = EXPECTED[age];
  eq(snap.range.upper, x.arith, `age ${age}: arithmetic ceiling unchanged`);
  eq(snap.wordQuest.counting.encoding.upper, x.count,
    `age ${age}: counting ceiling unchanged`);
  eq(snap.wordQuest.maxSounds, x.enc, `age ${age}: word encoding span unchanged`);
  eq(snap.wordQuest.decoding.maxSounds, x.dec,
    `age ${age}: word decoding span unchanged`);
  eq(snap.independentAnswers, x.independent,
    `age ${age}: independent answers unchanged`);
  ok(snap.wordQuest.bands, `age ${age}: the snapshot carries working bands`);
}
{
  const b7 = AP.snapshotFor(7, 7).wordQuest.bands;
  eq(b7.counting.encoding, 'c5', 'age 7: counting encoding band is rung c5');
  eq(b7.counting.decoding, 'c5d', 'age 7: counting decoding band is rung c5d');
  deep(b7.words.encoding, ['w4', 'w5', 'w6'],
    'age 7: word building band is w4–w6 (4–5 sounds)');
  deep(b7.words.decoding, ['w5', 'w6', 'w7'],
    'age 7: word reading band runs one band ahead, w5–w7 (5–6 sounds)');
  deep(b7.shapes, ['stage-1', 'stage-2'],
    'age 7: shapes band is Stage 1 with Stage 2 declared above it');
  const b5 = AP.snapshotFor(5, 5).wordQuest.bands;
  eq(b5.counting.encoding, 'c3', 'age 5: counting band softened to rung c3');
  deep(b5.words.decoding, ['w1', 'w2', 'w3'],
    'age 5: word reading band is w1–w3');
  const span = AP.snapshotFor(4, 7).wordQuest.bands;
  eq(span.counting.encoding, 'c2',
    'span 4–7: the counting band follows the youngest, like its ceiling');
  deep(span.words.encoding, ['w4', 'w5', 'w6'],
    'span 4–7: the word band follows the oldest, like its ceilings');
}
/* The round trip: a snapshot read back as a live record
 * materializes to itself (bands included) and derives. */
for (const [min, max] of [[3, 3], [4, 4], [5, 5], [6, 6], [7, 7],
  [3, 7], [4, 6], [5, 7]]) {
  const snap = AP.snapshotFor(min, max);
  const config = { modes: { guided: snap.guided, free: true },
    operations: snap.operations,
    independentAnswers: snap.independentAnswers, range: snap.range };
  deep(AP.materialize(config, snap.wordQuest), snap,
    `materialize round-trips ${min}–${max}, bands included`);
  deep(AP.derive(AP.materialize(config, snap.wordQuest)), { min, max },
    `derive: ${min}–${max} still reads as itself`);
}
/* The arithmetic ladder is data only (dealing untouched):
 * its problem ceilings equal the table's, and its fluency
 * bands carry the audit's softening — age 5 fluent within 10
 * inside problems to 20; age 7 fluent within 20 inside
 * problems to 100. */
{
  eq(AP.ARITHMETIC_LADDER.a5.problems, 20, 'arithmetic ladder: age 5 problems to 20');
  eq(AP.ARITHMETIC_LADDER.a5.fluency, 10,
    'arithmetic ladder: age 5 fluency band is within 10 (the softening, as data)');
  eq(AP.ARITHMETIC_LADDER.a7.problems, 100, 'arithmetic ladder: age 7 problems to 100');
  eq(AP.ARITHMETIC_LADDER.a7.fluency, 20,
    'arithmetic ladder: age 7 fluency band is within 20');
  for (const age of AP.AGES) {
    eq(AP.ARITHMETIC_LADDER['a' + age].problems, EXPECTED[age].arith,
      `arithmetic ladder: age ${age} problems equal the preset ceiling`);
  }
}
/* Ladder integrity: every rung a preset names exists in its
 * bank's ladder, and every rung's items are real bank items. */
{
  const seen = { counting: new Set(), words: new Set(), shapes: new Set() };
  for (const age of AP.AGES) {
    const b = AP.snapshotFor(age, age).wordQuest.bands;
    seen.counting.add(b.counting.encoding);
    seen.counting.add(b.counting.decoding);
    b.words.encoding.forEach((r) => seen.words.add(r));
    b.words.decoding.forEach((r) => seen.words.add(r));
    b.shapes.forEach((r) => seen.shapes.add(r));
  }
  for (const id of seen.counting) {
    ok(CountingBank.LADDER.rungs[id], `counting rung ${id} exists`);
    ok(CountingBank.LADDER.itemsFor(id).length >= 3,
      `counting rung ${id} holds at least a trio`);
  }
  for (const id of seen.words) {
    ok(ReadingWords.LADDER.rungs[id], `words rung ${id} exists`);
  }
  for (const id of seen.shapes) {
    ok(ShapesBank.LADDER.rungs[id], `shapes rung ${id} exists`);
  }
  deep(CountingBank.LADDER.itemsFor('c5').slice(0, 3), ['15', '16', '17'],
    'counting rung c5 enters at 15');
  deep(CountingBank.LADDER.itemsFor('c5d').slice(0, 3), ['33', '34', '35'],
    'counting rung c5d (reading ahead) enters at 33');
  deep(ReadingWords.LADDER.itemsFor(['w4']), ['taco', 'hammer', 'train'],
    'words rung w4 is the 4-sound plain+digraph band');
  deep(ReadingWords.LADDER.itemsFor(['w5']).slice(0, 3),
    ['frog', 'crab', 'drum'], 'words rung w5 enters at the blends');
}
/* The persisted record's key derivation matches the profile
 * store's own environment rule, per environment, and carries
 * the profile segment the config key carries — siblings on
 * one device hold separate records. */
if (fs.existsSync(path.join(__dirname, 'rotation-progress.js'))) {
  const RP = require('./rotation-progress.js');
  eq(RP.keyFor('/test/count-quest.html', 'ayan'),
    'mathachoo:rotation-progress:' + QP.environmentFor('/test/count-quest.html') + ':ayan',
    'progress key: test environment + profile segments match profiles');
  eq(RP.keyFor('/count-quest.html'),
    'mathachoo:rotation-progress:' + QP.environmentFor('/count-quest.html') + ':default',
    'progress key: production environment, default profile');
}

/* ================= Part 2 — age 7 opens at the band ==========
 * Pin (a): a fresh age-7 session does NOT open with cat/dog/sun
 * or 1/2/3. It opens at the age-7 band's entry rung. */
{
  const store = new Map();
  const w = makeWindow(store);
  useSettings(w, ageSettings(7));
  const s = freshSessions(w);
  deep(trio(s.wordsEnc.rotation), ['taco', 'hammer', 'train'],
    'age 7 word building opens at the band entry: taco, hammer, train');
  deep(trio(s.wordsDec.rotation), ['frog', 'crab', 'drum'],
    'age 7 word reading opens one band ahead: frog, crab, drum');
  deep(trio(s.countEnc.rotation), ['15', '16', '17'],
    'age 7 counting (count the pile) opens at piles of 15, 16, 17');
  deep(trio(s.countDec.rotation), ['33', '34', '35'],
    'age 7 counting (find this many) opens half a band ahead: 33, 34, 35');
  ok(!trio(s.wordsEnc.rotation).includes('cat'),
    'age 7 word building does NOT open with cat');
  ok(!trio(s.countEnc.rotation).includes('1'),
    'age 7 counting does NOT open with 1');
  eq(s.wordsEnc.rotation.openingId, 'taco',
    'age 7 word building: the first deal is the band entry word');
  eq(s.countEnc.rotation.openingId, '15',
    'age 7 counting: the first deal is the band entry pile');
}

/* ================= Part 3 — ages 3–4 still open shallow ======
 * Pin (b): the young ages keep today's shallow-end openings. */
{
  const store = new Map();
  const w = makeWindow(store);
  useSettings(w, ageSettings(4));
  const s4 = freshSessions(w);
  deep(trio(s4.countEnc.rotation), ['1', '2', '3'],
    'age 4 counting still opens at 1, 2, 3');
  deep(trio(s4.wordsDec.rotation), ['cat', 'dog', 'sun'],
    'age 4 word reading still opens at cat, dog, sun');
  deep(trio(s4.shapes.rotation), ['circle', 'square', 'triangle'],
    'age 4 shapes still opens at circle, square, triangle');
  useSettings(w, ageSettings(3));
  const s3 = freshSessions(w);
  deep(trio(s3.countEnc.rotation), ['1', '2', '3'],
    'age 3 counting still opens at 1, 2, 3');
  deep(trio(s3.shapes.rotation), ['circle', 'square', 'triangle'],
    'age 3 shapes opens at circle, square, triangle');
}

/* ================= Part 4 — refills come from the band =======
 * Pin (d): when a slot frees, the refill is drawn from the
 * working band, not uniformly from the whole eligible pool. */
{
  const store = new Map();
  const w = makeWindow(store);
  useSettings(w, ageSettings(7));
  const s = freshSessions(w);
  const cr = s.countEnc.rotation;
  graduate(cr, '15');
  const fresh = cr.active.filter((e) => e.stage === 1)
    .map((e) => e.id);
  ok(fresh.length >= 1, 'counting: a fresh item refilled the freed slot');
  for (const id of fresh) {
    const n = Number(id);
    ok(n >= 15 && n <= 50,
      `counting refill ${id} is inside the age-7 band (15–50)`);
  }
  const wr = s.wordsEnc.rotation;
  graduate(wr, 'taco');
  const wFresh = wr.active.filter((e) => e.stage === 1).map((e) => e.id);
  ok(wFresh.length >= 1, 'words: a fresh item refilled the freed slot');
  const bandWords = ReadingWords.LADDER.itemsFor(['w4', 'w5', 'w6']);
  for (const id of wFresh) {
    ok(bandWords.includes(id), `word refill ${id} is inside the age-7 band`);
    ok(!['cat', 'dog', 'sun'].includes(id),
      `word refill ${id} is not a shallow-end word`);
  }
}

/* ============ Part 5 — two days are not the same day =========
 * Matt's proof obligation: two fresh sessions on different
 * days at the same age are NOT the same experience.
 * (a) day 2 does not re-open with day 1's opening items;
 * (b) what graduated on day 1 is still graduated on day 2 and
 *     returns only as an occasional naked quick check;
 * (c) day 2's working set resumes where day 1 reached, not at
 *     the band's entry rung again. */
{
  const store = new Map();
  const day1 = makeWindow(store);
  useSettings(day1, ageSettings(7));
  const s1 = freshSessions(day1);
  const open1 = {
    words: trio(s1.wordsEnc.rotation),
    counting: trio(s1.countEnc.rotation),
    shapes: trio(s1.shapes.rotation),
  };
  deep(open1.words, ['taco', 'hammer', 'train'], 'day 1 words opening');
  deep(open1.counting, ['15', '16', '17'], 'day 1 counting opening');
  /* Day 1 play: taco and 15 graduate; hammer and 16 climb a
   * stage; circle graduates. */
  graduate(s1.wordsEnc.rotation, 'taco');
  promote(s1.wordsEnc.rotation, 'hammer', 3);
  graduate(s1.countEnc.rotation, '15');
  promote(s1.countEnc.rotation, '16', 3);
  promote(s1.countDec.rotation, '33', 3);
  graduate(s1.shapes.rotation, 'circle');
  ok(store.size >= 1, 'day 1 wrote the persisted per-item record');

  const day2 = makeWindow(store);
  useSettings(day2, ageSettings(7));
  const s2 = freshSessions(day2);
  /* (a) */
  deep(trio(s2.wordsEnc.rotation) === open1.words, false,
    'the kid does not get the same experience twice: day 2 words differ');
  ok(!trio(s2.wordsEnc.rotation).includes('taco'),
    'day 2 word building does not re-open with taco');
  ok(!trio(s2.countEnc.rotation).includes('15'),
    'day 2 counting does not re-open with the pile of 15');
  ok(!trio(s2.shapes.rotation).includes('circle'),
    'day 2 shapes does not re-open with circle');
  /* (b) */
  ok(s2.wordsEnc.rotation.retired.includes('taco'),
    'day 2: taco is still graduated');
  ok(s2.countEnc.rotation.retired.includes('15'),
    'day 2: the pile of 15 is still graduated');
  ok(s2.shapes.rotation.retired.includes('circle'),
    'day 2: circle is still graduated');
  /* (c) */
  eq(s2.wordsEnc.rotation.entry('hammer').stage, 2,
    'day 2: hammer resumes at stage 2, where day 1 left it');
  eq(s2.countEnc.rotation.entry('16').stage, 2,
    'day 2: the pile of 16 resumes at stage 2');
  /* A restored decoding day keeps the decode link's own
   * flag: its first exercise is dealt, not chanted, exactly
   * as on day 1. (Day 1 banked progress in decoding too, so
   * this session really is a restored one.) */
  eq(s2.countDec.rotation.entry('33').stage, 2,
    'day 2: the pile of 33 resumes at stage 2 in decoding');
  eq(s2.countDec.skipChant, true,
    'day 2 decoding still skips the opening chant');
  eq(s1.countDec.skipChant, true, 'day 1 decoding skips it too');
  /* (b, the return shape) a graduated word comes back only
   * naked: force the retired draw and watch it arrive at
   * stage 5, the quick-check dress. */
  const wr = s2.wordsEnc.rotation;
  day2.__forceRandom(0.1);
  graduate(wr, 'hammer');
  const back = wr.active.find((e) => e.stage === 5);
  ok(back, 'a graduated word returned — at stage 5, the naked check');
  ok(['taco', 'hammer'].includes(back.id),
    'the naked return is one of the graduated words');
}

/* ============ Part 6 — a new age starts a new band ===========
 * The persisted record is keyed to the band and bank it was
 * earned under: change the age and the child starts at the
 * new band, not inside the old one's progress. */
{
  const store = new Map();
  const day1 = makeWindow(store);
  useSettings(day1, ageSettings(7));
  const s1 = freshSessions(day1);
  graduate(s1.countEnc.rotation, '15');
  const day2 = makeWindow(store);
  useSettings(day2, ageSettings(5));
  const s2 = freshSessions(day2);
  deep(trio(s2.countEnc.rotation), ['3', '4', '5'],
    'age 5 counting opens at its own band entry: 3, 4, 5');
  ok(!s2.countEnc.rotation.retired.includes('15'),
    'age 5 does not inherit the age-7 record');
}

/* ====== Part 7 — state links stay deliberate drops ===========
 * A pinned state-link session neither reads nor writes the
 * persisted record: the link's seeded state stands as dealt,
 * and playing it cannot poison tomorrow's session. */
{
  const store = new Map();
  const day1 = makeWindow(store);
  useSettings(day1, ageSettings(7));
  const s1 = freshSessions(day1);
  graduate(s1.wordsEnc.rotation, 'taco');
  const link = day1.ReadingSession.create({ scenario: 'naked' }, 'encoding');
  eq(link.rotation.entry('sun').stage, 5,
    'the naked link seeds its own state, not the record');
  link.rotation.record('sun', { firstTap: true, naked: true });
  const day2 = makeWindow(store);
  useSettings(day2, ageSettings(7));
  const s2 = freshSessions(day2);
  ok(s2.wordsEnc.rotation.retired.includes('taco'),
    'after link play, the record still carries day 1 graduation');
  ok(!s2.wordsEnc.rotation.retired.includes('sun'),
    'link play did not graduate sun in the record');
}

/* ====== Part 8 — siblings hold separate records ==============
 * The record is keyed per profile, as the parent config is:
 * one child's Tuesday must not overwrite the other's. */
{
  const store = new Map();
  const asProfile = (w, name) => {
    w.QuestProfiles = { loadConfig: () => ({ profileName: name }) };
  };
  const dayA = makeWindow(store);
  asProfile(dayA, 'ayan');
  useSettings(dayA, ageSettings(7));
  const sA = freshSessions(dayA);
  graduate(sA.wordsEnc.rotation, 'taco');

  const dayB = makeWindow(store);
  asProfile(dayB, 'aliya');
  useSettings(dayB, ageSettings(7));
  const sB = freshSessions(dayB);
  deep(trio(sB.wordsEnc.rotation), ['taco', 'hammer', 'train'],
    'the second profile opens at the band entry, untouched');
  ok(!sB.wordsEnc.rotation.retired.includes('taco'),
    'the second profile does not inherit the first one\u2019s graduation');
  graduate(sB.wordsEnc.rotation, 'hammer');

  const dayA2 = makeWindow(store);
  asProfile(dayA2, 'ayan');
  useSettings(dayA2, ageSettings(7));
  const sA2 = freshSessions(dayA2);
  ok(sA2.wordsEnc.rotation.retired.includes('taco'),
    'the first profile\u2019s record survived the sibling\u2019s day');
  ok(!sA2.wordsEnc.rotation.retired.includes('hammer'),
    'the sibling\u2019s graduation did not leak into the first profile');
}

console.log(`age-band-scheduler: ${checks} checks passed`);
