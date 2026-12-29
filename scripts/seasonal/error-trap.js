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

  function describe(event) {
    var message = 'Unknown error';
    var stack = null;
    try {
      if (event && typeof event.message === 'string' && event.message) {
        message = event.message;
      }
      var err = event && (event.error || event.reason);
      if (err) {
        if (typeof err.message === 'string' && err.message) message = err.message;
        else if (typeof err === 'string' && err) message = err;
        if (typeof err.stack === 'string' && err.stack) {
          stack = err.stack.split('\n').slice(0, 4).join('\n');
        }
      }
    } catch (_) {}
    return { message: message, stack: stack };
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
        + 'max-width:82vw;background:#fff;color:#1c1b1f;border:1px solid #b3261e;'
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

  function render() {
    try {
      if (!badge) return;
      badge.innerHTML = WARNING_ICON + '<span>' + entries.length +
        (entries.length === 1 ? ' error' : ' errors') + '</span>';
      if (panel) {
        var latest = entries[entries.length - 1];
        panel.textContent = latest
          ? latest.t + '\n' + latest.page + (latest.hash || '') + '\n' + latest.msg
          : '';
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
        msg: d.message,
        stack: d.stack,
        sha: releaseSha(),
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
