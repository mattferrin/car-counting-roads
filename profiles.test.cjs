/* node profiles.test.cjs — profile resolution and parent-config
 * defaults/migration (pure Node). Exhaustive range/config coverage
 * lives in parent-config.test.cjs. */
const assert = require('node:assert/strict');
const P = require('./profiles.js');
let checks = 0;

// One profile only: every path resolves to 'default' (the kid
// environments are gone, so their old paths resolve to default too);
// stored/URL overrides are never honoured.
for (const [path, expected] of [
  ['/', 'default'], ['', 'default'], ['/addition-quest.html', 'default'],
  ['/test/', 'default'], ['/test/addition-quest.html', 'default'],
  ['/ayan/', 'default'], ['/ayan/addition-quest.html', 'default'],
  ['/aliya/', 'default'], ['/aliya/addition-quest.html', 'default'],
  ['/car-counting-roads/ayan/x.html', 'default'],
  ['/car-counting-roads/aliya/x.html', 'default'],
  ['/car-counting-roads/test/x.html', 'default']
]) {
  assert.equal(P.resolveProfile(path), expected, path);
  for (const override of ['ayan', 'aliya', 'default', 'bogus', null, 0, {}]) {
    assert.equal(P.resolveProfile(path, override), expected, `${path} override ignored`);
  }
}
checks++;

// The removed kid profiles no longer exist: their names fall back to
// the one default profile, exactly like any unknown name.
assert.deepEqual(P.getProfile('default'), {
  mentalAnswer: true, strategic: true, objectives: 'none', theme: 'cars',
  defaultRange: { lower: 0, upper: 20 }, defaultIndependentAnswers: true,
  questOperations: ['addition', 'cancellation'], playOperations: ['addition', 'cancellation']
});
for (const bad of ['unknown', 'Ayan', 'ayan', 'aliya', '', null, undefined, 0, {}]) {
  assert.deepEqual(P.getProfile(bad), P.getProfile('default'));
}
checks++;

// Storage keys are distinct per environment (+ profile for config).
// Only two environments remain, so the kid paths share the production
// keys (they resolve to the production environment now).
assert.equal(new Set(['/', '/test/'].map(p => P.storageKeyFor(p))).size, 2);
assert.equal(new Set(['/', '/test/'].map(p => P.levelStorageKeyFor(p))).size, 2);
assert.equal(P.storageKeyFor('/ayan/games.html'), P.storageKeyFor('/games.html'));
assert.equal(P.storageKeyFor('/aliya/games.html'), P.storageKeyFor('/games.html'));
assert.equal(P.configStorageKeyFor('/test/games.html', 'default'), 'quest-config:/test/:default');
assert.equal(P.configStorageKeyFor('/games.html', 'default'), 'quest-config:/:default');
checks++;

// One-time config migration: with no production config stored, the
// first legacy kid-environment config is adopted (ayan before aliya),
// normalized against the default profile, and saved under the
// production key. A stored production config always wins, and no
// other storage migrates.
{
  const store = new Map();
  const storage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };
  const kidConfig = JSON.stringify({ version: 2, theme: 'mermaids', range: { lower: 2, upper: 20 }, independentAnswers: false });
  store.set('quest-config:/aliya/:aliya', kidConfig);
  const adopted = P.loadConfig('/games.html', storage).config;
  assert.equal(adopted.theme, 'mermaids', 'legacy aliya config adopted when nothing else exists');
  assert.equal(adopted.independentAnswers, false, 'adopted config keeps the parent choice');
  assert(store.has('quest-config:/:default'), 'adopted config saved under the production key');
  store.set('quest-config:/ayan/:ayan', JSON.stringify({ version: 2, theme: 'cars', range: { lower: 10, upper: 50 } }));
  store.delete('quest-config:/:default');
  const adoptedAyan = P.loadConfig('/games.html', storage).config;
  assert.equal(adoptedAyan.theme, 'cars', 'ayan config is checked before aliya');
  assert.deepEqual([adoptedAyan.range.lower, adoptedAyan.range.upper], [10, 50], 'ayan range adopted');
  store.set('quest-config:/:default', JSON.stringify({ version: 2, theme: 'cars', range: { lower: 0, upper: 20 } }));
  const own = P.loadConfig('/games.html', storage).config;
  assert.deepEqual([own.range.lower, own.range.upper], [0, 20], 'stored production config wins over legacy keys');
  const testStore = new Map([['quest-config:/ayan/:ayan', kidConfig]]);
  const testStorage = {
    getItem: k => (testStore.has(k) ? testStore.get(k) : null),
    setItem: (k, v) => testStore.set(k, String(v)),
    removeItem: k => testStore.delete(k)
  };
  const testCfg = P.loadConfig('/test/games.html', testStorage).config;
  assert.equal(testCfg.theme, null, 'no migration into the test environment (and the default world is unset — no silent cars)');
  assert(!testStore.has('quest-config:/test/:default'), 'test key untouched by migration');
}
checks++;

// Legacy level names exist only as a migration mapping.
assert.deepEqual(P.LEVEL_RANGES, {
  easy: { lower: 2, upper: 20 },
  medium: { lower: 10, upper: 50 },
  big: { lower: 20, upper: 100 }
});
assert.equal(P.isKnownLevel('easy'), true);
assert.equal(P.isKnownLevel('hard'), false);
assert.equal(P.resolveLevel, undefined);
checks++;

// Normalized config: fresh objects, invariants healed, shared
// profile never mutated.
const fresh1 = P.normalizeConfig(null, 'default');
const fresh2 = P.normalizeConfig(null, 'default');
assert.notEqual(fresh1, fresh2);
fresh1.operations.addition = false;
assert.deepEqual(P.normalizeConfig(null, 'default').operations,
  { addition: true, cancellation: true });
assert.deepEqual(P.enabledQuestOperations(fresh2), ['addition', 'cancellation']);
assert.deepEqual(P.enabledPlayOperations({ ...fresh2, modes: { guided: true, free: false } }), []);
checks++;

console.log(`Profiles passed: ${checks} cases — environment-only resolution, defaults, keys, migration mapping.`);
