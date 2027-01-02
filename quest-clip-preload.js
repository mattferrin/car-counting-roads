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
 * The songs (audio/<name>.mp3, the createJingle transport in
 * quest-audio.js) split by role under Option G's settings-scoped
 * audio (2027-01-01):
 *   - The OPENING song is part of the standing page's arrival
 *     floor: fetched with force-cache and decoded here, then
 *     handed to the transport through takeSong(name) — the same
 *     one-shot adoption the sprites use — so the first exercise
 *     never races a cold fetch+decode.
 *   - Every other ELIGIBLE song is idle-prefetched later:
 *     fetch-and-store only (force-cache, NEVER decoded here),
 *     only in an honest idle window after the standing page
 *     stands, so its bytes are resident in the HTTP cache by
 *     the time the transport wants them; the transport then
 *     adopts from its own force-cache fetch and decodes itself.
 *   - Songs whose guided unit is INELIGIBLE under the current
 *     settings are not fetched at all: make-a-ten (Power of Ten)
 *     and now-we-go-up-down (the Inverse pair) are skipped when
 *     songEligibility (below, a pure function of the stored
 *     parent configuration, recomputed on every read) says
 *     their unit cannot be dealt — e.g. age 3–4 configurations,
 *     where Arithmetic is off. Nothing is ever deleted on a
 *     settings change; eligibility only ever scopes fetching.
 * The song names carry no content hash, so force-cache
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
  /* The seven createJingle songs, by file stem — derived from
   * the single enumeration in quest-songs.js (loaded before
   * this script on every page), never restated here. */
  var SONG_ENTRIES = root.QuestSongs || [];
  var SONGS = SONG_ENTRIES.map(function (s) { return s.stem; });
  function stemForKey(key) {
    for (var i = 0; i < SONG_ENTRIES.length; i++) {
      if (SONG_ENTRIES[i].key === key) return SONG_ENTRIES[i].stem;
    }
    return null;
  }
  /* The opening song (the frame's opening key, from the same
   * quest-songs.js table) is the arrival floor's song. */
  var OPENING_STEM = null;
  try {
    var frame = SONG_ENTRIES.frameFor ? SONG_ENTRIES.frameFor('standard') : null;
    OPENING_STEM = frame ? stemForKey(frame.opening) : null;
  } catch (e) { OPENING_STEM = null; }

  /* The stored parent configuration for this environment +
   * profile (the same record soundOn reads for soundAllowed;
   * profiles.js has not loaded yet at this point). Null when
   * absent or unreadable — eligibility then takes the default
   * configuration's answer (guided on, both operations, 0–20),
   * under which both guided units are eligible. */
  function readParentConfig() {
    try {
      var path = root.location.pathname;
      var env = path.indexOf('/test/') !== -1 ? '/test/' : '/';
      var raw = root.localStorage.getItem('quest-config:' + env + ':default');
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  /* Guided-unit eligibility as a pure function of the stored
   * settings, in the settings' own terms (the planner's
   * guidedEligibility in solve-planner-table.js is the dealing
   * authority; this derivation only scopes PREFETCHING, and the
   * transport still fetches on demand, so the cost of a
   * disagreement is a warm or cold cache, never a missing
   * song): Power needs guided challenges, Arithmetic on, an
   * operation on, and a range reaching a ten-crossing (upper
   * >= 10); the Inverse pair additionally needs both
   * operations. Age 3–4 preset configurations turn Arithmetic
   * off, so both read ineligible there. */
  function songEligibility(config) {
    if (!config) return { power: true, pair: true };
    var ops = config.operations || {};
    var modes = config.modes || {};
    var guided = modes.guided !== false;
    var wq = config.wordQuest || {};
    var cats = wq.categories || {};
    var arithmetic = cats.arithmetic !== false;
    var upper = config.range && typeof config.range.upper === 'number'
      ? config.range.upper : 20;
    var anyOp = !!(ops.addition || ops.cancellation);
    return {
      power: !!(guided && arithmetic && anyOp && upper >= 10),
      pair: !!(guided && arithmetic && ops.addition && ops.cancellation && upper >= 2),
    };
  }

  /* The song stems eligible under the CURRENT settings,
   * recomputed on every call: the full table minus the guided
   * songs whose unit is ineligible. */
  function eligibleSongs() {
    var elig = songEligibility(readParentConfig());
    var skip = {};
    if (!elig.power) skip[stemForKey('make-a-ten')] = true;
    if (!elig.pair) skip[stemForKey('now-we-go-up-down')] = true;
    return SONGS.filter(function (stem) { return !skip[stem]; });
  }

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

  /* Idle prefetch: fetch-and-store ONLY (the bytes land in the
   * HTTP cache; nothing is decoded and no job is retained, so
   * there is no double store and nothing to evict). Runs once,
   * only in an honest idle window after the standing page
   * stands, under the same sound gate as everything here, and
   * only for the songs eligible under the settings as read at
   * that moment. The standing page's own set (sprites, opening
   * song) is already in flight and is never touched. */
  var idleDone = false;
  function idlePrefetch() {
    if (idleDone) return;
    idleDone = true;
    if (typeof root.fetch !== 'function' || !soundOn()) return;
    eligibleSongs().forEach(function (stem) {
      if (stem === OPENING_STEM && !warmOnly) return;
      try {
        root.fetch('audio/' + stem + '.mp3',
          { priority: 'low', cache: 'force-cache' })
          .then(function (res) { return res && res.arrayBuffer(); })
          .catch(function () { /* a cold song is fetched on demand */ });
      } catch (e) { /* on-demand fetch remains */ }
    });
  }
  function scheduleIdlePrefetch() {
    if (typeof root.requestIdleCallback === 'function') {
      root.requestIdleCallback(function () { idlePrefetch(); }, { timeout: 3000 });
    } else if (typeof root.setTimeout === 'function') {
      root.setTimeout(idlePrefetch, 1200);
    }
  }

  if (typeof root.fetch === 'function' &&
      (root.AudioContext || root.webkitAudioContext) && soundOn()) {
    started = true;
    ORDER.forEach(function (pair) { enqueue(pair[0], pair[1]); });
    if (warmOnly) {
      /* Game list: warming eligible songs' bytes at low priority
       * is this page's whole job (the child is choosing — that
       * IS the idle window); decoding would be discarded. */
      idlePrefetch();
    } else {
      /* The arrival floor: the opening song only, fetched and
       * decoded with the sprites. The rest wait for idle. */
      if (OPENING_STEM && eligibleSongs().indexOf(OPENING_STEM) !== -1) {
        enqueue('song', OPENING_STEM);
      }
      if (root.document && root.document.readyState === 'complete') {
        scheduleIdlePrefetch();
      } else if (typeof root.addEventListener === 'function') {
        root.addEventListener('load', scheduleIdlePrefetch);
      }
    }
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
    /* The seven songs in the table, by file stem. */
    songs: SONGS.slice(),
    /* The songs eligible under the current settings (recomputed
     * on this read), and the pure eligibility derivation. */
    eligibleSongs: eligibleSongs,
    songEligibility: songEligibility,
    /* The opening song's stem (the arrival floor's song). */
    openingSong: OPENING_STEM,
    /* Run the idle prefetch now (the load/idle scheduling above
     * is the normal trigger; this is its one explicit seam). */
    idlePrefetch: idlePrefetch,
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
