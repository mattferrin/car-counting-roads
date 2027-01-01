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
 * the cue moments of the inverse pair's stages, because both
 * are song sequencing and belong with the trigger above
 * rather than in either controller. The opening song is
 * attempted for every exercise exactly as before — an
 * inverse stage's introduction is its ordinary opening song;
 * the only intro-time inverse act is warming the stage's
 * direction phrase, so no counted step waits on a cold
 * decode. inversePhraseMoment is awaited by the controllers'
 * pair-move path before EVERY counted beat of an inverse
 * stage (the shared counting flow's onBeforeBeat hook): the
 * stage's direction phrase sounds, then that beat's move and
 * its counting word proceed exactly as they always do — the
 * stage's starting number is the move's initial pair, not a
 * beat, so it counts first with no phrase, exactly as today.
 * And inverseStageEndMoment owns the stage's ending: the
 * stage's label alone, sung once — the segment replay that
 * once followed it was removed on 2026-12-27 (see the
 * function). Both moments wait through the one bounded
 * wait below (cueMoment). The
 * clips, claims and playback discipline are the transport's
 * (quest-audio.js); this factory owns only the sequencing.
 *
 * Behaviour is the verbatim pre-extraction behaviour: same
 * 574ms beat grid, same 8-beat phrase, same deadline, same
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
    function startExerciseSong(untouchedRestore, kind) {
      if (!questAudio.playFindOutWhy) return;
      if (questAudio.setJingleExercise) questAudio.setJingleExercise(currentExerciseId());
      /* An inverse stage's introduction is its ordinary
       * opening song, attempted below exactly as every
       * exercise's is; the one intro-time inverse act is
       * warming the stage's direction phrase, so the first
       * counted step's cue (inversePhraseMoment) never waits
       * on a cold fetch or decode. */
      var stage = deps.inverseOperation ? deps.inverseOperation() : null;
      if (stage && questAudio.warmInverseCue) {
        questAudio.warmInverseCue('phrase', stage);
      }
      /* The kind's opening song, from the one declared
       * frame table (quest-songs.js FRAME, 2026-12-31):
       * every kind names find-out-why today, the guided
       * Power lesson included. A future kind naming
       * another song wires its player at this dispatch. */
      var frame = (typeof window !== 'undefined' && window.QuestSongs &&
        window.QuestSongs.frameFor) ? window.QuestSongs.frameFor(kind) : null;
      var openingKey = frame ? frame.opening : 'find-out-why';
      if (openingKey === 'find-out-why') singFindOutWhy(untouchedRestore);
    }

    /* The opening song's attempt itself: the original
     * start-of-exercise discipline — the untouched-restore
     * claim reset, the transport attempt, and the beat dance
     * beginning from the handle's start resolution. */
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

    /* The start song's beat dance: while — and only while —
     * the song is actually sounding, the equation dances on
     * its beat (~104 BPM, one beat every 574ms), anchored to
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
    var FIND_OUT_WHY_BEAT_MS = 574;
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
      songDanceDeadline = songDanceStart + (durationMs || 19163) + 600;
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
      inverseStageEndMoment: inverseStageEndMoment,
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
