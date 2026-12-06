/* Release freshness check: make a stale cached page heal itself.
 *
 * The problem it solves: GitHub Pages serves every file — HTML included —
 * with `Cache-Control: max-age=600` and no per-file distinction, and the
 * HTML files themselves carry no version. The `?v=N` pins on CSS/JS only
 * help when the HTML is fresh: a browser holding a stale HTML copy past
 * the 10-minute window (back-forward cache, a sticky edge cache, a phone
 * that keeps the tab) keeps requesting the old `?v=28` assets from its own
 * cache even though the server has new content. No custom headers are
 * possible on Pages, and there is no service worker (deliberately: a bad
 * one makes staleness worse).
 *
 * The mechanism: the deploy workflow already writes `release.json` next
 * to every page, naming the deployed commit SHA (`assemble-pages.cjs`).
 * On load this script fetches `./release.json` with a cache-busting query
 * and `cache: 'no-store'`, and compares its `sha` with the SHA this
 * browser stored from a previous visit (sessionStorage):
 *   - first visit ever: store the SHA, do nothing (nothing to compare);
 *   - same SHA: store it, do nothing;
 *   - different SHA: this page is from an older deploy — store the new
 *     SHA, record that we already reloaded for it, and reload once.
 * A normal reload revalidates the HTML against the server (ETag), so the
 * fresh page loads; the reloaded-for guard plus the stored SHA make a
 * second reload impossible, so a fresh load never loops.
 *
 * Safety rails: the fetch is best-effort — offline, file://, a 404, or a
 * bad payload silently does nothing, never blocks the game, and never
 * throws. The check re-runs when a page returns from the back-forward
 * cache (`pageshow` with `persisted`) or a hidden tab becomes visible.
 * It never reloads after the player has interacted (pointerdown/keydown):
 * yanking a page mid-problem would lose progress, so an in-play page
 * simply self-corrects on its next load. One check runs at a time.
 *
 * The version tag: each page carries a `.version-tag` span in its footer
 * with that page's main-script `?v=N` (the only deploy version that can
 * be embedded without breaking the workflow's byte verification — the
 * deployed bytes must equal the committed bytes, so no SHA can be baked
 * into the HTML). This script unhides the tag on /test/ only (same
 * runtime-path pattern as the /aliya/ mermaid branch); production and
 * Aliya stay clean. The tag is a staging label, not game UI.
 */
(function (root) {
  'use strict';

  var STORED_KEY = 'cq-release-sha';
  var RELOADED_KEY = 'cq-reloaded-for-sha';

  // Pure decision: reload only when this browser has seen a previous
  // deploy (storedSha exists) and the server now names a different one,
  // and we have not already reloaded for that SHA (the loop guard).
  function shouldReload(storedSha, fetchedSha, reloadedForSha) {
    if (!storedSha || !fetchedSha) return false;
    if (storedSha === fetchedSha) return false;
    if (reloadedForSha === fetchedSha) return false;
    return true;
  }

  function isTestPath(pathname) {
    return (pathname || '').indexOf('/test/') !== -1;
  }

  // Unhide the embedded version tag on /test/ only; everywhere else it
  // stays hidden. Returns how many tags were shown.
  function showVersionTags(doc, pathname) {
    if (!doc || !isTestPath(pathname)) return 0;
    var tags = doc.querySelectorAll ? doc.querySelectorAll('.version-tag') : [];
    var shown = 0;
    for (var i = 0; i < tags.length; i++) {
      if (tags[i].removeAttribute) tags[i].removeAttribute('hidden');
      shown++;
    }
    return shown;
  }

  function createChecker(deps) {
    deps = deps || {};
    var fetchFn = deps.fetchFn;
    var storage = deps.storage;
    var reloadFn = deps.reloadFn;
    var nowFn = deps.nowFn || Date.now;
    var inFlight = null;

    function getStored(key) {
      try { return storage ? storage.getItem(key) : null; } catch (e) { return null; }
    }
    function setStored(key, value) {
      try { if (storage) storage.setItem(key, value); } catch (e) { /* storage unavailable: check is best-effort */ }
    }

    // Returns a promise of true when a reload was triggered, else false.
    // Never rejects: every failure path resolves false.
    function check() {
      if (inFlight) return inFlight;
      if (typeof fetchFn !== 'function' || typeof reloadFn !== 'function') {
        return Promise.resolve(false);
      }
      inFlight = Promise.resolve()
        .then(function () {
          return fetchFn('release.json?_=' + nowFn(), { cache: 'no-store' });
        })
        .then(function (res) {
          if (!res || !res.ok) return false;
          return res.json();
        })
        .then(function (data) {
          if (!data || typeof data.sha !== 'string' || !data.sha) return false;
          var fetched = data.sha;
          var stored = getStored(STORED_KEY);
          var reloadedFor = getStored(RELOADED_KEY);
          if (!shouldReload(stored, fetched, reloadedFor)) {
            setStored(STORED_KEY, fetched);
            return false;
          }
          setStored(STORED_KEY, fetched);
          setStored(RELOADED_KEY, fetched);
          reloadFn();
          return true;
        })
        .catch(function () { return false; })
        .then(function (result) { inFlight = null; return result; },
          function () { inFlight = null; return false; });
      return inFlight;
    }

    return {
      check: check,
      shouldReload: shouldReload,
      isTestPath: isTestPath,
      showVersionTags: showVersionTags,
    };
  }

  function install(win) {
    win = win || root;
    var doc = win.document;
    if (!doc || doc.__countingReleaseCheck) return false;
    doc.__countingReleaseCheck = true;
    var storage;
    try { storage = win.sessionStorage; } catch (e) { storage = undefined; }
    var checker = createChecker({
      fetchFn: typeof win.fetch === 'function' ? win.fetch.bind(win) : undefined,
      storage: storage,
      reloadFn: function () { win.location.reload(); },
      nowFn: Date.now,
    });
    var interacted = false;
    function markInteracted() { interacted = true; }
    function maybeCheck() { if (!interacted) checker.check(); }
    checker.showVersionTags(doc, win.location && win.location.pathname);
    if (doc.addEventListener) {
      doc.addEventListener('pointerdown', markInteracted, { once: true, capture: true });
      doc.addEventListener('keydown', markInteracted, { once: true, capture: true });
      doc.addEventListener('visibilitychange', function () {
        if (doc.visibilityState === 'visible') maybeCheck();
      });
    }
    if (win.addEventListener) {
      win.addEventListener('pageshow', function (e) { if (e && e.persisted) maybeCheck(); });
    }
    maybeCheck();
    return true;
  }

  var api = {
    createChecker: createChecker,
    shouldReload: shouldReload,
    isTestPath: isTestPath,
    showVersionTags: showVersionTags,
    install: install,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ReleaseCheck = api;
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    try { install(window); } catch (e) { /* never break page load */ }
  }
})(typeof window === 'undefined' ? globalThis : window);
