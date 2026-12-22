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
 * pre-policy events are discarded. A manual opt-out means no
 * custom-analytics network at all. A Global Privacy Control signal
 * also turns statistics off until a server-configured effective
 * instant at least 30 days after the updated privacy notice is
 * verified live in production (no instant is hard-coded here; the
 * policy response carries it, and until it is known the signal
 * blocks). From that instant the signal alone no longer turns
 * anonymous totals off (nothing is sold, shared for cross-context
 * advertising, or used for targeted ads, and the signal is honored
 * for those purposes), but collection stays held until the visitor
 * has answered a one-time on-page notice explaining this, with an
 * accessible opt-out, shown on every page this client runs on —
 * including direct game links and the installed-app entry — before
 * any newly permitted collection. A manual opt-out always wins.
 * The server applies the date gate authoritatively and reports
 * whether it saw a signal, so header-only signals get the same
 * notice and hold. Any failure stops collection for the document;
 * gameplay never depends on this file.
 *
 * The saved preference and the effective state are separate: the
 * preference is the single stored on/off choice (plus, when a save
 * fails, a choice held only for this document, which keeps
 * statistics off here), and eligibility additionally depends on
 * policy, region, storage reliability, and the signal date gate.
 * Subscribers are notified whenever either may have changed, so the
 * preference UI never polls.
 */
(function (root) {
  var ORIGIN = 'https://mathachoo.com';
  var ENDPOINT = 'https://telemetry.mathachoo.com';
  var POLICY_VERSION = 1;
  var OPT_OUT_KEY = 'mathachoo:analytics-opt-out';
  var PROBE_KEY = 'mathachoo:analytics-probe';
  /* One-time privacy-signal notice acknowledgement: a separate key
   * holding the notice version answered, never transmitted. A
   * separate key keeps rollback safe: older code ignores it, the
   * existing '1' opt-out is untouched by the transition, and a
   * pre-existing explicit '0' does not count as acknowledgement. */
  var ACK_KEY = 'mathachoo:gpc-notice-ack';
  var NOTICE_VERSION = 2;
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
    /* Injectable wall clock for tests; production reads the real
     * clock. Only the signal date gate and recheck timing use it. */
    var wallNow = typeof config.now === 'function' ? config.now
      : function () {
        try { return w.Date.now(); } catch (e) { return Date.now(); }
      };
    var eligible = false;
    var stopped = false;
    var disposed = false;
    /* Unsaved choice held for this document only ('1'/'0'), set when
     * a save cannot be verified. While set, statistics stay off
     * here whatever direction the choice was. */
    var sessionPreference = null;
    var openedEmitted = false;
    var cells = new Map();
    var buffer = [];
    var lastEventAt = null;
    var timer = null;
    var policyTimer = null;
    var transitionTimer = null;
    var sendTimes = [];
    var inFlight = null;
    var generation = 0;
    var policySeq = 0;
    var probeResult = null;
    var policyState = 'unknown';
    var policyCheckedAt = 0;
    var subscribers = new Set();
    /* Last policy response facts: whether the server saw a signal,
     * the configured effective instant, and the notice version.
     * Null until a policy response arrives; uncertainty fails
     * closed for signal visitors. */
    var policyInfo = null;
    var sessionAck = false;
    var transitionForMs = null;
    var bannerEl = null;
    var bannerTextEl = null;

    function now() {
      try { return w.performance.now(); } catch (e) { return wallNow(); }
    }
    /* Stored preference: '1' opted out, '0' opted in, null absent
     * (default), or unreadable when reading throws. Any other stored
     * value is treated as opted out, as before. Unreadable is
     * distinct from absent: statistics stay off, but a save may
     * still be attempted. */
    function readPreference() {
      var value;
      try { value = w.localStorage.getItem(OPT_OUT_KEY); }
      catch (e) { return { stored: null, readable: false }; }
      if (value === null || value === undefined) {
        return { stored: null, readable: true };
      }
      return { stored: value === '0' ? '0' : '1', readable: true };
    }
    function write(key, value) {
      try { w.localStorage.setItem(key, value); return true; } catch (e) { return false; }
    }
    function gpc() {
      return !!(w.navigator && w.navigator.globalPrivacyControl === true);
    }
    function signalKnown() {
      return gpc() || !!(policyInfo && policyInfo.gpc === true);
    }
    function effectiveAtMs() {
      return policyInfo ? policyInfo.effectiveAtMs : null;
    }
    function effectivePassed() {
      var at = effectiveAtMs();
      return at !== null && wallNow() >= at;
    }
    function currentNoticeVersion() {
      return policyInfo && policyInfo.noticeVersion
        ? policyInfo.noticeVersion : NOTICE_VERSION;
    }
    function acknowledged() {
      if (sessionAck) return true;
      var value;
      try { value = w.localStorage.getItem(ACK_KEY); }
      catch (e) { return false; }
      return value === String(currentNoticeVersion());
    }
    /* Collection may run for a signal visitor only once the
     * effective instant has passed and the notice was answered. */
    function noticeGatePass() {
      return !signalKnown() || (effectivePassed() && acknowledged());
    }
    function explicitOptedOut() {
      if (sessionPreference !== null) return sessionPreference === '1';
      return readPreference().stored === '1';
    }
    function writeAck() {
      sessionAck = true;
      return write(ACK_KEY, String(currentNoticeVersion()));
    }
    function effectiveLabel() {
      var at = effectiveAtMs();
      if (at === null) return null;
      var d = new Date(at);
      var months = ['January', 'February', 'March', 'April', 'May',
        'June', 'July', 'August', 'September', 'October', 'November',
        'December'];
      return months[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' +
        d.getUTCFullYear() + ' (UTC)';
    }
    function preferenceOptedOut() {
      if (sessionPreference !== null) return sessionPreference === '1';
      var pref = readPreference();
      return !pref.readable || pref.stored === '1';
    }
    function snapshot() {
      var pref = readPreference();
      var signal = signalKnown();
      var acked = acknowledged();
      return {
        /* The saved (or session-held) choice: what a checkbox shows. */
        preferenceOptedOut: sessionPreference !== null
          ? sessionPreference === '1'
          : (!pref.readable || pref.stored === '1'),
        storedPreference: pref.stored,
        storageReadable: pref.readable,
        sessionOnly: sessionPreference !== null,
        privacySignal: signal,
        /* Signal present and the effective instant not yet reached
         * (or not yet known): statistics are off for that reason. */
        privacySignalBlocks: signal && !effectivePassed(),
        gpcEffectiveAt: effectiveAtMs() === null
          ? null : new Date(effectiveAtMs()).toISOString(),
        gpcEffectiveLabel: effectiveLabel(),
        gpcNoticeVersion: currentNoticeVersion(),
        gpcAcknowledged: acked,
        /* Signal present, instant passed, notice unanswered:
         * collection is held until the visitor answers it. */
        collectionHeldForNotice: signal && effectivePassed() && !acked &&
          !explicitOptedOut(),
        /* The effective state: what a status note describes. */
        policyState: policyState,
        eligible: eligible,
      };
    }
    function notify() {
      if (!subscribers.size) return;
      var state = snapshot();
      for (var fn of [...subscribers]) {
        try { fn(state); } catch (e) { /* a listener never breaks this */ }
      }
    }
    function persistenceProven() {
      /* Probed once, only after a statistics:true policy response, so
       * regions where statistics are off get no storage write and tabs
       * cannot race each other's probe. */
      if (probeResult !== null) return probeResult;
      if (!write(PROBE_KEY, '1')) { probeResult = false; return false; }
      var ok;
      try { ok = w.localStorage.getItem(PROBE_KEY) === '1'; }
      catch (e) { ok = false; }
      try { w.localStorage.removeItem(PROBE_KEY); } catch (e) { ok = false; }
      probeResult = ok;
      return ok;
    }
    /* The gates that can never change within this document: origin,
     * page, and release identity. Where they fail, policy can never
     * be checked here, so nothing may linger (no recheck timer). */
    function documentGatesPass() {
      if (!w.location || w.location.origin !== ORIGIN) return false;
      if (!pageSuffix(w.location.pathname)) return false;
      if (!(release === 'unattributed' || /^[0-9a-f]{40}$/.test(release || ''))) return false;
      return true;
    }
    function localGatesPass() {
      if (disposed || stopped || sessionPreference !== null) {
        return false;
      }
      if (!documentGatesPass()) return false;
      var pref = readPreference();
      if (!pref.readable || pref.stored === '1') return false;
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
    function abortInFlight() {
      if (inFlight) { try { inFlight.abort(); } catch (e) { /* best effort */ } }
    }
    /* Prompt recheck when the signal date gate lifts while this
     * document is open; the periodic recheck covers longer waits. */
    function scheduleTransition() {
      var at = effectiveAtMs();
      if (at === null || !signalKnown() || effectivePassed()) return;
      if (transitionTimer !== null && transitionForMs === at) return;
      if (typeof w.setTimeout !== 'function') return;
      var remaining = at - wallNow();
      if (remaining <= 0 || remaining > 2147483647) return;
      if (transitionTimer !== null && typeof w.clearTimeout === 'function') {
        w.clearTimeout(transitionTimer);
      }
      transitionForMs = at;
      transitionTimer = w.setTimeout(function () {
        transitionTimer = null;
        transitionForMs = null;
        void checkPolicy();
      }, remaining);
      if (transitionTimer && typeof transitionTimer.unref === 'function') {
        transitionTimer.unref();
      }
    }
    function addCell(key, tuple) {
      var existing = cells.get(key);
      if (existing) { existing.count++; return; }
      if (cells.size >= MAX_CELLS) return;
      cells.set(key, { tuple: tuple, count: 1 });
    }
    function record(name) {
      if (!eligible || !names.has(name)) return;
      if (!noticeGatePass()) {
        policyState = 'off'; stop(); notify(); renderBanner(); return;
      }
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
      var t = wallNow();
      sendTimes = sendTimes.filter(function (x) { return t - x < FLUSH_MS; });
      if (sendTimes.length >= MAX_REQUESTS_PER_30S) return;
      if (!localGatesPass() || !noticeGatePass()) {
        policyState = 'off'; stop(); notify(); renderBanner(); return;
      }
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
          policyState = 'off';
          stop();
          notify();
        }
      } catch (e) {
        /* Network failure or opt-out abort: drop, stay quiet. */
      } finally {
        if (inFlight === controller) inFlight = null;
      }
      if (eligible && cells.size > 0) void flush();
    }
    async function checkPolicy() {
      /* Monotonic sequencing: only the newest check may change
       * state, so a slow stale failure cannot stop a newer session
       * and a stale success cannot resurrect an opted-out one. */
      var seq = ++policySeq;
      policyCheckedAt = wallNow();
      scheduleTransition();
      if (!localGatesPass()) {
        policyState = 'off';
        stop();
        notify();
        return false;
      }
      if (!eligible) { policyState = 'unknown'; notify(); }
      try {
        var response = await w.fetch(endpoint + '/policy', {
          method: 'GET',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
        });
        if (seq !== policySeq) return false;
        if (!response || response.status !== 200) throw new Error('policy');
        var body = await response.json();
        if (seq !== policySeq) return false;
        if (!body || body.policy !== POLICY_VERSION) {
          policyState = 'off';
          stop();
          notify();
          renderBanner();
          return false;
        }
        /* Record the transition facts even when statistics are
         * off, so the notice can word the real date and header-only
         * signals are recognized. Anything malformed reads as
         * unknown, which fails closed for signal visitors. */
        var at = typeof body.gpcEffectiveAt === 'string'
          ? Date.parse(body.gpcEffectiveAt) : NaN;
        policyInfo = {
          gpc: body.gpc === true,
          effectiveAtMs: Number.isFinite(at) ? at : null,
          noticeVersion: Number.isInteger(body.noticeVersion) &&
            body.noticeVersion >= 1 && body.noticeVersion <= 999
            ? body.noticeVersion : NOTICE_VERSION,
        };
        scheduleTransition();
        if (body.statistics !== true || !noticeGatePass()) {
          /* Off here, before the effective instant, or held until
           * the one-time notice is answered. Events tracked so far
           * are discarded with the pending cells. */
          policyState = 'off';
          stop();
          notify();
          renderBanner();
          return false;
        }
      } catch (e) {
        if (seq !== policySeq) return false;
        policyState = 'off';
        stop();
        notify();
        renderBanner();
        return false;
      }
      if (!localGatesPass() || !noticeGatePass() || !persistenceProven()) {
        policyState = 'off';
        stop();
        notify();
        renderBanner();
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
      notify();
      renderBanner();
      return true;
    }
    /* Answering the one-time notice. 'off' also writes the manual
     * opt-out; 'keep' leaves the preference as it is. Either way
     * the acknowledgement is recorded (browser-local, never sent)
     * and collection is re-derived from policy. */
    function acknowledge(choice) {
      writeAck();
      if (choice === 'off') {
        setOptOut(true);
        renderBanner();
        return;
      }
      notify();
      renderBanner();
      void checkPolicy();
    }

    /* One-time privacy-signal notice. Non-modal and dismissible so
     * gameplay is never blocked; collection is held (and earlier
     * events discarded) until it is answered. Shown on every page
     * this client runs on, for script-visible signals immediately
     * and for header-only signals once policy reports one. */
    function bannerNeeded() {
      /* Wait for the policy facts so the first wording shown is the
       * real one (exact date, or held-until-answered); collection
       * is held either way. If policy cannot be reached, the
       * generic wording shows instead of nothing. */
      return !disposed && signalKnown() && !acknowledged() &&
        !explicitOptedOut() &&
        (policyInfo !== null || policyState === 'off') &&
        w.location && w.location.origin === ORIGIN;
    }
    function bannerText() {
      var lead = 'Privacy signal noticed. Your browser sends a ' +
        'privacy signal, and we honor it: nothing is sold or ' +
        'shared, and there are no ads. ';
      if (effectivePassed()) {
        return lead + 'Anonymous game totals are off until you ' +
          'choose. Keep them on, or turn them off.';
      }
      var label = effectiveLabel();
      return lead + 'Game statistics are off now. ' + (label
        ? 'From ' + label + ', anonymous game totals will be on ' +
          'where available unless you turn them off.'
        : 'Anonymous game totals will stay off until a future ' +
          'date announced at least 30 days ahead, and will turn ' +
          'on then where available unless you turn them off.');
    }
    function removeBanner() {
      if (!bannerEl) return;
      try {
        if (typeof bannerEl.remove === 'function') bannerEl.remove();
        else if (bannerEl.parentNode) {
          bannerEl.parentNode.removeChild(bannerEl);
        }
      } catch (e) { /* already gone */ }
      bannerEl = null;
      bannerTextEl = null;
    }
    function renderBanner() {
      try {
        if (!bannerNeeded()) { removeBanner(); return; }
        var doc = w.document;
        if (!doc || typeof doc.createElement !== 'function') return;
        if (!doc.body) {
          if (typeof doc.addEventListener === 'function') {
            doc.addEventListener('DOMContentLoaded', renderBanner);
          }
          return;
        }
        if (bannerEl) {
          if (bannerTextEl) bannerTextEl.textContent = bannerText();
          return;
        }
        var style = doc.createElement('style');
        style.textContent =
          '.mathachoo-gpc-banner{position:fixed;left:12px;right:12px;' +
          'bottom:12px;z-index:9999;max-width:42rem;margin:0 auto;' +
          'background:#ffffff;color:#14202b;border:2px solid #14202b;' +
          'border-radius:12px;padding:14px 16px;' +
          'font:16px/1.45 system-ui,sans-serif;' +
          'box-shadow:0 4px 24px rgba(0,0,0,.35)}' +
          '.mathachoo-gpc-banner p{margin:0 0 10px}' +
          '.mathachoo-gpc-banner button{min-height:44px;min-width:44px;' +
          'padding:10px 16px;margin:0 8px 4px 0;border-radius:8px;' +
          'border:2px solid #14202b;background:#ffffff;color:#14202b;' +
          'font:inherit;cursor:pointer}' +
          '.mathachoo-gpc-banner button:focus-visible{' +
          'outline:3px solid #005fcc;outline-offset:2px}' +
          '@media (prefers-color-scheme:dark){' +
          '.mathachoo-gpc-banner{background:#14202b;color:#ffffff;' +
          'border-color:#ffffff}' +
          '.mathachoo-gpc-banner button{background:#14202b;' +
          'color:#ffffff;border-color:#ffffff}}';
        var el = doc.createElement('div');
        el.className = 'mathachoo-gpc-banner';
        el.setAttribute('role', 'region');
        el.setAttribute('aria-label', 'Privacy signal notice');
        el.setAttribute('aria-live', 'polite');
        var text = doc.createElement('p');
        text.textContent = bannerText();
        var off = doc.createElement('button');
        off.setAttribute('type', 'button');
        off.textContent = 'Turn off statistics';
        off.addEventListener('click', function () { acknowledge('off'); });
        var keep = doc.createElement('button');
        keep.setAttribute('type', 'button');
        keep.textContent = 'Keep statistics on';
        keep.addEventListener('click', function () { acknowledge('keep'); });
        el.appendChild(text);
        el.appendChild(off);
        el.appendChild(keep);
        doc.body.appendChild(style);
        doc.body.appendChild(el);
        bannerEl = el;
        bannerTextEl = text;
      } catch (e) { /* the notice must never break gameplay */ }
    }
    function setOptOut(value) {
      /* An explicit preference change on a page carrying the
       * privacy-signal notice counts as having encountered it. */
      if (signalKnown()) writeAck();
      var wanted = value ? '1' : '0';
      write(OPT_OUT_KEY, wanted);
      var pref = readPreference();
      var persisted = pref.readable && pref.stored === wanted;
      generation++;
      policySeq++;
      stopped = false;
      if (persisted) {
        sessionPreference = null;
        /* A verified save proves this browser persists the choice. */
        probeResult = null;
      } else {
        sessionPreference = wanted;
      }
      if (value || !persisted) {
        abortInFlight();
        policyState = 'off';
        stop();
        notify();
        renderBanner();
      } else {
        notify();
        renderBanner();
        void checkPolicy();
      }
      return persisted;
    }
    function onStorage(event) {
      if (event && event.key && event.key !== OPT_OUT_KEY &&
          event.key !== ACK_KEY) return;
      if (event && event.key === ACK_KEY) {
        /* Acknowledgement answered in another tab: re-derive. If it
         * was removed there, a session acknowledgement here is
         * kept, mirroring the unsaved-choice rule. */
        notify();
        renderBanner();
        if (acknowledged() && !explicitOptedOut()) void checkPolicy();
        else if (signalKnown() && !acknowledged()) {
          generation++;
          policySeq++;
          abortInFlight();
          policyState = 'off';
          stop();
          notify();
          renderBanner();
        }
        return;
      }
      var pref = readPreference();
      generation++;
      policySeq++;
      if (!pref.readable || pref.stored === '1') {
        /* An explicit opt-out in another tab wins over any unsaved
         * choice here; unreadable storage turns statistics off. */
        if (pref.stored === '1') sessionPreference = null;
        stopped = false;
        abortInFlight();
        policyState = 'off';
        stop();
        notify();
        renderBanner();
      } else if (pref.stored === '0') {
        /* An explicit opt-in in another tab is adopted. */
        sessionPreference = null;
        stopped = false;
        notify();
        void checkPolicy();
      } else if (sessionPreference !== null) {
        /* The key was removed (or storage cleared) elsewhere. That
         * is no stored preference, but an unsaved choice held by
         * this document — in particular an opt-out whose save
         * failed — is kept, not silently resurrected. */
        abortInFlight();
        policyState = 'off';
        stop();
        notify();
      } else {
        /* Back to the default preference. */
        stopped = false;
        notify();
        void checkPolicy();
      }
    }
    function onPageShow(event) {
      /* The initial pageshow duplicates the constructor check. */
      if (event && !event.persisted &&
          wallNow() - policyCheckedAt < 5000) return;
      /* Restored documents re-derive everything: invalidate stale
       * async work, abort in-flight sends, and recheck policy
       * against the preference as it stands now. */
      generation++;
      policySeq++;
      abortInFlight();
      eligible = false;
      renderBanner();
      if (!localGatesPass()) {
        policyState = 'off';
        stop();
        notify();
        renderBanner();
        return;
      }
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
    /* The recheck timer exists wherever policy could ever be
     * checked in this document; checkPolicy itself makes no network
     * request while the preference gates fail (opted out, unreadable
     * storage), and starts checking again if they later pass. A
     * privacy signal does not stop the policy check: the response
     * carries the effective instant the notice must word, and
     * collection stays held until the notice is answered. Where the
     * document gates fail (wrong origin, page, or release) policy
     * can never be checked here, so no timer lingers. */
    if (documentGatesPass()) {
      policyTimer = w.setInterval(function () { void checkPolicy(); }, POLICY_RECHECK_MS);
      if (policyTimer && typeof policyTimer.unref === 'function') policyTimer.unref();
    }
    renderBanner();
    void checkPolicy();

    return {
      track: track,
      setOptOut: setOptOut,
      acknowledge: acknowledge,
      /* Manual preference only; a privacy signal is not itself a
       * manual opt-out and is reported separately in the snapshot. */
      isOptedOut: function () {
        return sessionPreference !== null || preferenceOptedOut();
      },
      policyState: function () { return policyState; },
      snapshot: snapshot,
      subscribe: function (fn) {
        subscribers.add(fn);
        return function () { subscribers.delete(fn); };
      },
      refreshPolicy: checkPolicy,
      flush: flush,
      dispose: function () {
        disposed = true;
        stop();
        removeBanner();
        subscribers.clear();
        if (policyTimer !== null) { w.clearInterval(policyTimer); policyTimer = null; }
        if (transitionTimer !== null && typeof w.clearTimeout === 'function') {
          w.clearTimeout(transitionTimer);
          transitionTimer = null;
        }
      },
      _state: function () {
        return {
          eligible: eligible, cells: cells.size, stopped: stopped,
          policyState: policyState,
        };
      },
    };
  }

  var api = {
    create: create,
    POLICY_VERSION: POLICY_VERSION,
    NOTICE_VERSION: NOTICE_VERSION,
    ACK_KEY: ACK_KEY,
  };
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
