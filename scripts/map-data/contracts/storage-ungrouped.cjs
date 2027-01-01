'use strict';
/* Contract scope — storage-ungrouped (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * One piece of the storage contract (split along the registry’s own group field, Step 2): the ungrouped entries: deploy bookkeeping, the release checker’s records, the seasonal clock and error trap tooling keys, the rotation’s durable per-item progress record, and the remaining single-lifetime keys. Step 2 leak fix (2026-12-31): this piece’s registered sites include scripts/seasonal/error-trap.js and scripts/seasonal/seasonal-clock.js, which no root area claims — the seasonal area is registered here via the scripts/seasonal/ directory rule, so an area-based selection can never silently miss those consumers, and the map lock re-derives this piece’s areas from the registry’s own sites. The piece’s member files are the registry entries’ declared sites and validators, and its consumer areas are derived from those files — both re-derived by the map lock from storage-registry/ungrouped.cjs itself.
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
  name: 'storage-ungrouped',
  dataFiles: ['storage-registry/ungrouped.cjs'],
  logicFiles: ['storage-registry.test.cjs'],
  suites: ['storage-registry.test.cjs'],
  consumerAreas: ['records', 'word', 'count', 'shapes', 'seasonal', 'site'],
  memberFiles: [
    'release-check.js', 'telemetry.js', 'scripts/seasonal/seasonal-clock.js',
    'scripts/seasonal/error-trap.js', 'index.html', 'quest-attempt.js',
    'quest-storage.js', 'rotation-progress.js',
  ],
};
