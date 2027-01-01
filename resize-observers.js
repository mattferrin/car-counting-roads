/* ResizeObservers — the ONE way game code creates a
 * ResizeObserver (error-precision build, 2026-12-31).
 *
 * Every watcher is created through create(name, callback) under a
 * plain name, and the registry keeps — in this page's memory only —
 * each watcher's name, what it is watching, how many times it has
 * fired, and which watcher fired most recently. The /test/-only
 * error trap (scripts/seasonal/error-trap.js) reads snapshot()
 * when an error fires, so a browser-generated message that carries
 * no stack and no source — "ResizeObserver loop completed with
 * undelivered notifications" is the standing example, caught on
 * device 2026-12-31 with no way to name its watcher — can still be
 * attributed to the watcher that was firing when it happened.
 *
 * Boundaries: this module only counts in page memory. It writes
 * no storage, makes no network calls, and logs nothing; the trap
 * that reads it exists only on the test slice, and production
 * error reporting stays deferred. A raw `new ResizeObserver`
 * anywhere else in the shipped source fails
 * resize-observers.test.cjs.
 *
 * create() returns a thin facade (observe / unobserve /
 * disconnect / takeRecords) over the real observer, or null where
 * ResizeObserver is unavailable — the same absence the call sites
 * already guard for. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ResizeObservers = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var MAX_RECORDS = 24;
  var records = [];
  var seq = 0;

  function describe(target) {
    try {
      if (!target) return '?';
      var tag = target.tagName ? String(target.tagName).toLowerCase() : 'node';
      var cls = '';
      if (typeof target.className === 'string' && target.className) {
        cls = '.' + target.className.trim().split(/\s+/).slice(0, 2).join('.');
      }
      return tag + cls;
    } catch (_) {
      return '?';
    }
  }

  function create(name, callback) {
    if (!root || typeof root.ResizeObserver !== 'function') return null;
    var record = {
      name: String(name), calls: 0, lastSeq: 0, lastAt: 0,
      targets: [], alive: true
    };
    var observer = new root.ResizeObserver(function (entries, obs) {
      record.calls++;
      record.lastAt = Date.now();
      record.lastSeq = ++seq;
      return callback(entries, obs);
    });
    records.push(record);
    if (records.length > MAX_RECORDS) {
      var drop = -1;
      for (var i = 0; i < records.length; i++) {
        if (!records[i].alive && records[i] !== record) { drop = i; break; }
      }
      records.splice(drop >= 0 ? drop : 0, 1);
    }
    return {
      observe: function (target, options) {
        var label = describe(target);
        if (record.targets.indexOf(label) === -1) record.targets.push(label);
        record.alive = true;
        observer.observe(target, options);
      },
      unobserve: function (target) {
        var label = describe(target);
        record.targets = record.targets.filter(function (x) { return x !== label; });
        observer.unobserve(target);
      },
      disconnect: function () {
        record.targets = [];
        record.alive = false;
        observer.disconnect();
      },
      takeRecords: function () { return observer.takeRecords(); }
    };
  }

  function snapshot() {
    var last = null;
    records.forEach(function (r) {
      if (r.lastSeq && (!last || r.lastSeq > last.lastSeq)) last = r;
    });
    return {
      lastFired: last ? last.name : null,
      observers: records.map(function (r) {
        return {
          name: r.name, calls: r.calls, lastSeq: r.lastSeq,
          targets: r.targets.slice(0, 4), alive: r.alive
        };
      })
    };
  }

  return { create: create, snapshot: snapshot, describe: describe };
});
