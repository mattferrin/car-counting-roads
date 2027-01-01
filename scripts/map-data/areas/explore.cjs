'use strict';
/* Test-map registration data — the explore area.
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
    prefixes: [],
    files: [
      'explore-engine.js', 'free-play-board.js',
      'free-play-controller.js', 'free-play-state.js', 'free-play.css',
      'free-play.html',
    ],
    suites: [
      'explore-engine.test.cjs', 'explore-controller.test.cjs',
      'explore-wave-freeze.test.cjs', 'explore-wave-spacing.test.cjs',
      'explore-beat-cost.test.cjs',
      'floor-discard-explore.test.cjs', 'floor-absence.test.cjs',
      'free-play.test.cjs', 'free-play-state.test.cjs',
      'selector-geometry.test.cjs', 'test-themes.cjs',
      'theme-switch.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'free-play.html', reason: 'pin-blocked: public page URL; pinned verifier enumerates root pages' },
{ file: 'floor-discard-explore.test.cjs', reason: 'explore silo suite (floor discard/restore: Explore mid-count discard): root with every other explore suite' },
{ file: 'explore-beat-cost.test.cjs', reason: 'explore silo suite: root with every other explore suite, co-located with its subject (the per-beat cost contract on the real Explore page — snapshot geometry derived from the board\u2019s own placement records with zero per-unit measurement during a move, the move landing exactly; plus the Object.hasOwn hardening drives: the page booting and playing with the API absent, and the too-new-API scan over shipped sources)' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
