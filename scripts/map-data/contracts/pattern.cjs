'use strict';
/* Contract scope — pattern (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The Pattern contract: the pattern step that follows every counted win in every Solve subject — the pattern data and unit mathematics, the pattern state and serialization, the play surface, and the shared Pattern host binding with its per-page wrappers. (The pattern suites whose subject is the core modules themselves — pattern-play, pattern-victories, adaptive-patterns — ride the core scope; this contract carries the remaining pattern suites.)
 *
 * Step 4 (2027-01-01): the remnant registration is now the
 * pattern family itself — the strand's own area, split out of
 * the quest remnant; the subject registrations are unchanged.
 *
 * Fields: `dataFiles` are this contract's registry/data files in
 * the tree (a change to one selects `suites` + the suites of
 * `consumerAreas`); `logicFiles` carry the contract's checking
 * LOGIC (a change stays FULL, fail-safe); `suites` pin the
 * contract; `consumerAreas` are the map areas the contract
 * registers; `memberFiles` are the files whose behaviour the
 * contract pins (its registered surface) — a change to a member
 * selects the member's own scope plus this contract's `suites`.
 */

module.exports = {
  name: 'pattern',
  dataFiles: [],
  logicFiles: [],
  suites: [
    'pattern-stash.test.cjs', 'pattern-rework.test.cjs',
    'pattern-display.test.cjs', 'pattern-undo-return.test.cjs',
    'pattern-submit-hide.test.cjs',
    'pattern-strip-face.test.cjs', 'pattern-redo-reliability.test.cjs',
    'pattern-celebration.test.cjs', 'pattern-power.test.cjs',
    'pattern-power-strip.test.cjs',
    'pattern-inverse-visit.test.cjs', 'pattern-single-celebration.test.cjs',
    'pattern-seasonal-reliability.test.cjs', 'word-quest-pattern.test.cjs',
    'count-quest-pattern.test.cjs', 'quest-preview-pattern.test.cjs',
  ],
  consumerAreas: ['pattern', 'word', 'count', 'shapes'],
  memberFiles: [
    'pattern-victories.js', 'pattern-units.js', 'pattern-state.js',
    'pattern-play.js', 'solve-pattern-host.js', 'quest-pattern-entry.js',
    'word-quest-pattern.js', 'count-quest-pattern.js',
    'shape-quest-pattern.js',
  ],
};
