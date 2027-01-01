'use strict';
/* Test-map registration data — the addition area.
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
    prefixes: ['addition-'],
    files: ['strategic-moves.js'],
    suites: [
      'addition-layout.test.cjs', 'addition-moves.test.cjs',
      'addition-quest.test.cjs', 'addition-rendered.test.cjs',
      'addition-strategic-quest.test.cjs', 'addition-ui.test.cjs',
      'strategic-moves.test.cjs', 'strategic-quest.test.cjs',
      'bridging-moves.test.cjs', 'flexible-hierarchical-moves.test.cjs',
      'regrouping.test.cjs', 'regrouping-speech.test.cjs',
      'stylesheet-parity.test.cjs',
    ],
    // integration suites: addition-rendered, addition-strategic-quest,
    // addition-ui (they boot the addition quest page/flow).
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'addition-quest.html', reason: 'pin-blocked: public page URL; pinned verifier requires it at the slice root' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
