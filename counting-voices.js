/* Count Solve — the chant's voices: canonical number
 * recordings, or silence. The whole-number sprites
 * (counting-numbers.js: both voices, 0–200, content-
 * hashed) are the ONLY speech this subject has — no
 * device voice exists in this module, and a number the
 * sprites do not carry is never spoken. The phrase clips
 * are the same canonical recordings Word Solve's
 * responses use (one ladder for every Solve subject; the
 * praise rules live at makeResponses). A wrong ENCODING
 * pick has NO response: the picked digit speaks its own
 * name once, through speakName (Matt, 2026-12-29: a digit
 * either is the count or it isn't — no partial knowledge
 * for a ceremony to honour). A DECODING pick is answered
 * by the count-aloud (speakStepsFor): its group counted
 * out, never named — the bare name was the prompt's own
 * token, and echo-matching it replaced the counting (Matt, 2026-12-30).
 *
 * Canonical-or-silent, the Quests' own policy: a chant voices
 * only when both sprites are decoded and the context is
 * running — readiness judged once, inside runPlan's start
 * budget; otherwise it marches in silence at the recordings'
 * durations, reports the silent settle, and the next chant
 * may voice. Recordings landing mid-chant never switch it.
 * The chant plan (counting-bank.js) alternates voices as
 * the word chant does: whole in one voice, steps in the
 * other, whole again. The correct response is led by the
 * encounter's own voice — one shape for both operations.
 */
(function (root) {
  'use strict';
  var Bank = root.CountingBank;
  var Manifest = root.CountingNumbers;

  /* The bounded loader: every load the transport issues
   * ALWAYS settles — buffer, genuinely missing, or a
   * bounded transient failure (Matt, 2026-12-30). The
   * failure it guards (see reading-voices.js and the
   * quest-audio song loader): a decodeAudioData
   * issued on iOS's locked context can stay pending
   * until a gesture — indefinitely, at worst; unbounded,
   * that wedged the transport for the page's life (every
   * retry shared the wedged load; Shape Solve's praise
   * chain hung its celebration and Next with it). So a
   * load races LOAD_TIMEOUT_MS; a timeout or transient
   * failure is NEVER latched as missing (the caller
   * clears its entry, the next acquire retries) and trips
   * a short breaker, so a chain awaiting several clips
   * pays the bound once. Only a genuine HTTP miss
   * (404/410) latches. A late decode still fills the
   * caller's cache through cacheLate: slow is reported,
   * never discarded. One loader per transport. */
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

  /* The transport: the audio context, the decoded sprites
   * and phrases, and the one-buffer player. The speech
   * policy (create, below) composes over it. */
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
    var info = { sprites: 'idle', lastPlan: null }; var sounded = false; // any buffer ever started here — a silent settle's wedge test (Repro 19)
    function note() { report({ sprites: info.sprites, lastPlan: info.lastPlan }); }

    function capable() {
      return !!(root.AudioContext || root.webkitAudioContext) && !!Manifest;
    }

    function ensureCtx() {
      if (!capable()) return null;
      if (!ctx) {
        var Ctor = root.AudioContext || root.webkitAudioContext;
        try { ctx = new Ctor(); } catch (e) { ctx = null; }
      }
      if (ctx && ctx.state !== 'running') {
        try { var r = ctx.resume(); if (r && r.catch) r.catch(function () {}); }
        catch (e) {}
      }
      return ctx;
    }

    /* The reset door (Repros 12/16/17): a context that will not
     * run is closed and dropped (the next ensureCtx replaces
     * it inside the gesture) and in-flight loads are dropped;
     * decoded buffers are kept (portable across contexts). A
     * running context is left exactly as it is (stickiness). */
    function resetCtx() {
      if (ctx && ctx.state !== 'running') {
        try { ctx.close(); } catch (e) {}
        ctx = null;
      }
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

    /* Stop everything sounding — and SETTLE everything paced:
     * a silent chain waits on a later() step, and clearing its
     * timer outright would strand the chain mid-march, its done
     * never firing (the tap-result lock's release and the
     * arrival's input reveal gate on it). The pending steps
     * therefore run now: each chain reaches its next boundary
     * at once, where a superseded chain's done fires and a
     * merely-muted one marches on in silence, as it would. */
    function stop() {
      sources.forEach(function (s) { try { s.stop(); } catch (e) {} });
      sources = [];
      if (tapGuard) tapGuard.clear(); // a door-wide stop drops the tap claim too, so a fresh utterance in the same task claims cleanly
      var pending = timers;
      timers = [];
      pending.forEach(function (t) { clearTimeout(t.id); });
      pending.forEach(function (t) { t.fn(); });
    }

    /* Play one buffer for a token; resolves when it ends, or
     * at once when the token has moved on. onStart fires only
     * when the sound really starts. */
    function playBuffer(token, buffer, onStart) {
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
     * both voices, and the context running. Decided ONCE
     * (runPlan's lock) — a silent start stays silent. */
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
     * the bounded loader; both in hand is the verdict —
     * the preflight (chantReady) needs this plus slices. */
      return Promise.all([loadSprite('boy'), loadSprite('girl')])
        .then(function (r) { return !!(r[0] && r[1]); });
    }

    /* The judge's clock surface (2026-12-31): the songs transport's {state, currentTime} shape, so the Solve judge's gesture watch can observe this channel too. */
    function audioClock() { return ctx ? { state: ctx.state, currentTime: ctx.currentTime, sounding: sources.length > 0 } : { state: 'none', currentTime: 0, sounding: false }; }

    return { capable: capable, ensureCtx: ensureCtx, resetCtx: resetCtx, warm: warm,
      stop: stop, slice: slice, playBuffer: playBuffer, loadPhrase: loadPhrase, tapGuard: tapGuard,
      later: later, chantReady: chantReady, notePlan: notePlan, loadSprites: loadSprites,
      spriteReady: spriteReady, audioClock: audioClock,
      manifestMs: manifestMs,
      spritesReady: function () { return !!(sprites.boy && sprites.girl); }, info: function () { return info; }, everSounded: function () { return sounded; }, spriteMissing: function () { return sprites.boy === null || sprites.girl === null; } };
  }

  /* The speech policy: chant runs and the one response,
   * composed over one transport instance. */
  function create(deps) {
    deps = deps || {};
    var soundOn = deps.soundOn || function () { return true; };
    var getToken = deps.chantToken || function () { return 0; }; var onSilentSettle = deps.onSilentSettle || function () {}; // a silent march's settle report (Repro 19), owned by the page's sound judge
    var transport = createTransport(deps);
    var capable = transport.capable, ensureCtx = transport.ensureCtx;
    var warm = transport.warm, slice = transport.slice;
    var playBuffer = transport.playBuffer, later = transport.later;
    var chantReady = transport.chantReady;

    /* One utterance at a time — the door's rule: every
     * entry below supersedes whatever is sounding (stops
     * the transport's sources and timers, retires the
     * previous session). The chant token alone could not
     * promise this — a tap result reuses it (Matt,
     * 2026-12-29: the token is not the session). */
    var session = 0; var START_BUDGET_MS = 250; // the bounded start budget: the twins' quest-audio.js START_BUDGET_MS, the presentation start grace as outer bound
    function beginUtterance() {
      session++;
      transport.stop();
      return session;
    }
    function alive(s, token) {
      return s === session && token === getToken();
    }

    /* Run a chant plan: voiced when the preflight passes,
     * paced in silence at the recordings' durations when
     * it does not. begin fires at the first part; onStep
     * per counted step; done at the end. A stale token or
     * a superseding utterance ends the run at a boundary.
     * Readiness locks ONCE, at the start, inside the
     * bounded start budget (Repro 19: lock/classify). A run
     * that marches out in silence reports the settle
     * (onSilentSettle) with its reason; a muted march and
     * a superseded run report nothing. */
    function runPlan(s, token, plan, voiceA, voiceB, cbs) {
      cbs = cbs || {};
      transport.notePlan(plan.map(function (i) { return i.value; }));
      ensureCtx();
      warm();
      var voiced = false, silentReason = null, began = false;
      function begin() {
        if (!began) { began = true; if (cbs.begin) cbs.begin(); }
      }
      var i = 0;
      function next() {
        if (!alive(s, token)) { if (cbs.done) cbs.done(); return; }
        if (i >= plan.length) {
          if (!voiced && silentReason && soundOn()) {
            try { onSilentSettle({ reason: silentReason }); } catch (e) {}
          }
          if (cbs.done) cbs.done();
          return;
        }
        var item = plan[i++];
        var voice = item.part === 'step' ? voiceB : voiceA;
        if (item.part === 'step' && cbs.onStep) cbs.onStep(item.value);
        if (voiced) {
          playBuffer(token, slice(voice, item.value), begin).then(next);
        } else {
          begin();
          var ms = transport.manifestMs(voice, item.value);
          later(next, soundOn() ? ms : 60);
        }
      }
      /* The silent settle's reason. 'pending': the channel
       * could not sound YET — loads in flight, or a context
       * that has never run on this page. 'dead': it
       * demonstrably cannot — no audio support, a sprite
       * missing, slices absent, or the context still down
       * after the budget on a transport that has sounded
       * before (a wedge). And lock polls the preflight
       * inside the budget instead of sampling once: a
       * gesture's resume lands a beat after the tap, and
       * the instant sample is what locked Repro 19's
       * presentations silent. Landing later never
       * switches a march mid-sequence (Dec 22). */
      function classify() {
        if (!transport.capable()) return 'dead';
        if (!transport.spritesReady()) return transport.spriteMissing() ? 'dead' : 'pending';
        var c = transport.ensureCtx();
        return !c || c.state !== 'running'
          ? (transport.everSounded() ? 'dead' : 'pending') : 'dead';
      }
      function lock(deadline) {
        if (!alive(s, token)) { if (cbs.done) cbs.done(); return; }
        if (chantReady(plan, voiceA, voiceB)) { voiced = true; next(); return; }
        if (Date.now() < deadline) {
          later(function () { lock(deadline); }, 40);
          return;
        }
        silentReason = classify();
        next();
      }
      lock(Date.now() + START_BUDGET_MS);
    }

    /* The encounter chant: whole → counted → whole. */
    function speakChantFor(token, n, voiceA, voiceB, cbs) {
      var s = beginUtterance();
      if (!Bank) { if (cbs && cbs.done) cbs.done(); return; }
      ensureCtx();
      warm();
      runPlan(s, token, Bank.chantPlan(n), voiceA, voiceB, cbs);
    }

    /* The counted steps ALONE — decoding's count-aloud
     * (Matt, 2026-12-30): a chip tap counts its group
     * aloud, each object lighting through onStep, and
     * NEVER states the bare total (the prompt's own
     * token — echo-matching, not counting). countSteps
     * alone, steps in voice B; zero is the single zero
     * step, supplied here. */
    function speakStepsFor(token, n, voiceA, voiceB, cbs) {
      var s = beginUtterance();
      if (!Bank) { if (cbs && cbs.done) cbs.done(); return; }
      ensureCtx();
      warm();
      var steps = Bank.countSteps(n);
      if (!steps.length) steps = [0];
      runPlan(s, token, steps.map(function (v) {
        return { part: 'step', value: v };
      }), voiceA, voiceB, cbs);
    }

    /* One whole number, in one voice (a digit key's name,
     * a decoding prompt). Silent when the sprite is not
     * in hand — a name is feedback, never a wait; its
     * done fires when it has sounded, at once when it
     * cannot or when a newer utterance cuts it. No input
     * lock is ever held on a name (Matt, 2026-12-29). */
    function speakName(token, value, voice, done) {
      var finish = done || function () {};
      /* Tap dedupe (Matt, 2026-12-31): while this digit's own
       * claim stands, a re-tap starts no new utterance (never
       * beginUtterance — that would cut the sound it rides on). */
      var tapKey = voice + ':num-' + value;
      var guard = transport.tapGuard;
      if (guard && guard.active(tapKey)) {
        guard.onRelease(tapKey, finish);
        return;
      }
      beginUtterance();
      var tapClaim = guard ? guard.claim(tapKey) : null;
      if (!capable() || !transport.spriteReady(voice)) {
        if (guard) guard.release(tapClaim);
        finish(); return;
      }
      ensureCtx();
      playBuffer(token, slice(voice, value), null).then(function () {
        if (guard) guard.release(tapClaim);
        finish();
      });
    }

    var responses = makeResponses({ transport: transport,
      getToken: getToken, beginUtterance: beginUtterance,
      alive: alive, runPlan: runPlan });

    function loadEssential(voiceA) {
    /* This subject's essential set for one encounter, as the
     * sound judge's probe (solve-sound-judge.js): both number
     * sprites and the feedback pair (the praise phrases in
     * the lead voice). Every load rides the bounded loader,
     * so the probe always settles. */
      if (!capable()) return Promise.resolve(false);
      return Promise.all([
        transport.loadSprites(),
        transport.loadPhrase(voiceA, 'praise-good'),
        transport.loadPhrase(voiceA, 'praise-right')
      ]).then(function (r) { return !!(r[0] && r[1] && r[2]); });
    }

    return { create: null, capable: capable, warm: warm,
      speakChantFor: speakChantFor, speakStepsFor: speakStepsFor,
      speakName: speakName, loadEssential: loadEssential,
      speakCorrectResponse: responses.speakCorrectResponse,
      stop: transport.stop, resetCtx: transport.resetCtx,
      spritesReady: transport.spritesReady,
      audioClock: transport.audioClock,
      info: transport.info };
  }

  /* The one response, composed over the policy's session
   * machinery (passed in as env): it begins by superseding
   * whatever is sounding, then chains its opening into the
   * number's own chant plan.
   *
   * THE PRAISE REBALANCE (Matt, 2026-12-29, from his
   * daughter's play — Word Solve's ladder, PR #282,
   * mirrored here so the subjects cannot diverge): she
   * preferred the rival's old "Good job — almost!" to the
   * correct answer's "Great job. You're right." and
   * gravitated to the almost-answer to hear it. Now praise
   * lives ONLY in the correct response: "Good job!" +
   * "You're right." — the exact vouched slices Word speaks
   * (praise-good, from the praise-almost take; praise-
   * right, from praise-great; the generator's
   * PHRASE_SLICES), never regenerated. praise-almost /
   * praise-great are never spoken by any response.
   *
   * THE NEAR-MISS CORRECTION (Matt, 2026-12-29, later the
   * same day): a digit either is the count or it isn't —
   * no partial knowledge, no ceremony for a wrong pick
   * (in Word Solve the rival letter really makes its
   * sound; here it does not). So there is NO rival
   * response in this module at all: an encoding pick is
   * answered by speakName alone, a decoding pick by the
   * count-aloud (speakStepsFor) — and this function is
   * deleted rather than emptied, so the ceremony cannot
   * be re-wired by accident. Word's is untouched. */
  function makeResponses(env) {
    var transport = env.transport;
    var loadPhrase = transport.loadPhrase;
    var playBuffer = transport.playBuffer;

    /* A phrase, when its recording is in hand; the response
     * simply continues without it when it is not — the
     * phrase is a rung of the ladder, not a gate. A
     * superseded session's phrase never starts beside the
     * newer utterance that replaced it. */
    function playPhrase(s, token, voice, kind) {
      return loadPhrase(voice, kind).then(function (buffer) {
        if (!env.alive(s, token)) return null;
        return playBuffer(token, buffer, null);
      });
    }

    /* The correct answer's response: "Good job! You're
     * right.", then the number's own sequence — and only
     * when it ends does the party present (the controller's
     * done). */
    function speakCorrectResponse(token, n, voiceA, voiceB, cbs) {
      var s = env.beginUtterance();
      cbs = cbs || {};
      if (cbs.begin) cbs.begin();
      playPhrase(s, token, voiceA, 'praise-good').then(function () {
        if (!env.alive(s, token)) return null;
        return playPhrase(s, token, voiceA, 'praise-right');
      }).then(function () {
        if (!env.alive(s, token) || !Bank) { if (cbs.done) cbs.done(); return; }
        env.runPlan(s, token, Bank.chantPlan(n), voiceA, voiceB,
          { onStep: cbs.onStep, done: cbs.done });
      });
    }

    return { speakCorrectResponse: speakCorrectResponse };
  }

  /* transport is exported for Shape Solve's door
   * (shapes-voices.js), which composes its own utterance
   * policy over its own instance of this same machinery. */
  root.CountingVoices = { create: create, transport: createTransport };
})(typeof window === 'undefined' ? globalThis : window);
