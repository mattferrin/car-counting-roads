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

  function create(env) {
    var transport = env.transport;
    var Bank = root.CountingBank;
    var playBuffer = env.playBuffer, slice = env.slice;
    var later = env.later, chantReady = env.chantReady;
    var beginUtterance = env.beginUtterance, alive = env.alive;
    var soundOn = env.soundOn, ensureCtx = env.ensureCtx, warm = env.warm;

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

    return { runPlan: runPlan, speakChantFor: speakChantFor,
      speakStepsFor: speakStepsFor };
  }

  root.CountingChant = { create: create };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CountingChant;
})(typeof window === 'undefined' ? globalThis : window);
