/* Count Solve — the chant's voices: canonical number
 * recordings, or silence. The whole-number sprites the Quests
 * count with (counting-numbers.js: both voices, 0–200,
 * content-hashed) are the ONLY speech this subject has: no
 * device voice exists anywhere in this module, and a number
 * the sprites do not carry is never spoken. The praise phrases
 * are the same canonical recordings Word Solve's responses use
 * (audio/<voice>/praise-great.mp3, praise-almost.mp3) — one
 * praise ladder for every Solve subject.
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
 * The rival's response is led by the OTHER voice (praise,
 * then the rival's own chant), the correct response by the
 * encounter's own (the greater praise, then the number's own
 * sequence) — one response shape for both operations.
 */
(function (root) {
  'use strict';
  var Bank = root.CountingBank;
  var Manifest = root.CountingNumbers;

  /* The transport: the audio context, the decoded sprites
   * and phrases, and the one-buffer player. The speech
   * policy (create, below) composes chants and responses
   * over it. */
  function createTransport(deps) {
    deps = deps || {};
    var soundOn = deps.soundOn || function () { return true; };
    var getToken = deps.chantToken || function () { return 0; };
    var report = deps.report || function () {};

    var ctx = null;
    var sprites = {};   // voice -> decoded sprite AudioBuffer | null
    var spriteLoads = {}; // voice -> Promise
    var slices = {};    // voice:value -> AudioBuffer
    var phrases = {};   // voice:kind -> AudioBuffer | null
    var phraseLoads = {};
    var sources = [];   // live BufferSources, for stop()
    var timers = [];    // silent-pacing timers, for stop()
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

    function loadSprite(voice) {
      if (sprites[voice] !== undefined) return Promise.resolve(sprites[voice]);
      if (spriteLoads[voice]) return spriteLoads[voice];
      var c = ensureCtx();
      if (!c || typeof root.fetch !== 'function') return Promise.resolve(null);
      var file = Manifest.files[voice];
      info.sprites = 'loading'; note();
      spriteLoads[voice] = root.fetch('audio/' + voice + '/' + file + '.mp3')
        .then(function (r) {
          if (!r.ok) throw new Error('sprite missing');
          return r.arrayBuffer();
        })
        .then(function (buf) { return c.decodeAudioData(buf); })
        .then(function (decoded) {
          sprites[voice] = decoded;
          delete spriteLoads[voice];
          if (sprites.boy && sprites.girl) { info.sprites = 'ready'; }
          note();
          return decoded;
        })
        .catch(function () {
          sprites[voice] = null;
          delete spriteLoads[voice];
          info.sprites = 'missing'; note();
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
      phraseLoads[key] = root.fetch('audio/' + voice + '/' + kind + '.mp3')
        .then(function (r) {
          if (!r.ok) throw new Error('phrase missing');
          return r.arrayBuffer();
        })
        .then(function (buf) { return c.decodeAudioData(buf); })
        .then(function (decoded) {
          phrases[key] = decoded; delete phraseLoads[key]; return decoded;
        })
        .catch(function () {
          phrases[key] = null; delete phraseLoads[key]; return null;
        });
      return phraseLoads[key];
    }

    function later(fn, ms) {
      var id = setTimeout(function () {
        timers = timers.filter(function (t) { return t !== id; });
        fn();
      }, ms);
      timers.push(id);
      return id;
    }

    function stop() {
      sources.forEach(function (s) { try { s.stop(); } catch (e) {} });
      sources = [];
      timers.forEach(function (t) { clearTimeout(t); });
      timers = [];
    }

    /* Play one buffer for a token; resolves when it ends, or
     * at once when the token has moved on. onStart fires only
     * when the sound really starts. */
    function playBuffer(token, buffer, onStart) {
      return new Promise(function (resolve) {
        if (token !== getToken() || !soundOn() || !ctx ||
            ctx.state !== 'running' || !buffer) { resolve(); return; }
        var src = null, done = false;
        function finish() {
          if (done) return;
          done = true;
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
          if (onStart) onStart();
        } catch (e) { finish(); }
      });
    }

    /* The chant's preflight: every value in the plan sliceable
     * from a decoded sprite, in both voices it needs, and the
     * context running. Decided ONCE, before the first sound —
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

    return { capable: capable, ensureCtx: ensureCtx, warm: warm,
      stop: stop, slice: slice, playBuffer: playBuffer,
      loadPhrase: loadPhrase, later: later, chantReady: chantReady,
      notePlan: notePlan, spriteReady: spriteReady,
      manifestMs: manifestMs,
      spritesReady: function () { return !!(sprites.boy && sprites.girl); },
      info: function () { return info; } };
  }

  /* The speech policy: chant runs and the praise responses,
   * composed over one transport instance. */
  function create(deps) {
    deps = deps || {};
    var soundOn = deps.soundOn || function () { return true; };
    var getToken = deps.chantToken || function () { return 0; };
    var transport = createTransport(deps);
    var capable = transport.capable;
    var ensureCtx = transport.ensureCtx;
    var warm = transport.warm;
    var slice = transport.slice;
    var playBuffer = transport.playBuffer;
    var later = transport.later;
    var chantReady = transport.chantReady;

    /* One utterance at a time — the door's rule. Every
     * public entry below supersedes whatever is sounding:
     * it stops the transport's live sources and pacing
     * timers and retires the previous run's session, so a
     * superseded chain can never start another buffer
     * beside the new utterance. (The controller's token
     * alone could not promise this: a tap result reuses the
     * chant's token, so a rival response and the chant it
     * interrupted shared a token and sounded together —
     * the pile-up of Matt's 2026-12-29 device play.) An
     * exercise transition's first sound therefore silences
     * the outgoing exercise at the door, and the stop at
     * the transition itself (the controller's stopSpeech)
     * covers a silent incoming exercise. */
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
     * paced in silence at the recordings' own durations when
     * it does not (the count still marches, the cars still
     * light). begin fires as the first part starts; onStep
     * fires per counted step with its value; done at the end.
     * A stale token — or a superseding utterance — ends the
     * run at the next boundary. */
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

    /* One whole number, in one voice (a digit key's name, a
     * decoding stage's spoken prompt). Silent when the sprite
     * is not in hand — a name is feedback, never a wait. The
     * done fires when the name has sounded — or at once when
     * it cannot sound, and at once when a newer utterance
     * cuts it (the transport stop ends its source, which
     * resolves the play), so a caller holding an input lock
     * on the name always gets it back. */
    function speakName(token, value, voice, done) {
      beginUtterance();
      var finish = done || function () {};
      if (!capable() || !transport.spriteReady(voice)) { finish(); return; }
      ensureCtx();
      playBuffer(token, slice(voice, value), null).then(finish);
    }

    var responses = makeResponses({ transport: transport,
      getToken: getToken, beginUtterance: beginUtterance,
      alive: alive, runPlan: runPlan });

    return { create: null, capable: capable, warm: warm,
      speakChantFor: speakChantFor, speakName: speakName,
      speakCorrectResponse: responses.speakCorrectResponse,
      speakRivalResponse: responses.speakRivalResponse,
      stop: transport.stop,
      spritesReady: transport.spritesReady,
      info: transport.info };
  }

  /* The two praise responses, composed over the policy's
   * session machinery (passed in as env): each begins by
   * superseding whatever is sounding, then chains its
   * phrase into the number's own chant plan. */
  function makeResponses(env) {
    var transport = env.transport;
    var loadPhrase = transport.loadPhrase;
    var playBuffer = transport.playBuffer;
    var chantReady = transport.chantReady;

    /* The praise phrase, when its recording is in hand; the
     * response simply continues without it when it is not —
     * the phrase is a rung of the ladder, not a gate. A
     * superseded session's phrase never starts: the load may
     * resolve after a newer utterance began, and the phrase
     * must not sound beside it. */
    function playPhrase(s, token, voice, kind) {
      return loadPhrase(voice, kind).then(function (buffer) {
        if (!env.alive(s, token)) return null;
        return playBuffer(token, buffer, null);
      });
    }

    /* The correct answer's response: the greater praise, then
     * the number's own sequence — and only when it ends does
     * the party present (the controller's done). */
    function speakCorrectResponse(token, n, voiceA, voiceB, cbs) {
      var s = env.beginUtterance();
      cbs = cbs || {};
      if (cbs.begin) cbs.begin();
      playPhrase(s, token, voiceA, 'praise-great').then(function () {
        if (!env.alive(s, token) || !Bank) { if (cbs.done) cbs.done(); return; }
        env.runPlan(s, token, Bank.chantPlan(n), voiceA, voiceB,
          { onStep: cbs.onStep, done: cbs.done });
      });
    }

    /* The rival tap's answer: "Good job — almost!", then the
     * rival number's own chant, led by the other voice. The
     * caller's done is the lockout's release, so it tracks
     * the AUDIBLE result: it fires when the voiced response
     * ends (or is cut — a supersede or a stop ends the chain
     * and the chain's own done answers), and, when the
     * response cannot voice at all (sprites not in hand),
     * as soon as the phrase has had its silent moment — an
     * inaudible march never holds the caller's input. The
     * silent march itself still runs for any onStep
     * consumer, exactly as before. */
    function speakRivalResponse(token, rival, voiceA, voiceB, cbs) {
      var s = env.beginUtterance();
      cbs = cbs || {};
      var doneFired = false;
      function fireDone() {
        if (doneFired) return;
        doneFired = true;
        if (cbs.done) cbs.done();
      }
      /* No audio capability at all settles at once — the
       * controller's own module-absent convention for the
       * chant and the correct response: there is no response
       * to hear, so nothing may hold the caller's lock. */
      if (!transport.capable()) { fireDone(); return; }
      playPhrase(s, token, voiceB, 'praise-almost').then(function () {
        if (!env.alive(s, token) || !Bank) { fireDone(); return; }
        var plan = Bank.chantPlan(rival);
        var voiced = chantReady(plan, voiceB, voiceA);
        env.runPlan(s, token, plan, voiceB, voiceA,
          { onStep: cbs.onStep, done: fireDone });
        if (!voiced) fireDone();
      });
    }

    return { speakCorrectResponse: speakCorrectResponse,
      speakRivalResponse: speakRivalResponse };
  }

  root.CountingVoices = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
