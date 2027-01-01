'use strict';
/* Contract scope — storage-quest-session (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * One piece of the storage contract (split along the registry’s own group field, Step 2): the quest-session group: the gameplay session records (journey, board, attempts, claims, the durable mirrors, the Power observation history) — one logical state, one lifetime, per the registry’s growth rules. The piece’s member files are the registry entries’ declared sites and validators, and its consumer areas are derived from those files — both re-derived by the map lock from storage-registry/quest-session.cjs itself.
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
  name: 'storage-quest-session',
  dataFiles: ['storage-registry/quest-session.cjs'],
  logicFiles: ['storage-registry.test.cjs'],
  suites: ['storage-registry.test.cjs'],
  consumerAreas: [
    'site', 'power', 'records', 'geometry', 'addition', 'cancellation',
    'explore', 'audio',
  ],
  memberFiles: [
    'adult-nav.js', 'power-of-ten.js', 'quest-progression.js',
    'quest-storage.js', 'quest-attempt.js', 'prediction-engine.js',
    'addition-quest.js', 'cancellation-quest.js', 'free-play-controller.js',
    'quest-audio.js', 'solve-sound-judge.js', 'solve-session.js',
  ],
};
