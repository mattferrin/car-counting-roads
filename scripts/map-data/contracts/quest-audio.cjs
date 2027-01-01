'use strict';
/* Contract scope — quest-audio (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The Quest audio contract: the canonical-or-silent counting transport (quest-audio.js) and the early clip preload (quest-clip-preload.js) — a counting sequence voices only from decoded canonical recordings inside the bounded start budget, otherwise counts visually in silence; device speech is never substituted.
 *
 * Step 4 (2027-01-01): the remnant registration is now the
 * audio family — the transport's own suites pin its behaviour
 * at every consumer, so no other remnant family registers.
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
  name: 'quest-audio',
  dataFiles: [],
  logicFiles: [],
  suites: ['quest-audio-recovery.test.cjs', 'audio-arbitration.test.cjs'],
  consumerAreas: ['audio', 'word', 'count', 'shapes', 'explore', 'site'],
  memberFiles: ['quest-audio.js', 'quest-clip-preload.js'],
};
