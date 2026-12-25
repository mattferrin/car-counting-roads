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
 * Behaviour is the verbatim pre-extraction behaviour: the
 * pattern view still records and celebrates nothing, the
 * Super button still shows in pattern entry solely as the
 * fork's decorated chest stamp choice (never as a standalone
 * entry), and openContinuation still presents the Power
 * Mystery itself on a Power-pending return. A change here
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
      var superMysteryBtn = deps.getSuperMysteryBtn();
      if (superMysteryBtn && deps.getProfile().mentalAnswer &&
          superMysteryBtn.dataset.patternStamp) {
        /* Pattern entry only: the button shows solely as the fork's
         * decorated chest stamp choice — never as a standalone
         * Super Mystery entry beside the pattern choices. */
        superMysteryBtn.hidden = false;
        superMysteryBtn.disabled = false;
        superMysteryBtn.classList.add('show');
      }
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
