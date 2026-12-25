/* Quest Pattern Entry — the shared pattern-entry / continuation
 * presentation of the two Solve quests, extracted from the
 * twin controllers (addition-quest.js / cancellation-quest.js)
 * on 2026-12-24 (twin-controller unification slice 11,
 * planners/routes/presentation residue).
 *
 * What lives here, single-source: entering the pattern view
 * (enterPatternView), showing the pattern entry fork
 * (showPatternEntry) and opening a continuation banner
 * (openContinuation). These functions were byte-identical in
 * both controllers.
 *
 * State: patternEntry and solved stay controller slots —
 * newProblem in the controllers writes patternEntry directly
 * and ordinarySolving (quest-solve-routes.js, slice 11) reads
 * it — so the factory reaches them through set deps accessors
 * over the hosting controller's own var slots: direct slot
 * writes in the same call order and on the same synchronous
 * paths as the mirrored bodies, so no call timing changes by
 * construction. powerTen / profile and the banner DOM slots
 * arrive through plain getters; refreshProfile
 * (quest-boot.js, slice 11) is apply-wrapped and
 * updatePredictionControl (quest-prediction.js) is the same
 * function object the controllers held.
 *
 * Behaviour is the verbatim pre-extraction behaviour, with the
 * 2026-12-25 Pattern Rework amendments: the pattern view still
 * records and celebrates nothing, Super Mystery never shows in
 * pattern entry (it is scheduler-rotated, not a pattern choice),
 * and openContinuation settles the pattern visit on the way out
 * (held redo cleared, deferred prize landed) while still
 * presenting the Power Mystery itself on a Power-pending
 * return. A change here
 * lands in both quests at once; the twin-parity registry
 * declares these functions shared (hash-pinned in
 * quest-pattern-entry.js) and its suite fails if a controller
 * re-introduces a private copy of any of them.
 */
(function (root) {
  'use strict';

  function createQuestPatternEntry(deps) {
    /* Entry/resume pattern opportunity: fresh entry, quest
     * navigation return, difficulty transition into pattern play,
     * or resume after a completed problem. Restores the actionable
     * building interface with genuine stamp choices; records and
     * celebrates nothing. The board underneath is not a problem to
     * preserve in these flows — choosing starts the exact planned
     * first problem. */
    function enterPatternView() {
      deps.setPatternEntry(true);
      if (document.activeElement && document.activeElement.closest &&
          document.activeElement.closest('.eqbar, .route-step, main')) {
        document.activeElement.blur();
      }
      deps.setSolved(true);
      deps.updatePredictionControl();
      document.body.classList.add('pattern-entry');
    }

    function showPatternEntry() {
      deps.refreshProfile();
      if (window.__questForward) return false;
      if (!deps.getPowerTen() || !deps.getPowerTen().entryOpportunity()) return false;
      enterPatternView();
      /* entryOpportunity rendered the pattern area BEFORE the
       * pattern-entry class landed, so the visit read as
       * inactive and the area came up with no palette at all —
       * proposal and Next only (device report, 2026-12-25).
       * Re-render the surface now that the visit is active, so
       * a pattern step with a pick due always shows its
       * palette. */
      if (deps.getPowerTen() && deps.getPowerTen().refreshPatternSurface) {
        deps.getPowerTen().refreshPatternSurface();
      }
      var celebrateBanner = deps.getCelebrateBanner();
      if (celebrateBanner) {
        celebrateBanner.hidden = false;
        celebrateBanner.classList.add('show');
      }
      var cheerEl = deps.getCheerEl();
      cheerEl.hidden = true;
      cheerEl.textContent = '';
      var newMysteryBtn = deps.getNewMysteryBtn();
      newMysteryBtn.hidden = false;
      newMysteryBtn.disabled = false;
      newMysteryBtn.classList.add('show');
      /* Pattern Rework (2026-12-25): Super Mystery is never a
       * pattern-entry choice — it is an ordinary scheduler
       * citizen now — so the Super button never shows on the
       * pattern screen. The only forward choice here is Next. */
      var normalMysteryBtn = deps.getNormalMysteryBtn();
      if (normalMysteryBtn) {
        normalMysteryBtn.hidden = true;
        normalMysteryBtn.disabled = true;
      }
      return true;
    }

    /* Entry/resume with Power pending: Power is non-optional, so
     * returning to the game presents the Power Mystery itself —
     * never an ordinary problem that would let the
     * lesson be deferred by navigation. The frozen pattern and
     * banked collection ride in the banner shelf as usual. */
    function openContinuation(message) {
      /* Leaving the pattern screen settles the visit: a deferred
       * prize count lands (Next-without-pick still counts the
       * win once). The held redo persists into the next exercise
       * (2026-12-25 amendment: Undo/Redo are always available). */
      if (deps.getPowerTen() && deps.getPowerTen().settlePatternVisit) {
        deps.getPowerTen().settlePatternVisit();
      }
      deps.setSolved(true);
      deps.updatePredictionControl();
      var celebrateBanner = deps.getCelebrateBanner();
      celebrateBanner.hidden = false;
      celebrateBanner.classList.add('show');
      var cheerEl = deps.getCheerEl();
      cheerEl.textContent = message;
      cheerEl.hidden = !message;
      var newMysteryBtn = deps.getNewMysteryBtn();
      newMysteryBtn.hidden = false;
      newMysteryBtn.disabled = false;
      newMysteryBtn.classList.add('show');
    }

    return {
      enterPatternView: enterPatternView,
      showPatternEntry: showPatternEntry,
      openContinuation: openContinuation
    };
  }

  var api = { create: createQuestPatternEntry };
  root.QuestPatternEntry = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
