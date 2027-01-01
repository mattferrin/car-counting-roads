'use strict';
/* Test-map registration data — the road area: the road scene
 * layer of the twin quests and Explore.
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
 * shared Solve core left by Step 3). The road's controls,
 * motion and transit and its scene sheet, with the suites that
 * pin them: the scene itself, the counting trail that rides
 * it (cross-claimed by the counting area, as before) and the
 * approach–pause–fuse flight geometry.
 */

const AREA = {
    prefixes: [],
    files: [
      'road-controls.js', 'road-motion.js', 'road-transit.js',
      'road-scene.css',
    ],
    suites: [
      'road-scene.test.cjs', 'road-controls.test.cjs',
      'road-motion.test.cjs',
      'road-transit-bounded-finish.test.cjs',
      'number-trail.test.cjs', 'approach-pause-fuse.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
