/* Word Solve — the page's Solve Stage wiring and the
 * unified handoff (word-stage.js), split from
 * word-quest.js at the size cap the way word-arrival.js
 * was.
 *
 * THE STAGE (solve-stage.js): resolveTurn resolves the
 * next exercise from the rotation (next() is the only
 * deal; a recorded opening the seed made is consumed
 * inside it) and the Stage's commit paints it through
 * paintTurn — the encounter starts, and its opening is
 * claimed under the DEALT exercise's own id
 * (chant.openEncounter), never a predicted one. The
 * arrival is this page's declared variant: the deal is
 * deferred behind the opening song (reading-chant.js's
 * arrival), so the Stage's first commit is the ARRIVAL
 * spec — word-arrival.js commits it through
 * stage.commitArrival with the rotation's recorded
 * opening — and the deal that follows is that same
 * spec's second transition. The first commit is the
 * page's only gate release, whichever kind it is.
 *
 * THE HANDOFF: the unified Solve plan's Next-boundary
 * door, one for both of the controller's Next paths —
 * the shared plan may hand the session to another
 * subject's turn, carrying the rotation snapshot with
 * it. (Shapes' pattern-visit exit once skipped its
 * handoff; the door lives beside the deal here so a
 * Next path cannot quietly grow a second, lesser exit.)
 *
 * deps: { rotation, mode, readOps(), warm(ids),
 *   startEncounter(id), openEncounter(id),
 *   setEncounterAside(bool), patternHost(), releaseGate() }.
 */
(function () {
  'use strict';

  function create(deps) {
    var rotation = deps.rotation;
    var stage = window.SolveStage.create({
      subject: 'words', mode: deps.mode,
      resolve: resolveTurn, paint: paintTurn,
      repaint: function () {
        deps.setEncounterAside(false);
        var host = deps.patternHost();
        if (host) host.presentExercise();
      },
      releaseGate: deps.releaseGate });

    function resolveTurn() {
      var pick = rotation.next();
      if (!pick) return null;
      if (deps.warm) {
        deps.warm(rotation.active.map(function (w) { return w.id; }));
      }
      var entry = rotation.entry(pick.id);
      return { subject: 'words', exerciseId: pick.id,
        kind: 'ordinary', mode: deps.mode,
        stage: entry ? entry.stage : null, arrival: false };
    }
    function paintTurn(spec) {
      /* Arrival specs paint through the arrival module
       * (the cover is its surface); only a dealt exercise
       * paints here. */
      if (spec.kind === 'arrival') return;
      deps.startEncounter(spec.exerciseId);
      deps.openEncounter(spec.exerciseId);
    }

    function tryHandoff() {
      var ops = deps.readOps ? deps.readOps() : null;
      return !!(window.SolveSession && window.SolveSession.advanceFrom &&
        window.SolveSession.advanceFrom('words', {
          snapshot: rotation.snapshot(), wordOps: ops,
          wordMode: deps.mode }));
    }

    return { stage: stage, tryHandoff: tryHandoff };
  }

  window.WordStage = { create: create };
})();
