'use strict';
/* Contract scope — stylesheet-parity (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The stylesheet-parity contract: every selector key in the two quest sheets or their single-source shared sheet is registered once in stylesheet-parity-registry.cjs as shared (hash-pinned in quest-shared.css), declared-difference (both sides hash-pinned) or quest-only.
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
  name: 'stylesheet-parity',
  dataFiles: ['stylesheet-parity-registry.cjs'],
  logicFiles: ['stylesheet-parity.test.cjs'],
  suites: ['stylesheet-parity.test.cjs'],
  consumerAreas: ['addition', 'cancellation'],
  memberFiles: [
    'addition-quest.css', 'cancellation-quest.css', 'quest-shared.css',
  ],
};
