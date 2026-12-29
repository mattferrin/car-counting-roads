/* Word Solve — the chant's voices.
 *
 * The chant runs on TWO channels, chosen per word:
 *
 * CANONICAL CLIPS (the whole word bank): the chant is the
 * whole word, then the target sound's own letter clip
 * repeated, then the whole word again (Matt's corrected
 * pattern, 2026-12-28) — "cat … kuh, kuh … cat" for CAT at
 * C. The sound repeats twice when the target is the word's
 * first or last sound, three times when it is a middle
 * sound. The synthesizer is only ever fed full words plus
 * the isolated sound, never word fragments, so there is no
 * segmented clip any more: the repeated unit is the letter
 * channel's clip (reading-letter-clips.js), one sound source
 * for the whole app. A target sound the letter gate left
 * silent omits the middle — whole / whole — never a
 * substitute sound. The parts are spoken from pre-generated
 * clips in the app's two canonical voices (girl qvd_01406 /
 * boy qvd_02430, the pair Solve's counting speaks),
 * alternating across the parts and flipping the lead voice
 * from encounter to encounter, the way Solve alternates its
 * recorded voices. Every clip passed the Whisper
 * verification gate (the two generate-*-clips.py scripts);
 * reading-word-clips.js is the manifest of what passed. The
 * policy is the app's own canonical-or-silent: a chant whose
 * clips are not decoded and the context not running inside
 * the bounded acquire grace is VISUAL-ONLY for that
 * encounter, and a gate-flagged word (manifest `silent`)
 * never sounds at all. Playback follows the counting-
 * voice.js standalone-transport pattern: fetch + decode into
 * buffers, warm the rotation's three active words ahead of
 * play, one bounded grace, per-clip watchdogs, stop() cuts
 * every source.
 *
 * THE RIVAL RESPONSE (Matt, 2026-12-28) runs on this channel
 * too: a rival tap (the rival picture in decoding, the rival
 * key in encoding) is answered with the gated praise phrase
 * ("Good job — almost!") and then the RIVAL word's own chant
 * — same pattern, anchored on the rival sound, voices
 * alternating across the whole response; the correct
 * answer's response is the rung above it (correctPlan,
 * below). Clips or silence, never a device voice.
 *
 * LETTER CLIPS (the per-key speech — decoding's free key
 * taps speak letter SOUNDS, encoding's minor-key taps and
 * wrong-pick feedback speak letter NAMES): those taps run on
 * this channel too, as one-clip plans through the same plan
 * machinery (kind 'phrase'), generated and gated by
 * scripts/generate-letter-clips.py and vouched by
 * reading-letter-clips.js. A sound or name the gate did not
 * vouch for is SILENT. The stage-4 blend is clip speech as
 * well: the word's units' sound clips in turn, then the
 * whole-word clip. Voices alternate across taps.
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
  function hasGreatPraise(reg) {
    return !!(reg && reg.phrases && reg.phrases['praise-great']);
  }
  /* The letter channel's authority: a sound counts only
   * when the letter manifest vouches for its clip. A sound
   * it left silent earns NO middle in a chant — never a
   * substitute sound, never a device voice. */
  function soundVouched(sound) {
    var reg = window.ReadingLetterClips;
    return !!(reg && reg.sounds && reg.sounds[sound]);
  }
  /* How many times a chant repeats its target sound: twice
   * at the word's edges (first or last sound), three times
   * in the middle, where the sound is easier to lose. */
  function soundReps(pos, count) {
    return (pos === 0 || pos === count - 1) ? 2 : 3;
  }
  /* Push a chant's middle onto a plan under construction:
   * the anchor sound's letter clip, repeated per its place
   * in the word — or nothing, when the gate left that sound
   * silent (the chant is then whole / whole). */
  function pushSoundMiddle(push, sound, reps) {
    if (!sound || !soundVouched(sound)) return;
    for (var i = 0; i < reps; i++) push('letter-sound-' + sound, 'phrase');
  }
  /* The rival word's anchor: the sound its chant repeats.
   * A rival word earns its place by its FIRST sound (KITE
   * and CAT are bank words; CITY is carried on the target's
   * decodeRival data), so the anchor is that first sound,
   * an edge sound, repeated twice. */
  function rivalAnchor(rivalId) {
    var W = window.ReadingWords;
    if (!W) return null;
    var w = W.wordById ? W.wordById(rivalId) : null;
    if (w && w.units && w.units.length) {
      return { sound: w.units[0].sound, reps: 2 };
    }
    var words = W.WORDS || [];
    for (var i = 0; i < words.length; i++) {
      var dr = words[i].decodeRival;
      if (dr && dr.id === rivalId) return { sound: dr.sound, reps: 2 };
    }
    return null;
  }
  /* The response plan: the praise phrase (when vouched),
   * then the rival's chant — whole / its sound repeated /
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
      var anchor = rivalAnchor(rivalId);
      if (anchor) pushSoundMiddle(push, anchor.sound, anchor.reps);
      push(rivalId, 'whole');
    }
    return plan;
  }
  /* The correct answer's plan (Matt, 2026-12-29): the
   * greater praise ("Great job. You're right."), then the
   * word's own chant — whole / the anchor sound repeated /
   * whole, anchored on the position just answered — the
   * rival plan's exact shape, one rung up. */
  function correctPlan(reg, wordObj, pos, girlLeads) {
    var lead = girlLeads ? 'girl' : 'boy';
    var other = lead === 'girl' ? 'boy' : 'girl';
    var plan = [];
    function push(id, kind) {
      plan.push([plan.length % 2 === 0 ? lead : other, id, kind]);
    }
    if (hasGreatPraise(reg)) push('praise-great', 'phrase');
    push(wordObj.id, 'whole');
    var units = wordObj.units || [];
    var anchor = units[pos];
    if (anchor) {
      pushSoundMiddle(push, anchor.sound, soundReps(pos, units.length));
    }
    push(wordObj.id, 'whole');
    return plan;
  }
  /* The warming half of the clip channel, as its own
   * factory over the channel's loader: fetch + decode the
   * rotation's active words' clips ahead of play — never
   * the whole bank: each word's whole-word clip, plus the
   * letter clips of its units' sounds (the chant's repeated
   * middle), in both voices. Silent sounds are not fetched. */
  function createWarm(loadClip, registry) {
    return function warm(ids) {
      var reg = registry();
      if (!reg || !reg.clips) return;
      var words = window.ReadingWords;
      (ids || []).forEach(function (id) {
        if (!reg.clips[id]) return;
        ['girl', 'boy'].forEach(function (voice) {
          loadClip(voice, id, 'whole');
        });
        var w = words && words.wordById ? words.wordById(id) : null;
        if (!w) return;
        var seen = {};
        (w.units || []).forEach(function (u) {
          if (seen[u.sound] || !soundVouched(u.sound)) return;
          seen[u.sound] = true;
          ['girl', 'boy'].forEach(function (voice) {
            loadClip(voice, 'letter-sound-' + u.sound, 'phrase');
          });
        });
      });
    };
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
      return 'audio/' + voice + '/word-' + id + '.mp3';
    }
    /* (Re)create the context when missing or closed; resume
     * whenever it is not running. Only playback needs it. */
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
    /* Warming is its own factory over this channel's loader
     * (createWarm, above): clips fetched ahead of play. */
    var warm = createWarm(loadClip, registry);
    function stop() {
      liveSources.forEach(function (s) {
        try { s.stop(); } catch (e) {}
      });
      liveSources = [];
      if (chain && !chain.done) chain.finish();
    }
    /* One clip, in its voice. The buffer must already be in
     * hand — the preflight in speakChantFor decides
     * canonical-or-silent, so a clip never waits or substitutes. */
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
     * clips are not all in hand or the chant was stopped. */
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
     * flagged by the gate, or this browser cannot play clips.
     * Reported as clips-silent; completes in the caller's tick. */
    function visualChant(onend, onstart) {
      deps.report({ mode: 'clips-silent', girl: null, guy: null });
      if (onstart) onstart();
      if (onend) onend();
    }
    /* The parts for one encounter: the whole word, the
     * target sound's letter clip repeated (twice at the
     * word's edges, three times in the middle; omitted when
     * that sound is silent), the whole word again — voices
     * alternating, the lead flipping per chant. */
    function clipPlan(wordObj, pos) {
      var lead = leadGirl ? 'girl' : 'boy';
      leadGirl = !leadGirl;
      var other = lead === 'girl' ? 'boy' : 'girl';
      var plan = [];
      function push(id, kind) {
        plan.push([plan.length % 2 === 0 ? lead : other, id, kind]);
      }
      push(wordObj.id, 'whole');
      var units = wordObj.units || [];
      var anchor = units[pos];
      if (anchor) {
        pushSoundMiddle(push, anchor.sound, soundReps(pos, units.length));
      }
      push(wordObj.id, 'whole');
      return plan;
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
    /* The chant calls are their own factory over this
     * channel's plan machinery, below (createChantCalls);
     * the plan builders stay here, where the lead flips. */
    function chantPlanFor(wordObj, pos) { return clipPlan(wordObj, pos); }
    function rivalPlanFor(rivalId) {
      var plan = rivalPlan(registry(), rivalId, leadGirl);
      leadGirl = !leadGirl;
      return plan;
    }
    function correctPlanFor(wordObj, pos) {
      var plan = correctPlan(registry(), wordObj, pos, leadGirl);
      leadGirl = !leadGirl;
      return plan;
    }
    var chants = createChantCalls({
      startClipChant: startClipChant, visualChant: visualChant,
      registry: registry, chantPlan: chantPlanFor, rivalPlan: rivalPlanFor,
      correctPlan: correctPlanFor });
    /* The letter clips (the per-key speech) are their own
     * factory over this channel's plan machinery, below. */
    var letters = createLetterChannel({
      startClipChant: startClipChant, visualChant: visualChant,
      registry: registry });
    return { speakChantFor: chants.speakChantFor,
      speakRivalResponse: chants.speakRivalResponse,
      speakCorrectResponse: chants.speakCorrectResponse,
      speakLetter: letters.speakLetter, speakBlend: letters.speakBlend,
      warm: warm, stop: stop };
  }

  /* ================= chant calls =================
   * The three chant entry points, as a factory over the clip
   * channel's plan machinery (the letter channel's shape):
   * each decides canonical-or-silent from the manifests and
   * hands its plan to the channel. No WebAudio or no fetch
   * at all (a headless boot, a genuinely incapable browser)
   * settles visual-only at once — the channel cannot ever
   * play, so there is nothing to wait for. */
  function createChantCalls(shared) {
    function canPlay() {
      return typeof fetch === 'function' &&
        !!(window.AudioContext || window.webkitAudioContext);
    }
    /* The chant for one encounter target: canonical clips
     * for a bank word the gate verified, visual-only for any
     * word without a verified entry — flagged by the gate or
     * simply unlisted. There is no device substitute (the
     * device channel was retired when the second increment
     * covered the whole bank, 2026-12-28). */
    function speakChantFor(token, wordObj, pos, onend, onstart) {
      var reg = shared.registry();
      var entry = reg && reg.clips ? reg.clips[wordObj.id] : null;
      if (!entry || !canPlay()) {
        shared.visualChant(onend, onstart);
        return;
      }
      shared.startClipChant(token, shared.chantPlan(wordObj, pos),
        onend, onstart);
    }
    /* The rival tap's answer: the gated praise phrase, then
     * the rival word's own chant in the encounter pattern —
     * whole / its sound repeated (anchored on the rival
     * sound) / whole — with the voices alternating across
     * the WHOLE response, praise included. A rival word with
     * no vouched entry earns silence, never a device voice;
     * a praise the gate has not vouched for drops out of the
     * plan and the chant still sounds. */
    function speakRivalResponse(token, rivalId, onend, onstart) {
      var reg = shared.registry();
      if ((!rivalEntry(reg, rivalId) && !hasPraise(reg)) || !canPlay()) {
        shared.visualChant(onend, onstart);
        return;
      }
      shared.startClipChant(token, shared.rivalPlan(rivalId),
        onend, onstart);
    }
    /* The correct answer's response (both operations): the
     * greater praise, then the target word's own chant —
     * and only when the plan ends does the caller present
     * the party, so the shared success jingle follows the
     * sequence, never under it. A word with no vouched
     * entry earns the visual settle, never a device voice;
     * a praise the gate has not vouched for drops out of
     * the plan and the chant still sounds. */
    function speakCorrectResponse(token, wordObj, pos, onend, onstart) {
      var reg = shared.registry();
      var entry = reg && reg.clips ? reg.clips[wordObj.id] : null;
      if (!entry || !canPlay()) {
        shared.visualChant(onend, onstart);
        return;
      }
      shared.startClipChant(token, shared.correctPlan(wordObj, pos),
        onend, onstart);
    }
    return { speakChantFor: speakChantFor,
      speakRivalResponse: speakRivalResponse,
      speakCorrectResponse: speakCorrectResponse };
  }

  /* ================= letter clips =================
   * The per-key speech, on the clip channel's plan machinery:
   * a letter SOUND (decoding's key taps) or a letter NAME
   * (encoding's minor-key taps and wrong-pick feedback) is a
   * one-clip plan the phrase URL shape serves. The letter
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
     * turn (an unvouched sound is skipped in silence), then
     * the whole word in the opposite voice from the lead. A
     * word with no whole clip is silent here too. */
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
