/* Count Solve — the party's present and the Next door
 * (count-next.js).
 *
 * A win settles into the shared Solve session first
 * (count-quest-pattern.js does the settling), then the
 * shared party presents on this same screen — showParty
 * is that present, for both operations' commits. The
 * Next button is the road onward from the party: it
 * leaves a pattern visit the shared way when one is open,
 * presents the visit the last completion planned when
 * there is one, and otherwise offers the turn to the
 * unified Solve handoff before dealing the next exercise
 * here. The controller hands its context (deps) to
 * create() once, at session setup; create binds the Next
 * button itself. */
(function () {
  'use strict';

  function create(deps) {
    var $ = deps.$;

    /* The party, full, every time, IN CONTEXT. No visible
     * celebratory words: the cheer stays empty and hidden,
     * as on every Solve page. The pattern step is the Next
     * handler's, below. */
    function showParty(firstTap, events) {
      $('cheer').textContent = '';
      $('cheer').hidden = true;
      var cur = deps.cur();
      if (cur) cur.complete = true;
      if (deps.mode() === 'encoding') deps.buildPad();
      var patternHost = deps.patternHost();
      var patternCompletion = patternHost ? patternHost.settle() : null;
      deps.bumpExercisesDone();
      deps.party.fadeMusic();
      deps.party.present(patternCompletion);
    }

    /* The unified handoff, one door for both Next paths
     * below (the word page's trySolveHandoff, twin for
     * twin). */
    function tryCountHandoff() {
      return !!(window.SolveSession && window.SolveSession.advanceFrom('counting', {
        theme: deps.theme, snapshot: deps.rotation.snapshot(),
        countOps: deps.countOpsInForce(), countMode: deps.mode() }));
    }

    $('new-mystery').addEventListener('click', function () {
      var patternHost = deps.patternHost();
      if (patternHost && patternHost.inVisit()) {
        /* Leaving the pattern screen settles the visit
         * through the shared door the Solve pages leave it
         * by; the counting rotation then resumes exactly
         * where it left off — the interlude never touches
         * it. A return visit (from the strip return, either
         * face) resumes the exercise it came from instead of
         * dealing the next one — and the resumed exercise is
         * presented again, as Word's return resume presents
         * its encounter: the strip re-seats over it, so the
         * pick the return visit made (or restored) rides
         * the exercise it belongs to, with the return's
         * other face beside it. (Before 2026-12-30 this
         * path only re-showed the encounter, and the strip
         * stayed hidden until the next exercise was dealt —
         * a divergence from Word the empty-slot return's
         * Count scenario exposed.) */
        var wasReturn = patternHost.leaveVisit() === 'return';
        deps.hideCelebration();
        if (wasReturn) {
          deps.show('encounter');
          patternHost.presentExercise();
          return;
        }
        /* The visit was this turn's pattern step, so the
         * turn is complete: the handoff gets its chance
         * first. */
        if (tryCountHandoff()) return;
        deps.beginTurn();
        return;
      }
      deps.hideCelebration();
      /* The pattern step follows every counted win — its
       * cadence in Solve, unchanged: when the last
       * completion planned a visit, Next presents it (the
       * shared pattern entry over the same shared session)
       * instead of the next exercise, and the encounter
       * steps aside. */
      if (patternHost && patternHost.presentVisit()) {
        $('encounter').hidden = true;
        $('chant-replay').hidden = true;
        return;
      }
      if (patternHost) patternHost.clearDue();
      /* The same handoff at the plain boundary. */
      if (tryCountHandoff()) return;
      deps.beginTurn();
    });

    return { showParty: showParty };
  }

  window.CountNext = { create: create };
})();
