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
 * One deliberate behaviour change since (Matt, 2026-12-27, the
 * accepted "Any tap is good." contender): updateSolveRoutes
 * now renders the single action line under the equation box —
 * I know! moved out of the equation into that line, the
 * "or / Tap to move" label became "Any tap is good.", the
 * button is hidden (never merely disabled) whenever it cannot
 * be used, and the invitation retires after the first
 * successful move. The getRouteOrEl dep became getRouteTextEl
 * in the same change.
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
     * keypad open): since the "Any tap is good." contender
     * (Matt, 2026-12-27) BOTH kinds of absence hide the I know!
     * button outright — hide, don't disable — and the action
     * line's fixed height keeps its appearing/retiring from
     * moving anything beneath it. A structurally absent route
     * (guided-only, hidden objects, Power, solved,
     * auto-completing, entry presentations,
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

    /* Paint the action line from current state. The I know! button
     * is the one answer control; the "?" in the equation is a plain
     * placeholder in every state, so there is exactly one target
     * for the keypad. The button and the "Any tap is good."
     * invitation live together in the action line beneath the
     * equation box (the markup owns the placement; this function
     * owns each piece's visibility from the same state the
     * controls themselves use).
     *
     * Hide, don't disable (Matt, 2026-12-27, the accepted
     * "Any tap is good." contender): the button is visible only
     * while it can actually be used — structural eligibility
     * (predictRouteShown) AND the usability verdict (predictOk,
     * i.e. canPredict) must both hold. A temporary lock (move in
     * flight, voices loading, keypad open, a guess being
     * evaluated) therefore hides it outright instead of leaving
     * a faded, disabled-looking invitation on screen; the
     * disabled attribute still tracks the same verdict as a
     * second line of defence, but it is never the visible state.
     * The invitation shows only until the first successful move
     * (stepIndex still 0): once the child has tapped, the line
     * stops telling them they can tap. The row keeps its fixed
     * height while the step route is on offer, so pieces
     * appearing or retiring never move the buttons beneath it. */
    function updateSolveRoutes(predictOk) {
      var showKnow = deps.predictRouteShown() && predictOk;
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
      var routeTextEl = deps.getRouteTextEl();
      if (routeTextEl) {
        routeTextEl.hidden = !(showStep && deps.getStepIndex() === 0);
      }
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
