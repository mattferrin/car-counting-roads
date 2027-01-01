'use strict';
/* Contract scope — road (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The road contract: the counting road’s controls, motion and transit, and the road scene sheet the Solve pages and Explore share — the move landing exactly, the bounded finish, the scene geometry the suites derive from the board’s own placement records.
 *
 * Step 4 (2027-01-01): the remnant registration is now the
 * road family, where the road modules' own suites live.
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
  name: 'road',
  dataFiles: [],
  logicFiles: [],
  suites: ['road-scene.test.cjs'],
  consumerAreas: ['road', 'explore'],
  memberFiles: [
    'road-controls.js', 'road-motion.js', 'road-transit.js', 'road-scene.css',
  ],
};
