/* Word Solve — the chant's voices.
 *
 * The chant has ONE channel: CANONICAL CLIPS. The whole word
 * bank (3–5 sounds) chants from pre-generated clips in the
 * app's two canonical voices (girl qvd_01406 / boy qvd_02430,
 * the pair Solve's counting speaks) — the chant is three
 * parts: the whole word, the segmented form anchored on the
 * target sound ("kuh, kuh, at" for CAT at C), the whole word
 * again — the two voices alternating across the parts and
 * flipping their lead from encounter to encounter, the way
 * Solve alternates its recorded voices. Every clip passed
 * the Whisper verification gate in
 * scripts/generate-word-clips.py; reading-word-clips.js is
 * the manifest of what passed.
 *
 * The policy is the app's own canonical-or-silent, with no
 * remainder: a bank word the gate flagged (manifest
 * `silent`), a word with no verified clips, or a chant whose
 * clips are not decoded and the context not running inside
 * the bounded acquire grace is VISUAL-ONLY for that
 * encounter. Device speech is never substituted for a
 * missing recording — the device channel this module once
 * carried for words outside the clip bank was retired when
 * the bank's second increment landed (2026-12-28): every
 * bank word now has verified clips or is honestly silent.
 * Which mode a chant actually used is reported through
 * deps.report (window.ReadingQuest.chantVoices), so a
 * hearing test never has to guess. Modes: 'clips',
 * 'clips-silent'.
 *
 * Playback follows the counting-voice.js standalone-
 * transport pattern (the word page lives outside the two
 * Solve controllers and their QuestAudio factory): fetch +
 * decode into buffers, warm the rotation's three active
 * words ahead of play, one bounded grace, per-clip
 * watchdogs, stop() cuts every source.
 *
 * Loaded before the controller, like reading-decode.js and
 * reading-naked.js; the controller hands its live state to
 * create() once, at session setup. */
(function () {
  'use strict';

  /* Just under the controller's 1200 ms held-chant watchdog, so
   * a clip chant still acquiring when the watchdog looks has
   * already settled one way or the other. */
  var CLIP_GRACE_MS = 1100;
  var WATCHDOG_MARGIN_MS = 750;

  function create(deps) {
    var audioCtx = null;
    var clipBuffers = {};  // "girl:cat:whole" -> AudioBuffer (or false)
    var clipPromises = {}; // key -> Promise<AudioBuffer|null>
    var liveSources = [];  // sounding sources, so stop() cuts them
    var chain = null;      // the in-flight clip chant, if any
    var leadGirl = true;   // the lead voice flips per clip chant
    function registry() { return window.ReadingWordClips || null; }
    function clipKey(voice, id, kind) { return voice + ':' + id + ':' + kind; }
    function clipUrl(voice, id, kind) {
      return 'audio/' + voice + '/word-' + id +
        (kind === 'seg' ? '-seg' : '') + '.mp3';
    }
    /* (Re)create the context when missing or closed; resume
     * whenever it is not running. Decoding needs no gesture and
     * no running context; only playback does. */
    function ensureCtx() {
      try {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        if (!audioCtx || audioCtx.state === 'closed') audioCtx = new Ctor();
        if (audioCtx.state !== 'running') {
          try {
            var r = audioCtx.resume();
            if (r && r.catch) r.catch(function () {});
          } catch (e) {}
        }
        return audioCtx;
      } catch (e) { return null; }
    }
    /* The first tap anywhere is the game's audio unlock: keep
     * the context warm from then on. */
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('pointerdown', function () {
        if (deps.soundOn()) ensureCtx();
      });
    }
    function loadClip(voice, id, kind) {
      var key = clipKey(voice, id, kind);
      if (clipBuffers[key] !== undefined) {
        return Promise.resolve(clipBuffers[key] || null);
      }
      if (clipPromises[key]) return clipPromises[key];
      var ctx = ensureCtx();
      if (!ctx || typeof fetch !== 'function') {
        return Promise.resolve(null);
      }
      var p = Promise.resolve()
        .then(function () { return fetch(clipUrl(voice, id, kind)); })
        .then(function (r) {
          if (!r.ok) throw new Error('clip fetch ' + r.status + ' ' + key);
          return r.arrayBuffer();
        })
        .then(function (buf) { return ctx.decodeAudioData(buf); })
        .then(function (decoded) {
          delete clipPromises[key];
          clipBuffers[key] = decoded;
          return decoded;
        }, function () {
          /* A failed load is not latched as missing: the entry
           * clears, so the next chant or warm retries. */
          delete clipPromises[key];
          return null;
        });
      clipPromises[key] = p;
      return p;
    }
    /* Fetch + decode the given words' clips ahead of play —
     * the rotation's active words only, never the whole bank:
     * no bulk download, and by the time a word is encountered
     * its chant is already in hand. */
    function warm(ids) {
      var reg = registry();
      if (!reg || !reg.clips) return;
      (ids || []).forEach(function (id) {
        var entry = reg.clips[id];
        if (!entry) return;
        ['girl', 'boy'].forEach(function (voice) {
          loadClip(voice, id, 'whole');
          if (entry.seg) loadClip(voice, id, 'seg');
        });
      });
    }
    function stop() {
      liveSources.forEach(function (s) {
        try { s.stop(); } catch (e) {}
      });
      liveSources = [];
      if (chain && !chain.done) chain.finish();
    }
    /* One clip, in its voice. The buffer must already be in
     * hand — the preflight in speakChantFor is what decides
     * canonical-or-silent, so a clip here never waits on a
     * download and never substitutes another voice. */
    function playClip(voice, id, kind, my) {
      var buffer = clipBuffers[clipKey(voice, id, kind)];
      if (!audioCtx || !buffer) return Promise.resolve(false);
      return new Promise(function (resolve) {
        var finished = false, src = null;
        var expectedMs = buffer.duration ? buffer.duration * 1000 : 8000;
        var watchdog = setTimeout(function () {
          // Failure recovery only: stop the stuck source before
          // releasing the chain so it cannot overlap the next part.
          finish(true);
        }, Math.max(300, expectedMs) + WATCHDOG_MARGIN_MS);
        function finish(abort) {
          if (finished) return;
          finished = true;
          clearTimeout(watchdog);
          if (abort && src) { try { src.stop(); } catch (e) {} }
          if (src) {
            try { src.disconnect(); } catch (e) {}
            liveSources = liveSources.filter(function (s) {
              return s !== src;
            });
          }
          resolve(!abort);
        }
        my.cancelClip = function () { finish(true); };
        try {
          src = audioCtx.createBufferSource();
          src.buffer = buffer;
          src.connect(audioCtx.destination);
          liveSources.push(src);
          src.onended = function () { finish(false); };
          src.start();
          if (my.onClipStart) my.onClipStart();
        } catch (e) { finish(true); }
      });
    }
    function boundedWait(promises, ms) {
      return Promise.race([
        Promise.all(promises),
        new Promise(function (res) { setTimeout(res, ms); })
      ]);
    }
    /* The clip chant's second half: with the acquire settled,
     * play the plan in order — or settle visual-only if the
     * clips are not all in hand, the context is not running,
     * or the chant was stopped while it acquired. */
    function runClipPlan(my, plan, needed, id, token, onstart) {
      if (my.done) return;
      var ready = !!(audioCtx && audioCtx.state === 'running' &&
        needed.every(function (key) { return !!clipBuffers[key]; }));
      if (!ready || token !== deps.chantToken()) {
        deps.report({ mode: 'clips-silent', girl: null, guy: null });
        if (onstart) onstart();
        my.finish();
        return;
      }
      deps.report({ mode: 'clips',
        girl: 'qvd_01406', guy: 'qvd_02430' });
      var begun = false;
      my.onClipStart = function () {
        if (!begun) {
          begun = true;
          if (onstart) onstart();
        }
      };
      (function step(i) {
        if (my.done) return;
        if (i >= plan.length ||
            token !== deps.chantToken() || !deps.soundOn()) {
          my.finish();
          return;
        }
        playClip(plan[i][0], id, plan[i][1], my)
          .then(function () { step(i + 1); });
      })(0);
    }
    /* A chant that shows but does not sound: the word was
     * flagged by the verification gate, has no verified
     * clips, or this browser cannot play clips at all.
     * Reported as clips-silent and completed in the caller's
     * own tick. */
    function visualChant(onend, onstart) {
      deps.report({ mode: 'clips-silent', girl: null, guy: null });
      if (onstart) onstart();
      if (onend) onend();
    }
    /* The three parts for one encounter: the lead voice
     * alternates per chant; the middle part is the segmented
     * clip when the gate verified one for this word's stage-1
     * target (pos 0), else the other voice's whole word. */
    function clipPlan(entry, pos) {
      var lead = leadGirl ? 'girl' : 'boy';
      leadGirl = !leadGirl;
      var other = lead === 'girl' ? 'boy' : 'girl';
      var mid = (pos === 0 && entry.seg) ? 'seg' : 'whole';
      return [[lead, 'whole'], [other, mid], [lead, 'whole']];
    }
    /* Start loading every distinct clip the plan needs (plus a
     * context resume); returns the keys and the promises. */
    function planLoads(plan, id) {
      var needed = [];
      plan.forEach(function (part) {
        var key = clipKey(part[0], id, part[1]);
        if (needed.indexOf(key) < 0) needed.push(key);
      });
      var loads = needed.map(function (key) {
        var bits = key.split(':');
        return loadClip(bits[0], bits[1], bits[2]);
      });
      var ctx = ensureCtx();
      if (ctx && ctx.state !== 'running') {
        try { loads.push(ctx.resume()); } catch (e) {}
      }
      return { needed: needed, loads: loads };
    }
    /* The clip chant's first half: own the chain, then hand
     * the settled acquire to runClipPlan within the grace. */
    function startClipChant(token, id, plan, onend, onstart) {
      if (chain && !chain.done) chain.finish();
      var my = { done: false, cancelClip: null, onClipStart: null };
      my.finish = function () {
        if (my.done) return;
        my.done = true;
        if (chain === my) chain = null;
        if (my.cancelClip) my.cancelClip();
        if (onend) onend();
      };
      chain = my;
      if (!deps.soundOn()) {
        deps.report({ mode: 'clips-silent', girl: null, guy: null });
        if (onstart) onstart();
        my.finish();
        return;
      }
      var prep = planLoads(plan, id);
      boundedWait(prep.loads, CLIP_GRACE_MS).then(function () {
        runClipPlan(my, plan, prep.needed, id, token, onstart);
      });
    }
    /* The chant for one encounter target: canonical clips for
     * a bank word the gate verified, visual-only for any word
     * without verified clips — a flagged bank word, and any
     * word at all, since the chant has no other channel. */
    function speakChantFor(token, wordObj, pos, onend, onstart) {
      var reg = registry();
      var id = wordObj.id;
      var entry = reg && reg.clips ? reg.clips[id] : null;
      if (!entry) {
        visualChant(onend, onstart); // no verified clips: no substitute
        return;
      }
      /* No WebAudio or no fetch at all (a headless boot, a
       * genuinely incapable browser): the channel cannot ever
       * play, so the visual-only decision is made at once —
       * there is nothing to wait for. */
      if (typeof fetch !== 'function' ||
          !(window.AudioContext || window.webkitAudioContext)) {
        visualChant(onend, onstart);
        return;
      }
      startClipChant(token, id, clipPlan(entry, pos), onend, onstart);
    }
    return { speakChantFor: speakChantFor, warm: warm, stop: stop };
  }

  window.ReadingVoices = { create: create };
})();
