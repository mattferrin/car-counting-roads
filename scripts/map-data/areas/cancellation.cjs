'use strict';
/* Test-map registration data — the cancellation area.
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 */

const AREA = {
    prefixes: ['cancellation-'],
    files: [],
    suites: [
      'cancellation-board.test.cjs', 'cancellation-flight.test.cjs',
      'cancellation-garage.test.cjs',
      'cancellation-highlight.test.cjs', 'cancellation-layout.test.cjs',
      'cancellation-map.test.cjs', 'cancellation-quest.test.cjs',
      'cancellation-ui.test.cjs', 'stylesheet-parity.test.cjs',
      // Regrouping/bridging are taught across both operations; their
      // suites exercise the cancellation engine as the mirror case.
      'regrouping.test.cjs', 'bridging-moves.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'cancellation-quest.html', reason: 'pin-blocked: public page URL; pinned verifier requires it at the slice root' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
