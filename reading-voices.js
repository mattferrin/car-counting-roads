/* Word Solve — the chant's voices.
 *
 * The chant runs on TWO channels, chosen per word:
 *
 * CANONICAL CLIPS (the whole word bank): the chant is the
 * whole word, then the target sound's own letter clip
 * repeated, then the whole word again (Matt's corrected
 * pattern, 2026-12-28) — "cat … kuh, kuh … cat" for CAT at
 * C. The sound repeats twice at the word's edges, three
 * times in the middle. The synthesizer is only ever fed full
 * words plus the isolated sound, never fragments, so the
 * repeated unit is the letter channel's clip
 * (reading-letter-clips.js) — one sound source for the whole
 * app. A target sound the letter gate left silent omits the
 * middle — whole / whole — never a substitute. A sound the
 * gate vouched for ONE voice only (the manifest names the
 * voice — ay is the boy's alone, Matt's call, 2026-12-29)
 * sounds in that voice in both slots: the resolution is one
 * rewrite at this channel's door (resolvePlanVoices), so
 * chants, blends and key taps all inherit it and no caller
 * special-cases it. The parts are
 * pre-generated clips in the app's two canonical voices
 * (girl qvd_01406 / boy qvd_02430, the pair Solve's counting
 * speaks), alternating across the parts, the lead flipping
 * per encounter. Every clip passed the Whisper gate (the two
 * generate-*-clips.py scripts); reading-word-clips.js is the
 * manifest of what passed. The policy is the app's own
 * canonical-or-silent: a chant whose clips are not decoded
 * inside the bounded acquire grace is VISUAL-ONLY for that
 * encounter, and a gate-flagged word (manifest `silent`)
 * never sounds at all — but a decoded chant whose context
 * is merely not running yet (a fresh page before its first
 * tap) is HELD, not settled: it starts when the context
 * returns, the shared transport's song discipline
 * (quest-audio.js) applied to speech. Playback follows the
 * counting-voice.js standalone-transport pattern: fetch +
 * decode into buffers, warm the rotation's active words
 * ahead of play, one bounded grace, per-clip watchdogs,
 * stop() cuts every source.
 *
 * THE RIVAL RESPONSE (Matt, 2026-12-28) runs on this channel
 * too: a rival tap (either operation) is answered with the
 * gated praise phrase ("Good job — almost!") and then the
 * RIVAL word's own chant — same pattern, anchored on the
 * rival sound, voices alternating across the whole response;
 * the correct answer's response is the rung above it
 * (correctPlan, below). Clips or silence, never a device voice.
 *
 * LETTER CLIPS (the per-key speech — decoding's key taps
 * speak letter SOUNDS, encoding's minor-key taps and
 * wrong-pick feedback speak letter NAMES): one-clip plans
 * through the same machinery (kind 'phrase'), generated and
 * gated by scripts/generate-letter-clips.py, vouched by
 * reading-letter-clips.js; an unvouched sound or name is
 * SILENT. The stage-4 blend is clip speech too: the units'
 * sound clips in turn, then the whole-word clip. Voices
 * alternate across taps.
 *
 * THERE IS NO DEVICE CHANNEL (retired 2026-12-28, when the
 * second clip increment covered the whole bank): Matt judged
 * the device voices on his phone and rejected them, so a word
 * with no verified clips chants VISUALLY — canonical-or-
 * silent, no speechSynthesis path in this module at all.
 * The mode a chant used is reported through deps.report
 * (window.ReadingQuest.chantVoices): 'clips', 'clips-silent'.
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
  var CLIP_LOAD_TIMEOUT_MS = 4000;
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
  /* The letter channel's authority: a sound counts only when
   * the letter manifest vouches for its clip. A sound it left
   * silent earns NO middle in a chant — never a substitute. */
  function soundVouched(sound) {
    var reg = window.ReadingLetterClips;
    return !!(reg && reg.sounds && reg.sounds[sound]);
  }
  /* A manifest entry that NAMES a voice (a string instead of
   * true) vouches for that voice alone: the planned voice
   * resolves to it, whichever slot the alternation dealt.
   * Both-voice entries (true) resolve to the planned voice,
   * untouched. */
  function clipVoice(table, key, planned) {
    var reg = window.ReadingLetterClips;
    var t = reg ? reg[table] : null;
    var v = t ? t[key] : null;
    return typeof v === 'string' ? v : planned;
  }
  function soundClipVoice(sound, planned) {
    return clipVoice('sounds', sound, planned);
  }
  /* Every plan the channel plays passes this one door: a
   * letter part whose sound (or name) is vouched for a
   * single voice is rewritten to that voice, so a boy-only
   * sound sounds in the boy's clip in BOTH alternation
   * slots — by construction, for chants, blends and key
   * taps alike, with no per-sound case anywhere else. */
  function resolvePlanVoices(plan) {
    return plan.map(function (part) {
      var m = /^letter-(sound|name)-(.+)$/.exec(part[1]);
      if (!m) return part;
      var v = clipVoice(m[1] === 'sound' ? 'sounds' : 'names',
        m[2], part[0]);
      return v === part[0] ? part : [v, part[1], part[2]];
    });
  }
  /* How many times a chant repeats its target sound: twice
   * at the word's edges (first or last sound), three times
   * in the middle, where the sound is easier to lose. */
  function soundReps(pos, count) {
    return (pos === 0 || pos === count - 1) ? 2 : 3;
  }
  /* Push a chant's middle onto a plan: the anchor sound's
   * letter clip, repeated — or nothing, when the gate left
   * that sound silent (the chant is then whole / whole). */
  function pushSoundMiddle(push, sound, reps) {
    if (!sound || !soundVouched(sound)) return;
    for (var i = 0; i < reps; i++) push('letter-sound-' + sound, 'phrase');
  }
  /* The rival word's anchor: its FIRST sound (a rival earns
   * its place by it — KITE and CAT are bank words; CITY rides
   * the target's decodeRival data), an edge sound, repeated twice. */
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
  /* The response plan: the praise phrase (when vouched), then
   * the rival's chant, voices alternating from the lead. */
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
  /* The correct answer's plan (Matt, 2026-12-29): the greater
   * praise ("Great job. You're right."), then the word's own
   * chant anchored on the position just answered — the rival
   * plan's exact shape, one rung up. */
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
  function createClipChannel(deps) {
    var audioCtx = null;
    var clipBuffers = {};  // "girl:cat:whole" -> AudioBuffer (or false)
    var clipPromises = {}; // key -> Promise<AudioBuffer|null>
    var liveSources = [];  // sounding sources, so stop() cuts them
    var chain = null;      // the in-flight clip chant, if any
    var heldChain = null;  // a chant held on a non-running context
    var leadGirl = true;   // the lead voice flips per clip chant
    function registry() { return window.ReadingWordClips || null; }
    function clipKey(voice, id, kind) { return voice + ':' + id + ':' + kind; }
    function clipUrl(voice, id, kind) {
      if (kind === 'phrase') return 'audio/' + voice + '/' + id + '.mp3';
      return 'audio/' + voice + '/word-' + id + '.mp3';
    }
    /* The held chant's retry: when the context runs, the held
     * chant starts. Its one caller is startClipChant's
     * adoption — the module never starts a held chant on its
     * own, so the controller's rescue owns the framing order
     * (the opening song first, then the announcement). */
    function retryHeld() {
      var my = heldChain;
      if (!my || my.done) return;
      if (audioCtx && audioCtx.state === 'running') {
        heldChain = null;
        my.held = false;
        runClipPlan(my, my.plan, my.needed, my.token, my.onstart);
      }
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
      var raw = Promise.resolve()
        .then(function () { return fetch(clipUrl(voice, id, kind)); })
        .then(function (r) {
          if (!r.ok) throw new Error('clip fetch ' + r.status + ' ' + key);
          return r.arrayBuffer();
        })
        .then(function (buf) { return ctx.decodeAudioData(buf); });
      /* The decode is raced against a bound. On iOS a decode
       * issued while the context is locked can stay pending
       * far beyond any fetch — in the worst case until the
       * first gesture — and an unbounded pending promise
       * cached here would be returned to every later chant,
       * wedging the clip (and every chant needing it) for
       * the page's life. The race loser is dropped and the
       * cache entry clears, so the next acquire retries the
       * decode — by then, on a running context, it lands. */
      var p = Promise.race([raw, new Promise(function (res) {
        setTimeout(function () { res(null); }, CLIP_LOAD_TIMEOUT_MS);
      })]).then(function (decoded) {
          if (clipPromises[key] === p) delete clipPromises[key];
          if (decoded) clipBuffers[key] = decoded;
          return decoded || null;
        }, function () {
          /* A failed load is not latched as missing: the entry
           * clears, so the next chant or warm retries. */
          if (clipPromises[key] === p) delete clipPromises[key];
          return null;
        });
      clipPromises[key] = p;
      return p;
    }
    /* Warming is its own factory over this channel's loader
     * (reading-voice-warm.js): clips fetched ahead of play. */
    var warm = window.ReadingVoiceWarm.create(loadClip, registry, soundVouched, soundClipVoice);
    function stop() {
      liveSources.forEach(function (s) {
        try { s.stop(); } catch (e) {}
      });
      liveSources = [];
      if (chain && !chain.done) chain.finish(true);
    }
    /* One clip, in its voice. The buffer must already be in
     * hand — the preflight decides canonical-or-silent, so a
     * clip never waits or substitutes. */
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
          if (my.stepStart) my.stepStart();
        } catch (e) { finish(true); }
      });
    }
    function boundedWait(promises, ms) {
      return Promise.race([
        Promise.all(promises),
        new Promise(function (res) { setTimeout(res, ms); })
      ]);
    }
    /* The visual-only settle, one source for every path that
     * reaches it: report the silent mode, fire begin, finish. */
    function settleSilent(my, onstart) {
      deps.report({ mode: 'clips-silent', girl: null, guy: null });
      if (onstart) onstart();
      my.finish();
    }
    /* The clip chant's second half: play the plan in order —
     * or settle visual-only if the clips are not all in hand. */
    function runClipPlan(my, plan, needed, token, onstart) {
      if (my.done || my.stepping) return;
      if (token !== deps.chantToken()) {
        settleSilent(my, onstart);
        return;
      }
      var buffersReady = needed.every(function (key) {
        return !!clipBuffers[key];
      });
      if (!buffersReady) {
        if (!audioCtx || audioCtx.state !== 'running') {
          /* HELD, not settled — the acquire is gated on the
           * same unlock as playback: on iOS a decode issued
           * on a locked context can stay pending until the
           * first gesture, so "not ready" inside the grace
           * says nothing about the clips while the context
           * is locked. Settling here spent the arrival chant
           * on silence and left Hear again as the only
           * ignition (device, 2026-12-29 — the framing fix's
           * held branch covered only clips already decoded;
           * on this entry path the decode itself is the
           * gated step). The rescue's adoption re-acquires
           * on the live context (below). A context that is
           * closed, not merely locked, settles as before. */
          if (audioCtx && audioCtx.state !== 'closed') {
            my.held = true;
            heldChain = my;
            return;
          }
          settleSilent(my, onstart);
          return;
        }
        if (!my.reacquired) {
          /* The context is live and the clips are still not
           * in hand — they may be landing from the unlock
           * this instant (the rescue's adoption): re-issue
           * the acquire once, on the running context, with
           * the same bounded grace. A load still short after
           * that is a genuinely failed frame and settles
           * silent — the standing policy, unchanged. */
          my.reacquired = true;
          var prep = planLoads(plan);
          my.needed = prep.needed;
          boundedWait(prep.loads, CLIP_GRACE_MS).then(function () {
            runClipPlan(my, plan, prep.needed, token, onstart);
          });
          return;
        }
        settleSilent(my, onstart);
        return;
      }
      if (!audioCtx || audioCtx.state !== 'running') {
        /* HELD, not settled: the clips are in hand and the only
         * blocker is a context that has not started — a fresh
         * page before its first tap. Settling here (the old
         * behaviour) spent the encounter's one announcement on
         * silence and left Hear again as the only way to hear
         * it; the transport's songs are never dropped for this,
         * and now the chant is not either. begin never fires
         * while held, so the controller's watchdog arms its
         * first-tap rescue, whose adopting re-entry starts
         * the chant once the context returns. Every exit
         * still settles it — stop() and the token guard. */
        if (audioCtx && audioCtx.state !== 'closed') {
          my.held = true;
          heldChain = my;
          return;
        }
        settleSilent(my, onstart);
        return;
      }
      my.stepping = true;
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
        if (i >= plan.length) { my.finish(); return; }
        if (token !== deps.chantToken() || !deps.soundOn()) {
          /* Superseded or muted between parts: the plan did
           * not play out — an interruption, not an ending. */
          my.finish(true);
          return;
        }
        // The step observer hears each part as it STARTS, so a
        // visual layer bound to it cannot drift from the audio.
        my.stepStart = function () { if (my.onStep) my.onStep(plan[i], i); };
        playClip(plan[i][0], plan[i][1], plan[i][2], my)
          .then(function () { step(i + 1); });
      })(0);
    }
    /* A chant that shows but does not sound (gate-flagged word,
     * or a browser that cannot play clips): clips-silent. */
    function visualChant(onend, onstart) {
      deps.report({ mode: 'clips-silent', girl: null, guy: null });
      if (onstart) onstart();
      if (onend) onend();
    }
    /* The parts for one encounter: whole word, the target
     * sound's clip repeated (soundReps; omitted when that
     * sound is silent), whole word again — voices alternating,
     * the lead flipping per chant. */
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
     * the settled acquire to runClipPlan within the grace.
     * Letter parts are voice-resolved on entry (above). */
    function startClipChant(token, plan, onend, onstart, onstep) {
      plan = resolvePlanVoices(plan);
      if (chain && !chain.done) {
        /* A held chant re-entered under its own token — the
         * controller's first-tap rescue replaying the pending
         * chant — is ADOPTED, never finished and replaced: the
         * rescue exists to play this chant. Its retry is kicked;
         * its original callbacks still own its ending. */
        if (chain.held && chain.token === token) { retryHeld(); return; }
        if (chain.stepping && chain.token === token) return;
        chain.finish(true);
      }
      var my = { done: false, held: false, stepping: false, token: token,
        plan: plan, needed: null, onstart: onstart, reacquired: false,
        cancelClip: null, onClipStart: null, onStep: onstep || null };
      /* finish(interrupted): the chain's one ending, in two
       * kinds. A plan that played to its end (or settled
       * silent by design) ends plainly; a chain CUT — by
       * stop(), by a newer chain superseding it, by the step
       * guard finding its token stale — ends interrupted,
       * and says so: the correct answer's callback presents
       * the party, and a cut sequence must present it as an
       * interrupted presentation (its song suppressed), never
       * as a played-out one — a plain ending there started
       * the celebration song under whatever cut the sequence
       * (device, 2026-12-29: Hear again mid-sequence duetted
       * the replayed chant with Look Again). */
      my.finish = function (interrupted) {
        if (my.done) return;
        my.done = true;
        if (chain === my) chain = null;
        if (heldChain === my) heldChain = null;
        if (my.cancelClip) my.cancelClip();
        if (onend) onend(interrupted === true);
      };
      chain = my;
      if (!deps.soundOn()) { settleSilent(my, onstart); return; }
      var prep = planLoads(plan);
      my.needed = prep.needed;
      boundedWait(prep.loads, CLIP_GRACE_MS).then(function () {
        runClipPlan(my, plan, prep.needed, token, onstart);
      });
    }
    /* The chant calls are their own factory over this channel's
     * plan machinery, below; the plan builders stay here. */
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
    /* The letter clips: their own factory (reading-letter-channel.js). */
    var letters = window.ReadingLetterChannel.create({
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
   * channel's plan machinery: each decides canonical-or-silent
   * from the manifests and hands its plan to the channel. No
   * WebAudio or no fetch settles visual-only at once. */
  function createChantCalls(shared) {
    function canPlay() {
      return typeof fetch === 'function' &&
        !!(window.AudioContext || window.webkitAudioContext);
    }
    /* The chant for one encounter target: canonical clips for
     * a gate-verified bank word, visual-only for any word
     * without a verified entry. No device substitute exists. */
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
     * the rival word's own chant in the encounter pattern,
     * voices alternating across the WHOLE response. An
     * unvouched rival earns silence; an unvouched praise
     * drops out of the plan and the chant still sounds. */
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
     * greater praise, then the target word's own chant — the
     * caller presents the party only when the plan ends, so
     * the jingle follows the sequence, never under it. An
     * unvouched word earns the visual settle; an unvouched
     * praise drops out and the chant sounds. */
    function speakCorrectResponse(token, wordObj, pos, onend, onstart, onstep) {
      var reg = shared.registry();
      var entry = reg && reg.clips ? reg.clips[wordObj.id] : null;
      if (!entry || !canPlay()) {
        shared.visualChant(onend, onstart);
        return;
      }
      shared.startClipChant(token, shared.correctPlan(wordObj, pos),
        onend, onstart, onstep);
    }
    return { speakChantFor: speakChantFor,
      speakRivalResponse: speakRivalResponse,
      speakCorrectResponse: speakCorrectResponse };
  }


  window.ReadingVoices = { create: create };
})();
