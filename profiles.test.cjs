/* node profiles.test.cjs — profile resolution and parent-config
 * defaults/migration (pure Node). Exhaustive range/config coverage
 * lives in parent-config.test.cjs. */
const assert = require('node:assert/strict');
const P = require('./profiles.js');
let checks = 0;

// Profile is environment-only; stored/URL overrides are never honoured.
for (const [path, expected] of [
  ['/', 'default'], ['', 'default'], ['/addition-quest.html', 'default'],
  ['/test/', 'default'], ['/test/addition-quest.html', 'default'],
  ['/ayan/', 'ayan'], ['/ayan/addition-quest.html', 'ayan'],
  ['/aliya/', 'aliya'], ['/aliya/addition-quest.html', 'aliya'],
  ['/car-counting-roads/ayan/x.html', 'ayan'],
  ['/car-counting-roads/aliya/x.html', 'aliya'],
  ['/car-counting-roads/test/x.html', 'default']
]) {
  assert.equal(P.resolveProfile(path), expected, path);
  for (const override of ['ayan', 'aliya', 'default', 'bogus', null, 0, {}]) {
    assert.equal(P.resolveProfile(path, override), expected, `${path} override ignored`);
  }
}
checks++;

assert.deepEqual(P.getProfile('ayan'), {
  mentalAnswer: true, strategic: true, objectives: 'cycle', theme: 'cars',
  defaultRange: { lower: 10, upper: 50 }, defaultIndependentAnswers: true,
  questOperations: ['addition', 'cancellation'], playOperations: ['addition', 'cancellation']
});
assert.deepEqual(P.getProfile('aliya'), {
  mentalAnswer: false, strategic: false, objectives: 'none', theme: 'mermaids',
  defaultRange: { lower: 2, upper: 20 }, defaultIndependentAnswers: false,
  questOperations: ['addition', 'cancellation'], playOperations: ['addition', 'cancellation']
});
assert.deepEqual(P.getProfile('default'), {
  mentalAnswer: true, strategic: true, objectives: 'none', theme: 'cars',
  defaultRange: { lower: 0, upper: 20 }, defaultIndependentAnswers: false,
  questOperations: ['addition', 'cancellation'], playOperations: ['addition', 'cancellation']
});
for (const bad of ['unknown', 'Ayan', '', null, undefined, 0, {}]) {
  assert.deepEqual(P.getProfile(bad), P.getProfile('default'));
}
checks++;

// Storage keys are distinct per environment (+ profile for config).
assert.equal(new Set(['/', '/test/', '/ayan/', '/aliya/'].map(p => P.storageKeyFor(p))).size, 4);
assert.equal(new Set(['/', '/test/', '/ayan/', '/aliya/'].map(p => P.levelStorageKeyFor(p))).size, 4);
assert.equal(P.configStorageKeyFor('/test/games.html', 'default'), 'quest-config:/test/:default');
assert.equal(P.configStorageKeyFor('/ayan/games.html', 'ayan'), 'quest-config:/ayan/:ayan');
assert.equal(P.configStorageKeyFor('/aliya/games.html', 'aliya'), 'quest-config:/aliya/:aliya');
assert.equal(P.configStorageKeyFor('/games.html', 'default'), 'quest-config:/:default');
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
