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
  var state={cancelPlayback:null,speechToken:0,audioCtx:null,clipBuffers:{},clipLoads:{},clipSources:[],audioProven:false,audioDegraded:false,audioDegradedShown:false,sequenceClipFailed:false,sequenceSpeechFailed:false,sequencePolicy:null,sequenceVoiced:false,sequenceSkipped:false,audioNeverStarted:false,loadFailed:false,spriteMissing:false,clipMissingAt:{},spritesReady:false,spriteRetryTimer:null,spriteRetryDelay:1000,unlockPromise:null,unlockRefused:false,unlockSettled:false,hadGesture:false,gestureOnButton:false,proofWatchTimer:null,proofWatchFails:0};
  var sliceKeys=[]; // bounded FIFO of sliced-number buffers (see sliceNumberClip)
  /* The tap-speech dedupe claim (tap-speech-dedupe.js, Matt,
   * 2026-12-31): this transport's instance of the ONE shared
   * guard. playFragment claims the fragment it starts and
   * releases the claim in its finish, so the claim names the
   * fragment actually sounding (or starting) through this
   * door; the keypad's tap entry (quest-keypad.js) reads the
   * claim through the exported tapDedupe and skips its cut +
   * restart when the tapped digit's own claim is still held.
   * Resolved lazily, and a miss is never cached: the module
   * loads ahead of this file on every page that loads both,
   * but a host that evals it after this transport (a test
   * harness) still gets the guard from its first tap on.
   * Absent the module, there is no claim and tap speech keeps
   * its pre-dedupe behaviour. */
  var tapGuardInst=null;
  function tapGuard(){
    if(!tapGuardInst&&window.TapSpeechDedupe)tapGuardInst=window.TapSpeechDedupe.create();
    return tapGuardInst;
  }
  var tapDedupeFacade={active:function(key){var g=tapGuard();return !!g&&g.active(key);}};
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
  var LOAD_HARD_TIMEOUT_MS = 10000; // a load unsettled past this is wedged: drop the in-flight entry so a retry re-issues (the load itself is never discarded — see loadClip)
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
    /* The owed retry's gate (Matt's device report,
     * 2026-12-31): an unlock this attempt performs may
     * retry an owed song only when the gesture behind it
     * was not itself a button tap. A button tap is an
     * order — a pattern pick (the visit's quiet signal),
     * Next (leaving), the sound toggle itself (whose tap
     * was decided a hurry precisely because the context
     * had not run) — and an order must never be answered
     * by starting the music it was issued over: on the
     * pattern page a tap on the sound icon started the
     * visit's owed song a beat later, after every one of
     * the tap's own decisions had passed, so the icon
     * turned the music ON. A tap on no button (the shelf,
     * the page background) carries no order, and the owed
     * song still sounds with it, as designed. Captured
     * here, at the attempt's creation: the settle below
     * judges the gesture that unlocked, not a later one. */
    var gestureOnButton = !!state.gestureOnButton;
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
      else {
        warmClips();
        /* The owed opening attempt (see createJingle):
         * an arrival song that died against a context
         * that never ran is retried by the unlock that
         * finally runs — the first gesture's own door,
         * unless that gesture was a button tap (see the
         * gate at this attempt's creation). */
        if (!gestureOnButton && findOutWhyJingle && findOutWhyJingle.retryOwed) findOutWhyJingle.retryOwed();
      }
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

  /* The advancing probe — the transport's ONE clock test,
   * shared by the proof watch below, the recovery door's
   * settle proof (recoverSound) and the started songs'
   * advancement watch (in createJingle): two samples of
   * the shared clock, CLOCK_PROBE_GAP_MS apart, and the
   * clock proves itself only when both samples read
   * 'running' and the second's time is strictly past the
   * first's. The verdict is three-valued: true (proved
   * advancing), false (measured and not advancing), null
   * (a clock that cannot be measured — no finite time —
   * which never proves and never convicts; every consumer
   * stands down on null). One test, one gap: a second
   * probe shape or a second bound is a second standard
   * for the same physical fact, and the copies drift. */
  var CLOCK_PROBE_GAP_MS = 450;
  function clockAdvancing(first, second) {
    if (!first || !second) return null;
    if (!isFinite(first.currentTime) || !isFinite(second.currentTime)) return null;
    return first.state === 'running' && second.state === 'running' &&
      second.currentTime > first.currentTime;
  }
  function probeClockAdvancing(first, done) {
    setTimeout(function () {
      var second = audioClock();
      done(clockAdvancing(first, second), second);
    }, CLOCK_PROBE_GAP_MS);
  }

  /* The proof watch (Matt, 2026-12-31, the sound-
   * reliability fix): the twins' painted state had no
   * demotion path — soundState() called the page 'ready'
   * from the decoded sprites alone, "whatever the
   * context is doing", so a wedged context (iOS
   * 'interrupted', where resume() resolves and the state
   * never changes, or a running state whose clock never
   * advances) showed the WORKING face over total silence
   * for the life of the page. The watch is the transport-
   * level observation the Solve pages get from their
   * judge: armed by every pointerdown (never before the
   * first gesture — a pre-gesture suspension is innocent,
   * the PR #30 spinner rule), it samples the shared
   * clock twice; a running, advancing clock is the
   * channel demonstrating itself (the judge's standard)
   * and proves the page, while two consecutive failed
   * watches — about two seconds of gestures under a
   * clock that will not run or will not advance, with no
   * unlock attempt in flight — demote the page to
   * degraded, which paints 'unavailable' and arms the
   * reset retry. A context the harness cannot measure
   * (no finite clock) is never convicted by the watch. */
  function scheduleProofWatch() {
    if (state.proofWatchTimer) return;
    if (!options.isSoundOn()) return;
    state.proofWatchTimer = setTimeout(runProofWatch, 600);
  }
  function runProofWatch() {
    state.proofWatchTimer = null;
    if (!options.isSoundOn() || !spritesDecoded()) return;
    if (unlockInFlight()) { scheduleProofWatch(); return; }
    var first = audioClock();
    probeClockAdvancing(first, function (advancing) {
      if (!options.isSoundOn()) return;
      if (advancing === null) return;
      if (advancing) {
        state.proofWatchFails = 0;
        if (!state.audioProven) markProven();
        return;
      }
      /* Something is sounding on a running clock even if
       * the samples straddled its end: not silence. */
      if (state.clipSources.length) { state.proofWatchFails = 0; return; }
      state.proofWatchFails++;
      if (state.proofWatchFails >= 2) {
        state.proofWatchFails = 0;
        state.audioProven = false;
        markDegraded();
      } else scheduleProofWatch();
    });
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('pointerdown', function (e) {
      state.hadGesture = true;
      /* The gesture's kind, for the owed retry's gate in
       * unlockAudio: whether this pointerdown landed on a
       * button — any button. Capture phase, so the record
       * stands before any page's own tap unlock reads it. */
      state.gestureOnButton = !!(e && e.target &&
        typeof e.target.closest === 'function' &&
        e.target.closest('button'));
      scheduleProofWatch();
    }, true);
  }

  /* RULING A (Matt, 2027-01-01): under a kid (soft) mute,
   * ANY tap on anything that would make noise with sound
   * on un-mutes — answer keys included, one rule, no
   * categories. The marker (data-sound-tap) is set at each
   * sound-making control's builder; this ONE capture-phase
   * arm runs the page's shared un-mute door (the
   * controller's unmuteFromSing, passed in as
   * options.unmuteForSoundTap) before the control's own
   * handler, so the tap then makes its sound. The arm
   * fires only in the soft-mute state itself: the parent's
   * hard silence never un-mutes from a play surface
   * (isSoundAllowed closes the arm), and with sound on
   * there is nothing to un-mute. Pages that pass no door
   * (Explore) carry no arm. */
  if (typeof document !== 'undefined' && document.addEventListener &&
      typeof options.unmuteForSoundTap === 'function') {
    document.addEventListener('click', function (event) {
      if (options.isSoundOn()) return;
      if (options.isSoundAllowed && !options.isSoundAllowed()) return;
      if (!event || !event.target ||
          typeof event.target.closest !== 'function') return;
      var marked = event.target.closest('[data-sound-tap]');
      if (!marked || marked.disabled) return;
      options.unmuteForSoundTap();
    }, true);
  }

  /* The silent prime: a one-sample buffer started on
   * the context inside the gesture — the belt-and-braces
   * unlock for builds where resume() alone lags starting
   * the rendering thread (the classic iOS unlock play).
   * Inaudible by construction; used by the reset only,
   * never on the healthy path. */
  function primeCtx(ctx) {
    try {
      var src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, 22050);
      src.connect(ctx.destination);
      src.start(0);
    } catch (e) {}
  }

  /* resetAudio — the genuine reset behind a Solve
   * un-mute / retry gesture (Repros 12, 14, 16, 17).
   * The old retry re-asked the wedged thing: it never
   * reset the unlock latch, never resumed, and never
   * replaced a context — so a context stuck in iOS's
   * non-standard 'interrupted' state (call, Siri, lock,
   * app switch), which resume() alone does not always
   * clear, stayed dead for the life of the page, and
   * recovery depended on incidental later resumes.
   * This door, called synchronously inside the gesture:
   * drops the latch, resumes; polls briefly; if the
   * context still is not running — any state other than
   * 'running', because resume() can resolve while the
   * context stays suspended — CLOSES it before creating
   * its replacement (Safari caps a page at about four
   * live contexts; closing releases the slot) and
   * resumes the replacement, then primes it. Decoded
   * buffers are portable across contexts and are kept;
   * loads that were riding the closed context fail their
   * bounded races and re-derive on the next ask.
   * Resolves the final clock (audioClock) for the
   * caller's proof poll. */
  function resetAudio() {
    resetUnlock();
    var ctx = ensureAudioCtx();
    if (!ctx) return Promise.resolve(null);
    if (ctx.state === 'running') { primeCtx(ctx); return Promise.resolve(audioClock()); }
    try { var r = ctx.resume(); if (r && r.catch) r.catch(function () {}); } catch (e) {}
    return new Promise(function (resolve) {
      var began = Date.now();
      (function poll() {
        var c = state.audioCtx;
        if (c && c.state === 'running') { primeCtx(c); resolve(audioClock()); return; }
        if (Date.now() - began < 350) { setTimeout(poll, 50); return; }
        var old = state.audioCtx;
        try { if (old && old.close) old.close(); } catch (e) {}
        if (state.audioCtx === old) state.audioCtx = null;
        var fresh = ensureAudioCtx();
        if (!fresh) { resolve(null); return; }
        try { var r2 = fresh.resume(); if (r2 && r2.catch) r2.catch(function () {}); } catch (e) {}
        var began2 = Date.now();
        (function poll2() {
          if (fresh.state === 'running') { primeCtx(fresh); resolve(audioClock()); return; }
          if (Date.now() - began2 > 600) { resolve(audioClock()); return; }
          setTimeout(poll2, 50);
        })();
      })();
    });
  }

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
    state.proofWatchFails = 0;
    updateSoundToggle();
    paintStatus();
  }

  /* recoverSound — the ONE recovery door behind every
   * un-mute and retry on the pages that paint from this
   * transport (the twins, Explore). Matt's non-negotiable
   * (2026-12-31): mute → unmute recovers sound, every
   * time, on every attempt. The twins' un-mute used to
   * answer with a plain resume race (resetUnlock +
   * unlockAudio), which can never clear a wedged context
   * — the iOS 'interrupted' state resume() alone does
   * not fix — so the 1st, 2nd and 3rd un-mute all failed
   * the same way while the icon repainted 'ready' from
   * the decoded sprites. This door always runs the
   * genuine reset (close-and-replace a context that will
   * not run, prime the survivor) and settles the paint
   * on DEMONSTRATED playback only: a running clock that
   * advances across a re-sample proves the page; anything
   * less lands degraded — the unavailable face and its
   * reset retry — never an unverified 'ready'. No latch
   * gates it: every call re-enters the reset. */
  function recoverSound() {
    state.audioDegraded = false; state.audioDegradedShown = false;
    state.audioNeverStarted = false; state.proofWatchFails = 0;
    retrySpritesNow();
    return resetAudio().then(function (clock) {
      if (!options.isSoundOn()) return clock;
      if (!clock || clock.state !== 'running' || !isFinite(clock.currentTime)) {
        markDegraded();
        return clock;
      }
      return new Promise(function (resolve) {
        probeClockAdvancing(clock, function (advancing, now) {
          if (options.isSoundOn() && advancing) {
            markProven();
          } else if (options.isSoundOn()) {
            markDegraded();
          }
          resolve(now);
        });
      });
    });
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
    /* Dominant sources (the Power lesson's song family — see
     * the dominant opt in createJingle) are spared while sound
     * stays on and the page is present: a move's stopSpeech is
     * part of the move lifecycle the song outranks, so the
     * piece a correct answer started plays to its natural end
     * across the move's entry. Turning sound OFF still stops
     * everything at once — the spare is keyed to the sound
     * staying on, so a mute tap silences the song like
     * everything else. And the page going away is not a move:
     * the controllers' visibility handler calls stopSpeech as
     * the page hides, and there the spare lapses with the
     * document hidden, so a backgrounded page silences the
     * song like everything else; at pagehide the controllers
     * invoke the leave door (leaveSongWindows) beside
     * stopSpeech, which fades the family outright — a page
     * restored from the back/forward cache never resumes a
     * song its leave already ended. */
    var spareDominant = options.isSoundOn() &&
      !(window.document && window.document.hidden);
    state.clipSources.forEach(function (s) {
      if (spareDominant && dominantSources.indexOf(s) !== -1) return;
      try { s.stop(); } catch (e) {}
    });
    state.clipSources = state.clipSources.filter(function (s) {
      return spareDominant && dominantSources.indexOf(s) !== -1;
    });
    if (state.cancelPlayback) state.cancelPlayback();
    /* The tap-dedupe claim drops with the speech this stop
     * just cut (its waiters fire; the cut playback's own
     * finish release is then a stale-handle no-op). The
     * keypad's tap entry checks the claim BEFORE its
     * stopSpeech, so a deduped re-tap never reaches this
     * clear; every other stop frees the next tap to speak. */
    var stopGuard=tapGuard(); if (stopGuard) stopGuard.clear();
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
      if (state.clipLoads[key] === settled) delete state.clipLoads[key];
      state.clipBuffers[key] = decoded;
      if (spritesDecoded()) {
        state.spritesReady = true; state.loadFailed = false; state.spriteMissing = false;
        state.audioDegradedShown = false;
        updateSoundToggle(); paintStatus();
      }
      return decoded;
    }, function (err) {
      if (state.clipLoads[key] === settled) delete state.clipLoads[key];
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
    /* A load that NEVER settles — on iOS a decode issued on a
     * locked context can stay pending until a gesture, in the
     * worst case indefinitely (the same failure the song
     * loader's SONG_LOAD_TIMEOUT_MS and reading-voices'
     * CLIP_LOAD_TIMEOUT_MS already bound) — must not wedge
     * this key for the page's life (Matt, 2026-12-30: no
     * sound at all on entry, and mute/unmute plus taps never
     * recovered it, because every retry shared the wedged
     * in-flight load). Past the hard bound the in-flight
     * entry is dropped, so the next retry issues a fresh
     * fetch + decode — by then usually on a running context.
     * The underlying load is NOT discarded: if it settles
     * late, its success still fills the cache above (a slow
     * load is reported, never restarted from zero). */
    var hardTimer = setTimeout(function () {
      if (state.clipLoads[key] === settled) delete state.clipLoads[key];
    }, LOAD_HARD_TIMEOUT_MS);
    if (hardTimer && hardTimer.unref) hardTimer.unref();
    settled.then(function () { clearTimeout(hardTimer); },
      function () { clearTimeout(hardTimer); });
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
   *  - Let's Find Out Why (audio/lets-find-out-why-a-major.mp3) is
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
   *  - "Now We Go Up, Now We Go Down" (audio/now-we-go-
   *    up-down-single-d.mp3) is the inverse pair's song, and
   *    it belongs to the inverse relationship exercises
   *    only — the one exercise type that has it. It is ONE
   *    recording (the whole song, addition half first), and
   *    everything the pair sings is derived from its decoded
   *    buffer in memory, never a second file: each stage's
   *    direction phrase ("Now we go up" / "Now we go down"),
   *    sung ahead of every counted step of the stage; each
   *    stage's label ("Addition goes up" / "Subtraction
   *    goes down"), sung when the stage's counting reaches
   *    its end; the stage's whole segment (its three phrases
   *    and its label), sung immediately after the label; and
   *    the full song in the pair's own order — the recording
   *    itself when addition leads, a sample render of the
   *    same recording's intervals in the other order when
   *    subtraction leads — sung from the completed pair's
   *    speak button. The stage-to-clip mapping and every
   *    interval are the declared tables below
   *    (INVERSE_CUE_KEYS, INVERSE_SLICES); the controllers
   *    name only (kind, operation) and never a clip or a
   *    time. Eligibility is decided by the quest controllers
   *    and the song-dance sequencing, exactly as for the
   *    other songs; the family shares the disciplines below
   *    — live-opportunity starts, bounded deferral, and the
   *    shared fade/close/interrupt surfaces (fadeJingles,
   *    closeSongWindows, interruptSongWindows) — with two
   *    declared variants, both carried as createJingle
   *    options rather than a second player: the phrase and
   *    the full song are CUES (mode: 'cue' — replayable
   *    within an exercise, no once-per-exercise claim; a
   *    committed answer still closes their window for the
   *    exercise), while the label and the segment keep the
   *    ordinary once-per-exercise song claim; and the whole
   *    family is PRIORITY (priority: true — while an inverse
   *    sequence sounds or is held, every other song's
   *    attempt waits for it: see the song floor below).
   *  - "Make a Ten" (audio/make-a-ten.mp3) is the Power of
   *    Ten lesson's song, and it belongs to the guided Power
   *    lesson only — the one exercise type that has it. It
   *    is ONE recording (the whole first pass, addition half
   *    first), and everything the lesson sings is a slice of
   *    its decoded buffer in memory, never a second file:
   *    one piece per lesson question per operation ("Make a
   *    ten, split the small one! Add the part, we made a
   *    ten!" and its three siblings), sung by the tap that
   *    correctly answers that question — the first question
   *    ("how many to add / take to make the ten") sings the
   *    operation's first piece, the second ("how many are
   *    left") its second — and the operation's own part of
   *    the song (its two pieces back to back, nothing of the
   *    other operation's verses), sung from the completed
   *    lesson's speak button (Matt, 2026-12-30: the replay
   *    must sing only its own operation — the addition
   *    lesson's replay sang "take", the subtraction lesson's
   *    led with "add"). The question-to-clip
   *    mapping and every interval are the declared tables
   *    below (POWER_CUE_KEYS, POWER_SLICES); the lesson names
   *    only (kind, operation) and never a clip or a time.
   *    Wrong taps, the lesson's start and its end sing
   *    nothing: the exercise's opening and closing frame
   *    songs are untouched, exactly as for the other songs.
   *    The family shares the disciplines below with the same
   *    declared variants as the inverse family's cues: the
   *    pieces and the full song are CUES (replayable, no
   *    once-per-exercise claim), the whole family is
   *    PRIORITY, and the full song alone is PREEMPTING —
   *    the speak tap fades a sounding celebration song and
   *    starts at once. One further declared variant is this
   *    family's alone: it is DOMINANT (Matt, 2026-12-28 —
   *    on device the first board move after the answer cut
   *    the piece off mid-line). The shared fade/close/
   *    interrupt surfaces and the move lifecycle never
   *    touch it: a piece the correct answer started plays
   *    to its natural end across the lesson's moves, and
   *    while a piece or the full song sounds, the move's
   *    own sounds — its counting fragments, the little
   *    beeps, the lesson's own tones — do not start at all
   *    (see the gates in playFragment, quest-sounds.js and
   *    power-of-ten.js). The family's only stops are its
   *    natural end, its own targeted surfaces (the speak
   *    re-press's fadePowerSong), sound being turned
   *    off, which stops everything at once — and a LEAVE:
   *    the shared leave door (leaveSongWindows) reaches
   *    the family like every other song, because leaving
   *    an exercise is not a move within it (Matt,
   *    2026-12-31: a Speak replay tapped through Next
   *    sang on over the next exercise when no leave path
   *    reached the family at all).
   * Eligibility is decided by the quest controllers; this
   * transport owns only playback discipline, shared by all seven:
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
  /* A song load that never settles — on iOS a decode issued
   * on a locked context can stay pending until a gesture,
   * in the worst case indefinitely — must not wedge the
   * song for the page's life: the load is bounded, and a
   * load that outlasts the bound resolves as a failure,
   * which the load discipline already treats as retryable
   * (never latched, slot unclaimed), so the next trigger
   * acquires afresh on a live context. */
  var SONG_LOAD_TIMEOUT_MS = 10000;

  /* The song floor (Matt, 2026-12-26): a priority song's
   * sequence is never disrupted by another song — any other
   * song that is attempted while a priority song sounds
   * WAITS for it, extending its
   * bounded deferral to the floor's own end rather than
   * aborting at the usual window. The wait is still bounded:
   * a waiter never queues past the holder's own length plus
   * the deferral window, and never past SONG_WAIT_CAP_MS from
   * its own attempt, so a stuck holder can strand no one.
   * The child's taps are not
   * songs: stopSpeech and the fade surfaces still interrupt
   * everything at once, exactly as before, and a faded holder
   * lifts the floor with it. The one carve-out is the Power
   * family's dominance (see its note above): stopSpeech
   * spares a dominant song's sources while sound stays on
   * and the page is present, and the fade surfaces do not
   * reach it at all.
   *
   * One declared exception, the mirror direction (Matt,
   * 2026-12-27): a PREEMPTING priority song — the speak
   * button's full inverse song, a child's deliberate tap —
   * does not queue behind a sounding non-priority song (the
   * celebration's closing song above all). It fades that
   * song at the song's own fade duration and starts at once:
   * the tap answers immediately, never after a wait for a
   * song the child has just asked to leave. It still waits
   * for another priority song (the floor above, untouched),
   * and it never preempts speech:
   * counting and narration keep the ordinary wait. */
  var SONG_WAIT_CAP_MS = 30000;
  var priorityJingles = [];
  var allJingles = [];
  /* The live sources of dominant jingles (the Power lesson's
   * song family — see the dominant opt in createJingle):
   * stopSpeech spares exactly these while sound stays on, so
   * the move lifecycle's entry silence can never cut the
   * song a correct answer started. A source registers at its
   * start and unregisters at its release, like clipSources. */
  var dominantSources = [];
  /* When the songs OTHER than `self` that are sounding now
   * end, as far as a waiting priority attempt can estimate
   * it: the mirror of the floor for the priority family's
   * own attempts — a priority song pressed into a moment
   * where another song sounds waits for that song rather
   * than dying at the ordinary deferral window, so the press
   * is never silently dropped. A preempting attempt (see the
   * floor note) is the one exception: it fades the
   * non-priority songs below instead of waiting for them.
   * Counting speech is not a song and never extends the
   * wait: it keeps the ordinary bounded discipline. */
  function otherSongsEndEstimate(self) {
    var end = 0;
    for (var i = 0; i < allJingles.length; i++) {
      if (allJingles[i] === self || !allJingles[i].playing()) continue;
      var e = allJingles[i].floorEndEstimate();
      if (e > end) end = e;
    }
    return end;
  }
  /* When the floor a PREEMPTING attempt must still respect
   * ends: another priority song sounding — never a
   * non-priority song, which it fades instead. */
  function priorityHolderEnd(self) {
    var end = 0;
    for (var i = 0; i < priorityJingles.length; i++) {
      if (priorityJingles[i] === self || !priorityJingles[i].playing()) continue;
      var e = priorityJingles[i].floorEndEstimate();
      if (e > end) end = e;
    }
    return end;
  }
  /* Close every other sounding or pending NON-priority
   * song: it fades at its own fade duration (a pending
   * attempt aborts — the shared fade discipline) AND its
   * window for the exercise closes, the way a committed
   * answer closes song windows. The claim matters: a
   * celebration song faded before it ever started would
   * otherwise leave its presentation's one retry armed, and
   * the retry could sing it later, over the preempting song
   * or a settled screen. Closed, the preempting attempt
   * starts into the clear and the celebration song reads as
   * no longer playing to the celebration's own settle
   * polls, so nothing waits for its natural end, nothing
   * resumes it and nothing retries it. Only live attempts
   * are touched — an unattempted song keeps its window. */
  function closeOtherSongs(self) {
    for (var i = 0; i < allJingles.length; i++) {
      var j = allJingles[i];
      if (j === self || !j.playing()) continue;
      if (priorityJingles.indexOf(j) !== -1) continue;
      j.close();
    }
  }
  function songFloorEnd() {
    var end = 0;
    for (var i = 0; i < priorityJingles.length; i++) {
      var e = priorityJingles[i].floorEndEstimate();
      if (e > end) end = e;
    }
    return end;
  }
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
   * whatever the durations.
   *
   * Three further declared variants, all carried as opts so
   * no song family needs a second player:
   *  - bufferLoader(ctx): this jingle's buffer is DERIVED,
   *    not fetched — a function returning a promise of the
   *    buffer to play (or null). The inverse family derives
   *    every clip, segment and arrangement from the one
   *    decoded recording this way; load discipline (adopt,
   *    cache, never latch a failure) is otherwise identical.
   *  - mode: 'cue': a replayable cue, not a once-per-exercise
   *    song. play() takes no claim and may start again as
   *    often as its triggers ask within the exercise;
   *    close() still closes its window for the exercise in
   *    scope (an in-memory closed set — a reload forgets it,
   *    which is safe: a closed window's only path back is a
   *    committed answer, and that exercise is then solved),
   *    and played() reports that closed state. fade() and
   *    interrupt() behave exactly as for a song.
   *  - priority: true: this jingle holds the song floor
   *    while it is pending or sounding — every non-priority
   *    song's attempt waits for it (see the floor above).
   *  - preempt: true (only together with priority): a
   *    deliberate user tap behind this jingle — it fades any
   *    sounding non-priority song and starts at once instead
   *    of queueing behind it (see the floor note). Automatic
   *    priority songs do NOT pass it: their attempts keep
   *    the wait, so a stage cue can never cut a song off.
   *  - dominant: true: this jingle outranks the move
   *    lifecycle (Matt, 2026-12-28; the Power lesson's song
   *    family alone passes it). The shared fade/close/
   *    interrupt surfaces never reach it (its family is
   *    simply not on them), a new speech token never aborts
   *    its pending attempt, and stopSpeech spares its live
   *    sources while sound stays on — so a piece started by
   *    a correct answer plays to its natural end across the
   *    moves it accompanies. Sound turning off, the page
   *    hiding or the context closing still end it, exactly
   *    as for every song, and its own targeted surfaces
   *    (the speak re-press's fade) still reach it. ONE
   *    shared surface does reach it: the leave door
   *    (leaveSongWindows) — leaving the exercise is not a
   *    move within it (Matt, 2026-12-31). */
  function createJingle(url, sessionKey, fetchName, transportOpts) {
    var fadeSec = transportOpts && transportOpts.fadeSec
      ? transportOpts.fadeSec : 0.15;
    var cancelSec = transportOpts && transportOpts.cancelSec
      ? transportOpts.cancelSec : 0.06;
    var bufferLoader = transportOpts && transportOpts.bufferLoader
      ? transportOpts.bufferLoader : null;
    var cueMode = !!(transportOpts && transportOpts.mode === 'cue');
    var priority = !!(transportOpts && transportOpts.priority);
    var preempt = !!(transportOpts && transportOpts.preempt);
    var dominant = !!(transportOpts && transportOpts.dominant);
    var closedScopes = {};  // cue mode: claimKey -> true (window closed)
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
    var owedOnUnlock = !!(transportOpts && transportOpts.owedOnUnlock);
    var exerciseId = null;  // current exercise scope, or null
    /* The owed attempt (the opening song only, Matt,
     * 2026-12-31): the claim key of an attempt that died
     * solely because the context never ran — see play()'s
     * abort. The shared unlock retries it once, inside
     * the first gesture that actually runs the context,
     * so an arrival song locked out by iOS's no-gesture
     * rule sounds with the child's first tap instead of
     * dying silently at the defer window's end. */
    var owedKey = null;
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
      /* A new exercise scope retires any owed attempt
       * the previous exercise left: its own arrival
       * makes its own attempt. */
      if (owedKey !== null && owedKey !== claimKey()) owedKey = null;
    }
    /* Retry an owed attempt (see the owedKey note):
     * fires play() once, only while the scope that owed
     * it still stands and its slot is still unclaimed.
     * Called from the shared unlock's success settle —
     * the first gesture's own door — never from a timer. */
    function retryOwed() {
      if (owedKey === null) return;
      if (claimKey() !== owedKey || played()) { owedKey = null; return; }
      owedKey = null;
      play();
    }
    /* Register an owed attempt at a play() abort (the
     * opening song only): the attempt had its buffer in
     * hand and sound on, yet the context NEVER ran — the
     * iOS arrival shape, where the load-time attempt's
     * one gesture-less resume kick cannot take and the
     * defer window lapses before the child's first tap.
     * The song is owed to the exercise still in scope:
     * the shared unlock retries it in the first gesture
     * that runs the context. An attempt that died any
     * other way — a fade, a speech token, a draining
     * tail on a running context, a failed load — leaves
     * nothing owed: those are the arbitration's settled
     * outcomes, and a song must never resurrect behind
     * them. */
    function registerOwed(key, ready, sawRunning, suppressed, started) {
      if (!owedOnUnlock || suppressed || started || sawRunning || !ready) return;
      var oc = state.audioCtx;
      if ((!oc || oc.state !== 'running') && options.isSoundOn() &&
          !(window.document && window.document.hidden)) {
        owedKey = key;
      }
    }
    function played() {
      /* A cue takes no claim, so its played() reports the
       * other thing a caller can mean: whether its window
       * for the exercise in scope has been closed. */
      if (cueMode) return !!closedScopes[claimKey()];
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
     * both the storage record and the in-realm mirror (and,
     * for a cue, its closed-window mark). The opening song
     * exposes this (resetFindOutWhyClaim): an exercise
     * restored untouched is initial-state again, so its
     * claim — including a tap-closed window — resets and the
     * song may play on the return presentation. The move
     * songs and Look Again keep their claims across restores,
     * as before. */
    function unclaim() {
      var key = claimKey();
      delete memoryClaims[key];
      delete closedScopes[key];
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
      if (bufferLoader) {
        /* A derived buffer (see the opts note): the loader
         * resolves the buffer this jingle plays, or null.
         * The caching and never-latch discipline is the
         * fetch path's own, shared verbatim below it. */
        var derivedLoad = Promise.resolve().then(function () {
          return bufferLoader(ctx);
        }).then(function (decoded) {
          if (load === derivedLoad) {
            buffer = decoded || null; load = null;
          }
          return decoded || null;
        }, function () {
          if (load === derivedLoad) { buffer = null; load = null; }
          return null;
        });
        load = derivedLoad;
        return derivedLoad;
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
      /* Cache late, the counting loader's discipline: a
       * decode that lands after the bounded race gave up
       * on it still fills the cache, so the retry (the
       * first tap's unlock unblocks exactly these decodes
       * on a locked context) starts from a buffer in hand
       * instead of re-racing the same cold decode from
       * zero — the fresh-entry failure in which every
       * attempt re-hung on the context no gesture had
       * unlocked yet and the opening song never landed. */
      acquired.then(function (decoded) {
        if (decoded && !buffer) buffer = decoded;
      }, function () {});
      var bounded = Promise.race([acquired, new Promise(function (res) {
        setTimeout(function () { res(null); }, SONG_LOAD_TIMEOUT_MS);
      })]);
      var thisLoad = bounded.then(function (decoded) {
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
      /* A fade ends this song's chances for the exercise
       * in scope entirely (the handle fade's own rule — a
       * faded song never resurrects — extended to the
       * owed case): an attempt that already died against
       * a locked context leaves no current handle, only
       * the owed key, and a fade that left it standing
       * let a later unlock resurrect a song its visit had
       * already been silenced for — the pattern pick that
       * is a visit's quiet signal (Matt, 2026-12-31) fades
       * through here, and its silence must be final for
       * the visit. Only this scope's owed key clears: a
       * later exercise's owed attempt is its own. */
      if (owedKey !== null && owedKey === claimKey()) owedKey = null;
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
      if (cueMode) {
        /* A cue has no claim to take: closing its window is
         * the closed-scope mark, and a sounding instance
         * fades, exactly as a song's close fades it. */
        closedScopes[current ? current.claimKey : claimKey()] = true;
        if (current) current.fade();
        return;
      }
      markPlayed(current ? current.claimKey : claimKey());
      if (current) current.fade();
    }
    /* When this jingle's hold on the song floor ends, as far
     * as a waiting song can estimate it: a sounding song ends
     * at its start plus its duration (plus a small grace for
     * the fade tail); a pending attempt is bounded by the
     * deferral window, re-estimated at every poll, so the
     * estimate rolls while the attempt is still live and
     * lapses with it. No current attempt: no hold. */
    function floorEndEstimate() {
      if (!current) return 0;
      if (current.started) {
        return current.startedAt + current.durationMs + 500;
      }
      return Date.now() + JINGLE_DEFER_MS;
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

    /* The advancement watch (the wedged-song fix,
     * 2027-01-02): a start is a claim the context is
     * running, but a context can read 'running' while its
     * clock never advances — the iOS 'interrupted' shape
     * the proof watch exists to detect, where resume()
     * resolves and the state reads running yet no frame
     * ever renders. Such a source never sounds and never
     * ends: onended cannot fire on a clock that does not
     * move, so without a watch the attempt latches
     * sounding for the life of the page — the seat reads
     * Stop over total silence, the song window stays
     * occupied, the latched source exempts the proof
     * watch forever (it stands in clipSources), and no
     * later trigger recovers it (the toggle feeds new
     * attempts only; a fresh attempt re-enters the same
     * state). The watch reads the shared clock through
     * the ONE advancing probe (probeClockAdvancing, the
     * proof watch's own test and gap): a song whose clock
     * advances is never touched, and release requires
     * ZERO advancement since the start across a sample
     * that reads 'running' — the source has provably
     * rendered nothing. A context honestly paused at a
     * sample (suspended / interrupted) is re-probed
     * against the same start sample, bounded at four
     * samples — the proof watch's own conviction horizon,
     * two failed watches spanning about two seconds —
     * after which zero advancement since the start is the
     * verdict either way. A clock that cannot be measured
     * never convicts (the probe's null), exactly as the
     * proof watch stands down. Armed per started attempt
     * from startNow; the attempt's liveness and release
     * arrive as hooks, its closure state being play()'s
     * own. The release the hooks perform stops the source
     * FIRST — the clock never moved, so it has rendered
     * nothing, and an immediate stop guarantees it can
     * never sound later if the context resumes — then
     * runs the natural-end settlement onended itself
     * runs: the handle frees, the seat returns to Sing,
     * and the song is owed to the layer's existing retry
     * doors (the seat's replay, a later genuine trigger),
     * exactly as a song that ended is; the claim taken at
     * the start stands, and no self-retry is armed. The
     * watch's release is the ONLY release of a started
     * handle besides its natural end and an explicit
     * fade: abort() still never releases one. */
    function watchStartedSong(startClock, hooks) {
      var probes = 0;
      (function probe() {
        probeClockAdvancing(startClock, function (advancing, second) {
          if (!hooks.live()) return;
          if (advancing === null || advancing) return;
          if (second.state !== 'running' && probes < 3) {
            probes++;
            probe();
            return;
          }
          hooks.stop();
          hooks.settle();
        });
      })();
    }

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
      /* A claimed song is refused; a cue is refused only
       * once its window has been closed (see the opts note). */
      if (current) return null;
      if (cueMode ? closedScopes[claimKey()] : played()) return null;
      if (!options.isSoundOn()) return null;
      if (options.isSoundAllowed && !options.isSoundAllowed()) return null;
      if (window.document && window.document.hidden) return null;
      var ctx = ensureAudioCtx();
      if (!ctx || ctx.state === 'closed') return null;
      /* The claim belongs to the exercise in scope at the
       * trigger: capture its key now, so the (possibly
       * deferred) start claims for this exercise even if
       * the scope is re-pointed before the song lands. */
      var attemptKey = claimKey();
      var attemptBegan = Date.now();
      var speechTokenAtCall = state.speechToken;
      var src = null, gainNode = null, settled = false;
      var bufferReady = null;
      var sawRunning = false, owedSuppressed = false; // owed-retry bookkeeping (see registerOwed)
      var deferTimer = null;
      /* The defer window opens only once the buffer is decoded
       * and ready (set in the load callback below), so fetch/decode
       * time never consumes the speech-drain / resume window. */
      var deadline = null;
      var resumeKicked = false;
      var resolveAttempt = null;
      var handle = {
        started: false, startedAt: 0, durationMs: 0, promise: null, claimKey: attemptKey,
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
          if (dominant) {
            dominantSources = dominantSources.filter(function (x) { return x !== src; });
          }
        }
        if (current === handle) current = null;
      }
      /* Silent abort of a not-yet-started attempt: nothing
       * sounds, the slot stays unclaimed. A STARTED attempt
       * is never aborted (see tryStart's guard). */
      function abort() {
        if (settled) { release(); return; }
        if (handle.started) {
          settled = true; clearDefer(); resolveAttempt(true);
          return;
        }
        settled = true;
        clearDefer();
        release();
        registerOwed(attemptKey, bufferReady, sawRunning,
          owedSuppressed, handle.started);
        resolveAttempt(false);
      }
      function fade(fadeSeconds) {
        /* An explicit fade ends the song's window: it
         * suppresses (and clears) any owed retry — a
         * faded song never resurrects. */
        owedSuppressed = true;
        owedKey = null;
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
        /* A dominant attempt is never aborted by a new speech
         * token: the move lifecycle bumps the token at every
         * move entry (stopSpeech), and the song a correct
         * answer started must survive the moves it
         * accompanies, pending or sounding. Every other
         * hard blocker still applies to it. */
        return (state.speechToken !== speechTokenAtCall && !dominant) ||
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
      /* The bounded wait: stay live — deadline extended to
       * the holder's own end plus the deferral window, capped
       * from this attempt — and start once the way clears.
       * True means the attempt keeps waiting. */
      function waitingForSongs() {
        var holdEnd = priority ? otherSongsEndEstimate(jingle) : songFloorEnd();
        if (preempt && priorityHolderEnd(jingle) <= Date.now()) {
          /* No priority holder: the non-priority songs were
           * the only wait — close them (fade + claim) and
           * start at once (the floor note's mirror rule).
           * Speech is untouched by the close, so a sounding
           * counting/narration tail still holds this attempt
           * in the wait below. */
          closeOtherSongs(jingle);
          holdEnd = 0;
        }
        if (!speechBusy() && holdEnd <= Date.now()) return false;
        if (holdEnd > Date.now()) {
          var extended = Math.min(holdEnd + JINGLE_DEFER_MS,
            attemptBegan + SONG_WAIT_CAP_MS);
          if (extended > deadline) deadline = extended;
        }
        if (Date.now() >= deadline) { abort(); return true; }
        schedulePoll();
        return true;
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
        /* A started attempt stands down the defer machinery:
         * a re-entry (poll / kicked resume) would find the
         * attempt's OWN source in the wait below and hold the
         * sounding song "waiting" until the deadline aborted
         * it live — the doubled-song orphan (the full account
         * is song-single-instance.test.cjs's header). */
        if (settled || handle.started) return;
        if (conditionsBroken()) { abort(); return; }
        if (state.audioCtx && state.audioCtx.state === 'running') sawRunning = true;
        if (!state.audioCtx || state.audioCtx.state !== 'running') {
          /* Suspended/interrupted context: kick the bounded
           * resume and stay live within the window; abort
           * unclaimed if it never comes back. */
          kickResume();
          if (deadline !== null && Date.now() >= deadline) { abort(); return; }
          schedulePoll();
          return;
        }
        /* Songs never overlap, in either direction: the
         * wait above holds this attempt on the holder's own
         * bound, and the start lands only once it lifts. */
        if (waitingForSongs()) return;
        if (Date.now() > deadline) { abort(); return; }
        startNow();
      }
      /* The start itself: source and gain on the shared
       * context, the claim (a song's — a cue takes none at
       * its start), the start signal to the waiter. */
      function startNow() {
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
          handle.startedAt = Date.now();
          handle.durationMs = Math.round((bufferReady.duration || 0) * 1000);
          if (!cueMode) markPlayed(attemptKey);
          markProven();
          /* The arrival song's start is its visit's
           * demonstrated playback: repaint the toggle at
           * the moment it lands, so a face the visit cap
           * (see visitSongUnproven) held at 'loading'
           * lifts with the sound itself, not at the next
           * unrelated repaint. Only the owed jingle — the
           * arrival song — has a face waiting on its
           * start; every other jingle's starts already
           * ride their own paths' paints. */
          if (owedOnUnlock) { updateSoundToggle(); paintStatus(); }
          src.onended = function () { settled = true; clearDefer(); release(); };
          state.clipSources.push(src);
          if (dominant) dominantSources.push(src);
          var startClock = audioClock();
          src.start();
          watchStartedSong(startClock, {
            live: function () { return !settled && current === handle; },
            stop: function () { try { src.stop(); } catch (e) {} },
            settle: function () {
              settled = true; clearDefer(); release();
            }
          });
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
    /* The sound judge's probes (solve-sound-judge.js):
     * loadReady settles the song's load WITHOUT playing
     * or claiming — the same bounded loadBuffer play()
     * rides — and bufferReady reports a buffer already in
     * hand. A probe is not a trigger: warming rules apply
     * unchanged (never claims the exercise slot). */
    function loadReady() {
      var ctx = ensureAudioCtx();
      if (!ctx || ctx.state === 'closed') return Promise.resolve(false);
      return loadBuffer(ctx).then(function (decoded) { return !!decoded; });
    }
    var jingle = { play: play, warm: warm, fade: fadeCurrent, close: close,
      interrupt: interrupt, loadReady: loadReady, retryOwed: retryOwed,
      bufferReady: function () { return !!buffer; },
      played: played, playing: playing, sounding: sounding,
      attempt: function () { return current; },
      scopedExercise: function () { return exerciseId; },
      floorEndEstimate: floorEndEstimate,
      scopeExercise: scopeExercise, unclaim: unclaim };
    allJingles.push(jingle);
    if (priority) priorityJingles.push(jingle);
    return jingle;
  }

  var tenInOneJingle = createJingle(TEN_IN_ONE_URL, TEN_IN_ONE_SESSION_KEY, 'ten-in-one');
  var stillTenJingle = createJingle(STILL_TEN_URL, STILL_TEN_SESSION_KEY, 'still-ten');
  var hereToStayJingle = createJingle(HERE_TO_STAY_URL, HERE_TO_STAY_SESSION_KEY, 'here-to-stay');
  var findOutWhyJingle = createJingle(FIND_OUT_WHY_URL, FIND_OUT_WHY_SESSION_KEY,
    'find-out-why', { fadeSec: FIND_OUT_WHY_FADE_SEC, cancelSec: FIND_OUT_WHY_FADE_SEC,
      closeOnFade: true, owedOnUnlock: true });
  var lookAgainJingle = createJingle(LOOK_AGAIN_URL, LOOK_AGAIN_SESSION_KEY, 'look-again');

  /* The inverse pair's song family: the one declared mapping
   * from an inverse stage (its operation) to its clip names —
   * the direction phrase that cues the stage's counting and
   * the label that names the stage at its end. The instances
   * are ordinary createJingle jingles like the five songs
   * above; only this mapping, the interval table below and
   * the reversed arrangement's playlist are inverse-specific,
   * and they are data, not a second playback path. An unknown
   * (kind, operation) pair resolves to no jingle, and every
   * surface below then no-ops. The operation keys are the
   * journey's own vocabulary — the subtraction stage's
   * exercise operation is 'cancellation', the operation name
   * the controllers and the progression use everywhere (the
   * CountingPlan 'subtraction' literal is a different,
   * plan-level vocabulary and never reaches here). */
  var INVERSE_CUE_KEYS = {
    addition: { phrase: 'now-we-go-up', label: 'addition-goes-up' },
    cancellation: { phrase: 'now-we-go-down', label: 'subtraction-goes-down' }
  };
  /* Every interval the family sings, in seconds into the one
   * recording (audio/now-we-go-up-down-single-d.mp3, 18.77s):
   * the phrases and labels are the middle repetitions (clean
   * air on both sides), and each segment is the stage's whole
   * half of the song — its three phrases and its label — as
   * ONE slice, so the label is heard again as the segment's
   * last line exactly as recorded. Measured off the isolated
   * vocal of the shipped file; the map and its proof live
   * with the recording's cue sheet (SINGLE-FILE-MAP.md). */
  var INVERSE_SLICES = {
    addition: { phrase: [2.80, 4.19], label: [6.81, 8.68], segment: [0.585, 8.66] },
    cancellation: { phrase: [11.50, 13.58], label: [15.98, 17.98], segment: [9.375, 17.97] }
  };
  /* The full song in the reversed order (subtraction leads):
   * the recording's own intervals in the flipped sequence,
   * with the join after each (a crossfade's seconds, or a
   * hair for the hard joins) — the arrangement approved as
   * flipped v7, whose beat gaps match the original's within
   * 5ms (line end -> clap 0.145s, clap -> clap 0.285s,
   * clap -> next line 0.295s). The render is sample math on
   * the decoded recording (equal-power joins), produced once
   * and cached; the addition-led full song needs no render —
   * it is the recording itself. */
  var INVERSE_FLIPPED_SEGMENTS = [
    [0, 0.585], [8.90, 18.01], [8.66, 9.375],
    [0.585, 8.66], [8.66, 9.34], [17.97, 18.77]
  ];
  var INVERSE_FLIPPED_JOINS = [0.08, 0.05, 0.005, 0.005, 0.06];
  var INVERSE_SONG_URL = songEntry('now-we-go-up-down').url;
  var INVERSE_SONG_CLAIM = songEntry('now-we-go-up-down').claim;
  var INVERSE_SONG_STEM = INVERSE_SONG_URL.indexOf('audio/') === 0 &&
      INVERSE_SONG_URL.slice(-4) === '.mp3'
    ? INVERSE_SONG_URL.slice('audio/'.length, INVERSE_SONG_URL.length - '.mp3'.length)
    : null;

  /* One recording, fetched and decoded once for a whole
   * song family: adoption from the early preload first
   * (exactly as createJingle.loadBuffer adopts a song), the
   * force-cache fetch as the fallback, and a failed load
   * never latches — the next attempt retries. Both sliced
   * families (the inverse pair's song below and the Power
   * lesson's, further down) hold their master through this
   * one mechanism: a family is a url, a preload stem and its
   * declared tables, never a second loader. */
  function createSongMaster(url, stem) {
    var master; // undefined: not loaded; null: failed
    var masterLoad = null;
    function fetchMaster(ctx) {
      return fetch(url, { cache: 'force-cache' }).then(function (r) {
        if (!r.ok) throw new Error(url + ' fetch ' + r.status);
        return r.arrayBuffer();
      }).then(function (buf) { return ctx.decodeAudioData(buf); });
    }
    /* Where the recording comes from: the early preload's
     * adopted decode first, the force-cache fetch as the
     * fallback (a preload miss or failure falls through to
     * it). Null when neither route exists in this realm. */
    function acquire(ctx) {
      var takeSong = stem && window.QuestClipPreload &&
        window.QuestClipPreload.takeSong;
      var early = null;
      try { early = takeSong ? window.QuestClipPreload.takeSong(stem) : null; }
      catch (e) { early = null; }
      if (early) {
        return early.then(function (result) {
          if (result && result.decoded) return result.decoded;
          if (result && result.buffer) return ctx.decodeAudioData(result.buffer);
          return fetchMaster(ctx);
        }, function () { return fetchMaster(ctx); });
      }
      if (typeof fetch !== 'function') return null;
      return fetchMaster(ctx);
    }
    function load(ctx) {
      if (master) return Promise.resolve(master);
      if (masterLoad) return masterLoad;
      if (!ctx || typeof ctx.decodeAudioData !== 'function') {
        return Promise.resolve(null);
      }
      var acquired = acquire(ctx);
      if (!acquired) return Promise.resolve(null);
      var thisLoad = acquired.then(function (decoded) {
        if (masterLoad === thisLoad) {
          master = decoded; masterLoad = null;
        }
        return decoded;
      }, function () {
        if (masterLoad === thisLoad) {
          master = null; masterLoad = null;
        }
        return null;
      });
      masterLoad = thisLoad;
      return thisLoad;
    }
    /* One interval of the recording as its own buffer, cut
     * the way sliceNumberClip cuts a number out of its
     * sprite: identical samples, no re-encode, no second
     * file. */
    function slice(ctx, masterBuffer, startSec, endSec) {
      try {
        var rate = masterBuffer.sampleRate;
        var start = Math.max(0, Math.floor(startSec * rate));
        var end = Math.min(masterBuffer.length, Math.ceil(endSec * rate));
        if (end <= start) return null;
        var cut = ctx.createBuffer(masterBuffer.numberOfChannels, end - start, rate);
        for (var ch = 0; ch < masterBuffer.numberOfChannels; ch++) {
          cut.copyToChannel(
            masterBuffer.getChannelData(ch).subarray(start, end), ch);
        }
        return cut;
      } catch (e) { return null; }
    }
    return { load: load, slice: slice };
  }
  var inverseMasterStore = createSongMaster(INVERSE_SONG_URL, INVERSE_SONG_STEM);
  function loadInverseMaster(ctx) { return inverseMasterStore.load(ctx); }
  function sliceInverseBuffer(ctx, master, startSec, endSec) {
    return inverseMasterStore.slice(ctx, master, startSec, endSec);
  }
  var inverseFlipped = undefined; // undefined: not rendered; null: failed
  /* The reversed full song, rendered once from the decoded
   * recording per the playlist above: each interval placed
   * at its accumulated offset, the joins overlapped with
   * equal-power gains (quarter-sine in, quarter-cosine out —
   * the joins the approved render was built with). */
  function renderInverseFlipped(ctx, master) {
    if (inverseFlipped !== undefined) return inverseFlipped;
    try {
      var rate = master.sampleRate;
      var segs = INVERSE_FLIPPED_SEGMENTS.map(function (seg) {
        var start = Math.max(0, Math.floor(seg[0] * rate));
        var end = Math.min(master.length, Math.ceil(seg[1] * rate));
        return { start: start, length: Math.max(0, end - start) };
      });
      var joins = INVERSE_FLIPPED_JOINS.map(function (sec) {
        return Math.round(sec * rate);
      });
      var total = 0;
      segs.forEach(function (seg, i) {
        total += seg.length - (i < joins.length ? joins[i] : 0);
      });
      if (total <= 0) { inverseFlipped = null; return null; }
      var out = ctx.createBuffer(master.numberOfChannels, total, rate);
      for (var ch = 0; ch < master.numberOfChannels; ch++) {
        var srcData = master.getChannelData(ch);
        var dstData = out.getChannelData(ch);
        var at = 0;
        segs.forEach(function (seg, i) {
          var fadeIn = i > 0 ? joins[i - 1] : 0;
          var fadeOut = i < joins.length ? joins[i] : 0;
          for (var j = 0; j < seg.length; j++) {
            var g = 1;
            if (fadeIn && j < fadeIn) {
              g = Math.sin((j / fadeIn) * Math.PI / 2);
            }
            if (fadeOut && j >= seg.length - fadeOut) {
              var outGain = Math.cos(
                ((j - (seg.length - fadeOut)) / fadeOut) * Math.PI / 2);
              if (outGain < g) g = outGain;
            }
            dstData[at + j] += srcData[seg.start + j] * g;
          }
          at += seg.length - fadeOut;
        });
      }
      inverseFlipped = out;
      return out;
    } catch (e) { inverseFlipped = null; return null; }
  }
  function inverseSliceLoader(operation, kind) {
    return function (ctx) {
      return loadInverseMaster(ctx).then(function (master) {
        if (!master) return null;
        var range = INVERSE_SLICES[operation][kind];
        return sliceInverseBuffer(ctx, master, range[0], range[1]);
      });
    };
  }
  function inverseFullLoader(lead) {
    return function (ctx) {
      return loadInverseMaster(ctx).then(function (master) {
        if (!master) return null;
        return lead === 'addition' ? master
          : renderInverseFlipped(ctx, master);
      });
    };
  }
  /* The family's jingles: phrases are cues (one per counted
   * step, replayable), labels and segments are songs (the
   * ordinary once-per-exercise claim), the full songs are
   * cues (one per speak-button press, replayable) — and all
   * of them are priority, holding the song floor while they
   * sound. The full songs alone are also preempting (Matt,
   * 2026-12-27): they are the family's one deliberate user
   * tap, so a press fades a sounding celebration song and
   * starts at once instead of queueing behind it; the
   * automatic cues keep the wait. Claim keys are built from
   * the clip names, never spelled out a second time. */
  var inverseCueJingles = {};
  Object.keys(INVERSE_CUE_KEYS).forEach(function (operation) {
    ['phrase', 'label', 'segment'].forEach(function (kind) {
      var key = kind === 'segment' ? 'inverse-segment-' + operation
        : INVERSE_CUE_KEYS[operation][kind];
      inverseCueJingles[kind + ':' + operation] = createJingle(
        INVERSE_SONG_URL, 'mathachoo:' + key + '-played:', key, {
          priority: true,
          mode: kind === 'phrase' ? 'cue' : 'song',
          bufferLoader: inverseSliceLoader(operation, kind)
        });
    });
  });
  var inverseSongJingles = {};
  ['addition', 'cancellation'].forEach(function (lead) {
    inverseSongJingles[lead] = createJingle(
      INVERSE_SONG_URL, INVERSE_SONG_CLAIM + lead + ':', 'now-we-go-up-down', {
        priority: true, preempt: true, mode: 'cue',
        bufferLoader: inverseFullLoader(lead)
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
  function eachInverseSong(fn) {
    Object.keys(inverseSongJingles).forEach(function (lead) {
      fn(inverseSongJingles[lead]);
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
  function playInverseSong(lead) {
    var jingle = inverseSongJingles[lead];
    return jingle ? jingle.play() : null;
  }
  function inverseSongPlaying(lead) {
    var jingle = inverseSongJingles[lead];
    return jingle ? jingle.playing() : false;
  }
  /* Fade the one full inverse song, by lead: the speak
   * button's graceful restart surface (a re-press fades the
   * sounding replay out on the jingle's own fade, then
   * starts it again). Targeted, unlike fadeInverseCues —
   * a restart must never touch the stage cues. */
  function fadeInverseSong(lead) {
    var jingle = inverseSongJingles[lead];
    if (jingle) jingle.fade();
  }
  function fadeInverseCues() {
    eachInverseCue(function (jingle) { jingle.fade(); });
    eachInverseSong(function (jingle) { jingle.fade(); });
  }
  /* A committed answer closes the stage cues' windows, like
   * every move/opening song's. The full songs are NOT closed:
   * they are the completed pair's replay, not a move song —
   * Look Again's celebration lifecycle is the precedent —
   * and their button only exists after the commitment. */
  function closeInverseCues() {
    eachInverseCue(function (jingle) { jingle.close(); });
  }
  function interruptInverseCues() {
    eachInverseCue(function (jingle) { jingle.interrupt(); });
    eachInverseSong(function (jingle) { jingle.interrupt(); });
  }

  /* The Power of Ten lesson's song family: the one declared
   * mapping from a lesson question (its operation) to its
   * clip names — the piece the lesson sings when that
   * question is answered — exactly the inverse family's
   * shape. The instances are ordinary createJingle jingles
   * like the inverse family's; only this mapping, the
   * interval table below and the one full-song jingle are
   * power-specific, and they are data, not a second playback
   * path. An unknown (kind, operation) pair resolves to no
   * jingle, and every surface below then no-ops. The
   * operation keys are the journey's own vocabulary, as for
   * the inverse family — the subtraction lesson's exercise
   * operation is 'cancellation' — and the question kinds are
   * the lesson panel's own beat names (question1,
   * question2). */
  var POWER_CUE_KEYS = {
    addition: { question1: 'make-a-ten', question2: 'add-the-rest' },
    cancellation: { question1: 'find-a-ten', question2: 'take-the-rest' }
  };
  /* Every interval the family sings, in seconds into the one
   * recording (audio/make-a-ten.mp3, 21.31s): the first pass
   * only, addition half first — each operation's two pieces
   * are its two question answers in order, cut on the
   * verified word boundaries of the shipped file (Matt's
   * ear, word by word, 2026-12-28). */
  var POWER_SLICES = {
    addition: { question1: [0.44, 5.26], question2: [5.26, 10.52] },
    cancellation: { question1: [10.52, 15.78], question2: [15.78, 21.31] }
  };
  /* The family's choreography cues (Matt, 2026-12-28):
   * declared song-time -> movement data, the way POWER_SLICES
   * is declared timing data. Each entry is [seconds into the
   * piece, move]; a move names what the lyric is reinforcing
   * at that moment — 'ten' the bridge's ten, 'split' the
   * operand splitting into its parts, 'part' the part that
   * crosses to make the ten, 'rest' the remainder, 'done'
   * the result. power-of-ten.js resolves each move to the
   * lesson's live elements (panel numbers and board cars)
   * and dances them on the shared depth arc (depth.css) —
   * the composition meaning stays in the lesson's own
   * choreography; the cues only deepen it, on the lyric.
   * The offsets sit on the chant's even phrasing (two lines
   * per piece, two phrases per line) inside the ear-verified
   * slice boundaries above — rhythmic placement, tunable
   * here alone. The song's cue list is DERIVED: the two
   * pieces' cues at their offsets within the operation's
   * own part, never restated, so the Speak replay
   * re-performs exactly the pieces' dances on the part's
   * own clock. */
  var POWER_CUES = {
    question1: [
      [0.1, 'ten'],   /* "Make/Find a ten" — the goal ten */
      [1.1, 'split'], /* "split the small one" — operand + parts */
      [2.4, 'part'],  /* "Add/Take the part" — the part crosses */
      [3.5, 'ten']    /* "we made/found a ten" — the ten lands */
    ],
    question2: [
      [0.1, 'rest'],  /* "Add/Take the rest" — remainder + cars */
      [1.6, 'done'],  /* "all done" — the result */
      [2.7, 'done'],  /* "We did it, hooray" — the result, again */
      [3.9, 'ten']    /* "a ten!" — the ten, celebrated */
    ]
  };
  function powerCues(kind, operation) {
    if (kind === 'question1' || kind === 'question2') {
      return POWER_CUES[kind].map(function (cue) { return cue.slice(); });
    }
    if (kind === 'song' && POWER_SLICES[operation]) {
      var out = [];
      var partStart = POWER_SLICES[operation].question1[0];
      ['question1', 'question2'].forEach(function (k) {
        var start = POWER_SLICES[operation][k][0] - partStart;
        POWER_CUES[k].forEach(function (cue) {
          out.push([start + cue[0], cue[1]]);
        });
      });
      return out.sort(function (a, b) { return a[0] - b[0]; });
    }
    return null;
  }
  var POWER_SONG_URL = songEntry('make-a-ten').url;
  var POWER_SONG_CLAIM = songEntry('make-a-ten').claim;
  var POWER_SONG_STEM = POWER_SONG_URL.indexOf('audio/') === 0 &&
      POWER_SONG_URL.slice(-4) === '.mp3'
    ? POWER_SONG_URL.slice('audio/'.length, POWER_SONG_URL.length - '.mp3'.length)
    : null;
  var powerMasterStore = createSongMaster(POWER_SONG_URL, POWER_SONG_STEM);
  function powerSliceLoader(operation, kind) {
    return function (ctx) {
      return powerMasterStore.load(ctx).then(function (master) {
        if (!master) return null;
        var range = POWER_SLICES[operation][kind];
        return powerMasterStore.slice(ctx, master, range[0], range[1]);
      });
    };
  }
  /* The Speak replay's loader: the operation's own part
   * of the recording — its two pieces back to back, cut
   * from the same decoded master through the same slice
   * mechanism as the pieces. The whole recording is never
   * a started buffer: the other operation's verses are
   * not in the replay (Matt, 2026-12-30). */
  function powerSongLoader(operation) {
    return function (ctx) {
      return powerMasterStore.load(ctx).then(function (master) {
        if (!master) return null;
        var range = [POWER_SLICES[operation].question1[0],
          POWER_SLICES[operation].question2[1]];
        return powerMasterStore.slice(ctx, master, range[0], range[1]);
      });
    };
  }
  /* The family's jingles: the pieces are cues (one per
   * answered question, replayable — a question re-asked
   * after a failed move is answered again, and that tap
   * sings again), each operation's replay is a cue (one
   * per speak-button press, replayable) — and all of them
   * are priority, holding the song floor while they sound,
   * and dominant, outranking the move lifecycle while they
   * sound (see the family's note in the createJingle
   * header). The replays alone are also preempting (Matt,
   * 2026-12-28, as for the inverse family's speak): the
   * speak tap is the family's one deliberate user tap, so
   * a press fades a sounding celebration song and starts
   * at once instead of queueing behind it; the automatic
   * pieces keep the wait. Claim keys are built from the
   * clip names, never spelled out a second time. */
  var powerCueJingles = {};
  Object.keys(POWER_CUE_KEYS).forEach(function (operation) {
    ['question1', 'question2'].forEach(function (kind) {
      var key = POWER_CUE_KEYS[operation][kind];
      powerCueJingles[kind + ':' + operation] = createJingle(
        POWER_SONG_URL, 'mathachoo:' + key + '-played:', key, {
          priority: true, mode: 'cue', dominant: true,
          bufferLoader: powerSliceLoader(operation, kind)
        });
    });
  });
  var powerSongJingles = {};
  Object.keys(POWER_SLICES).forEach(function (operation) {
    powerSongJingles[operation] = createJingle(
      POWER_SONG_URL, POWER_SONG_CLAIM + operation + ':', 'make-a-ten', {
        priority: true, preempt: true, mode: 'cue', dominant: true,
        bufferLoader: powerSongLoader(operation)
      });
  });
  function powerSong(operation) {
    return powerSongJingles[operation] || null;
  }
  function eachPowerSong(fn) {
    Object.keys(powerSongJingles).forEach(function (operation) {
      fn(powerSongJingles[operation]);
    });
  }
  function powerCue(kind, operation) {
    return powerCueJingles[kind + ':' + operation] || null;
  }
  function eachPowerCue(fn) {
    Object.keys(powerCueJingles).forEach(function (slot) {
      fn(powerCueJingles[slot]);
    });
  }
  function playPowerCue(kind, operation) {
    var jingle = powerCue(kind, operation);
    return jingle ? jingle.play() : null;
  }
  function warmPowerCue(kind, operation) {
    var jingle = powerCue(kind, operation);
    if (jingle) jingle.warm();
  }
  function powerCuePlayed(kind, operation) {
    var jingle = powerCue(kind, operation);
    return jingle ? jingle.played() : false;
  }
  function powerCuePlaying(kind, operation) {
    var jingle = powerCue(kind, operation);
    return jingle ? jingle.playing() : false;
  }
  function playPowerSong(operation) {
    var jingle = powerSong(operation);
    return jingle ? jingle.play() : null;
  }
  function powerSongPlaying(operation) {
    var jingle = powerSong(operation);
    return jingle ? jingle.playing() : false;
  }
  /* Whether the family's song is dominant right now — a
   * piece or the full song pending or sounding. The move
   * sounds' gates (playFragment's counting gate below, the
   * little sounds in quest-sounds.js, the lesson's own
   * tones in power-of-ten.js) all read this one predicate:
   * while it holds, the song is the only thing that sounds,
   * and the board counts and moves in silence. It is false
   * whenever the family is silent, so every gated sound
   * behaves exactly as before outside the song. */
  function powerSounding() {
    var replaySounding = false;
    eachPowerSong(function (jingle) {
      if (jingle.playing()) replaySounding = true;
    });
    if (replaySounding) return true;
    var sounding = false;
    eachPowerCue(function (jingle) {
      if (jingle.playing()) sounding = true;
    });
    return sounding;
  }
  /* Fade an operation's replay song: the speak button's
   * graceful restart surface (a re-press fades the sounding
   * replay out on the jingle's own fade, then starts it
   * again). Targeted — a restart must never touch the
   * question pieces. It is the family's only TARGETED fade
   * surface: the family is dominant, so it stands on none of
   * the shared move-lifecycle surfaces below (fadeJingles,
   * closeSongWindows, interruptSongWindows) — a committed
   * answer no longer closes the pieces' windows either,
   * because in this lesson the committed answer IS the
   * pieces' trigger, and its own move must not be able to
   * silence what it started. The one shared surface that
   * DOES reach the family is the leave door
   * (leaveSongWindows): leaving an exercise is not a move
   * within it. */
  function fadePowerSong(operation) {
    var jingle = powerSong(operation);
    if (jingle) jingle.fade();
  }
  /* Fade the whole Power family — every piece and both
   * operations' replays, sounding or still pending (a
   * pending attempt aborts outright at its handle's fade).
   * The leave door's dominant half; never a move surface. */
  function fadePowerFamily() {
    eachPowerCue(function (jingle) { jingle.fade(); });
    eachPowerSong(function (jingle) { jingle.fade(); });
  }

  /* Point every jingle at the exercise now being played. The
   * controllers call this on every committed-move computation
   * with the journey's active exercise id (see the claim-key
   * note in createJingle): the first eligible move of each
   * exercise may play each move song once, each exercise's
   * beginning may play the start song once, the celebration of
   * each exercise may play Look Again once, an inverse stage's
   * end may play its label and segment once each (the phrase
   * and the full songs are cues — the scope keys their closed
   * windows, not a claim), a Power lesson's pieces and its
   * full song are cues in the same way, and a restored
   * exercise keeps the claims it already made. */
  function setJingleExercise(id) {
    tenInOneJingle.scopeExercise(id);
    stillTenJingle.scopeExercise(id);
    hereToStayJingle.scopeExercise(id);
    findOutWhyJingle.scopeExercise(id);
    lookAgainJingle.scopeExercise(id);
    eachInverseCue(function (jingle) { jingle.scopeExercise(id); });
    eachInverseSong(function (jingle) { jingle.scopeExercise(id); });
    eachPowerCue(function (jingle) { jingle.scopeExercise(id); });
    eachPowerSong(function (jingle) { jingle.scopeExercise(id); });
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
  /* The celebration Sing's replay door (2026-12-31): a
   * deliberate replay of the closing song from the top is
   * a fresh attempt, exactly as the visit's fresh attempt
   * is — the exercise's once-per-exercise claim is the
   * guard against duplicate TRIGGERS, not against the
   * child asking to hear the celebration again. Only the
   * celebration replay hooks call this. */
  function resetLookAgainClaim() { lookAgainJingle.unclaim(); }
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
   * before any counted move never sings its phrase or its
   * stage-end label: the cues belong to counted movement,
   * and the commitment closed their windows like every
   * other song's. The full inverse songs are not closed —
   * they are
   * the completed pair's replay, not a move/opening song.)
   * The Power lesson's family is NOT closed here either —
   * it is dominant (see its note above): in that lesson the
   * committed answer is the pieces' own trigger, so a
   * commitment must never close, fade or interrupt what it
   * just started. Look Again is not a move/opening song —
   * its celebration lifecycle is untouched. The claim lands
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
  /* The in-flight opening-song attempt's handle, or null: a
   * caller that finds play() refused because an attempt is
   * already live (the word page's first-tap rescue, when the
   * tap lands inside the arrival attempt's window) gates on
   * THIS handle instead — the attempt starts on the now-running
   * context or settles at its deadline, and either way the
   * waiter hears the outcome. */
  function findOutWhyLoaded() { return findOutWhyJingle.loadReady(); }
  function lookAgainLoaded() { return lookAgainJingle.loadReady(); }
  /* The transport clock, for the sound judge's song
   * probe: is the context running, and is its clock
   * actually advancing — the difference between a song
   * that started and a song that is playing. */
  function audioClock() {
    var ctx = state.audioCtx;
    if (!ctx) return { state: 'none', currentTime: 0, sounding: false };
    return { state: ctx.state, currentTime: ctx.currentTime,
      sounding: findOutWhyJingle.sounding() };
  }
  function findOutWhyAttempt() { return findOutWhyJingle.attempt(); }
  function findOutWhyPlaying() { return findOutWhyJingle.playing(); }
  function findOutWhySounding() { return findOutWhyJingle.sounding(); }
  function playLookAgain() { return lookAgainJingle.play(); }
  function warmLookAgain() { lookAgainJingle.warm(); }
  function fadeLookAgain() { lookAgainJingle.fade(); }
  function lookAgainPlayed() { return lookAgainJingle.played(); }
  function lookAgainPlaying() { return lookAgainJingle.playing(); }
  /* Continuation, new narration, mute, navigation and page
   * hiding interrupt whichever jingle is sounding — except
   * the Power lesson's family, which is dominant and stands
   * on no shared surface (see its note above): the move
   * lifecycle reaches this sweep at every move entry
   * (beginMove), and the piece the answer started must play
   * through the moves it accompanies. */
  function fadeJingles() { fadeTenInOne(); fadeStillTen(); fadeHereToStay(); fadeLookAgain(); fadeFindOutWhy(); fadeInverseCues(); }

  /* The leave door (Matt, 2026-12-31): the ONE surface
   * every leave action invokes — the new-problem deal, the
   * review advance into the pattern view, the pattern
   * return visit, pagehide. A leave is not a move: the
   * exercise being left is over, so EVERY song fades,
   * the dominant Power family included (its pieces and
   * its Speak replay), and a song attempt still pending
   * at the tap aborts outright at its handle's fade —
   * a Speak pressed in the same breath as Next can never
   * start its replay over the next exercise. Dominance
   * protects the family from the move lifecycle alone
   * (fadeJingles, closeSongWindows, interruptSongWindows,
   * stopSpeech's sweep); it was never a licence to sing
   * across a leave, and before this door no leave path
   * reached the family at all — the replay played out
   * its full length over the next exercise. */
  function leaveSongWindows() {
    fadeJingles();
    fadePowerFamily();
  }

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
    var counting = frag.indexOf('num-') === 0 && !p.noSpeechFallback;
    /* The Power lesson's song is dominant (Matt, 2026-12-28):
     * while a piece or the full song sounds, a counting
     * fragment — a move sound, one of the sequence sounds
     * the board makes under the lesson's choreography —
     * does not start at all. It resolves exactly as a
     * cancelled fragment does, so the sequence counts
     * visually in silence and nothing is faded or disturbed
     * on the way. Sentence narration (noSpeechFallback:
     * the victory sentence, the keypad speaker, the
     * try-again phrases) is not a move sound and keeps its
     * ordinary path below. */
    if (counting && powerSounding()) {
      return Promise.resolve({ started: false, failed: true, cancelled: true, retryNextPair: false });
    }
    /* New narration supersedes the jingles: fade them out
     * promptly rather than ever overlapping speech. */
    fadeJingles();
    if (counting && state.sequencePolicy === 'silent') {
      return Promise.resolve({ started: false, failed: true, retryNextPair: false });
    }
    /* The tap-dedupe claim moves to this fragment: any prior
     * fragment's claim is superseded (its release waiters
     * fire), and this fragment's claim is held until the
     * finish below — natural end, cut, or failure to start
     * (a fragment that never sounded releases at once there,
     * so a silent tap never latches the claim). Callers who
     * dedupe (the keypad's tap entry) never reach this call
     * for a fragment whose claim is already held. */
    var fragKey = p.kind + ':' + frag;
    var fragGuard = tapGuard();
    var tapClaim = fragGuard ? fragGuard.claim(fragKey) : null;
    return new Promise(function (resolve) {
      var finished = false, started = false, src = null;
      var watchdog = null, retryNextPair = false;
      var deadline = Date.now() + START_BUDGET_MS;
      function remaining() { return Math.max(0, deadline - Date.now()); }
      function finish(failed, abort) {
        if (finished) return;
        finished = true;
        if (fragGuard) fragGuard.release(tapClaim);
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
  /* The visit truth (Matt's device report, 2026-12-31,
   * 21:42 — open the app, tap Play, tap Solve, the
   * pattern page comes up): the painted state below
   * derives from the decoded voices alone, so a pattern
   * visit whose song attempt had died against a locked
   * context still painted 'ready' — the WORKING face
   * over total silence, the visit's one sound never
   * having entered the derivation. While a visit-scoped
   * attempt stands unproven — never started, never
   * played out — the visit has demonstrated nothing, and
   * the state caps at 'loading' (the face that means
   * "not yet", whose tap hurries): the song starting,
   * playing out, or the scope moving on to the dealt
   * exercise lifts the cap, and no other scope is ever
   * capped. The proof watch above remains the demotion
   * path for a context that wedges AFTER a gesture;
   * this cap is the pre-gesture truth it cannot see. */
  function visitSongUnproven(){
    if(!findOutWhyJingle||!findOutWhyJingle.scopedExercise)return false;
    var scope=findOutWhyJingle.scopedExercise();
    if(!scope||scope.indexOf('visit-')!==0)return false;
    if(findOutWhyJingle.played())return false;
    var att=findOutWhyJingle.attempt();
    return !(att&&att.started);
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
    return visitSongUnproven()?'loading':'ready';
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
    if(st==='unavailable'){state.audioDegraded=false;state.audioDegradedShown=false;state.audioNeverStarted=false;resetAudio();retrySpritesNow();updateSoundToggle();return 'retry';}
    var ctx=state.audioCtx;
    /* A channel a plain resume has already refused — or
     * one sitting in iOS's 'interrupted' state — is not
     * hurried: hurrying re-asks the wedged thing and the
     * tap after it fails the same way (Matt, 2026-12-31:
     * the 2nd and 3rd un-mute did nothing). It takes the
     * reset door, like an unavailable tap. */
    if(ctx&&ctx.state!=='running'&&(state.unlockRefused||ctx.state==='interrupted')){state.audioDegraded=false;state.audioDegradedShown=false;state.audioNeverStarted=false;resetAudio();retrySpritesNow();updateSoundToggle();return 'retry';}
    if(!spritesDecoded()||!ctx||ctx.state!=='running'){resetUnlock();unlockAudio();retrySpritesNow();updateSoundToggle();return 'hurry';}
    return 'mute';
  }
  return {state:state,tapDedupe:tapDedupeFacade,beginMove:beginMove,ensureAudioCtx:ensureAudioCtx,unlockAudio:unlockAudio,resetUnlock:resetUnlock,resetAudio:resetAudio,recoverSound:recoverSound,warmClips:warmClips,waitFor:waitFor,markProven:markProven,markDegraded:markDegraded,stopSpeech:stopSpeech,spritesDecoded:spritesDecoded,anyDecoded:anyDecoded,preloadClips:preloadClips,scheduleSpriteRetry:scheduleSpriteRetry,retrySpritesNow:retrySpritesNow,sliceNumberClip:sliceNumberClip,loadNumberClip:loadNumberClip,loadClip:loadClip,playFragment:playFragment,fragmentBuffer:fragmentBuffer,prepareFragments:prepareFragments,soundState:soundState,paintSoundButton:paintSoundButton,soundTap:soundTap,markSequenceSpeechFailed:markSequenceSpeechFailed,playTenInOne:playTenInOne,warmTenInOne:warmTenInOne,fadeTenInOne:fadeTenInOne,tenInOnePlayed:tenInOnePlayed,tenInOnePlaying:tenInOnePlaying,TEN_IN_ONE_URL:TEN_IN_ONE_URL,playStillTen:playStillTen,warmStillTen:warmStillTen,fadeStillTen:fadeStillTen,stillTenPlayed:stillTenPlayed,stillTenPlaying:stillTenPlaying,STILL_TEN_URL:STILL_TEN_URL,playHereToStay:playHereToStay,warmHereToStay:warmHereToStay,fadeHereToStay:fadeHereToStay,hereToStayPlayed:hereToStayPlayed,hereToStayPlaying:hereToStayPlaying,HERE_TO_STAY_URL:HERE_TO_STAY_URL,playLookAgain:playLookAgain,warmLookAgain:warmLookAgain,fadeLookAgain:fadeLookAgain,lookAgainPlayed:lookAgainPlayed,lookAgainPlaying:lookAgainPlaying,resetLookAgainClaim:resetLookAgainClaim,LOOK_AGAIN_URL:LOOK_AGAIN_URL,playFindOutWhy:playFindOutWhy,warmFindOutWhy:warmFindOutWhy,findOutWhyLoaded:findOutWhyLoaded,lookAgainLoaded:lookAgainLoaded,audioClock:audioClock,fadeFindOutWhy:fadeFindOutWhy,findOutWhyPlayed:findOutWhyPlayed,findOutWhyAttempt:findOutWhyAttempt,findOutWhyPlaying:findOutWhyPlaying,findOutWhySounding:findOutWhySounding,resetFindOutWhyClaim:resetFindOutWhyClaim,FIND_OUT_WHY_URL:FIND_OUT_WHY_URL,FIND_OUT_WHY_FADE_SEC:FIND_OUT_WHY_FADE_SEC,closeTenInOne:closeTenInOne,closeStillTen:closeStillTen,closeHereToStay:closeHereToStay,closeFindOutWhy:closeFindOutWhy,closeSongWindows:closeSongWindows,interruptSongWindows:interruptSongWindows,leaveSongWindows:leaveSongWindows,setJingleExercise:setJingleExercise,playInverseCue:playInverseCue,warmInverseCue:warmInverseCue,inverseCuePlayed:inverseCuePlayed,inverseCuePlaying:inverseCuePlaying,playInverseSong:playInverseSong,inverseSongPlaying:inverseSongPlaying,fadeInverseSong:fadeInverseSong,playPowerCue:playPowerCue,warmPowerCue:warmPowerCue,powerCuePlayed:powerCuePlayed,powerCuePlaying:powerCuePlaying,playPowerSong:playPowerSong,powerSongPlaying:powerSongPlaying,powerCues:powerCues,fadePowerSong:fadePowerSong,powerSounding:powerSounding,START_BUDGET_MS:START_BUDGET_MS};
}
return {create:create};
});
