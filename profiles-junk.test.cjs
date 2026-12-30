/* node profiles-junk.test.cjs — junk-input attack on
 * profiles.js normalizeConfig (pure Node). The producer side of
 * the range contract quest-range.test.cjs pins on the consumer
 * side: whatever arrives at the door — a stored JSON string from
 * an older app version, settings values that arrive as text, or
 * an in-memory value of any shape — the normalized config that
 * comes out must ALWAYS satisfy the documented contract:
 *
 *   - every field present, no extras;
 *   - version exactly 2;
 *   - operations/modes flag pairs, all boolean, at least one on;
 *   - theme one of the known themes;
 *   - range bounds finite integers (never strings, never NaN),
 *     0 <= lower <= upper <= 100;
 *   - guided ranges have upper >= 1, and with addition enabled
 *     the feasibility floor holds (upper >= 2 * max(1, lower));
 *   - needsResolution, when present, carries two well-formed
 *     operation rows, each with at least one operation on.
 *
 * Cases are generated deterministically (seeded) from junk pools
 * plus hand-listed legacy fixtures, and every output is also
 * checked for idempotence and for a save/load round-trip, which
 * is the path the app itself relies on. Behavioural coverage of
 * specific migrations lives in profiles.test.cjs and
 * parent-config.test.cjs; this suite's one question is whether
 * ANY input can make the output break the contract. */
const assert = require('node:assert/strict');
const P = require('./profiles.js');

let cases = 0;

/* Deterministic PRNG (mulberry32): the same corpus every run. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(0xC0FFEE);
function pick(pool) { return pool[Math.floor(rand() * pool.length)]; }

/* One shared fake storage for the save/load round-trip. */
const store = new Map();
const storage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};

const REQUIRED_KEYS = ['version', 'operations', 'modes',
  'independentAnswers', 'soundAllowed', 'theme', 'range'];

function assertFlags(flags, keys, label, atLeastOne) {
  assert.deepEqual(Object.keys(flags).sort(), keys.slice().sort(),
    `${label}: flag keys`);
  for (const key of keys) {
    assert.equal(typeof flags[key], 'boolean', `${label}: ${key} boolean`);
  }
  /* Operations may stand both-off (Matt, 2026-12-29): a parent
   * who keeps only Counting on stores both arithmetic
   * operations off on purpose, and the settings toggle groups
   * hold the at-least-one rule — normalization must not heal
   * the parent's choice away. Modes keep the floor here. */
  if (atLeastOne !== false) {
    assert.ok(keys.some(k => flags[k]), `${label}: at least one flag on`);
  }
}

function assertContract(out, label) {
  assert.ok(out && typeof out === 'object' && !Array.isArray(out),
    `${label}: output is an object`);
  for (const key of Object.keys(out)) {
    assert.ok(REQUIRED_KEYS.includes(key) || key === 'needsResolution',
      `${label}: no extra key ${key}`);
  }
  for (const key of REQUIRED_KEYS) {
    assert.ok(key in out, `${label}: ${key} present`);
  }
  assert.equal(out.version, 2, `${label}: version`);
  assertFlags(out.operations, ['addition', 'cancellation'],
    `${label} operations`, false);
  assertFlags(out.modes, ['guided', 'free'], `${label} modes`);
  assert.equal(typeof out.independentAnswers, 'boolean',
    `${label}: independentAnswers boolean`);
  assert.equal(typeof out.soundAllowed, 'boolean',
    `${label}: soundAllowed boolean`);
  assert.ok(['cars', 'mermaids'].includes(out.theme),
    `${label}: known theme`);
  assert.deepEqual(Object.keys(out.range).sort(), ['lower', 'upper'],
    `${label}: range keys`);
  const { lower, upper } = out.range;
  for (const [name, v] of [['lower', lower], ['upper', upper]]) {
    assert.equal(typeof v, 'number', `${label}: range.${name} is a number`);
    assert.ok(Number.isFinite(v), `${label}: range.${name} finite`);
    assert.ok(Number.isInteger(v), `${label}: range.${name} integer`);
  }
  assert.ok(lower >= 0, `${label}: lower >= 0`);
  assert.ok(upper <= 100, `${label}: upper <= 100`);
  assert.ok(lower <= upper, `${label}: lower <= upper`);
  if (out.modes.guided) {
    assert.ok(upper >= 1, `${label}: guided upper >= 1`);
    if (out.operations.addition) {
      assert.ok(upper >= 2 * Math.max(1, lower),
        `${label}: addition feasibility floor`);
    }
  }
  if ('needsResolution' in out) {
    const nr = out.needsResolution;
    assert.deepEqual(Object.keys(nr).sort(), ['play', 'quest'],
      `${label}: needsResolution keys`);
    assertFlags(nr.quest, ['addition', 'cancellation'],
      `${label} needsResolution.quest`);
    assertFlags(nr.play, ['addition', 'cancellation'],
      `${label} needsResolution.play`);
  }
  /* The app's own reliance: a normalized config re-normalizes to
   * itself, as a value and as stored JSON, and survives the
   * save/load round-trip unchanged. */
  assert.deepEqual(P.normalizeConfig(out), out, `${label}: idempotent`);
  assert.deepEqual(P.normalizeConfig(JSON.stringify(out)), out,
    `${label}: idempotent via JSON`);
  assert.deepEqual(P.saveConfig('/', 'default', out, storage), out,
    `${label}: saveConfig returns the same config`);
  assert.deepEqual(P.loadConfig('/', storage).config, out,
    `${label}: loadConfig round-trips the same config`);
}

function attack(raw, name, legacy, label) {
  cases++;
  assertContract(P.normalizeConfig(raw, name, legacy),
    label || `case ${cases}`);
}

/* ---- Scalar junk pools ------------------------------------------ */
const SCALAR_JUNK = [
  0, 1, 2, 5, 20, 50, 99, 100, 101, 250, -1, -100, 3.7, -0.4, 0.5,
  NaN, Infinity, -Infinity,
  '0', '7', '20', '100', '101', '-3', '3.9', ' 42 ', '', ' ', 'abc',
  '10px', '1e2', '0x10', 'NaN', 'Infinity',
  null, undefined, true, false,
  [], [7], [1, 2], {}, { lower: 3 }, { valueOf: () => 33 }
];
const BOUND_POOL = [
  0, 1, 2, 9, 10, 20, 49, 50, 51, 99, 100, 101, 200, -5, 4.6,
  NaN, Infinity, '0', '15', '100', 'abc', '', null, undefined, true, [30]
];

/* Range cross-product: every bound pair, rotating the guided /
 * operations context so the floor and the guided-upper rules are
 * exercised from several sides. */
const CONTEXTS = [
  {},
  { modes: { guided: false, free: true } },
  { operations: { addition: false, cancellation: true } },
  { operations: { addition: true, cancellation: false },
    modes: { guided: true, free: false } }
];
BOUND_POOL.forEach((lv, i) => {
  BOUND_POOL.forEach((uv, j) => {
    const ctx = CONTEXTS[(i + j) % CONTEXTS.length];
    attack({ version: 2, ...ctx, range: { lower: lv, upper: uv } },
      'default', undefined, `range ${String(lv)}..${String(uv)} ctx${(i + j) % CONTEXTS.length}`);
  });
});

/* Whole-input junk: nothing object-like at all, broken JSON, and
 * JSON of the wrong thing. */
for (const raw of [
  null, undefined, 0, 42, -1, true, false, NaN, Infinity,
  '', ' ', 'cars', '{bad json', '{"version":2', 'null', '42',
  '"cars"', '[1,2]', '{}', '[]', [], [1, 2], {},
  '{"__proto__":{"polluted":true}}'
]) {
  attack(raw, 'default', undefined, `whole-input ${String(raw)}`);
}

/* Structured random v2-shaped configs: each field independently
 * drawn from junk, present only most of the time. Run as values;
 * every third also as a JSON string (the stored form). */
const FLAG_JUNK = [true, false, 'yes', 'no', 1, 0, null, undefined, [], {}];
function junkFlags(keys) {
  const out = {};
  for (const key of keys) {
    if (rand() < 0.85) out[key] = pick(FLAG_JUNK);
  }
  return out;
}
function junkFieldValue(field) {
  switch (field) {
    case 'operations': return pick([junkFlags(['addition', 'cancellation']),
      true, null, [], 'both', 42]);
    case 'modes': return pick([junkFlags(['guided', 'free']),
      false, null, [], 'guided', 0]);
    case 'independentAnswers': case 'soundAllowed':
      return pick(FLAG_JUNK);
    case 'theme': return pick(['cars', 'mermaids', 'bogus', '', 'CARS',
      null, undefined, 42, [], {}]);
    case 'range': return pick([
      { lower: pick(SCALAR_JUNK), upper: pick(SCALAR_JUNK) },
      { lower: pick(SCALAR_JUNK) },
      { upper: pick(SCALAR_JUNK) },
      {}, pick(SCALAR_JUNK), 'wide', [0, 20], null]);
    case 'needsResolution': return pick([
      { quest: junkFlags(['addition', 'cancellation']),
        play: junkFlags(['addition', 'cancellation']) },
      { quest: junkFlags(['addition', 'cancellation']) },
      { quest: null, play: null }, 'pending', 42, null]);
    default: return pick(SCALAR_JUNK);
  }
}
const V2_FIELDS = ['operations', 'modes', 'independentAnswers',
  'soundAllowed', 'theme', 'range', 'needsResolution'];
for (let n = 0; n < 500; n++) {
  const raw = { version: pick([2, 2, 2, '2', 3, null]) };
  for (const field of V2_FIELDS) {
    if (rand() < 0.8) raw[field] = junkFieldValue(field);
  }
  attack(raw, 'default', undefined, `structured #${n}`);
  if (n % 3 === 0) {
    attack(JSON.stringify(raw), 'default', undefined,
      `structured-json #${n}`);
  }
}

/* Legacy fixtures: shapes an older app version actually saved —
 * the per-mode operation matrix (rows matching, differing, one
 * group only, junk rows), pre-v2 version fields, and v2 configs
 * missing fields that did not exist yet. */
const LEGACY_FIXTURES = [
  { quest: { addition: true, cancellation: false },
    play: { addition: false, cancellation: true } },
  { quest: { addition: true, cancellation: true },
    play: { addition: true, cancellation: true } },
  { quest: { addition: false, cancellation: true },
    play: { addition: false, cancellation: true } },
  { quest: { addition: false, cancellation: false },
    play: { addition: false, cancellation: false } },
  { quest: { addition: false, cancellation: false },
    play: { addition: true, cancellation: false } },
  { quest: { addition: true } },
  { play: { cancellation: false } },
  { quest: {} }, { play: {} }, { quest: {}, play: {} },
  { quest: 'junk', play: [] },
  { quest: { addition: 'no', cancellation: 1 }, play: null },
  { quest: { addition: true, cancellation: true, extra: true },
    play: { addition: true, cancellation: true } },
  { version: 1, range: { lower: 5, upper: 30 } },
  { version: 1, operations: { addition: false, cancellation: true } },
  { version: '2', range: { lower: 5, upper: 30 } },
  { version: 3, theme: 'mermaids' },
  { version: 2 },
  { version: 2, range: { lower: 5 } },
  { version: 2, range: { upper: 30 } },
  { version: 2, operations: { addition: false } },
  { version: 2, modes: { free: true } },
  { version: 2, theme: 'mermaids' },
  '{"version":2,"range":{"lower":"5","upper":"15"}}',
  '{"version":2,"range":{"lower":1e999,"upper":5}}',
  '{"version":2,"operations":{"addition":false,"cancellation":false}}',
  '{"quest":{"addition":true,"cancellation":false},"play":{"addition":true,"cancellation":true}}',
  '{"level":"easy"}'
];
for (const raw of LEGACY_FIXTURES) {
  attack(raw, 'default', undefined, `legacy fixture ${JSON.stringify(raw)}`);
}

/* The legacy level hint and the profile name are inputs too:
 * cross a few raws with every plausible hint/name junk. */
const HINTS = [undefined, null, {}, { level: 'easy' },
  { level: 'medium' }, { level: 'big' }, { level: 'bogus' },
  { level: 42 }, { level: null }, { level: ['easy'] },
  'easy', 42, true];
const NAMES = ['default', 'ayan', 'aliya', 'bogus', '', null,
  undefined, 42, {}, []];
for (const raw of [null, { version: 2, range: { lower: '8', upper: '12' } },
    { quest: { addition: true, cancellation: false },
      play: { addition: false, cancellation: true } }]) {
  for (const legacy of HINTS) attack(raw, 'default', legacy,
    `hint ${JSON.stringify(legacy)}`);
  for (const name of NAMES) attack(raw, name, undefined,
    `name ${String(name)}`);
}

console.log(`Profiles junk passed: ${cases} cases — normalizeConfig output contract held for every generated and fixture input (shape, finite integer bounds, ordering, clamping, feasibility floor, idempotence, save/load round-trip).`);
