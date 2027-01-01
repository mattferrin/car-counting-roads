'use strict';
/* Little Treasures SVG integration: exact asset bytes, generated
 * sprite fidelity (geometry/colors preserved, ids scoped), page
 * wiring, and rendered-UI checks that stamps/tiles/mitten use the
 * supplied artwork with no native decorative emoji left behind. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = __dirname;
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

/* 1. Exact bytes: every manifest hash matches the copied asset. */
const manifest = JSON.parse(read('art/little-treasures/manifest.json'));
assert.equal(manifest.assets.length, 95, '95 assets in the package');
for (const asset of manifest.assets) {
  const rel = asset.path.replace(/^assets\//, '');
  const bytes = fs.readFileSync(
    path.join(root, 'art/little-treasures', rel));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),
    asset.sha256, rel + ' is byte-exact');
}

/* 1b. The December audio-icon refresh: sound-on / sound-off carry
 * the owner-approved replacement bytes (hashes from the delivered
 * package manifest), and the new controls/speak ("Say it aloud"
 * boy) asset is in the package. */
{
  const byPath = Object.fromEntries(
    manifest.assets.map(a => [a.path, a.sha256]));
  assert.equal(byPath['assets/controls/sound-on.svg'],
    'c374b3b7f78600779f2608e0918174e46222b2c56328b19192da30a1310134fe',
    'sound-on carries the approved replacement artwork');
  assert.equal(byPath['assets/controls/sound-off.svg'],
    '53ce894ab39cbf2238d51ec9e88b5aa117d8223f74db70776409a1f51a928bb2',
    'sound-off carries the approved replacement artwork');
  assert.equal(byPath['assets/controls/speak.svg'],
    '5ef1194fa7ae61879b710dca3cca11d37a309bb53a828ad649a17cd816a533df',
    'speak carries the approved artwork');
  /* The Round 5 Challenger B inverse badges (owner-approved final
   * artwork): byte-exact approved SVGs under the outward/inverse
   * stamp ids. */
  assert.equal(byPath['assets/victories/outward.svg'],
    '61a5e11a3b6668180b21bbac24ab0cc246e82a4f1758ac646def99e789b79d7f',
    'outward carries the approved Round 5 badge artwork');
  assert.equal(byPath['assets/victories/inverse.svg'],
    '4c672bb823b97e994695bd990c6e6b508eb8e69d79f514264d471d5a431d55ef',
    'inverse carries the approved Round 5 badge artwork');
}

/* 2. Sprite fidelity: the legacy full sprite and the consumer
 * subsets each carry exact symbols; subsets are disjoint
 * and together cover all assets exactly once. */
function parseSprite(file) {
  const source = read(file);
  return {
    names: JSON.parse(source.match(/var NAMES = (\[[^\]]*\]);/)[1]),
    sprite: JSON.parse(
      source.match(/var SPRITE = ("(?:[^"\\]|\\.)*");/)[1])
  };
}
function assertSpriteFidelity(file, parsed) {
  const symbolIds = [...parsed.sprite.matchAll(/<symbol id="([^"]+)"/g)]
    .map(m => m[1]);
  assert.equal(symbolIds.length, parsed.names.length,
    file + ': one symbol per named asset');
  assert.equal(new Set(symbolIds).size, symbolIds.length,
    file + ': symbol ids unique');
  const allIds = [...parsed.sprite.matchAll(/\bid="([^"]+)"/g)]
    .map(m => m[1]);
  assert.equal(new Set(allIds).size, allIds.length,
    file + ': no duplicated id anywhere in the sprite');
  for (const name of parsed.names) {
    const id = 'lt-' + name.replace(/\//g, '-');
    const symbol = parsed.sprite.match(new RegExp(
      '<symbol id="' + id + '" viewBox="([^"]*)">([\\s\\S]*?)</symbol>'));
    assert(symbol, file + ': ' + name + ' has a symbol');
    const asset = read('art/little-treasures/' + name + '.svg').trim();
    const assetViewBox = asset.match(/viewBox="([^"]*)"/)[1];
    assert.equal(symbol[1], assetViewBox,
      file + ': ' + name + ' viewBox preserved');
    let inner = asset.replace(/^<svg\b[^>]*>/, '').replace(/<\/svg>$/, '');
    const unscoped = symbol[2].split(id + '-').join('');
    assert.equal(unscoped, inner,
      file + ': ' + name +
        ' geometry/colors exact apart from id scoping');
  }
}
const legacy = parseSprite('little-treasures.js');
assert.equal(legacy.names.length, 95,
  'legacy standalone sprite carries all 95 assets');
assertSpriteFidelity('little-treasures.js', legacy);
const subsets = {
  'holiday-christmas': parseSprite('little-treasures-holiday-christmas.js'),
  'holiday-new-year': parseSprite('little-treasures-holiday-new-year.js'),
  'holiday-lunar-new-year': parseSprite('little-treasures-holiday-lunar-new-year.js'),
  controls: parseSprite('little-treasures-controls.js'),
  quest: parseSprite('little-treasures-quest.js')
};
for (const [id, parsed] of Object.entries(subsets)) {
  assertSpriteFidelity('little-treasures-' + id + '.js', parsed);
}
assert(subsets['holiday-christmas'].names.every(n => n.startsWith('holidays/christmas/')),
  'christmas subset contains only christmas artwork');
assert(subsets['holiday-new-year'].names.every(n => n.startsWith('holidays/new-year/')),
  'new-year subset contains only new-year artwork');
assert.equal(subsets['holiday-new-year'].names.length, 11,
  'new-year subset carries all eleven approved icons');
assert(subsets['holiday-lunar-new-year'].names.every(n => n.startsWith('holidays/lunar-new-year/')),
  'lunar-new-year subset contains only lunar-new-year artwork');
assert.equal(subsets['holiday-lunar-new-year'].names.length, 11,
  'lunar-new-year subset carries all eleven approved icons');
assert(subsets.controls.names.every(n => n.startsWith('controls/')),
  'controls subset contains only control artwork');
assert(subsets.controls.names.includes('controls/arrow-up'),
  'controls subset carries the pattern redo arrow icon');
assert(subsets.controls.sprite.includes('<symbol id="lt-controls-arrow-up"'),
  'controls sprite has a resolvable #lt-controls-arrow-up symbol');
assert(subsets.controls.names.includes('controls/speak'),
  'controls subset carries the new speak icon');
/* The flat check (2026-12-31): the selected-picture status
 * mark in Word decoding — the check's own silhouette as a
 * plain currentColor path, deliberately NOT the dressed
 * teal check the ✓ buttons wear. */
assert(subsets.controls.names.includes('controls/check-flat'),
  'controls subset carries the flat check');
assert(subsets.controls.sprite.includes('<symbol id="lt-controls-check-flat"'),
  'controls sprite has a resolvable #lt-controls-check-flat symbol');
{
  const flat = read('art/little-treasures/controls/check-flat.svg');
  const dressed = read('art/little-treasures/controls/check.svg');
  const silhouette = /d="(M9 34[^"]*)"/.exec(dressed)[1];
  assert(flat.includes('d="' + silhouette + '"'),
    'flat check carries the check’s own silhouette path');
  assert(flat.includes('fill="currentColor"'),
    'flat check is a plain currentColor path, like the cross');
  assert(!flat.includes('linearGradient') && !flat.includes('#57d2c1'),
    'flat check wears none of the button’s teal dress');
}
assert(subsets.controls.sprite.includes('<symbol id="lt-controls-speak"'),
  'controls sprite has a resolvable #lt-controls-speak symbol');
for (const name of ['arrow-right', 'cross']) {
  assert(subsets.controls.names.includes('controls/' + name),
    'controls subset carries the ' + name + ' icon');
  assert(subsets.controls.sprite.includes(
    '<symbol id="lt-controls-' + name + '"'),
    'controls sprite has a resolvable #lt-controls-' + name + ' symbol');
}
{
  const del = read('art/little-treasures/controls/delete.svg');
  for (const slate of ['#7d8ea1', '#4c5f73', '#2F3E50', '#1E2A38']) {
    assert(del.includes(slate),
      'keypad delete uses the neutral slate palette: ' + slate);
  }
  for (const teal of ['#c6fff0', '#57d2c1', '#258f9a', '#206875']) {
    assert(!del.includes(teal),
      'keypad delete no longer uses the teal palette: ' + teal);
  }
  assert(del.includes('#fff9e1'),
    'keypad delete keeps its cream inner highlight');
  const check = read('art/little-treasures/controls/check.svg');
  assert(check.includes('#57d2c1') && check.includes('#206875'),
    'keypad check keeps the teal go palette');
  const arrowRight = read('art/little-treasures/controls/arrow-right.svg');
  assert(arrowRight.includes('#7b2fbe') &&
    arrowRight.includes('rotate(90 32 32)'),
    'pattern arrow-right is the purple right-pointing artwork');
  const cross = read('art/little-treasures/controls/cross.svg');
  assert(cross.includes('stroke="currentColor"'),
    'cancellation cross keeps each site colour through currentColor');
}
/* The Android icon set (owner-approved finals, 2026-12-27): the six
 * OS-font glyphs that broke on Android are now control artwork. */
for (const name of ['delete', 'back', 'direction-up', 'direction-down',
    'lane-dots', 'retry']) {
  assert(subsets.controls.names.includes('controls/' + name),
    'controls subset carries the ' + name + ' icon');
  assert(subsets.controls.sprite.includes(
    '<symbol id="lt-controls-' + name + '"'),
    'controls sprite has a resolvable #lt-controls-' + name + ' symbol');
}
assert(subsets.quest.names.every(n =>
  !n.startsWith('holidays/') && !n.startsWith('controls/')),
  'quest subset contains neither holiday nor control artwork');
const partitioned = Object.values(subsets).flatMap(x => x.names);
assert.equal(partitioned.length, 95, 'subsets cover all assets');
assert.equal(new Set(partitioned).size, 95, 'subsets are disjoint');
assert.deepEqual([...partitioned].sort(), [...legacy.names].sort(),
  'subsets and legacy sprite name the same canonical assets');

/* Registry merge: subsets can arrive in any order, registration is
 * idempotent, and a captured registry object sees later names. */
{
  const dom = new JSDOM('<!doctype html><body></body>', {
    url: 'https://example.test/', runScripts: 'outside-only'
  });
  const w = dom.window;
  w.eval(read('little-treasures-registry.js'));
  const captured = w.LittleTreasures;
  w.eval(read('little-treasures-controls.js'));
  assert(captured.has('controls/check'));
  assert(!captured.has('holidays/christmas/tree'));
  const script = w.document.createElement('script');
  Object.defineProperty(w.document, 'currentScript', { value: script });
  w.eval(read('little-treasures-holiday-christmas.js'));
  const { id, sprite, names } = script.artwork;
  assert.equal(id, 'holiday-christmas');
  assert(!captured.has('holidays/christmas/tree'), 'download is inert');
  captured.register(id, sprite, names);
  captured.register(id, sprite, names);
  assert(captured.has('holidays/christmas/tree'),
    'captured registry sees a later subset');
  assert.equal(w.document.querySelectorAll('#lt-sprite-holiday-christmas').length, 1,
    'duplicate subset registration injects once');
  assert.equal(w.document.querySelectorAll('#lt-sprite-controls').length, 1,
    'each subset has its own holder');
  assert.equal(captured.names.length,
    subsets.controls.names.length + subsets['holiday-christmas'].names.length,
    'registry names are the union of loaded subsets');
  captured.unregister(id);
  assert(!captured.has('holidays/christmas/tree'));
  assert(captured.has('controls/check'));
  assert(!w.document.getElementById('lt-sprite-' + id));
}

/* 3. Page wiring: each page loads only the subsets its consumers
 * can show, deferred and before those consumers. The legacy full
 * sprite stays in the tree for previous-release pages but no current
 * page references it. */
const expectedSubsets = {
  'index.html': [],
  'install.html': [],
  'free-play.html': ['controls'],
  'games.html': [],
  'addition-quest.html': ['controls', 'quest'],
  'cancellation-quest.html': ['controls', 'quest']
};
for (const [page, expected] of Object.entries(expectedSubsets)) {
  const html = read(page);
  assert(html.includes('href="little-treasures.css"'),
    page + ' links icon CSS');
  assert(!html.includes('src="little-treasures.js"'),
    page + ' does not load the legacy full sprite');
  const registryAt = html.indexOf('src="little-treasures-registry.js"');
  assert(registryAt !== -1, page + ' loads the registry');
  for (const id of ['holiday', 'controls', 'quest']) {
    const file = 'little-treasures-' + id + '.js';
    const at = html.indexOf('src="' + file + '"');
    if (expected.includes(id)) {
      assert(at !== -1, page + ' loads ' + file);
      assert(registryAt < at, page + ': registry before ' + file);
      assert((html.includes('src="' + file + '" defer') || html.includes('defer src="' + file + '"')),
        page + ': ' + file + ' is deferred');
    } else {
      assert.equal(at, -1, page + ' does not load unused ' + file);
    }
  }
  assert(!html.includes('little-treasures-holiday'));
  const holidayFxAt = html.indexOf('src="holiday-effects.js');
  assert(registryAt < holidayFxAt,
    page + ': registry before seasonal loader');
  for (const consumer of ['power-of-ten.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', 'addition-quest.js',
      'cancellation-quest.js', 'game.js']) {
    const at = html.indexOf('src="' + consumer);
    if (at !== -1) {
      assert(html.indexOf('src="little-treasures-controls.js"') < at,
        page + ': controls artwork before ' + consumer);
    }
  }
}
assert(read('games.html').indexOf('src="games.js') <
  read('games.html').indexOf('src="little-treasures-registry.js"'),
  'games: capacity wiring is not gated behind holiday artwork');
for (const page of ['addition-quest.html', 'cancellation-quest.html']) {
  const html = read(page);
  assert(html.indexOf('src="release-check.js') <
    html.indexOf('src="little-treasures-registry.js"'),
    page + ': release check starts before artwork/game scripts');
}

/* 4. No native decorative emoji in rendered source (comments and
 * the generated sprite excluded). Mathematical text stays text. */
const emoji = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF\u23F3]/u;
for (const file of fs.readdirSync(root)) {
  if (!/\.(js|html|css)$/.test(file) || file.endsWith('.test.cjs') ||
      file.startsWith('little-treasures-') && file !==
        'little-treasures-registry.js') continue;
  const stripped = read(file)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  assert(!emoji.test(stripped),
    file + ' has no native decorative emoji: ' +
    (stripped.match(emoji) || [''])[0]);
}

/* 5. Rendered quest: stamps, tiles, empty slots and the pickup
 * mitten are the supplied artwork; labels say pickup/collect. */
function bootQuest(page, seed) {
  const dom = new JSDOM(read(page), {
    url: 'https://example.test/test/' + page + '?a=3&b=9',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.HTMLCanvasElement.prototype.getContext = () => null;
  if (seed) {
    w.sessionStorage.setItem(seed.key, JSON.stringify(seed.value));
  }
  for (const src of [...w.document.querySelectorAll('script[src]')]
      .map(s => s.getAttribute('src').split('?')[0])) {
    try { w.eval(read(src)); } catch (e) { /* audio etc. may refuse */ }
  }
  return w;
}

for (const page of ['addition-quest.html', 'cancellation-quest.html']) {
  const w = bootQuest(page);
  const d = w.document;
  assert(d.querySelector('#lt-sprite-quest symbol#lt-victories-star'),
    page + ': quest sprite injected');
  assert.equal(d.querySelectorAll('[id^="lt-sprite-"]').length, 2,
    page + ': exactly one holder per loaded subset');
  assert.equal(w.LittleTreasures.names.length, 62,
    page + ': only core subsets registered');
  const sound = d.querySelector('#sound-toggle');
  assert(sound.querySelector('use[href^="#lt-controls-"]'),
    page + ': sound toggle carries a control icon');
  assert(!emoji.test(sound.textContent),
    page + ': sound toggle text is emoji-free');
  assert(!d.querySelector('#guess-invite'),
    page + ': no guess invite element (simplified gameplay)');
  const ok = d.querySelector('#keypad-ok');
  assert(ok.querySelector('use[href="#lt-controls-check"]'),
    page + ': keypad confirm uses check asset');
  assert.equal(ok.getAttribute('aria-label'), 'Guess this answer',
    page + ': keypad confirm keeps its accessible name');
  const del = d.querySelector('[data-digit="back"]');
  assert(del.querySelector('use[href="#lt-controls-delete"]'),
    page + ': keypad delete uses the delete asset');
  const deleteSymbol = d.querySelector('#lt-controls-delete');
  assert(deleteSymbol.innerHTML.includes('#7d8ea1') &&
    !deleteSymbol.innerHTML.includes('#57d2c1'),
    page + ': rendered keypad delete symbol is slate, not teal');
  w.close();
}

console.log('little treasures: exact assets, sprite fidelity, ' +
  'page wiring, emoji audit and rendered icons passed');
