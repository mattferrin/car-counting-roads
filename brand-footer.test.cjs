/* Adaptive brand footer + commit hash (brand-footer.js): the scale is
 * a pure, reversible function of distance-from-bottom; the hash comes
 * from the loaded page's embedded SHA in every environment; nothing
 * here reloads. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const BrandFooter = require('./brand-footer.js');
const { JSDOM } = require('jsdom');

let checks = 0;
const { scaleForDistance, MIN_SCALE, FULL_WITHIN, COMPACT_AT } = BrandFooter;

// Endpoints: full at/near the bottom (and for fitting pages, distance
// 0), compact deep in scrollable gameplay.
assert.equal(scaleForDistance(0), 1, 'fits / at bottom: full size');
assert.equal(scaleForDistance(FULL_WITHIN), 1, 'near bottom: full size');
assert.equal(scaleForDistance(COMPACT_AT), MIN_SCALE, 'compact threshold');
assert.equal(scaleForDistance(5000), MIN_SCALE, 'deep gameplay: stays compact');
assert.equal(scaleForDistance(-50), 1, 'overscroll past bottom: full size');
assert.equal(scaleForDistance(NaN), 1, 'invalid distance: full size, never NaN scale');
checks++;

// Monotonic + reversible: scrolling away shrinks, returning retraces
// exactly the same sizes (same pure function, no direction state).
let prev = 1;
for (let d = 0; d <= 400; d += 5) {
  const s = scaleForDistance(d);
  assert(s <= prev + 1e-12, `monotonic shrink at ${d}px`);
  assert(s >= MIN_SCALE && s <= 1, `scale in range at ${d}px`);
  prev = s;
}
for (const d of [20, 60, 101, 150, 189]) {
  assert.equal(scaleForDistance(d), scaleForDistance(d), `reversible at ${d}px`);
}
// Shrinking begins before meaningful overlap: already visibly smaller
// within the first screenful of travel away from the bottom.
assert(scaleForDistance(60) < 0.92, 'shrinking well before 60px from bottom');
assert(scaleForDistance(101) < 0.75 && scaleForDistance(101) > 0.6,
  'mid-range is a gentle intermediate, not a snap');
checks++;

// Reduced motion: no intermediate sizes.
assert.equal(scaleForDistance(0, true), 1, 'reduced motion: full at bottom');
assert.equal(scaleForDistance(FULL_WITHIN, true), 1, 'reduced motion: full near bottom');
assert.equal(scaleForDistance(FULL_WITHIN + 1, true), MIN_SCALE,
  'reduced motion: compact elsewhere, no in-between');
checks++;

// Distance-from-bottom geometry.
{
  const win = { scrollY: 300, innerHeight: 700 };
  const doc = { documentElement: { scrollHeight: 2000, scrollTop: 300 },
    body: { scrollHeight: 1900 } };
  assert.equal(BrandFooter.distanceFromBottom(win, doc), 1000, 'distance mid-page');
  win.scrollY = 1300;
  assert.equal(BrandFooter.distanceFromBottom(win, doc), 0, 'distance at bottom');
  win.scrollY = 0; win.innerHeight = 2500;
  assert.equal(BrandFooter.distanceFromBottom(win, doc), 0, 'short page: distance 0');
  checks++;
}

// Hash: filled from the embedded meta in every environment (the
// function takes no pathname at all), hidden without a valid meta.
{
  const SHA = 'a'.repeat(40);
  function fakeDoc(metaContent, tagCount) {
    const tags = Array.from({ length: tagCount }, () => ({
      textContent: '', hidden: true,
      removeAttribute(name) { if (name === 'hidden') this.hidden = false; },
    }));
    return {
      tags,
      querySelector: (sel) => (sel.includes('release-sha') && metaContent !== null
        ? { getAttribute: () => metaContent } : null),
      querySelectorAll: (sel) => (sel === '.version-tag' ? tags : []),
    };
  }
  const doc = fakeDoc(SHA, 2);
  assert.equal(BrandFooter.showVersionTags(doc), 2, 'both hero tags filled');
  assert(doc.tags.every((t) => t.textContent === 'aaaaaaa' && !t.hidden),
    'short embedded SHA shown');
  const noMeta = fakeDoc(null, 1);
  assert.equal(BrandFooter.showVersionTags(noMeta), 0, 'no meta: nothing shown');
  assert.equal(noMeta.tags[0].hidden, true, 'no meta: tag stays hidden');
  const badMeta = fakeDoc('not-a-sha', 1);
  assert.equal(BrandFooter.showVersionTags(badMeta), 0, 'invalid meta: nothing shown');
  checks++;
}

// Install wiring with fakes: sets --brand-scale from scroll position,
// updates on scroll, reduced-motion collapses to compact, and never
// touches location/reload.
{
  const SHA = 'b'.repeat(40);
  function fakeInstall(reduced) {
    const listeners = {};
    const footer = { style: { props: {},
      setProperty(k, v) { this.props[k] = v; } } };
    const tag = { textContent: '', removeAttribute() {} };
    const doc = {
      documentElement: { scrollHeight: 3000, scrollTop: 0 },
      body: { scrollHeight: 3000 },
      querySelector: (sel) => sel === '.brand-footer' ? footer
        : { getAttribute: () => SHA },
      querySelectorAll: () => [tag],
    };
    const win = {
      document: doc, scrollY: 0, innerHeight: 700,
      matchMedia: () => ({ matches: reduced, addEventListener() {} }),
      addEventListener: (name, fn) => { listeners[name] = fn; },
      requestAnimationFrame: (fn) => fn(),
      location: { reload() { throw new Error('must never reload'); } },
    };
    assert.equal(BrandFooter.install(win), true, 'installs');
    return { win, footer, listeners, tag };
  }
  const a = fakeInstall(false);
  assert.equal(a.tag.textContent, 'bbbbbbb', 'hash filled on install');
  assert.equal(a.footer.style.props['--brand-scale'], MIN_SCALE.toFixed(4),
    'top of a long page: compact');
  a.win.scrollY = 2300; // distance 0
  a.listeners.scroll();
  assert.equal(a.footer.style.props['--brand-scale'], (1).toFixed(4),
    'returning to the bottom: full size again');
  a.win.scrollY = 2200; // distance 100
  a.listeners.scroll();
  const mid = parseFloat(a.footer.style.props['--brand-scale']);
  assert(mid > MIN_SCALE && mid < 1, 'mid-range intermediate scale');
  const b = fakeInstall(true);
  assert.equal(b.footer.style.props['--brand-scale'], MIN_SCALE.toFixed(4),
    'reduced motion: compact away from bottom');
  checks++;
}

// Page wiring: every user-facing page loads the shared stylesheet +
// script; landing/splash hash sits under the hero with no footer.
{
  const root = __dirname;
  const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  for (const page of ['index.html', 'games.html', 'privacy.html',
    'addition-quest.html', 'cancellation-quest.html',
    'addition-play.html', 'cancellation-garage.html', 'free-play.html',
    'install.html']) {
    const html = read(page);
    assert(html.includes('<link rel="stylesheet" href="brand-footer.css">'),
      `${page}: brand stylesheet`);
    assert(html.includes('<script src="brand-footer.js"></script>'),
      `${page}: brand script`);
    if (page === 'games.html' || page === 'privacy.html') {
      assert(!(html.match(/<span class="version-tag" hidden><\/span>/g) || []).length,
        `${page}: no static hash tag — brand-footer.js injects it with the footer`);
    } else {
      assert((html.match(/<span class="version-tag" hidden><\/span>/g) || []).length >= 1,
        `${page}: carries a commit hash tag`);
    }
    assert(!html.includes('release-sha'), `${page}: no committed release-sha meta`);
  }
  const index = read('index.html');
  assert(!index.includes('<footer class="brand-footer">'),
    'index: hash under hero, no duplicated footer');
  checks++;
  /* Subtle fuzz halo (Matt, 2026-12-20): feathered cream radial
   * behind mark+hash as one unit, no hard edge/pill, click-through,
   * no layout effect; footer anchor stays fixed bottom-left. */
  const css = read('brand-footer.css');
  assert(/\.brand-footer-inner::before \{[^}]*radial-gradient/.test(css) &&
    /\.brand-footer-inner::before \{[^}]*rgba\(253, 248, 236, 0\)/.test(css) &&
    /\.brand-footer-inner::before \{[^}]*pointer-events: none/.test(css) &&
    /\.brand-footer-inner::before \{[^}]*position: absolute/.test(css),
    'footer halo is a feathered noninteractive radial, fully transparent at its edge');
  assert(!/\.brand-footer-inner::before \{[^}]*border/.test(css),
    'footer halo has no outline/pill edge');
  assert(/\.brand-footer \{[^}]*position: fixed/.test(css) &&
    /\.brand-footer \{[^}]*pointer-events: none/.test(css),
    'footer stays fixed and click-through');
  checks += 3;
}

// Dedup (landing/grown-ups slice): the brand footer markup has ONE
// source — FOOTER_HTML in brand-footer.js — and the game list and
// privacy pages carry no static copy. brand-footer.js injects it on
// exactly those two pages (pathname-gated, idempotent), fills its
// hash tag, and the rendered footer is byte-identical to the static
// markup it replaced. Hero pages (index/install) keep their static
// in-flow version-tag wraps: the wrap reserves its line box in flow,
// so a runtime injection would shift the hero on first paint; the
// fixed footer is bottom-of-page and not first-paint critical, so
// only the footer dedups. Gameplay pages keep their static footers
// in this slice (separate slices own those pages).
{
  const root = __dirname;
  const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  const FOOTER = '<footer class="brand-footer"><div class="brand-footer-inner">'
    + '<img class="brand-mark brand-mark--footer" src="mathachoo-brand.svg" alt="Mathachoo!" width="600" height="148" draggable="false">'
    + '<p class="version-tag-wrap"><span class="version-tag" hidden></span></p></div></footer>';
  assert.equal(BrandFooter.FOOTER_HTML, FOOTER,
    'brand-footer.js: FOOTER_HTML is the canonical footer markup');
  assert.equal(BrandFooter.FOOTER_HTML.length, 277, 'footer markup is 277 bytes');
  assert.equal(typeof BrandFooter.ensureFooter, 'function',
    'brand-footer.js exports ensureFooter');
  assert.equal(typeof BrandFooter.isFooterPage, 'function',
    'brand-footer.js exports isFooterPage');
  for (const p of ['/games.html', '/test/games.html', '/privacy.html',
    '/test/privacy.html', 'games', 'privacy']) {
    assert.equal(BrandFooter.isFooterPage(p), true, `footer page: ${p}`);
  }
  for (const p of ['/', '/index.html', '/test/', '/install.html',
    '/addition-quest.html', '/test/addition-play.html', '/free-play.html', '']) {
    assert.equal(BrandFooter.isFooterPage(p), false, `not a footer-injection page: ${p}`);
  }
  checks++;
  for (const page of ['games.html', 'privacy.html']) {
    const html = read(page);
    assert(!html.includes('<footer class="brand-footer">'),
      `${page}: no static footer copy (single source is brand-footer.js)`);
    assert(!html.includes('version-tag'),
      `${page}: no static version-tag copy either — it arrives with the footer`);
    assert(html.includes('<script src="brand-footer.js"></script>'),
      `${page}: brand script still loaded (it injects the footer)`);
  }
  checks++;
  // Runtime, in jsdom: a deployed games/privacy page (release-sha
  // meta added, as the assembler stamps it) gains exactly one footer
  // whose outerHTML is byte-identical to the old static markup, with
  // the hash filled; install is idempotent; index gains no footer.
  const SHA = 'c'.repeat(40);
  for (const page of ['games.html', 'privacy.html']) {
    const dom = new JSDOM(read(page), { url: `https://example.test/test/${page}` });
    const doc = dom.window.document;
    const meta = doc.createElement('meta');
    meta.setAttribute('name', 'release-sha');
    meta.setAttribute('content', SHA);
    doc.head.appendChild(meta);
    assert.equal(doc.querySelector('.brand-footer'), null,
      `${page}: no footer before the brand script runs`);
    assert.equal(BrandFooter.install(dom.window), true, `${page}: install runs`);
    const footer = doc.querySelector('.brand-footer');
    assert(footer, `${page}: footer injected`);
    const ref = new JSDOM(`<body>${FOOTER}</body>`).window.document
      .querySelector('.brand-footer');
    ref.querySelector('.version-tag').textContent = 'ccccccc';
    ref.querySelector('.version-tag').removeAttribute('hidden');
    // install() also couples the scale onto the footer element
    // (a static footer receives the same inline property).
    ref.style.setProperty('--brand-scale',
      footer.style.getPropertyValue('--brand-scale'));
    assert.equal(footer.outerHTML, ref.outerHTML,
      `${page}: rendered footer identical to the replaced static markup (same-DOM serialization)`);
    assert.equal(doc.querySelectorAll('.brand-footer').length, 1,
      `${page}: exactly one footer`);
    assert.equal(footer.querySelector('.version-tag').textContent, 'ccccccc',
      `${page}: injected hash tag filled from the embedded SHA`);
    assert.equal(footer.querySelector('.version-tag').hasAttribute('hidden'), false,
      `${page}: injected hash tag revealed`);
    assert.equal(BrandFooter.ensureFooter(doc, `/test/${page}`), footer,
      `${page}: ensureFooter is idempotent (same element, no duplicate)`);
    dom.window.close();
  }
  checks++;
  {
    const dom = new JSDOM(read('index.html'), { url: 'https://example.test/test/' });
    assert.equal(BrandFooter.ensureFooter(dom.window.document, '/test/'), null,
      'index: hero page gets no injected footer');
    assert.equal(dom.window.document.querySelector('.brand-footer'), null,
      'index: still no footer element after ensureFooter');
    dom.window.close();
  }
  checks++;
}

console.log(`Brand footer passed: ${checks} cases — distance-from-bottom curve (endpoints, monotonic, reversible, early shrink), reduced-motion binary, geometry, embedded-SHA hash in all environments, install/scroll wiring without reload, page wiring.`);
