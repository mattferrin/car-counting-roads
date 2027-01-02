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
 * "or / Tap to move" label became "Any tap is good.", and the
 * button is hidden (never merely disabled) whenever it cannot
 * be used. The getRouteOrEl dep became getRouteTextEl
 * in the same change.
 *
 * Move-invitation unification (Matt, 2026-12-27, follow-on to
 * the contender): this factory is the ONE source for the move
 * invitation across Solve and the inverse stages — it owns
 * the reassurance text itself (REASSURANCE_TEXT, painted into
 * the route-text element on every updateSolveRoutes call, so
 * the pages carry no copy of the literal), its show/hide
 * verdict (the text shows exactly while the action line
 * shows), and the next-move announcement text
 * (nextMoveAnnouncement, consumed by the cancellation
 * controller's renderNextMove delegate — the only next-move
 * chip; addition has no such chip). No move-invitation
 * literal or second writer lives in a controller or a page;
 * move-invitation-guard.test.cjs locks that.
 *
 * Instruction vs reassurance (Matt, 2026-12-27 22:53,
 * correcting the contender as first shipped): instruction
 * text tells the child what they CAN do ("Tap to move") and
 * retires once they have tapped; reassurance text states a
 * truth ("Any tap is good.") and remains true for the whole
 * exercise — its audience is the parent watching DURING play.
 * So the reassurance does NOT retire after the first move:
 * it stays in every active-play state where the action line
 * shows, and leaves only with the line itself in non-play
 * states (dialog open, presentation, review, celebration,
 * solved). The retired instruction wording never returns —
 * including on the next-move chip's inverse-pair branch,
 * which now names the pair stage's choice instead.
 * A change here lands in both quests at once; the twin-parity
 * registry declares these functions shared (hash-pinned in
 * quest-solve-routes.js) and its suite fails if a controller
 * re-introduces a private copy of any of them.
 */
(function (root) {
  'use strict';

  /* The one copy of the reassurance text (see the header
   * note): updateSolveRoutes paints it into the route-text
   * element, so neither page's markup carries the literal.
   * Module-level: it and nextMoveAnnouncement below are pure
   * (no deps), so they live outside the factory and every
   * factory instance shares the same function object. */
  var REASSURANCE_TEXT = 'Any tap is good.';

  /* The next-move announcement: the ONE writer of the
   * cancellation page's screen-reader next-move chip text.
   * The chip is a functional label — it names the next move
   * (amount/direction) or the standing choice — never a
   * bare "you can tap" instruction. Its branches, in the
   * delegate's original order:
   *   voices pending  -> the loading status;
   *   solved / no moves left -> the completion line (the
   *     caller supplies the party icon HTML, the one piece
   *     of markup this module does not own);
   *   inverse pair stage -> the pair stage's own choice
   *     label (the inverse board's choices carry the same
   *     words as their aria-label). The pair branch used to
   *     write the retired instruction "Tap to move" — the
   *     last copy of it in shipped code;
   *   strategic -> the standing choice prompt;
   *   guided -> "Next: <amount> from each side", with the
   *     amount supplied by the caller's engine
   *     (describeMove stays the engine's own).
   * Input is a plain state snapshot; the return is
   * { text } or { html } for the delegate to apply. */
  function nextMoveAnnouncement(input) {
    if (input.voicesPending) return { text: 'Getting the voices ready…' };
    if (input.solved || !input.movesRemain) {
      return { html: 'All cancelled! ' + (input.partyHtml || '') };
    }
    if (input.pair) return { text: 'Next: choose how much to cancel!' };
    if (input.strategic) {
      return { text: 'Tap a glowing button — choose how much to cancel!' };
    }
    return {
      html: 'Next: <span class="amt">' + input.nextAmountLabel + '</span> from each side — tap the button!'
    };
  }

  /* The move Undo (Matt, 2027-01-02, play-found: a move
   * applied with no way back). The rule: a tap that changed
   * the board can always be taken back while the exercise
   * is in play — a move is a manipulation, not an answer,
   * so it carries its own reverse gear in the action line.
   * The button stands exactly while a played move can be
   * reversed: ordinary solving with at least one move
   * played, and none of the temporary locks (a move in
   * flight, voices loading, the keypad open) — hidden
   * outright under a lock, never merely disabled, like the
   * I know! button. Created once, here, so both Solve
   * pages carry the same button from this one source (the
   * button itself is kept on the line's element); its face
   * is the pattern step's Undo face (the registered
   * .pattern-play-undo pressable) — the app's one Undo
   * face — and the reversal itself is the hosting
   * controller's undoMove dep. */
  function paintRouteUndo(deps, ordinarySolving, routeStepEl) {
    if (!routeStepEl || !deps.undoMove || !deps.iconHtml) return;
    var btn = routeStepEl._routeUndoBtn;
    if (!btn) {
      btn = routeStepEl.ownerDocument.createElement('button');
      btn.type = 'button';
      btn.className = 'pattern-play-undo route-undo';
      btn.dataset.mode = 'undo';
      btn.innerHTML =
        deps.iconHtml('controls/pattern-pickup-mitten',
          'pattern-play-mitten') +
        '<span class="pattern-play-undo-label">Undo</span>';
      btn.setAttribute('aria-label', 'Undo the last move');
      btn.addEventListener('click', function () { deps.undoMove(); });
      routeStepEl._routeUndoBtn = btn;
    }
    /* Shown means IN the document; not shown means OUT
     * of it — never a hidden stand-in. The button wears
     * the pattern step's one Undo face (the
     * pattern-play-undo class), and the pattern step
     * counts that face document-wide: a hidden route
     * button standing during the pattern visit reads as
     * a second pattern Undo (pattern-victories, PR #500's
     * verify). Detaching is also the app's own rule —
     * hide, don't disable, taken at the document level. */
    var show = deps.getStepIndex() > 0 && ordinarySolving() &&
      !deps.getAnimating() && deps.getClipsReady() &&
      !deps.getKeypadOpen();
    if (show) {
      if (!btn.isConnected) routeStepEl.appendChild(btn);
      btn.hidden = false;
    } else if (btn.isConnected) {
      btn.remove();
    }
  }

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
     * (guided-only, hidden objects, Power, solved, auto-
     * completing, entry presentations, exhausted-awaiting-move)
     * shows no invitation at all. */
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
     * The reassurance shows exactly while the action line
     * shows (showStep) and is painted from REASSURANCE_TEXT
     * on every call — a truth, not an instruction, so it does
     * NOT retire after the first move (header note). */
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
        routeTextEl.textContent = REASSURANCE_TEXT;
        routeTextEl.hidden = !showStep;
      }
      paintRouteUndo(deps, ordinarySolving, routeStepEl);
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
      autoCompleteRemaining: autoCompleteRemaining,
      nextMoveAnnouncement: nextMoveAnnouncement, REASSURANCE_TEXT: REASSURANCE_TEXT
    };
  }

  var api = { create: createQuestSolveRoutes };
  root.QuestSolveRoutes = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
