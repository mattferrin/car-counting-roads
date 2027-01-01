/* Count Solve — the chant's voices: canonical number
 * recordings, or silence. The whole-number sprites the Quests
 * count with (counting-numbers.js: both voices, 0–200,
 * content-hashed) are the ONLY speech this subject has: no
 * device voice exists anywhere in this module, and a number
 * the sprites do not carry is never spoken. The phrase clips
 * are the same canonical recordings Word Solve's responses use
 * — one response ladder for every Solve subject (the praise
 * rebalance, Matt, 2026-12-29, in makeResponses below):
 * praise belongs to the correct answer alone ("Good job!" +
 * "You're right.", the vouched slices praise-good /
 * praise-right). A wrong ENCODING pick has NO response at
 * all: the picked digit speaks its own name once, through
 * speakName below — no "Almost!", no fact sentence, no
 * chant of its own (Matt's correction, 2026-12-29: a digit
 * either is the count or it isn't, so there is no partial
 * knowledge for a ceremony to honour, the way a rival
 * letter really does make its sound in Word Solve). A
 * DECODING pick is answered by the count-aloud
 * (speakStepsFor below): its group counted out step by
 * step, never named — the bare name there was the prompt's
 * own token, and echo-matching it replaced the counting
 * the exercise exists to elicit (Matt, 2026-12-30).
 *
 * Canonical-or-silent, the Quests' own policy: a chant voices
 * only when both sprites are decoded and the context is
 * running; otherwise the chant still marches — the counted
 * steps pace out at their recordings' durations and the cars
 * light in silence — and the next chant voices. Recordings
 * landing mid-chant never switch it part-way through.
 *
 * The chant plan (counting-bank.js) alternates voices the way
 * the word chant does: the whole number in one voice, the
 * counted steps in the other, the whole again in the first.
 * The correct response is led by the encounter's own voice
 * ("Good job! You're right.", then the number's own
 * sequence) — one response shape for both operations.
 */
(function (root) {
  'use strict';
  var Bank = root.CountingBank;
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
    var info = { sprites: 'idle', lastPlan: null };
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
          onSound(); // demonstrated playback (Repro 13): the judge's heal feed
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
      stop: stop, slice: slice, playBuffer: playBuffer, loadPhrase: loadPhrase, tapGuard: tapGuard,
      later: later, chantReady: chantReady, notePlan: notePlan, loadSprites: loadSprites,
      spriteReady: spriteReady, audioClock: audioClock,
      manifestMs: manifestMs,
      spritesReady: function () { return !!(sprites.boy && sprites.girl); }, info: function () { return info; } };
  }

  /* The speech policy: chant runs and the one response,
   * composed over one transport instance. */
  function create(deps) {
    deps = deps || {};
    var soundOn = deps.soundOn || function () { return true; };
    var getToken = deps.chantToken || function () { return 0; };
    var transport = createTransport(deps);
    var capable = transport.capable, ensureCtx = transport.ensureCtx;
    var warm = transport.warm, slice = transport.slice;
    var playBuffer = transport.playBuffer, later = transport.later;
    var chantReady = transport.chantReady;

    /* One utterance at a time — the door's rule: every
     * entry below supersedes whatever is sounding (stops
     * the transport's sources and timers, retires the
     * previous session). The chant token alone could not
     * promise this — a tap result reuses it, so a tap's
     * name and the interrupted chant sounded together
     * (Matt, 2026-12-29). */
    var session = 0;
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
     * per counted step; done at the end. A stale token
     * or a superseding utterance ends the run at a
     * boundary. */
    function runPlan(s, token, plan, voiceA, voiceB, cbs) {
      cbs = cbs || {};
      transport.notePlan(plan.map(function (i) { return i.value; }));
      var voiced = chantReady(plan, voiceA, voiceB);
      var began = false;
      function begin() {
        if (!began) { began = true; if (cbs.begin) cbs.begin(); }
      }
      var i = 0;
      function next() {
        if (!alive(s, token)) { if (cbs.done) cbs.done(); return; }
        if (i >= plan.length) { if (cbs.done) cbs.done(); return; }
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
      next();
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
     * NEVER states the bare total (the prompt said
     * "three", the 3-chip said "three" — echo-matching,
     * not counting). The chant's transport minus the
     * whole bookends: countSteps alone, steps in voice
     * B. Zero is the single zero step, supplied here. */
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
     * cannot, and at once when a newer utterance cuts
     * it. No input lock is ever held on a name: it
     * sounds UNLOCKED (Matt, 2026-12-29). */
    function speakName(token, value, voice, done) {
      var finish = done || function () {};
      /* Tap dedupe (Matt, 2026-12-31): while this digit's own
       * claim stands, a re-tap starts no new utterance (never
       * beginUtterance — that would cut the sound it rides on);
       * its done chains to the claim's release. */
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

    /* The DECODING PROMPT, spoken as it is written (Matt,
     * 2026-12-31): "Tap" + the number's name — two beats,
     * and cbs.onPart names each beat AS IT SOUNDS ('tap',
     * then 'name'), so the controller can glow each written
     * part while its word is spoken, through the shared
     * .speaking style; done fires when the prompt has
     * sounded, at once when it cannot, and at once when a
     * newer utterance cuts it (speakName's contract).
     * The word "Tap" is a phrase clip ('tap'), the praise
     * pair's own kind of asset. NO such clip exists yet in
     * either voice: until a vouched tap.mp3 lands in
     * audio/{boy,girl}/, the load latches its genuine miss
     * and the first beat COLLAPSES — the prompt speaks the
     * name alone, glows the numeral alone, and pretends to
     * no word it has no recording for (canonical-or-silent,
     * exactly). The day the clip lands, the beat sounds
     * with no code change; adding 'tap' to loadEssential's
     * probe belongs to that asset change, not this one, so
     * a missing prompt word can never fail an encounter's
     * sound verdict in the meantime. The phrase is warmed
     * with the sprites (warmWithTap below) so a landed clip
     * is in hand before the first prompt needs it. */
    function speakPrompt(token, value, voice, cbs) {
      var s = beginUtterance();
      cbs = cbs || {};
      var finished = false;
      function finish() {
        if (finished) return;
        finished = true;
        if (cbs.done) cbs.done();
      }
      if (!capable() || !transport.spriteReady(voice)) { finish(); return; }
      ensureCtx();
      transport.loadPhrase(voice, 'tap').then(function (tapBuf) {
        if (!alive(s, token)) { finish(); return; }
        var name = function () {
          if (!alive(s, token)) { finish(); return; }
          if (!transport.spriteReady(voice)) { finish(); return; }
          playBuffer(token, slice(voice, value), function () {
            if (cbs.onPart) cbs.onPart('name');
          }).then(finish);
        };
        if (tapBuf) {
          playBuffer(token, tapBuf, function () {
            if (cbs.onPart) cbs.onPart('tap');
          }).then(name);
        } else name();
      });
    }

    var responses = makeResponses({ transport: transport,
      getToken: getToken, beginUtterance: beginUtterance,
      alive: alive, runPlan: runPlan });

    function loadEssential(voiceA) {
    /* This subject's essential set for one encounter, as
     * the sound judge's probe (solve-sound-judge.js):
     * both number sprites and the feedback pair — the
     * praise phrases in the encounter's lead voice.
     * Every load rides the bounded loader, so the probe
     * always settles. */
      if (!capable()) return Promise.resolve(false);
      return Promise.all([
        transport.loadSprites(),
        transport.loadPhrase(voiceA, 'praise-good'),
        transport.loadPhrase(voiceA, 'praise-right')
      ]).then(function (r) { return !!(r[0] && r[1] && r[2]); });
    }

    /* Warming is the sprites' own, plus the prompt's word:
     * the 'tap' phrase loads alongside (fire-and-forget —
     * a miss latches quietly in the phrase cache and the
     * prompt's first beat simply stays collapsed). */
    function warmWithTap() {
      warm();
      transport.loadPhrase('boy', 'tap');
      transport.loadPhrase('girl', 'tap');
    }

    return { create: null, capable: capable, warm: warmWithTap,
      speakChantFor: speakChantFor, speakStepsFor: speakStepsFor,
      speakName: speakName, speakPrompt: speakPrompt,
      loadEssential: loadEssential,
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
   * daughter's play — Word Solve's ladder, PR #282, mirrored
   * here so the subjects cannot diverge again): she
   * preferred the rival's old "Good job — almost!" to the
   * correct answer's "Great job. You're right." — "Good
   * job" is the familiar phrase and its delivery out-praised
   * the correct answer, so she gravitated to the
   * almost-answer to hear it. Now praise lives ONLY in the
   * correct response: "Good job!" + "You're right." — the
   * exact vouched slices Word speaks (praise-good, cut from
   * the praise-almost take; praise-right, from praise-great;
   * the generator's PHRASE_SLICES), never regenerated.
   * praise-almost / praise-great themselves are never spoken
   * by any response — they survive only as the slices'
   * vouched sources.
   *
   * THE NEAR-MISS CORRECTION (Matt, 2026-12-29, later the
   * same day): the rebalance's first Count draft answered a
   * rival pick with "Almost!" and a true fact ("Six is one
   * more than five."), then the rival's chant. Matt
   * reconsidered: in Word Solve the rival letter really
   * makes the sound it was picked for — true partial
   * knowledge, worth a line — but a digit either is the
   * count or it isn't; there is no partial knowledge to
   * honour, and the ceremony gave the wrong tap a
   * spotlight. So there is NO rival response in this
   * module at all: a wrong pick, near miss included, gets
   * no ceremony — an encoding pick is answered by speakName
   * alone (the picked digit's own name, once), a decoding
   * pick by the count-aloud (speakStepsFor: its group
   * counted out, never named) — and this function is
   * deleted rather than emptied, so the ceremony cannot
   * be re-wired by accident. Word Solve's rival response is a different
   * module's (reading-voices.js) and is untouched. */
  function makeResponses(env) {
    var transport = env.transport;
    var loadPhrase = transport.loadPhrase;
    var playBuffer = transport.playBuffer;

    /* A phrase, when its recording is in hand; the response
     * simply continues without it when it is not — the
     * phrase is a rung of the ladder, not a gate. A
     * superseded session's phrase never starts: the load may
     * resolve after a newer utterance began, and the phrase
     * must not sound beside it. */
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
   * policy over its own instance of this same machinery —
   * one transport implementation, never a copy. */
  root.CountingVoices = { create: create, transport: createTransport };
})(typeof window === 'undefined' ? globalThis : window);
