/* The shared speech transport for Count Solve and Shape
 * Solve: the audio context, the bounded clip loader, the
 * decoded number sprites and phrase clips, and the
 * one-buffer player every Solve speech door rides on.
 * Split out of counting-voices.js at the size cap
 * (2026-12-31, with the first-tap fix): the speech POLICY
 * (chants, names, the one response) stays in
 * counting-voices.js and composes over this machinery,
 * and Shape Solve's door (shapes-voices.js) composes over
 * it too — one transport implementation, never a copy.
 * Load order: this file loads immediately before
 * counting-voices.js on both Solve pages. */
(function (root) {
  'use strict';
  var Manifest = root.CountingNumbers;

  /* The bounded loader: every load the transport issues
   * ALWAYS settles — buffer, genuinely missing, or a
   * bounded transient failure (Matt, 2026-12-30). The
   * failure this guards is the one reading-voices.js and
   * the quest-audio song loader already document for iOS:
   * a decodeAudioData issued on a locked context can stay
   * pending until a gesture, in the worst case
   * indefinitely. Unbounded, that pending promise wedged
   * the transport for the page's life: no sound at all
   * (every retry shared the wedged load), and — because
   * Shape Solve's praise chain awaits phrase loads — a
   * correct answer whose celebration (and its Next) never
   * presented. So a load is raced against
   * LOAD_TIMEOUT_MS; a timeout (or any transient failure)
   * is NEVER latched as missing — the caller clears its
   * entry and the next acquire retries — and it trips a
   * short breaker during which further loads fail fast,
   * so a chain awaiting several clips pays the bound
   * once, not once per clip, before settling into paced
   * silence. Only a genuine HTTP miss (404/410) latches,
   * exactly as a missing clip always has. A decode that
   * lands late, after its caller timed out, still fills
   * the caller's cache through cacheLate: slow is
   * reported, never discarded. One loader per transport. */
  function createBoundedLoader() {
    var LOAD_TIMEOUT_MS = 3000;
    var LOAD_BREAKER_MS = 6000;
    var loadBrokenUntil = 0;

    /* The raw fetch + decode, classified. May itself stay
     * pending (a hung decode); load() owns the bound. */
    function fetchDecoded(c, url, cacheLate) {
      return root.fetch(url)
        .then(function (r) {
          if (!r.ok) {
            var e = new Error('clip fetch ' + r.status + ' ' + url);
            e.missing = r.status === 404 || r.status === 410;
            throw e;
          }
          return r.arrayBuffer();
        })
        .then(function (buf) { return c.decodeAudioData(buf); })
        .then(function (decoded) {
          if (cacheLate) cacheLate(decoded);
          return { buffer: decoded };
        }, function (err) {
          return { missing: !!(err && err.missing), buffer: null };
        });
    }

    /* One bounded acquire on an already-ensured context:
     * resolves {buffer} on success, {missing:true} on a
     * genuine miss, {error:true} on any transient failure
     * or timeout — always within LOAD_TIMEOUT_MS, and at
     * once while the breaker is tripped. */
    function load(c, url, cacheLate) {
      if (Date.now() < loadBrokenUntil) {
        return Promise.resolve({ error: true });
      }
      var raw = fetchDecoded(c, url, cacheLate);
      return Promise.race([raw, new Promise(function (res) {
        setTimeout(function () { res({ timeout: true }); },
          LOAD_TIMEOUT_MS);
      })]).then(function (result) {
        if (result.timeout) {
          loadBrokenUntil = Date.now() + LOAD_BREAKER_MS;
          return { error: true };
        }
        if (result.buffer) loadBrokenUntil = 0;
        return result;
      });
    }

    return { load: load };
  }

  /* The bounded wait on a resume() attempt (the
   * quest-audio transport's own unlock budget): an
   * attempt older than this is given up on wherever it
   * is consulted — see resumeLive in createTransport. */
  var RESUME_WAIT_MS = 800;

  /* The transport: the audio context, the decoded sprites
   * and phrases, and the one-buffer player. The speech
   * policy (create, below) composes chants and responses
   * over it. */
  function createTransport(deps) {
    deps = deps || {};
    var soundOn = deps.soundOn || function () { return true; };
    var getToken = deps.chantToken || function () { return 0; };
    var report = deps.report || function () {}, loader = createBoundedLoader();
    var onSound = deps.onSound || function () {};
    var tapGuard = root.TapSpeechDedupe ? root.TapSpeechDedupe.create() : null, ctx = null; // tapGuard: this transport's dedupe guard instance (tap-speech-dedupe.js; see speakName)
    var sprites = {};   // voice -> decoded sprite AudioBuffer | null
    var spriteLoads = {}; // voice -> Promise
    var slices = {};    // voice:value -> AudioBuffer
    var phrases = {};   // voice:kind -> AudioBuffer | null
    var phraseLoads = {};
    var sources = [], timers = []; // live sources / pacing timers, for stop()
    // First-tap state: the ONE resume attempt, its waiting plays, its stop generation.
    var resumeAttempt = null, pendingPlays = [], stopGen = 0;
    var info = { sprites: 'idle', lastPlan: null }; var sounded = false; // any buffer ever started here — a silent settle's wedge test (Repro 19)
    function note() { report({ sprites: info.sprites, lastPlan: info.lastPlan }); }
    function capable() {
      return !!(root.AudioContext || root.webkitAudioContext) && !!Manifest;
    }
    function resumeLive() {
      /* A resume attempt is usable while it is started,
       * not yet settled, and not yet given up on. The
       * giving-up is a property of the ATTEMPT, not of
       * whoever happens to wait on it: an attempt older
       * than the bounded wait is stale wherever it is
       * consulted. (Repro 20, Matt, 2027-01-01: expiry
       * used to be marked only by whenRunning's race,
       * which only playBuffer reaches — and a silent
       * march never calls playBuffer. A resume() issued
       * gesture-lessly at boot can pend indefinitely on
       * iOS, so the boot attempt stayed "live" for the
       * page's whole life: ensureCtx never issued a
       * fresh resume(), not even inside the un-mute tap
       * or a Hear again tap, the context never ran, and
       * every presentation marched in silence under the
       * LOADING cap. Ageing the attempt here means the
       * next entry point after the bound — a tap's
       * ensureCtx — issues the fresh resume() a gesture
       * can actually land.) */
      return !!(resumeAttempt && !resumeAttempt.settled && !resumeAttempt.expired &&
        Date.now() - resumeAttempt.beganAt <= RESUME_WAIT_MS);
    }

    function ensureCtx() {
      if (!capable()) return null;
      if (!ctx) {
        var Ctor = root.AudioContext || root.webkitAudioContext;
        try { ctx = new Ctor(); } catch (e) { ctx = null; }
      }
      if (ctx && ctx.state !== 'running' && !resumeLive()) {
        /* Track the ONE attempt: a burst of entry points
         * inside one gesture shares it instead of stacking
         * resume() calls, and whenRunning() below waits on
         * exactly this promise. */
        try {
          var r = ctx.resume();
          if (r && typeof r.then === 'function') {
            var attempt = { settled: false, expired: false, beganAt: Date.now(), promise: null };
            attempt.promise = r.then(function () {
              attempt.settled = true;
              return !!(ctx && ctx.state === 'running');
            }, function () {
              attempt.settled = true;
              return false;
            });
            resumeAttempt = attempt;
          } else {
            /* No promise (older engines): the attempt is
             * whatever the state already says. */
            resumeAttempt = { settled: true, expired: false, beganAt: Date.now(),
              promise: Promise.resolve(!!(ctx && ctx.state === 'running')) };
          }
        } catch (e) {}
      }
      return ctx;
    }

    function whenRunning() {
      /* THE FIRST-TAP RULE (Matt, 2026-12-31, Drop 6: the
       * first Hear again tap on a freshly link-entered page
       * was silent, the second spoke). A page arrives behind
       * a locked context — nothing may sound before the
       * first tap, and nothing here tries to defeat that
       * lock. But the first tap IS the unlocking tap, and
       * the sound it asks for must ride it: a play requested
       * while the context is still resuming used to be
       * dropped on the spot (the request reaches the player
       * in a microtask, before the tap's own resume() has
       * landed), so the child learned the button was broken.
       * So speech issued against a resuming context WAITS
       * for the attempt ensureCtx() started, bounded by
       * RESUME_WAIT_MS — the quest-audio transport's own
       * unlock budget — and only a context that is still not
       * running when the bound lapses settles the play in
       * silence. A lapsed attempt is marked expired: later
       * plays in the same chain fail fast instead of each
       * paying the bound, and the next entry point (the
       * next tap) starts a fresh attempt. The bound is
       * the shared RESUME_WAIT_MS — the same one
       * resumeLive ages attempts by, so an attempt
       * nobody waited on goes stale too (Repro 20). */
      if (!ctx) return Promise.resolve(false);
      if (ctx.state === 'running') return Promise.resolve(true);
      if (!resumeLive()) return Promise.resolve(false);
      var attempt = resumeAttempt;
      var timedOut = { timeout: true };
      return Promise.race([attempt.promise, new Promise(function (res) {
        var t = setTimeout(function () { res(timedOut); }, RESUME_WAIT_MS);
        if (t && t.unref) t.unref();
      })]).then(function (r) {
        if (ctx && ctx.state === 'running') return true;
        if (r === timedOut) attempt.expired = true;
        return false;
      });
    }

    /* The reset door (Repros 12/16/17): a context that
     * will not run is closed and dropped (the next
     * ensureCtx replaces it inside the gesture), and
     * in-flight loads are dropped. Decoded buffers are
     * kept — portable across contexts. A running
     * context is left exactly as it is (stickiness). */
    function resetCtx() {
      if (ctx && ctx.state !== 'running') {
        try { ctx.close(); } catch (e) {}
        ctx = null;
      }
      /* A reset forgets pending speech with the context it
       * was waiting on: the attempt is dropped and the stop
       * generation moves, so a play waiting out the old
       * context's resume settles silent, never sounds. */
      resumeAttempt = null;
      pendingPlays = [];
      stopGen++;
      spriteLoads = {};
      phraseLoads = {};
    }

    function loadSprite(voice) {
      if (sprites[voice] !== undefined) return Promise.resolve(sprites[voice]);
      if (spriteLoads[voice]) return spriteLoads[voice];
      var c = ensureCtx();
      if (!c || typeof root.fetch !== 'function') return Promise.resolve(null);
      var file = Manifest.files[voice];
      info.sprites = 'loading'; note();
      spriteLoads[voice] = loader.load(c,
        'audio/' + voice + '/' + file + '.mp3',
        function (decoded) {
          /* A late decode still fills the cache. */
          if (sprites[voice] === undefined) {
            sprites[voice] = decoded;
            if (sprites.boy && sprites.girl) info.sprites = 'ready';
            note();
          }
        }).then(function (result) {
          delete spriteLoads[voice];
          if (result.buffer) {
            sprites[voice] = result.buffer;
            if (sprites.boy && sprites.girl) { info.sprites = 'ready'; }
            note();
            return result.buffer;
          }
          if (result.missing) {
            /* Only a genuine miss latches. */
            sprites[voice] = null;
            info.sprites = 'missing'; note();
          } else if (!spriteLoads.boy && !spriteLoads.girl &&
              info.sprites === 'loading') {
            info.sprites = 'idle'; note();
          }
          return null;
        });
      return spriteLoads[voice];
    }

    function warm() {
      if (!capable()) return;
      /* Warming the channel kicks its unlock too, not
       * only its loads: once both sprites are cached,
       * loadSprite returns without ever reaching
       * ensureCtx, and a warm that cannot resume is a
       * hurry that cannot hurry (Repro 20 — the sound
       * toggle's LOADING tap is exactly this warm, and
       * on the latched load it changed nothing). */
      ensureCtx();
      loadSprite('boy'); loadSprite('girl');
    }

    function slice(voice, value) {
      var key = voice + ':' + value;
      if (slices[key]) return slices[key];
      var sprite = sprites[voice];
      var entry = Manifest && Manifest[voice] && Manifest[voice][value];
      if (!sprite || !entry || !ctx) return null;
      var start = Math.floor(entry[0] * sprite.sampleRate);
      var length = Math.min(
        Math.floor(entry[1] * sprite.sampleRate), sprite.length - start);
      if (length <= 0) return null;
      var out = ctx.createBuffer(sprite.numberOfChannels, length,
        sprite.sampleRate);
      for (var ch = 0; ch < sprite.numberOfChannels; ch++) {
        out.copyToChannel(
          sprite.getChannelData(ch).subarray(start, start + length), ch);
      }
      slices[key] = out;
      return out;
    }

    function loadPhrase(voice, kind) {
      var key = voice + ':' + kind;
      if (phrases[key] !== undefined) return Promise.resolve(phrases[key]);
      if (phraseLoads[key]) return phraseLoads[key];
      var c = ensureCtx();
      if (!c || typeof root.fetch !== 'function') return Promise.resolve(null);
      phraseLoads[key] = loader.load(c,
        'audio/' + voice + '/' + kind + '.mp3',
        function (decoded) {
          if (phrases[key] === undefined) phrases[key] = decoded;
        }).then(function (result) {
          delete phraseLoads[key];
          if (result.buffer) { phrases[key] = result.buffer; return result.buffer; }
          /* Only a genuine miss latches as missing; a
           * transient failure or timeout clears the entry,
           * so the next acquire retries (see the bounded loader). */
          if (result.missing) phrases[key] = null;
          return null;
        });
      return phraseLoads[key];
    }

    function later(fn, ms) {
      var entry = { id: null, fn: fn };
      entry.id = setTimeout(function () {
        timers = timers.filter(function (t) { return t !== entry; });
        fn();
      }, ms);
      timers.push(entry);
      return entry.id;
    }

    /* Stop everything sounding — and SETTLE everything
     * paced: a silent chain waits on a later() step, and
     * clearing its timer outright would strand the chain
     * mid-march, its done never firing (anything gated on
     * that done — the tap-result lock's release, the
     * arrival's input reveal — would wait forever). The
     * pending steps therefore run now, at the stop: each
     * chain reaches its next boundary immediately, where a
     * superseded chain's done fires and a merely-muted one
     * marches on in silence, exactly as it would have. */
    function stop() {
      stopGen++; // pending resume-waits re-validate against this and settle silent
      sources.forEach(function (s) { try { s.stop(); } catch (e) {} });
      sources = [];
      if (tapGuard) tapGuard.clear(); // a door-wide stop drops the tap claim too, so a fresh utterance in the same task claims cleanly
      var pending = timers;
      timers = [];
      pending.forEach(function (t) { clearTimeout(t.id); });
      pending.forEach(function (t) { t.fn(); });
    }

    function playBuffer(token, buffer, onStart) {
      /* Play one buffer for a token. On a running context —
       * and whenever no resume is in flight — this is
       * startBuffer exactly as it always was. While a resume
       * IS in flight (the first-tap case: this play was
       * requested by the very tap that is unlocking the
       * context), the play waits out that resume through
       * whenRunning() and only then starts, re-validating
       * everything startBuffer checks, plus the stop
       * generation: a play superseded or stopped during the
       * wait settles silent and never sounds late. Identical
       * plays (same token, same buffer) pending on the same
       * resume supersede — the latest is the only one that
       * may start — so a burst of taps can never stack
       * delayed utterances behind one unlock. */
      if (!ctx || ctx.state === 'running' || !resumeLive()) {
        return startBuffer(token, buffer, onStart);
      }
      var gen = stopGen;
      pendingPlays.forEach(function (w) {
        if (w.token === token && w.buffer === buffer) w.superseded = true;
      });
      var rec = { token: token, buffer: buffer, superseded: false };
      pendingPlays.push(rec);
      return whenRunning().then(function (running) {
        pendingPlays = pendingPlays.filter(function (x) { return x !== rec; });
        if (!running || rec.superseded || gen !== stopGen) return null;
        return startBuffer(token, buffer, onStart);
      });
    }

    function startBuffer(token, buffer, onStart) {
      /* Start one buffer NOW, on a context believed
       * running; resolves when it ends, or at once when the
       * token has moved on. onStart fires only when the
       * sound really starts. */
      return new Promise(function (resolve) {
        if (token !== getToken() || !soundOn() || !ctx ||
            ctx.state !== 'running' || !buffer) { resolve(); return; }
        var src = null, done = false, watchdog = null;
        function finish() {
          if (done) return;
          done = true;
          if (watchdog) { clearTimeout(watchdog); watchdog = null; }
          if (src) {
            try { src.disconnect(); } catch (e) {}
            sources = sources.filter(function (s) { return s !== src; });
          }
          resolve();
        }
        try {
          src = ctx.createBufferSource();
          src.buffer = buffer;
          src.connect(ctx.destination);
          sources.push(src);
          src.onended = finish;
          src.start();
          sounded = true; onSound(); // demonstrated playback (Repro 13): the judge's heal feed
          if (onStart) onStart();
          /* Watchdog: a source whose context is interrupted
           * mid-play may never fire onended; the buffer's
           * duration plus a margin bounds the wait. */
          watchdog = setTimeout(finish, Math.max(300,
            (buffer.duration ? buffer.duration * 1000 : 8000)) + 750);
          if (watchdog && watchdog.unref) watchdog.unref();
        } catch (e) { finish(); }
      });
    }

    /* The chant's preflight: every value sliceable, in
     * both voices, and the context running. Decided ONCE —
     * a chant that starts silent stays silent to its end. */
    function chantReady(plan, voiceA, voiceB) {
      if (!ctx || ctx.state !== 'running') return false;
      if (!sprites[voiceA] || !sprites[voiceB]) return false;
      return plan.every(function (item) {
        var voice = item.part === 'step' ? voiceB : voiceA;
        return !!slice(voice, item.value);
      });
    }

    function notePlan(values) { info.lastPlan = values; note(); }
    function spriteReady(voice) { return !!sprites[voice]; }
    function manifestMs(voice, value) {
      var entry = Manifest && Manifest[voice] && Manifest[voice][value];
      return entry ? Math.max(240, entry[1] * 1000) : 450;
    }

    function loadSprites() {
    /* The sound judge's sprite probe (solve-sound-
     * judge.js): settle BOTH voices' sprite loads through
     * the bounded loader and report whether both are in
     * hand — the chant's own preflight (chantReady) needs
     * exactly this plus the slices the sprites yield. */
      return Promise.all([loadSprite('boy'), loadSprite('girl')])
        .then(function (r) { return !!(r[0] && r[1]); });
    }

    /* The judge's clock surface (2026-12-31): the songs transport's {state, currentTime} shape, so the Solve judge's gesture watch can observe this channel too. */
    function audioClock() { return ctx ? { state: ctx.state, currentTime: ctx.currentTime, sounding: sources.length > 0 } : { state: 'none', currentTime: 0, sounding: false }; }

    return { capable: capable, ensureCtx: ensureCtx, resetCtx: resetCtx, warm: warm,
      stop: stop, slice: slice, playBuffer: playBuffer, whenRunning: whenRunning,
      loadPhrase: loadPhrase, tapGuard: tapGuard,
      later: later, chantReady: chantReady, notePlan: notePlan, loadSprites: loadSprites,
      spriteReady: spriteReady, audioClock: audioClock,
      manifestMs: manifestMs,
      spritesReady: function () { return !!(sprites.boy && sprites.girl); }, info: function () { return info; }, everSounded: function () { return sounded; }, spriteMissing: function () { return sprites.boy === null || sprites.girl === null; } };
  }
  /* Exported for the two speech doors: Count Solve's
   * policy (counting-voices.js, which re-exports it as
   * CountingVoices.transport) and Shape Solve's door
   * (shapes-voices.js) — one transport, never a copy. */
  root.CountingTransport = { create: createTransport };
})(typeof window === 'undefined' ? globalThis : window);
