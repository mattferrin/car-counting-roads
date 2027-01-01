'use strict';
/* Contract scope — solve-framing (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The Solve framing + sound contract: the subject pages’ ONE shared framing gate (the song→question arbitration), their shared celebration/exit binding, and the shared sound toggle with its per-exercise sound detector — the truthful sound state (ready/loading/failed/muted, judged per exercise) every Solve page presents.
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
  name: 'solve-framing',
  dataFiles: [],
  logicFiles: [],
  suites: [
    'arrival-controls.test.cjs', 'sound-state.test.cjs',
    'sound-state-pages.test.cjs', 'sound-state-repro.test.cjs',
    'sound-state-recovery.test.cjs', 'sound-reliability-twins.test.cjs',
    'celebration-sequence.test.cjs', 'word-quest-framing.test.cjs',
    'count-arrival.test.cjs',
  ],
  consumerAreas: ['word', 'count', 'shapes'],
  memberFiles: [
    'solve-framing.js', 'solve-party.js', 'solve-sound.js',
    'solve-sound-judge.js',
  ],
};
