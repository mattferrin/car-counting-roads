/* Count Solve — the CHANT family of the voices door:
 * the chant-plan runner and the two chant entries (the
 * encounter chant, whole → counted → whole; and the
 * counted steps alone, decoding's count-aloud),
 * composed over counting-voices' session machinery
 * (passed in as env, the makeResponses pattern). Split
 * from counting-voices.js at the size cap (2027-01-01),
 * verbatim. */
(function (root) {
  'use strict';

  var START_BUDGET_MS = 250; // the bounded start budget (Repro 19 lock)

  function create(env) {
    var transport = env.transport;
    var Bank = root.CountingBank;
    var playBuffer = env.playBuffer, slice = env.slice;
    var later = env.later, chantReady = env.chantReady;
    var beginUtterance = env.beginUtterance, alive = env.alive;
    var onSilentSettle = env.onSilentSettle || function () {};
    var soundOn = env.soundOn, ensureCtx = env.ensureCtx, warm = env.warm;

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

    return { runPlan: runPlan, speakChantFor: speakChantFor,
      speakStepsFor: speakStepsFor };
  }

  root.CountingChant = { create: create };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CountingChant;
})(typeof window === 'undefined' ? globalThis : window);
