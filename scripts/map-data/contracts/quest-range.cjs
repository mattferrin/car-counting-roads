'use strict';
/* Contract scope — quest-range (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The range contract: Quest ordinary problems are drawn from the single legal set defined once in quest-range.js (both operands inside the configured inclusive range, the answer never above the range maximum), and the Power of Ten lesson’s ten-crossing pool is enumerated from that same set. Pinned exhaustively by the range property suite (a core suite) and the Power range suite.
 *
 * Step 4 (2027-01-01): the remnant registration is now the
 * four families the range's consumers actually live in —
 * twins (the controllers' shared layer and this module's
 * home), session (the Solve planner), pattern (the strand)
 * and records (the durable progression) — and the site
 * registration is dropped: the site suites that pinned the
 * range contract (the parent configuration suites) are
 * records-family members now, so they still run on every
 * range change. The range-pinning suites the other remnant
 * families once carried (the sound-state family, in audio)
 * are not range consumers — the transport they pin is
 * range-blind — and are no longer selected.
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
  name: 'quest-range',
  dataFiles: [],
  logicFiles: [],
  suites: ['power-range.test.cjs'],
  consumerAreas: ['twins', 'session', 'pattern', 'records', 'word', 'count', 'shapes', 'power', 'explore'],
  memberFiles: ['quest-range.js'],
};
