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
 * encounter's own voice; its praise is one shape for both
 * operations, and the counted sequence after the praise
 * is the caller's plan — encoding's count-off is the pure
 * count from zero (Matt, 2027-01-02), decoding's reward
 * keeps the chant plan (see makeResponses).
 */
(function (root) {
  'use strict';
  var Bank = root.CountingBank;

  /* The transport itself — context, bounded loader,
   * sprites, phrases, the one-buffer player — lives in
   * counting-transport.js, loaded immediately before
   * this file (split at the size cap, 2026-12-31). */

  /* The speech policy: chant runs and the one response,
   * composed over one transport instance. */
  function create(deps) {
    var base = createDoorBase(deps);
    var transport = base.transport, narration = base.narration;
    var soundOn = base.soundOn, getToken = base.getToken, onSilentSettle = base.onSilentSettle;
    var capable = base.capable, ensureCtx = base.ensureCtx;
    var warm = base.warm, slice = base.slice, playBuffer = base.playBuffer;

    /* The session machinery (module-level
     * createSessionMachinery, below): one utterance at
     * a time, and the chant-plan runner. */
    var machinery = createSessionMachinery({ transport: transport, soundOn: soundOn,
      getToken: getToken, onSilentSettle: onSilentSettle, supersede: narration.supersede });
    var beginUtterance = machinery.beginUtterance, alive = machinery.alive, runPlan = machinery.runPlan;

    /* The encounter chant: whole → counted → whole. */
    function speakChantFor(token, n, voiceA, voiceB, cbs) {
      var s = beginUtterance();
      if (!Bank) { if (cbs && cbs.done) cbs.done(); return; }
      ensureCtx();
      warm();
      runPlan(s, token, Bank.chantPlan(n), voiceA, voiceB, cbs);
    }

    /* The tap entries (module-level makeTapEntries,
     * below): the decoding count-aloud and the
     * one-whole-number name. */
    var tapEntries = makeTapEntries({ transport: transport, narration: narration,
      beginUtterance: beginUtterance, runPlan: runPlan, capable: capable,
      ensureCtx: ensureCtx, warm: warm, slice: slice, playBuffer: playBuffer });
    var speakStepsFor = tapEntries.speakStepsFor, speakName = tapEntries.speakName;

    var responses = makeResponses({ transport: transport, getToken: getToken,
      beginUtterance: beginUtterance, alive: alive, runPlan: runPlan,
      hold: narration.hold });

    function loadEssential(voiceA) {
    /* This subject's essential set for one encounter, as the
     * sound judge's probe (solve-sound-judge.js): both number
     * sprites and the feedback pair (the praise phrases in
     * the lead voice). The prompt's tap clip rides the same
     * loader so its latch is honest by encounter time, but
     * it does not gate the verdict — the prompt collapses
     * to the name alone without it, by design. Every load
     * rides the bounded loader, so the probe always settles. */
      if (!capable()) return Promise.resolve(false);
      return Promise.all([
        transport.loadSprites(),
        transport.loadPhrase(voiceA, 'praise-good'),
        transport.loadPhrase(voiceA, 'praise-right'),
        transport.loadPhrase(voiceA, 'tap')
      ]).then(function (r) { return !!(r[0] && r[1] && r[2]); });
    }

    var promptVoice = makePromptVoice({ transport: transport, beginUtterance: beginUtterance,
      alive: alive, capable: capable, ensureCtx: ensureCtx, playBuffer: playBuffer, slice: slice, warm: warm });
    return { create: null, capable: capable, warm: promptVoice.warmVoices,
      speakChantFor: speakChantFor, speakStepsFor: speakStepsFor,
      speakName: speakName, speakPrompt: promptVoice.speakPrompt, loadEssential: loadEssential,
      speakCorrectResponse: responses.speakCorrectResponse,
      /* The door's stop / reset release every narration
       * hold with the transport (narration-hold.js): a
       * Sing start's preemption stop, run through the
       * page's stopSpeech to this stop, IS the held
       * narration's one release. */
      stop: function () { narration.releaseAll(); transport.stop(); },
      resetCtx: function () { narration.releaseAll(); transport.resetCtx(); },
      spritesReady: transport.spritesReady,
      audioClock: transport.audioClock,
      info: transport.info };
  }

  /* The door's base, as its own factory: the dep
   * defaults, one transport instance, the narration
   * hold, and the transport's method aliases every
   * entry factory below consumes. */
  function createDoorBase(deps) {
    deps = deps || {};
    var soundOn = deps.soundOn || function () { return true; };
    var getToken = deps.chantToken || function () { return 0; }; var onSilentSettle = deps.onSilentSettle || function () {}; // a silent march's settle report (Repro 19), owned by the page's sound judge
    var transport = root.CountingTransport.create(deps);
    /* The narration hold (narration-hold.js — ONE home,
     * shared with the Word and Shape doors): this door's
     * correct response holds the voice while it sounds,
     * and the tap entries (speakName, speakStepsFor)
     * yield while a hold stands. ONE VOICE AT A TIME,
     * Matt, 2027-01-01 — Shape Solve's rule, adopted
     * here from the single source. */
    var narration = root.NarrationHold.create();
    return { soundOn: soundOn, getToken: getToken, onSilentSettle: onSilentSettle,
      transport: transport, narration: narration,
      capable: transport.capable, ensureCtx: transport.ensureCtx,
      warm: transport.warm, slice: transport.slice, playBuffer: transport.playBuffer };
  }

  /* The session machinery, as its own factory over one
   * transport instance (the makeResponses pattern): one
   * utterance at a time, and the chant-plan runner that
   * marches a plan voiced or in paced silence. env:
   * { transport, soundOn, getToken, onSilentSettle,
   * supersede } — supersede is the narration hold's
   * begin duty, handed in by the door that owns it. */
  function createSessionMachinery(env) {
    var transport = env.transport;
    var soundOn = env.soundOn, getToken = env.getToken;
    var onSilentSettle = env.onSilentSettle;
    var ensureCtx = transport.ensureCtx, warm = transport.warm;
    var slice = transport.slice, playBuffer = transport.playBuffer;
    var later = transport.later, chantReady = transport.chantReady;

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
      /* The begin's supersede duty (narration-hold.js):
       * this begin audibly cuts whatever is sounding, so
       * any standing narration hold is released here,
       * exactly once — a Hear again replay or a fresh
       * question supersedes a held narration at its
       * begin, never behind the bound. Tap entries
       * yield BEFORE reaching this (below), so a tap
       * never supersedes the narration it must not cut. */
      env.supersede();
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

    return { beginUtterance: beginUtterance, alive: alive, runPlan: runPlan };
  }

  /* The tap entries, as their own factory over the
   * session machinery (the makeResponses pattern): the
   * door's tap-originated speech — the decoding
   * count-aloud and the one-whole-number name — which
   * yields while a narration hold stands. env:
   * { transport, narration, beginUtterance, runPlan,
   * capable, ensureCtx, warm, slice, playBuffer }. */
  function makeTapEntries(env) {
    var transport = env.transport, narration = env.narration;
    var beginUtterance = env.beginUtterance, runPlan = env.runPlan;
    var capable = env.capable, ensureCtx = env.ensureCtx, warm = env.warm;
    var slice = env.slice, playBuffer = env.playBuffer;

    /* The counted steps ALONE — decoding's count-aloud
     * (Matt, 2026-12-30): a chip tap counts its group
     * aloud, each object lighting through onStep, and
     * NEVER states the bare total (the prompt's own
     * token — echo-matching, not counting). countSteps
     * alone, steps in voice B; zero is the single zero
     * step, supplied here. */
    function speakStepsFor(token, n, voiceA, voiceB, cbs) {
      /* Tap-originated speech (a decoding chip's
       * count-aloud): while a narration hold stands it
       * yields at the door — settles at once, sounds
       * nothing, queues nothing (narration-hold.js). */
      if (narration.held()) { if (cbs && cbs.done) cbs.done(); return; }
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
      /* Tap-originated speech (a pad key's name, a wrong
       * pick's feedback name — this door has no separate
       * wrong-pick response, see the header): while a
       * narration hold stands it yields at the door —
       * settles at once, sounds nothing, queues nothing,
       * and claims no dedupe slot (narration-hold.js). */
      if (narration.held()) { finish(); return; }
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

    return { speakStepsFor: speakStepsFor, speakName: speakName };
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
  /* The prompt's voice, composed over the door's session
   * machinery (passed in as env, the makeResponses pattern). */
  function makePromptVoice(env) {
    var transport = env.transport;
    var beginUtterance = env.beginUtterance, alive = env.alive;
    var capable = env.capable, ensureCtx = env.ensureCtx;
    var playBuffer = env.playBuffer, slice = env.slice, warm = env.warm;

  /* The DECODING prompt's voice: "Tap" + the number's
   * name, spoken as it is written (Matt, 2026-12-31) —
   * two beats, and cbs.onPart names each beat AS IT
   * SOUNDS ('tap', then 'name'), so the controller can
   * glow each written part while its word is spoken;
   * done fires when the prompt has sounded, at once
   * when it cannot, and at once when a newer utterance
   * cuts it (speakName's contract). The word "Tap" is
   * a phrase clip ('tap'), the praise pair's own kind
   * of asset — landed in both voices with the 2027-01-01
   * tap generation pass, so the two beats sound. The
   * collapse below stands as the design's honesty: if
   * the load ever latches a genuine miss, the first
   * beat COLLAPSES — the prompt speaks the name alone,
   * glows the numeral alone, and pretends to no word
   * it has no recording for (canonical-or-silent,
   * exactly). */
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

  /* Warming is the sprites' own, plus the prompt's
   * word: fire-and-forget — a miss latches quietly in
   * the phrase cache and the first beat stays collapsed. */
  function warmVoices() {
    warm();
    transport.loadPhrase('boy', 'tap');
    transport.loadPhrase('girl', 'tap');
  }
    return { speakPrompt: speakPrompt, warmVoices: warmVoices };
  }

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
     * done). The praise is one shape for both operations;
     * the sequence after it is the CALLER's plan (the
     * separation, Matt, 2027-01-02): the encoding submit
     * passes the bank's count-off plan — the pure count
     * from zero by ones — while decoding's reward passes
     * nothing and keeps the chant plan's whole → counted
     * → whole. The response is this door's post-submit
     * narration, so it HOLDS the voice from here until
     * its done settles (narration-hold.js): tap speech
     * yields for exactly the praise + sequence window, and
     * the wrapped done releases the hold on every settle
     * path the chain can take — completion, a cut, or no
     * audio at all — with the hold's bound behind any
     * path that never settles. */
    function speakCorrectResponse(token, n, voiceA, voiceB, cbs, plan) {
      var s = env.beginUtterance();
      cbs = cbs || {};
      var release = env.hold();
      var done = function () { release(); if (cbs.done) cbs.done(); };
      if (cbs.begin) cbs.begin();
      playPhrase(s, token, voiceA, 'praise-good').then(function () {
        if (!env.alive(s, token)) return null;
        return playPhrase(s, token, voiceA, 'praise-right');
      }).then(function () {
        if (!env.alive(s, token) || !Bank) { done(); return; }
        env.runPlan(s, token, plan || Bank.chantPlan(n), voiceA, voiceB,
          { onStep: cbs.onStep, done: done });
      });
    }

    return { speakCorrectResponse: speakCorrectResponse };
  }

  /* transport is re-exported for Shape Solve's door
   * (shapes-voices.js), which composes its own utterance
   * policy over its own instance of this same machinery —
   * one transport implementation (counting-transport.js),
   * never a copy. */
  root.CountingVoices = { create: create,
    transport: root.CountingTransport.create };
})(typeof window === 'undefined' ? globalThis : window);
