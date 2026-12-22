/* Early number-sprite acquisition for Solve and Explore.
 *
 * Whole-number counting uses one sprite per voice
 * (audio/<voice>/numbers-<content-hash>.mp3, 0..200). This tiny
 * classic script runs before the deferred game scripts execute
 * and immediately fetches AND decodes both sprites, so the
 * recordings are as ready as possible before the child's first
 * tap: downloaded, decoded, and playable are different states,
 * and only the last one needs the tap's unlock. The game adopts
 * this script's AudioContext (QuestAudio.ensureAudioCtx) instead
 * of creating a second one. Nothing here gates play: if the
 * sprites are not ready when a counting sequence starts, that
 * sequence counts visually in silence and the next one voices —
 * device speech is never substituted for a recording.
 * Promises never reject: a missing clip is reported as missing, a
 * transient failure as an error the game may retry directly.
 *
 * Sprite filenames carry a content hash (kept in sync with
 * counting-numbers.js by scripts/generate-counting-numbers.py), so
 * a regenerated sprite is never served stale against a new
 * manifest, every game shares the same hashed URLs, and
 * force-cache can reuse the version-matched bytes across reloads
 * without a revalidation round-trip. A cached error is retried
 * once with reload by the game, never latched.
 *
 * On the game list (games.html) this script only warms the HTTP
 * cache at low priority while the child chooses: decoding there
 * would be discarded on navigation, but the bytes are then
 * already local when the chosen game decodes them.
 */
(function (root) {
  'use strict';

  var ORDER = [['boy', 'numbers-ef79dab0'], ['girl', 'numbers-e6bdbe46']];

  var jobs = Object.create(null);
  var started = false;
  var audioCtx = null;

  function soundKey() {
    if (/cancellation-quest\.html$/.test(root.location.pathname)) {
      return 'cq-sound';
    }
    if (/free-play\.html$/.test(root.location.pathname)) return 'cp-sound';
    return 'aq-sound';
  }
  var warmOnly = /games\.html$/.test(root.location.pathname);
  function soundOn() {
    try {
      /* On the game list the game is not chosen yet: warm when
       * any game's sound is on. */
      var keys = warmOnly ? ['aq-sound', 'cq-sound', 'cp-sound']
        : [soundKey()];
      if (keys.every(function (k) {
        return root.localStorage.getItem(k) === 'off';
      })) return false;
      /* Parent restriction wins over the saved preference: do not
       * acquire recordings a parent has disallowed. The config key
       * mirrors profiles.js (environment + profile from the path);
       * profiles.js itself has not loaded yet at this point. */
      var path = root.location.pathname;
      var env = path.indexOf('/ayan/') !== -1 ? '/ayan/'
        : path.indexOf('/aliya/') !== -1 ? '/aliya/'
        : path.indexOf('/test/') !== -1 ? '/test/' : '/';
      var profile = env === '/ayan/' ? 'ayan'
        : env === '/aliya/' ? 'aliya' : 'default';
      var raw = root.localStorage.getItem(
        'quest-config:' + env + ':' + profile);
      if (raw && JSON.parse(raw).soundAllowed === false) return false;
      return true;
    } catch (e) { return true; }
  }
  function context() {
    if (!audioCtx || audioCtx.state === 'closed') {
      try {
        var Ctor = root.AudioContext || root.webkitAudioContext;
        audioCtx = Ctor ? new Ctor() : null;
      } catch (e) { audioCtx = null; }
    }
    return audioCtx;
  }
  function enqueue(kind, frag) {
    var key = kind + ':' + frag;
    jobs[key] = new Promise(function (resolve) {
      function done(result) { resolve(result); }
      try {
        root.fetch('audio/' + kind + '/' + frag + '.mp3',
          { priority: warmOnly ? 'low' : 'high', cache: 'force-cache' })
          .then(function (response) {
            if (!response.ok) {
              /* Only 404/410 is a missing asset; transient
               * HTTP failures retry directly in the game. */
              done(response.status === 404 || response.status === 410
                ? { missing: true } : { error: true });
              return null;
            }
            return response.arrayBuffer();
          })
          .then(function (buffer) {
            if (!buffer) return null;
            if (warmOnly) {
              /* Bytes are in the HTTP cache; release our copy. */
              delete jobs[key];
              done({ buffer: buffer });
              return null;
            }
            /* Decode now, on a suspended context if need be:
             * decoding makes no sound and needs no gesture. A
             * decode failure hands the bytes over so the game
             * can retry decoding on its own context. */
            var ctx = context();
            if (!ctx || !ctx.decodeAudioData) {
              done({ buffer: buffer });
              return null;
            }
            return ctx.decodeAudioData(buffer).then(function (decoded) {
              done({ decoded: decoded });
            }, function () { done({ buffer: buffer }); });
          })
          .catch(function () { done({ error: true }); });
      } catch (e) {
        done({ error: true });
      }
    });
  }

  /* Kept for callers/tests that release explicitly; acquisition
   * is eager (Matt, 2026-12-17: voices load reliably even if the
   * page slows), so this is now a no-op. */
  function release() {}

  if (typeof root.fetch === 'function' &&
      (root.AudioContext || root.webkitAudioContext) && soundOn()) {
    started = true;
    ORDER.forEach(function (pair) { enqueue(pair[0], pair[1]); });
  }

  root.QuestClipPreload = {
    started: started,
    release: release,
    order: ORDER.map(function (pair) { return pair[0] + ':' + pair[1]; }),
    /* The context the sprites decoded on, for the game to adopt. */
    context: context,
    /* Hand the in-flight/settled acquisition to the game exactly
     * once. Deleting it here releases the reference after the
     * game captures the promise; a later retry fetches directly. */
    take: function (kind, frag) {
      var key = kind + ':' + frag;
      var promise = jobs[key] || null;
      if (promise) delete jobs[key];
      return promise;
    }
  };
})(typeof self !== 'undefined' ? self : this);
