/* Mathachoo! branding: one canonical mark, hero on the landing/splash,
 * a left-aligned signature footer on the game list and the four
 * gameplay pages, Mathachoo! in every public title/metadata slot, and
 * the staging version tag directly beneath the footer mark. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const A = require('./scripts/assemble-pages.cjs');

const root = __dirname;
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let checks = 0;

// The canonical asset: approved geometry/palette, self-contained.
const svg = read('mathachoo-brand.svg');
assert(svg.includes('viewBox="0 -6 600 148"'), 'brand svg: approved viewBox');
for (const colour of ['#00687F', '#69CBCD', '#FDF8EC']) {
  assert(svg.includes(colour), `brand svg: approved colour ${colour}`);
}
assert(!/<image|@import|url\(http/.test(svg), 'brand svg: no external dependency');
checks++;

// Landing/splash: both headings carry the hero mark; the accessible
// name stays "Mathachoo!" exactly once per heading (sr-only text, the
// image decorative), and there is no footer repeat on the page.
{
  const html = read('index.html');
  for (const id of ['gate-title', 'splash-title']) {
    const m = html.match(new RegExp(`<h1 id="${id}">([\\s\\S]*?)</h1>`));
    assert(m, `index: #${id} present`);
    assert(m[1].includes('<span class="brand-sr-only">Mathachoo!</span>'),
      `index: #${id} accessible name is Mathachoo!`);
    assert(m[1].includes('class="brand-mark brand-mark--hero" src="mathachoo-brand.svg" alt="" aria-hidden="true" width="600" height="148"'),
      `index: #${id} hero mark is decorative beside the heading name`);
  }
  assert.equal((html.match(/mathachoo-brand\.svg/g) || []).length, 2,
    'index: hero on gate + splash only, no footer repeat');
  assert(!html.includes('brand-footer'), 'index: no brand footer');
  checks++;
}

// Game list: "Pick a game" stays the heading; one footer signature
// below the choices; no version tag on a navigation page.
{
  const html = read('games.html');
  assert(html.includes('<h1>Pick a game</h1>'), 'games: heading preserved');
  assert.equal((html.match(/mathachoo-brand\.svg/g) || []).length, 1, 'games: one mark');
  const footerAt = html.indexOf('class="brand-footer brand-footer--games"');
  assert(footerAt > html.indexOf('class="choose-games"'), 'games: footer below the choices');
  assert(html.includes('class="brand-mark brand-mark--footer" src="mathachoo-brand.svg" alt="Mathachoo!" width="600" height="148"'),
    'games: footer mark carries the name');
  assert(!html.includes('version-tag'), 'games: no version tag');
  checks++;
}

// Gameplay pages: one footer signature below the playable content,
// version tag empty/hidden in the repo directly beneath the mark.
for (const page of ['addition-quest.html', 'cancellation-quest.html',
  'addition-play.html', 'cancellation-garage.html']) {
  const html = read(page);
  assert.equal((html.match(/mathachoo-brand\.svg/g) || []).length, 1, `${page}: one mark`);
  assert(html.includes('<footer class="brand-footer"><img class="brand-mark brand-mark--footer" src="mathachoo-brand.svg" alt="Mathachoo!" width="600" height="148" draggable="false"><p class="version-tag-wrap"><span class="version-tag" hidden></span></p></footer>'),
    `${page}: footer mark with the version tag directly beneath it`);
  assert(!/<a[^>]*>\s*<img class="brand-mark/.test(html), `${page}: mark is not a link`);
  checks++;
}

// Privacy: ordinary heading, no decorative logo.
{
  const html = read('privacy.html');
  assert(html.includes('<h1>Mathachoo! Privacy</h1>'), 'privacy: heading unchanged');
  assert(!html.includes('mathachoo-brand.svg'), 'privacy: no logo');
  checks++;
}

// Public titles and accessible metadata say Mathachoo!; descriptive
// page titles are kept. No Count Ones / Counting Worlds / personalized
// document title survives on a public page.
const titles = {
  'index.html': 'Mathachoo!',
  'games.html': 'Pick a game — Mathachoo!',
  'addition-quest.html': 'Addition Solve — Mathachoo!',
  'cancellation-quest.html': 'Subtraction Solve — Mathachoo!',
  'addition-play.html': 'Addition Play — Mathachoo!',
  'cancellation-garage.html': 'Subtraction Play — Mathachoo!',
  'privacy.html': 'Mathachoo! Privacy',
};
for (const [page, title] of Object.entries(titles)) {
  const html = read(page);
  assert(html.includes(`<title>${title}</title>`), `${page}: title is ${title}`);
  assert(!html.includes('Count Ones') && !html.includes('Counting Worlds'),
    `${page}: no old product name`);
  if (page !== 'privacy.html') {
    assert(html.includes('<meta name="apple-mobile-web-app-title" content="Mathachoo!">'),
      `${page}: apple-mobile-web-app-title is Mathachoo!`);
  }
  checks++;
}
assert(read('game.js').includes("doc.title='Addition Play — Mathachoo!';"),
  'game.js: runtime document title is not personalized');
checks++;

// Manifest: name updated, the +1s icons untouched.
{
  const manifest = JSON.parse(read('site.webmanifest'));
  assert.equal(manifest.name, 'Mathachoo!');
  assert.equal(manifest.short_name, 'Mathachoo!');
  assert.deepEqual(manifest.icons.map((i) => i.src),
    ['./app-icon-192.png', './app-icon-512.png', './app-icon-maskable-512.png'],
    'manifest: existing app icons preserved');
  checks++;
}

// Shared styles: responsive reserved box, non-interactive, left-aligned
// footer, version tag left beneath the mark with no hidden gap.
{
  const css = read('storybook.css');
  assert(css.includes('aspect-ratio: 600 / 148'), 'css: mark aspect ratio reserved');
  assert(/\.brand-mark \{[^}]*pointer-events: none/.test(css), 'css: mark never takes taps');
  assert(css.includes('.brand-mark--hero { width: min(520px, 100%)'), 'css: hero sizing');
  assert(css.includes('.brand-mark--footer { width: min(300px, 80vw)'), 'css: footer sizing');
  assert(/\.brand-footer \{[^}]*text-align: left/.test(css), 'css: footer left-aligned');
  assert(css.includes('.version-tag-wrap { text-align: left;'), 'css: version tag left-aligned');
  assert(css.includes('.version-tag-wrap:has(.version-tag[hidden]) { display: none; }'),
    'css: no empty version-tag gap when hidden');
  assert(!/\.brand-(footer|mark)[^{]*\{[^}]*position:\s*(fixed|sticky)/.test(css),
    'css: brand is in ordinary flow, never fixed/sticky');
  checks++;
}

// The assembler content-hashes the SVG like other local assets, so a
// changed mark can never be served stale under the same URL.
{
  const out = A.transformHtml(read('games.html'), 'games.html', root, 'a'.repeat(40));
  assert(/mathachoo-brand\.svg\?h=[0-9a-f]{12}/.test(out.text),
    'assembler: brand svg URL is content-hashed');
  checks++;
}

console.log(`Branding passed: ${checks} cases — canonical mark, hero gate/splash, footer on games + 4 gameplay pages, titles/metadata, manifest icons preserved, shared styles, hashed asset.`);
