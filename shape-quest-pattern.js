/* Shape Solve — the page's binding to the shared Solve
 * session's Pattern strand.
 *
 * The binding itself is single-source in solve-pattern-host.js
 * (window.SolvePatternHost): this file only names it for this
 * page, exactly as count-quest-pattern.js names it for Count
 * Solve. Shape Solve hosts the same PowerTen instance over
 * the same shared session the Solve, Word Solve and Count
 * Solve pages host, so its pattern step, victory ledger and
 * counter are the shared ones — this page carries no pattern
 * presentation of its own. The shapes rotation lives outside
 * the shared session and is never touched by an interlude. */
(function () {
  'use strict';

  window.ShapeQuestPattern = {
    create: function (deps) { return window.SolvePatternHost.create(deps); }
  };
})();
