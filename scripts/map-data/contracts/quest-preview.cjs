'use strict';
/* Contract scope — quest-preview (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The preview contract: the preview scenario catalog’s state links (the VCR-like click-and-go links into exact exercise states, /test/ only) — the shared Quest preview module and its early fragment parser, driven against the real pages by the five preview suites.
 *
 * Step 4 (2027-01-01): the remnant registration is now the
 * preview family — exactly the five driving suites' home.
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
  name: 'quest-preview',
  dataFiles: [],
  logicFiles: [],
  suites: [
    'quest-preview.test.cjs', 'quest-preview-pattern.test.cjs',
    'quest-preview-planner.test.cjs', 'quest-preview-catalog.test.cjs',
    'quest-preview-solved.test.cjs',
  ],
  consumerAreas: ['preview'],
  memberFiles: ['quest-preview.js', 'quest-preview-early.js',
    'quest-preview-solved.js', 'quest-preview-planner.js'],
};
