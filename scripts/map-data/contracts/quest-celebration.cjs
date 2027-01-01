'use strict';
/* Contract scope — quest-celebration (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The celebration contract: the shared QuestCelebration system, its container sheet and the illustrated fallback — praise before the celebration song on every Solve page, the celebration framed and scrolled to, on the commit contract the Solve pages share.
 *
 * Step 4 (2027-01-01): the remnant registration is now the
 * celebration family, where the shared doors live.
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
  name: 'quest-celebration',
  dataFiles: [],
  logicFiles: [],
  suites: ['celebration-sequence.test.cjs', 'celebration-scroll.test.cjs'],
  consumerAreas: ['celebration', 'word', 'count', 'shapes', 'explore'],
  memberFiles: [
    'quest-celebration.js', 'quest-celebration.css',
    'celebration-fallback.js',
  ],
};
