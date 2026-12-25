/* Quest Resize — the shared resize/layout plumbing of the two
 * Solve quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24
 * (twin-controller unification slice 3).
 *
 * What lives here, single-source: gridWidths,
 * rememberGridWidths, flushPendingResize, scheduleResize and
 * setPhase. These were byte-identical in both controllers.
 * resizeFrame — touched only by scheduleResize — is factory
 * instance state now, one instance per quest page.
 *
 * Accessor reasoning (the applyResize constraint): applyResize
 * is a declared twin-parity difference and STAYS in each
 * controller; it reads and writes lastGridWidths and
 * pendingResize, reads animating, and calls gridWidths. So the
 * shared functions do NOT move that state into this factory and
 * do NOT receive value snapshots: they reach it through plain
 * get/set accessor pairs (getLastGridWidths/setLastGridWidths,
 * getPendingResize/setPendingResize, isAnimating/setAnimating,
 * getPhase/setPhase, plus read accessors for the two grids and
 * the inverse pair) whose closures in each controller close
 * over the controller's OWN existing var slots. There is
 * exactly one storage slot per variable, shared by the factory
 * functions and the controller: applyResize can keep using its
 * vars directly today, or adopt the same get/set accessors
 * mechanically later, and either way both sides see the same
 * live values — nothing is copied, mirrored or cached. The
 * same reasoning covers the controller's other direct touches
 * (paintStatus reads phase; two recovery paths write
 * animating = false): those stay correct because the storage
 * never moved. updateChoiceState / paintStatus / applyResize
 * themselves arrive as apply-wrapped deps, the WinSequence
 * pattern for hoisted controller functions.
 *
 * Behaviour is the verbatim pre-extraction behaviour: same
 * width-keyed invalidation, same one-frame coalescing, same
 * mid-move deferral to phase settle, same phase/animating
 * bookkeeping and dataset write. A change here lands in both
 * quests at once; the twin-parity registry declares these
 * functions shared (hash-pinned in quest-resize.js) and its
 * suite fails if a controller re-introduces a private copy.
 */
(function (root) {
  'use strict';

  function createQuestResize(deps) {
    var resizeFrame = 0;

    /* Resize invalidation is keyed to the geometry the board actually
     * uses: grid width. A height-only resize (the iOS toolbar
     * collapsing while a child scrolls to read a retained annotation)
     * changes no slot, band or annotation coordinate, so it must not
     * clear teaching state, rebuild both pools, or re-ask a Power
     * question. A real width change is coalesced to one animation
     * frame; if it arrives mid-move it is remembered and applied once
     * when the phase settles, never dropped and never laid out against
     * the move's preview state. Height-sensitive surfaces (Power
     * lesson lines, celebration cue) keep their own handlers. */
    function gridWidths() {
      return [deps.leftGrid() ? deps.leftGrid().clientWidth : 0,
        deps.rightGrid() ? deps.rightGrid().clientWidth : 0];
    }
    function rememberGridWidths() { deps.setLastGridWidths(gridWidths()); }
    function flushPendingResize() {
      if (deps.getPendingResize() && !deps.isAnimating()) deps.applyResize(true);
    }
    function scheduleResize() {
      if (resizeFrame) return;
      var run = function () { resizeFrame = 0; deps.applyResize(false); };
      if (window.requestAnimationFrame) {
        resizeFrame = window.requestAnimationFrame(run);
      } else {
        resizeFrame = setTimeout(run, 0);
      }
    }
    function setPhase(value) {
      var pair = deps.pair();
      if (pair && value === 'complete') pair.complete();
      deps.setPhase(value); deps.setAnimating(value !== 'ready' && value !== 'complete');
      document.body.dataset.phase = deps.getPhase();
      deps.updateChoiceState();
      deps.paintStatus();
      if (!deps.isAnimating()) flushPendingResize();
    }

    return {
      gridWidths: gridWidths,
      rememberGridWidths: rememberGridWidths,
      flushPendingResize: flushPendingResize,
      scheduleResize: scheduleResize,
      setPhase: setPhase
    };
  }

  var api = { create: createQuestResize };
  root.QuestResize = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
