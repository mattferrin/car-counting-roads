/* node profiles.test.cjs
 * Quest profiles (profiles.js): pure resolution, no DOM, no jsdom.
 * Covers: resolveProfile for /, /test/ (with/without override, invalid
 * override -> default), /ayan/, /aliya/, nested paths; getProfile
 * unknown name -> default; storageKeyFor distinct per path.
 */
const assert = require('node:assert/strict');
const P = require('./profiles.js');

let checks = 0;

// (1) resolveProfile: production and unknown paths are the default.
assert.equal(P.resolveProfile('/'), 'default', 'prod / is default');
assert.equal(P.resolveProfile(''), 'default', 'empty pathname is default');
assert.equal(P.resolveProfile('/addition-quest.html'), 'default', 'prod page is default');
assert.equal(P.resolveProfile('/other/addition-quest.html'), 'default', 'unrelated path is default');
checks++;

// (2) /test/ without an override, and with each valid override.
assert.equal(P.resolveProfile('/test/'), 'default', '/test/ with no override is default');
assert.equal(P.resolveProfile('/test/addition-quest.html'), 'default', '/test/ page with no override is default');
assert.equal(P.resolveProfile('/test/addition-quest.html', undefined), 'default', 'undefined override is default');
assert.equal(P.resolveProfile('/test/addition-quest.html', null), 'default', 'null override is default');
assert.equal(P.resolveProfile('/test/addition-quest.html', 'ayan'), 'ayan', '/test/ override ayan wins');
assert.equal(P.resolveProfile('/test/addition-quest.html', 'aliya'), 'aliya', '/test/ override aliya wins');
assert.equal(P.resolveProfile('/test/addition-quest.html', 'default'), 'default', '/test/ override default stays default');
checks++;

// (3) /test/ with an invalid override falls back to default, never throws.
for (const bad of ['Ayan', 'AYAN', 'mermaids', 'cars', '', ' ', 'ayan ', ' aliya', 0, 1, true, {}, []]) {
  assert.equal(P.resolveProfile('/test/addition-quest.html', bad), 'default',
    `/test/ invalid override ${JSON.stringify(bad)} -> default`);
}
checks++;

// (4) /ayan/ and /aliya/ win over any stored override — a pinned
// environment is never overridden by a /test/ choice.
assert.equal(P.resolveProfile('/ayan/addition-quest.html'), 'ayan', '/ayan/ is ayan');
assert.equal(P.resolveProfile('/ayan/'), 'ayan', '/ayan/ root is ayan');
assert.equal(P.resolveProfile('/ayan/addition-quest.html', 'aliya'), 'ayan', '/ayan/ ignores a stored aliya override');
assert.equal(P.resolveProfile('/ayan/addition-quest.html', 'default'), 'ayan', '/ayan/ ignores a stored default override');
assert.equal(P.resolveProfile('/aliya/addition-quest.html'), 'aliya', '/aliya/ is aliya');
assert.equal(P.resolveProfile('/aliya/'), 'aliya', '/aliya/ root is aliya');
assert.equal(P.resolveProfile('/aliya/addition-quest.html', 'ayan'), 'aliya', '/aliya/ ignores a stored ayan override');
checks++;

// (5) Nested paths: the check is "contains", the same as the theme
// branch in the pages.
assert.equal(P.resolveProfile('/car-counting-roads/ayan/addition-quest.html'), 'ayan', 'nested /ayan/ is ayan');
assert.equal(P.resolveProfile('/car-counting-roads/aliya/addition-quest.html'), 'aliya', 'nested /aliya/ is aliya');
assert.equal(P.resolveProfile('/car-counting-roads/test/addition-quest.html', 'aliya'), 'aliya', 'nested /test/ honours the override');
assert.equal(P.resolveProfile('/car-counting-roads/test/addition-quest.html'), 'default', 'nested /test/ with no override is default');
checks++;

// (6) getProfile: the exact profile objects, unknown names -> default.
assert.deepEqual(P.getProfile('ayan'),
  { mentalAnswer: true, strategic: true, objectives: 'cycle', theme: 'cars' }, 'ayan profile');
assert.deepEqual(P.getProfile('aliya'),
  { mentalAnswer: false, strategic: false, objectives: 'none', theme: 'mermaids' }, 'aliya profile');
assert.deepEqual(P.getProfile('default'),
  { mentalAnswer: true, strategic: true, objectives: 'none', theme: 'cars' }, 'default profile');
for (const bad of ['unknown', 'Ayan', '', null, undefined, 0, {}]) {
  assert.deepEqual(P.getProfile(bad), P.getProfile('default'), `getProfile(${JSON.stringify(bad)}) -> default`);
}
assert.equal(P.getProfile('ayan'), P.profiles.ayan, 'getProfile returns the profile object itself');
checks++;

// (7) storageKeyFor: one key per environment path, so a /test/ choice
// can never leak into /ayan/ or /aliya/.
assert.equal(P.storageKeyFor('/test/addition-quest.html'), 'quest-profile:/test/', '/test/ key');
assert.equal(P.storageKeyFor('/ayan/addition-quest.html'), 'quest-profile:/ayan/', '/ayan/ key');
assert.equal(P.storageKeyFor('/aliya/addition-quest.html'), 'quest-profile:/aliya/', '/aliya/ key');
assert.equal(P.storageKeyFor('/addition-quest.html'), 'quest-profile:/', 'prod key');
assert.equal(P.storageKeyFor('/'), 'quest-profile:/', 'prod root key');
assert.equal(P.storageKeyFor(''), 'quest-profile:/', 'empty pathname key');
const keys = new Set([
  P.storageKeyFor('/'), P.storageKeyFor('/test/'), P.storageKeyFor('/ayan/'), P.storageKeyFor('/aliya/'),
]);
assert.equal(keys.size, 4, 'all four environment keys are distinct');
assert.equal(P.storageKeyFor('/car-counting-roads/test/x.html'), 'quest-profile:/test/', 'nested /test/ key');
assert.equal(P.storageKeyFor('/car-counting-roads/ayan/x.html'), 'quest-profile:/ayan/', 'nested /ayan/ key');
checks++;

// (8) The profile table itself: capabilities/objectives only, no age or
// level, and every profile names a theme the pages know.
for (const [name, profile] of Object.entries(P.profiles)) {
  assert.equal(typeof profile.mentalAnswer, 'boolean', `${name}: mentalAnswer is a boolean`);
  assert.equal(typeof profile.strategic, 'boolean', `${name}: strategic is a boolean`);
  assert(['cycle', 'none'].includes(profile.objectives), `${name}: objectives is a known value`);
  assert(['cars', 'mermaids'].includes(profile.theme), `${name}: theme is a known theme`);
  assert(!('age' in profile) && !('level' in profile), `${name}: no age or level hardcoding`);
}
checks++;

console.log(`Profiles passed: ${checks} cases — resolveProfile, getProfile, storageKeyFor, profile table.`);
