/* Quest Prediction — the shared prediction/guess UI of the two
 * Solve quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24
 * (twin-controller unification slice 6).
 *
 * What lives here, single-source: the solve-route predicates
 * (predictRouteShown, stepRouteShown, canPredict,
 * updatePredictionControl), the independent-answers capability
 * reader (independentAnswersEnabled), the guess submission path
 * (submitGuess, onWrongGuess, recordGuessObservation,
 * flyGuessIntoEquation — the nested flight that moves with its
 * parent submit path), the attempt replenishment after a
 * successful move (replenishAttemptsAfterSuccessfulMove), and
 * the independent-answer feedback pair (cancelAttemptFeedback,
 * speakAttemptFeedback). These were byte-identical in both
 * controllers.
 *
 * Celebration adjacency (the slice's adversarial fact):
 * celebratePrediction deliberately STAYS in the controllers
 * (mirrored) — this module reaches it only through the
 * apply-wrapped deps.celebratePrediction. Nothing here
 * touches a celebration timer, the WinSequence factory, or
 * the treasure chest: the chest beat is slice 7's module,
 * reached only through the controllers' unchanged
 * celebratePrediction. The deps surface below is reads of
 * live solving state plus the already-shared slice-4/
 * slice-5 helpers, so no celebration timing can be rewired
 * by this extraction; the quest-celebration, quest-prediction
 * and quest-super-mystery suites are the evidence.
 *
 * Slice 12 (declared-differences parameterization, group (i)
 * state-shape): onCorrectGuess now lives here too. Its two
 * bodies differed ONLY by the remaining-value state shape —
 * solution.states[stepIndex][solution.sourceSide] with
 * originalS (addition) vs solution.states[stepIndex].right
 * with originalR (cancellation) — so that shape is the ONE
 * declared parameter pair, deps.remainingOf(state) +
 * deps.getOriginalRemaining(), supplied per controller as
 * exactly those expressions over its live solution and its
 * own original-value slot. The difference is preserved as
 * the parameters, never flattened: each quest still reads
 * its own engine's remaining field. submitGuess now calls
 * the factory's own onCorrectGuess directly.
 *
 * Live state arrives through get/set deps accessors closing
 * over each controller's OWN var slots — one slot per
 * variable, never a copy — exactly as in slices 3-5. The
 * PredictionEngine (deps.prediction) and the hosting
 * controller's QuestAttempt instance (deps.attempt, slice 5)
 * are stable per page and passed as values; controller
 * functions (parentConfig, refreshProfile, ordinarySolving,
 * movesRemain, updateSolveRoutes, renderKeypad, onCorrectGuess,
 * ensureFocalVisible) arrive apply-wrapped in the WinSequence
 * pattern; the QuestDom/QuestAudio aliases (el, reducedMotion,
 * setCaption, playFragment, stopSpeech) are the same function
 * objects the controllers held. attemptAudioToken — read and
 * written ONLY by the two feedback functions below — is
 * factory instance state now, one instance per quest page,
 * like resizeFrame in slice 3. digitSpans arrives
 * apply-wrapped because the controller's var for it is
 * assigned after this factory is created; the wrapper reads
 * the var at call time.
 *
 * Behaviour is the verbatim pre-extraction behaviour: same
 * route predicates, same wrong-guess clearing and feedback,
 * same flight arc and timing. EXCLUSION honoured: no
 * closeSongWindows call site is touched by this slice — the
 * keypad-open path that closes song windows stays in the
 * controllers exactly as it was. A change here lands in both
 * quests at once; the twin-parity registry declares these
 * functions shared (hash-pinned in quest-prediction.js) and
 * its suite fails if a controller re-introduces a private
 * copy of any of them.
 */
(function (root) {
  'use strict';

  function createQuestPrediction(deps) {
    var P = deps.prediction;
    var ensureAttemptState = deps.attempt.ensureAttemptState;
    var persistAttemptState = deps.attempt.persistAttemptState;
    var renderAttemptState = deps.attempt.renderAttemptState;
    var syncAttemptValue = deps.attempt.syncAttemptValue;
    var attemptAwaitingMove = deps.attempt.attemptAwaitingMove;
    var attemptAudioToken = 0;  // stale feedback clips never highlight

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
    function predictRouteShown() {
      deps.refreshProfile();
      /* Exhausted and awaiting a successful move: I know! is
       * removed entirely, exactly as in guided-only play — the
       * step route remains. It returns, replenished, only when
       * a mathematical move succeeds. */
      return deps.ordinarySolving() && deps.getProfile().mentalAnswer && !deps.getPrediction() &&
        !attemptAwaitingMove();
    }
    function stepRouteShown() {
      return deps.ordinarySolving();
    }
    function canPredict() {
      deps.refreshProfile();
      /* Mental-answer entry is a profile capability: when it is off
       * (Aliya) there is no guess to make — the "?" stays a plain
       * answer placeholder, the keypad never opens, and no prediction
       * reward path can trigger. Exhausted-awaiting-move also
       * removes the route: no reopening the exhausted dialog. */
      var powerTen = deps.getPowerTen();
      return !(powerTen && powerTen.active()) && deps.getProfile().mentalAnswer && !!deps.getSolution() && !deps.getSolved() && !deps.getAnimating() && deps.getClipsReady() && !deps.getKeypadOpen() &&
        !deps.getAutoCompleting() && !deps.getPrediction() && !deps.getEvaluatingGuess() &&
        !attemptAwaitingMove() &&
        deps.movesRemain();
    }
    function updatePredictionControl() {
      /* The "?" always renders the simple way: a plain placeholder,
       * never a control. I know! is the one answer-entry button. */
      deps.updateSolveRoutes(canPredict());
    }
    function independentAnswersEnabled() {
      var config = deps.parentConfig();
      return !!config && window.QuestProfiles.effectiveIndependentAnswers(config, deps.getProfileName());
    }

    /* Independent-answer feedback: exact recorded phrases in the
     * canonical boy/girl pair (one voice per exercise), played
     * through the shared transport with no substitute voice. The
     * whole visible phrase highlights only while its clip actually
     * plays (onStart -> promise resolution); muted, unavailable or
     * failed audio leaves the visual feedback fully meaningful and
     * never blocks editing or resubmission. Cancellation (Back,
     * close, move, correct, mute, navigation, new exercise) rides
     * stopSpeech(), which calls cancelAttemptFeedback below. */
    function cancelAttemptFeedback() {
      attemptAudioToken++;
      var attemptView = deps.getAttemptView();
      if (attemptView) attemptView.setHighlight(false);
    }
    function speakAttemptFeedback(feedback) {
      var attemptState = deps.getAttemptState();
      if (!feedback || !attemptState || !deps.isSoundOn() || document.hidden) return;
      var token = ++attemptAudioToken;
      var exercise = deps.getExercise();
      var exerciseId = exercise && exercise.id;
      var voice = attemptState.voice;
      deps.playFragment({
        kind: voice, countSide: voice === 'boy' ? 'left' : 'right',
        detuneCents: 0, pan: voice === 'boy' ? -0.4 : 0.4, gain: 1,
        noSpeechFallback: true,
        onStart: function () {
          var attemptView = deps.getAttemptView();
          var liveExercise = deps.getExercise();
          if (token === attemptAudioToken && deps.getKeypadOpen() && attemptView &&
              (!exerciseId || (liveExercise && liveExercise.id === exerciseId))) {
            attemptView.setHighlight(true);
          }
        }
      }, feedback.clip, deps.getSpeechToken()).then(function () {
        var attemptView = deps.getAttemptView();
        if (token === attemptAudioToken && attemptView) {
          attemptView.setHighlight(false);
        }
      });
    }

    /* A successful mathematical move (accepted, landed, phase
     * settled ready) replenishes an exhausted-awaiting exercise:
     * three coloured treasures of the same type and I know!
     * returns usable. Blocked taps never reach here, auto/Power
     * moves never call it, and a solving move leaves victory to
     * proceed with no I know!. */
    function replenishAttemptsAfterSuccessfulMove() {
      if (!deps.getAttemptState() || deps.getSolved()) return;
      if (P.replenishAttemptsAfterMove(deps.getAttemptState())) {
        deps.setKeypadValue('');
        persistAttemptState();
        renderAttemptState();
        updatePredictionControl();
      }
    }

    function submitGuess() {
      deps.setLastCounting(null); // a guess interrupts the counting sequence
      if (deps.getEvaluatingGuess() || deps.getConvergingGuess() || !deps.getKeypadOpen()) return;
      ensureAttemptState();
      if (P.attemptsRemaining(deps.getAttemptState()) <= 0) return;
      var guess = P.parseGuess(deps.getKeypadValue());
      if (guess == null) return; // empty/non-guess never consumes a try
      if (P.isCorrect(guess, deps.getSolution().answer)) onCorrectGuess(guess);
      else onWrongGuess(guess);
    }

    /* First genuine submission at the untouched problem is the
     * Power observation (record() itself is once-only); duplicate
     * activations and later tries never re-record. */
    function recordGuessObservation(correct) {
      var powerTen = deps.getPowerTen();
      var pair = deps.getPair();
      var inverse = deps.getInverse();
      var solution = deps.getSolution();
      if (powerTen && !deps.getSuperMode() && deps.getStepIndex() === 0 && !(pair && inverse.preview)) {
        powerTen.record(solution.a, solution.b, correct);
      }
    }

    /* The typed number flies from the keypad into the equation — the
     * same arc the answer flies at the normal celebration — and only
     * then does the equation show it. */
    async function flyGuessIntoEquation(value, fromRect, fromScrollY) {
      var eqQ = deps.getEqQ();
      var keypadEquation = deps.getKeypadEquation();
      await deps.ensureFocalVisible([eqQ]);
      /* The start rect is captured by the caller BEFORE the modal
       * closes: once hidden, the keypad equation's rect is all
       * zeroes and the number would fly from the page corner.
       * Re-express it in current viewport coordinates in case
       * ensureFocalVisible scrolled meanwhile. */
      var from = fromRect ? {
        left: fromRect.left, width: fromRect.width, height: fromRect.height,
        top: fromRect.top + (fromScrollY || 0) - window.scrollY
      } : (keypadEquation ? keypadEquation.getBoundingClientRect()
                          : { left: 0, top: 0, width: 0, height: 0 });
      var to = eqQ.getBoundingClientRect();
      var flyer = deps.el('div', 'guess-flyer');
      flyer.innerHTML = deps.digitSpans(value);
      flyer.style.left = (from.left + window.scrollX) + 'px';
      flyer.style.top = (from.top + window.scrollY) + 'px';
      document.body.appendChild(flyer);
      var dx = to.left + to.width / 2 - (from.left + from.width / 2);
      var dy = to.top + to.height / 2 - (from.top + from.height / 2);
      var dur = deps.reducedMotion() ? 120 : 350;
      var anim = flyer.animate([
        { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
        { transform: 'translate(' + dx * 0.5 + 'px,' + (dy * 0.5 - 80) + 'px) scale(1.45)', opacity: 1, offset: 0.6 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1)', opacity: 1 }
      ], { duration: dur, easing: 'ease-in-out', fill: 'forwards' });
      await (window.RoadTransit && RoadTransit.boundedFinished
        ? RoadTransit.boundedFinished(anim, dur + 350)
        : anim.finished.catch(function () {}));
      flyer.remove();
      eqQ.innerHTML = deps.digitSpans(value);
      eqQ.classList.add('predicted');
      updatePredictionControl();
    }

    /* A correct guess: celebrate in the dialog, fly the answer
     * into the equation, then let the moves check the guess.
     * Verbatim pre-extraction body with the remaining-value
     * state shape as the declared deps.remainingOf /
     * deps.getOriginalRemaining parameters (slice 12). */
    async function onCorrectGuess(value) {
      if (deps.getEvaluatingGuess()) return;
      deps.setEvaluatingGuess(true);
      deps.setConvergingGuess(true);
      /* The confirm's presence follows submittability
       * (quest-keypad.js): it leaves as the convergence
       * beat starts, not when the dialog closes. */
      deps.renderKeypad();
      /* A correct guess IS the submission (Matt,
       * 2026-12-31, the Super Mystery report): the pattern
       * slot settles at this beat, so the strip's Undo/Redo
       * return leaves now — not at the win presentation
       * after the chest beat, the answer flight and the
       * auto-demo, through all of which it stood visible
       * but unusable while the celebration took over. */
      var powerTen = deps.getPowerTen();
      if (powerTen && powerTen.settlePatternSlot) {
        powerTen.settlePatternSlot();
      }
      recordGuessObservation(true);
      var winningProblem = deps.getSolution();
      var totalMoves = deps.getSolution().moves.length;
      var remaining, proportion;
      if (deps.getStrategicMode()) {
        // Value remaining, not moves remaining: the number of moves
        // left is unknowable on a branching path, but
        // S_current / S_original is well-defined at every state.
        var current = deps.remainingOf(deps.getSolution().states[deps.getStepIndex()]);
        proportion = deps.getOriginalRemaining() > 0 ? current / deps.getOriginalRemaining() : 1;
        remaining = current;
        deps.setPrediction({ answer: value, proportion: proportion, stepsRemaining: remaining, totalMoves: totalMoves, super: deps.getSuperHidden(), valueBased: true });
      } else {
        remaining = P.stepsRemaining(totalMoves, deps.getStepIndex());
        proportion = P.remainingProportion(totalMoves, deps.getStepIndex());
        deps.setPrediction({ answer: value, proportion: proportion, stepsRemaining: remaining, totalMoves: totalMoves, super: deps.getSuperHidden(), valueBased: false });
      }
      /* Immediate celebration, in the dialog: remaining coloured
       * treasures pulse and converge onto the correct answer while
       * the existing cheer sounds once. Dimmed treasures stay put.
       * Then the established sequence takes over unchanged — answer
       * flight, auto-verification, victory, reward 1 at its verified
       * origin — so the payoff reads as one experience. */
      deps.stopSpeech();
      if (deps.getKeypadFeedback()) deps.getKeypadFeedback().innerHTML = '';
      if (!deps.getSuperHidden()) deps.bigCheerSound(proportion);
      renderAttemptState();
      if (deps.getKeypadFeedback()) deps.getKeypadFeedback().innerHTML = '';
      var answerEl = deps.getKeypadEquation()
        ? deps.getKeypadEquation().querySelector('.q') : null;
      try {
        if (deps.getAttemptView()) await deps.getAttemptView().converge(answerEl);
      } finally {
        deps.setConvergingGuess(false);
      }
      if (deps.getSolution() !== winningProblem) {
        deps.setEvaluatingGuess(false);
        return;
      }
      deps.celebratePrediction(proportion, remaining, deps.getSuperHidden());
      // Capture the flight's start position while the keypad is
      // still visible, start the flight, then close the modal.
      var flightFrom = deps.getKeypadEquation() ? deps.getKeypadEquation().getBoundingClientRect() : null;
      var flight = flyGuessIntoEquation(value, flightFrom, window.scrollY);
      deps.closeKeypad();
      if (deps.getSuperHidden()) {
        // The guess was right without ever seeing them: the objects
        // appear NOW, so the child watches the maths check the guess
        // with the real objects in view. superMode stays on so the
        // final celebration is the super one.
        deps.setSuperHidden(false);
        deps.updateSuperUI();
      }
      try {
        await flight;
        if (deps.getSolution() !== winningProblem) return;
        if (deps.getPrediction() && deps.getPrediction().super) {
          // The chest gets its own beat: the auto-demo waits until the
          // lid is open, the second burst has flown and the treasure has
          // spilled — about two seconds — so the reward is watched on
          // its own instead of competing with moving cars. Ordinary
          // guesses keep the old fast handover.
          await deps.sleep(deps.reducedMotion() ? 150 : 2000);
        }
        if (deps.getSolution() === winningProblem) await deps.autoCompleteRemaining();
      } finally {
        if (deps.getSolution() === winningProblem) deps.setEvaluatingGuess(false);
      }
    }

    function onWrongGuess(value) {
      ensureAttemptState();
      var result = P.recordWrongAttempt(deps.getAttemptState(), value);
      if (!result.consumed) return; // duplicate activation: no try spent
      recordGuessObservation(false);
      /* The entered answer clears at once on every incorrect
       * submission (Matt's device verdict): equation back to ?,
       * OK disabled until new digits, and the cleared entry is
       * what persists, so a submitted wrong answer never
       * reappears on reopen. The keypad stays for the first two
       * incorrect submissions. After the third, renderAttemptState
       * hides the keypad (never disabled keys), keeps the dimmed
       * treasures and phrase over ?, and emphasises Back — the
       * child decides when to leave, and supported moves then
       * complete the exercise. Ordinary and Super share this
       * exactly; Super Back is Peek/reveal. */
      deps.setKeypadValue('');
      syncAttemptValue();
      deps.renderKeypad();
      deps.setCaption([{ cls: 'note', text: result.feedback.phrase }]);
      deps.stopSpeech();
      speakAttemptFeedback(result.feedback);
      updatePredictionControl();
    }

    return {
      canPredict: canPredict,
      independentAnswersEnabled: independentAnswersEnabled,
      predictRouteShown: predictRouteShown,
      stepRouteShown: stepRouteShown,
      updatePredictionControl: updatePredictionControl,
      submitGuess: submitGuess,
      onCorrectGuess: onCorrectGuess,
      onWrongGuess: onWrongGuess,
      recordGuessObservation: recordGuessObservation,
      replenishAttemptsAfterSuccessfulMove: replenishAttemptsAfterSuccessfulMove,
      cancelAttemptFeedback: cancelAttemptFeedback,
      speakAttemptFeedback: speakAttemptFeedback,
      flyGuessIntoEquation: flyGuessIntoEquation
    };
  }

  var api = { create: createQuestPrediction };
  root.QuestPrediction = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
