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
 * almost line — the gated teaching line naming the rival
 * letter and the sound it shares ("Almost! Letter K says ka
 * too."; in decoding, the rival word's own form) — and then
 * the RIVAL word's own chant — same pattern, anchored on the
 * rival sound, voices alternating across the whole response;
 * the correct answer's response carries the praise the rival
 * lacks (correctPlan, below; the praise rebalance, Matt,
 * 2026-12-29). Clips or silence, never a device voice.
 *
 * LETTER CLIPS (the per-key speech — decoding's key taps
 * speak letter SOUNDS, encoding's minor-key taps and
 * wrong-pick feedback speak letter NAMES): one-clip plans
 * through the same machinery (kind 'phrase'), generated and
 * gated by scripts/generate-letter-clips.py, vouched by
 * reading-letter-clips.js; an unvouched sound or name is
 * SILENT. The stage-4 blend is clip speech too: the units'
 * sound clips in turn, then the whole-word clip. Voices
 * alternate across taps. Encoding's CHOICE taps speak the
 * tapped letter's name too (Matt, 2026-12-29 — no silent
 * taps): where the tap sets a plan off — a completion, a
 * stage-4 advance — the name is composed as that plan's
 * lead (pushNameLead), never as a competing clip.
 *
 * THERE IS NO DEVICE CHANNEL (retired 2026-12-28, when the
 * second clip increment covered the whole bank): Matt judged
 * the device voices on his phone and rejected them, so a word
 * with no verified clips chants VISUALLY — canonical-or-
 * silent, no device-speech path in this module at all.
 * The mode a chant used is reported through deps.report
 * (window.ReadingQuest.chantVoices): 'clips', 'clips-silent'.
 *
 * The plan builders (the chant's and the responses' shapes)
 * live in reading-plans.js, split at the size cap like the
 * warming and letter halves; this module owns the channel:
 * loading, the one-chain discipline, playback.
 *
 * Loaded before the controller, like reading-decode.js and
 * reading-naked.js; the controller hands its live state to
 * create() once, at session setup. */
(function () {
  'use strict';

  /* Just under the controller's 1200 ms held-chant watchdog,
   * so a chant still acquiring then has already settled. */
  var CLIP_GRACE_MS = 1100;
  var CLIP_LOAD_TIMEOUT_MS = 4000;
  var WATCHDOG_MARGIN_MS = 750;
  /* How long a chant may sit HELD on a not-running context
   * before it settles silent (the arming lives in
   * createHeldChant's hold): the transport's own defer window
   * for a song waiting on a suspended context
   * (quest-audio.js's JINGLE_DEFER_MS) is the precedent —
   * the same 2500 ms.
   * The defect it closes (Matt, 2026-12-30, build
   * 3b4662b): a hold was a wait for the first gesture with
   * no end — a chant held on a locked context settled only
   * when a tap re-entered it, so on a cold entry the
   * arrival completed, the word dealt, and the KEYBOARD
   * (which renders from the chant's finish) never appeared
   * until the child tapped something: Hear again had
   * become the ignition, the #279 rule broken one layer
   * down. The bound completes the channel's own settle
   * discipline — every sibling path already settles (the
   * load race, the reacquire-exhausted settle, the
   * per-clip watchdog); the hold was the one wait with no
   * end. At the bound: a context that has started running
   * is joined (the held retry); a still-locked one settles
   * the chain silent WITHOUT claiming its begin — the
   * reacquire-exhausted semantics — so the owner's finish
   * renders the board and keeps the first-tap rescue
   * armed: the chant is still owed, never spent, and the
   * first tap replays it whole. */
  var HOLD_BOUND_MS = 2500;

  function create(deps) { return createClipChannel(deps); }
  /* The plan builders live in reading-plans.js (split at
   * the size cap, like the warming and letter halves):
   * the shapes this channel plays. Bound here under their
   * own names, so the channel's call sites read as they
   * always have. */
  var PLANS = window.ReadingPlans;
  var rivalEntry = PLANS.rivalEntry, hasPhrase = PLANS.hasPhrase,
    soundVouched = PLANS.soundVouched, soundClipVoice = PLANS.soundClipVoice,
    resolvePlanVoices = PLANS.resolvePlanVoices, chantPlan = PLANS.chantPlan,
    rivalPlan = PLANS.rivalPlan, correctPlan = PLANS.correctPlan;
  /* One settle in this channel must NOT claim the chant
   * began: the reacquire-exhausted settle in awaitClips,
   * where the clips never landed (on iOS a decode issued on
   * a locked context can stay pending past every bound —
   * the load timed out, it did not answer). Firing begin
   * there told the owner the chant had started, and its
   * finish cleared the first-tap rescue's pending mark —
   * the encounter stood dealt and permanently silent, no
   * tap able to replay it (Matt, 2026-12-30: a Word
   * exercise handed off from a sounding Count exercise was
   * silent from its start, taps included). That settle
   * passes skipBegin; the owner's finish keeps the rescue
   * armed and the first tap replays it on a live context. */
  /* The silent settles, as their own factory over the
   * channel's report. */
  function createSilentSettles(report) {
    /* The visual-only settle. */
    function settleSilent(my, onstart, skipBegin) {
      report({ mode: 'clips-silent', girl: null, guy: null });
      if (onstart && !skipBegin) onstart();
      my.finish();
    }
    /* A chant that shows but does not sound (gate-flagged word,
     * or a browser that cannot play clips): clips-silent. */
    function visualChant(onend, onstart) {
      report({ mode: 'clips-silent', girl: null, guy: null });
      if (onstart) onstart();
      if (onend) onend();
    }
    return { settleSilent: settleSilent, visualChant: visualChant };
  }

  /* The held chant, as its own factory over the
   * channel's pieces: a chant held on a non-running
   * context, the bound armed for it, and its retry when
   * the context runs (startClipChant's adoption only).
   * deps: { getCtx, settleSilent, runClipPlan }. */
  function createHeldChant(deps) {
    var heldChain = null, holdTimer = null, holdTimerFor = null; // a chant held on a non-running context, and the bound armed for it
    function retry() {
      var my = heldChain;
      if (!my || my.done) return;
      var ctx = deps.getCtx();
      if (ctx && ctx.state === 'running') {
        heldChain = null;
        my.held = false;
        deps.runClipPlan(my, my.plan, my.needed, my.token, my.onstart);
      }
    }
    /* Hold for the rescue's adoption; a closed context settles. */
    function hold(my, onstart) {
      var ctx = deps.getCtx();
      if (ctx && ctx.state !== 'closed') {
        my.held = true; heldChain = my;
        if (holdTimerFor !== my) {
          if (holdTimer) clearTimeout(holdTimer);
          holdTimerFor = my;
          holdTimer = setTimeout(function () {
            var mine = holdTimerFor;
            holdTimer = null; holdTimerFor = null;
            if (!mine || mine.done || heldChain !== mine) return;
            var c = deps.getCtx();
            if (c && c.state === 'running') {
              retry(); return;
            }
            deps.settleSilent(mine, mine.onstart, true);
          }, HOLD_BOUND_MS);
        }
        return;
      }
      deps.settleSilent(my, onstart);
    }
    /* A finished chain drops its held seat (its finish's duty). */
    function release(my) { if (heldChain === my) heldChain = null; }
    return { retry: retry, hold: hold, release: release };
  }

  function createClipChannel(deps) {
    var audioCtx = null;
    var clipBuffers = {};  // "girl:cat:whole" -> AudioBuffer (or false)
    var clipPromises = {}; // key -> Promise<AudioBuffer|null>
    var liveSources = [];  // sounding sources, so stop() cuts them
    var chain = null;      // the in-flight clip chant, if any
    var leadGirl = true, tapGuard = window.TapSpeechDedupe ? window.TapSpeechDedupe.create() : null; // leadGirl: the lead voice flips per clip chant; tapGuard: this channel's dedupe guard instance (tap-speech-dedupe.js), handed to the letter channel through shared below
    var narration = window.NarrationHold.create(); // the narration hold (narration-hold.js — ONE home, shared with the Count and Shape doors): at this door the blend and the guide's replay hold the voice while they sound and the letter channel's tap speech yields; the two submit responses are begins, not holds (their own comments); ONE VOICE AT A TIME, Matt, 2027-01-01
    function registry() { return window.ReadingWordClips || null; }
    function clipKey(voice, id, kind) { return voice + ':' + id + ':' + kind; }
    function clipUrl(voice, id, kind) {
      if (kind === 'phrase') return 'audio/' + voice + '/' + id + '.mp3';
      return 'audio/' + voice + '/word-' + id + '.mp3';
    }
    /* The reset door (Repros 12/16/17): a context that
     * will not run is closed and dropped (the next
     * ensureCtx replaces it inside the gesture), and
     * unsettled clip loads are dropped. Decoded buffers
     * are kept; a running context is left as it is. */
    function resetCtx() {
      if (audioCtx && audioCtx.state !== 'running') {
        try { audioCtx.close(); } catch (e) {}
        audioCtx = null;
      }
      Object.keys(clipPromises).forEach(function (k) {
        if (clipBuffers[k] === undefined) delete clipPromises[k];
      });
    }
    /* (Re)create the context when missing or closed. */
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
    /* The first tap anywhere is the game's audio unlock. */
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
      /* The decode is raced against a bound: on iOS a decode
       * issued on a locked context can stay pending until
       * the first gesture, and an unbounded pending promise
       * cached here would wedge the clip for the page's
       * life. The loser is dropped, the entry clears, and
       * the next acquire retries on a running context. */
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
    /* Warming: its own factory over this channel's loader. */
    var warm = window.ReadingVoiceWarm.create(loadClip, registry, soundVouched, soundClipVoice);
    /* The silent settles and the held chant (module-level
     * factories, above), over this channel's pieces. */
    var settles = createSilentSettles(deps.report);
    var settleSilent = settles.settleSilent, visualChant = settles.visualChant;
    var heldChant = createHeldChant({ getCtx: function () { return audioCtx; },
      settleSilent: settleSilent, runClipPlan: runClipPlan });
    function stop() {
      narration.releaseAll(); // the stop duty releases every narration hold with the channel (narration-hold.js) — a Sing start's preemption stop, through the page's stopSpeech, is the held narration's one release
      if (tapGuard) tapGuard.clear(); liveSources.forEach(function (s) { // the tap claim drops with the stop
        try { s.stop(); } catch (e) {}
      });
      liveSources = [];
      if (chain && !chain.done) chain.finish(true);
    }
    /* One clip, in its voice; the buffer must already be in
     * hand — the preflight decides canonical-or-silent. */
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
          /* Demonstrated playback (Repro 13): the heal
           * feed for the sound judge. Silent settles
           * never reach this site — they start no source. */
          if (deps.onSound) deps.onSound();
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
    /* The clips are not all in hand. While the context is
     * locked nothing can be concluded — on iOS the decode
     * itself is gated on the lock (device, 2026-12-29). */
    function awaitClips(my, plan, token, onstart) {
      if (!audioCtx || audioCtx.state !== 'running') {
        heldChant.hold(my, onstart); return;
      }
      if (my.reacquired) { settleSilent(my, onstart, true); return; }
      my.reacquired = true;
      var prep = planLoads(plan);
      my.needed = prep.needed;
      boundedWait(prep.loads, CLIP_GRACE_MS).then(function () {
        runClipPlan(my, plan, prep.needed, token, onstart);
      });
    }
    /* The clip chant's second half: play the plan in order. */
    function runClipPlan(my, plan, needed, token, onstart) {
      if (my.done || my.stepping) return;
      if (token !== deps.chantToken()) {
        settleSilent(my, onstart);
        return;
      }
      var buffersReady = needed.every(function (key) {
        return !!clipBuffers[key];
      });
      if (!buffersReady) { awaitClips(my, plan, token, onstart); return; }
      if (!audioCtx || audioCtx.state !== 'running') {
        heldChant.hold(my, onstart); return;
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
          my.finish(true); // superseded or muted mid-plan: a cut
          return;
        }
        // The step observer hears each part as it STARTS, so a
        // visual layer bound to it cannot drift from the audio.
        my.stepStart = function () { if (my.onStep) my.onStep(plan[i], i); };
        playClip(plan[i][0], plan[i][1], plan[i][2], my)
          .then(function () { step(i + 1); });
      })(0);
    }
    /* The channel's ONE voice-alternation state: every plan it
     * plays draws its lead here and flips it (the letter half too). */
    function takeLead() {
      var lead = leadGirl;
      leadGirl = !leadGirl;
      return lead;
    }
    /* Start loading every distinct clip the plan needs (plus a context resume); returns the keys and the promises. */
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
    /* The clip chant's first half: own the chain, then hand the settled acquire to runClipPlan within the grace. */
    function startClipChant(token, plan, onend, onstart, onstep) {
      plan = resolvePlanVoices(plan);
      if (chain && !chain.done) {
        /* A held chant re-entered under its own token (the
         * first-tap rescue) is ADOPTED, never replaced: its
         * retry is kicked; its callbacks still own its ending. */
        if (chain.held && chain.token === token) { heldChant.retry(); return; }
        if (chain.stepping && chain.token === token) return;
        chain.finish(true);
      }
      var my = { done: false, held: false, stepping: false, token: token,
        plan: plan, needed: null, onstart: onstart, reacquired: false,
        cancelClip: null, onClipStart: null, onStep: onstep || null };
      /* finish(interrupted): a plan that played out (or
       * settled silent by design) ends plainly; a chain CUT
       * — stop(), supersession, a stale token at the step
       * guard — ends interrupted and says so, so the party
       * it triggers presents with its song suppressed
       * (device, 2026-12-29: a plain ending there duetted
       * the celebration song with the interrupting sound). */
      my.finish = function (interrupted) {
        if (my.done) return;
        my.done = true;
        if (chain === my) chain = null;
        heldChant.release(my);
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
    /* The chant calls are their own factory over this channel's plan machinery, below. */
    function chantPlanFor(wordObj, pos, nameKey) { return chantPlan(wordObj, pos, takeLead(), nameKey); }
    function rivalPlanFor(rivalId, lineId) {
      return rivalPlan(registry(), rivalId, takeLead(), lineId);
    }
    function correctPlanFor(wordObj, pos, nameKey) {
      return correctPlan(registry(), wordObj, pos, takeLead(), nameKey);
    }
    var chants = createChantCalls({
      startClipChant: startClipChant, visualChant: visualChant,
      registry: registry, chantPlan: chantPlanFor, rivalPlan: rivalPlanFor,
      correctPlan: correctPlanFor, narration: narration });
    /* The letter clips: their own factory (reading-letter-channel.js). */
    var letters = window.ReadingLetterChannel.create({
      startClipChant: startClipChant, visualChant: visualChant,
      registry: registry, takeLead: takeLead, tapGuard: tapGuard,
      narration: narration, bumpToken: deps.bumpToken });
    function loadEssential(wordObj, pos) {
    /* This subject's essential set for one encounter, as
     * the sound judge's probe (solve-sound-judge.js): every
     * clip the encounter's chant plan and its correct-
     * response plan name, in the voices the plans resolve
     * to — the whole word, the target sound's repeats, the
     * praise pair. A part the gates left silent is absent
     * from the plans by design and earns no probe; a word
     * with no vouched entry at all is silent by design the
     * same way (its chant is the visual settle), so it
     * judges ready — only a clip the plans DO name and
     * cannot load fails the exercise. */
      var reg = registry();
      if (!reg || !reg.clips || !reg.clips[wordObj.id]) {
        return Promise.resolve(true);
      }
      if (typeof fetch !== 'function' ||
          !(window.AudioContext || window.webkitAudioContext)) {
        return Promise.resolve(false);
      }
      var keys = {};
      [chantPlanFor(wordObj, pos), correctPlanFor(wordObj, pos)]
        .forEach(function (plan) {
          resolvePlanVoices(plan).forEach(function (part) {
            keys[clipKey(part[0], part[1], part[2])] = part;
          });
        });
      var parts = Object.keys(keys).map(function (k) { return keys[k]; });
      return Promise.all(parts.map(function (part) {
        return loadClip(part[0], part[1], part[2]);
      })).then(function (r) {
        return r.every(function (b) { return !!b; });
      });
    }
    function audioClock() { return audioCtx ? { state: audioCtx.state, currentTime: audioCtx.currentTime, sounding: false } : { state: 'none', currentTime: 0, sounding: false }; } /* the judge's clock surface (2026-12-31): the other transports' {state, currentTime} shape, for the Solve judge's gesture watch */
    return { speakChantFor: chants.speakChantFor, speakRivalResponse: chants.speakRivalResponse,
      speakCorrectResponse: chants.speakCorrectResponse, speakLetter: letters.speakLetter,
      speakBlend: letters.speakBlend, speakWord: letters.speakWord, speakPhrase: letters.speakPhrase,
      speakGuidedTap: letters.speakGuidedTap, speakReplay: letters.speakReplay, loadEssential: loadEssential, resetCtx: function () { narration.releaseAll(); resetCtx(); }, warm: warm, stop: stop, audioClock: audioClock };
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
     * without a verified entry. No device substitute exists.
     * The optional nameKey is a stage-4 advance's landed
     * letter, whose name leads the chant (pushNameLead). */
    function speakChantFor(token, wordObj, pos, onend, onstart, nameKey) {
      var reg = shared.registry();
      var entry = reg && reg.clips ? reg.clips[wordObj.id] : null;
      if (!entry || !canPlay()) {
        shared.visualChant(onend, onstart);
        return;
      }
      shared.startClipChant(token, shared.chantPlan(wordObj, pos, nameKey),
        onend, onstart);
    }
    /* The rival tap's answer: the gated almost line, then the rival word's own chant in the
     * encounter pattern, voices alternating across the WHOLE response. An unvouched rival
     * earns silence; an unvouched line drops out and the chant still sounds.
     * For the narration hold (narration-hold.js) this entry is a BEGIN, never a hold:
     * Matt's 2026-12-29 "ignore button presses" ruling — a press during the rival
     * response is HEARD and pre-empts it (the framing suite's Drive F pins exactly
     * that), so tap speech does not yield here; the entry only supersedes, releasing
     * any hold standing at its begin like every other begin through this door. */
    function speakRivalResponse(token, rivalId, onend, onstart, lineId) {
      var reg = shared.registry();
      if ((!rivalEntry(reg, rivalId) && !hasPhrase(reg, lineId)) || !canPlay()) {
        shared.visualChant(onend, onstart);
        return;
      }
      shared.narration.supersede();
      shared.startClipChant(token, shared.rivalPlan(rivalId, lineId),
        onend, onstart);
    }
    /* The correct answer's response (both operations): the praise, then the target word's
     * own chant — the caller presents the party only when the plan ends, so the jingle
     * follows the sequence, never under it. An unvouched word earns the visual settle; an
     * unvouched praise drops out and the chant sounds. The optional nameKey is encoding's
     * completing letter, whose name leads the plan; decoding passes none. */
    function speakCorrectResponse(token, wordObj, pos, onend, onstart, onstep, nameKey) {
      var reg = shared.registry();
      var entry = reg && reg.clips ? reg.clips[wordObj.id] : null;
      if (!entry || !canPlay()) {
        shared.visualChant(onend, onstart);
        return;
      }
      shared.narration.supersede();
      shared.startClipChant(token, shared.correctPlan(wordObj, pos, nameKey),
        onend, onstart, onstep); // a BEGIN for the narration hold, never a hold itself: Word's post-submit sequences are interruptible by design (Matt, 2026-12-29 — a tap during the sequence is heard and pre-empts, and the party lands the interrupted, songless kind; the framing suite's Drives F and G pin it for the rival and correct responses alike), so this entry only supersedes like the rival response — the hold-taking entries at this door are the blend and the guide's replay, in the letter channel
    }
    return { speakChantFor: speakChantFor,
      speakRivalResponse: speakRivalResponse,
      speakCorrectResponse: speakCorrectResponse };
  }


  window.ReadingVoices = { create: create };
})();
