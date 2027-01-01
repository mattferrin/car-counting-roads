'use strict';
/* Test-map registration data — the geometry area: the board
 * geometry, grouping and prediction layer.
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
 * shared Solve core left by Step 3). The geometry and grouping
 * modules, the prediction engine and the quantity annotations,
 * with the suites that pin them — including the prediction
 * suite, whose subject is this layer (the prediction FACTORY,
 * quest-prediction.js, stays in the twins area with the other
 * twin-shared factories it was extracted beside). The quantity
 * annotations suite sits here with its subject; nothing about
 * its runtime is in this step's scope.
 */

const AREA = {
    prefixes: [],
    files: [
      'quest-geometry.js', 'quest-grouping.js', 'grouping.js',
      'prediction-engine.js', 'quantity-annotations.js',
      'quantity-annotations.css',
    ],
    suites: [
      'quest-geometry.test.cjs', 'quest-grouping.test.cjs',
      'quest-prediction.test.cjs', 'grouping.test.cjs',
      'grouping-transitions.test.cjs',
      'prediction-engine.test.cjs',
      'selector-geometry.test.cjs',
      'quantity-annotations.test.cjs',
      'boundary-landings.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
