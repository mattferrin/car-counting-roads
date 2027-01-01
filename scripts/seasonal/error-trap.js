/* Test-slice error trap (error-capture strategy, part 2).
 *
 * Injected by the assembler into the test slice only; it never
 * exists in the production slice (see DEV_FILES in
 * scripts/assemble-pages.cjs). It makes runtime errors VISIBLE
 * during device playtests on /test/: a small corner badge appears
 * when an error fires, tapping it shows the latest error's
 * message, and every error is appended to a short local log on
 * the device itself.
 *
 * Hard rules for this file:
 *   - Nothing is transmitted. There are no network calls of any
 *     kind here; the log lives only in this device's local
 *     storage. Production error reporting stays deferred.
 *   - It must never become a bug source: every operation is
 *     wrapped so the trap's own failures are silently swallowed,
 *     it never writes to the console, and when no error has
 *     occurred it changes nothing — no element, no styling,
 *     no behaviour.
 *
 * Precision build (2026-12-31): a browser-generated message —
 * "ResizeObserver loop completed with undelivered notifications"
 * on iPhone, 2026-12-31 — carries no stack and no source, so an
 * entry now also records the context that CAN name the culprit:
 * the address's query string, file/line/column when the browser
 * offers them, a state breadcrumb (exercise phase/stage, theme,
 * viewport, the last interaction), and a snapshot of the named
 * ResizeObserver registry (resize-observers.js) — which watchers
 * are alive, how often each has fired, and which fired most
 * recently. The panel shows all of it plus the previous few
 * errors, so one screenshot carries the evidence.
 */
(function () {
  'use strict';
  var key = 'mathachoo:/test/:errorTrapLog';
  var MAX_ENTRIES = 20;
  var entries = [];
  var badge = null;
  var panel = null;
  var expanded = false;

  function releaseSha() {
    try {
      var meta = document.querySelector('meta[name="release-sha"]');
      return meta ? meta.getAttribute('content') : null;
    } catch (_) {
      return null;
    }
  }

  function read() {
    try {
      var raw = localStorage.getItem(key);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function record(entry) {
    try {
      var log = read();
      log.push(entry);
      if (log.length > MAX_ENTRIES) log = log.slice(log.length - MAX_ENTRIES);
      localStorage.setItem(key, JSON.stringify(log));
    } catch (_) {}
  }

  function sourcePosition(event) {
    var pos = { file: null, line: null, col: null };
    if (!event) return pos;
    if (typeof event.filename === 'string' && event.filename) {
      pos.file = event.filename;
    }
    if (typeof event.lineno === 'number' && event.lineno) {
      pos.line = event.lineno;
    }
    if (typeof event.colno === 'number' && event.colno) {
      pos.col = event.colno;
    }
    return pos;
  }

  function describe(event) {
    var found = { message: 'Unknown error', stack: null,
      file: null, line: null, col: null };
    try {
      var err = event && (event.error || event.reason);
      var msg = (err && typeof err.message === 'string' && err.message) ||
        (event && typeof event.message === 'string' && event.message) ||
        (typeof err === 'string' ? err : null);
      if (msg) found.message = String(msg);
      if (err && typeof err.stack === 'string' && err.stack) {
        found.stack = err.stack.split('\n').slice(0, 4).join('\n');
      }
      var pos = sourcePosition(event);
      found.file = pos.file;
      found.line = pos.line;
      found.col = pos.col;
    } catch (_) {}
    return found;
  }

  /* The last thing the player did before the error, so an entry
   * can say the error came moments after a tap instead of
   * floating in time. Recorded on capture, never acted on. */
  var lastAction = null;
  ['pointerdown', 'keydown'].forEach(function (type) {
    try {
      window.addEventListener(type, function () {
        lastAction = { type: type, at: Date.now() };
      }, true);
    } catch (_) {}
  });

  function breadcrumb() {
    var crumb = {};
    try {
      crumb.view = [window.innerWidth, window.innerHeight,
        window.devicePixelRatio];
    } catch (_) {}
    try {
      var bodyData = (document.body && document.body.dataset) || {};
      if (bodyData.phase) crumb.phase = bodyData.phase;
      if (bodyData.theme) crumb.theme = bodyData.theme;
      var board = document.querySelector('.quantities');
      var boardData = (board && board.dataset) || {};
      if (boardData.inverseStage) crumb.stage = boardData.inverseStage;
      if (boardData.inverseOp) crumb.op = boardData.inverseOp;
    } catch (_) {}
    try {
      if (lastAction) {
        crumb.lastAction = lastAction.type + ' ' +
          Math.max(0, Math.round((Date.now() - lastAction.at) / 100) / 10) +
          's before';
      }
    } catch (_) {}
    return crumb;
  }

  function watcherSnapshot() {
    try {
      var api = window.ResizeObservers;
      if (!api || typeof api.snapshot !== 'function') return null;
      var snap = api.snapshot();
      if (!snap || !Array.isArray(snap.observers)) return null;
      return { lastFired: snap.lastFired || null, observers: snap.observers };
    } catch (_) {
      return null;
    }
  }

  function ensureBadge() {
    try {
      if (badge || !document.body) return;
      badge = document.createElement('button');
      badge.type = 'button';
      badge.setAttribute('aria-label', 'Errors captured on this test page');
      badge.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:2147483000;'
        + 'background:#fff;color:#b3261e;border:1px solid #b3261e;border-radius:999px;'
        + 'padding:4px 10px;font:13px/1.4 -apple-system,system-ui,sans-serif;cursor:pointer;';
      badge.addEventListener('click', togglePanel);
      document.body.appendChild(badge);
      panel = document.createElement('div');
      panel.style.cssText = 'position:fixed;right:10px;bottom:48px;z-index:2147483000;'
        + 'max-width:82vw;max-height:62vh;overflow-y:auto;background:#fff;color:#1c1b1f;border:1px solid #b3261e;'
        + 'border-radius:10px;padding:10px 12px;font:12px/1.5 -apple-system,system-ui,sans-serif;'
        + 'white-space:pre-wrap;word-break:break-word;display:none;';
      document.body.appendChild(panel);
      render();
    } catch (_) {}
  }

  var WARNING_ICON = '<svg width="14" height="13" viewBox="0 0 24 22" ' +
    'aria-hidden="true" focusable="false" style="display:inline-block;' +
    'vertical-align:-2px;margin-right:5px">' +
    '<path d="M12 2L23 21H1Z" fill="#f9ab00" stroke="#b3261e" ' +
    'stroke-width="2" stroke-linejoin="round"/>' +
    '<path d="M12 8v5" stroke="#7a1f1a" stroke-width="2.4" ' +
    'stroke-linecap="round"/>' +
    '<circle cx="12" cy="17" r="1.4" fill="#7a1f1a"/></svg>';

  function stateLine(crumb) {
    var state = [];
    if (crumb.phase) state.push('phase=' + crumb.phase);
    if (crumb.stage) state.push('stage=' + crumb.stage);
    if (crumb.op) state.push('op=' + crumb.op);
    if (crumb.theme) state.push('theme=' + crumb.theme);
    if (crumb.view) {
      state.push('view=' + crumb.view[0] + 'x' + crumb.view[1] +
        '@' + crumb.view[2]);
    }
    if (crumb.lastAction) state.push('last ' + crumb.lastAction);
    return state.join(' · ');
  }

  function watcherLines(watchers) {
    var lines = [];
    if (!watchers || !watchers.observers || !watchers.observers.length) {
      return lines;
    }
    lines.push('watchers: last fired ' + (watchers.lastFired || 'none'));
    watchers.observers.forEach(function (w) {
      lines.push('  ' + w.name + ' ×' + w.calls +
        (w.alive ? '' : ' (done)') +
        (w.targets && w.targets.length
          ? ' on ' + w.targets.join(', ') : ''));
    });
    return lines;
  }

  function entryLines(entry) {
    var lines = [];
    lines.push(entry.t);
    lines.push(entry.page + (entry.search || '') + (entry.hash || ''));
    lines.push(entry.msg);
    if (entry.file) {
      lines.push('at ' + entry.file +
        (entry.line ? ':' + entry.line : '') +
        (entry.col ? ':' + entry.col : ''));
    }
    if (entry.stack) lines.push(entry.stack);
    lines.push('build ' + (entry.sha ? String(entry.sha).slice(0, 10) : 'unknown'));
    var state = stateLine(entry.crumb || {});
    if (state) lines.push(state);
    return lines.concat(watcherLines(entry.watchers));
  }

  function render() {
    try {
      if (!badge) return;
      badge.innerHTML = WARNING_ICON + '<span>' + entries.length +
        (entries.length === 1 ? ' error' : ' errors') + '</span>';
      if (panel) {
        var latest = entries[entries.length - 1];
        if (!latest) {
          panel.textContent = '';
        } else {
          var lines = entryLines(latest);
          if (entries.length > 1) {
            lines.push('— earlier —');
            entries.slice(0, -1).slice(-4).reverse().forEach(function (entry) {
              lines.push(String(entry.t).slice(11, 19) + '  ' + entry.msg);
            });
          }
          panel.textContent = lines.join('\n');
        }
        panel.style.display = expanded ? 'block' : 'none';
      }
    } catch (_) {}
  }

  function togglePanel() {
    expanded = !expanded;
    render();
  }

  function onError(event) {
    try {
      var d = describe(event);
      var entry = {
        t: new Date().toISOString(),
        page: String(location.pathname || ''),
        hash: String(location.hash || ''),
        search: String(location.search || ''),
        msg: d.message,
        stack: d.stack,
        sha: releaseSha(),
        file: d.file,
        line: d.line,
        col: d.col,
        crumb: breadcrumb(),
        watchers: watcherSnapshot(),
      };
      entries.push(entry);
      record(entry);
      if (document.body) ensureBadge();
      else document.addEventListener('DOMContentLoaded', ensureBadge);
      render();
    } catch (_) {}
  }

  try {
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onError);
  } catch (_) {}
})();
