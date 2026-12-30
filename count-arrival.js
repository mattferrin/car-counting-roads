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
 * say the question on its own. No overlap, ever. And the
 * session needs an obvious beginning, on ONE button only
 * (Matt, 2026-12-30): the page's one question button (the
 * chant-replay button — no second start element, no start
 * gate) has exactly two faces in its whole life, and they
 * never overlap:
 *
 *   'song'     — the button reads START, shown exactly
 *                once, at this arrival. Tapping it hands
 *                off at once: the song fades through the
 *                door and the question plays. If the song
 *                ends naturally, the question follows it
 *                through the shared framing gate
 *                (solve-framing.js, the 'finished' settle —
 *                the same gate Word Solve arms at 'attempt';
 *                the settle point is the declared variant,
 *                the gate is one). Either way Start is
 *                never seen again — not on later exercises,
 *                not on any later state of the page.
 *   'question' — from the moment the first question
 *                begins, the button IS HEAR AGAIN, and it
 *                stays Hear again for the rest of the
 *                session. While the question speaks it
 *                wears the speaking cue and is inert under
 *                its own lock — a replay never talks over
 *                the question it would repeat.
 *   'open'     — the question has finished (either path):
 *                the exercise's input appears — it is
 *                ABSENT, not disabled, until this moment —
 *                and Hear again is live, with the
 *                controller's replay lock on it.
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
 * button is tapped, so the speaking state can be looked
 * at. Neither hold can occur in an ordinary session. */
(function () {
  'use strict';

  function create(deps) {
    var btn = deps.$('chant-replay');
    var label = btn ? btn.querySelector('span') : null;
    var phase = 'idle'; // idle | song | question | open
    var gate = window.SolveFraming ? window.SolveFraming.gate() : null;
    var startPressed = false;

    function render() {
      if (!btn) return;
      btn.classList.toggle('cq-speaking', phase === 'question');
      if (phase === 'song') {
        btn.hidden = false;
        btn.disabled = false;
        if (label) label.textContent = 'Start';
        btn.setAttribute('aria-label', 'Start');
      } else if (phase === 'question') {
        btn.hidden = false;
        /* Hear again already — Start is gone for good. Inert
         * while the question sounds — except under the
         * question hold, where the tap is the way out. */
        btn.disabled = deps.hold !== 'question';
        if (label) label.textContent = 'Hear again';
        btn.setAttribute('aria-label',
          'Hear again — the question is playing');
      } else if (phase === 'open') {
        if (label) label.textContent = 'Hear again';
        btn.setAttribute('aria-label', 'Hear again');
        btn.disabled = false;
        /* Decoding has no chant to replay: its button
         * retires with the arrival, as it always has. */
        btn.hidden = deps.mode() !== 'encoding';
      }
    }

    /* The gate's run: the song leg has settled (finished,
     * died, or been released by the Start tap). Under the
     * song hold an unreleased settle parks instead — the
     * Start state stays up for inspection. */
    function gateRun() {
      if (deps.hold === 'song' && !startPressed) return;
      startQuestion();
    }

    function startQuestion() {
      if (phase !== 'song') return;
      phase = 'question';
      render();
      deps.runQuestion(onQuestionDone);
    }
    function onQuestionDone() {
      if (phase !== 'question') return;
      /* The question hold loops the question until the
       * button is tapped: the speaking state stays up. */
      if (deps.hold === 'question' && !startPressed) {
        deps.runQuestion(onQuestionDone);
        return;
      }
      open();
    }
    function open() {
      phase = 'open';
      deps.setInput(true);
      render();
    }

    /* Arm the arrival over the encounter just dealt: the
     * input goes away, the button becomes Start, and the
     * opening song is attempted — scoped to the arrival, so
     * the transport claims it for this exercise and no
     * later turn attempts it again. */
    function begin() {
      phase = 'song';
      startPressed = false;
      deps.setInput(false);
      render();
      var opening = deps.hold === 'question' ? null
        : deps.party.playOpening(deps.openingId());
      if (gate) {
        gate.arm({ attempt: opening, settle: 'finished',
          isPlaying: function () { return deps.party.openingPlaying(); },
          boundMs: 6000, run: gateRun });
      } else gateRun();
    }

    /* The button's press, while the arrival owns it: in the
     * song state it is the Start handoff (the song fades
     * through the door, the question plays at once); under
     * the question hold it ends the loop (the question is
     * cut at the door, and its done opens the exercise).
     * Any other phase leaves the press to the controller. */
    function press() {
      if (phase === 'song') {
        startPressed = true;
        deps.party.fadeMusic();
        if (gate && gate.isArmed()) gate.release();
        else gateRun();
        return true;
      }
      if (phase === 'question' && deps.hold === 'question') {
        startPressed = true;
        deps.stopSpeech();
        return true;
      }
      return false;
    }

    return { begin: begin, press: press,
      active: function () { return phase === 'song' || phase === 'question'; },
      state: function () { return phase; } };
  }

  window.CountArrival = { create: create };
})();
