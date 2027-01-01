'use strict';
/* Test-map registration data — the celebration area: the
 * shared celebration layer of the Solve pages and the twin
 * quests.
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
 * shared Solve core left by Step 3). The QuestCelebration
 * system and its illustrated fallback, the Solve pages' shared
 * celebration door (SolveParty), and the one depth-motion
 * sheet — depth.css sits here because the celebration suites
 * are the ones that pin its behaviour (every gameplay surface
 * links it, as its top-level entry records). The win sequence
 * itself (win-sequence.js) stays in the twins area with the
 * other twin-shared factories; the celebration sequence and
 * scroll suites that pin the shared doors live here.
 */

const AREA = {
    prefixes: [],
    files: [
      'quest-celebration.js', 'quest-celebration.css',
      'celebration-fallback.js', 'solve-party.js', 'depth.css',
    ],
    suites: [
      'quest-celebration.test.cjs',
      'celebration-next-at-start.test.cjs',
      'celebration-reliability.test.cjs',
      'celebration-container.test.cjs',
      'celebration-sequence.test.cjs',
      'celebration-scroll.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'celebration-container.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the shared celebration container in quest-celebration.css — no page sheet may grow its own)' },
{ file: 'solve-party.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 shared celebration binding + exit stop-duties (pagehide/visibilitychange), loaded by word-quest.html and count-quest.html at the slice root path' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
