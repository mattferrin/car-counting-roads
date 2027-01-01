'use strict';
/* Contract scope — solve-planner (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The Solve Planner contract: the unified Solve session’s ONE scheduling policy (the share/deadline table and the deal), the planner’s table, the session’s planner half, and the session plan / picker capability registry the game list and every Solve page load. The promise: eligibility, hard guards, deadline pressure, chains, interest and the deficit ledger behave as the planner proof pins them, for every subject at once.
 *
 * Step 4 (2027-01-01): the remnant registration is now the
 * session family — the planner's own machinery and suites.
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
  name: 'solve-planner',
  dataFiles: [],
  logicFiles: [],
  suites: [
    'solve-planner.test.cjs', 'solve-plan.test.cjs',
    'solve-acceptance.test.cjs', 'solve-handoff.test.cjs',
    'unified-solve.test.cjs', 'solve-subtitle.test.cjs',
  ],
  consumerAreas: ['session', 'word', 'count', 'shapes', 'site'],
  memberFiles: [
    'solve-planner.js', 'solve-planner-table.js', 'solve-plan.js',
    'solve-session.js',
  ],
};
