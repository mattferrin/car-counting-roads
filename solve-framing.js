/* Solve framing — the ONE gate between an opening song and
 * the question utterance gated behind it, for every Solve
 * subject page (Word Solve's chant framing, Count Solve's
 * arrival). Before this module the sequencing lived as a
 * hand-rolled wait inside reading-chant.js alone, and Count
 * Solve's controller fired its opening song and its first
 * chant independently, joined only by the narration fade —
 * so the two sounded together (Matt's device play,
 * 2026-12-29: the song plays, and the number speech overlaps
 * it). His systemic direction the same evening: don't patch
 * the instance — prove there is one door, with one policy,
 * that a new exercise cannot quietly bypass. The doors
 * themselves (quest-audio.js for songs, each subject's voices
 * module for speech) already serialise WITHIN themselves;
 * this gate is the shared arbitration ACROSS them, and
 * audio-arbitration.test.cjs fails if a surface wires its
 * own playback or timing around it.
 *
 * A gate is one-shot: arm it with the opening attempt and a
 * run function, and run fires exactly once — at the settle
 * point the surface declares, at the safety bound, or when
 * release() settles it early (a Start tap). cancel() retires
 * it without running. Arming again supersedes the old arm.
 *
 * The settle point is the gate's ONE declared variant,
 * because the two subjects' settled models genuinely differ:
 *   'attempt'  — run when the song attempt settles (it
 *                started, or it died) or the bound passes.
 *                Word Solve's model: the chant then begins,
 *                and the transport's own narration fade
 *                retires the song as the chant takes the air.
 *   'finished' — run only when the song has FINISHED
 *                sounding: the attempt settled AND the
 *                facade reports nothing playing, or the
 *                started song's own duration bound passes.
 *                Count Solve's arrival (Matt, 2026-12-29):
 *                the song plays first and finishes, THEN
 *                the question speaks — no overlap, ever.
 * The bound (boundMs, default 3500) governs only an attempt
 * that never starts: a cold or suspended context may hold a
 * song attempt pending, and the question may not wait on it
 * forever. A song that HAS started is governed by its own
 * duration in 'finished' mode, and by its start in 'attempt'
 * mode — never by the no-start bound. */
(function (root) {
  'use strict';

  function gate() {
    var armed = null;

    function disarm() {
      if (!armed) return;
      if (armed.poll) clearInterval(armed.poll);
      if (armed.timer) clearTimeout(armed.timer);
      armed = null;
    }
    function fire() {
      if (!armed) return;
      var run = armed.run;
      disarm();
      run();
    }
    /* The 'attempt' settle: fire when the attempt settles
     * or the no-start bound passes, whichever first. */
    function armAttempt(state, attempt, boundMs) {
      attempt.promise.then(fire, fire);
      state.timer = setTimeout(fire, boundMs);
    }
    /* The 'finished' settle: poll the facade's playing
     * probe — the song is finished when the attempt has
     * settled and nothing plays anymore. A started song's
     * own duration (+ a fade-tail grace) is the hard bound,
     * so a stuck probe can never strand the gate; an
     * attempt that never starts is bounded by boundMs. */
    function armFinished(state, attempt, opts, boundMs) {
      var settled = false;
      attempt.promise.then(function () { settled = true; },
        function () { settled = true; });
      function pollTick() {
        if (armed !== state) return;
        var playing = false;
        try { playing = !!(opts.isPlaying && opts.isPlaying()); }
        catch (e) { playing = false; }
        if (attempt.started) {
          var endBound = (attempt.startedAt || 0) +
            (attempt.durationMs || 0) + 1500;
          if ((settled && !playing) || Date.now() > endBound) fire();
        } else if (settled && !playing) fire();
      }
      state.poll = setInterval(pollTick, 100);
      state.timer = setTimeout(function () {
        if (armed === state && !attempt.started) fire();
      }, boundMs);
    }
    function arm(opts) {
      disarm();
      if (!opts || typeof opts.run !== 'function') return;
      var attempt = opts.attempt || null;
      /* No attempt to wait for (no transport, a refused or
       * already-claimed song): the question is the arrival. */
      if (!attempt || !attempt.promise) { opts.run(); return; }
      var boundMs = opts.boundMs || 3500;
      var state = { run: opts.run, poll: null, timer: null };
      armed = state;
      if (opts.settle === 'finished') {
        armFinished(state, attempt, opts, boundMs);
      } else armAttempt(state, attempt, boundMs);
    }
    /* Settle the gate now (the Start tap's handoff): run
     * fires at once; the caller fades the song through the
     * door first, so the handoff never overlaps either. */
    function release() { fire(); }
    function cancel() { disarm(); }
    function isArmed() { return !!armed; }
    return { arm: arm, release: release, cancel: cancel,
      isArmed: isArmed };
  }

  root.SolveFraming = { gate: gate };
})(typeof window === 'undefined' ? globalThis : window);
