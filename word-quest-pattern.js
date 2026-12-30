/* Word Solve — the page's binding to the shared Solve
 * session's Pattern strand.
 *
 * The binding itself is single-source in solve-pattern-host.js
 * (window.SolvePatternHost): this file only names it for this
 * page. Word Solve hosts the same PowerTen instance over the
 * same shared session the Solve pages host, so its pattern
 * step, victory ledger and counter are the shared ones — no
 * copy of the board, the ledger or the celebration exists
 * here. The word rotation lives outside the shared session
 * and is never touched by an interlude. */
(function () {
  'use strict';

  window.WordQuestPattern = {
    create: function (deps) { return window.SolvePatternHost.create(deps); }
  };
})();
