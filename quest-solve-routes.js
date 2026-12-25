/* Quest Solve Routes — the shared solve-route state core of the
 * two Solve quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24
 * (twin-controller unification slice 11, planners/routes/
 * presentation residue).
 *
 * What lives here, single-source: the ordinary-solving
 * predicate (ordinarySolving), the route-label paint
 * (updateSolveRoutes) and the post-prediction auto-completion
 * of the remaining moves (autoCompleteRemaining). These
 * functions were byte-identical in both controllers.
 *
 * Solve clarity: the two routes are derived from the same
 * state the controls themselves use — never a parallel state
 * machine. That state (solution / solved / superHidden /
 * autoCompleting / prediction / powerTen / patternEntry and
 * the route DOM slots) stays in the hosting controller,
 * reached through deps getters over its own var slots —
 * direct slot reads in the same call order and on the same
 * synchronous paths as the mirrored bodies, so no call timing
 * changes by construction. autoCompleting / silentAuto /
 * fastSettle are written only through set accessors over the
 * same slots the counting and flight code reads directly.
 * predictRouteShown / stepRouteShown are the hosting
 * controller's QuestPrediction functions passed as values;
 * updateChoiceState / onChoice — declared twin differences in
 * the controllers — arrive apply-wrapped, so the move engine
 * itself is not rewired. sleep and reducedMotion are the
 * QuestDom functions.
 *
 * Slice 12 (declared-differences parameterization, group (i)
 * state-shape): movesRemain now lives here too. Its two bodies
 * differed ONLY by the remaining-value field — addition read
 * st[solution.sourceSide], cancellation read st.right — so
 * that field is the ONE declared parameter, deps.remainingOf
 * (state), supplied per controller as exactly that expression
 * over its live solution; strategicMode / stepIndex arrive
 * through get deps accessors over the controller's own slots.
 * The difference is preserved as the parameter, never
 * flattened: each quest still reads its own engine's field.
 *
 * Behaviour is the verbatim pre-extraction behaviour:
 * structural eligibility stays split from temporary locks
 * exactly as before, and auto-completion still plays TOP
 * through the same auto flags with the same short beat first.
 * A change here lands in both quests at once; the twin-parity
 * registry declares these functions shared (hash-pinned in
 * quest-solve-routes.js) and its suite fails if a controller
 * re-introduces a private copy of any of them.
 */
(function (root) {
  'use strict';

  function createQuestSolveRoutes(deps) {
    /* Solve clarity: the two routes, derived from the same state
     * the controls themselves use — never a parallel state machine.
     * Structural eligibility (does this route exist on this problem?)
     * is split from temporary locks (animating, voices loading,
     * keypad open): a temporarily locked route
     * stays geometrically present but disabled/muted, so nothing
     * jumps; a structurally absent route (guided-only, hidden
     * objects, Power, solved, auto-completing, entry presentations,
     * exhausted-awaiting-move) shows no invitation at all. */
    function ordinarySolving() {
      return !!deps.getSolution() && !deps.getSolved() && !deps.getSuperHidden() && !deps.getAutoCompleting() && !deps.getPrediction() &&
        !(deps.getPowerTen() && deps.getPowerTen().active()) &&
        !(deps.getPowerTen() && (deps.getPowerTen().awaitingPresentation() || deps.getPowerTen().reviewPending())) &&
        !deps.getPatternEntry() && movesRemain();
    }

    /* Is there a move still to play? In strategic/Power play the
     * remaining VALUE on the operation's own side decides (the
     * declared deps.remainingOf parameter); in guided play the
     * move list position decides. Verbatim pre-extraction body
     * with the state-shape field parameterized. */
    function movesRemain() {
      if (!deps.getSolution()) return false;
      if (deps.getStrategicMode() || deps.getPowerTen() && deps.getPowerTen().active()) {
        var st = deps.getSolution().states[deps.getStepIndex()];
        return !!st && deps.remainingOf(st) > 0;
      }
      return deps.getStepIndex() < deps.getSolution().moves.length;
    }

    /* Paint the route labels from current state. The I know! button
     * is the one answer control; the "?" beside it is a plain
     * placeholder in every state, so there is exactly one target
     * for the keypad. */
    function updateSolveRoutes(predictOk) {
      var showKnow = deps.predictRouteShown();
      var showStep = deps.stepRouteShown();
      var iKnowBtn = deps.getIKnowBtn();
      if (iKnowBtn) {
        iKnowBtn.hidden = !showKnow;
        iKnowBtn.disabled = !predictOk;
        iKnowBtn.setAttribute('aria-label', 'I know! Enter your answer');
      }
      var routeStepEl = deps.getRouteStepEl();
      if (routeStepEl) {
        routeStepEl.hidden = !showStep;
        routeStepEl.classList.toggle('route-muted',
          deps.getAnimating() || !deps.getClipsReady() || deps.getKeypadOpen());
      }
      var routeOrEl = deps.getRouteOrEl();
      if (routeOrEl) routeOrEl.hidden = !showKnow;
    }

    /* Play the remaining moves, one after another, each with its usual
     * counting — but with straight, quick flights instead of button
     * loops. The final move ends in the ordinary celebration, scaled
     * by the remembered prediction. A short beat first, so the guess
     * celebration is actually seen before the moving starts.
     * In strategic mode each auto move plays TOP (selectMoves → topMove
     * each step) through the same auto flags — demo is repeat-TOP. */
    async function autoCompleteRemaining() {
      deps.setAutoCompleting(true);
      deps.setSilentAuto(true); // v2: no spoken counting while the moves check the guess
      deps.setFastSettle(true); // v2: survivors settle quickly between the fast flights
      deps.updateChoiceState();
      try {
        // The celebration has already been seen — only a short beat
        // before the checking starts, so the finish feels exciting.
        await deps.sleep(deps.reducedMotion() ? 80 : 150);
        while (deps.getSolution() && movesRemain() && !deps.getSolved()) {
          await deps.onChoice(null, { auto: true });
        }
      } finally {
        deps.setSilentAuto(false);
        deps.setFastSettle(false);
        deps.setAutoCompleting(false);
        deps.updateChoiceState();
      }
    }

    return {
      movesRemain: movesRemain,
      ordinarySolving: ordinarySolving,
      updateSolveRoutes: updateSolveRoutes,
      autoCompleteRemaining: autoCompleteRemaining
    };
  }

  var api = { create: createQuestSolveRoutes };
  root.QuestSolveRoutes = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
