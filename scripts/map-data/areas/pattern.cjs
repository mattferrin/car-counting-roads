'use strict';
/* Test-map registration data — the pattern area: the Pattern
 * strand woven through every Solve page.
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
 * shared Solve core left by Step 3). The strand itself: its
 * data + unit mathematics, state, play and victories, the
 * subject pages' shared Pattern host binding and the twins'
 * pattern entry. The subject pages' own pattern bindings
 * (word-quest-pattern.js and its siblings) stay in their
 * subject areas, cross-claimed by load, as Step 3 filed them;
 * pattern-victories.js keeps its power cross-claim (the Power
 * lesson's pattern visit), exactly as before.
 *
 * quest-solve-routes.js is cross-claimed here (2027-01-02):
 * the shared Solve routes factory stands the action line's
 * move Undo in the pattern step's own Undo face (the
 * pattern-play-undo class), and pattern-victories counts
 * that face document-wide — a routes change that leaves a
 * second such button standing fails there, not in the twins
 * suites (PR #500's verify named exactly that gap: the
 * branch's subset never ran this area). A solve-routes
 * change therefore selects the pattern suites too.
 */

const AREA = {
    prefixes: [],
    files: [
      'pattern-victories.js', 'pattern-units.js',
      'pattern-state.js', 'pattern-play.js',
      'solve-pattern-host.js', 'quest-pattern-entry.js',
      'quest-solve-routes.js',
    ],
    suites: [
      'adaptive-patterns.test.cjs', 'pattern-victories.test.cjs',
      'pattern-play.test.cjs', 'pattern-stash.test.cjs',
      'pattern-rework.test.cjs', 'pattern-display.test.cjs',
      'pattern-undo-return.test.cjs',
      'pattern-strip-face.test.cjs',
      'pattern-redo-reliability.test.cjs',
      'pattern-submit-hide.test.cjs',
      'pattern-celebration.test.cjs', 'pattern-power.test.cjs',
      'pattern-power-strip.test.cjs',
      'pattern-inverse-visit.test.cjs',
      'pattern-single-celebration.test.cjs',
      'pattern-seasonal-reliability.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'pattern-units.js', reason: 'quest silo subject (pattern data + unit mathematics split from pattern-play.js, PR #132): root until the dedicated quest silo move; both quest pages load it by bare name' },
{ file: 'pattern-state.js', reason: 'quest silo subject (pattern state + serialization split from pattern-play.js, PR #132): root until the dedicated quest silo move; both quest pages load it by bare name' },
{ file: 'pattern-stash.test.cjs', reason: 'quest silo suite (display reads + stash model split from pattern-play.test.cjs by the PR #132 size-cap shrink): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-display.test.cjs', reason: 'quest silo suite (final-wireframe display scenarios split from pattern-rework.test.cjs by the PR #132 size-cap shrink): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-undo-return.test.cjs', reason: 'quest silo suite (the strip Undo return visit, 2026-12-27 — the fat-finger trip back to the pattern step and the same-exercise resume): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-strip-face.test.cjs', reason: 'quest silo suite (the strip return button\u2019s hit-testing and face metrics through the real CSS cascade, split from pattern-undo-return.test.cjs at the size cap): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-redo-reliability.test.cjs', reason: 'quest silo suite (the cancelled-stash paths into the strip return\u2019s Redo face, split from pattern-undo-return.test.cjs at the size cap): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-submit-hide.test.cjs', reason: 'quest silo suite (the strip return hides at the submit, 2026-12-31 — the Super submit-beat drive, the shared commit doors at unit level, and the subject pages\u2019 SolveParty onCommit wiring): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-celebration.test.cjs', reason: 'quest silo suite (pattern celebration on landing — the practice/transfer completion pin, PR #138): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-power.test.cjs', reason: 'quest silo suite (Power of Ten in the pattern process — selection before the lesson + celebration on a Power landing): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-power-strip.test.cjs', reason: 'quest silo suite (the Power lesson strip\u2019s empty slot — the buttonless blank circle while the Power challenge closes the return, 2026-12-31): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-inverse-visit.test.cjs', reason: 'quest silo suite (pattern process uniformity — the visit follows the inverse-scheduling win, the pair interior stays visit-free): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'pattern-seasonal-reliability.test.cjs', reason: 'quest silo suite (seasonal pattern icons never render blank — cold-load fallback, late-pack re-render, season turn, the Lunar row, and the no-pick Next pin): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'solve-pattern-host.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 ONE shared Pattern host binding (the PowerTen host over the shared session + the shared pattern entry), loaded by word-quest.html and count-quest.html at the slice root path' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
