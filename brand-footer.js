/* Adaptive Mathachoo! footer + commit hash.
 *
 * The footer mark is fixed to the bottom-left of the viewport
 * (brand-footer.css). This script couples its scale directly to the
 * distance from the bottom of the scrollable content — no scroll
 * direction detection, no collision tracking:
 *   - content fits, or the reader is at/near the bottom: full size;
 *   - scrolling away from the bottom: it shrinks smoothly into the
 *     corner, beginning almost immediately so it is already small
 *     before content slides meaningfully underneath it;
 *   - deep in scrollable gameplay: compact (40%, slightly faded);
 *   - returning toward the bottom: the same curve in reverse
 *     expands it. The function is a pure, reversible function of
 *     distance, so reversing direction retraces the same sizes with
 *     no lag, flicker or layout shift (transform + one CSS variable
 *     on a fixed element; page content never reflows).
 * Reduced motion: no intermediate sizes — full near the bottom,
 * compact elsewhere (the change is still driven by the reader's own
 * scrolling, never by a timed animation).
 *
 * The commit hash (.version-tag) is filled here on every page from
 * the running page's own embedded release-sha meta — the actual
 * loaded release, never the latest available commit — in every
 * environment. On landing/splash it sits beneath the hero mark; no
 * footer is duplicated there.
 *
 * Single source for the footer markup (landing/grown-ups dedup,
 * 2026-12-24): FOOTER_HTML below is the only copy of the brand
 * footer. The game list (games.html) and the standalone privacy
 * page (privacy.html) carry no static footer; install() injects it
 * there (ensureFooter, pathname-gated, idempotent) before filling
 * its hash tag, so the rendered footer is identical to the static
 * markup it replaced. That trade is safe for these two pages
 * because the footer is fixed to the bottom of the viewport — it
 * is not first-paint or in-flow content, and the end-of-content
 * spacer (brand-footer.css body:has(> .brand-footer)::after) is a
 * fixed height that does not depend on when the footer arrives.
 * The hero version-tag wraps on index/install deliberately stay
 * static: they sit in flow under the hero mark and their reserved
 * line box prevents a first-paint shift, so injecting them would
 * move the hero. Gameplay pages keep their static footers in this
 * slice. With JavaScript off, games/privacy show no footer mark —
 * accepted for a decorative, click-through signature whose hash
 * was already JS-filled. This script never reloads anything:
 * release-check.js owns stale-page healing (in <head> on navigation
 * pages, so this script is what fills their hash once parsed). With
 * no valid meta (the committed repo pages) the tag
 * stays hidden and its reserved line box keeps layout still. */
(function (root) {
  'use strict';

  var MIN_SCALE = 0.4;      // compact size deep in gameplay
  var FULL_WITHIN = 12;     // px from the bottom: still full size
  var COMPACT_AT = 190;     // px from the bottom: fully compact
  var SHA_RE = /^[0-9a-f]{40}$/;

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  // Pure scale curve. Smoothstep easing: gentle at both ends, so the
  // mark starts shrinking slowly, moves fastest mid-range, and
  // settles into the corner without a snap.
  function scaleForDistance(distance, reducedMotion) {
    var d = typeof distance === 'number' && isFinite(distance) ? distance : 0;
    if (d <= FULL_WITHIN) return 1;
    if (reducedMotion) return MIN_SCALE;
    var t = clamp01((d - FULL_WITHIN) / (COMPACT_AT - FULL_WITHIN));
    var eased = t * t * (3 - 2 * t);
    return 1 - (1 - MIN_SCALE) * eased;
  }

  function distanceFromBottom(win, doc) {
    var el = doc && doc.documentElement;
    if (!el) return 0;
    var height = Math.max(el.scrollHeight || 0,
      doc.body ? doc.body.scrollHeight || 0 : 0);
    var y = typeof win.scrollY === 'number' ? win.scrollY
      : (el.scrollTop || 0);
    var viewport = typeof win.innerHeight === 'number' ? win.innerHeight : 0;
    return Math.max(0, height - (y + viewport));
  }

  // The one canonical footer markup (277 bytes), formerly copied
  // byte-identically into games.html and privacy.html (and still
  // carried statically by the gameplay pages, outside this slice).
  var FOOTER_INNER_HTML = '<div class="brand-footer-inner">'
    + '<img class="brand-mark brand-mark--footer" src="mathachoo-brand.svg" alt="Mathachoo!" width="600" height="148" draggable="false">'
    + '<p class="version-tag-wrap"><span class="version-tag" hidden></span></p></div>';
  var FOOTER_HTML = '<footer class="brand-footer">' + FOOTER_INNER_HTML + '</footer>';

  // Only the game list and the standalone privacy page get an
  // injected footer: they are the two pages whose static copies
  // this dedup removed. Hero pages (index/install, incl. the
  // directory root) must never gain a footer, and gameplay pages
  // already carry theirs statically, so injecting there would
  // duplicate it. Extensionless spellings are accepted, matching
  // release-check.js's navigation classification.
  function isFooterPage(pathname) {
    var base = String(pathname || '').split('/').pop() || '';
    return base === 'games.html' || base === 'privacy.html'
      || base === 'games' || base === 'privacy';
  }

  // Return the page's footer, injecting the canonical markup as a
  // direct body child first when this is a footer-injection page
  // and none exists yet. Idempotent: an existing footer (static or
  // previously injected) is returned untouched, never duplicated.
  function ensureFooter(doc, pathname) {
    if (!doc || !doc.querySelector) return null;
    var existing = doc.querySelector('.brand-footer');
    if (existing) return existing;
    if (!isFooterPage(pathname)) return null;
    if (!doc.createElement || !doc.body || !doc.body.appendChild) return null;
    var footer = doc.createElement('footer');
    if (!footer) return null;
    footer.className = 'brand-footer';
    footer.innerHTML = FOOTER_INNER_HTML;
    doc.body.appendChild(footer);
    return footer;
  }

  function getPageSha(doc) {
    try {
      var meta = doc && doc.querySelector
        ? doc.querySelector('meta[name="release-sha"]') : null;
      var value = meta && meta.getAttribute
        ? String(meta.getAttribute('content') || '').trim().toLowerCase() : '';
      return SHA_RE.test(value) ? value : null;
    } catch (e) { return null; }
  }

  // Fill every hash tag on the page (hero or footer) with the short
  // embedded SHA and reveal it, whatever environment is serving.
  function showVersionTags(doc) {
    var sha = getPageSha(doc);
    if (!sha || !doc.querySelectorAll) return 0;
    var tags = doc.querySelectorAll('.version-tag');
    var shown = 0;
    for (var i = 0; i < tags.length; i++) {
      tags[i].textContent = sha.slice(0, 7);
      if (tags[i].removeAttribute) tags[i].removeAttribute('hidden');
      shown++;
    }
    return shown;
  }

  function install(win) {
    win = win || root;
    var doc = win.document;
    if (!doc || doc.__mathachooBrandFooter) return false;
    doc.__mathachooBrandFooter = true;
    try {
      ensureFooter(doc, win.location && win.location.pathname);
    } catch (e) { /* never break the page */ }
    try { showVersionTags(doc); } catch (e) { /* never break the page */ }
    var footer = doc.querySelector ? doc.querySelector('.brand-footer') : null;
    if (!footer || !footer.style || !footer.style.setProperty) return true;

    var media = null;
    try {
      media = typeof win.matchMedia === 'function'
        ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;
    } catch (e) { media = null; }
    var queued = false;
    var lastScale = null;
    function update() {
      queued = false;
      var scale = scaleForDistance(distanceFromBottom(win, doc),
        !!(media && media.matches));
      if (lastScale !== null && Math.abs(scale - lastScale) < 0.001) return;
      lastScale = scale;
      footer.style.setProperty('--brand-scale', scale.toFixed(4));
    }
    function schedule() {
      if (queued) return;
      queued = true;
      if (typeof win.requestAnimationFrame === 'function') {
        win.requestAnimationFrame(update);
      } else { update(); }
    }
    update();
    if (win.addEventListener) {
      win.addEventListener('scroll', schedule, { passive: true });
      win.addEventListener('resize', schedule);
      win.addEventListener('orientationchange', schedule);
      win.addEventListener('load', schedule);
      win.addEventListener('pageshow', schedule);
    }
    if (media && media.addEventListener) media.addEventListener('change', schedule);
    // Gameplay grows/shrinks the board without scrolling; the footer
    // must re-derive its size when the content height changes. The
    // footer is fixed, so observing the body cannot loop.
    try {
      if (win.ResizeObservers && doc.body) {
        var scaleWatcher = win.ResizeObservers.create('brand-footer', schedule);
        if (scaleWatcher) scaleWatcher.observe(doc.body);
      }
    } catch (e) { /* scroll/resize handling still covers it */ }
    return true;
  }

  var api = {
    MIN_SCALE: MIN_SCALE,
    FULL_WITHIN: FULL_WITHIN,
    COMPACT_AT: COMPACT_AT,
    scaleForDistance: scaleForDistance,
    distanceFromBottom: distanceFromBottom,
    getPageSha: getPageSha,
    showVersionTags: showVersionTags,
    FOOTER_HTML: FOOTER_HTML,
    FOOTER_INNER_HTML: FOOTER_INNER_HTML,
    isFooterPage: isFooterPage,
    ensureFooter: ensureFooter,
    install: install,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BrandFooter = api;
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    try { install(window); } catch (e) { /* never break page load */ }
  }
})(typeof window === 'undefined' ? globalThis : window);
