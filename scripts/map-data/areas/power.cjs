'use strict';
/* Test-map registration data — the power area.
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
    prefixes: ['power-'],
    // The Power lesson interleaves with pattern invitations and the
    // quest range/progression machinery; the power suites exercise
    // these files in the lesson's context.
    files: ['pattern-victories.js', 'quest-range.js', 'quest-progression.js'],
    suites: [
      'power-final-box.test.cjs', 'power-flight-freeze.test.cjs',
      'power-next-iteration.test.cjs', 'power-resume.test.cjs',
      'power-speak-scroll.test.cjs', 'power-big-ten.test.cjs',
      'power-presentation-ledger.test.cjs', 'power-range.test.cjs',
      'floor-discard.test.cjs',
      'power-song.test.cjs', 'power-song-dominance.test.cjs', 'power-song-story.test.cjs',
      // The exhaustive range-contract property suite: quest-range.js
      // is declared in this area, and the suite pins its enumeration
      // together with the Power crossing pool drawn from it.
      'quest-range.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'power-song.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subjects (the Power lesson and the shared song transport)' },
{ file: 'power-song-dominance.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Power lesson song\'s dominance over the move lifecycle, split from power-song.test.cjs at the size cap)' },
{ file: 'power-song-story.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Power lesson song\'s settled state after the story-layer step back — the stray-dancer fix and the green fix pinned, split from power-song.test.cjs at the size cap)' },
{ file: 'power-resume.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Power lesson resumed over a board restored mid-lesson — the panel starts at the question the board is on; the 2026-12-31 device freeze)' },
{ file: 'power-speak-scroll.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Power lesson\'s Speak tap frames the song\'s stage — the focal ten — when it starts the song; the 2026-12-31 tablet report)' },
{ file: 'power-big-ten.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Power lesson\'s big-10 callout — the green 10 in the right margin bracketing the focal ten from its moment through the second question, retired at the second answer, back at the settle; 2026-12-31)' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
