/* Count Solve — the session ARRIVAL (split from
 * count-quest.js at the size cap; the behaviour is the
 * controller's, factored the way count-pad.js is).
 *
 * THE ARRIVAL (Matt, 2026-12-29, from his own play and
 * Aliya's): the page used to deal its first exercise with
 * the opening song and the first chant fired independently,
 * joined only by the narration fade — the song played and
 * the number speech overlapped it, because this exercise is
 * not fully visual: the child needs to hear the question.
 * His direction, weighed and settled: KEEP the opening
 * song, play it right away, wait until it FINISHES, then
 * say the question on its own. No overlap, ever.
 *
 * THE SEATS (Matt, 2026-12-30, superseding the one-button
 * lifecycle of that morning): the arrival renders through
 * the ONE shared arrival-controls pattern
 * (solve-framing.js), driven by its single phase state:
 *
 *   'song'     — the TOP seat (the eqbar's chant-replay)
 *                reads START, shown exactly once, at this
 *                arrival. Tapping it hands off at once: the
 *                song fades through the door and the
 *                question plays. If the song ends
 *                naturally, the question follows it through
 *                the shared framing gate (the 'finished'
 *                settle). Either way Start is never seen
 *                again, and the top seat never renders
 *                anything else — Hear again does not exist
 *                there, in any phase.
 *   'question' — the top seat is gone; the LOWER seat
 *                (the calculator strip's entry-replay for
 *                encoding, the decode zone's own replay for
 *                decoding) reads HEAR AGAIN, inert under
 *                the speaking cue while the question
 *                sounds.
 *   'open'     — the question has finished (either path):
 *                the exercise's input appears — it is
 *                ABSENT, not disabled, until this moment —
 *                and the lower seat's Hear again is live,
 *                under the controller's replay lock.
 *
 * The two-seat pattern replaced a one-button model whose
 * second seat (the strip's repeat, added with the
 * calculator box) no arrival code drove: in a no-song
 * arrival both seats could stand reading Hear again at
 * once, the upper disabled, the lower live — Matt's
 * device defect of 2026-12-30. Now both seats render
 * from the one phase state in solve-framing.js, and
 * arrival-controls.test.cjs fails the build if two Hear
 * again controls can ever be visible at once.
 *
 * MUTED: when the shared effectiveMuted state holds (the
 * user muted, or the audio layer has marked this
 * exercise's sound failed — solve-sound.js), begin()
 * deals and opens at once: no song attempt, no gate, no
 * Start — and the controls render neither button, the
 * lower seat showing its passive sound-off note instead.
 * A muted child can never be stranded behind a silent
 * song.
 *
 * The song is a session-arrival event only: later turns
 * attempt no opening song and ask their questions at once,
 * exactly as they always have. The question is the
 * encounter's own opening utterance — encoding's chant at
 * the chanted stages, decoding's spoken numeral at the
 * scaffolded stages; an encounter whose stage speaks no
 * opening opens as soon as the song leg settles.
 *
 * The state-link holds (dev only — the scenarios exist only
 * on /test/, seeded by counting-session.js): hold 'song'
 * parks the arrival in the Start state after the song leg
 * settles, so the state can be looked at; hold 'question'
 * skips the song leg and LOOPS the question until the
 * lower seat is tapped, so the speaking state can be
 * looked at. Neither hold can occur in an ordinary
 * session. */
(function () {
  'use strict';

  function create(deps) {
    var gate = window.SolveFraming ? window.SolveFraming.gate() : null;
    var startPressed = false;
    /* The pattern's seats for this page: the eqbar's button
     * is the top seat; the lower seat is the operation's own
     * (the strip's replay, or the decode zone's), with its
     * sound-off note. Decoding's applies only where the
     * numeral is spoken at all (the scaffolded stages). */
    var decoding = deps.mode() === 'decoding';
    var controls = window.SolveFraming ? window.SolveFraming.arrivalControls({
      top: deps.$('chant-replay'),
      lower: deps.$(decoding ? 'decode-replay' : 'entry-replay'),
      note: deps.$(decoding ? 'decode-muted-note' : 'entry-muted-note'),
      muted: function () { return deps.soundToggle.effectiveMuted(); },
      locked: deps.locked,
      applies: decoding
        ? function () { var c = deps.cur(); return !!c && c.stage <= 2; }
        : null,
      questionLive: function () { return deps.hold === 'question'; },
      speakingClass: 'cq-speaking'
    }) : null;
    function onSoundState() {
      /* A mute change re-renders the seats from the phase
       * state. A FAILED verdict landing mid-song does
       * more: the arrival takes the muted exit at once —
       * the gate is cancelled, the exercise opens
       * silently — because the song it was waiting behind
       * is not coming, and a muted child is never stranded
       * behind a silent song. (A user mute mid-song keeps
       * the gate's own path: their tap already faded the
       * music, and the gate settles the question in
       * silence as it always has.) */
      render();
      if (deps.soundToggle.soundFailed && deps.soundToggle.soundFailed() &&
          phase() === 'song') {
        if (gate) gate.cancel();
        controls.setPhase('open');
        deps.setInput(true);
      }
    }
    if (controls && deps.soundToggle) deps.soundToggle.subscribe(onSoundState);

    function phase() { return controls ? controls.phase() : 'none'; }
    function render() { if (controls) controls.render(); }

    /* The gate's run: the song leg has settled (finished,
     * died, or been released by the Start tap). Under the
     * song hold an unreleased settle parks instead — the
     * Start state stays up for inspection. */
    function gateRun() {
      if (deps.hold === 'song' && !startPressed) return;
      startQuestion();
    }

    function startQuestion() {
      if (phase() !== 'song') return;
      controls.setPhase('question');
      deps.runQuestion(onQuestionDone);
    }
    function onQuestionDone() {
      if (phase() !== 'question') return;
      /* The question hold loops the question until the
       * button is tapped: the speaking state stays up. */
      if (deps.hold === 'question' && !startPressed) {
        deps.runQuestion(onQuestionDone);
        return;
      }
      open();
    }
    function open() {
      controls.setPhase('open');
      deps.setInput(true);
    }

    /* Arm the arrival over the encounter just dealt: the
     * input goes away, the top seat becomes Start, and the
     * opening song is attempted — scoped to the arrival, so
     * the transport claims it for this exercise and no
     * later turn attempts it again. Muted, none of that:
     * the exercise presents at once, without Start. */
    function begin() {
      startPressed = false;
      if (deps.soundToggle && deps.soundToggle.effectiveMuted()) {
        if (gate) gate.cancel();
        controls.setPhase('open');
        deps.setInput(true);
        return;
      }
      controls.setPhase('song');
      deps.setInput(false);
      if (deps.hold === 'question') {
        /* The question hold skips the song leg entirely:
         * the question state stands from the start. */
        startQuestion();
        return;
      }
      /* A fresh entry's attempt (see playOpeningFresh in
       * word-quest-celebration.js): a claim a previous
       * document in this tab took must not refuse this
       * arrival's song. Stub parties in suites may carry
       * only playOpening; the fallback is theirs. */
      var opening = deps.party.playOpeningFresh
        ? deps.party.playOpeningFresh(deps.openingId())
        : deps.party.playOpening(deps.openingId());
      /* Judge THIS deal's essential sound (the detector,
       * solve-sound-judge.js): the song through this very
       * attempt handle — never a scope lookup — and the
       * encounter's voice clips through the controller's
       * probes. The verdict lands in the shared state
       * (solve-sound.js); a failure flips the seats to the
       * muted rendering and takes the failed exit above. */
      if (deps.judgeSound) deps.judgeSound(opening);
      if (gate) {
        gate.arm({ attempt: opening, settle: 'finished',
          isPlaying: function () { return deps.party.openingPlaying(); },
          boundMs: 6000, run: gateRun });
      } else gateRun();
    }

    /* A press on either seat, while the arrival owns it:
     * in the song state it is the Start handoff (the song
     * fades through the door, the question plays at once);
     * under the question hold the lower seat's press ends
     * the loop (the question is cut at the door, and its
     * done opens the exercise). Any other phase leaves the
     * press to the controller. */
    function press() {
      if (phase() === 'song') {
        startPressed = true;
        deps.party.fadeMusic();
        if (gate && gate.isArmed()) gate.release();
        else gateRun();
        return true;
      }
      if (phase() === 'question' && deps.hold === 'question') {
        startPressed = true;
        deps.stopSpeech();
        return true;
      }
      return false;
    }

    return { begin: begin, press: press, render: render,
      setSuspended: function (on) {
        if (controls) controls.setSuspended(on);
      },
      active: function () {
        var p = phase();
        return p === 'song' || p === 'question';
      },
      state: function () { return phase(); } };
  }

  window.CountArrival = { create: create };
})();
