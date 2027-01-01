'use strict';
/* Contract scope — solve-stage (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The Solve Stage contract: the Solve subject pages’ ONE paint door (the session layer resolves a fully-composed spec, the Stage commits it whole in one task, resume re-presents without re-dealing, and its first commit is the only gate release) plus the per-page Stage wiring of the math twins, Word and Shapes.
 *
 * Step 4 (2027-01-01): the remnant registration is now the
 * session family — the Stage's own machinery and suites; the
 * twin pages' Stage wiring is pinned by the session family's
 * stage suites driving the twin pages, as before.
 *
 * Fields: `dataFiles` are this contract's registry/data files in
 * the tree (a change to one selects `suites` + the suites of
 * `consumerAreas`); `logicFiles` carry the contract's checking
 * LOGIC (a change stays FULL, fail-safe); `suites` pin the
 * contract; `consumerAreas` are the map areas the contract
 * registers; `memberFiles` are the files whose behaviour the
 * contract pins (its registered surface) — a change to a member
 * selects the member's own scope plus this contract's `suites`.
 */

module.exports = {
  name: 'solve-stage',
  dataFiles: [],
  logicFiles: [],
  suites: ['solve-stage.test.cjs', 'solve-stage-math.test.cjs'],
  consumerAreas: ['session', 'word', 'count', 'shapes'],
  memberFiles: [
    'solve-stage.js', 'quest-stage.js', 'word-stage.js', 'shape-stage.js',
  ],
};
