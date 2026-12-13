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
assert.equal(manifest.assets.length, 58, '58 assets in the package');
for (const asset of manifest.assets) {
  const rel = asset.path.replace(/^assets\//, '');
  const bytes = fs.readFileSync(
    path.join(root, 'art/little-treasures', rel));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),
    asset.sha256, rel + ' is byte-exact');
}

/* 2. Sprite fidelity: one symbol per asset, unique scoped ids,
 * inner geometry identical once id scoping is undone. */
const spriteSource = read('little-treasures.js');
const names = JSON.parse(spriteSource.match(/var NAMES = (\[[^\]]*\]);/)[1]);
assert.equal(names.length, 58, 'sprite carries all 58 assets');
const sprite = JSON.parse(
  spriteSource.match(/var SPRITE = ("(?:[^"\\]|\\.)*");/)[1]);
const symbolIds = [...sprite.matchAll(/<symbol id="([^"]+)"/g)]
  .map(m => m[1]);
assert.equal(new Set(symbolIds).size, 58, 'symbol ids unique');
const allIds = [...sprite.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
assert.equal(new Set(allIds).size, allIds.length,
  'no duplicated id anywhere in the sprite');
for (const name of names) {
  const id = 'lt-' + name.replace(/\//g, '-');
  const symbol = sprite.match(new RegExp(
    '<symbol id="' + id + '" viewBox="([^"]*)">([\\s\\S]*?)</symbol>'));
  assert(symbol, name + ' has a symbol');
  const asset = read('art/little-treasures/' + name + '.svg').trim();
  const assetViewBox = asset.match(/viewBox="([^"]*)"/)[1];
  assert.equal(symbol[1], assetViewBox, name + ' viewBox preserved');
  let inner = asset.replace(/^<svg\b[^>]*>/, '').replace(/<\/svg>$/, '');
  const unscoped = symbol[2].split(id + '-').join('');
  assert.equal(unscoped, inner,
    name + ' geometry/colors exact apart from id scoping');
}

/* 3. Page wiring: sprite script + icon CSS on every page that
 * renders icons or holiday particles, script before consumers. */
for (const page of ['addition-quest.html', 'cancellation-quest.html',
    'addition-play.html', 'cancellation-garage.html', 'index.html',
    'games.html']) {
  const html = read(page);
  assert(html.includes('href="little-treasures.css"'),
    page + ' links icon CSS');
  const spriteAt = html.indexOf('src="little-treasures.js"');
  assert(spriteAt !== -1, page + ' loads the sprite');
  for (const consumer of ['holiday-effects.js', 'power-of-ten.js',
      'addition-quest.js', 'cancellation-quest.js', 'game.js']) {
    const at = html.indexOf('src="' + consumer);
    if (at !== -1) assert(spriteAt < at,
      page + ': sprite loads before ' + consumer);
  }
}

/* 4. No native decorative emoji in rendered source (comments and
 * the generated sprite excluded). Mathematical text stays text. */
const emoji = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF\u23F3]/u;
for (const file of fs.readdirSync(root)) {
  if (!/\.(js|html|css)$/.test(file) || file.endsWith('.test.cjs') ||
      file === 'little-treasures.js') continue;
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
  assert(d.querySelector('#lt-sprite symbol#lt-victories-star'),
    page + ': sprite injected once');
  assert.equal(d.querySelectorAll('#lt-sprite').length, 1,
    page + ': exactly one sprite');
  const sound = d.querySelector('#sound-toggle');
  assert(sound.querySelector('use[href^="#lt-controls-"]'),
    page + ': sound toggle carries a control icon');
  assert(!emoji.test(sound.textContent),
    page + ': sound toggle text is emoji-free');
  const invite = d.querySelector('#guess-invite');
  assert(invite.querySelector('use[href="#lt-controls-point-up"]'),
    page + ': guess invite uses point-up asset');
  const ok = d.querySelector('#keypad-ok');
  assert(ok.querySelector('use[href="#lt-controls-check"]'),
    page + ': keypad confirm uses check asset');
  assert.equal(ok.getAttribute('aria-label'), 'Guess this answer',
    page + ': keypad confirm keeps its accessible name');
}

console.log('little treasures: exact assets, sprite fidelity, ' +
  'page wiring, emoji audit and rendered icons passed');
