'use strict';
/* Test-map registration data — the records area: the durable
 * record layer of the quest pages.
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * STEP 4 (2027-01-01): split out of the quest remnant (the
 * shared Solve core left by Step 3). The storage, attempt and
 * progression factories; the durable mirrors and their
 * restore; the landing-gate clear; and the parent
 * configuration as the quest pages consume it — with the
 * suites that pin them: the progression drive, the restore
 * and discard suites, the gate clear, the configuration
 * suites and the storage registry lock. The storage
 * contract's quest-side pieces derive their consumer areas
 * from this family's claims (the map lock re-derives them),
 * and quest-progression.js keeps its power cross-claim, as
 * before.
 */

const AREA = {
    prefixes: [],
    files: [
      'quest-storage.js', 'quest-attempt.js',
      'quest-progression.js',
    ],
    suites: [
      'quest-progression.test.cjs',
      'durable-restore.test.cjs', 'idle-restore.test.cjs',
      'floor-discard.test.cjs', 'floor-absence.test.cjs',
      'gate-clear.test.cjs', 'profiles-quest.test.cjs',
      'parent-config.test.cjs', 'level-picker.test.cjs',
      'storage-registry.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'floor-discard.test.cjs', reason: 'quest silo suite (floor discard/restore: the Power lesson simulated-discard cases, both operations): root until the dedicated quest silo move, with every other quest suite' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
