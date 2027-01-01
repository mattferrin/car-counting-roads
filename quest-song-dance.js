/* Quest Song Dance — the two Solve quests' shared
 * exercise-start boundary and inverse-stage cue moments,
 * extracted from the twin controllers (addition-quest.js /
 * cancellation-quest.js) on 2026-12-24 (twin-controller
 * unification slice 10).
 *
 * What lives here, single-source: startExerciseSong — the
 * start-of-exercise boundary (Arrival Phases, 2026-12-31:
 * no song is attempted at an exercise's start any more —
 * the opening song's home is the pattern visit — so the
 * boundary only points the audio layer at the exercise's
 * identity and warms the inverse stage's direction phrase;
 * see the function) — and the inverse pair's cue moments
 * (inversePhraseMoment, inverseStageEndMoment), which are
 * song sequencing and belong with the boundary rather than
 * in either controller. The equation beat dance that used
 * to start from the opening song's attempt left with it:
 * its only stage was the arrival, and the arrival no
 * longer sings.
 *
 * Inverse stage cues (2026-12-26): inversePhraseMoment is
 * awaited by the controllers' pair-move path before EVERY
 * counted beat of an inverse stage (the shared counting
 * flow's onBeforeBeat hook): the stage's direction phrase
 * sounds, then that beat's move and its counting word
 * proceed exactly as they always do — the stage's starting
 * number is the move's initial pair, not a beat, so it
 * counts first with no phrase, exactly as today. And
 * inverseStageEndMoment owns the stage's ending: the
 * stage's label alone, sung once — the segment replay that
 * once followed it was removed on 2026-12-27 (see the
 * function). Both moments wait through the one bounded
 * wait below (cueMoment). The clips, claims and playback
 * discipline are the transport's (quest-audio.js); this
 * factory owns only the sequencing.
 *
 * A change here lands in both quests at once; the
 * twin-parity registry declares these functions shared
 * (hash-pinned in quest-song-dance.js) and its suite fails
 * if a controller re-introduces a private copy of any of
 * them.
 */
(function (root) {
  'use strict';

  function createQuestSongDance(deps) {
    var questAudio = deps.questAudio;
    var currentExerciseId = deps.currentExerciseId;

    /* The exercise's arrival boundary (Arrival Phases,
     * 2026-12-31): the opening song no longer sounds at an
     * exercise's start — its home is the pattern visit
     * (power-of-ten.js's patternSong hooks, wired by each
     * quest) — so a deal attempts nothing and dances
     * nothing: the equation IS the question, whole and
     * still at first sight, controls live. What remains
     * here is the identity pointing every later claim
     * reads (the audio layer is pointed at this exercise,
     * as at every presentation) and the inverse stage's
     * direction-phrase warm, so no counted step waits on a
     * cold decode. A resume calls this too and gets the
     * same quiet: straight to Play, no song, no gate. */
    function startExerciseSong() {
      if (questAudio.setJingleExercise) {
        questAudio.setJingleExercise(currentExerciseId());
      }
      var stage = deps.inverseOperation ? deps.inverseOperation() : null;
      if (stage && questAudio.warmInverseCue) {
        questAudio.warmInverseCue('phrase', stage);
      }
    }

    /* One cue's moment: the bounded wait for an attempted
     * cue to finish sounding, shared by the direction
     * phrase's per-beat cue below and the stage end's label
     * moment. The discipline is the controllers'
     * tenInOneMoment discipline: a cue that cannot start
     * releases at once; an interruption that stops the cue
     * (its fade registers as not playing) releases as soon
     * as playback stops; and an absolute bound — the
     * transport's deferral window, plus the cue's own
     * longest length, plus a grace — caps even a stuck cue,
     * so nothing that waits on a moment can be held hostage
     * by one. Each caller passes its bound: the default fits
     * a phrase (the down phrase, 2.08s); the stage end's
     * label passes its own. The wait is factory
     * state so a return to the page can release it: every
     * release is a timer or an audio promise, and a page
     * left idle can lose all of them (the
     * reviveTenInOneMoment liveness pattern). */
    var CUE_MOMENT_BOUND_MS = 2500 + 2100 + 1000;
    var cueWait = null;
    function cueMoment(handle, playing, boundMs) {
      var bound = boundMs || CUE_MOMENT_BOUND_MS;
      return new Promise(function (resolve) {
        var finished = false;
        var wait = { finish: finish,
          until: Date.now() + bound, playing: playing };
        function finish() {
          if (finished) return;
          finished = true;
          if (cueWait === wait) cueWait = null;
          resolve();
        }
        cueWait = wait;
        setTimeout(finish, bound);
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

    /* The direction phrase's moment before one counted beat
     * of an inverse stage: attempt the phrase for the stage's
     * operation, then hold the beat until the phrase's moment
     * ends — "Now we go up" (or down), THEN the beat's move
     * and its counting word proceed exactly as they always
     * do. The controllers' pair-move path awaits this before
     * every beat of the stage (the shared counting flow's
     * onBeforeBeat hook), so each increment is cued once; the
     * stage's starting number is the move's initial pair, not
     * a beat, and counts first with no phrase. The audio
     * layer is pointed at the exercise's identity first, as
     * at every other warm/play site. A phrase that cannot
     * start — muted, disallowed, its window closed by a
     * commitment, no suitable opportunity — releases the beat
     * at once: the cue never strands or delays the counting
     * past its own moment. */
    function inversePhraseMoment(operation) {
      if (!questAudio.playInverseCue) return Promise.resolve();
      if (questAudio.setJingleExercise) questAudio.setJingleExercise(currentExerciseId());
      var handle = questAudio.playInverseCue('phrase', operation);
      if (!handle) return Promise.resolve();
      return cueMoment(handle, function () {
        return questAudio.inverseCuePlaying('phrase', operation);
      });
    }

    /* An inverse stage's ending (Matt, 2026-12-26; narrowed
     * 2026-12-27): when the stage's last counted move
     * completes, the stage's label sings — "Addition goes
     * up" — once, and that is all. Until 2026-12-27 the
     * operation's ENTIRE segment followed the label (its
     * three phrases and its label again, the label heard
     * twice); Matt removed that replay — it made kids
     * impatient — and a first cut at the removal took the
     * label with it, which his device caught the same day:
     * the label alone is the stage's ending. No song-floor
     * hold is resurrected for a single song: the label is a
     * priority song, holding the floor itself while it
     * sounds, and the controllers await this moment ahead
     * of the exercise's own completion, so the closing song
     * begins only once the label has finished. The label is
     * attempted under its ordinary once-per-exercise claim,
     * and a label that cannot start releases its moment at
     * once. The phrase snippets before each counted beat
     * stay, and the full song happens only from the
     * completed board's Speak button. */
    var INVERSE_LABEL_BOUND_MS = 2500 + 2100 + 1000;
    function inverseStageEndMoment(operation) {
      if (!questAudio.playInverseCue) return Promise.resolve();
      if (questAudio.setJingleExercise) questAudio.setJingleExercise(currentExerciseId());
      var handle = questAudio.playInverseCue('label', operation);
      if (!handle) return Promise.resolve();
      return cueMoment(handle, function () {
        return questAudio.inverseCuePlaying('label', operation);
      }, INVERSE_LABEL_BOUND_MS);
    }

    return {
      startExerciseSong: startExerciseSong,
      inversePhraseMoment: inversePhraseMoment,
      inverseStageEndMoment: inverseStageEndMoment,
      reviveInverseCueMoment: reviveInverseCueMoment
    };
  }

  var api = { create: createQuestSongDance };
  root.QuestSongDance = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
