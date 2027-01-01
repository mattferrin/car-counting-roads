'use strict';
/* Contract scope — solve-submit (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The universal submit contract: the ONE ledger behind the universal submit rule (per-exercise wrong-submit exclusion only — hearing never ends), consumed by Count Solve’s pad and decoding, Word Solve’s decoding and Shape Solve.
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
  name: 'solve-submit',
  dataFiles: [],
  logicFiles: [],
  suites: ['count-submit-exclusion.test.cjs'],
  consumerAreas: ['word', 'count', 'shapes'],
  memberFiles: ['solve-submit-ledger.js'],
};
