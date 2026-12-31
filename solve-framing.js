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

  /* ============ the arrival controls: one pattern, one
   * phase state ============
   * The seats a Solve page's arrival renders into, driven
   * by ONE phase state here — never by per-page coordination
   * code (Matt, 2026-12-30, from the device defect his play
   * found: TWO Hear again buttons on screen at once, the
   * upper dead, the lower working, in a no-song arrival.
   * The code said why: Count's page carried two separately
   * rendered seats — the eqbar's chant-replay, whose face
   * and visibility the arrival module drove, and the
   * calculator strip's entry-replay, a second element no
   * arrival code drove at all, whose visibility was an
   * accident of the input zone's writes and whose shared
   * press handler only intercepted the song phase, so in
   * the question phase the lower seat fell through and
   * replayed while the upper stood disabled. Two seats,
   * two writers, one handler: the lockstep was a hope, not
   * a structure.)
   *
   * The pattern, for every Solve page:
   *   - The TOP seat (the eqbar's button, where a page has
   *     one) renders START, in the song phase only. It can
   *     never render Hear again, in any phase.
   *   - The LOWER seat (the exercise/entry area: Count's
   *     calculator strip for encoding, Count's decode zone
   *     for decoding, the question card's own button on the
   *     single-seat pages) renders HEAR AGAIN, post-arrival
   *     only — disabled while the question speaks, live
   *     after, under the page's own locks.
   *   - A page with only one seat (Word, Shapes) declares
   *     it the lower seat: at arrival that seat carries
   *     Start (the exercise is not dealt yet, so the seat
   *     IS the arrival seat), and from the deal on it is
   *     Hear again. The invariant is the same: one control,
   *     one phase state, never two faces at once.
   *   - The phase state has exactly three exits from the
   *     song phase, and the gate above is their mechanism:
   *     the song ends, Start is tapped (release), or the
   *     song failed / the bounded wait expired (the gate
   *     fires at its bound). No phase waits on a Hear again
   *     tap to reveal input — the model cannot express it:
   *     input opens from the question's own done, which the
   *     speech door always delivers (canonical clips, or
   *     silence that settles at once).
   *   - SUSPENSION: a page whose exercise steps aside (a
   *     pattern visit — the host's return visit, or the
   *     pattern step Next presents) suspends the seats
   *     through setSuspended: while it holds, the plan
   *     stands no seat at all, and lifting it re-renders
   *     from the phase state — a set-aside seat is never
   *     restored from a saved visibility flag, so a restore
   *     cannot fight the phase state (the stale-restore
   *     hazard the Word fold-in removed, 2026-12-30).
   *   - MUTED RENDERING: when the shared derived state
   *     effectiveMuted (solve-sound.js: the user muted, OR
   *     the shared audio layer has marked the current
   *     exercise's sound failed/unavailable) holds, NEITHER
   *     button renders in any seat — both are sound
   *     controls — and the lower seat shows a small passive
   *     "sound off" note instead (deps.note, never a
   *     button). A muted arrival never arms the gate: the
   *     page deals and opens at once (see each arrival's
   *     begin), so a muted child can never be stranded
   *     behind a silent song.
   *
   * deps: { top, lower, note } elements (top/note may be
   * null), muted() → effectiveMuted, applies() → whether
   * the lower seat belongs to the current exercise at all
   * (Count encoding vs decoding pick their own lower seat
   * element instead; Shapes' seat applies only to
   * find-shape), locked() → the page's replay/result locks
   * — the ONLY source of the open phase's disabled state:
   * every page passes it (Count's and Shapes' result/replay
   * locks, Word's chant replay lock), so no page's lock
   * code writes a seat's disabled state itself,
   * questionLive() → the ONE declared variant of the
   * question phase: Count's dev-only question hold, where
   * the lower seat's tap is the way out of the inspection
   * loop, so the seat stays live while the question
   * sounds. It cannot occur in an ordinary session.
   * speakingClass (optional) toggled on the lower seat
   * while the question speaks.
   *
   * assertSeatInvariant(rootEl) is the build-time guard's
   * teeth, run by arrival-controls.test.cjs over the real
   * pages and over doctored fixtures: it throws when more
   * than one visible Hear again exists under the root, or
   * a visible top seat (data-seat="top") reads anything
   * but Start. */
  function seatFace(btn, text) {
    if (!btn) return;
    var label = btn.querySelector('span');
    if (label) label.textContent = text;
    btn.setAttribute('aria-label', text);
  }
  function arrivalControls(deps) {
    var phase = 'none'; // song | question | open | none
    var suspended = false;
    function mutedNow() {
      try { return !!(deps.muted && deps.muted()); }
      catch (e) { return false; }
    }
    function hide(btn) { if (btn) btn.hidden = true; }
    /* The render as a PLAN first — which seat stands, with
     * which face, live or inert — then one uniform apply.
     * The plan is a pure function of the phase, the mute
     * state and the page's declared deps, so the seat
     * states can be reasoned about (and pinned) as data. */
    function plan(top, lower, isMuted) {
      var p = { top: null, lower: null };
      if (isMuted || suspended) return p;
      if (phase === 'song') {
        var start = { face: 'Start', disabled: false };
        if (top) p.top = start; else p.lower = start;
      } else if (phase === 'question') {
        p.lower = { face: 'Hear again',
          disabled: !(deps.questionLive && deps.questionLive()) };
      } else { // open | none: the steady post-arrival state
        var applies = !deps.applies || deps.applies();
        if (lower && applies) {
          p.lower = { face: 'Hear again',
            disabled: deps.locked ? !!deps.locked() : null };
        }
      }
      return p;
    }
    function applySeat(btn, seatPlan) {
      if (!btn) return;
      if (!seatPlan) { btn.hidden = true; return; }
      btn.hidden = false;
      seatFace(btn, seatPlan.face);
      if (seatPlan.disabled !== null) btn.disabled = seatPlan.disabled;
    }
    /* The ghost (Repro 11, 2026-12-30): the muted seat's
     * passive face — a dashed, flat speaker-with-cross
     * standing in the note, where a pre-reader can parse
     * "this seat is asleep" without words; the note's own
     * text stays beside it for parents. Built once per
     * note, a span forever — never a button. */
    function ensureGhost(note) {
      if (!note || note.querySelector('.ss-ghost')) return;
      var ghost = note.ownerDocument.createElement('span');
      ghost.className = 'ss-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.innerHTML = '<svg class="lt-icon lt-inline" aria-hidden="true" focusable="false"><use href="#lt-controls-sound-off"></use></svg>';
      note.insertBefore(ghost, note.firstChild);
    }
    function render() {
      var top = deps.top || null;
      var lower = deps.lower || null;
      var note = deps.note || null;
      var isMuted = mutedNow();
      if (note) {
        note.hidden = !isMuted;
        if (isMuted) ensureGhost(note);
      }
      if (deps.speakingClass && lower) {
        lower.classList.toggle(deps.speakingClass,
          !isMuted && phase === 'question');
      }
      var p = plan(top, lower, isMuted);
      applySeat(top, p.top);
      applySeat(lower, p.lower);
    }
    return {
      render: render,
      setPhase: function (next) { phase = next; render(); },
      phase: function () { return phase; },
      setSuspended: function (on) { suspended = !!on; render(); },
      suspended: function () { return suspended; }
    };
  }

  function visible(el) {
    if (!el || el.hidden) return false;
    var node = el;
    while (node && node !== el.ownerDocument) {
      if (node.hidden) return false;
      node = node.parentNode;
    }
    return true;
  }
  function assertSeatInvariant(rootEl) {
    var buttons = rootEl.querySelectorAll('button');
    var hearAgains = 0;
    Array.prototype.forEach.call(buttons, function (btn) {
      if (!visible(btn)) return;
      var label = (btn.textContent || '').trim();
      if (label === 'Hear again') hearAgains++;
      if (btn.getAttribute('data-seat') === 'top' &&
          label !== 'Start') {
        throw new Error('arrival seats: the top seat renders "' +
          label + '" — it may only ever render Start');
      }
    });
    if (hearAgains > 1) {
      throw new Error('arrival seats: ' + hearAgains +
        ' visible Hear again controls at once — the pattern allows one');
    }
    return true;
  }

  root.SolveFraming = { gate: gate,
    arrivalControls: arrivalControls,
    assertSeatInvariant: assertSeatInvariant };
})(typeof window === 'undefined' ? globalThis : window);
