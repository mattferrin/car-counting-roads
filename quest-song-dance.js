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
      beginSongDance: beginSongDance,
      stopSongDance: stopSongDance,
      applySongDanceBeat: applySongDanceBeat
    };
  }

  var api = { create: createQuestSongDance };
  root.QuestSongDance = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
