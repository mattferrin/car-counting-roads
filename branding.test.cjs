/* Mathachoo! branding: one canonical mark, hero on the landing/splash
 * with the commit hash beneath it, an adaptive bottom-left signature
 * footer (hash centred beneath the whole mark) on the game list and
 * privacy (injected at runtime by brand-footer.js from its single
 * FOOTER_HTML source) and statically on the four gameplay pages,
 * and Mathachoo! in every public title/metadata slot. Scaling
 * behaviour itself is covered by
 * brand-footer.test.cjs. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const A = require('./scripts/assemble-pages.cjs');
const BrandFooter = require('./brand-footer.js');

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
  assert(!html.includes('<footer class="brand-footer">'), 'index: no brand footer element');
  assert.equal((html.match(/class="brand-hero"/g) || []).length, 2,
    'index: gate + splash hero wrappers');
  assert.equal((html.match(/<span class="version-tag" hidden><\/span>/g) || []).length, 2,
    'index: one empty commit hash beneath each hero mark');
  assert(html.includes('<link rel="stylesheet" href="brand-footer.css">'),
    'index: shared brand stylesheet');
  assert(html.includes('<script src="brand-footer.js"></script>'),
    'index: brand script fills the hash after parsing');
  assert(html.indexOf('<script src="release-check.js?v=1"></script>') !== -1
    && html.indexOf('<script src="release-check.js?v=1"></script>') < html.indexOf('</head>'),
    'index: release checker in head so a cached landing self-heals');
  checks++;
}

const FOOTER = '<footer class="brand-footer"><div class="brand-footer-inner">'
  + '<img class="brand-mark brand-mark--footer" src="mathachoo-brand.svg" alt="Mathachoo!" width="600" height="148" draggable="false">'
  + '<p class="version-tag-wrap"><span class="version-tag" hidden></span></p></div></footer>';

// Game list: "Pick a game" stays the heading; one adaptive footer
// signature with the commit hash centred beneath the mark.
{
  const html = read('games.html');
  assert(html.includes('<h1>Pick a game</h1>'), 'games: heading preserved');
  // Dedup (2026-12-24): games carries no static footer copy; the
  // canonical markup lives once in brand-footer.js, which injects
  // it as a direct body child at runtime (rendered identity is
  // proven in brand-footer.test.cjs).
  assert.equal((html.match(/mathachoo-brand\.svg/g) || []).length, 0, 'games: no static mark copy');
  assert(!html.includes(FOOTER), 'games: no static footer copy');
  assert.equal(BrandFooter.FOOTER_HTML, FOOTER,
    'games: canonical footer markup is the single copy in brand-footer.js');
  assert(html.includes('<script src="brand-footer.js"></script>'), 'games: brand script');
  assert(html.indexOf('<script src="release-check.js?v=1"></script>') !== -1
    && html.indexOf('<script src="release-check.js?v=1"></script>') < html.indexOf('</head>'),
    'games: release checker in head so a cached game list self-heals');
  checks++;
}

// Gameplay pages: one adaptive footer signature, hash empty/hidden in
// the repo directly beneath the mark, brand script right after it.
for (const page of ['addition-quest.html', 'cancellation-quest.html',
  'addition-play.html', 'cancellation-garage.html']) {
  const html = read(page);
  assert.equal((html.match(/mathachoo-brand\.svg/g) || []).length, 1, `${page}: one mark`);
  assert(html.includes(FOOTER + '<script src="brand-footer.js"></script>'),
    `${page}: footer mark with hash beneath it, brand script follows`);
  assert(html.includes('<link rel="stylesheet" href="brand-footer.css">'),
    `${page}: shared brand stylesheet`);
  assert(!/<a[^>]*>\s*<img class="brand-mark/.test(html), `${page}: mark is not a link`);
  checks++;
}

// Privacy: ordinary heading, same adaptive footer + hash as every
// other user-facing page.
{
  const html = read('privacy.html');
  assert(html.includes('<h1>Mathachoo! Privacy</h1>'), 'privacy: heading unchanged');
  assert.equal((html.match(/mathachoo-brand\.svg/g) || []).length, 0, 'privacy: no static mark copy');
  assert(!html.includes(FOOTER),
    'privacy: no static footer copy — brand-footer.js injects the same canonical markup');
  assert(html.includes('<link rel="stylesheet" href="brand-footer.css">'),
    'privacy: shared brand stylesheet');
  assert(html.includes('<script src="brand-footer.js"></script>'), 'privacy: brand script');
  assert(html.indexOf('<script src="release-check.js?v=1"></script>') !== -1
    && html.indexOf('<script src="release-check.js?v=1"></script>') < html.indexOf('</head>'),
    'privacy: release checker in head, content/choices untouched');
  checks++;
}

// Public titles and accessible metadata say Mathachoo!; descriptive
// page titles are kept. No Count Ones / Counting Worlds / personalized
// document title survives on a public page.
const titles = {
  'index.html': 'Mathachoo! — Math Games for Kids',
  'games.html': 'Pick a game — Mathachoo!',
  'addition-quest.html': 'Addition Solve — Mathachoo!',
  'cancellation-quest.html': 'Subtraction Solve — Mathachoo!',
  'addition-play.html': 'Addition Explore — Mathachoo!',
  'cancellation-garage.html': 'Subtraction Explore — Mathachoo!',
  'free-play.html': 'Explore — Mathachoo!',
  'privacy.html': 'Mathachoo! Privacy',
  'install.html': 'Install Mathachoo!',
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
assert(read('index.html').includes('<meta name="description" content="Free math games for kids. Learn addition and subtraction by moving cars or mermaids. No ads or accounts.">'),
  'index: search description is plain-language and accurate');
assert(!read('index.html').includes('rel="canonical"') && !read('index.html').includes('name="robots"'),
  'index: source carries no canonical/robots — the assembler injects SEO tags per slice');
checks++;
assert(read('game.js').includes("doc.title='Addition Explore — Mathachoo!';"),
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

// Shared styles (brand-footer.css): reserved aspect box, fixed
// bottom-left footer inside the safe area, click-through, transform
// about the stationary bottom-left anchor, hash centred beneath the
// whole mark and counter-scaled to a constant readable size, and
// end-of-content spacer space for the expanded footer.
{
  const css = read('brand-footer.css');
  assert(css.includes('aspect-ratio: 600 / 148'), 'css: mark aspect ratio reserved');
  assert(/\.brand-mark \{[^}]*pointer-events: none/.test(css), 'css: mark never takes taps');
  assert(css.includes('.brand-hero { width: min(520px, 100%)'), 'css: hero sizing');
  assert(/\.brand-footer \{[^}]*position: fixed/.test(css), 'css: footer fixed to viewport');
  assert(css.includes('left: calc(12px + env(safe-area-inset-left))'),
    'css: footer respects left safe area');
  assert(css.includes('bottom: calc(10px + env(safe-area-inset-bottom))'),
    'css: footer respects bottom safe area');
  assert(css.includes('width: min(300px, 80vw)'), 'css: footer full-size width');
  assert(/\.brand-footer \{[^}]*pointer-events: none/.test(css),
    'css: entire footer is click-through');
  assert(css.includes('transform: scale(var(--brand-scale))'), 'css: scale is a transform');
  assert(css.includes('transform-origin: 0 100%'), 'css: bottom-left anchor stationary');
  assert(!/\.brand-footer(-inner)? \{[^}]*transition/.test(css),
    'css: no timed transition (scale is scroll-coupled, never lagging)');
  assert(css.includes('.version-tag-wrap {') && /\.version-tag-wrap \{[^}]*text-align: center/.test(css),
    'css: hash centred beneath the whole logo');
  assert(css.includes('font-size: calc(11px / var(--brand-scale))'),
    'css: hash counter-scales to a constant readable 11px');
  assert(/body:has\(> \.brand-footer\)::after \{[^}]*height: calc\(112px \+ env\(safe-area-inset-bottom\)\)/.test(css),
    'css: end-of-content spacer reserves expanded-footer space');
  const storybook = read('storybook.css');
  assert(!storybook.includes('.brand-footer {'), 'css: brand rules moved out of storybook');
  checks++;
}

// The assembler content-hashes the SVG like other local assets, so a
// changed mark can never be served stale under the same URL.
{
  const out = A.transformHtml(read('addition-quest.html'), 'addition-quest.html', root, 'a'.repeat(40), 'unattributed', true);
  assert(/mathachoo-brand\.svg\?h=[0-9a-f]{12}/.test(out.text),
    'assembler: brand svg URL is content-hashed');
  checks++;
}

console.log(`Branding passed: ${checks} cases — canonical mark, hero gate/splash, footer on games + 4 gameplay pages, titles/metadata, manifest icons preserved, shared styles, hashed asset.`);
