/* Release freshness check: make a stale cached page heal itself.
 *
 * The problem it solves: GitHub Pages serves every file — HTML included —
 * with `Cache-Control: max-age=600` and no per-file distinction. A browser
 * holding a stale HTML copy past the 10-minute window (back-forward cache,
 * a sticky edge cache, a phone that keeps the tab) keeps requesting the old
 * assets from its own cache even though the server has new content.
 *
 * Option G (2027-01-01) adds the offline keeper below: an
 * enhancement-only service worker (assembler-generated sw.js, sealed
 * per-build shell cache, network-first HTML) whose registration
 * bootstrap lives here because this script already fetches
 * release.json no-store on every load. The kill switch rides that
 * same fetch: a release.json with `kill: true` unregisters the
 * worker and deletes its sealed caches, and the bootstrap consults
 * the kill state BEFORE registering. After registration the keeper
 * proves itself with a fail-closed self-test (worker probe SHA vs
 * release.json SHA, plus one ?h= asset's bytes hashed and compared);
 * any doubt unregisters it and the page runs exactly as it did
 * before Option G. Nothing here gates play on the keeper.
 *
 * The mechanism: the deploy workflow writes `release.json` next to every
 * page, naming that slice's deployed commit SHA, and stamps the same SHA
 * into every deployed HTML file as
 * `<meta name="release-sha" content="<40-hex SHA>">` immediately after
 * `<head>` (the assembler inserts it at deploy time; the committed HTML
 * carries no meta tag, so the repo bytes stay the deploy's source bytes).
 * On load this script reads the RUNNING page's own SHA from that meta tag
 * — the page's identity — and fetches `./release.json` with a cache-busting
 * query and `cache: 'no-store'`. The decision is a verification of the
 * page against fresh metadata, not merely "the server named a new SHA":
 *   - page identity equals the fetched SHA: this page IS the current
 *     deploy — never reload, whatever sessionStorage holds;
 *   - page identity differs from the fetched SHA: this HTML is stale (a
 *     first visit with a cached copy, or mixed-version assets after a
 *     deploy) — store the new SHA, record that we already reloaded for
 *     it, and reload once. A normal reload revalidates the HTML against
 *     the server (ETag), so the fresh page loads.
 *   - no meta tag (an older deployed page predating this change): fall
 *     back to the old stored-SHA comparison — reload only if a stored SHA
 *     exists and differs from the fetched one; with no stored SHA, do
 *     nothing. Missing identity alone never reloads.
 * The reloaded-for guard makes a second reload for the same fetched SHA
 * impossible, so a fresh load never loops — even when fresh content is
 * temporarily unavailable and the reloaded page is still stale.
 *
 * Storage is namespaced per environment (`cq-release-sha:<env>`,
 * `cq-reloaded-for-sha:<env>`, env from the pathname: '' or '/' is
 * production, '/test/' is test).
 * The two slices share one origin, so unscoped keys let one environment
 * poison another's comparison — a stored SHA from /test/ must never cause a reload
 * decision on / and vice versa. The reloaded-for
 * guard is additionally scoped by page class (navigation pages use a
 * `:nav` suffix): a gameplay page healing first must not block a stale
 * landing page in the same session from healing, or vice versa; each
 * class still reloads at most once per fetched SHA, so no loop.
 *
 * Safety rails: the fetch is best-effort — offline, file://, a 404, a bad
 * payload, or a missing/invalid meta tag silently does nothing, never
 * blocks the game, and never throws. A fetch failure never triggers a
 * reload. The check re-runs when a page returns from the back-forward
 * cache (`pageshow` with `persisted`) or a hidden tab becomes visible.
 * The interaction guard is re-evaluated when the fetch resolves, not
 * only when it starts: no page ever reloads after a pointerdown/keydown
 * in any environment, so a parent opening Grown-ups, changing a
 * setting, tapping Play, or toggling a privacy choice, or tapping
 * Install, is never yanked mid-action — and a game a child is playing
 * is never yanked back to its start by a deploy that lands while the
 * game sits idle. (Gameplay once healed on return to a stale /test/
 * tab even after interaction; that reload restarted the exercise and
 * lost the child's moves, so the exception was removed: a stale
 * gameplay page now heals on its next fresh entry instead, and an
 * in-session reload restores the exercise's board progress from
 * sessionStorage.) A suppressed reload does not consume
 * the reloaded-for guard, so the next fresh load can still heal. A
 * pagehide (splash auto-forward or any navigation away) also suppresses
 * a late reload. One check runs at a time.
 *
 * The version tag: each page carries an empty `.version-tag` span
 * beneath its brand mark (on games/privacy the span arrives with the
 * footer brand-footer.js injects from its FOOTER_HTML source). This
 * script fills it with the short release
 * SHA (first 7 chars of the page's embedded release-sha meta — the
 * actual loaded release, not the latest available commit) and unhides
 * it in every environment when the tag already exists; on navigation
 * pages the checker runs in <head> before the tag is parsed, and
 * brand-footer.js fills it later while owning the adaptive footer
 * scaling. Neither script's tag work affects the reload decision
 * above. The `?v=N` pins on CSS/JS are content hashes at deploy time,
 * so they no longer name a version — the tag shows the release SHA
 * instead.
 */
(function (root) {
  'use strict';

  var SHA_RE = /^[0-9a-f]{40}$/;

  // Normalize a candidate SHA (meta content, release.json sha, a stored
  // value) to lowercase 40-hex, or null when it is not a valid SHA.
  // Invalid values are treated as absent everywhere: they can never
  // cause a reload, only a valid identity or a valid fetched SHA can.
  function normalizeSha(value) {
    if (typeof value !== 'string') return null;
    var sha = value.trim().toLowerCase();
    return SHA_RE.test(sha) ? sha : null;
  }

  function shortSha(sha) {
    var valid = normalizeSha(sha);
    return valid ? valid.slice(0, 7) : null;
  }

  function isTestPath(pathname) {
    return (pathname || '').indexOf('/test/') !== -1;
  }

  // Navigation pages carry parent settings / choices / the entry tap,
  // so they get the strictest interaction guard in every environment.
  // The landing page is usually served at a directory root ('' or a
  // trailing slash) as well as by its index.html name. The install
  // page is navigation too: a parent tapping Install or Play must
  // never be yanked by a late freshness response. (Hosting does not
  // canonicalize .html away today; the extensionless spelling is
  // classified as well so a future clean-URL route stays guarded.)
  function isNavigationPath(pathname) {
    var base = (pathname || '').split('/').pop() || '';
    return base === '' || base === 'index.html' || base === 'games.html'
      || base === 'privacy.html' || base === 'install.html'
      || base === 'install';
  }

  // Which slice is serving this pathname. The slices share one origin,
  // so the environment comes from the path, not the host.
  function environmentFromPath(pathname) {
    pathname = pathname || '';
    if (pathname.indexOf('/test/') !== -1) return 'test';
    return 'production';
  }

  function storageKeys(environment, navigation) {
    var env = environment || 'production';
    return {
      stored: 'cq-release-sha:' + env,
      reloadedFor: 'cq-reloaded-for-sha:' + env + (navigation ? ':nav' : ''),
    };
  }

  // The running page's own identity: the release-sha meta tag the
  // assembler stamps into deployed HTML. Null when the tag is absent
  // (older deployed page) or its content is not a valid SHA.
  function getPageSha(doc) {
    try {
      if (!doc || typeof doc.querySelector !== 'function') return null;
      var meta = doc.querySelector('meta[name="release-sha"]');
      if (!meta || typeof meta.getAttribute !== 'function') return null;
      return normalizeSha(meta.getAttribute('content'));
    } catch (e) {
      return null;
    }
  }

  // Pure decision. `pageSha` is the running page's own identity (null
  // when the page carries no valid meta tag); `fetchedSha` is the fresh
  // SHA from this environment's release.json; `storedSha` /
  // `reloadedForSha` are this environment's namespaced stored values.
  //   - No valid fetched SHA: never reload (bad payload / fetch failure).
  //   - Page identity known: reload exactly when the identity differs
  //     from the fetched SHA and we have not already reloaded for that
  //     fetched SHA. A stored SHA is not consulted — the identity itself
  //     proves staleness, so a first visit with a cached copy heals, and
  //     a stored SHA from an earlier deploy cannot veto the verdict.
  //   - Page identity unknown (legacy page): fall back to the old
  //     stored-SHA comparison — reload only when a stored SHA exists and
  //     differs from the fetched one. Missing identity alone never
  //     reloads.
  function shouldReload(opts) {
    opts = opts || {};
    var fetched = normalizeSha(opts.fetchedSha);
    if (!fetched) return false;
    var reloadedFor = normalizeSha(opts.reloadedForSha);
    if (reloadedFor === fetched) return false;
    var pageSha = normalizeSha(opts.pageSha);
    if (pageSha) return pageSha !== fetched;
    var stored = normalizeSha(opts.storedSha);
    if (!stored) return false;
    return stored !== fetched;
  }

  // Fill the version tag(s) with the short release SHA and unhide them
  // in every environment. `pathname` is accepted for call-site
  // compatibility and deliberately not consulted: the hash is shown
  // everywhere. `pageSha` may be passed in (install does); otherwise
  // it is read from the document's meta tag. With no valid page
  // identity the tag stays hidden (its repo text is empty) — the tag
  // never blocks anything. Returns how many tags were shown.
  function showVersionTags(doc, pathname, pageSha) {
    if (!doc) return 0;
    var identity = pageSha !== undefined ? normalizeSha(pageSha) : getPageSha(doc);
    if (!identity) return 0;
    var short = identity.slice(0, 7);
    var tags = doc.querySelectorAll ? doc.querySelectorAll('.version-tag') : [];
    var shown = 0;
    for (var i = 0; i < tags.length; i++) {
      if ('textContent' in tags[i]) tags[i].textContent = short;
      if (tags[i].removeAttribute) tags[i].removeAttribute('hidden');
      shown++;
    }
    return shown;
  }

  function notifyRelease(onRelease, data) {
    if (!onRelease) return;
    try { onRelease(data); } catch (e) { /* keeper is enhancement-only */ }
  }

  // The keeper bootstrap for install(): build it only where the
  // platform offers the pieces; any failure leaves keeper null
  // and the freshness check exactly as it was before Option G.
  function buildKeeper(win, doc) {
    try {
      var nav = win.navigator;
      if (!nav || !nav.serviceWorker || typeof win.fetch !== 'function') return null;
      return createOfflineKeeper({
        fetchFn: win.fetch.bind(win),
        serviceWorker: nav.serviceWorker,
        cachesObj: win.caches || null,
        subtle: (win.crypto && win.crypto.subtle) || null,
        doc: doc,
        nowFn: Date.now,
      });
    } catch (e) { return null; }
  }

  // --- Option G offline keeper -------------------------------------
  // All platform access arrives through deps so the suites can drive
  // it with fakes: fetchFn, serviceWorker (navigator.serviceWorker),
  // cachesObj (window.caches), subtle (crypto.subtle), doc, nowFn,
  // timeoutMs, setTimeoutFn/clearTimeoutFn.
  var SEALED_CACHE_PREFIX = 'mathachoo-shell:';

  function createOfflineKeeper(deps) {
    deps = deps || {};
    var fetchFn = deps.fetchFn;
    var sw = deps.serviceWorker || null;
    var cachesObj = deps.cachesObj || null;
    var subtle = deps.subtle || null;
    var doc = deps.doc || null;
    var nowFn = deps.nowFn || Date.now;
    var timeoutMs = deps.timeoutMs || 4000;
    var setT = deps.setTimeoutFn || setTimeout;
    var clearT = deps.clearTimeoutFn || clearTimeout;

    function withTimeout(promise, label) {
      return Promise.race([
        Promise.resolve(promise),
        new Promise(function (resolve, reject) {
          var id = setT(function () { reject(new Error('keeper timeout: ' + label)); }, timeoutMs);
          Promise.resolve(promise).then(
            function () { clearT(id); }, function () { clearT(id); });
        }),
      ]);
    }

    function deleteSealedCaches() {
      if (!cachesObj || typeof cachesObj.keys !== 'function') return Promise.resolve(0);
      return cachesObj.keys().then(function (keys) {
        var mine = keys.filter(function (k) { return k.indexOf(SEALED_CACHE_PREFIX) === 0; });
        return Promise.all(mine.map(function (k) { return cachesObj.delete(k); }))
          .then(function () { return mine.length; });
      }).catch(function () { return 0; });
    }

    // Kill switch + fail-closed teardown share this one path:
    // unregister this scope's worker and delete every sealed cache.
    // Unregistering is not a reload; a running page is untouched.
    function teardown() {
      var unreg = Promise.resolve(false);
      if (sw && typeof sw.getRegistration === 'function') {
        unreg = sw.getRegistration().then(function (reg) {
          return reg && typeof reg.unregister === 'function' ? reg.unregister() : false;
        }).catch(function () { return false; });
      }
      return unreg.then(function () { return deleteSealedCaches(); })
        .then(function () { return true; });
    }

    // The one small known asset: the first script/link URL on the
    // page carrying the assembler's ?h= content hash.
    function pickAsset() {
      try {
        if (!doc || typeof doc.querySelectorAll !== 'function') return null;
        var nodes = doc.querySelectorAll('script[src], link[href]');
        for (var i = 0; i < nodes.length; i++) {
          var url = nodes[i].getAttribute && (nodes[i].getAttribute('src') || nodes[i].getAttribute('href'));
          var m = url && /[?&]h=([0-9a-f]{12})/.exec(url);
          if (m) return { url: url, hash: m[1] };
        }
      } catch (e) { /* no asset: doubt, handled by the caller */ }
      return null;
    }

    function hexOf(digest) {
      var bytes = new Uint8Array(digest);
      var out = '';
      for (var i = 0; i < bytes.length; i++) out += ('0' + bytes[i].toString(16)).slice(-2);
      return out;
    }

    // Fail-closed functional self-test. Only a page the worker
    // already controls can prove the probe is worker-served; an
    // uncontrolled page defers (the worker is still sealing, and
    // unregistering it would make sealing impossible). Every other
    // doubt — probe/SHA/hash mismatch, timeout, slow activation —
    // reads as "feature absent": teardown and run exactly as today.
    function selfTest(releaseSha) {
      if (!sw || !sw.controller) return Promise.resolve('deferred');
      var asset = pickAsset();
      if (!asset || !subtle || typeof fetchFn !== 'function') {
        return teardown().then(function () { return 'absent'; });
      }
      return withTimeout(fetchFn('__offline_probe__?_=' + nowFn(), { cache: 'no-store' }), 'probe')
        .then(function (res) {
          if (!res || !res.ok) throw new Error('probe not ok');
          return res.json();
        })
        .then(function (data) {
          if (!data || data.sealed !== true || normalizeSha(data.sha) !== releaseSha) {
            throw new Error('probe SHA mismatch');
          }
          return withTimeout(fetchFn(asset.url, { cache: 'force-cache' }), 'asset');
        })
        .then(function (res) {
          if (!res || !res.ok) throw new Error('asset not ok');
          return res.arrayBuffer();
        })
        .then(function (buf) { return subtle.digest('SHA-256', buf); })
        .then(function (digest) {
          if (hexOf(digest).slice(0, 12) !== asset.hash) throw new Error('asset hash mismatch');
          return 'verified';
        })
        .catch(function () {
          return teardown().then(function () { return 'absent'; });
        });
    }

    // The bootstrap, driven by every fresh release.json payload:
    // kill first (never register into a killed release), otherwise
    // register sw.js (served no-store, so a new build's worker is
    // seen promptly) and, when this page is controlled, self-test.
    function handleRelease(data) {
      if (!sw || typeof sw.register !== 'function' || typeof fetchFn !== 'function') {
        return Promise.resolve('unsupported');
      }
      if (data && data.kill === true) {
        return teardown().then(function () { return 'killed'; });
      }
      var releaseSha = data ? normalizeSha(data.sha) : null;
      if (!releaseSha) return Promise.resolve('unsupported');
      return withTimeout(sw.register('sw.js'), 'register')
        .then(function () { return selfTest(releaseSha); })
        .catch(function () {
          // Registration failing is doubt, and doubt is fail-closed:
          // tear down any older registration rather than leave a
          // worker this release could not prove. (On a source-served
          // tree with no sw.js there is nothing to tear down, so
          // this is a no-op there — exactly as before Option G.)
          return teardown().then(function () { return 'absent'; });
        });
    }

    return {
      handleRelease: handleRelease,
      selfTest: selfTest,
      teardown: teardown,
      pickAsset: pickAsset,
    };
  }

  function createChecker(deps) {
    deps = deps || {};
    var fetchFn = deps.fetchFn;
    var storage = deps.storage;
    var reloadFn = deps.reloadFn;
    var nowFn = deps.nowFn || Date.now;
    var environment = deps.environment || environmentFromPath(deps.pathname || '');
    var canReload = typeof deps.canReload === 'function' ? deps.canReload : null;
    var keys = storageKeys(environment, deps.navigation);
    var pageSha = deps.pageSha !== undefined
      ? normalizeSha(deps.pageSha)
      : (deps.doc ? getPageSha(deps.doc) : null);
    var onRelease = typeof deps.onRelease === 'function' ? deps.onRelease : null;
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
          if (!data || typeof data.sha !== 'string') return false;
          var fetched = normalizeSha(data.sha);
          if (!fetched) return false;
          // Option G: the keeper bootstrap/kill switch sees every
          // fresh release payload first; it never affects the
          // reload decision and never throws into it.
          notifyRelease(onRelease, data);
          var stored = getStored(keys.stored);
          var reloadedFor = getStored(keys.reloadedFor);
          if (!shouldReload({ pageSha: pageSha, fetchedSha: fetched, storedSha: stored, reloadedForSha: reloadedFor })) {
            setStored(keys.stored, fetched);
            return false;
          }
          // Interaction/pagehide may have happened while the fetch was
          // in flight. Suppressing here must not record reloaded-for:
          // this page stays usable, and its next fresh load can heal.
          if (canReload && !canReload()) {
            setStored(keys.stored, fetched);
            return false;
          }
          setStored(keys.stored, fetched);
          setStored(keys.reloadedFor, fetched);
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
      isNavigationPath: isNavigationPath,
      environmentFromPath: environmentFromPath,
      getPageSha: getPageSha,
      shortSha: shortSha,
      showVersionTags: showVersionTags,
      environment: environment,
      pageSha: pageSha,
      storageKeys: keys,
    };
  }

  function install(win) {
    win = win || root;
    var doc = win.document;
    if (!doc || doc.__countingReleaseCheck) return false;
    doc.__countingReleaseCheck = true;
    var pathname = win.location && win.location.pathname;
    var pageSha = getPageSha(doc);
    var storage;
    try { storage = win.sessionStorage; } catch (e) { storage = undefined; }
    var interacted = false;
    var leaving = false;
    var navigation = isNavigationPath(pathname);
    function markInteracted() { interacted = true; }
    /* Never reload after interaction, on any page in any
     * environment: returning to a stale tab must not restart a game
     * in progress (see the header note). The same predicate is
     * consulted again when an in-flight fetch resolves. */
    function reloadAllowed() {
      return !leaving && !interacted;
    }
    var keeper = buildKeeper(win, doc);
    var checker = createChecker({
      fetchFn: typeof win.fetch === 'function' ? win.fetch.bind(win) : undefined,
      storage: storage,
      reloadFn: function () { win.location.reload(); },
      nowFn: Date.now,
      pageSha: pageSha,
      environment: environmentFromPath(pathname),
      navigation: navigation,
      canReload: reloadAllowed,
      onRelease: keeper ? function (data) { keeper.handleRelease(data); } : null,
    });
    function maybeCheck() {
      if (reloadAllowed()) checker.check();
    }
    checker.showVersionTags(doc, pathname, pageSha);
    if (doc.addEventListener) {
      doc.addEventListener('pointerdown', markInteracted, { once: true, capture: true });
      doc.addEventListener('keydown', markInteracted, { once: true, capture: true });
      doc.addEventListener('visibilitychange', function () {
        if (doc.visibilityState === 'visible') maybeCheck();
      });
    }
    if (win.addEventListener) {
      win.addEventListener('pageshow', function (e) {
        // BFCache restore: the pagehide that froze this page must not
        // poison the heal check for the restored page.
        if (e && e.persisted) { leaving = false; maybeCheck(); }
      });
      win.addEventListener('pagehide', function () { leaving = true; });
    }
    maybeCheck();
    return true;
  }

  var api = {
    createChecker: createChecker,
    createOfflineKeeper: createOfflineKeeper,
    shouldReload: shouldReload,
    isTestPath: isTestPath,
    isNavigationPath: isNavigationPath,
    environmentFromPath: environmentFromPath,
    storageKeys: storageKeys,
    getPageSha: getPageSha,
    shortSha: shortSha,
    showVersionTags: showVersionTags,
    install: install,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ReleaseCheck = api;
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    try { install(window); } catch (e) { /* never break page load */ }
  }
})(typeof window === 'undefined' ? globalThis : window);
