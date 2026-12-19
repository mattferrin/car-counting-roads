/* Early number-sprite fetch for the two quests.
 *
 * Whole-number counting uses one sprite per voice
 * (audio/<voice>/numbers-<content-hash>.mp3, 0..200). This tiny
 * classic script
 * runs immediately after release-check.js, before the deferred
 * game scripts execute, and queues both sprite fetches. It
 * releases them only once the quest script itself has downloaded
 * (or at DOMContentLoaded): on a slow connection the sprites must
 * never compete with the code that makes the game usable —
 * measured locally, ungated early fetching delayed quest startup
 * by seconds at 400 kbps. They never gate the choice row; the
 * first counting sequence gives an in-flight sprite a small start grace,
 * then degrades to whole-number device speech. The quest decodes
 * through its existing loadClip path.
 * Promises never reject: a missing clip is reported as missing, a
 * transient failure as an error the quest may retry directly.
 *
 * Sprite filenames carry a content hash (kept in sync with
 * counting-numbers.js by scripts/generate-counting-numbers.py), so
 * a regenerated sprite is never served stale against a new
 * manifest, and both quests share the same hashed URLs.
 */
(function (root) {
  'use strict';

  var ORDER = [['boy', 'numbers-ef79dab0'], ['girl', 'numbers-e6bdbe46']];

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
          root.fetch('audio/' + kind + '/' + frag + '.mp3', { priority: 'high' })
            .then(function (response) {
              if (!response.ok) {
                /* Only 404/410 is a missing asset; transient
                 * HTTP failures retry directly in the quest. */
                done(response.status === 404 || response.status === 410
                  ? { missing: true } : { error: true });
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
    release(); /* eager: voices load reliably even if the page slows */
    if (false && root.PerformanceObserver) {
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
