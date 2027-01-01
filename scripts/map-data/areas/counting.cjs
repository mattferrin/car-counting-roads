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
    prefixes: ['counting-'],
    // game.js is the counting movement model: test.cjs/test-themes.cjs
    // are its suites, wherever else it is also loaded.
    files: ['game.js'],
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
{ file: 'counting-bank.js', reason: 'quest silo subject at the root: the Count Solve number bank (names, the counted sequence, the chant as data, rivals), loaded by count-quest.html and by the gate (for the settings examples) at the slice root path' },
{ file: 'counting-session.js', reason: 'quest silo subject at the root: the Count Solve session setup and state-link parser, loaded by count-quest.html at the slice root path' },
{ file: 'counting-decode.js', reason: 'quest silo subject at the root: the Count Solve decoding encounters, loaded by count-quest.html at the slice root path' },
{ file: 'counting-voices.js', reason: 'quest silo subject at the root: the Count Solve chant voices (the Quests\u2019 canonical number sprites, alternating boy/girl), loaded by count-quest.html at the slice root path' },
{ file: 'counting-cars.js', reason: 'quest silo subject at the root: the Count Solve car-group builder (one quantity of cars for the encoding given and decoding choices, hue by place value), loaded by count-quest.html at the slice root path' },
{ file: 'counting-alpha.js', reason: 'quest silo subject at the root: the Count Solve number ribbon (the alphabet line\u2019s analogue: the neighbouring-numbers window behind a committed number, on reading-alpha.js\u2019s mirrored walk-and-nudge mechanism, negatives spun around zero), loaded by count-quest.html at the slice root path' },
{ file: 'counting-alpha.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count Solve number ribbon and zero-serving: the window, the mirrored signs, the loose walk and the nudge overlap rule under stubbed geometry, the empty scene and the empty chip)' },
{ file: 'counting-settings-ui.js', reason: 'site silo subject at the root: Count Solve\u2019s Parental Settings sections (the counting pair inside Numbers) as one factory over the settings UI kit, loaded by index.html and games.html at the slice root path' },
{ file: 'counting-bank.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count Solve bank)' },
{ file: 'counting-praise.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count Solve praise rebalance: praise exclusive to the correct answer, a wrong pick\u2019s name the whole of its feedback, the vouched slices pinned byte-for-byte)' },
{ file: 'counting-settings.test.cjs', reason: 'site silo suite (the counting pair inside the Parental Settings Numbers category + its persisted spans and switches): root until the dedicated site silo move, with every other site suite' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
