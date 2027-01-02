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
 * THE STAGE-4 DOOR (2027-01-01): the replay factory's env
 * is a curated subset of create()'s deps, and the stage-4
 * door (stage4Replay) must be NAMED in it — it was not,
 * from the replay's first wiring until tonight, so
 * hearStage4's own guard read a dep that was never passed
 * and every decoding Hear-again press died on it: the seat
 * stood, tappable, and inert on the stage-4 page at every
 * step (Matt's device). The page passes the door to
 * create(); create() forwards it into createReplay.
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

    /* The framing door (the encounter opening and the
     * first-tap rescue alike): the chant runs at once. It
     * used to wait behind the encounter's opening song;
     * the song's home is the pattern visit now (Arrival
     * Phases, 2026-12-31) and Ask is quiet. One function,
     * so both callers share the token check. */
    function framedChant(tok, armWatchdog) {
      if (tok === token()) runChant(tok, armWatchdog);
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
    /* The opening chant's token: playChant registers it,
     * openEncounter runs it once the encounter stands. */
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
    /* Every encounter is judged under its own exercise id.
     * Encounters attempt no opening song any more (the
     * visit owns it), so the judge reads a null handle:
     * its ordinary probe set, never a song claim. The
     * first encounter's key is the arrival turn's own —
     * the verdicts accumulate there by probe name. */
    var turnSeq = 0;
    function openEncounter(id) {
      var openingId = 'wq-' + (++turnSeq) + '-' + id;
      if (deps.judgeEncounter) deps.judgeEncounter(openingId, null);
      if (awaitingFrame) framedChant(awaitingFrame, false);
      awaitingFrame = null;
    }
    document.addEventListener('pointerdown', onFirstTap);
    function onFirstTap() {
      if (!pendingChant || !cur()) return;
      var tok = pendingChant.token;
      pendingChant = null;
      if (tok !== token()) return;
      /* The unlock tap is the session's real beginning: the
       * held chant replays through the same door the
       * encounter opening uses — the chant only; no song
       * is re-attempted (its home is the pattern visit).
       * The replay re-arms the watchdog: a still-locked
       * context leaves the chant pending for the next tap. */
      framedChant(tok, true);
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
      stage4Replay: deps.stage4Replay,
      noteChant: noteChant, runChant: runChant });
    var guideDoors = createGuideDoors({ voices: voices, bumpToken: deps.bumpToken });
    return { playChant: playChant, runChant: runChant,
      chantWith: chantWith, correctWith: correctWith, speakInstruction: guideDoors.speakInstruction, speakGuidedTap: guideDoors.speakGuidedTap, speakReplay: guideDoors.speakReplay,
      playRivalResponse: playRivalResponse, replayLocked: function () { return replay.locked(); },
      openEncounter: openEncounter };
  }

  /* ============ the stage-4 guide's speech doors ============
   * Their own factory over the chant's voices and token
   * (the createReplay pattern): reading-guide.js owns the
   * sequence; these are its speech, on the same channel as
   * the chant's. The instruction phrase for one letter
   * ("Tap letter C"), in the caller's pinned teaching voice —
   * silent while no tap-letter-<letter> phrase stands vouched, its
   * end still firing — and the per-step feedback plan (the
   * tapped letter's sound in the teaching voice, then the
   * congratulations in the praise voice). Each door takes
   * its OWN token, like every door on this page. */
  function createGuideDoors(env) {
    function speakInstruction(letter, voice, onend) {
      var P = window.ReadingPlans;
      var id = P && P.tapInstructionId ? P.tapInstructionId(letter) : null;
      if (id && env.voices && env.voices.speakPhrase) {
        env.voices.speakPhrase(env.bumpToken(),
          id, voice, onend || null, null);
      } else if (onend) onend();
    }
    function speakGuidedTap(sound, teachVoice, praiseVoice, onend) {
      if (env.voices && env.voices.speakGuidedTap) {
        env.voices.speakGuidedTap(env.bumpToken(), sound,
          teachVoice, praiseVoice, onend || null, null);
      } else if (onend) onend();
    }
    function speakReplay(letter, sound, voice, onend) {
      if (env.voices && env.voices.speakReplay) {
        env.voices.speakReplay(env.bumpToken(), letter, sound,
          voice, onend || null, null);
      } else if (onend) onend();
    }
    return { speakInstruction: speakInstruction,
      speakGuidedTap: speakGuidedTap, speakReplay: speakReplay };
  }

  /* ============ the arrival: the deal door ============
   * The session arrival (Arrival Phases, 2026-12-31): the
   * pattern visit is this page's arrival — the opening
   * song sings there, over the pick — and this module is
   * what remains of the old Start arrival: the DEAL DOOR.
   * begin() runs exactly once, when the visit is left (or
   * at once, where no visit stood): the seat opens and the
   * first encounter is dealt through deps.begin, its chant
   * asking in quiet as it lands. There is no song leg, no
   * Start, and no gate to wait behind — the shared framing
   * gate is armed with no attempt, as the one-shot
   * sequencer the deal stands on.
   *
   * The declared variant against Count's arrival: Count
   * deals its encounter first and defers only the question
   * utterance; Word's question IS its encounter (the chant
   * is dealt with it), so this door defers the deal itself.
   * Muted or failed, the door is the same: the encounter
   * deals at once and the seats render the sound-off note
   * (the shared state's effectiveMuted rendering owns
   * them) — a muted child is never stranded. */
  function createArrival(deps) {
    var btn = deps.button;
    var gate = window.SolveFraming ? window.SolveFraming.gate() : null;
    /* The seat renders through the ONE shared
     * arrival-controls pattern (solve-framing.js): this
     * page's single seat is declared the LOWER seat — it
     * stands nothing before the deal (the visit's own
     * controls are the arrival), and from the deal on it
     * is Hear again, its disabled state the controls'
     * render of the replay lock below, which reaches the
     * seat through the pattern's locked dep (deps.locked —
     * the chant's one lock slot) and through nothing else.
     * The phase state is the pattern's, not a local copy. */
    var controls = window.SolveFraming ? window.SolveFraming.arrivalControls({
      top: null, lower: btn, note: deps.note || null,
      muted: deps.muted, applies: deps.seatApplies,
      hardMuted: deps.hardMuted, failed: deps.failed,
      seatUnmute: deps.seatUnmute,
      locked: deps.locked
    }) : null;
    function phase() { return controls ? controls.phase() : 'none'; }
    function render() { if (controls) controls.render(); }

    /* The gate's run: the deal's one shot — the seat opens
     * and the first encounter is dealt. */
    function gateRun() {
      if (phase() === 'open') return;
      controls.setPhase('open');
      deps.begin();
    }

    /* Deal the first encounter: through the gate when the
     * shared framing stands (armed with no song attempt,
     * it fires at once), directly where it does not. */
    function begin() {
      if (gate) {
        gate.arm({ attempt: null, run: gateRun });
      } else gateRun();
    }

    /* The button's press: the arrival owns none any more —
     * before the deal the visit owns the screen, and from
     * the deal on the press is the replay's. The door stays
     * so the replay's first check has its answer in one
     * place. */
    function press() {
      return false;
    }

    return { begin: begin, press: press, render: render,
      setSuspended: function (on) {
        if (controls) controls.setSuspended(on);
      },
      active: function () { return phase() !== 'open'; },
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
      /* Decoding's one replay is the stage-4 guide's. */
      if (env.mode() === 'decoding') return hearStage4();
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
    /* The stage-4 blend's replay (Matt, 2026-12-31): on
     * that one decoding screen the button replays the
     * guide's CURRENT instruction ("Tap A"), under the
     * same lock as the chant replay — the lock engages
     * with the accepted press, and the instruction
     * chain's own end, played or silent, is the only
     * release. Every other decoding screen has no replay:
     * its press is ignored whole, exactly as before. */
    function hearStage4() {
      var dc = env.current();
      if (!dc || dc.stage !== 4 || dc.done || !env.stage4Replay) return;
      if (replayToken !== null) return;
      env.party.cancelAudio();
      replayToken = env.bumpToken();
      syncReplayLock();
      env.stage4Replay(function () { releaseFor(replayToken); });
    }
    env.el('chant-replay').addEventListener('click', onHearAgain);
    return { releaseFor: releaseFor,
      locked: function () { return replayToken !== null; } };
  }
  window.ReadingChant = { create: create, createArrival: createArrival };
})();
