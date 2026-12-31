/* Shape Solve — the page's Solve Stage wiring and the
 * unified handoff (shape-stage.js), split from
 * shape-quest.js at the size cap the way word-stage.js
 * was split from word-quest.js.
 *
 * THE STAGE (solve-stage.js): resolveTurn resolves the
 * next exercise from the rotation (next() is the only
 * deal; a recorded opening the seed made is consumed
 * inside it) and the Stage's commit paints it through
 * paintTurn. The session's first turn is the arrival:
 * its spec carries arrival: true, the song phase opens
 * in resolve (before the paint, as the page has always
 * sequenced it), and paintTurn runs the arrival's begin
 * after the encounter stands — later turns open at once.
 * The Stage's first commit is the page's only gate
 * release.
 *
 * THE HANDOFF: the unified Solve plan's Next-boundary
 * door, one for BOTH of the controller's Next paths —
 * the plain boundary and the pattern-visit exit. The
 * visit exit once skipped it (the M3 defect of the
 * one-paint-door investigation, 2026-12-30): leaving a
 * pattern visit dealt the next shape here even when the
 * plan's next turn belonged to another subject, where
 * Count and Word both offer the handoff first. The door
 * lives beside the deal here so no Next path can grow a
 * second, lesser exit again.
 *
 * deps: { rotation, stopSpeech(), startEncounter(id),
 *   arrivalPhase(), songPhase(), openPhase(),
 *   beginArrival(), noteDeal(), showEncounter(),
 *   patternHost(), theme(), soundToggle, party,
 *   soundKey(), loadVoices(), warmVoices(), renderArrival(), failedExit() }.
 *
 * THE SOUND DETECTOR (solve-sound-judge.js) lives here
 * too, with the deal: judgeSound and the toggle's
 * verdict watch are at the bottom of create().
 */
(function () {
  'use strict';

  function create(deps) {
    var rotation = deps.rotation;
    var stage = window.SolveStage.create({
      subject: 'shapes', resolve: resolveTurn, paint: paintTurn,
      repaint: function () {
        deps.showEncounter();
        var host = deps.patternHost();
        if (host) host.presentExercise();
      },
      releaseGate: window.SolveStage.releaseGate });

    function resolveTurn() {
      deps.stopSpeech();
      /* The planner's shown-debt / interest pick, as on the
       * word Stage: forcePlay keeps the rotation's counters
       * the one bookkeeping. */
      var owed = window.SolveSession && window.SolveSession.planPick
        ? window.SolveSession.planPick('shapes') : null;
      var pick = (owed && rotation.forcePlay(owed)) || rotation.next();
      if (!pick) return null;
      deps.noteDeal();
      var isArrival = deps.arrivalPhase() === 'none';
      if (isArrival) deps.songPhase();
      var entry = rotation.entry(pick.id);
      return { subject: 'shapes', exerciseId: pick.id,
        kind: 'ordinary', mode: null,
        stage: entry ? entry.stage : null, arrival: isArrival };
    }
    function paintTurn(spec) {
      deps.startEncounter(spec.exerciseId);
      if (spec.arrival) deps.beginArrival();
      else deps.openPhase();
      /* Later turns are judged too — every deal, never
       * latched from the arrival's verdict. (The arrival
       * turn judges through its own begin.) */
      if (!spec.arrival) judgeSound(null);
    }

    /* ---------- the sound detector (solve-sound-judge.js) ---------- */
    var soundJudge = window.SolveSoundJudge ? window.SolveSoundJudge.create({ toggle: deps.soundToggle,
      onReset: function () { if (deps.party && deps.party.resetAudio) deps.party.resetAudio(); } }) : null;
    function judgeSound(opening, arrival) {
      /* One detector for the page: at every deal it
       * judges the DEALT encounter's essential set — the
       * opening song (the arrival's own attempt handle,
       * watched until it is actually playing; on later
       * turns, the song that exercise will play, judged
       * on its load) and the encounter's voice clips.
       * The key is the dealt encounter's own identity
       * (deps.soundKey), never the transport's scope. */
      if (!soundJudge) return;
      soundJudge.judge(deps.soundKey(), soundJudge.exerciseProbes({
        party: deps.party, opening: opening, arrival: !!arrival,
        loadVoices: deps.loadVoices }));
    }
    function retrySound(reset) { if (soundJudge) soundJudge.retry(reset); }
    /* Demonstrated playback on this page (Repro 13),
     * fed by the voices' start choke point through the
     * page: heal the standing verdict. */
    function notePlayback() { if (soundJudge) soundJudge.notePlayback(deps.soundKey()); }
    function hurrySound() {
      if (deps.warmVoices) deps.warmVoices();
      if (deps.party && deps.party.warmJingles) deps.party.warmJingles();
    }
    /* The toggle's verdict watch: a mute change
     * re-renders the seats; a FAILED verdict landing
     * mid-song takes the arrival's muted exit at once. */
    if (deps.soundToggle) deps.soundToggle.subscribe(function () {
      deps.renderArrival();
      if (deps.soundToggle.soundFailed() && deps.arrivalPhase() === 'song') {
        deps.failedExit();
      }
    });
    if (window.ShapeQuest && deps.soundToggle) {
      window.ShapeQuest.soundState = function () { return deps.soundToggle.state(); };
    }

    function tryHandoff() {
      /* No `page` in this info, deliberately — Word's and
       * Count's doors pass none either. The field is the
       * math pages' alone: advanceFrom stores it as the
       * plan's mathPage, the page every numbers turn
       * navigates to. This door once named
       * 'shape-quest.html' there, so a handoff whose next
       * turn was numbers navigated back to THIS page,
       * whose ordinary boot re-dealt its recorded opening
       * — the completed exercise, live again (the
       * 2026-12-30 pattern-exit defect). */
      return !!(window.SolveSession && window.SolveSession.advanceFrom &&
        window.SolveSession.advanceFrom('shapes', {
          theme: deps.theme(),
          snapshot: rotation.snapshot(),
          served: { type: deps.lastDir() === 'find-name'
              ? 'shapes-dec' : 'shapes-enc',
            itemId: rotation.lastPlayed }
        }));
    }

    return { stage: stage, tryHandoff: tryHandoff, judgeSound: judgeSound,
      retrySound: retrySound, hurrySound: hurrySound, notePlayback: notePlayback };
  }

  window.ShapeStage = { create: create };
})();
