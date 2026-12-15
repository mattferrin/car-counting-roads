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
// Level lives in the profile: ayan Medium, aliya Easy, default null
// (the parent picks it on the landing page).
assert.deepEqual(P.getProfile('ayan'),
  { mentalAnswer: true, strategic: true, objectives: 'cycle', theme: 'cars', level: 'medium',
    questOperations: ['addition', 'cancellation'], playOperations: ['addition', 'cancellation'] }, 'ayan profile');
assert.deepEqual(P.getProfile('aliya'),
  { mentalAnswer: false, strategic: false, objectives: 'none', theme: 'mermaids', level: 'easy',
    questOperations: ['addition', 'cancellation'], playOperations: ['addition', 'cancellation'] }, 'aliya profile');
assert.deepEqual(P.getProfile('default'),
  { mentalAnswer: true, strategic: true, objectives: 'none', theme: 'cars', level: null,
    questOperations: ['addition', 'cancellation'], playOperations: ['addition', 'cancellation'] }, 'default profile');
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

// (8) The profile table itself: capabilities/objectives plus the
// level — hardcoded for the kids, null for default (the parent picks
// it). Every profile names a theme the pages know.
for (const [name, profile] of Object.entries(P.profiles)) {
  assert.equal(typeof profile.mentalAnswer, 'boolean', `${name}: mentalAnswer is a boolean`);
  assert.equal(typeof profile.strategic, 'boolean', `${name}: strategic is a boolean`);
  assert(['cycle', 'none'].includes(profile.objectives), `${name}: objectives is a known value`);
  assert(['cars', 'mermaids'].includes(profile.theme), `${name}: theme is a known theme`);
  assert(profile.level === null || ['easy', 'medium', 'big'].includes(profile.level),
    `${name}: level is null or a known level`);
  assert(!('age' in profile), `${name}: no age hardcoding`);
}
assert.equal(P.profiles.ayan.level, 'medium', 'ayan plays Medium');
assert.equal(P.profiles.aliya.level, 'easy', 'aliya plays Easy');
assert.equal(P.profiles.default.level, null, 'default has no hardcoded level');
checks++;

// (9) levelStorageKeyFor: one key per environment path, mirroring
// storageKeyFor, so a stored level can never leak across environments.
assert.equal(P.levelStorageKeyFor('/test/addition-quest.html'), 'quest-level:/test/', '/test/ level key');
assert.equal(P.levelStorageKeyFor('/ayan/addition-quest.html'), 'quest-level:/ayan/', '/ayan/ level key');
assert.equal(P.levelStorageKeyFor('/aliya/addition-quest.html'), 'quest-level:/aliya/', '/aliya/ level key');
assert.equal(P.levelStorageKeyFor('/addition-quest.html'), 'quest-level:/', 'prod level key');
assert.equal(P.levelStorageKeyFor('/'), 'quest-level:/', 'prod root level key');
assert.equal(P.levelStorageKeyFor(''), 'quest-level:/', 'empty pathname level key');
const levelKeys = new Set([
  P.levelStorageKeyFor('/'), P.levelStorageKeyFor('/test/'), P.levelStorageKeyFor('/ayan/'), P.levelStorageKeyFor('/aliya/'),
]);
assert.equal(levelKeys.size, 4, 'all four environment level keys are distinct');
assert.notEqual(P.levelStorageKeyFor('/test/'), P.storageKeyFor('/test/'), 'level key differs from profile key');
assert.equal(P.levelStorageKeyFor('/car-counting-roads/test/x.html'), 'quest-level:/test/', 'nested /test/ level key');
assert.equal(P.levelStorageKeyFor('/car-counting-roads/ayan/x.html'), 'quest-level:/ayan/', 'nested /ayan/ level key');
checks++;

// (10) resolveLevel precedence: profile-hardcoded > stored parent
// choice > ?level= URL param > 'medium'. A kid's level can never be
// overridden by a stored choice or a URL.
assert.equal(P.resolveLevel('ayan', null, null), 'medium', 'ayan hardcoded Medium, nothing else set');
assert.equal(P.resolveLevel('ayan', 'easy', 'big'), 'medium', 'ayan ignores a stored Easy and ?level=big');
assert.equal(P.resolveLevel('ayan', 'big', null), 'medium', 'ayan ignores a stored Big');
assert.equal(P.resolveLevel('aliya', null, null), 'easy', 'aliya hardcoded Easy, nothing else set');
assert.equal(P.resolveLevel('aliya', 'medium', 'big'), 'easy', 'aliya ignores a stored Medium and ?level=big');
assert.equal(P.resolveLevel('aliya', null, 'medium'), 'easy', 'aliya ignores ?level=medium');
assert.equal(P.resolveLevel('default', 'big', 'easy'), 'big', 'default: stored Big beats ?level=easy');
assert.equal(P.resolveLevel('default', 'easy', 'big'), 'easy', 'default: stored Easy beats ?level=big');
assert.equal(P.resolveLevel('default', null, 'big'), 'big', 'default: ?level=big wins with no stored choice');
assert.equal(P.resolveLevel('default', null, 'easy'), 'easy', 'default: ?level=easy wins with no stored choice');
assert.equal(P.resolveLevel('default', null, null), 'medium', 'default: nothing set is Medium');
assert.equal(P.resolveLevel('default', 'medium', null), 'medium', 'default: stored Medium');
assert.equal(P.resolveLevel(undefined, null, null), 'medium', 'unknown profile is default: Medium');
assert.equal(P.resolveLevel('unknown', 'big', 'easy'), 'big', 'unknown profile falls back to stored choice');
assert.equal(P.resolveLevel('unknown', null, 'easy'), 'easy', 'unknown profile falls back to ?level=');
for (const bad of ['Easy', 'MEDIUM', 'hard', '', ' ', 0, 1, true, {}, []]) {
  assert.equal(P.resolveLevel('default', bad, null), 'medium', `invalid stored level ${JSON.stringify(bad)} -> Medium`);
  assert.equal(P.resolveLevel('default', null, bad), 'medium', `invalid ?level= ${JSON.stringify(bad)} -> Medium`);
}
assert.equal(P.isKnownLevel('easy'), true, 'easy is a known level');
assert.equal(P.isKnownLevel('medium'), true, 'medium is a known level');
assert.equal(P.isKnownLevel('big'), true, 'big is a known level');
assert.equal(P.isKnownLevel('hard'), false, 'hard is not a level name — the third level is Big');
assert.equal(P.isKnownLevel(null), false, 'null is not a known level');
checks++;

// (11) Grown-up operation config: ceilings, storage key, normalize /
// resolve / enabled. Defaults all-on; corrupt or both-off groups
// heal to all-on within the ceiling; the shared profile object is
// never mutated and every result is a fresh object.
{
  assert.equal(P.configStorageKeyFor('/ayan/games.html', 'ayan'),
    'quest-config:/ayan/:ayan', 'config key ayan');
  assert.equal(P.configStorageKeyFor('/aliya/games.html', 'aliya'),
    'quest-config:/aliya/:aliya', 'config key aliya');
  assert.equal(P.configStorageKeyFor('/test/games.html', 'default'),
    'quest-config:/test/:default', 'config key test');
  assert.equal(P.configStorageKeyFor('/games.html', 'default'),
    'quest-config:/:default', 'config key prod');
  assert.equal(P.configStorageKeyFor('/car-counting-roads/ayan/games.html', 'ayan'),
    'quest-config:/ayan/:ayan', 'config key nested ayan');
  const keys = new Set([
    P.configStorageKeyFor('/', 'default'), P.configStorageKeyFor('/test/', 'default'),
    P.configStorageKeyFor('/ayan/', 'ayan'), P.configStorageKeyFor('/aliya/', 'aliya'),
    P.configStorageKeyFor('/test/', 'ayan'),
  ]);
  assert.equal(keys.size, 5, 'config keys distinct per environment + profile');
  const ALL = { quest: { addition: true, cancellation: true },
    play: { addition: true, cancellation: true } };
  for (const bad of [null, undefined, '', '{corrupt', '42', '[]', 42, true, []]) {
    assert.deepEqual(P.normalizeConfig(bad, 'ayan'), ALL,
      `normalizeConfig(${JSON.stringify(bad)}) -> all on`);
    assert.deepEqual(P.resolveConfig('aliya', bad), ALL,
      `resolveConfig(${JSON.stringify(bad)}) -> all on`);
  }
  assert.deepEqual(
    P.normalizeConfig({ quest: { addition: false, cancellation: false } }, 'default'),
    ALL, 'both-off quest group heals to both on');
  assert.deepEqual(
    P.normalizeConfig({ play: { addition: false, cancellation: false } }, 'default'),
    ALL, 'both-off play group heals to both on');
  const narrowed = P.resolveConfig('default',
    JSON.stringify({ quest: { cancellation: false }, play: { addition: false } }));
  assert.deepEqual(narrowed, { quest: { addition: true, cancellation: false },
    play: { addition: false, cancellation: true } }, 'stored narrowing honoured');
  assert.deepEqual(P.enabledQuestOperations(narrowed), ['addition'],
    'enabled quest operations canonical');
  assert.deepEqual(P.enabledPlayOperations(narrowed), ['cancellation'],
    'enabled play operations canonical');
  assert.deepEqual(P.enabledQuestOperations(ALL), ['addition', 'cancellation'],
    'enabled quest both, canonical order');
  assert.deepEqual(P.enabledQuestOperations(null), ['addition', 'cancellation'],
    'enabled quest of junk -> both');
  const fresh1 = P.normalizeConfig(null, 'default');
  const fresh2 = P.normalizeConfig(null, 'default');
  assert.notEqual(fresh1, fresh2, 'normalize returns fresh objects');
  fresh1.quest.addition = false;
  assert.equal(P.profiles.default.questOperations.includes('addition'), true,
    'mutating a normalized config never touches the shared profile');
  assert.deepEqual(P.normalizeConfig(null, 'default'), ALL,
    'profile ceiling unchanged after config mutation');
  checks++;
}

console.log(`Profiles passed: ${checks} cases — resolveProfile, getProfile, storageKeyFor, profile table, level resolution.`);
