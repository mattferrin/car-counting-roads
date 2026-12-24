/* Early number-sprite and song acquisition for Solve and Explore.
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
 * The five songs (audio/<name>.mp3, the createJingle transport
 * in quest-audio.js) are acquired the same way, after the
 * sprites: fetched with force-cache and decoded here, then
 * handed to the transport through takeSong(name) — the same
 * one-shot adoption the sprites use. Without this, every page
 * load discarded the AudioContext and every decoded song
 * buffer with it, the songs' plain fetch() revalidated under
 * max-age=0, and the opening song (never warmed at all) raced
 * a cold fetch+decode on the first exercise of each fresh
 * page. The song names carry no content hash, so force-cache
 * comes with the sprites' discipline in reverse: replacing a
 * song under the same name is not a deploy, it needs its name
 * bumped (a new URL), exactly as a regenerated sprite gets a
 * new hashed name.
 *
 * On the game list (games.html) this script only warms the HTTP
 * cache at low priority while the child chooses: decoding there
 * would be discarded on navigation, but the bytes are then
 * already local when the chosen game decodes them.
 */
(function (root) {
  'use strict';

  var ORDER = [['boy', 'numbers-ef79dab0'], ['girl', 'numbers-e6bdbe46']];
  /* The five createJingle songs, by file stem, in the order
   * quest-audio.js declares them. Kept in sync by
   * audio-preload.test.cjs, which pins this list against the
   * transport's five URLs. */
  var SONGS = ['ten-in-one-smooth', 'still-ten', 'here-to-stay',
    'lets-find-out-why', 'look-again'];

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
      var env = path.indexOf('/test/') !== -1 ? '/test/' : '/';
      var profile = 'default';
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
    /* Songs live directly under audio/ (kind 'song'); the
     * sprites live under audio/<voice>/. */
    var url = kind === 'song' ? 'audio/' + frag + '.mp3'
      : 'audio/' + kind + '/' + frag + '.mp3';
    jobs[key] = new Promise(function (resolve) {
      function done(result) { resolve(result); }
      try {
        root.fetch(url,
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
    SONGS.forEach(function (name) { enqueue('song', name); });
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
    },
    /* The five songs this script acquired, by file stem. */
    songs: SONGS.slice(),
    /* One-shot handoff of a song's acquisition, exactly like
     * take(): the transport (createJingle.loadBuffer) adopts a
     * decoded buffer, decodes handed-over bytes itself, or
     * falls back to its own force-cache fetch on an error /
     * missing report. Unknown names take nothing. */
    takeSong: function (name) {
      if (SONGS.indexOf(name) === -1) return null;
      return this.take('song', name);
    }
  };
})(typeof self !== 'undefined' ? self : this);
