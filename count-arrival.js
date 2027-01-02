/* Count Solve — the session ARRIVAL (split from
 * count-quest.js at the size cap; the behaviour is the
 * controller's, factored the way count-pad.js is).
 *
 * THE ARRIVAL (Arrival Phases, 2026-12-31): the pattern
 * visit is this page's arrival — the opening song sings
 * there, over pattern selection, and the first exercise
 * is dealt only as the visit's exit (solve-framing.js
 * carries the rule). This module is what remains of the
 * old song-and-Start arrival: the arrival TURN's Ask
 * sequencer. The deal lands in quiet; the encounter's
 * question speaks on its own, run through the shared
 * framing gate armed with no song attempt — the gate is
 * the one-shot boundary, nothing waits on music — and
 * when the question finishes, the input appears. Where
 * no visit stood in front of the deal (a state link,
 * pattern play off, a resume), the same sequence runs:
 * no song, no gate.
 *
 * THE SEATS (Matt, 2026-12-30): the arrival renders
 * through the ONE shared arrival-controls pattern
 * (solve-framing.js), driven by its single phase state:
 *   'question' — the top seat is gone (Start is retired;
 *                the pattern never stands it); the LOWER
 *                seat (the question box's entry-replay
 *                for encoding, the question bar's own
 *                replay for decoding — both homed inside
 *                their question box, Matt, 2026-12-31)
 *                reads HEAR AGAIN, inert under the
 *                speaking cue while the question sounds.
 *   'open'     — the question has finished: the exercise's
 *                input appears — it is ABSENT, not
 *                disabled, until this moment — and the
 *                lower seat's Hear again is live, under
 *                the controller's replay lock.
 * arrival-controls.test.cjs fails the build if two Hear
 * again controls can ever be visible at once.
 *
 * MUTED: when the shared effectiveMuted state holds (the
 * user muted, or the audio layer has marked this
 * exercise's sound failed — solve-sound.js), begin()
 * deals and opens at once: no gate, no question wait —
 * and the controls render neither button, the lower seat
 * showing its passive sound-off note instead. A muted
 * child can never be stranded behind a silent gate.
 *
 * THE BAR (Matt, 2026-12-31, device verdict on the
 * reveal-relocation build): the eqbar's equation is
 * never encoding's (hidden and empty in every state
 * since the one-question-box change), and with Start
 * retired the shell's last tenant is gone — yet the
 * card itself still stood over the question, empty,
 * asking and answered alike. In encoding the shell now
 * renders NO box in any state: this module drives its
 * hidden flag (one writer, below — set at every phase
 * transition and render). Decoding is never written:
 * its bar is its question surface itself (its numeral,
 * its ribbon).
 *
 * THE WAIT (moved here from count-quest.js, whose
 * arrival question this module runs): the question
 * waits for its voices (Arrival Phases, 2026-12-31) —
 * the old song leg gave the sprites their decode time
 * before the question ran; a boot-time deal can now
 * reach it first, and a chant started before its sprite
 * lands marches in silence. Bounded (a stuck wait never
 * strands the arrival); a mute ends it early — a paced
 * settle by design, read through deps.voicesReady. The
 * pending wait is held so a press can hurry it: a Hear
 * again press while the question waits hurries THIS run
 * instead of starting a second chant the question then
 * cuts and restarts (Repro 19 follow-up, 2027-01-01:
 * once runPlan learned to wait inside its start budget,
 * a press's replay chant could voice first and race the
 * question's own start, stranding the arrival in
 * 'question'). The hurried run keeps runPlan's own
 * readiness budget, so hurrying starts the question,
 * never sacrifices it.
 *
 * The arrival runs on the session's first turn only:
 * later turns ask their questions at once, exactly as
 * they always have. The question is the encounter's own
 * opening utterance — encoding's chant at the chanted
 * stages, decoding's spoken numeral at the scaffolded
 * stages; an encounter whose stage speaks no opening
 * opens as soon as the sequence runs.
 *
 * The question hold (dev only — the scenarios exist only
 * on /test/, seeded by counting-session.js): hold
 * 'question' LOOPS the question until the lower seat is
 * tapped, so the speaking state can be looked at. The
 * old 'song' hold retired with Start: scenario 'arrival'
 * now parks the pattern VISIT at entry (the controller's
 * boot) — the Phase-1 state to look at. Neither hold can
 * occur in an ordinary session. */
(function () {
  'use strict';

  function create(deps) {
    var gate = window.SolveFraming ? window.SolveFraming.gate() : null;
    var startPressed = false;
    /* The pattern's seats for this page: the eqbar's button
     * is the top seat; the lower seat is the operation's own
     * (the question box's replay, or the question bar's),
     * with its sound-off note. Decoding's applies only where
     * the numeral is spoken at all (the scaffolded stages). */
    var decoding = deps.mode() === 'decoding';
    var controls = window.SolveFraming ? window.SolveFraming.arrivalControls({
      top: deps.$('chant-replay'),
      lower: deps.$(decoding ? 'decode-replay' : 'entry-replay'),
      note: deps.$(decoding ? 'decode-muted-note' : 'entry-muted-note'),
      soundToggle: deps.soundToggle,
      locked: deps.locked,
      applies: decoding
        ? function () { var c = deps.cur(); return !!c && c.stage <= 2; }
        : null,
      questionLive: function () { return deps.hold === 'question'; },
      speakingClass: 'cq-speaking'
    }) : null;
    /* The bar's one writer (see THE BAR above): hidden in
     * encoding in every state, untouched in decoding.
     * Every phase transition goes through setPhase, and
     * render() re-syncs, so the flag cannot drift. */
    var bar = deps.bar || null;
    function syncBar() {
      if (bar && !decoding) bar.hidden = true;
    }
    function setPhase(next) {
      if (controls) controls.setPhase(next);
      syncBar();
    }
    function onSoundState() {
      /* A mute change re-renders the seats from the phase
       * state. A FAILED verdict landing mid-question does
       * more: the arrival takes the muted exit at once —
       * the gate is cancelled, the exercise opens
       * silently — because the sound it was asking with
       * is not coming, and a muted child is never stranded
       * behind a silent question. (A user mute
       * mid-question keeps the sequence's own path: their
       * tap already faded the music, and the question
       * settles in silence as it always has.) */
      render();
      if (deps.soundToggle.soundFailed && deps.soundToggle.soundFailed() &&
          phase() === 'question') {
        if (gate) gate.cancel();
        setPhase('open');
        deps.setInput(true);
      }
    }
    if (controls && deps.soundToggle) deps.soundToggle.subscribe(onSoundState);

    function phase() { return controls ? controls.phase() : 'none'; }
    function render() { if (controls) controls.render(); syncBar(); }

    /* The gate's run: the Ask sequence's one shot — the
     * question speaks, then the exercise opens. */
    function gateRun() {
      startQuestion();
    }

    function startQuestion() {
      if (phase() === 'question' || phase() === 'open') return;
      setPhase('question');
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
      setPhase('open');
      deps.setInput(true);
    }

    /* The question's voices wait (see THE WAIT in the
     * header): bounded, mute-ending, hurryable. */
    var chantVoicesWait = null; // the pending wait's fire, while one stands
    function whenVoices(run) {
      if (deps.voicesReady()) { run(); return; }
      var waited = 0;
      var iv = setInterval(function () {
        waited += 100;
        if (deps.voicesReady() || waited >= 4000) fire();
      }, 100);
      function fire() {
        clearInterval(iv);
        if (chantVoicesWait === fire) chantVoicesWait = null;
        run();
      }
      chantVoicesWait = fire;
    }
    function hurryVoices() {
      if (!chantVoicesWait) return false;
      chantVoicesWait();
      return true;
    }

    /* Run the arrival turn's Ask over the encounter just
     * dealt: the input goes away, the question speaks,
     * then the input appears. The opening argument is the
     * pattern visit's song attempt (null when no visit
     * stood) and arrivalStood says which: the sound judge
     * reads the visit's own handle when a visit stood —
     * never a scope lookup — and its ordinary probe set
     * when none did (the Repro 9 rule: a null handle
     * judged as an arrival would falsely fail the
     * exercise). Muted, none of that: the exercise
     * presents at once. */
    function begin(opening, arrivalStood) {
      startPressed = false;
      if (deps.soundToggle && deps.soundToggle.effectiveMuted()) {
        if (gate) gate.cancel();
        setPhase('open');
        deps.setInput(true);
        return;
      }
      if (deps.judgeSound) deps.judgeSound(opening, arrivalStood);
      deps.setInput(false);
      if (deps.hold === 'question') {
        /* The question hold stands the question state from
         * the start: the loop above is its whole life. */
        startQuestion();
        return;
      }
      if (gate) {
        gate.arm({ attempt: null, run: gateRun });
      } else gateRun();
    }

    /* A press on either seat, while the arrival owns it:
     * under the question hold the lower seat's press ends
     * the loop (the question is cut at the door, and its
     * done opens the exercise). Any other phase leaves
     * the press to the controller. */
    function press() {
      if (phase() === 'question' && deps.hold === 'question') {
        startPressed = true;
        deps.stopSpeech();
        return true;
      }
      return false;
    }

    function setSuspended(on) {
      if (controls) controls.setSuspended(on);
    }
    function active() { return phase() === 'question'; }
    function state() { return phase(); }
    return { begin: begin, press: press, render: render,
      setSuspended: setSuspended, active: active, state: state,
      whenVoices: whenVoices, hurryVoices: hurryVoices };
  }

  window.CountArrival = { create: create };
})();
