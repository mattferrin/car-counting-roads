/* Word Solve — the chant's voices.
 *
 * The chant runs on TWO channels, chosen per word:
 *
 * CANONICAL CLIPS (the whole word bank): the chant is three
 * parts — the whole word, the segmented form anchored on the
 * target sound ("kuh, kuh, at" for CAT at C), the whole word
 * again — spoken from pre-generated clips in the app's two
 * canonical voices (girl qvd_01406 / boy qvd_02430, the pair
 * Solve's counting speaks), alternating across the parts and
 * flipping its lead voice from encounter to encounter, the
 * way Solve alternates its recorded voices. Every clip passed
 * the Whisper verification gate in scripts/generate-word-clips.py;
 * reading-word-clips.js is the manifest of what passed. The
 * policy is the app's own canonical-or-silent: a chant whose
 * clips are not decoded and the context not running inside the
 * bounded acquire grace is VISUAL-ONLY for that encounter —
 * device speech is never substituted for a missing recording,
 * and a bank word the gate flagged (manifest `silent`) never
 * device-speaks at all. Playback follows the counting-voice.js
 * standalone-transport pattern (the word page lives outside
 * the two Solve controllers and their QuestAudio factory):
 * fetch + decode into buffers, warm the rotation's three
 * active words ahead of play, one bounded grace, per-clip
 * watchdogs, stop() cuts every source.
 *
 * The 4–5-sound words ship whole-only for now (whole / whole
 * / whole): per Matt's pivot (2026-12-28) the synthesizer is
 * fed full words plus the isolated sound, never word
 * fragments, so no fragment clip is wired for them; the
 * letter-sound rework will supply the sound-repeat middle.
 *
 * THE RIVAL RESPONSE (Matt, 2026-12-28) runs on this channel
 * too: a rival tap (the rival picture in decoding, the rival
 * key in encoding) is answered with the gated praise phrase
 * ("Good job — almost!") and then the RIVAL word's own chant
 * — same pattern, anchored on the rival sound, voices
 * alternating across the whole response. Clips or silence,
 * never a device voice: the rival's clips are vouched in the
 * manifest's clips/rivals sections like any bank word's.
 *
 * LETTER CLIPS (the per-key speech — decoding's free key
 * taps speak letter SOUNDS, encoding's minor-key taps and
 * wrong-pick feedback speak letter NAMES): those taps run on
 * this channel too, as one-clip plans through the same plan
 * machinery (kind 'phrase': audio/<voice>/letter-<kind>-
 * <key>.mp3), generated and gated by
 * scripts/generate-letter-clips.py and vouched by
 * reading-letter-clips.js. A sound or name the gate did not
 * vouch for is SILENT — the taps never fall back to device
 * speech. The stage-4 blend is clip speech as well: the
 * word's units' sound clips in turn, then the whole-word
 * clip. Voices alternate across taps the way the chant
 * alternates across its parts.
 *
 * THERE IS NO DEVICE CHANNEL (retired 2026-12-28, when the
 * second clip increment covered the whole bank): Matt judged
 * the device voices on his phone and rejected them, so a word
 * with no verified clips chants VISUALLY — canonical-or-
 * silent, with no speechSynthesis path in this module at all.
 * Which mode a chant actually used is reported through
 * deps.report (window.ReadingQuest.chantVoices), so a hearing
 * test never has to guess. Modes: 'clips', 'clips-silent'.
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
    return createClipChannel(deps);
  }
  /* The rival word's clip entry: a bank word's own entry,
   * or the manifest's rivals section for a non-bank rival. */
  function rivalEntry(reg, rivalId) {
    if (reg && reg.clips && reg.clips[rivalId]) {
      return reg.clips[rivalId];
    }
    if (reg && reg.rivals && reg.rivals[rivalId]) {
      return reg.rivals[rivalId];
    }
    return null;
  }
  function hasPraise(reg) {
    return !!(reg && reg.phrases && reg.phrases['praise-almost']);
  }
  /* The response plan: the praise phrase (when vouched),
   * then the rival's chant — whole / segmented (or whole) /
   * whole — the voices alternating across the whole
   * response from the lead. */
  function rivalPlan(reg, rivalId, girlLeads) {
    var lead = girlLeads ? 'girl' : 'boy';
    var other = lead === 'girl' ? 'boy' : 'girl';
    var plan = [];
    function push(id, kind) {
      plan.push([plan.length % 2 === 0 ? lead : other, id, kind]);
    }
    if (hasPraise(reg)) push('praise-almost', 'phrase');
    var entry = rivalEntry(reg, rivalId);
    if (entry) {
      push(rivalId, 'whole');
      push(rivalId, entry.seg ? 'seg' : 'whole');
      push(rivalId, 'whole');
    }
    return plan;
  }
  function createClipChannel(deps) {
    var audioCtx = null;
    var clipBuffers = {};  // "girl:cat:whole" -> AudioBuffer (or false)
    var clipPromises = {}; // key -> Promise<AudioBuffer|null>
    var liveSources = [];  // sounding sources, so stop() cuts them
    var chain = null;      // the in-flight clip chant, if any
    var leadGirl = true;   // the lead voice flips per clip chant
    function registry() { return window.ReadingWordClips || null; }
    function clipKey(voice, id, kind) { return voice + ':' + id + ':' + kind; }
    function clipUrl(voice, id, kind) {
      if (kind === 'phrase') return 'audio/' + voice + '/' + id + '.mp3';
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
    function runClipPlan(my, plan, needed, token, onstart) {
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
        playClip(plan[i][0], plan[i][1], plan[i][2], my)
          .then(function () { step(i + 1); });
      })(0);
    }
    /* A chant that shows but does not sound: the word was
     * flagged by the verification gate, or this browser cannot
     * play clips at all. Reported as clips-silent and completed
     * in the caller's own tick. */
    function visualChant(onend, onstart) {
      deps.report({ mode: 'clips-silent', girl: null, guy: null });
      if (onstart) onstart();
      if (onend) onend();
    }
    /* The three parts for one encounter: the lead voice
     * alternates per chant; the middle part is the segmented
     * clip when the gate verified one for this word's stage-1
     * target (pos 0), else the other voice's whole word. */
    function clipPlan(entry, pos, id) {
      var lead = leadGirl ? 'girl' : 'boy';
      leadGirl = !leadGirl;
      var other = lead === 'girl' ? 'boy' : 'girl';
      var mid = (pos === 0 && entry.seg) ? 'seg' : 'whole';
      return [[lead, id, 'whole'], [other, id, mid], [lead, id, 'whole']];
    }
    /* Start loading every distinct clip the plan needs (plus a
     * context resume); returns the keys and the promises. */
    function planLoads(plan) {
      var needed = [];
      plan.forEach(function (part) {
        var key = clipKey(part[0], part[1], part[2]);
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
    function startClipChant(token, plan, onend, onstart) {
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
      var prep = planLoads(plan);
      boundedWait(prep.loads, CLIP_GRACE_MS).then(function () {
        runClipPlan(my, plan, prep.needed, token, onstart);
      });
    }
    /* The chant for one encounter target: canonical clips for
     * a bank word the gate verified, visual-only for any word
     * without a verified entry — flagged by the gate or simply
     * unlisted. There is no device substitute (the device
     * channel was retired when the second increment covered
     * the whole bank, 2026-12-28). */
    function speakChantFor(token, wordObj, pos, onend, onstart) {
      var reg = registry();
      var id = wordObj.id;
      var entry = reg && reg.clips ? reg.clips[id] : null;
      if (!entry) {
        visualChant(onend, onstart);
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
      startClipChant(token, clipPlan(entry, pos, id), onend, onstart);
    }
    /* The rival tap's answer: the gated praise phrase, then
     * the rival word's own chant in the encounter pattern —
     * whole / segmented (anchored on the rival sound, pos 0)
     * / whole — with the voices alternating across the WHOLE
     * response, praise included. A rival word with no vouched
     * entry earns silence, never a device voice; a praise the
     * gate has not vouched for drops out of the plan and the
     * chant still sounds. */
    function speakRivalResponse(token, rivalId, onend, onstart) {
      var reg = registry();
      if (!rivalEntry(reg, rivalId) && !hasPraise(reg)) {
        visualChant(onend, onstart);
        return;
      }
      if (typeof fetch !== 'function' ||
          !(window.AudioContext || window.webkitAudioContext)) {
        visualChant(onend, onstart);
        return;
      }
      var plan = rivalPlan(reg, rivalId, leadGirl);
      leadGirl = !leadGirl;
      startClipChant(token, plan, onend, onstart);
    }
    /* The letter clips (the per-key speech) are their own
     * factory over this channel's plan machinery, below. */
    var letters = createLetterChannel({
      startClipChant: startClipChant, visualChant: visualChant,
      registry: registry });
    return { speakChantFor: speakChantFor,
      speakRivalResponse: speakRivalResponse,
      speakLetter: letters.speakLetter, speakBlend: letters.speakBlend,
      warm: warm, stop: stop };
  }

  /* ================= letter clips =================
   * The per-key speech, on the clip channel's plan machinery:
   * a letter SOUND (decoding's key taps) or a letter NAME
   * (encoding's minor-key taps and wrong-pick feedback) is a
   * one-clip plan whose id the phrase URL shape serves
   * (audio/<voice>/letter-<kind>-<key>.mp3). The letter
   * manifest (reading-letter-clips.js) is the only authority:
   * a key it does not vouch for is silent, and device speech
   * is never substituted. Voices alternate across taps unless
   * the caller pins one. */
  function createLetterChannel(shared) {
    function letterRegistry() {
      return window.ReadingLetterClips || null;
    }
    var letterLeadGirl = true;
    function speakLetter(token, kind, key, voice, onend, onstart) {
      var reg = letterRegistry();
      var table = reg && (kind === 'sound' ? reg.sounds : reg.names);
      if (!table || !table[key]) {
        shared.visualChant(onend, onstart); // unvouched: silent
        return;
      }
      if (typeof fetch !== 'function' ||
          !(window.AudioContext || window.webkitAudioContext)) {
        shared.visualChant(onend, onstart);
        return;
      }
      var v = voice;
      if (!v) {
        v = letterLeadGirl ? 'girl' : 'boy';
        letterLeadGirl = !letterLeadGirl;
      }
      shared.startClipChant(token,
        [[v, 'letter-' + kind + '-' + key, 'phrase']], onend, onstart);
    }
    /* The stage-4 blend, as clips: each unit's sound clip in
     * turn (a unit whose sound the gate did not vouch for is
     * skipped in silence), then the whole word — the closing
     * whole is the step's own payoff and sounds in the
     * opposite voice from the lead. A word with no whole clip
     * in the word manifest is silent here too. */
    function speakBlend(token, wordObj, onend, onstart) {
      var reg = shared.registry();
      var entry = reg && reg.clips ? reg.clips[wordObj.id] : null;
      if (!entry) { shared.visualChant(onend, onstart); return; }
      if (typeof fetch !== 'function' ||
          !(window.AudioContext || window.webkitAudioContext)) {
        shared.visualChant(onend, onstart);
        return;
      }
      var lreg = letterRegistry();
      var lead = letterLeadGirl ? 'girl' : 'boy';
      letterLeadGirl = !letterLeadGirl;
      var other = lead === 'girl' ? 'boy' : 'girl';
      var plan = [];
      (wordObj.units || []).forEach(function (u, i) {
        if (lreg && lreg.sounds && lreg.sounds[u.sound]) {
          plan.push([i % 2 === 0 ? lead : other,
            'letter-sound-' + u.sound, 'phrase']);
        }
      });
      plan.push([other, wordObj.id, 'whole']);
      shared.startClipChant(token, plan, onend, onstart);
    }
    return { speakLetter: speakLetter, speakBlend: speakBlend };
  }

  window.ReadingVoices = { create: create };
})();
