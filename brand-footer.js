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
 * footer is duplicated there. This script never reloads anything:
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
      if (typeof win.ResizeObserver === 'function' && doc.body) {
        new win.ResizeObserver(schedule).observe(doc.body);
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
    install: install,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BrandFooter = api;
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    try { install(window); } catch (e) { /* never break page load */ }
  }
})(typeof window === 'undefined' ? globalThis : window);
