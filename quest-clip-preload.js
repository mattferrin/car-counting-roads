/* Early voice-clip fetch for the two quests.
 *
 * The recorded voices are the one startup resource that can keep the
 * choice row hidden for seconds, yet historically fetching began at
 * the very end of quest init — after every script had parsed and the
 * first problem, Power shelf and celebration controller had rendered.
 * This tiny classic script runs immediately after release-check.js,
 * before the deferred game scripts execute, and queues the clip
 * fetches. It releases them only once the quest script itself has
 * downloaded (or at DOMContentLoaded): on a slow connection the
 * 696 KB of clips must never compete with the code that makes the
 * game usable — measured locally, ungated early fetching delayed
 * quest startup by seconds at 400 kbps. Released at that point, the
 * bytes still arrive while the quest initializes and decodes, in
 * first-use order. The quest decodes through its existing loadClip
 * path; the boot gate, narration and fallback semantics are unchanged.
 *
 * Fetch order is by likely first use, interleaving the two voices:
 * tens and ones fragments (the first move speaks one changing place
 * from each side), the answer phrase, zero, then hundreds. A bounded
 * queue and low fetch priority keep the 63 small requests from
 * competing with anything more important that is still loading.
 * Promises never reject: a missing clip is reported as missing, a
 * transient failure as an error the quest may retry directly.
 *
 * Clip URLs are deliberately unversioned and shared by both quests,
 * so early fetching has no mixed-release hazard: the bytes at these
 * paths are stable artwork, not release-specific code.
 */
(function (root) {
  'use strict';

  var FRAGS = [];
  var places = ['tens', 'ones'];
  for (var p = 0; p < places.length; p++) {
    for (var n = 0; n <= 9; n++) FRAGS.push(places[p] + '-' + n);
  }
  var ORDER = [];
  FRAGS.forEach(function (frag) {
    ORDER.push(['boy', frag], ['girl', frag]);
  });
  ORDER.push(['girl', 'answer'], ['boy', 'zero'], ['girl', 'zero']);
  for (var h = 0; h <= 9; h++) {
    ORDER.push(['boy', 'hundreds-' + h], ['girl', 'hundreds-' + h]);
  }

  var MAX_IN_FLIGHT = 12;
  var jobs = Object.create(null);
  var queue = [];
  var inFlight = 0;
  var started = false;
  var released = false;
  var observer = null;

  function soundKey() {
    return /cancellation-quest\.html$/.test(root.location.pathname)
      ? 'cq-sound' : 'aq-sound';
  }
  function soundOn() {
    try { return root.localStorage.getItem(soundKey()) !== 'off'; }
    catch (e) { return true; }
  }
  function pump() {
    if (!released) return;
    while (inFlight < MAX_IN_FLIGHT && queue.length) {
      var job = queue.shift();
      inFlight++;
      job.start();
    }
  }
  function enqueue(kind, frag) {
    var key = kind + ':' + frag;
    var resolve;
    var promise = new Promise(function (res) { resolve = res; });
    jobs[key] = promise;
    queue.push({
      start: function () {
        var settled = false;
        function done(result) {
          if (settled) return;
          settled = true;
          inFlight--;
          resolve(result);
          pump();
        }
        try {
          root.fetch('audio/' + kind + '/' + frag + '.mp3', { priority: 'low' })
            .then(function (response) {
              if (!response.ok) {
                done({ missing: true });
                return null;
              }
              return response.arrayBuffer();
            })
            .then(function (buffer) {
              if (buffer) done({ buffer: buffer });
            })
            .catch(function () { done({ error: true }); });
        } catch (e) {
          done({ error: true });
        }
      }
    });
  }

  function release() {
    if (released) return;
    released = true;
    if (observer) { try { observer.disconnect(); } catch (e) {} observer = null; }
    pump();
  }
  function questScriptName() {
    return /cancellation-quest\.html$/.test(root.location.pathname)
      ? 'cancellation-quest.js' : 'addition-quest.js';
  }

  if (typeof root.fetch === 'function' &&
      (root.AudioContext || root.webkitAudioContext) && soundOn()) {
    started = true;
    ORDER.forEach(function (pair) { enqueue(pair[0], pair[1]); });
    /* Release when the quest script has downloaded: by then every
     * deferred script ahead of it has arrived too, so clips no
     * longer compete with code. DOMContentLoaded is the fallback
     * where resource timing is unavailable; this script's listener
     * registers before the quest's, so fetching still starts just
     * before init renders. */
    if (root.PerformanceObserver) {
      try {
        observer = new root.PerformanceObserver(function (list) {
          var name = questScriptName();
          var hit = list.getEntries().some(function (entry) {
            return entry.name.indexOf('/' + name) !== -1;
          });
          if (hit) release();
        });
        observer.observe({ type: 'resource', buffered: true });
      } catch (e) { observer = null; }
    }
    if (root.document && root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', release);
    } else {
      release();
    }
  }

  root.QuestClipPreload = {
    started: started,
    release: release,
    order: ORDER.map(function (pair) { return pair[0] + ':' + pair[1]; }),
    /* Hand the in-flight/settled fetch to the quest exactly once.
     * Deleting it here releases the ArrayBuffer reference after the
     * quest captures the promise; a later retry fetches directly. */
    take: function (kind, frag) {
      var key = kind + ':' + frag;
      var promise = jobs[key] || null;
      if (promise) delete jobs[key];
      return promise;
    }
  };
})(typeof self !== 'undefined' ? self : this);
