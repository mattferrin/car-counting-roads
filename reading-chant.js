'use strict';
/* Word Solve — the chant: its dispatch, its session framing
 * and its replay (split from word-quest.js at the size cap;
 * the behaviour is the controller's, factored the way
 * reading-keyboard.js and reading-naked.js are).
 *
 * THE FRAMING (Matt, 2026-12-29, from his own play through
 * Parental Settings → the picker → Word Solve, where the
 * session began silently — no opening song, and the first
 * chant never played until he pressed the speaker button):
 * an encounter's opening chant never begins ahead of its
 * opening song, and it is never spent on a suspended context.
 * The chant channel holds a decoded chant whose context has
 * not started (reading-voices.js); this module owns the rest
 * of the contract — the framing gate both the arrival and the
 * first-tap rescue pass through, and the rescue itself.
 *
 * THE REPLAY: Hear again is AUDIO ONLY (Matt, 2026-12-29) —
 * it replays the chant and touches no encounter state. One
 * audio duty it DOES perform, the shared interrupt contract:
 * pressed during the celebration, it stops the celebration's
 * audio first — through the binding's cancelAudio, the same
 * surface pagehide and mute use — so the child hears the
 * chant she asked for, not the chant under the song. The
 * celebration's visuals and Next are untouched.
 *
 * And the replay LOCKS while it sounds (Matt, 2026-12-29,
 * from Aliya's play: she mashes Hear again, and every press
 * restarted the chant): the accepted press disables the
 * button for the replay's own lifetime — presses landing
 * inside it are ignored whole, no restart, no queue, no
 * overlap — and the replay chain's own finish frees it,
 * played out or cut, so the button never sits locked over
 * silence. The lock is the speech's own lifetime, the
 * shape Count's tap-result lock and the keypad speaker
 * already keep on their pages.
 *
 * The controller owns the chant token and the chant's text
 * (shared with the letter speech and the decode/naked
 * windows); this module works through the deps accessors.
 *
 * THE NAMEKEY: the dispatches below thread one optional
 * value from encoding's picks — the landed letter, whose
 * NAME leads the plan its tap sets off (a stage-4 advance's
 * next chant; the completing pick's correct response), so
 * no encoding tap is silent (Matt, 2026-12-29). Decoding
 * and the encounter openings pass none. */
(function () {
  function create(deps) {
    var W = deps.words;
    var session = deps.session;
    var kb = deps.kb;
    var voices = deps.voices;
    var party = deps.party;
    function token() { return deps.token(); }
    function cur() { return deps.current(); }

    /* The framing gate (arrival and rescue alike): the chant
     * waits for the song to start or the attempt to settle,
     * bounded by the defer window plus a cold-load allowance.
     * The gate is the Solve pages' ONE shared framing gate
     * (solve-framing.js), armed here at its 'attempt' settle. */
    var framingGate = window.SolveFraming
      ? window.SolveFraming.gate() : null;
    function framedChant(tok, opening, armWatchdog) {
      var begin = function () {
        if (tok === token()) runChant(tok, armWatchdog);
      };
      if (opening && opening.promise && framingGate) {
        framingGate.arm({ attempt: opening, settle: 'attempt',
          boundMs: 3500, run: begin });
      } else begin();
    }

    function playChant(frame, nameKey) {
      // A new encounter's framing supersedes any chant still
      // pending from an earlier one: the stale entry must
      // never block this chant's watchdog from arming.
      pendingChant = null;
      // Spoken only: the chant's text is data, never rendered.
      deps.noteChant(W.chantDisplay(cur().word, cur().pos));
      deps.el('trio-zone').hidden = true;
      if (session.skipChant) {
        session.skipChant = false;
        kb.reveal();
        return;
      }
      if (frame) {
        var tok = deps.bumpToken();
        awaitingFrame = tok;
        /* The rescue watchdog arms from the encounter's
         * start, not the chant's: the gate may hold the
         * chant past it, and a tap landing while the chant
         * is still gated (or held) must find it pending.
         * runChant's own watchdog re-arms it on a replay. */
        setTimeout(function () {
          if (lastBegan !== tok && tok === token() && !pendingChant) {
            pendingChant = { token: tok };
          }
        }, 1200);
      }
      else runChant(deps.bumpToken(), true, false, nameKey);
    }

    /* The chant, spoken. No start gate: an attempt that never
     * begins stays pending, and the FIRST TAP ANYWHERE plays
     * it (below) — no "tap to start" element, ever. */
    var pendingChant = null;
    /* The opening chant's token, awaiting its opening-song
     * handle: playChant registers it, openEncounter runs it
     * through the gate, after startEncounter's open cleanup. */
    var awaitingFrame = null;
    /* The one chant dispatch: the voices module's clip chant
     * (canonical clips, or a visual-only settle). The chant
     * has no device-speech path (retired 2026-12-28). */
    function chantWith(tok, word, pos, done, begin, nameKey) {
      if (voices && voices.speakChantFor) {
        voices.speakChantFor(tok, word, pos, done, begin, nameKey);
      } else { begin(); done(); }
    }
    /* The correct answer's dispatch, the chant's sibling:
     * the voices module's correct response (the praise, then
     * the word's own sequence), or a visual-only settle. */
    function correctWith(tok, word, pos, done, begin, onstep, nameKey) {
      if (voices && voices.speakCorrectResponse) {
        voices.speakCorrectResponse(tok, word, pos, done, begin, onstep, nameKey);
      } else { begin(); done(); }
    }
    /* The rival tap's answer, both operations: the voices
     * module's rival response (the almost line, then the
     * rival word's own chant), or silence. It takes its OWN
     * token — riding the live one let a chain swallow it. */
    function playRivalResponse(rivalId, lineId) {
      if (voices && voices.speakRivalResponse) {
        voices.speakRivalResponse(deps.bumpToken(), rivalId, null, null, lineId);
      }
    }
    var lastBegan = 0; // the last chant token that began sounding
    function runChant(tok, armWatchdog, keepBoard, nameKey) {
      var enc = cur();
      /* The encounter's chant slot (a property of this
       * function — one runner per session): a replay takes
       * it and its own finish settles the board; a letter
       * tap or rival answer that cut this chant never does,
       * so the cut chant's finish below still reveals the
       * choices — a pre-emption cannot strand the encounter.
       * The encounter identity is the guard's other half. */
      runChant.activeTok = tok;
      var started = false, done = false;
      var finish = function () {
        done = true;
        /* The replay lock's release rides every ending of
         * the replay's own chain — played out or cut — and
         * stands ahead of the encounter guard below: an
         * advance that cuts the replay and moves the
         * encounter on in the same press must still free
         * the button it leaves behind. */
        replay.releaseFor(tok);
        if (cur() !== enc) return;
        if (pendingChant && pendingChant.token === tok) pendingChant = null;
        /* A chain that ended WITHOUT ever beginning — the
         * reacquire-exhausted silent settle in
         * reading-voices.js, whose loads timed out on a
         * locked context's hung decodes — still owes this
         * encounter its chant: the rescue stays armed, so
         * the first tap anywhere replays it (onFirstTap)
         * instead of the finish above retiring the only
         * recovery a silent-from-its-start exercise had
         * (Matt, 2026-12-30, Count → Word handoff). A chain
         * that began, or settled by design (muted, unvouched
         * word, no WebAudio — those fire begin), leaves the
         * rescue exactly as it stands. */
        if (!started) pendingChant = { token: tok };
        // A replay's finish leaves the board exactly as it
        // stands; only a chant whose choices never appeared
        // reveals them.
        if (runChant.activeTok === tok &&
            (!keepBoard || !enc.choicesShown)) kb.reveal();
      };
      var begin = function () {
        started = true;
        lastBegan = tok;
        // The narration-begins fade, the transport's own rule:
        // every song yields the moment the chant starts.
        party.fadeMusic();
      };
      chantWith(tok, cur().word, cur().pos, finish, begin, nameKey);
      if (!armWatchdog) return;
      setTimeout(function () {
        if (started || done || tok !== token()) return;
        // Never began: wait for the first tap to play it.
        pendingChant = { token: tok };
      }, 1200);
    }
    /* Every encounter opens with the app's opening song,
     * scoped to this turn's exercise id (once per encounter);
     * the id is kept — the rescue re-attempts the song. */
    var turnSeq = 0;
    var openingId = null;
    function openEncounter(id) {
      openingId = 'wq-' + (++turnSeq) + '-' + id;
      var opening = party.playOpening(openingId);
      /* Judge this encounter's essential sound under its
       * OWN id (the key the arrival already used for the
       * first encounter — the verdicts accumulate there by
       * probe name). A null handle means this encounter's
       * song was already claimed/attempted (the arrival's
       * own attempt, for the first encounter): the
       * controller's judge falls back to the song's load
       * for the song probe, and the arrival's watched
       * verdict, where one landed, stands. */
      if (deps.judgeEncounter) deps.judgeEncounter(openingId, opening);
      if (awaitingFrame) framedChant(awaitingFrame, opening, false);
      awaitingFrame = null;
    }
    document.addEventListener('pointerdown', onFirstTap);
    function onFirstTap() {
      if (!pendingChant || !cur()) return;
      var tok = pendingChant.token;
      pendingChant = null;
      if (tok !== token()) return;
      /* The unlock tap is the session's real beginning, so the
       * framing is re-attempted whole, through the same gate
       * the arrival uses: the opening song first — its first
       * attempt died inside its bounded window while the page
       * waited for this tap, and an aborted attempt never
       * claims its slot — then the held chant. The replay
       * re-arms the watchdog: if the context is somehow still
       * not running, the chant stays pending for the next tap,
       * exactly as designed. */
      var handle = openingId ? party.playOpening(openingId) : null;
      /* The re-attempt is refused while the arrival's attempt
       * is still in flight — the likeliest tap timing of all.
       * Gate on that attempt instead: on the now-running
       * context it starts within a poll, and the chant follows
       * it; were the chant to begin at once, its fade would
       * retire the song unheard. */
      if (!handle && openingId && party.openingAttempt) {
        handle = party.openingAttempt();
      }
      framedChant(tok, handle, true);
    }

    /* There is no chant skip (Matt, 2026-12-28): only the Next
     * button skips, and Next belongs to the completed word; the
     * sound toggle covers the rest. The watchdog and first-tap
     * replay above are rescues, not controls, and stay. */
    /* The replay and its lock are their own factory (below),
     * over this module's live state: it binds the button,
     * and runChant's finish releases it through releaseFor. */
    function noteChant() {
      deps.noteChant(W.chantDisplay(cur().word, cur().pos));
    }
    var replay = createReplay({
      el: deps.el, mode: deps.mode, current: deps.current,
      party: party, bumpToken: deps.bumpToken,
      arrivalPress: deps.arrivalPress, seatRender: deps.seatRender,
      noteChant: noteChant, runChant: runChant });

    return { playChant: playChant, runChant: runChant,
      chantWith: chantWith, correctWith: correctWith,
      playRivalResponse: playRivalResponse, replayLocked: function () { return replay.locked(); },
      openEncounter: openEncounter };
  }

  /* ============ the arrival: Start, once ============
   * The session arrival (Matt, 2026-12-30), Count Solve's
   * one-button lifecycle (count-arrival.js) carried to this
   * page: the page opens behind its opening song with the
   * one speech button reading START — the picture and the
   * keyboard are not up, the question has not been dealt —
   * and exactly one of two things begins the session: the
   * song finishes (the shared framing gate at its 'finished'
   * settle, the same gate Count arms), or the Start tap
   * (the song fades through the door and the encounter is
   * dealt at once). Start is never seen again: from the
   * begin on, the button is Hear again in its seat under
   * the picture, owned by the replay below.
   *
   * The song attempt is claimed under the FIRST encounter's
   * own exercise id (the controller passes its playOpening
   * for the id its first openEncounter will use), so the
   * encounter's own opening attempt, when it comes, finds
   * the claim already made and the chant follows at once —
   * the song sounds once, at the arrival, and the per-
   * encounter framing inside the session is untouched.
   *
   * The declared variant against Count's arrival: Count
   * deals its encounter first and defers only the question
   * utterance; Word's question IS its encounter (the chant
   * is dealt with it), so this arrival defers the deal
   * itself — deps.begin deals the first encounter. The
   * state-link hold (dev only, seeded by reading-session.js)
   * parks the arrival in the Start state after the song leg
   * settles, so the state can be looked at; it cannot occur
   * in an ordinary session. */
  function createArrival(deps) {
    var btn = deps.button;
    var gate = window.SolveFraming ? window.SolveFraming.gate() : null;
    var startPressed = false;
    /* The seat renders through the ONE shared
     * arrival-controls pattern (solve-framing.js): this
     * page's single seat is declared the LOWER seat — at
     * arrival it carries Start (the encounter is not dealt
     * yet, so the seat is the arrival seat), and from the
     * deal on it is Hear again, its disabled state the
     * controls' render of the replay lock below, which
     * reaches the seat through the pattern's locked dep
     * (deps.locked — the chant's one lock slot) and through
     * nothing else. The phase state is the pattern's, not
     * a local copy. */
    var controls = window.SolveFraming ? window.SolveFraming.arrivalControls({
      top: null, lower: btn, note: deps.note || null,
      muted: deps.muted, applies: deps.seatApplies,
      locked: deps.locked
    }) : null;
    function phase() { return controls ? controls.phase() : 'none'; }
    function render() { if (controls) controls.render(); }

    /* The gate's run: the song leg has settled (finished,
     * died, or been released by the Start tap). Under the
     * hold an unreleased settle parks instead — the Start
     * state stays up for inspection. */
    function gateRun() {
      if (phase() !== 'song') return;
      if (deps.hold === 'song' && !startPressed) return;
      controls.setPhase('open');
      deps.begin();
    }

    /* The failed exit (the sound judge's verdict, landed
     * mid-song): the song is not coming, so the arrival
     * takes the muted path at once — gate cancelled, the
     * encounter dealt, neither button rendered (the
     * shared state's effectiveMuted rendering owns the
     * seats). A muted child — or a failed one — is never
     * stranded behind a silent song. */
    function fail() {
      if (phase() !== 'song') return;
      if (gate) gate.cancel();
      controls.setPhase('open');
      deps.begin();
    }

    /* Open the arrival: the seat becomes Start and the
     * opening song is attempted, claimed for the first
     * encounter. The encounter is NOT dealt yet. Muted
     * (effectiveMuted — solve-sound.js), there is no song
     * leg at all: the encounter deals at once and neither
     * button renders, the seat's sound-off note standing
     * instead — a muted child is never stranded behind a
     * silent song. */
    function start() {
      startPressed = false;
      if (deps.muted && deps.muted()) {
        if (gate) gate.cancel();
        controls.setPhase('open');
        deps.begin();
        return;
      }
      controls.setPhase('song');
      var opening = deps.playOpening();
      /* Judge this deal's essential sound (the detector,
       * solve-sound-judge.js) through this very attempt
       * handle — never a scope lookup. */
      if (deps.judgeSound) deps.judgeSound(opening);
      if (gate) {
        gate.arm({ attempt: opening, settle: 'finished',
          isPlaying: deps.isPlaying, boundMs: 6000, run: gateRun });
      } else gateRun();
    }

    /* The button's press, while the arrival owns it: the
     * Start handoff (the song fades through the door, the
     * encounter is dealt at once). Any other phase leaves
     * the press to the replay. */
    function press() {
      if (phase() !== 'song') return false;
      startPressed = true;
      deps.fadeMusic();
      if (gate && gate.isArmed()) gate.release();
      else gateRun();
      return true;
    }

    return { start: start, press: press, render: render, fail: fail,
      setSuspended: function (on) {
        if (controls) controls.setSuspended(on);
      },
      active: function () { return phase() === 'song'; },
      state: function () { return phase(); } };
  }

  /* ============ the replay: Hear again and its lock ============
   * Its own factory over the chant's live state (the
   * createChantCalls pattern in reading-voices.js). The
   * lock's state is the one slot below: the in-flight
   * replay's token, or null — and the button's disabled
   * state derives from it THROUGH the shared arrival
   * controls: the slot is the arrival's locked dep, and
   * engage and release ask for the controls' render
   * (env.seatRender), which writes the seat from the phase
   * state. This factory never writes the button itself.
   * The replay chain's own finish, reported by the chant's
   * runChant through releaseFor, is the only release. */
  function createReplay(env) {
    var replayToken = null;
    function syncReplayLock() {
      if (env.seatRender) env.seatRender();
    }
    function releaseReplay() {
      if (replayToken === null) return;
      replayToken = null;
      syncReplayLock();
    }
    /* Every ending of the replay's own chain — played out
     * or cut — frees the button; another chain's ending
     * leaves the lock exactly as it stands. */
    function releaseFor(tok) {
      if (replayToken === tok) releaseReplay();
    }
    function onHearAgain() {
      /* While the arrival owns the button the press is the
       * Start handoff, in either mode — the arrival answers
       * first, and a consumed press never reaches the replay. */
      if (env.arrivalPress && env.arrivalPress()) return;
      if (!env.current() || env.mode() !== 'encoding') return;
      /* Locked — a replay is already sounding: the press is
       * ignored whole. The disabled button swallows real
       * presses before they arrive; this guard is the same
       * answer for any press that still reaches the handler. */
      if (replayToken !== null) return;
      env.party.cancelAudio();
      env.noteChant();
      /* The lock engages with the accepted press, ahead of
       * the chain's start: a press landing while the replay
       * is still acquiring is already too late to restart
       * it. The token names the replay, so its own finish —
       * and only its finish — frees the button. */
      replayToken = env.bumpToken();
      syncReplayLock();
      env.runChant(replayToken, true, true);
    }
    env.el('chant-replay').addEventListener('click', onHearAgain);
    return { releaseFor: releaseFor,
      locked: function () { return replayToken !== null; } };
  }
  window.ReadingChant = { create: create, createArrival: createArrival };
})();
