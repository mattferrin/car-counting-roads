'use strict';
/* Test-map registration data — the counting area.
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
    // STEP 3 (2026-12-31): the counting- prefix is retired. It
    // claimed every counting-* file for this area — including
    // Count Solve's own modules (bank/session/decode/voices/
    // cars/alpha), which are now filed in the count area with
    // their subject, and counting-numbers.js, which this area
    // claimed ALONE, so a change to a Count+Shape module ran no
    // subject page suites at all. This area's genuine files are
    // enumerated instead: the legacy counting model and voice,
    // and the counting-view modules the twin quests and Explore
    // load (counting-plan / counting-presentation /
    // counting-board), plus the shared base and worlds sheets
    // (counting-worlds is also claimed by the site area, as
    // before). A future counting-* file is unmapped until it is
    // filed — the map lock fails on it, by the standing
    // fail-safe design, instead of silently inheriting this
    // area's suites.
    prefixes: [],
    // game.js is the counting movement model: test.cjs/test-themes.cjs
    // are its suites, wherever else it is also loaded.
    files: ['game.js', 'counting-voice.js', 'counting-plan.js',
      'counting-presentation.js', 'counting-presentation.css',
      'counting-board.css', 'counting-base.css',
      'counting-worlds.css',
      // Cross-claim (Step 3): counting-numbers.js is Count
      // Solve's module (its home is the count area, cross-claimed
      // by Shapes), but both twin quest pages load it for their
      // counting view, whose suites live here — so its changes
      // run this area's suites as well as its home subject's.
      'counting-numbers.js'],
    suites: [
      'test.cjs', 'test-themes.cjs',
      'counting-layout.test.cjs', 'counting-plan.test.cjs',
      'counting-presentation.test.cjs', 'counting-voice.test.cjs',
      'counting-voice-recovery.test.cjs',
      'counting-audio-stall.test.cjs',
      'counting-lane-occlusion.test.cjs', 'number-trail.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'counting-settings-ui.js', reason: 'site silo subject at the root: Count Solve\u2019s Parental Settings sections (the counting pair inside Numbers) as one factory over the settings UI kit, loaded by index.html and games.html at the slice root path' },
{ file: 'counting-settings.test.cjs', reason: 'site silo suite (the counting pair inside the Parental Settings Numbers category + its persisted spans and switches): root until the dedicated site silo move, with every other site suite' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
