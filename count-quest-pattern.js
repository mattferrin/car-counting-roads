/* Count Solve — the page's binding to the shared Solve
 * session's Pattern strand.
 *
 * The binding itself is single-source in solve-pattern-host.js
 * (window.SolvePatternHost): this file only names it for this
 * page. Count Solve hosts the same PowerTen instance over the
 * same shared session the Solve and Word Solve pages host, so
 * its pattern step, victory ledger and counter are the shared
 * ones — this page carries no pattern presentation of its own
 * (its former forked strip/palette/Undo-Redo over the pure
 * PatternPlay model was removed 2026-12-29, Matt's device
 * verdict: not unified enough). The counting rotation lives
 * outside the shared session and is never touched by an
 * interlude. */
(function () {
  'use strict';

  window.CountQuestPattern = {
    create: function (deps) { return window.SolvePatternHost.create(deps); }
  };
})();
