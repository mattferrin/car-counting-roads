/* Solve framing — the shared arrival machinery of the
 * Solve subject pages: the one-shot gate the arrivals arm
 * as their Ask sequencer, and the arrival controls (the
 * one seat pattern) below. The rule it serves is the
 * header that follows — read it first.
 *
 * ============ THE ARRIVAL RULE: PICK → ASK → PLAY → PARTY
 * (Matt, 2026-12-31.) One line: music where it's forgiving
 * (pattern, celebration), quiet where it counts (question →
 * answer).
 *
 *   PHASE 1 · PICK. The pattern page is the universal arrival
 *   for every Solve exercise. The opening song sings DURING
 *   pattern selection — and only there. The next exercise is
 *   NOT shown: no equation, no objects to count, no word, no
 *   shapes. The pattern row dances; the page is the song's
 *   animated home. Selection is forgiving and undoable,
 *   nothing is scored, and Next works with no pick. Next is
 *   Begin: the song stops that instant. A pattern pick
 *   stops it too (Matt, 2026-12-31): the pick is the
 *   visit's quiet signal — a tap a child knows she can
 *   undo, and the way to stop the music without muting
 *   the whole app; unpicking does not restart it, and the
 *   song never resumes on that visit. If the child is slow
 *   the song ends on its own and the pattern page waits
 *   quietly — the song's length is a ceiling, never a floor.
 *
 *   PHASE 2 · ASK, IN QUIET. The exercise appears whole and
 *   still, and its question is presented with no music under
 *   it: spoken for Count, Word and Shapes; for Arithmetic
 *   (ordinary, Power, inverse) the equation/diagram IS the
 *   question, complete at first sight, controls live at
 *   appearance. A Power lesson's first question arrives
 *   already open — the pattern pick was the door; there is
 *   no second door (no Start, no middle button) behind it.
 *
 *   PHASE 3 · PLAY, IN QUIET. Controls live. Hear again
 *   replays the QUESTION, never a song. (Power's own lesson
 *   song is teaching content, voluntary on Speak, and is not
 *   an arrival song; it is untouched by this rule.)
 *
 *   PHASE 4 · PARTY. At completion the celebration song sings
 *   (work done), the pattern pick lands, and the flow returns
 *   to Phase 1 for the next exercise.
 *
 *   EDGES. Explore is untouched (no pattern, no question).
 *   Resuming a half-finished exercise goes straight to Play —
 *   no song, no pattern. Sound off or failed: the pattern
 *   page is silent, the pick still begins, Ask is visual,
 *   Play unchanged. There is no Start gate anywhere in this
 *   design: where no pattern visit stands in front of an
 *   exercise (pattern play disabled, a resume, a direct
 *   entry), there is also no song — the exercise deals and
 *   asks in quiet at once. No song, no gate.
 *
 * WHAT IS STRUCTURAL (the shared layers enforce it):
 *   S-A. Phase 1 shows no exercise. The pattern visit is
 *        presented by the shared pattern entry/host, and no
 *        page deals its next exercise before the visit is
 *        left — the deal exists only as the visit's exit.
 *   S-B. The boundary is one-shot (carried from v1's P2):
 *        leaving a visit settles it exactly once and deals
 *        exactly once — Next, with or without a pick, is the
 *        only advancing exit; the song ending is never an
 *        exit.
 *   S-C. No road back (carried from v1's P3, retargeted):
 *        once Ask begins for an exercise, that exercise never
 *        returns to a song phase; there is no Start to
 *        resurrect. (The pattern strip's Undo return visit is
 *        a Phase-1 visit for the SAME exercise, resumed — not
 *        a re-deal — exactly as it works today.)
 *   S-D. No-song rendering (carried from v1's S5): while the
 *        shared effectiveMuted state holds, no song control
 *        renders anywhere and the passive sound-off note
 *        stands where a seat exists.
 *   S-E. Never two Hear again; Hear again is replay-only and
 *        can never invoke a song (the arrival-controls seat
 *        invariant, carried from v1's S2).
 * WHAT STAYS CONVENTION (pages own it; the pins watch it):
 *   C-A. Each spoken subject asking in quiet and holding its
 *        answer surface until the question finishes (the
 *        question → open sequence each arrival already runs).
 *   C-B. Arithmetic presenting its question whole at first
 *        sight, Power with Q1 open, inverse with its diagram
 *        complete — one declared presentation per kind, in
 *        the per-kind phase spec (REVISED-PREP.md §4).
 * WHAT v1 HAD THAT THIS REPLACES:
 *   - v1 S1 (one live control, Start, in the song phase) is
 *     replaced by S-A: in Phase 1 the live controls are the
 *     palette and Next, and no exercise control exists at all.
 *   - v1 C1 (the question visible during the song) is deleted,
 *     not carried: during the song there is no question to
 *     show; visibility belongs to Ask, where it is total.
 *   - The framing gate's per-page song legs (Count/Word/Shapes
 *     arrivals waiting on a song) are removed by the build;
 *     the gate itself survives as the Ask sequencer (question
 *     first, then open) with no song in it.
 *
 * THE GATE, as the Ask sequencer: a gate is one-shot — arm
 * it with a run function and run fires exactly once, at the
 * settle point the surface declares, at the safety bound,
 * or when release() settles it early; cancel() retires it
 * without running, and arming again supersedes the old arm.
 * The arrivals arm it with NO song attempt (the song lives
 * on the pattern visit now), so it fires at once: its
 * one-shot discipline is the boundary the Ask sequence
 * stands on — the question first, then open, exactly once,
 * and a muted or failed exit cancels it rather than
 * queueing behind it. The settle variants remain the
 * gate's declared vocabulary:
 *   'attempt'  — run when an attempt settles (it started,
 *                or it died) or the bound passes.
 *   'finished' — run only when an attempt has FINISHED
 *                sounding: settled AND nothing playing, or
 *                the started attempt's own duration bound.
 * The bound (boundMs, default 3500) governs only an attempt
 * that never starts. */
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
    /* Settle the gate now: run fires at once. The Ask
     * sequencer's early settle — a caller that has its
     * question ready need not wait out an arm. */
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
   *     one) is never stood by the arrival at all: Start is
   *     retired (Arrival Phases, 2026-12-31 — the pattern
   *     visit is the arrival), so the arrival renders no
   *     top seat in any phase, and the button stays hidden
   *     until the page's own post-arrival life claims it.
   *   - The LOWER seat (the exercise/entry area: Count's
   *     calculator strip for encoding, Count's decode zone
   *     for decoding, the question card's own button on the
   *     single-seat pages) renders HEAR AGAIN, post-arrival
   *     only — disabled while the question speaks, live
   *     after, under the page's own locks.
   *   - A page with only one seat (Word, Shapes) declares
   *     it the lower seat: before the deal (a pattern visit
   *     standing, or the deal not yet run) the seat stands
   *     nothing — the visit's own controls are the arrival
   *     — and from the deal on it is Hear again. The
   *     invariant is the same: one control, one phase
   *     state, never two faces at once.
   *   - The phase state begins at the deal: 'question'
   *     while the question speaks, then 'open'. The gate
   *     above is the Ask sequencer the arrivals arm (with
   *     no song attempt) to run that sequence exactly
   *     once. No phase waits on a Hear again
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
   *   - MUTED RENDERING (the two silences, Matt,
   *     2027-01-01): when the shared derived state
   *     effectiveMuted holds, WHICH silence it is decides
   *     the seats. The parent's HARD silence
   *     (deps.hardMuted — the Parental settings choice)
   *     hides both buttons and shows the passive
   *     "sound off" note (deps.note, never a button), as
   *     before. A SOFT kid mute (deps.muted without
   *     hardMuted, and no failed verdict) keeps the seat
   *     standing as the PLAIN button — no muted face
   *     (Matt, 2027-01-01): Hear again is an action, not
   *     a state display, so under a kid's own mute it
   *     simply looks like a button. Sing, which reports
   *     state, keeps its muted face; this seat does not.
   *     A FAILED verdict (deps.failed) keeps the seat
   *     standing in its muted face (ss-seat-muted) —
   *     there the face reports the system's verdict,
   *     not a preference. Either way the tap is live —
   *     it runs the owner's unmute / recovery door
   *     (deps.seatUnmute, the sound icon's own path) and
   *     then does its job; under a failed verdict the
   *     tap is swallowed, the recovery runs, and the
   *     seat replays itself once the state heals (the
   *     render the heal triggers fires the armed seat).
   *     A muted arrival never arms the gate: the
   *     page deals and opens at once (see each arrival's
   *     begin), so a muted child can never be stranded
   *     behind a silent gate.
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
   * than one visible Hear again exists under the root,
   * when any visible control reads Start (retired), or
   * when a visible top seat (data-seat="top") reads
   * anything but Hear again. */
  function seatFace(btn, text) {
    if (!btn) return;
    var label = btn.querySelector('span');
    if (label) label.textContent = text;
    btn.setAttribute('aria-label', text);
  }
  function arrivalControls(deps) {
    /* The seats' sound truth is the page toggle's, stated
     * once: a page may hand its toggle over
     * (deps.soundToggle) instead of restating the four
     * relays; an explicit muted / hardMuted / failed /
     * seatUnmute dep, where a page passes one, still
     * wins. */
    var toggle = deps.soundToggle;
    if (toggle) {
      if (!deps.muted) deps.muted = function () { return toggle.effectiveMuted(); };
      if (!deps.hardMuted) deps.hardMuted = function () { return toggle.hardMuted(); };
      if (!deps.failed) deps.failed = function () { return toggle.soundFailed(); };
      if (!deps.seatUnmute) deps.seatUnmute = function () { toggle.unmuteOrRecover(); };
    }
    var phase = 'none'; // question | open | none
    var suspended = false;
    function mutedNow() {
      try { return !!(deps.muted && deps.muted()); }
      catch (e) { return false; }
    }
    function hardNow() {
      try { return !!(deps.hardMuted && deps.hardMuted()); }
      catch (e) { return false; }
    }
    function failedNow() {
      try { return !!(deps.failed && deps.failed()); }
      catch (e) { return false; }
    }
    function hide(btn) { if (btn) btn.hidden = true; }
    /* The render as a PLAN first — which seat stands, with
     * which face, live or inert — then one uniform apply.
     * The plan is a pure function of the phase, the mute
     * state and the page's declared deps, so the seat
     * states can be reasoned about (and pinned) as data. */
    function plan(top, lower, isMuted, isHard, isFailed) {
      var p = { top: null, lower: null };
      if (isHard || suspended) return p;
      /* The seat plan's muted FACE follows the failed
       * verdict alone (isFailed): under a soft kid mute
       * the seat stands plain (see MUTED RENDERING,
       * above). The DISABLED logic keeps following
       * effectiveMuted (isMuted): under either silence
       * the tap stays live, so it can run the unmute /
       * recovery door. */
      if (phase === 'question') {
        p.lower = { face: 'Hear again', muted: isFailed,
          disabled: isMuted ? false
            : !(deps.questionLive && deps.questionLive()) };
      } else { // open | none: the steady post-arrival state
        var applies = !deps.applies || deps.applies();
        if (lower && applies) {
          p.lower = { face: 'Hear again', muted: isFailed,
            disabled: isMuted ? false
              : (deps.locked ? !!deps.locked() : null) };
        }
      }
      return p;
    }
    function applySeat(btn, seatPlan) {
      if (!btn) return;
      if (!seatPlan) {
        btn.hidden = true;
        btn.classList.remove('ss-seat-muted');
        return;
      }
      btn.hidden = false;
      btn.classList.toggle('ss-seat-muted', !!seatPlan.muted);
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
    /* The failed tap's armed replay: the recovery runs
     * on the tap; when the state heals, the render the
     * heal triggers fires the seat, so the question
     * replays into working sound — never into the mute
     * that was just lifted, never twice. */
    var pendingReplay = null;
    function onSeatTap(event) {
      var btn = event.currentTarget;
      if (hardNow()) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (!mutedNow()) return;
      if (failedNow()) {
        event.preventDefault();
        event.stopPropagation();
        if (deps.seatUnmute) deps.seatUnmute();
        pendingReplay = btn;
        return;
      }
      /* Soft mute: the door lifts the one global state
       * synchronously, so the page's own handler (this
       * same click, bubbling on) replays into sound. */
      if (deps.seatUnmute) deps.seatUnmute();
    }
    [deps.top, deps.lower].forEach(function (btn) {
      if (btn) btn.addEventListener('click', onSeatTap, true);
    });
    function render() {
      var top = deps.top || null;
      var lower = deps.lower || null;
      var note = deps.note || null;
      var isMuted = mutedNow();
      var isHard = hardNow();
      var isFailed = failedNow();
      if (note) {
        note.hidden = !isHard;
        if (isHard) ensureGhost(note);
      }
      if (deps.speakingClass && lower) {
        lower.classList.toggle(deps.speakingClass,
          !isMuted && phase === 'question');
      }
      var p = plan(top, lower, isMuted, isHard, isFailed);
      applySeat(top, p.top);
      applySeat(lower, p.lower);
      if (pendingReplay && !isMuted && !isHard) {
        var seat = pendingReplay;
        pendingReplay = null;
        seat.click();
      } else if (pendingReplay && isHard) pendingReplay = null;
    }
    return {
      render: render,
      setPhase: function (next) {
        phase = next; pendingReplay = null; render();
      },
      phase: function () { return phase; },
      setSuspended: function (on) {
        suspended = !!on;
        if (suspended) pendingReplay = null;
        render();
      },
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
      if (label === 'Start') {
        throw new Error('arrival seats: a visible Start control — ' +
          'Start is retired; the pattern visit is the arrival');
      }
      if (btn.getAttribute('data-seat') === 'top' &&
          label !== 'Hear again') {
        throw new Error('arrival seats: the top seat renders "' +
          label + '" — it may only ever render Hear again');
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
