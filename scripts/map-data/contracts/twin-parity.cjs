'use strict';
/* Contract scope — twin-parity (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The twin-parity contract: the two Solve controllers are hand-mirrored twins; every function in either is registered once in twin-parity-registry.cjs as mirrored, declared-difference (both bodies hash-pinned) or operation-only, and the shared single-source modules are hash-pinned there as `shared` entries.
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
  name: 'twin-parity',
  dataFiles: ['twin-parity-registry.cjs'],
  logicFiles: ['twin-parity.test.cjs'],
  suites: ['twin-parity.test.cjs'],
  consumerAreas: ['addition', 'cancellation'],
  memberFiles: [
    'addition-quest.js', 'cancellation-quest.js', 'quest-dom.js',
    'quest-sounds.js', 'quest-resize.js', 'quest-storage.js',
    'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js',
    'quest-keypad.js', 'quest-counting.js', 'quest-boot.js',
    'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js',
    'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js',
    'quest-song-dance.js', 'win-sequence.js',
  ],
};
