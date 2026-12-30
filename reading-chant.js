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

    /* The framing gate, shared by the arrival and the
     * first-tap rescue: the chant waits until the song has
     * started (its begin then fades the song) or the attempt
     * has settled, bounded by the transport's defer window
     * plus a cold load's allowance. No live attempt: at once. */
    function framedChant(tok, opening, armWatchdog) {
      var begin = function () {
        if (tok === token()) runChant(tok, armWatchdog);
      };
      if (opening && opening.promise) {
        var gone = false;
        var go = function () { if (!gone) { gone = true; begin(); } };
        opening.promise.then(go, go);
        setTimeout(go, 3500);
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
    /* The opening chant's token, waiting for its
     * encounter's opening-song handle: playChant registers
     * it, openEncounter runs it through the gate — after
     * startEncounter, whose open cleanup cancels (a song
     * attempted before it would be cancelled unheard). */
    var awaitingFrame = null;
    /* The one chant dispatch: the voices module's clip chant —
     * canonical clips, or a visual-only settle when the module
     * is absent or the word has no verified clips. The chant
     * has no device-speech path (retired 2026-12-28). */
    function chantWith(tok, word, pos, done, begin, nameKey) {
      if (voices && voices.speakChantFor) {
        voices.speakChantFor(tok, word, pos, done, begin, nameKey);
      } else { begin(); done(); }
    }
    /* The correct answer's dispatch, the chant dispatch's
     * sibling: the voices module's correct response (the
     * praise, then the word's own sequence) — clips,
     * or a visual-only settle when the module is absent or
     * the word has no verified clips. */
    function correctWith(tok, word, pos, done, begin, onstep, nameKey) {
      if (voices && voices.speakCorrectResponse) {
        voices.speakCorrectResponse(tok, word, pos, done, begin, onstep, nameKey);
      } else { begin(); done(); }
    }
    /* The rival tap's answer, both operations: the voices
     * module's canonical rival response (the almost line the
     * caller names, then the rival word's own chant) —
     * clips or silence. It takes its OWN token, like every
     * speech start: riding the live token let a stepping
     * same-token chain (a mid-word chant) swallow the rival's
     * answer whole. */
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
        if (cur() !== enc) return;
        if (pendingChant && pendingChant.token === tok) pendingChant = null;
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
     * attempted through the shared transport the way Solve's
     * startExerciseSong attempts it: scoped to this turn's
     * exercise id, so the song sounds once per encounter.
     * The id is kept: the rescue re-attempts the song. */
    var turnSeq = 0;
    var openingId = null;
    function openEncounter(id) {
      openingId = 'wq-' + (++turnSeq) + '-' + id;
      var opening = party.playOpening(openingId);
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
    deps.el('chant-replay').addEventListener('click', onHearAgain);
    function onHearAgain() {
      if (!cur() || deps.mode() !== 'encoding') return;
      party.cancelAudio();
      deps.noteChant(W.chantDisplay(cur().word, cur().pos));
      runChant(deps.bumpToken(), true, true);
    }

    return { playChant: playChant, runChant: runChant,
      chantWith: chantWith, correctWith: correctWith,
      playRivalResponse: playRivalResponse,
      openEncounter: openEncounter };
  }
  window.ReadingChant = { create: create };
})();
