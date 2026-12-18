'use strict';
/* Mathachoo aggregate statistics client (protocol v2).
 *
 * No event log, session/stream/batch identifier, timestamp, profile,
 * operand, URL, or device detail is transmitted or retained. The
 * browser counts registered events, adjacent pairs/triples, and broad
 * pair-duration buckets in memory for this document only, and sends
 * sparse aggregate cells. Collection is default-on only where the
 * server policy allows it (US, policy version current, emergency
 * switch on): until a policy response says so, nothing is queued and
 * pre-policy events are discarded. Opt-out and Global Privacy Control
 * mean no custom-analytics network at all. Any failure stops
 * collection for the document; gameplay never depends on this file.
 */
(function (root) {
  var ORIGIN = 'https://mathachoo.com';
  var ENDPOINT = 'https://telemetry.mathachoo.com';
  var POLICY_VERSION = 1;
  var OPT_OUT_KEY = 'mathachoo:analytics-opt-out';
  var PROBE_KEY = 'mathachoo:analytics-probe';
  var IDLE_RESET_MS = 30 * 60 * 1000;
  var POLICY_RECHECK_MS = 30 * 60 * 1000;
  var FLUSH_MS = 30000;
  var MAX_CELLS = 256;
  var MAX_CELLS_PER_REQUEST = 12;
  var MAX_COUNT_PER_CELL = 100;
  var MAX_REQUESTS_PER_30S = 4;
  var BUCKET_EDGES_S = [1, 3, 10, 30, 120, 600];
  var GAME_PAGES = new Set([
    '/addition-quest.html', '/cancellation-quest.html',
    '/addition-play.html', '/cancellation-garage.html',
  ]);
  var PAGE_SUFFIXES = new Set([
    '/', '/index.html', '/games.html', '/privacy.html',
    '/addition-quest.html', '/cancellation-quest.html',
    '/addition-play.html', '/cancellation-garage.html',
  ]);

  function pageSuffix(pathname) {
    if (typeof pathname !== 'string') return null;
    for (var prefix of ['', '/test', '/ayan', '/aliya']) {
      if (pathname.startsWith(prefix)) {
        var rest = pathname.slice(prefix.length) || '/';
        if (PAGE_SUFFIXES.has(rest)) return rest;
      }
    }
    return null;
  }

  function bucketFor(ms) {
    var s = ms / 1000;
    for (var i = 0; i < BUCKET_EDGES_S.length; i++) {
      if (s < BUCKET_EDGES_S[i]) return i;
    }
    return BUCKET_EDGES_S.length;
  }

  function create(w, config) {
    config = config || {};
    var names = new Set(config.eventNames || w.MathachooEventNames || []);
    var endpoint = config.endpoint || ENDPOINT;
    var release = config.release || null;
    var eligible = false;
    var stopped = false;
    var disposed = false;
    var localOptOut = false;
    var openedEmitted = false;
    var cells = new Map();
    var buffer = [];
    var lastEventAt = null;
    var timer = null;
    var policyTimer = null;
    var sendTimes = [];
    var inFlight = null;
    var generation = 0;
    var probeResult = null;
    var policyState = 'unknown';
    var policyCheckedAt = 0;

    function now() {
      try { return w.performance.now(); } catch (e) { return Date.now(); }
    }
    function read(key) {
      try { return w.localStorage.getItem(key); } catch (e) { return undefined; }
    }
    function write(key, value) {
      try { w.localStorage.setItem(key, value); return true; } catch (e) { return false; }
    }
    function gpc() {
      return !!(w.navigator && w.navigator.globalPrivacyControl === true);
    }
    function optedOutStored() {
      var value = read(OPT_OUT_KEY);
      return value !== null && value !== '0';
    }
    function persistenceProven() {
      /* Probed once, only after a statistics:true policy response, so
       * regions where statistics are off get no storage write and tabs
       * cannot race each other's probe. */
      if (probeResult !== null) return probeResult;
      if (!write(PROBE_KEY, '1')) { probeResult = false; return false; }
      var ok = read(PROBE_KEY) === '1';
      try { w.localStorage.removeItem(PROBE_KEY); } catch (e) { ok = false; }
      probeResult = ok;
      return ok;
    }
    function localGatesPass() {
      if (disposed || stopped || localOptOut || gpc()) return false;
      if (!w.location || w.location.origin !== ORIGIN) return false;
      if (!pageSuffix(w.location.pathname)) return false;
      if (!(release === 'unattributed' || /^[0-9a-f]{40}$/.test(release || ''))) return false;
      if (optedOutStored()) return false;
      return true;
    }
    function clearPending() {
      cells.clear();
      buffer = [];
      lastEventAt = null;
    }
    function stop() {
      eligible = false;
      clearPending();
      if (timer !== null) { w.clearInterval(timer); timer = null; }
    }
    function addCell(key, tuple) {
      var existing = cells.get(key);
      if (existing) { existing.count++; return; }
      if (cells.size >= MAX_CELLS) return;
      cells.set(key, { tuple: tuple, count: 1 });
    }
    function record(name) {
      if (!eligible || !names.has(name)) return;
      var t = now();
      if (lastEventAt !== null &&
          (t - lastEventAt > IDLE_RESET_MS || t < lastEventAt)) buffer = [];
      addCell('event|' + name, ['event', name]);
      if (buffer.length >= 1) {
        var prev = buffer[buffer.length - 1];
        addCell('pair|' + prev.name + '|' + name, ['pair', prev.name, name]);
        var gap = t - prev.at;
        if (gap >= 0 && gap <= IDLE_RESET_MS) {
          var bucket = bucketFor(gap);
          addCell('pair_time|' + prev.name + '|' + name + '|' + bucket,
            ['pair_time', prev.name, name, bucket]);
        }
      }
      if (buffer.length >= 2) {
        var a = buffer[buffer.length - 2].name;
        var b = buffer[buffer.length - 1].name;
        addCell('triple|' + a + '|' + b + '|' + name, ['triple', a, b, name]);
      }
      buffer.push({ name: name, at: t });
      if (buffer.length > 2) buffer.shift();
      lastEventAt = t;
      if (cells.size >= MAX_CELLS) void flush();
    }
    function track(name) {
      try { record(name); } catch (e) { /* never break gameplay */ }
    }
    async function flush() {
      if (!eligible || cells.size === 0 || inFlight) return;
      var t = Date.now();
      sendTimes = sendTimes.filter(function (x) { return t - x < FLUSH_MS; });
      if (sendTimes.length >= MAX_REQUESTS_PER_30S) return;
      if (!localGatesPass()) { stop(); return; }
      /* Stratified selection across metric types so triples are not
       * systematically dropped; selected cells are then sorted
       * canonically so submission order hides chronology. */
      var byType = {};
      for (var k of [...cells.keys()].sort()) {
        var type = k.split('|')[0];
        (byType[type] = byType[type] || []).push(k);
      }
      var keys = [];
      var types = Object.keys(byType).sort();
      while (keys.length < MAX_CELLS_PER_REQUEST) {
        var progressed = false;
        for (var ty of types) {
          if (byType[ty].length && keys.length < MAX_CELLS_PER_REQUEST) {
            keys.push(byType[ty].shift());
            progressed = true;
          }
        }
        if (!progressed) break;
      }
      keys.sort();
      var metrics = [];
      for (var key of keys) {
        var cell = cells.get(key);
        var send = Math.min(cell.count, MAX_COUNT_PER_CELL);
        metrics.push([...cell.tuple, send]);
        cell.count -= send;
        if (cell.count <= 0) cells.delete(key);
      }
      var gen = generation;
      var controller = null;
      try { controller = new w.AbortController(); } catch (e) { /* optional */ }
      inFlight = controller;
      sendTimes.push(t);
      try {
        var response = await w.fetch(endpoint + '/events', {
          method: 'POST',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
          keepalive: true,
          signal: controller ? controller.signal : undefined,
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({
            v: 2, policy: POLICY_VERSION, release: release, metrics: metrics,
          }),
        });
        if (gen === generation && response &&
            (response.status === 400 || response.status === 403 ||
             response.status === 429 || response.status === 503)) {
          stopped = true;
          stop();
        }
      } catch (e) {
        /* Network failure or opt-out abort: drop, stay quiet. */
      } finally {
        if (inFlight === controller) inFlight = null;
      }
      if (eligible && cells.size > 0) void flush();
    }
    async function checkPolicy() {
      policyCheckedAt = Date.now();
      if (!localGatesPass()) { policyState = 'off'; stop(); return false; }
      var gen = generation;
      try {
        var response = await w.fetch(endpoint + '/policy', {
          method: 'GET',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
        });
        if (!response || response.status !== 200) throw new Error('policy');
        var body = await response.json();
        if (gen !== generation) return false;
        if (!body || body.policy !== POLICY_VERSION || body.statistics !== true) {
          policyState = 'off';
          stop();
          return false;
        }
      } catch (e) {
        policyState = 'off';
        stop();
        return false;
      }
      if (!localGatesPass() || !persistenceProven()) {
        policyState = 'off';
        stop();
        return false;
      }
      policyState = 'on';
      eligible = true;
      if (timer === null) {
        timer = w.setInterval(function () { void flush(); }, FLUSH_MS);
        if (timer && typeof timer.unref === 'function') timer.unref();
      }
      if (!openedEmitted && GAME_PAGES.has(pageSuffix(w.location.pathname))) {
        openedEmitted = true;
        record('game.opened');
      }
      return true;
    }
    function setOptOut(value) {
      var wanted = value ? '1' : '0';
      write(OPT_OUT_KEY, wanted);
      var persisted = read(OPT_OUT_KEY) === wanted;
      generation++;
      if (value) {
        localOptOut = true;
        stopped = false;
        if (inFlight) { try { inFlight.abort(); } catch (e) { /* best effort */ } }
        stop();
      } else {
        localOptOut = !persisted;
        stopped = false;
        if (persisted) void checkPolicy();
      }
      return persisted;
    }
    function onStorage(event) {
      if (event && event.key && event.key !== OPT_OUT_KEY) return;
      if (optedOutStored()) {
        generation++;
        localOptOut = true;
        policyState = 'off';
        if (inFlight) { try { inFlight.abort(); } catch (e) { /* best effort */ } }
        stop();
      } else if (localOptOut) {
        localOptOut = false;
        stopped = false;
        void checkPolicy();
      }
    }
    function onPageShow(event) {
      if (optedOutStored() || gpc()) { localOptOut = true; stop(); return; }
      /* The initial pageshow duplicates the constructor check. */
      if (event && !event.persisted && Date.now() - policyCheckedAt < 5000) return;
      void checkPolicy();
    }
    function onVisibility() {
      if (w.document && w.document.visibilityState === 'hidden') void flush();
    }
    function onPageHide() { void flush(); }

    if (w.addEventListener) {
      w.addEventListener('storage', onStorage);
      w.addEventListener('pageshow', onPageShow);
      w.addEventListener('pagehide', onPageHide);
      if (w.document && w.document.addEventListener) {
        w.document.addEventListener('visibilitychange', onVisibility);
      }
    }
    /* No recheck timer where local gates already fail (wrong origin,
     * opted out, GPC): nothing to recheck, no lingering interval. */
    if (localGatesPass()) {
      policyTimer = w.setInterval(function () { void checkPolicy(); }, POLICY_RECHECK_MS);
      if (policyTimer && typeof policyTimer.unref === 'function') policyTimer.unref();
    }
    void checkPolicy();

    return {
      track: track,
      setOptOut: setOptOut,
      isOptedOut: function () { return localOptOut || optedOutStored() || gpc(); },
      policyState: function () { return policyState; },
      refreshPolicy: checkPolicy,
      flush: flush,
      dispose: function () {
        disposed = true;
        stop();
        if (policyTimer !== null) { w.clearInterval(policyTimer); policyTimer = null; }
      },
      _state: function () {
        return { eligible: eligible, cells: cells.size, stopped: stopped };
      },
    };
  }

  var api = { create: create, POLICY_VERSION: POLICY_VERSION };
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
    return;
  }
  var release = null;
  try {
    var meta = root.document &&
      root.document.querySelector('meta[name="analytics-release"]');
    release = meta ? meta.getAttribute('content') : null;
  } catch (e) { release = null; }
  var client = create(root, { release: release });
  root.track = client.track;
  root.MathachooTelemetry = client;
})(globalThis);
