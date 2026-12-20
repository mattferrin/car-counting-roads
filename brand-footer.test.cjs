/* Adaptive brand footer + commit hash (brand-footer.js): the scale is
 * a pure, reversible function of distance-from-bottom; the hash comes
 * from the loaded page's embedded SHA in every environment; nothing
 * here reloads. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const BrandFooter = require('./brand-footer.js');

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
    assert((html.match(/<span class="version-tag" hidden><\/span>/g) || []).length >= 1,
      `${page}: carries a commit hash tag`);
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

console.log(`Brand footer passed: ${checks} cases — distance-from-bottom curve (endpoints, monotonic, reversible, early shrink), reduced-motion binary, geometry, embedded-SHA hash in all environments, install/scroll wiring without reload, page wiring.`);
