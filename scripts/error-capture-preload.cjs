'use strict';
/* Runtime-error capture for test suites (development-time only).
 *
 * Part 1 of the error-capture strategy (Matt, 2026-12-27): any
 * runtime error that occurs while a suite runs must FAIL that
 * suite in the same run, with the error printed — never evaporate
 * as a maybe-noticed glitch. Production error reporting stays
 * deferred; nothing here ships in any site slice (scripts/ is
 * excluded from the assembled site) and nothing is transmitted.
 *
 * How it works: scripts/run-tests.cjs injects this module into
 * every suite process via `node --require`. It records, against
 * the suite named by the entry-point file:
 *
 *   - console.error calls in the Node realm (the suite's own
 *     console and, through jsdom's default virtualConsole
 *     forwarding, the window's console too);
 *   - jsdom virtualConsole 'jsdomError' events (uncaught script
 *     errors, event-listener exceptions, timer exceptions and
 *     other errors jsdom reports instead of throwing) and
 *     virtualConsole 'error' events (window console.error) —
 *     captured by wrapping the JSDOM constructor for every
 *     `require('jsdom')` in this process, so suites get capture
 *     whichever helper boots their DOM;
 *   - window 'error' and 'unhandledrejection' events on every
 *     jsdom window created in the process;
 *   - Node-realm unhandled promise rejections (a rejection that
 *     is later handled is un-recorded via 'rejectionHandled').
 *
 * Uncaught exceptions in the suite's own Node code already crash
 * the process nonzero, so they need no capture.
 *
 * At process exit the recorded errors are filtered through the
 * ONE allowlist (scripts/error-capture-allowlist.cjs); any
 * survivor prints a capture report and forces exit code 1, even
 * if the suite itself reported success. Setting
 * MATHACHOO_ERROR_CAPTURE=0 disables capture entirely (the
 * runner then does not inject this module; the check here is a
 * second line of defence for manual --require use).
 */
if (process.env.MATHACHOO_ERROR_CAPTURE !== '0') {
  const path = require('node:path');
  const util = require('node:util');
  const Module = require('node:module');

  const suiteFile = process.argv[1] ? path.basename(process.argv[1]) : '(unknown suite)';

  let allowlist = [];
  try {
    allowlist = require('./error-capture-allowlist.cjs');
  } catch {
    allowlist = [];
  }
  if (!Array.isArray(allowlist)) allowlist = [];

  const recorded = new Map(); // text -> { kind, text, count }
  function record(kind, text) {
    const clean = String(text == null ? '' : text).trim() || '(empty error)';
    const prior = recorded.get(clean);
    if (prior) { prior.count++; return; }
    recorded.set(clean, { kind, text: clean, count: 1 });
  }
  const formatArgs = (args) => util.format(...args);
  const describe = (value) => {
    if (value && value.stack) return value.stack;
    if (value instanceof Error) return value.message;
    return String(value);
  };

  /* console.error (Node realm). */
  const originalConsoleError = console.error;
  console.error = function (...args) {
    record('console.error', formatArgs(args));
    return originalConsoleError.apply(this, args);
  };

  /* Node-realm unhandled rejections. */
  const pendingRejections = new Map();
  process.on('unhandledRejection', (reason, promise) => {
    pendingRejections.set(promise, reason);
  });
  process.on('rejectionHandled', (promise) => {
    pendingRejections.delete(promise);
  });

  /* jsdom: wrap the module so every window gets capture. */
  function attachWindowCapture(dom) {
    try {
      const vc = dom.virtualConsole;
      if (vc && typeof vc.on === 'function') {
        vc.on('jsdomError', (e) => {
          const detail = e && e.detail ? describe(e.detail) : describe(e);
          record('jsdomError', detail);
        });
        vc.on('error', (...args) => record('window console.error', formatArgs(args)));
      }
    } catch { /* capture must never break a suite */ }
    try {
      const w = dom.window;
      if (w && typeof w.addEventListener === 'function') {
        w.addEventListener('error', (e) => {
          record('window error', (e && e.error) ? describe(e.error)
            : (e && e.message) || String(e));
        });
        w.addEventListener('unhandledrejection', (e) => {
          record('window unhandledrejection', describe(e && e.reason));
        });
      }
    } catch { /* capture must never break a suite */ }
  }

  const wrappedModules = new WeakSet();
  function wrapJsdomModule(mod) {
    if (!mod || typeof mod !== 'object' || wrappedModules.has(mod)) return mod;
    if (typeof mod.JSDOM !== 'function') return mod;
    wrappedModules.add(mod);
    const OriginalJSDOM = mod.JSDOM;
    class CapturingJSDOM extends OriginalJSDOM {
      constructor(...args) {
        super(...args);
        attachWindowCapture(this);
      }
    }
    const wrapped = Object.assign({}, mod, { JSDOM: CapturingJSDOM });
    wrappedModules.add(wrapped);
    return wrapped;
  }

  const originalLoad = Module._load;
  Module._load = function (request, ...rest) {
    const loaded = originalLoad.call(this, request, ...rest);
    if (request === 'jsdom') return wrapJsdomModule(loaded);
    return loaded;
  };

  /* Exit enforcement. */
  function isAllowlisted(entry) {
    return allowlist.some((item) => {
      if (!item || item.suite !== suiteFile || !item.reason || item.pattern == null) {
        return false;
      }
      if (typeof item.pattern === 'string') return entry.text.includes(item.pattern);
      if (item.pattern instanceof RegExp) return item.pattern.test(entry.text);
      return false;
    });
  }

  let finalized = false;
  let unexcused = [];
  function finalize() {
    if (finalized) return;
    finalized = true;
    for (const reason of pendingRejections.values()) {
      record('unhandledRejection', describe(reason));
    }
    unexcused = [...recorded.values()].filter((entry) => !isAllowlisted(entry));
    if (unexcused.length) {
      originalConsoleError(
        `\n[error-capture] ${suiteFile}: ${unexcused.length} runtime error(s) ` +
        'captured during this suite — failing the suite:');
      for (const entry of unexcused) {
        originalConsoleError(
          `  --- [${entry.kind}]${entry.count > 1 ? ` (x${entry.count})` : ''} ${entry.text}`);
      }
      process.exitCode = 1;
    }
  }

  process.on('beforeExit', finalize);
  process.on('exit', finalize);
  const originalExit = process.exit;
  process.exit = function (code) {
    finalize();
    if (unexcused.length && (code === undefined || code === 0)) {
      return originalExit.call(process, 1);
    }
    return originalExit.call(process, code);
  };
}
