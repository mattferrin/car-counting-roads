/* Shared Quest and Explore audio transport, extracted from the two
 * original Quest controllers; do not reintroduce a parallel narrator.
 *
 * Counting-voice policy (cold-start defect, 2026-12-22): a counting
 * sequence is canonical-or-silent. The policy is decided once, at
 * the first counting fragment of a sequence, after a short bounded
 * acquire grace: both recorded voices decoded and the context
 * actually running, or the whole sequence counts visually in
 * silence. Device speech is never substituted for a missing
 * recording, one ready voice never alternates with a substitute,
 * and recordings that land mid-sequence never switch the backend
 * part-way through — they voice the next sequence. The first
 * audible count therefore always sounds like the warm count.
 *
 * Warm-context recovery (same day): if both recordings are already
 * decoded but iOS has merely suspended/interrupted the context,
 * only the current spoken pair is skipped. Canonical voices may
 * join at the next pair boundary once the context is running; the
 * presentation grid never waits or shifts for that recovery. This
 * exception does not apply to recordings that land mid-sequence. */
(function(root,factory){var api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.QuestAudio=api;})(typeof window==='undefined'?globalThis:window,function(window){
'use strict';
function create(options){
  var state={cancelPlayback:null,speechToken:0,audioCtx:null,clipBuffers:{},clipLoads:{},clipSources:[],audioProven:false,audioDegraded:false,audioDegradedShown:false,sequenceClipFailed:false,sequenceSpeechFailed:false,sequencePolicy:null,sequenceVoiced:false,sequenceSkipped:false,audioNeverStarted:false,loadFailed:false,spriteMissing:false,clipMissingAt:{},spritesReady:false,spriteRetryTimer:null,spriteRetryDelay:1000,unlockPromise:null,unlockRefused:false,unlockSettled:false};
  var sliceKeys=[]; // bounded FIFO of sliced-number buffers (see sliceNumberClip)
  var CountingNumbers=window.CountingNumbers, CountingPlan=window.CountingPlan;
  function updateSoundToggle(){if(options.updateSoundToggle)return options.updateSoundToggle.apply(null,arguments);}
  function paintStatus(){if(options.paintStatus)return options.paintStatus.apply(null,arguments);}
  function cancelSpokenLine(){var fn=options.cancelAttemptFeedback||options.cancelSpokenLine;if(fn)return fn.apply(null,arguments);}
  function clearEmphasis(){if(options.clearEmphasis)return options.clearEmphasis.apply(null,arguments);}
  function emphasize(){if(options.emphasize)return options.emphasize.apply(null,arguments);}
  var RESUME_WAIT_MS = 800;  // background unlock attempt bound; never awaited by a move
  /* Audio may not stall a child's game: a fragment gets a small
   * total budget to actually START (unlock + load share it),
   * inside the existing counting cadence. Fetch/decode/retry
   * continue in the background and narration recovers at the
   * next sequence boundary; a started clip is bounded by its real
   * duration plus a margin, never an arbitrary cutoff. */
  var START_BUDGET_MS = 250;
  /* The whole start budget is acquisition now: with no substitute
   * voice to leave room for, a recording that becomes playable
   * anywhere inside the budget still voices this sequence. The
   * presentation start grace (350 ms) stays the outer bound. */
  var ACQUIRE_GRACE_MS = START_BUDGET_MS;
  var WATCHDOG_MARGIN_MS = 750;
  var MISSING_RETRY_MS = 60000; // genuine 404s are not hammered
  var LOAD_SOFT_TIMEOUT_MS = 12000; // report slow loads; never discard them
  var MAX_SLICES = 48; // sliced numbers kept; sprites themselves always stay

  function watchAudioCtx(ctx) {
    if (!ctx || ctx._questAudioWatched) return;
    try {
      ctx._questAudioWatched = true;
      var onStateChange = function () {
        if (state.audioCtx !== ctx) return;
        if (ctx.state === 'running') state.unlockRefused = false;
        updateSoundToggle(); paintStatus();
      };
      if (typeof ctx.addEventListener === 'function') {
        ctx.addEventListener('statechange', onStateChange);
      } else ctx.onstatechange = onStateChange;
    } catch (e) {}
  }

  function ensureAudioCtx() {
    try {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      if (!state.audioCtx || state.audioCtx.state === 'closed') {
        /* Adopt the early-preload context when there is one: it
         * already decoded (or is decoding) the sprites, and a
         * second context would waste the iOS context budget and
         * strand those buffers on a context nobody resumes. */
        var early = window.QuestClipPreload &&
          window.QuestClipPreload.context &&
          window.QuestClipPreload.context();
        state.audioCtx = (early && early.state !== 'closed')
          ? early : new Ctor();
      }
      watchAudioCtx(state.audioCtx);
      return state.audioCtx;
    } catch (e) { return null; }
  }

  function unlockAudio() {
    /* A context that was running can be interrupted later (iOS
     * route change, lock, call): the cached unlock must not be
     * trusted then, or every later fragment sees a non-running
     * context and the sequence goes silent. Re-resume. */
    if (state.audioCtx && state.audioCtx.state === 'running') state.unlockRefused = false;
    if (state.unlockPromise && state.audioCtx && state.audioCtx.state !== 'running' &&
        state.unlockSettled && !state.unlockRefused) {
      state.unlockPromise = null;
    }
    if (state.unlockPromise) return state.unlockPromise;
    if (state.unlockRefused) {
      updateSoundToggle(); paintStatus();
      return Promise.resolve(state.audioCtx);
    }
    state.unlockSettled = false;
    updateSoundToggle(); paintStatus();
    var attempt = (async function () {
      var ctx = ensureAudioCtx();
      if (!ctx) return null;
      if (ctx.state !== 'running') {
        try {
          await Promise.race([ctx.resume(), new Promise(function (res) { setTimeout(res, RESUME_WAIT_MS); })]);
        } catch (e) {}
      }
      return ctx;
    })().then(function (ctx) {
      if (state.unlockPromise !== attempt) return ctx; // superseded attempt
      state.unlockSettled = true;
      if (!ctx || ctx.state !== 'running') state.unlockRefused = true;
      else warmClips();
      updateSoundToggle(); paintStatus();
      return ctx;
    }, function () {
      if (state.unlockPromise === attempt) {
        state.unlockPromise = null; state.unlockSettled = true; state.unlockRefused = true;
        updateSoundToggle(); paintStatus();
      }
      return null;
    });
    state.unlockPromise = attempt;
    return state.unlockPromise;
  }

  function resetUnlock() { state.unlockRefused = false; state.unlockPromise = null; state.unlockSettled = false; }

  /* Fetch + decode do not need a running context (only playback
   * does), so warming never waits for the unlock: decoded and
   * playable are different states, and the earliest decode is
   * what makes the first tap sound warm. */
  function warmClips() { preloadClips(); }

  function waitFor(promise, ms) {
    return Promise.race([promise, new Promise(function (res) { setTimeout(function () { res(null); }, ms); })]);
  }

  function markProven() {
    state.audioProven = true; state.audioDegraded = false;
    state.audioDegradedShown = false; state.audioNeverStarted = false;
    updateSoundToggle();
    paintStatus();
  }

  function markDegraded() {
    state.audioDegradedShown = true;
    if (state.audioDegraded) { updateSoundToggle(); return; }
    state.audioDegraded = true;
    if (options.isSoundOn()) scheduleSpriteRetry();
    updateSoundToggle();
  }

  function stopSpeech() {
    fadeJingles();
    if (state.spriteRetryTimer) { clearTimeout(state.spriteRetryTimer); state.spriteRetryTimer = null; }
    state.speechToken++;
    cancelSpokenLine();
    state.clipSources.forEach(function (s) { try { s.stop(); } catch (e) {} });
    state.clipSources = [];
    if (state.cancelPlayback) state.cancelPlayback();
    clearEmphasis();
    updateSoundToggle(); paintStatus();
  }

  function spritesDecoded() {
    var files = window.CountingNumbers && CountingNumbers.files;
    return !!(files && state.clipBuffers['boy:' + files.boy] &&
      state.clipBuffers['girl:' + files.girl]);
  }

  function anyDecoded() {
    for (var k in state.clipBuffers) if (state.clipBuffers[k]) return true;
    return false;
  }

  function preloadClips() {
    if (typeof fetch !== 'function') return [];
    var ctx = ensureAudioCtx();
    if (!ctx || ctx.state === 'closed') return [];
    var loads = ['boy', 'girl'].map(function (kind) {
      return loadClip(ctx, kind, 'numbers');
    });
    ['boy', 'girl'].forEach(function (kind) {
      loadClip(ctx, kind, 'victory-got-it');
      loadClip(ctx, kind, 'victory-answer-is');
      /* Independent-answer feedback phrases, same canonical pair:
       * warmed with the victory clips so a first wrong try can
       * speak at once; a clip that has not landed is silence plus
       * the visible phrase, never a substitute voice. */
      loadClip(ctx, kind, 'try-again-two');
      loadClip(ctx, kind, 'try-again-one');
      loadClip(ctx, kind, 'look-again');
    });
    Promise.all(loads).then(function () {
      if (spritesDecoded()) {
        state.spritesReady = true; state.audioDegradedShown = false;
        state.loadFailed = false;
        state.spriteRetryDelay = 1000;
        if (state.spriteRetryTimer) { clearTimeout(state.spriteRetryTimer); state.spriteRetryTimer = null; }
        updateSoundToggle(); paintStatus();
      } else {
        state.loadFailed = true;
        if (options.isSoundOn()) scheduleSpriteRetry();
        updateSoundToggle();
      }
    });
    return loads;
  }

  function scheduleSpriteRetry() {
    if (state.spriteRetryTimer || spritesDecoded() || !options.isSoundOn()) return;
    state.spriteRetryTimer = setTimeout(function () {
      state.spriteRetryTimer = null;
      if (!options.isSoundOn() || spritesDecoded()) return;
      state.spriteRetryDelay = Math.min(state.spriteRetryDelay * 2, 15000);
      preloadClips();
    }, state.spriteRetryDelay);
  }

  function retrySpritesNow() {
    if (spritesDecoded() && !state.audioDegradedShown) return;
    if (state.spriteRetryTimer) { clearTimeout(state.spriteRetryTimer); state.spriteRetryTimer = null; }
    state.spriteRetryDelay = 1000;
    preloadClips();
  }

  function sliceNumberClip(ctx, kind, value) {
    var manifest = window.CountingNumbers;
    var entry = manifest && manifest[kind] && manifest[kind][value];
    var files = manifest && manifest.files;
    var sprite = files && files[kind] &&
      state.clipBuffers[kind + ':' + files[kind]];
    if (!entry || !sprite) return null;
    var key = kind + ':num-' + value;
    if (state.clipBuffers[key]) return state.clipBuffers[key];
    var rate = sprite.sampleRate;
    var start = Math.max(0, Math.floor(entry[0] * rate));
    var length = Math.min(sprite.length - start,
      Math.ceil(entry[1] * rate));
    if (length <= 0) return null;
    try {
      var slice = ctx.createBuffer(sprite.numberOfChannels, length, rate);
      for (var ch = 0; ch < sprite.numberOfChannels; ch++) {
        slice.copyToChannel(
          sprite.getChannelData(ch).subarray(start, start + length), ch);
      }
      state.clipBuffers[key] = slice;
      /* Slices duplicate sprite samples, so keep only a bounded
       * working set; an evicted number re-slices from the sprite
       * (which is never evicted) with identical samples. */
      sliceKeys.push(key);
      while (sliceKeys.length > MAX_SLICES) {
        delete state.clipBuffers[sliceKeys.shift()];
      }
      return slice;
    } catch (e) { return null; }
  }

  function loadNumberClip(ctx, kind, value) {
    var manifest = window.CountingNumbers;
    if (!manifest || !manifest[kind] || !manifest[kind][value]) {
      return Promise.resolve(null);
    }
    return loadClip(ctx, kind, 'numbers').then(function (sprite) {
      return sprite ? sliceNumberClip(ctx, kind, value) : null;
    }).catch(function () { return null; });
  }

  function softWait() {
    return new Promise(function (res) {
      var timer = setTimeout(function () { res(null); },
        LOAD_SOFT_TIMEOUT_MS);
      if (timer && timer.unref) timer.unref();
    });
  }

  function loadClip(ctx, kind, frag) {
    if (frag === 'numbers') {
      /* Content-hashed sprite filename from the manifest, so a
       * regenerated sprite never pairs stale bytes with new
       * offsets. */
      var files = window.CountingNumbers && CountingNumbers.files;
      if (files && files[kind]) frag = files[kind];
    }
    if (frag.indexOf('num-') === 0) {
      var cached = state.clipBuffers[kind + ':' + frag];
      if (cached) return Promise.resolve(cached);
      return loadNumberClip(ctx, kind, Number(frag.slice(4)));
    }
    var key = kind + ':' + frag;
    if (state.clipBuffers[key] === false &&
        Date.now() - (state.clipMissingAt[key] || 0) > MISSING_RETRY_MS) {
      delete state.clipBuffers[key]; delete state.clipMissingAt[key];
    }
    if (state.clipBuffers[key] !== undefined) return Promise.resolve(state.clipBuffers[key]);
    if (state.clipLoads[key]) {
      return Promise.race([state.clipLoads[key], softWait()]);
    }
    if (typeof fetch !== 'function') return Promise.resolve(null);
    /* The number sprites are content-hashed, so their bytes are
     * version-matched by name: force-cache reuses a cached copy
     * across reloads without a revalidation round-trip (and can
     * serve a cached reload offline). A cached error must never
     * latch, though — a non-OK force-cache result is retried once
     * with reload, which bypasses and replaces the cache entry.
     * Unhashed clips keep the default cache policy. */
    var hashed = frag.indexOf('numbers-') === 0;
    function fetchBuffer(cacheMode) {
      var init = cacheMode ? { cache: cacheMode } : undefined;
      return fetch('audio/' + kind + '/' + frag + '.mp3', init)
        .then(function (r) {
          if (!r.ok) {
            /* Only a genuine 404/410 is a missing asset. 5xx/429/
             * 403/version-skew responses are transient and retry. */
            var e = new Error('clip fetch ' + r.status + ' ' + key);
            e.missing = r.status === 404 || r.status === 410;
            e.status = r.status;
            throw e;
          }
          return r.arrayBuffer();
        });
    }
    function fetchCanonical() {
      if (!hashed) return fetchBuffer();
      return fetchBuffer('force-cache').catch(function (err) {
        if (err && err.missing) return fetchBuffer('reload');
        throw err;
      });
    }
    var early = window.QuestClipPreload &&
      window.QuestClipPreload.take(kind, frag);
    var acquired = early ? early.then(function (result) {
      if (result && result.decoded) return result.decoded;
      if (result && result.buffer) return ctx.decodeAudioData(result.buffer);
      if (result && result.missing) {
        /* The early fetch may have been served a cached error;
         * one reload-mode retry decides whether it is truly gone. */
        return fetchBuffer('reload').then(function (buf) {
          return ctx.decodeAudioData(buf);
        });
      }
      /* A transient early-fetch failure gets one direct retry here;
       * it is not cached as a missing clip. */
      return fetchCanonical().then(function (buf) {
        return ctx.decodeAudioData(buf);
      });
    }) : fetchCanonical().then(function (buf) {
      return ctx.decodeAudioData(buf);
    });
    /* A slow load is reported (so retry/status can move on) but
     * never discarded: on a slow connection a sprite can take far
     * longer than the soft timeout, and abandoning its decode
     * would restart the download forever. The in-flight entry
     * stays until the load actually settles, so retries share it
     * instead of duplicating the fetch. */
    var settled = acquired.then(function (decoded) {
      delete state.clipLoads[key];
      state.clipBuffers[key] = decoded;
      if (spritesDecoded()) {
        state.spritesReady = true; state.loadFailed = false; state.spriteMissing = false;
        state.audioDegradedShown = false;
        updateSoundToggle(); paintStatus();
      }
      return decoded;
    }, function (err) {
      delete state.clipLoads[key];
      // Only a real HTTP miss is cached as missing. A transient
      // network/decode failure clears the entry, so the next tap
      // retries instead of staying silent until refresh.
      if (err && err.missing && !hashed) {
        state.clipBuffers[key] = false; state.clipMissingAt[key] = Date.now();
      }
      if (err && err.missing && hashed) state.spriteMissing = true;
      return null;
    });
    state.clipLoads[key] = settled;
    return Promise.race([settled, softWait()]);
  }

  /* Synchronous buffer for a fragment, slicing numbers from a
   * decoded sprite; null when it is not already in hand. */
  function fragmentBuffer(kind, frag) {
    var ctx = state.audioCtx;
    if (!ctx) return null;
    return state.clipBuffers[kind + ':' + frag] ||
      (frag.indexOf('num-') === 0
        ? sliceNumberClip(ctx, kind, Number(frag.slice(4)))
        : null);
  }

  /* Bounded preflight for a multi-clip sentence (victory): all
   * clips must be in hand and the context actually running
   * within the grace, or none of them play — never an incomplete
   * or stale sentence, never a long wait. Loads continue in the
   * background either way. A prepared sentence is its own
   * sequence boundary, so a silent counting sequence before it
   * does not silence a ready victory. */
  function prepareFragments(pairs, graceMs) {
    if (!options.isSoundOn()) return Promise.resolve(false);
    var ctx = ensureAudioCtx();
    if (!ctx || ctx.state === 'closed') return Promise.resolve(false);
    var loads = pairs.map(function (pair) {
      return loadClip(ctx, pair[0], pair[1]);
    });
    loads.push(unlockAudio());
    return waitFor(Promise.all(loads), graceMs || START_BUDGET_MS)
      .then(function () {
        var ready = state.audioCtx && state.audioCtx.state === 'running' &&
          pairs.every(function (pair) {
            return !!fragmentBuffer(pair[0], pair[1]);
          });
        if (ready) state.sequencePolicy = null;
        return ready;
      });
  }

  /* ---------------- Place-value jingles ----------------
   * Nine short shared songs (not per-voice clips):
   *  - Ten in One (audio/ten-in-one-smooth.mp3) reinforces one
   *    genuine composition of ten ones landing exactly on a
   *    multiple of ten in Addition Solve;
   *  - Still Ten (audio/still-ten.mp3) reinforces one genuine
   *    decomposition of one ten into ten ones in Subtraction
   *    Solve;
   *  - Here to Stay (audio/here-to-stay.mp3) reinforces a
   *    subtraction move leaving only whole tens to subtract
   *    with unmatched ones remaining on the larger side;
   *  - Let's Find Out Why (audio/lets-find-out-why.mp3) is
   *    the start-of-exercise song: it plays once per exercise
   *    when a new Solve exercise begins, over the freshly
   *    presented board. The quest controllers own that
   *    trigger (startExerciseSong in the two Solve
   *    controllers); this transport owns only the playback
   *    discipline, exactly as for the move songs, with one
   *    difference: its interruption fade is longer — a tap
   *    that ends it peters out over FIND_OUT_WHY_FADE_SEC
   *    (quick, in a moment, but not a sudden cut);
   *  - Look Again (audio/look-again.mp3) is the celebration
   *    song: it plays once per exercise at the final
   *    celebration, after the victory narration and the
   *    celebration's own music, over the finished board and
   *    the celebration display. The celebration controller
   *    owns that trigger (see playCelebrationSong in
   *    quest-celebration.js); this transport owns only the
   *    playback discipline, exactly as for the move songs.
   *  - The inverse pair's four stage cues (audio/now-we-go-
   *    up.mp3, audio/now-we-go-down.mp3, audio/addition-
   *    goes-up.mp3, audio/subtraction-goes-down.mp3) belong
   *    to the inverse relationship exercises only — the one
   *    exercise type that has them. Each stage has two: its
   *    label ("Addition goes up" / "Subtraction goes down"),
   *    the stage's name-tag, attempted once when the stage
   *    is introduced (the start trigger in quest-song-
   *    dance.js sequences it ahead of the opening song), and
   *    its direction phrase ("Now we go up" / "Now we go
   *    down"), the cue for the stage's counting, attempted
   *    once at the stage's first counted move, ahead of that
   *    move — the counting itself is the ordinary counting,
   *    untouched. The stage-to-clip mapping is the declared
   *    table below (INVERSE_CUE_KEYS); the controllers name
   *    only (kind, operation) and never a clip. Eligibility
   *    is decided by the quest controllers and the song-
   *    dance trigger, exactly as for the other songs; the
   *    cues share every discipline below — own claim per
   *    song per exercise, live-opportunity starts, bounded
   *    deferral, and the shared fade/close/interrupt
   *    surfaces (fadeJingles, closeSongWindows,
   *    interruptSongWindows), so a committed answer closes
   *    their windows and a dialog visit merely interrupts
   *    them, like every other song.
   * Eligibility is decided by the quest controllers; this
   * transport owns only playback discipline, shared by all nine:
   *  - each song plays at most once per exercise, under its
   *    OWN claim (sessionStorage, scoped to the serving
   *    directory so /test/ and production never share a claim,
   *    and keyed to the exercise identity the controllers
   *    supply via setJingleExercise — the progression journey's
   *    active exercise id, minted once per exercise and
   *    persisted with the journey, so a reload or restore of
   *    the same exercise keeps its claim while the next
   *    exercise starts unclaimed; an in-realm memory mirror
   *    covers storage failure) — playing one song never
   *    consumes the other's slot, and with no exercise identity
   *    supplied the claim falls back to the serving directory
   *    alone (once per session at most, never more often);
   *  - a song starts only at a live opportunity: sound on and
   *    allowed, page visible, context running, and no speech
   *    or other tracked playback sounding (a playing jingle
   *    registers in clipSources, so the songs can never
   *    overlap each other either). It is never queued past its
   *    bounded window — an opportunity that never becomes
   *    suitable is skipped silently and that song's exercise
   *    slot stays unclaimed, so a later eligible move can
   *    still use it;
   *  - the slot is claimed only when playback actually starts;
   *  - a trigger that arrives while tracked speech/music is
   *    still sounding, or while the context is merely
   *    suspended/interrupted, is not dropped: the attempt
   *    stays live for a short bounded window (opened when the
   *    buffer is decoded, so load time never consumes it),
   *    kicks one bounded context resume, and starts when the
   *    sound drains / the context returns, re-validating
   *    throughout (see play());
   *  - continuation, new narration, mute, navigation and page
   *    hiding fade the songs out promptly (stopSpeech,
   *    beginMove and playFragment all fade them), and a
   *    handle's cancel() silences its song outright (a pending
   *    attempt is aborted, a sounding song faded fast). */
  /* Song urls and claim keys derive from the single
   * enumeration in quest-songs.js — never restated here. The
   * exported *_URL names below keep their historical values
   * because they are built from the table's entries. */
  var QuestSongs = window.QuestSongs || [];
  function songEntry(key) {
    for (var i = 0; i < QuestSongs.length; i++) {
      if (QuestSongs[i].key === key) return QuestSongs[i];
    }
    return { url: '', claim: '' };
  }
  var TEN_IN_ONE_URL = songEntry('ten-in-one').url;
  var TEN_IN_ONE_SESSION_KEY = songEntry('ten-in-one').claim;
  var STILL_TEN_URL = songEntry('still-ten').url;
  var STILL_TEN_SESSION_KEY = songEntry('still-ten').claim;
  var HERE_TO_STAY_URL = songEntry('here-to-stay').url;
  var HERE_TO_STAY_SESSION_KEY = songEntry('here-to-stay').claim;
  var FIND_OUT_WHY_URL = songEntry('find-out-why').url;
  var FIND_OUT_WHY_SESSION_KEY = songEntry('find-out-why').claim;
  /* The start song's tap-to-end fade, in seconds: quick, in
   * a moment, but not a sudden cut. The move songs fade in
   * 0.15s (cancel 0.06s); this song's fade() and cancel()
   * both use this longer fade (see createJingle's opts). */
  var FIND_OUT_WHY_FADE_SEC = 0.4;
  var LOOK_AGAIN_URL = songEntry('look-again').url;
  var LOOK_AGAIN_SESSION_KEY = songEntry('look-again').claim;
  /* Bounded deferral for a trigger that lands while this move's
   * own counting tail is still sounding (see createJingle.play). */
  var JINGLE_DEFER_MS = 2500;
  var JINGLE_POLL_MS = 100;

  function jingleScope() {
    try {
      var p = (window.location && window.location.pathname) || '';
      return p.slice(0, p.lastIndexOf('/') + 1);
    } catch (e) { return ''; }
  }
  function speechBusy() {
    return !!state.cancelPlayback || state.clipSources.length > 0;
  }

  /* opts may carry { fadeSec, cancelSec }: how long a
   * sounding song takes to peter out when interrupted via
   * the handle's fade() / cancel(). The move songs use the
   * defaults (0.15s / 0.06s); the start-of-exercise song
   * passes its longer tap-to-end fade for both. A pending
   * (not yet sounding) attempt is always aborted outright,
   * whatever the durations. */
  function createJingle(url, sessionKey, fetchName, transportOpts) {
    var fadeSec = transportOpts && transportOpts.fadeSec
      ? transportOpts.fadeSec : 0.15;
    var cancelSec = transportOpts && transportOpts.cancelSec
      ? transportOpts.cancelSec : 0.06;
    /* The start-of-exercise song passes closeOnFade: for it,
     * ANY supersession (a tap, a move beginning, narration,
     * mute, page hide — every path that reaches this jingle's
     * surface fade) closes its window for the exercise, not
     * merely aborts the attempt of the moment. An aborted
     * pending attempt otherwise leaves the slot unclaimed, and
     * a later re-trigger in the same exercise could then start
     * the song after counting had begun (device, 2026-12-24:
     * the opening song heard sounding over counting after a
     * tap). The move songs do NOT pass it: their routine fades
     * leave the slot unclaimed so a later eligible move can
     * still sing; their window closes only through close()
     * (answer entry — see closeSongWindows). */
    var closeOnFade = !!(transportOpts && transportOpts.closeOnFade);
    var exerciseId = null;  // current exercise scope, or null
    var memoryClaims = {};  // claimKey -> true (storage mirror)
    var buffer = undefined; // undefined: not loaded; null: failed
    var load = null;
    var current = null;     // in-flight or playing handle
    var attemptSeq = 0;

    /* The claim key for the exercise in scope: the song's own
     * key, the serving directory, and — when the controllers
     * have supplied one — the exercise identity. A restored
     * presentation of the same exercise supplies the same id,
     * so its claim survives a reload; a new exercise supplies
     * a new id and starts unclaimed. No identity supplied:
     * the directory alone, the original session-wide claim. */
    function claimKey() {
      return sessionKey + jingleScope() +
        (exerciseId ? '#' + exerciseId : '');
    }
    function scopeExercise(id) {
      exerciseId = (id === null || id === undefined || id === '')
        ? null : String(id);
    }
    function played() {
      var key = claimKey();
      if (memoryClaims[key]) return true;
      try {
        if (window.sessionStorage &&
            window.sessionStorage.getItem(key) === '1') {
          memoryClaims[key] = true;
          return true;
        }
      } catch (e) {}
      return false;
    }
    function markPlayed(key) {
      key = key || claimKey();
      memoryClaims[key] = true;
      try {
        if (window.sessionStorage) {
          window.sessionStorage.setItem(key, '1');
        }
      } catch (e) {}
    }
    /* Forget this song's claim for the exercise in scope —
     * both the storage record and the in-realm mirror. The
     * opening song exposes this (resetFindOutWhyClaim) and
     * the inverse stage label exposes it too
     * (resetInverseCue): an exercise restored untouched is
     * initial-state again, so its claim — including a
     * tap-closed window — resets and the song may play on
     * the return presentation. The move songs and Look Again
     * keep their claims across restores, as before. */
    function unclaim() {
      var key = claimKey();
      delete memoryClaims[key];
      try {
        if (window.sessionStorage) {
          window.sessionStorage.removeItem(key);
        }
      } catch (e) {}
    }
    /* This song's file stem ('audio/<stem>.mp3'), the key the
     * early preload script acquired it under (takeSong). */
    var songStem = url.indexOf('audio/') === 0 && url.slice(-4) === '.mp3'
      ? url.slice('audio/'.length, url.length - '.mp3'.length) : null;
    function fetchSongBuffer() {
      /* Songs are fetched with force-cache, never a plain
       * fetch: the preload script and the game-list warmer may
       * already have put the bytes in the HTTP cache (a plain
       * fetch revalidated them under max-age=0 on every page).
       * The names carry no content hash, so a same-name song
       * replacement needs its name bumped — see the discipline
       * note in quest-clip-preload.js. */
      return fetch(url, { cache: 'force-cache' }).then(function (r) {
        if (!r.ok) throw new Error(fetchName + ' fetch ' + r.status);
        return r.arrayBuffer();
      });
    }
    function loadBuffer(ctx) {
      if (buffer) return Promise.resolve(buffer);
      if (load) return load;
      if (!ctx || typeof ctx.decodeAudioData !== 'function') {
        return Promise.resolve(null);
      }
      var takeSong = songStem && window.QuestClipPreload &&
        window.QuestClipPreload.takeSong;
      if (typeof fetch !== 'function' && !takeSong) {
        return Promise.resolve(null);
      }
      /* Adoption first, exactly as the counting sprites are
       * adopted in loadClip: the preload script fetched AND
       * decoded this song before the game scripts ran, on the
       * context ensureAudioCtx adopts, so a fresh page no
       * longer races a cold fetch+decode at the first trigger.
       * A decoded buffer is used as-is; handed-over bytes are
       * decoded here; an error/missing report (or no preload
       * at all) falls back to the force-cache fetch — a cached
       * error never latches, because the fallback result is
       * what decides, and a failure still returns null below. */
      var acquired;
      var early = null;
      try { early = takeSong ? window.QuestClipPreload.takeSong(songStem) : null; }
      catch (e) { early = null; }
      if (early) {
        acquired = early.then(function (result) {
          if (result && result.decoded) return result.decoded;
          if (result && result.buffer) return ctx.decodeAudioData(result.buffer);
          return fetchSongBuffer().then(function (buf) {
            return ctx.decodeAudioData(buf);
          });
        }, function () {
          return fetchSongBuffer().then(function (buf) {
            return ctx.decodeAudioData(buf);
          });
        });
      } else if (typeof fetch === 'function') {
        acquired = fetchSongBuffer().then(function (buf) {
          return ctx.decodeAudioData(buf);
        });
      } else {
        return Promise.resolve(null);
      }
      var thisLoad = acquired.then(function (decoded) {
          if (load === thisLoad) { buffer = decoded; load = null; }
          return decoded;
        }, function () {
          /* A failed load never latches and never claims the
           * exercise slot: a later eligible move may retry. */
          if (load === thisLoad) { buffer = null; load = null; }
          return null;
        });
      load = thisLoad;
      return thisLoad;
    }
    /* Warm the song's bytes during an eligible move's counting,
     * so the trigger at counting-finish can start without a
     * wait. Warming never claims the exercise slot and never
     * plays. */
    function warm() {
      if (played() || buffer) return;
      var ctx = ensureAudioCtx();
      if (ctx && ctx.state !== 'closed') loadBuffer(ctx);
    }
    function fadeCurrent() {
      if (!current) return;
      /* A closeOnFade song's window closes with the fade: claim
       * the in-flight attempt's exercise slot before fading, so
       * a pending attempt ended here can never be re-triggered
       * later in the same exercise. (A sounding song claimed
       * its slot at its start; this is the pending case.) */
      if (closeOnFade) markPlayed(current.claimKey);
      current.fade();
    }
    /* Close this song's window for the exercise in scope
     * (Matt, 2026-12-24: clicking to solve independently closes
     * the window for ALL songs): fade/abort any attempt of the
     * moment AND claim the exercise slot, so no later trigger
     * in this exercise can start the song — whether it was
     * sounding, still pending/loading/deferred, or not yet
     * attempted. A new exercise (a new scope id) starts with
     * its window open again. */
    function close() {
      markPlayed(current ? current.claimKey : claimKey());
      if (current) current.fade();
    }
    /* Dialog interruption (Matt, 2026-12-24): cancel ONLY the
     * instance of the moment — a sounding attempt fades, a
     * pending one aborts — and never claim the exercise slot
     * for a song that has not started. A song that already
     * started claimed its slot at its start, by playing; a
     * song that never started stays eligible, so when the
     * dialog closes without a committed answer a later trigger
     * in the same exercise can still sing it. Distinct from
     * fadeCurrent: for the closeOnFade opening song even a
     * surface fade claims a pending attempt — that is the
     * tap/supersession semantics, not a dialog visit's. */
    function interrupt() {
      if (current) current.fade();
    }
    function playing() { return !!current; }
    /* Actually sounding: a source has started. Distinct from
     * playing(), which is already true while an attempt is
     * still pending (loading, deferred on a draining tail, or
     * waiting for a suspended context to resume) — the
     * controllers' sound-toggle exemption turns on exactly
     * this distinction (see findOutWhySounding). */
    function sounding() { return !!(current && current.started); }

    /* Attempt playback now. Returns a handle { promise, started,
     * durationMs, cancel, fade } or null when this is not a
     * suitable opportunity at all (already played in this
     * exercise, muted or disallowed, page hidden, no context or
     * a closed one, or an attempt already in flight). The
     * handle's promise resolves true only if the song actually
     * started.
     *
     * One bounded exception to "never queued": the trigger
     * instant is defined as the moment counting finishes, which
     * inherently races the tail of the counting audio pipeline —
     * a tracked counting clip can still be sounding (or the
     * song's decode still be landing) at that exact instant, and
     * dropping the trigger there would silently lose the move's
     * only reinforcement. So when the ONLY blocker is tracked
     * speech/music still sounding, the attempt stays live for up
     * to JINGLE_DEFER_MS, re-validating continuously, and starts
     * the moment the sound drains. The window starts when the
     * song's buffer is actually decoded and ready — a cold
     * first-exercise fetch/decode no longer consumes it (that
     * race silently lost Look Again on a session's first
     * celebration while the counting voices, warmed from the
     * page's preload gate, were already decoded).
     *
     * A merely suspended/interrupted context is the same kind
     * of transient blocker, not a refusal: iOS suspends contexts
     * on route changes and interruptions, and the counting
     * voices recover from exactly that (the speaker tap's
     * hurry/retry is a manual reset + resume). The attempt
     * therefore kicks ONE bounded resume through the shared
     * unlock machinery and stays live within the same window;
     * if the context never comes back it aborts silently —
     * slot unclaimed — exactly as a never-draining tail does.
     * It aborts silently — slot unclaimed — if a new speech
     * token/narration begins (every such path fades the jingles,
     * which cancels a pending attempt), sound turns off or is
     * disallowed, the page hides, the context closes, another
     * move begins, or the window lapses: stale reinforcement is
     * still never queued, and interaction never waits on any
     * of this. */
    function play() {
      if (played() || current) return null;
      if (!options.isSoundOn()) return null;
      if (options.isSoundAllowed && !options.isSoundAllowed()) return null;
      if (window.document && window.document.hidden) return null;
      var ctx = ensureAudioCtx();
      if (!ctx || ctx.state === 'closed') return null;
      /* The claim belongs to the exercise in scope at the
       * trigger: capture its key now, so the start (possibly
       * deferred) always claims for this exercise even if the
       * scope is re-pointed before the song lands. */
      var attemptKey = claimKey();
      var speechTokenAtCall = state.speechToken;
      var src = null, gainNode = null, settled = false;
      var bufferReady = null;
      var deferTimer = null;
      /* The defer window opens only once the buffer is decoded
       * and ready (set in the load callback below): fetch/decode
       * time never consumes the speech-drain / resume window. */
      var deadline = null;
      var resumeKicked = false;
      var resolveAttempt = null;
      var handle = {
        started: false, durationMs: 0, promise: null, claimKey: attemptKey,
        cancel: function () { fade(cancelSec); },
        fade: function () { fade(fadeSec); }
      };
      handle.promise = new Promise(function (res) { resolveAttempt = res; });
      function clearDefer() {
        if (deferTimer) { clearTimeout(deferTimer); deferTimer = null; }
      }
      function release() {
        if (src) {
          state.clipSources = state.clipSources.filter(function (x) { return x !== src; });
        }
        if (current === handle) current = null;
      }
      /* Silent abort of a not-yet-started attempt: nothing
       * sounds, the exercise slot stays unclaimed, and a later
       * eligible move can still use it. */
      function abort() {
        if (settled) { release(); return; }
        settled = true;
        clearDefer();
        release();
        resolveAttempt(false);
      }
      function fade(fadeSeconds) {
        if (!src) { abort(); return; } // pending attempt: cancel outright
        if (settled) { release(); return; }
        settled = true;
        clearDefer();
        try {
          var now = ctx.currentTime;
          if (gainNode && gainNode.gain) {
            try {
              gainNode.gain.cancelScheduledValues(now);
              gainNode.gain.setValueAtTime(
                Math.max(0.0001, gainNode.gain.value || 1), now);
              gainNode.gain.exponentialRampToValueAtTime(0.0001, now + fadeSeconds);
            } catch (e) {}
          }
          src.stop(now + fadeSeconds + 0.05);
        } catch (e) {
          try { src.stop(); } catch (e2) {}
        }
        release();
      }
      /* Hard blockers abort at once; a non-running context is
       * NOT one of them (see the play() note): it defers below. */
      function conditionsBroken() {
        return state.speechToken !== speechTokenAtCall ||
          !options.isSoundOn() ||
          (options.isSoundAllowed && !options.isSoundAllowed()) ||
          (window.document && window.document.hidden) ||
          !state.audioCtx || state.audioCtx.state === 'closed';
      }
      function schedulePoll() {
        clearDefer();
        deferTimer = setTimeout(function () {
          deferTimer = null;
          tryStart();
        }, JINGLE_POLL_MS);
      }
      /* One bounded resume attempt per play() attempt, through
       * the shared unlock machinery (the same reset + resume the
       * sound toggle's hurry/retry tap performs manually). */
      function kickResume() {
        if (resumeKicked) return;
        resumeKicked = true;
        try {
          resetUnlock();
          var p = unlockAudio();
          if (p && p.then) p.then(function () {
            if (!settled) tryStart();
          }, function () {});
        } catch (e) {}
      }
      function tryStart() {
        if (settled) return;
        if (conditionsBroken()) { abort(); return; }
        if (!state.audioCtx || state.audioCtx.state !== 'running') {
          /* Suspended/interrupted context: kick the bounded
           * resume and stay live within the window; abort
           * unclaimed if it never comes back. */
          kickResume();
          if (deadline !== null && Date.now() >= deadline) { abort(); return; }
          schedulePoll();
          return;
        }
        if (speechBusy()) {
          /* The tail of this move's own counting (or another
           * tracked sound) is still draining: stay live within
           * the bounded window, then start the moment it ends. */
          if (Date.now() >= deadline) { abort(); return; }
          schedulePoll();
          return;
        }
        if (Date.now() > deadline) { abort(); return; }
        try {
          src = ctx.createBufferSource();
          src.buffer = bufferReady;
          if (ctx.createGain) {
            gainNode = ctx.createGain();
            if (gainNode.gain) gainNode.gain.value = 1;
            src.connect(gainNode);
            gainNode.connect(ctx.destination);
          } else {
            src.connect(ctx.destination);
          }
          handle.started = true;
          handle.durationMs = Math.round((bufferReady.duration || 0) * 1000);
          markPlayed(attemptKey);
          markProven();
          src.onended = function () { settled = true; clearDefer(); release(); };
          state.clipSources.push(src);
          src.start();
          resolveAttempt(true);
        } catch (e) {
          src = null;
          abort();
        }
      }
      current = handle;
      loadBuffer(ctx).then(function (decoded) {
        if (!decoded) { abort(); return; }
        bufferReady = decoded;
        /* The bounded defer window starts now — when the song
         * can actually start — not at the trigger instant, so a
         * cold fetch/decode cannot consume it. */
        deadline = Date.now() + JINGLE_DEFER_MS;
        tryStart();
      });
      return handle;
    }
    return { play: play, warm: warm, fade: fadeCurrent, close: close,
      interrupt: interrupt,
      played: played, playing: playing, sounding: sounding,
      scopeExercise: scopeExercise, unclaim: unclaim };
  }

  var tenInOneJingle = createJingle(TEN_IN_ONE_URL, TEN_IN_ONE_SESSION_KEY, 'ten-in-one');
  var stillTenJingle = createJingle(STILL_TEN_URL, STILL_TEN_SESSION_KEY, 'still-ten');
  var hereToStayJingle = createJingle(HERE_TO_STAY_URL, HERE_TO_STAY_SESSION_KEY, 'here-to-stay');
  var findOutWhyJingle = createJingle(FIND_OUT_WHY_URL, FIND_OUT_WHY_SESSION_KEY,
    'find-out-why', { fadeSec: FIND_OUT_WHY_FADE_SEC, cancelSec: FIND_OUT_WHY_FADE_SEC,
      closeOnFade: true });
  var lookAgainJingle = createJingle(LOOK_AGAIN_URL, LOOK_AGAIN_SESSION_KEY, 'look-again');

  /* The inverse pair's stage cues: the one declared mapping
   * from an inverse stage (its operation) to its two songs —
   * the direction phrase that cues the stage's counting and
   * the label that names the stage at its introduction. The
   * instances are ordinary createJingle songs built from the
   * quest-songs.js table like the five above; only this
   * mapping is inverse-specific, and it is data, not a second
   * playback path. An unknown (kind, operation) pair resolves
   * to no jingle, and every surface below then no-ops. The
   * operation keys are the journey's own vocabulary — the
   * subtraction stage's exercise operation is 'cancellation',
   * the operation name the controllers and the progression
   * use everywhere (the CountingPlan 'subtraction' literal is
   * a different, plan-level vocabulary and never reaches
   * here). */
  var INVERSE_CUE_KEYS = {
    addition: { phrase: 'now-we-go-up', label: 'addition-goes-up' },
    cancellation: { phrase: 'now-we-go-down', label: 'subtraction-goes-down' }
  };
  var inverseCueJingles = {};
  Object.keys(INVERSE_CUE_KEYS).forEach(function (operation) {
    Object.keys(INVERSE_CUE_KEYS[operation]).forEach(function (kind) {
      var key = INVERSE_CUE_KEYS[operation][kind];
      var entry = songEntry(key);
      inverseCueJingles[kind + ':' + operation] =
        createJingle(entry.url, entry.claim, key);
    });
  });
  function inverseCue(kind, operation) {
    return inverseCueJingles[kind + ':' + operation] || null;
  }
  function eachInverseCue(fn) {
    Object.keys(inverseCueJingles).forEach(function (slot) {
      fn(inverseCueJingles[slot]);
    });
  }
  function playInverseCue(kind, operation) {
    var jingle = inverseCue(kind, operation);
    return jingle ? jingle.play() : null;
  }
  function warmInverseCue(kind, operation) {
    var jingle = inverseCue(kind, operation);
    if (jingle) jingle.warm();
  }
  function inverseCuePlayed(kind, operation) {
    var jingle = inverseCue(kind, operation);
    return jingle ? jingle.played() : false;
  }
  function inverseCuePlaying(kind, operation) {
    var jingle = inverseCue(kind, operation);
    return jingle ? jingle.playing() : false;
  }
  /* Untouched-restore reset for the stage label only, the
   * opening song's reset discipline applied to the stage's
   * introduction: a stage restored exactly as it began is
   * introduced again, so its label's claim — including a
   * window a tap closed — resets. The direction phrase needs
   * no reset: an untouched stage has made no counted move, so
   * its claim was never made. */
  function resetInverseCue(kind, operation) {
    var jingle = inverseCue(kind, operation);
    if (jingle) jingle.unclaim();
  }
  function fadeInverseCues() {
    eachInverseCue(function (jingle) { jingle.fade(); });
  }
  function closeInverseCues() {
    eachInverseCue(function (jingle) { jingle.close(); });
  }
  function interruptInverseCues() {
    eachInverseCue(function (jingle) { jingle.interrupt(); });
  }

  /* Point all nine jingles at the exercise now being played. The
   * controllers call this on every committed-move computation
   * with the journey's active exercise id (see the claim-key
   * note in createJingle): the first eligible move of each
   * exercise may play each move song once, each exercise's
   * beginning may play the start song once, the celebration of
   * each exercise may play Look Again once, an inverse stage's
   * introduction and first counted move may play its label and
   * phrase once each, and a restored exercise keeps the claims
   * it already made. */
  function setJingleExercise(id) {
    tenInOneJingle.scopeExercise(id);
    stillTenJingle.scopeExercise(id);
    hereToStayJingle.scopeExercise(id);
    findOutWhyJingle.scopeExercise(id);
    lookAgainJingle.scopeExercise(id);
    eachInverseCue(function (jingle) { jingle.scopeExercise(id); });
  }

  function playTenInOne() { return tenInOneJingle.play(); }
  function warmTenInOne() { tenInOneJingle.warm(); }
  function fadeTenInOne() { tenInOneJingle.fade(); }
  function tenInOnePlayed() { return tenInOneJingle.played(); }
  function tenInOnePlaying() { return tenInOneJingle.playing(); }
  function playStillTen() { return stillTenJingle.play(); }
  function warmStillTen() { stillTenJingle.warm(); }
  function fadeStillTen() { stillTenJingle.fade(); }
  function stillTenPlayed() { return stillTenJingle.played(); }
  function stillTenPlaying() { return stillTenJingle.playing(); }
  function playHereToStay() { return hereToStayJingle.play(); }
  function warmHereToStay() { hereToStayJingle.warm(); }
  function fadeHereToStay() { hereToStayJingle.fade(); }
  function hereToStayPlayed() { return hereToStayJingle.played(); }
  function hereToStayPlaying() { return hereToStayJingle.playing(); }
  function playFindOutWhy() { return findOutWhyJingle.play(); }
  /* Untouched-restore reset for the opening song only (Matt,
   * 2026-12-24): the controllers call this when a restored
   * exercise has zero moves and no answer entered — that
   * exercise is in its initial state, so its once-per-exercise
   * claim (including a window a tap closed) resets and the
   * song plays on the return as if the exercise were new.
   * Mid-exercise restores never call it and stay silent. */
  function resetFindOutWhyClaim() { findOutWhyJingle.unclaim(); }
  function warmFindOutWhy() { findOutWhyJingle.warm(); }
  function fadeFindOutWhy() { findOutWhyJingle.fade(); }
  function closeTenInOne() { tenInOneJingle.close(); }
  function closeStillTen() { stillTenJingle.close(); }
  function closeHereToStay() { hereToStayJingle.close(); }
  function closeFindOutWhy() { findOutWhyJingle.close(); }
  /* A committed answer closes every song window for the
   * exercise: the opening song, all three move jingles and
   * the inverse stage cues. A sounding song fades, a pending
   * one is aborted, and each song's once-per-exercise slot is
   * claimed, so none of them can start over answer entry,
   * counting or narration later in the exercise. (For an
   * inverse stage this means a stage solved from the keypad
   * before any counted move never sings its phrase: the cue
   * belongs to counted movement, and the commitment closed
   * its window like every other song's.) Look Again is not
   * a move/opening song — its celebration lifecycle is
   * untouched. The claim lands
   * at the commitment itself (quest-keypad's keypadPress
   * 'ok'), NOT at the keypad opening: since the dialog rule
   * below, opening the keypad is only an interruption, so a
   * visit that ends without a committed answer consumes no
   * song, while a committed answer's flow is exactly what
   * answer entry always was. */
  function closeSongWindows() {
    closeFindOutWhy(); closeTenInOne(); closeStillTen(); closeHereToStay();
    closeInverseCues();
  }
  /* Dialog interruption (Matt, 2026-12-24): a dialog visit —
   * the keypad opened and closed without a committed answer,
   * Parental settings, Privacy — is a temporary interruption,
   * not a claim on the exercise's songs. Opening such a dialog
   * cancels ONLY the specific jingle instance already sounding
   * or pending from the move just made; every unplayed jingle
   * keeps its once-per-exercise slot, so it re-arms on dialog
   * exit and a later eligible trigger in the same exercise can
   * still sing it. A dialog visit must never silently consume
   * or permanently cancel an unplayed jingle. */
  function interruptSongWindows() {
    findOutWhyJingle.interrupt(); tenInOneJingle.interrupt();
    stillTenJingle.interrupt(); hereToStayJingle.interrupt();
    interruptInverseCues();
  }
  function findOutWhyPlayed() { return findOutWhyJingle.played(); }
  function findOutWhyPlaying() { return findOutWhyJingle.playing(); }
  function findOutWhySounding() { return findOutWhyJingle.sounding(); }
  function playLookAgain() { return lookAgainJingle.play(); }
  function warmLookAgain() { lookAgainJingle.warm(); }
  function fadeLookAgain() { lookAgainJingle.fade(); }
  function lookAgainPlayed() { return lookAgainJingle.played(); }
  function lookAgainPlaying() { return lookAgainJingle.playing(); }
  /* Continuation, new narration, mute, navigation and page
   * hiding interrupt whichever jingle is sounding. */
  function fadeJingles() { fadeTenInOne(); fadeStillTen(); fadeHereToStay(); fadeLookAgain(); fadeFindOutWhy(); fadeInverseCues(); }

  /* One fragment. Resolves {started, failed} — failed means the
   * caller must silence the rest of its sequence, except when
   * retryNextPair is also true: then only the current pair is
   * skipped and the caller may try again at the next pair.
   * Counting fragments (num-* without noSpeechFallback) follow
   * the canonical-or-silent sequence policy: the first one decides,
   * after the bounded acquire grace, whether both recorded
   * voices are decoded and playable; if not, the sequence is
   * silent and later fragments fail at once even if the
   * recordings land mid-sequence. The one exception is a warm
   * context interruption: both sprites already decoded, but the
   * context is not running — that pair is skipped and canonical
   * playback can resume at the next pair boundary. Sentence
   * fragments (victory, noSpeechFallback) are preflighted
   * all-or-none by prepareFragments and simply play their
   * recording or fail. Background fetch/decode/retry carry on
   * regardless, and a late success can never sound because
   * finish() is terminal. */
  function playFragment(p, frag, token) {
    if (!options.isSoundOn() || token !== state.speechToken) {
      return Promise.resolve({ started: false, failed: true, cancelled: true, retryNextPair: false });
    }
    /* New narration supersedes the jingles: fade them out
     * promptly rather than ever overlapping speech. */
    fadeJingles();
    var counting = frag.indexOf('num-') === 0 && !p.noSpeechFallback;
    if (counting && state.sequencePolicy === 'silent') {
      return Promise.resolve({ started: false, failed: true, retryNextPair: false });
    }
    return new Promise(function (resolve) {
      var finished = false, started = false, src = null;
      var watchdog = null, retryNextPair = false;
      var deadline = Date.now() + START_BUDGET_MS;
      function remaining() { return Math.max(0, deadline - Date.now()); }
      function finish(failed, abort) {
        if (finished) return;
        finished = true;
        if (watchdog) clearTimeout(watchdog);
        if (abort && src) { try { src.stop(); } catch (e) {} }
        if (src) {
          try { src.disconnect(); } catch (e) {}
          state.clipSources = state.clipSources.filter(function (x) { return x !== src; });
        }
        if (state.cancelPlayback === cancelThis) state.cancelPlayback = null;
        clearEmphasis();
        resolve({ started: started, failed: !!failed,
          retryNextPair: retryNextPair });
      }
      function cancelThis() { finish(true, true); }
      state.cancelPlayback = cancelThis;
      /* Not playable in time. Lock a counting sequence silent,
       * keep recovery running in the background, and report
       * honestly: still-loading is a loading state (tap to
       * hurry), while a failed load, a refused unlock, or no
       * audio capability at all is unavailable (tap to retry). */
      function failToStart(resumePending) {
        if (resumePending) {
          /* Warm voices, cold context only: skip this pair. The
           * sequence is not failed yet and the button truthfully
           * reads loading while the next pair retries the resume. */
          retryNextPair = true;
          if (counting) {
            state.sequencePolicy = 'resume-pending';
            state.sequenceSkipped = true;
          }
          updateSoundToggle(); paintStatus();
          finish(true, false);
          return;
        }
        if (counting) state.sequencePolicy = 'silent';
        state.sequenceClipFailed = true;
        state.sequenceSpeechFailed = true;
        if (options.isSoundOn()) scheduleSpriteRetry();
        var ctx = state.audioCtx;
        var incapable = !(window.AudioContext || window.webkitAudioContext) ||
          typeof fetch !== 'function' || !ctx || ctx.state === 'closed';
        if (incapable || state.loadFailed) {
          state.audioNeverStarted = true;
          markDegraded();
        } else {
          updateSoundToggle(); paintStatus();
        }
        finish(true, true);
      }
      function markStarted(expectedMs) {
        if (started || finished) return;
        started = true;
        if (counting) state.sequenceVoiced = true;
        /* Completion bound from the clip's real duration plus a
         * margin: healthy long words finish naturally, a hung
         * source is actually stopped instead of holding the game,
         * and the rest of its sequence goes silent. */
        watchdog = setTimeout(function () {
          if (counting) state.sequencePolicy = 'silent';
          state.sequenceSpeechFailed = true;
          markDegraded();
          finish(true, true);
        }, Math.max(300, expectedMs || 0) + WATCHDOG_MARGIN_MS);
        markProven();
        if (p.onStart) { try { p.onStart(); } catch (e) {} }
      }
      function playBuffer(ctx, buffer) {
        try {
          src = ctx.createBufferSource(); src.buffer = buffer;
          /* Established warm sound, unchanged: the presentation
           * contour detune (capped ±210 cents) and side pan the
           * caller passes, or the legacy side defaults. */
          var detuneCents = typeof p.detuneCents === 'number'
            ? p.detuneCents : (p.countSide === 'left' ? 70 : -50);
          try { if (src.detune) src.detune.value = detuneCents; } catch (e) {}
          var out = ctx.destination;
          try {
            if (ctx.createStereoPanner) {
              var panner = ctx.createStereoPanner();
              panner.pan.value = typeof p.pan === 'number' ? p.pan
                : (p.countSide === 'left' ? -0.4 : 0.4);
              panner.connect(ctx.destination);
              out = panner;
            }
          } catch (e) {}
          if (p.gain && ctx.createGain) {
            var gainNode = ctx.createGain(); gainNode.gain.value = p.gain;
            src.connect(gainNode); gainNode.connect(out);
          } else src.connect(out);
          state.clipSources.push(src);
          src.onended = function () { finish(false, false); };
          src.start();
          var rate = Math.pow(2, detuneCents / 1200);
          markStarted((buffer.duration || 0) * 1000 / rate);
          emphasize(p, frag);
        } catch (e) {
          if (counting) state.sequencePolicy = 'silent';
          state.sequenceSpeechFailed = true;
          finish(true, true);
        }
      }
      (async function () {
        /* Kick unlock + load off in the background, then wait
         * only the small acquire grace for them. A counting
         * decision needs BOTH voices, so both sprites are
         * acquired even when this fragment needs only one. */
        var ctx = ensureAudioCtx();
        /* A new pair gets one fresh resume attempt: a refusal
         * latched by an earlier pair must not pre-decide this one.
         * (The presentation only calls again at a pair boundary
         * after a skip, so this cannot become a per-word storm.) */
        if (counting && state.sequencePolicy === 'resume-pending' &&
            state.unlockRefused) resetUnlock();
        var loads = [];
        if (ctx && ctx.state !== 'closed') {
          if (counting && (state.sequencePolicy === null ||
              state.sequencePolicy === 'resume-pending')) {
            loads.push(loadClip(ctx, 'boy', 'numbers'));
            loads.push(loadClip(ctx, 'girl', 'numbers'));
          } else {
            loads.push(loadClip(ctx, p.kind, frag));
          }
        }
        loads.push(unlockAudio());
        await waitFor(Promise.all(loads),
          Math.min(ACQUIRE_GRACE_MS, remaining()));
        if (finished || !options.isSoundOn() || token !== state.speechToken) {
          finish(true, true); return;
        }
        ctx = state.audioCtx;
        var playable = !!(ctx && ctx.state === 'running');
        var buffer = fragmentBuffer(p.kind, frag);
        var decoded = spritesDecoded();
        var warmContextPending = !!(counting && decoded && buffer && ctx &&
          ctx.state !== 'running' && ctx.state !== 'closed');
        if (counting && state.sequencePolicy === null) {
          state.sequencePolicy = (playable && buffer && decoded)
            ? 'canonical' : (warmContextPending ? 'resume-pending' : 'silent');
        } else if (counting && warmContextPending) {
          state.sequencePolicy = 'resume-pending';
        } else if (counting && playable && buffer && decoded) {
          state.sequencePolicy = 'canonical';
        }
        if (buffer && playable &&
            (!counting || state.sequencePolicy === 'canonical')) {
          playBuffer(ctx, buffer);
          return;
        }
        failToStart(warmContextPending ||
          (!counting && !!buffer && !!ctx &&
            ctx.state !== 'running' && ctx.state !== 'closed' &&
            !state.loadFailed && !state.spriteMissing));
      })();
    });
  }

  /* Sequence boundary: the next counting sequence re-decides
   * canonical-or-silent from whatever is ready by its first
   * fragment. Decoded buffers and the context are preserved. */
  function beginMove(){fadeJingles();if(state.unlockRefused)resetUnlock();state.audioDegraded=false;state.audioDegradedShown=false;state.sequenceClipFailed=false;state.sequenceSpeechFailed=false;state.sequencePolicy=null;state.sequenceVoiced=false;state.sequenceSkipped=false;if(options.isSoundOn()){unlockAudio();warmClips();}updateSoundToggle();paintStatus();}
  /* The presentation calls this only when a sequence ends with
   * no word ever started (every pair skipped, or a hard failure
   * it already reported): the sequence then counts as failed, so
   * controllers clear continuation and the next sequence
   * re-establishes its initial pair. A sequence in which a later
   * pair voiced is not failed by its skipped pairs. */
  function markSequenceSpeechFailed(){
    if(state.sequenceVoiced)return;
    state.sequenceSpeechFailed=true;
    if(state.sequencePolicy==='resume-pending')state.sequencePolicy='silent';
    updateSoundToggle();paintStatus();
  }
  /* One sound-state model for Explore and both Solves: saved
   * preference (options.isSoundOn) and parent policy
   * (options.isSoundAllowed) are separate from operational
   * availability. Painted state (Matt, 2026-12-24, superseding
   * the PR #30 model): once the voices are decoded the button
   * is calm ready, whether the context is missing, suspended
   * or interrupted — iOS cannot run a context before the first
   * gesture, and suspends it when idle, so the PR #30 rule
   * (ready only while actually running) spun the spinner
   * continuously on every arrival and every idle return,
   * although nothing was loading. Loading is only real,
   * transient loading: the voices still fetching/decoding, or
   * a resume attempt in flight for a sound trying to play now
   * (bounded by RESUME_WAIT_MS, so it always settles back to
   * ready on its own). Unavailable stays reserved for genuinely
   * degraded/missing/closed/no-capability audio. */
  function spritesLoading(){
    var files=window.CountingNumbers&&CountingNumbers.files;
    if(!files)return false;
    return !!(state.clipLoads['boy:'+files.boy]||state.clipLoads['girl:'+files.girl]);
  }
  function unlockInFlight(){
    return !!(state.unlockPromise&&!state.unlockSettled);
  }
  function soundState(){
    if(options.isSoundAllowed&&!options.isSoundAllowed())return 'off';
    if(!options.isSoundOn())return 'off';
    if(!(window.AudioContext||window.webkitAudioContext)||typeof fetch!=='function')return 'unavailable';
    var ctx=state.audioCtx;
    if(ctx&&ctx.state==='closed')return 'unavailable';
    if(state.audioDegradedShown||state.spriteMissing)return 'unavailable';
    if(!spritesDecoded())return (spritesLoading()||state.spriteRetryTimer||!state.loadFailed)?'loading':'ready';
    if(unlockInFlight())return 'loading';
    return 'ready';
  }
  var SOUND_LABELS={off:'Sound off — tap to turn on',loading:'Getting sound ready — tap to hurry',ready:'Sound on — tap to turn off',readyPending:'Sound on',unavailable:'Sound unavailable — tap to retry'};
  function paintSoundButton(btn,iconHtml){
    if(!btn)return soundState();
    var st=soundState();
    btn.hidden=!!(options.isSoundAllowed&&!options.isSoundAllowed());
    btn.dataset.soundState=st;
    /* The ready label must not lie about the tap: with the
     * voices decoded but the context not yet running, a tap
     * hurries the unlock (see soundTap) instead of muting, so
     * that state is labelled plainly 'Sound on'; only a running
     * context's tap turns sound off, and its label says so. */
    var label=st;
    if(st==='ready'){
      var ctx=state.audioCtx;
      label=(ctx&&ctx.state==='running')?'ready':'readyPending';
    }
    btn.setAttribute('aria-label',SOUND_LABELS[label]);
    btn.setAttribute('aria-pressed',String(st!=='off'));
    btn.classList.toggle('ready',st==='loading');
    var icon=(st==='off'||st==='unavailable')?'controls/sound-off':'controls/sound-on';
    var html=iconHtml?iconHtml(icon):null;
    if(html)btn.innerHTML=html;
    return st;
  }
  /* Tap handling shared by all three games. Returns 'hurry',
   * 'retry', 'mute' or 'unmute' so the caller can persist a
   * preference change only when one actually happened. The tap
   * decides from the REAL operational state, never from the
   * painted state (Matt, 2026-12-19 + 2026-12-24): whenever a
   * sound cannot actually play yet — voices not decoded, or
   * the context not running — the tap hurries/unlocks/retries
   * and never mutes, even though the button may paint calm
   * ready. Only a tap with the voices decoded AND the context
   * actually running mutes. */
  function soundTap(){
    var st=soundState();
    if(st==='off')return 'unmute';
    if(st==='unavailable'){state.audioDegraded=false;state.audioDegradedShown=false;state.audioNeverStarted=false;resetUnlock();unlockAudio();retrySpritesNow();updateSoundToggle();return 'retry';}
    var ctx=state.audioCtx;
    if(!spritesDecoded()||!ctx||ctx.state!=='running'){resetUnlock();unlockAudio();retrySpritesNow();updateSoundToggle();return 'hurry';}
    return 'mute';
  }
  return {state:state,beginMove:beginMove,ensureAudioCtx:ensureAudioCtx,unlockAudio:unlockAudio,resetUnlock:resetUnlock,warmClips:warmClips,waitFor:waitFor,markProven:markProven,markDegraded:markDegraded,stopSpeech:stopSpeech,spritesDecoded:spritesDecoded,anyDecoded:anyDecoded,preloadClips:preloadClips,scheduleSpriteRetry:scheduleSpriteRetry,retrySpritesNow:retrySpritesNow,sliceNumberClip:sliceNumberClip,loadNumberClip:loadNumberClip,loadClip:loadClip,playFragment:playFragment,fragmentBuffer:fragmentBuffer,prepareFragments:prepareFragments,soundState:soundState,paintSoundButton:paintSoundButton,soundTap:soundTap,markSequenceSpeechFailed:markSequenceSpeechFailed,playTenInOne:playTenInOne,warmTenInOne:warmTenInOne,fadeTenInOne:fadeTenInOne,tenInOnePlayed:tenInOnePlayed,tenInOnePlaying:tenInOnePlaying,TEN_IN_ONE_URL:TEN_IN_ONE_URL,playStillTen:playStillTen,warmStillTen:warmStillTen,fadeStillTen:fadeStillTen,stillTenPlayed:stillTenPlayed,stillTenPlaying:stillTenPlaying,STILL_TEN_URL:STILL_TEN_URL,playHereToStay:playHereToStay,warmHereToStay:warmHereToStay,fadeHereToStay:fadeHereToStay,hereToStayPlayed:hereToStayPlayed,hereToStayPlaying:hereToStayPlaying,HERE_TO_STAY_URL:HERE_TO_STAY_URL,playLookAgain:playLookAgain,warmLookAgain:warmLookAgain,fadeLookAgain:fadeLookAgain,lookAgainPlayed:lookAgainPlayed,lookAgainPlaying:lookAgainPlaying,LOOK_AGAIN_URL:LOOK_AGAIN_URL,playFindOutWhy:playFindOutWhy,warmFindOutWhy:warmFindOutWhy,fadeFindOutWhy:fadeFindOutWhy,findOutWhyPlayed:findOutWhyPlayed,findOutWhyPlaying:findOutWhyPlaying,findOutWhySounding:findOutWhySounding,resetFindOutWhyClaim:resetFindOutWhyClaim,FIND_OUT_WHY_URL:FIND_OUT_WHY_URL,FIND_OUT_WHY_FADE_SEC:FIND_OUT_WHY_FADE_SEC,closeTenInOne:closeTenInOne,closeStillTen:closeStillTen,closeHereToStay:closeHereToStay,closeFindOutWhy:closeFindOutWhy,closeSongWindows:closeSongWindows,interruptSongWindows:interruptSongWindows,setJingleExercise:setJingleExercise,playInverseCue:playInverseCue,warmInverseCue:warmInverseCue,inverseCuePlayed:inverseCuePlayed,inverseCuePlaying:inverseCuePlaying,resetInverseCue:resetInverseCue,START_BUDGET_MS:START_BUDGET_MS};
}
return {create:create};
});
