/* Quest Song Dance — the shared start-of-exercise song trigger
 * and its equation beat dance of the two Solve quests,
 * extracted from the twin controllers (addition-quest.js /
 * cancellation-quest.js) on 2026-12-24 (twin-controller
 * unification slice 10, the song-dance functions).
 *
 * What lives here, single-source: the Let's Find Out Why
 * start trigger (startExerciseSong) and the beat dance it
 * starts when the song actually sounds (beginSongDance,
 * stopSongDance, applySongDanceBeat). These four functions
 * were byte-identical in both controllers — the whole block,
 * comments included, matched byte for byte.
 *
 * State: the dance state (songDanceTimer / songDancePoll /
 * songDanceStart / songDanceBeat / songDanceDeadline /
 * songDanceEq / songDanceEls) and the beat grid constant
 * FIND_OUT_WHY_BEAT_MS are factory instance state, because
 * ONLY these four functions ever read or wrote them in either
 * controller (the resizeFrame / speakerSpeaking /
 * attemptAudioToken precedent). The QuestAudio transport is
 * the hosting controller's stable instance, passed as a
 * value; currentExerciseId (the controller's QuestAttempt
 * function, slice 5) and reducedMotion (its QuestDom
 * function, slice 1) are the same function objects the
 * controllers held. The equation DOM slots (eqA / eqB / eqQ)
 * stay controller slots — initQuest assigns them and
 * renderEquation and the flight code read them directly — so
 * beginSongDance reaches them through deps getters at call
 * time, in the same order the mirrored body read the slots
 * (eqA first for the guard, then eqB / eqQ when building the
 * element list), on the same synchronous path, so no call
 * timing changes by construction.
 *
 * No jingle semantics change: startExerciseSong's claim,
 * reset and attempt discipline is the verbatim body, the
 * dance still begins only from the transport handle's start
 * resolution inside it, and every stopSongDance call site in
 * the controllers (new problem, mute via stopSpeech, pagehide,
 * the tap-to-end listener) calls the same local name, now the
 * alias below — the deferred jingle-dialog behaviour work is
 * untouched by this slice.
 *
 * Inverse stage cues (2026-12-26): the same factory also owns
 * the two cue moments of the inverse pair's stages, because
 * both are start-of-exercise song sequencing and belong with
 * the trigger above rather than in either controller. When
 * the hosting controller reports an inverse stage (the
 * inverseOperation dep: the live exercise's operation while
 * a pair is mounted, null otherwise), startExerciseSong first
 * attempts the stage's label — its name-tag — and the opening
 * song's attempt follows the label's moment; an ordinary
 * exercise takes the original path unchanged. And
 * inversePhraseMoment, called by the controllers' pair-move
 * path at a stage's first counted move only, attempts the
 * stage's direction phrase and holds the move until the
 * phrase's moment ends, so the phrase cues the counting that
 * follows it and never trails it. Both moments share the one
 * bounded wait below (cueMoment). The clips, claims and
 * playback discipline are the transport's (quest-audio.js);
 * this factory owns only the sequencing.
 *
 * Behaviour is the verbatim pre-extraction behaviour: same
 * 540ms beat grid, same 8-beat phrase, same deadline, same
 * 150ms playing poll. A change here lands in both quests at
 * once; the twin-parity registry declares these functions
 * shared (hash-pinned in quest-song-dance.js) and its suite
 * fails if a controller re-introduces a private copy of any
 * of them.
 */
(function (root) {
  'use strict';

  function createQuestSongDance(deps) {
    var questAudio = deps.questAudio;
    var currentExerciseId = deps.currentExerciseId;
    var reducedMotion = deps.reducedMotion;

    /* Let's Find Out Why: the start-of-exercise song. Point the
     * audio layer at this exercise's identity and attempt the
     * song under its own once-per-exercise claim (see
     * quest-audio): a restored presentation of the same
     * exercise reports the same id, so its claim survives a
     * reload, while the next exercise starts unclaimed. The
     * attempt itself is the transport's discipline — sound on
     * and allowed, page visible, context running, nothing
     * else sounding, with the bounded deferred start if a
     * sound tail is still draining — and it never delays or
     * blocks the presentation: an unsuitable moment is
     * skipped silently and the slot stays unclaimed. */
    /* untouchedRestore: this presentation is a return to an
     * exercise that was left exactly as it began — a resume
     * with no board progress restored and no answer entered.
     * That exercise is in its initial state (Matt, 2026-12-24),
     * so the song's claim for it — including a window a tap
     * closed in the earlier presentation — resets before the
     * attempt, and the song plays on the return as if the
     * exercise were new. A mid-exercise restore (any move or
     * any entered answer) passes false and stays silent, its
     * claim intact. */
    function startExerciseSong(untouchedRestore) {
      if (!questAudio.playFindOutWhy) return;
      if (questAudio.setJingleExercise) questAudio.setJingleExercise(currentExerciseId());
      /* An inverse stage is introduced by its label: the
       * stage's name-tag sings first, and the opening song's
       * attempt follows the label's moment (see cueMoment).
       * The label is attempted under this stage's own claim,
       * scoped above; an untouched restore resets that claim
       * first, exactly as the opening song's resets below —
       * a stage restored as it began is introduced again.
       * The stage's direction phrase is warmed here too, so
       * the first counted move's cue (inversePhraseMoment)
       * never waits on a cold fetch or decode. If the label
       * cannot start at all, the opening song is attempted at
       * once — it is never held hostage by the label. */
      var stage = deps.inverseOperation ? deps.inverseOperation() : null;
      if (stage && questAudio.playInverseCue) {
        if (untouchedRestore && questAudio.resetInverseCue) {
          questAudio.resetInverseCue('label', stage);
        }
        if (questAudio.warmInverseCue) questAudio.warmInverseCue('phrase', stage);
        var tokenAtCall = questAudio.state ? questAudio.state.speechToken : null;
        var exerciseAtCall = currentExerciseId();
        var label = questAudio.playInverseCue('label', stage);
        if (label) {
          cueMoment(label, function () {
            return questAudio.inverseCuePlaying('label', stage);
          }).then(function () {
            /* The label's moment was superseded — a tap, a
             * move, new narration: anything that bumped the
             * speech token — or this exercise is no longer
             * the live one: the introduction sequence is
             * over, and what happens next belongs to the new
             * state's own triggers, not to this chain. */
            if (tokenAtCall !== null && questAudio.state &&
                questAudio.state.speechToken !== tokenAtCall) return;
            if (currentExerciseId() !== exerciseAtCall) return;
            singFindOutWhy(untouchedRestore);
          });
          return;
        }
      }
      singFindOutWhy(untouchedRestore);
    }

    /* The opening song's attempt itself: the original
     * start-of-exercise discipline — the untouched-restore
     * claim reset, the transport attempt, and the beat dance
     * beginning from the handle's start resolution. Reached
     * directly for every ordinary exercise, and after the
     * label's moment for an inverse stage. */
    function singFindOutWhy(untouchedRestore) {
      if (untouchedRestore && questAudio.resetFindOutWhyClaim) {
        questAudio.resetFindOutWhyClaim();
      }
      var handle = questAudio.playFindOutWhy();
      if (handle && handle.promise) {
        handle.promise.then(function (started) {
          if (started) beginSongDance(handle.durationMs);
        });
      }
    }

    /* One cue's moment: the bounded wait for an attempted
     * cue to finish sounding, shared by the stage label's
     * introduction sequence above and the direction phrase's
     * first-move cue below. The discipline is the
     * controllers' tenInOneMoment discipline: a cue that
     * cannot start releases at once; an interruption that
     * stops the cue (its fade registers as not playing)
     * releases as soon as playback stops; and an absolute
     * bound — the transport's deferral window, plus the
     * longest cue clip (the down phrase, 2.08s), plus a
     * grace — caps even a stuck cue, so nothing that waits
     * on a moment can be held hostage by one. The wait is
     * factory state so a return to the page can release it:
     * every release is a timer or an audio promise, and a
     * page left idle can lose all of them (the
     * reviveTenInOneMoment liveness pattern). */
    var CUE_MOMENT_BOUND_MS = 2500 + 2100 + 1000;
    var cueWait = null;
    function cueMoment(handle, playing) {
      return new Promise(function (resolve) {
        var finished = false;
        var wait = { finish: finish,
          until: Date.now() + CUE_MOMENT_BOUND_MS, playing: playing };
        function finish() {
          if (finished) return;
          finished = true;
          if (cueWait === wait) cueWait = null;
          resolve();
        }
        cueWait = wait;
        setTimeout(finish, CUE_MOMENT_BOUND_MS);
        handle.promise.then(function (started) {
          if (!started) { finish(); return; }
          (function poll() {
            if (finished) return;
            if (!playing()) { finish(); return; }
            setTimeout(poll, 100);
          })();
        }, finish);
      });
    }
    /* Return liveness for the cue moment: on becoming
     * visible, release the outstanding wait if its cue has
     * stopped or its bound has lapsed; a cue still sounding
     * inside its bound keeps its moment, with one re-check
     * armed by the return itself at the bound. */
    function reviveInverseCueMoment() {
      var wait = cueWait;
      if (!wait) return;
      if (Date.now() >= wait.until || !wait.playing()) {
        wait.finish();
        return;
      }
      setTimeout(function () {
        if (cueWait === wait) wait.finish();
      }, wait.until - Date.now() + 250);
    }
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) reviveInverseCueMoment();
      });
    }

    /* The direction phrase's moment at an inverse stage's
     * first counted move: attempt the phrase for the stage's
     * operation, then hold the move until the phrase's
     * moment ends — "Now we go up" (or down), THEN the
     * counting proceeds exactly as it always does: the move
     * that follows is the controller's ordinary pair move,
     * unmodified, and every later move of the stage calls
     * nothing here. The audio layer is pointed at the
     * exercise's identity first, as at every other warm/play
     * site. A phrase that cannot start — muted, disallowed,
     * already claimed for this stage, no suitable
     * opportunity — releases the move at once: the cue never
     * strands or delays the counting past its own moment. */
    function inversePhraseMoment(operation) {
      if (!questAudio.playInverseCue) return Promise.resolve();
      if (questAudio.setJingleExercise) questAudio.setJingleExercise(currentExerciseId());
      var handle = questAudio.playInverseCue('phrase', operation);
      if (!handle) return Promise.resolve();
      return cueMoment(handle, function () {
        return questAudio.inverseCuePlaying('phrase', operation);
      });
    }

    /* The start song's beat dance: while — and only while —
     * the song is actually sounding, the equation dances on
     * its beat (~111 BPM, one beat every 540ms), anchored to
     * the moment playback actually began (the transport
     * handle's start resolution in startExerciseSong above —
     * never to the exercise's presentation). One fixed grid
     * for every element: an 8-beat phrase cycle that walks a
     * gentle wave across the equation — first operand,
     * operator, second operand, equals, ? — rests a beat,
     * pulses everything together once on the phrase accent,
     * and rests again. One element featured at a time, a few
     * px of transform only (see .eq-dancing in
     * counting-base.css): no layout shift, no reflow, and
     * every element returns to its exact resting place. The
     * dance stops and settles the moment the song stops —
     * its end, the tap-to-end fade (settling inside that
     * ~0.4s fade), a new problem, page hide — checked both on
     * the beat grid and on a short poll, so counting or any
     * board animation (which always begins with a tap, and
     * every tap stops the dance first) never shares the
     * stage with it. No song, no dance; reduced motion never
     * dances. */
    var FIND_OUT_WHY_BEAT_MS = 540;
    var songDanceTimer = null, songDancePoll = null;
    var songDanceStart = 0, songDanceBeat = -1, songDanceDeadline = 0;
    var songDanceEq = null, songDanceEls = [];
    function applySongDanceBeat(beat) {
      var phase = beat % 8;
      songDanceEls.forEach(function (n) { n.classList.remove('eq-featured'); });
      if (songDanceEq) songDanceEq.classList.toggle('eq-accent', phase === 6);
      if (phase < 5 && songDanceEls[phase]) {
        songDanceEls[phase].classList.add('eq-featured');
      }
    }
    function stopSongDance() {
      if (songDanceTimer) { clearTimeout(songDanceTimer); songDanceTimer = null; }
      if (songDancePoll) { clearInterval(songDancePoll); songDancePoll = null; }
      songDanceEls.forEach(function (n) { n.classList.remove('eq-featured'); });
      if (songDanceEq) songDanceEq.classList.remove('eq-dancing', 'eq-accent');
      songDanceEq = null;
      songDanceEls = [];
      songDanceBeat = -1;
    }
    function beginSongDance(durationMs) {
      stopSongDance();
      if (reducedMotion()) return;
      var eqA = deps.getEqA();
      if (!eqA || !eqA.closest) return;
      var eq = eqA.closest('.equation');
      if (!eq) return;
      var els = [eqA, eq.querySelector('.op-sign'), deps.getEqB(),
        eq.querySelector('.op:not(.op-sign)'), deps.getEqQ()].filter(Boolean);
      if (els.length < 3) return;
      songDanceEq = eq;
      songDanceEls = els;
      eq.classList.add('eq-dancing');
      songDanceStart = Date.now();
      songDanceBeat = -1;
      songDanceDeadline = songDanceStart + (durationMs || 18100) + 600;
      var step = function () {
        songDanceTimer = null;
        if (!songDanceEq) return;
        if (!questAudio.findOutWhyPlaying || !questAudio.findOutWhyPlaying() ||
            Date.now() > songDanceDeadline) { stopSongDance(); return; }
        var elapsed = Date.now() - songDanceStart;
        var beat = Math.floor(elapsed / FIND_OUT_WHY_BEAT_MS);
        if (beat !== songDanceBeat) {
          songDanceBeat = beat;
          applySongDanceBeat(beat);
        }
        var nextAt = (beat + 1) * FIND_OUT_WHY_BEAT_MS;
        songDanceTimer = setTimeout(step, Math.max(30, nextAt - elapsed));
      };
      step();
      songDancePoll = setInterval(function () {
        if (!questAudio.findOutWhyPlaying || !questAudio.findOutWhyPlaying()) {
          stopSongDance();
        }
      }, 150);
    }

    return {
      startExerciseSong: startExerciseSong,
      inversePhraseMoment: inversePhraseMoment,
      reviveInverseCueMoment: reviveInverseCueMoment,
      beginSongDance: beginSongDance,
      stopSongDance: stopSongDance,
      applySongDanceBeat: applySongDanceBeat
    };
  }

  var api = { create: createQuestSongDance };
  root.QuestSongDance = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
