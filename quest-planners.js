/* Quest Planners — the shared journey/planning/routing core of
 * the two Solve quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24
 * (twin-controller unification slice 11, planners/routes/
 * presentation residue).
 *
 * What lives here, single-source: the parent-config reads
 * (parentConfig, guidedEnabled), the banner/forward routing
 * (disableBannerButtons, forwardToOperation,
 * forwardToLandingOrGames, forwardToGames), the
 * planned-exercise starters
 * (startPlannedChoice, startPlannedOrdinary, startRequired),
 * the journey entry itself (showJourney, 74 lines — the
 * largest mirrored body in either controller), the Solve
 * planner's guided-directive consumer
 * (consumePlannerDirective) and the choice refresh
 * (refreshChoices). These functions were
 * byte-identical in both controllers.
 *
 * One journey across both operations: the scheduler (in
 * quest-progression.js, via power-of-ten.js) decides the next
 * ordinary operation; the hosting page draws its own operation
 * and commits-then-forwards the other. The page's own
 * operation is the ONE declared parameter (deps.pageOperation,
 * 'addition' / 'cancellation' — the same shape as
 * quest-storage.js's prefix in slice 4); it is never inferred
 * from anything else. The forward target is recorded as
 * window.__questForward (the __gateForward convention) because
 * jsdom cannot navigate; the URL carries only the theme —
 * never a/b, the committed exercise in the shared session is
 * the exact problem to resume.
 *
 * State: powerTen / animating / solved / theme / inverse and
 * the banner/cheer DOM slots stay controller slots, reached
 * through deps getters over the hosting controller's own var
 * slots — direct slot reads in the same call order and on the
 * same synchronous paths as the mirrored bodies, so no call
 * timing changes by construction (in particular
 * disableBannerButtons still disables the banner
 * synchronously inside the forward calls, double-tap safe as
 * before). strategicOffers is written only through its set
 * accessor (buildChoices in the controllers reads the same
 * slot directly). The hosting controller's QuestAttempt
 * functions (continuationProblem, enabledQuestOperations) and
 * WinSequence functions (presentCommitted, presentRequired)
 * are stable values; newProblem / computeOffers /
 * buildChoices — declared twin differences in the
 * controllers — and enterPatternView / openContinuation
 * (quest-pattern-entry.js, slice 11) arrive apply-wrapped.
 *
 * Behaviour is the verbatim pre-extraction behaviour: same
 * commit-then-forward discipline, same honouring of
 * outstanding work before settings, same forward targets.
 * PR 2 (the Solve Stage): every local newProblem call here
 * names its spec source in opts.stageSource ('required',
 * 'planned-choice', 'planned-ordinary')
 * — the controllers' newProblem is a spec producer over
 * quest-stage.js, so these starters ARE the Stage's spec
 * sources; a cross-operation obligation still commits
 * exactly and forwards without painting here, and deals
 * as 'required' on the destination page. showJourney
 * deals NOTHING at entry: a continuation or presentation
 * entry commits no exercise — the boot's entry spec
 * (quest-stage.js's settleEntry) releases the gate with
 * the surface standing over the undealt board, and the
 * banner's Next deals the incoming exercise as the first
 * exercise painted (Matt's transition ruling, 2026-12-30,
 * converting away M1's 'journey-review' entry board,
 * whose source name is retired with it). A
 * change here lands in both quests at once; the twin-parity
 * registry declares these functions shared (hash-pinned in
 * quest-planners.js) and its suite fails if a controller
 * re-introduces a private copy of any of them.
 */
(function (root) {
  'use strict';

  function createQuestPlanners(deps) {
    function parentConfig() {
      if (!window.QuestProfiles) return null;
      return window.QuestProfiles.loadConfig(location.pathname).config;
    }

    function guidedEnabled() {
      var config = parentConfig();
      return !!config && !config.needsResolution && config.modes.guided;
    }

    function disableBannerButtons() {
      [deps.getNewMysteryBtn(), deps.getSuperMysteryBtn(), deps.getNormalMysteryBtn(),
       document.querySelector('#regroup-mystery')].forEach(function (b) {
        if (b) b.disabled = true;
      });
    }

    function forwardToOperation(op) {
      disableBannerButtons();
      /* No theme rides the forward (theme-consistency
       * redesign): the destination's resolver reads the parent
       * configuration, which is this journey's world too. */
      window.__questForward = op + '-quest.html' +
        (deps.getInverse() && deps.getInverse().preview ? '?inverse=continue' : '');
      try { location.replace(window.__questForward); } catch (e) {}
      return true;
    }

    function forwardToLandingOrGames() {
      var config = parentConfig();
      var target = config && config.needsResolution ? 'index.html' : 'games.html';
      disableBannerButtons();
      window.__questForward = target;
      try { location.replace(target); } catch (e) {}
      return true;
    }

    /* The inverse preview's exit: stage 2's New/Next leaves the
     * preview for the games page. Until 2026-12-28 this was a raw
     * location.replace('games.html') hand-mirrored inside both
     * controllers' initQuest — the one programmatic exit that
     * bypassed this door (Solve exit-door inventory). It gains
     * the door's banner disabling and the __questForward marker.
     * The marker is a same-window stand-down signal only (the
     * startup guard, adult-nav's overlay suppression and the
     * presentation gate read it on THIS page); games.html never
     * reads it, and forwardToLandingOrGames already records the
     * same 'games.html' value for the same destination. */
    function forwardToGames() {
      disableBannerButtons();
      window.__questForward = 'games.html';
      try { location.replace(window.__questForward); } catch (e) {}
      return true;
    }

    /* A planned stamp choice in the other operation: disable the
     * banner synchronously (double-tap safe), commit the exact
     * choice as the active exercise, then forward. The destination
     * page resumes it verbatim — stamp, mode and numbers. */
    function startPlannedChoice(choice) {
      if (choice.operation === deps.pageOperation()) {
        return !deps.getAnimating() && deps.getSolved() &&
          deps.newProblem(choice.a, choice.b, { choice: choice, stageSource: 'planned-choice' });
      }
      if (deps.getAnimating() || !deps.getSolved() || !deps.getPowerTen()) return false;
      disableBannerButtons();
      var committed = deps.getPowerTen().commitChoice(choice);
      if (!committed) return false;
      return forwardToOperation(choice.operation);
    }

    /* A planned non-pattern ordinary problem (gentle /
     * entry / Super fallback): draw it here, or
     * commit it as the active ordinary exercise and forward. */
    function startPlannedOrdinary(planned, opts) {
      opts = opts || {};
      if (!planned) return false;
      if (planned.operation === deps.pageOperation()) {
        return deps.newProblem(planned.a, planned.b,
          Object.assign({}, opts, { mode: planned.mode,
            stageSource: opts.stageSource || 'planned-ordinary' }));
      }
      if (!deps.getPowerTen()) return false;
      disableBannerButtons();
      var committed = deps.getPowerTen().authorizeExact({
        kind: 'ordinary', operation: planned.operation,
        a: planned.a, b: planned.b, range: planned.range,
        mode: planned.mode, replace: !!opts.replace });
      if (!committed) return false;
      return forwardToOperation(planned.operation);
    }

    function startRequired() {
      if (!deps.getPowerTen()) return false;
      var journey = deps.getPowerTen().journey();
      if (deps.getPowerTen().awaitingPresentation()) {
        /* A presentation owed in the other operation forwards
         * without settling it — the destination presents it. */
        var pres = journey.presentation;
        if (pres && pres.operation && pres.operation !== deps.pageOperation()) {
          return forwardToOperation(pres.operation);
        }
        return false;
      }
      var problem = deps.continuationProblem();
      if (!problem) return false;
      var kind = journey.active ? journey.active.kind
        : journey.obligation ? journey.obligation.kind : 'reserved';
      if (problem.operation !== deps.pageOperation()) {
        /* Commit the exact required exercise first (active resume /
         * Power or transfer obligation / reservation), then forward
         * — never a resume link, never a redraw. */
        disableBannerButtons();
        var committed = deps.getPowerTen().authorizeExact({
          kind: kind, operation: problem.operation,
          a: problem.a, b: problem.b, range: problem.range,
          mode: problem.mode, resume: !!journey.active });
        if (!committed) return false;
        return forwardToOperation(problem.operation);
      }
      return deps.newProblem(problem.a, problem.b, { powerChallenge: kind === 'power',
        powerFollowUp: kind === 'transfer', reserved: kind === 'reserved',
        resume: !!journey.active, mode: problem.mode, stageSource: 'required' });
    }

    function showJourney() {
      if (!deps.getPowerTen()) return false;
      var journey = deps.getPowerTen().journey();
      var problem = deps.continuationProblem();
      var operation = journey.presentation ? journey.presentation.operation : problem && problem.operation;
      if (operation && operation !== deps.pageOperation()) {
        /* Outstanding work in the other operation auto-forwards —
         * presentation without settling, anything else committed
         * exactly first (startRequired). */
        if (journey.presentation) return forwardToOperation(operation);
        return startRequired();
      }
      if (journey.presentation) {
        var presentation = journey.presentation;
        if (presentation.type === 'arithmetic') {
          deps.presentCommitted(presentation.win, false);
        } else {
          // A replayed repair milestone is a pattern activity, not a
          // fresh arithmetic result to review. No board is dealt
          // under it (Matt's transition ruling, 2026-12-30): the
          // boot's entry commit releases the gate over the undealt
          // board, and the pattern view presents over that.
          deps.enterPatternView();
          /* No visible "You discovered/completed the pattern!"
           * headline either: the replayed celebration stage itself
           * carries the milestone, nonverbally. */
          deps.openContinuation('');
          deps.presentRequired({ id: presentation.id, kind: 'ordinary', theme: deps.getTheme(),
            achievement: presentation.achievement, priority: true,
            ready: deps.getPowerTen().presentWin(presentation.replay, null) });
        }
        return true;
      }
      if (journey.active) {
        /* A legacy committed exercise whose mode is null resumes
         * exactly as normal; committed Super is honoured by the
         * existing authorization/resume path. No entry choice. */
        return startRequired();
      }
      if (problem) {
        /* One post-win screen (2027-01-02): a landing whose
         * leaving screen already carried the pattern pick —
         * the player confirmed there, and this page's
         * committed problem is that confirmation's exercise —
         * deals it at once instead of standing the banner for
         * a second confirmation. A plain return to a page
         * with work in progress (no picked landing) keeps
         * the banner exactly as before: the cut is the
         * forward case only, told apart by the plan's
         * picked-exit mark (deps.pickedArrival). */
        if (deps.pickedArrival && deps.pickedArrival()) {
          return startRequired();
        }
        /* No entry board (Matt's transition ruling, 2026-12-30,
         * converting M1): the continuation banner stands over the
         * undealt board — the boot's entry commit releases the
         * gate — and the banner's Next deals the incoming exercise
         * as the first exercise this page paints. Painting the
         * last completed exercise here, however it was labelled,
         * put a finished problem in front of the child as if it
         * were the next one. */
        deps.openContinuation(journey.obligation && journey.obligation.kind === 'power'
          ? 'Power Mystery time!' : 'Your next mystery is ready.');
        if (deps.getPowerTen().powerEntry()) {
          // On navigation/resume no additional review tap is owed. A
          // genuine reservation choice gets the existing pattern-only view.
          if (deps.getPowerTen().plannedChoices()) {
            deps.enterPatternView();
            var cheerEl = deps.getCheerEl();
            cheerEl.hidden = true;
            cheerEl.textContent = '';
          }
        } else if (!deps.getPowerTen().transferEntry()) deps.getPowerTen().continuationEntry();
        return true;
      }
      /* Nothing outstanding: unresolved legacy choices go back to
       * the landing page for explicit parent resolution; guided
       * challenges off goes to the game list; a disabled page
       * operation or persisted next operation forwards before the
       * entry shows. Outstanding work above is always
       * honoured first, even if settings changed after commitment. */
      if (!guidedEnabled()) return forwardToLandingOrGames();
      var enabled = deps.enabledQuestOperations();
      deps.getPowerTen().retargetNextOperation(enabled);
      if (enabled.indexOf(deps.pageOperation()) === -1) {
        return forwardToOperation(enabled[0]);
      }
      var nextOp = deps.getPowerTen().nextOperation();
      if (nextOp && nextOp !== deps.pageOperation()) {
        return forwardToOperation(nextOp);
      }
      return false;
    }

    /* The Solve planner's guided directive, consumed at the
     * Next boundary: the standing deal names a Power lesson
     * or an Inverse pair's first half — raise it through the
     * journey's own machinery (powerTen.requestGuided). A
     * planned lesson starts now through startRequired (which
     * forwards when it belongs to the other operation); a
     * pair request changes nothing on screen — the pair fires
     * at the next completion's scheduling. A deal the journey
     * cannot raise consumes nothing: the boundary proceeds
     * as an ordinary Next and the served report corrects the
     * planner's ledger. Returns true when consumed. */
    function consumePlannerDirective() {
      var SS = window.SolveSession;
      if (!SS || !SS.currentDeal) return false;
      var deal = SS.currentDeal();
      if (!deal || deal.subject !== 'numbers') return false;
      if (deal.kind !== 'lesson' && deal.kind !== 'pair-1') return false;
      var powerTen = deps.getPowerTen();
      if (!powerTen || !powerTen.requestGuided) return false;
      var raised = powerTen.requestGuided(
        deal.kind === 'lesson' ? 'power' : 'inverse', deal.operation);
      if (!raised) return false;
      if (deal.kind === 'pair-1') return false;
      return startRequired();
    }

    /* The current offered moves, derived from the current state — the
     * single source for the choice buttons. Empty in guided mode. */
    function refreshChoices() {
      deps.setStrategicOffers(deps.computeOffers());
      deps.buildChoices();
    }

    return {
      parentConfig: parentConfig,
      guidedEnabled: guidedEnabled,
      disableBannerButtons: disableBannerButtons,
      forwardToOperation: forwardToOperation,
      forwardToLandingOrGames: forwardToLandingOrGames,
      forwardToGames: forwardToGames,
      startPlannedChoice: startPlannedChoice,
      startPlannedOrdinary: startPlannedOrdinary,
      startRequired: startRequired,
      showJourney: showJourney,
      consumePlannerDirective: consumePlannerDirective,
      refreshChoices: refreshChoices
    };
  }

  var api = { create: createQuestPlanners };
  root.QuestPlanners = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
