'use strict';
/* Contract scope — ui-contracts (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The shared-navigation contract: ui-contracts.cjs carries the one assertNavigation check the quest UI suites consume. Step 2 leak fix (2026-12-31): the navigation it asserts stands on every post-Play page, not only the two quest pages its first consumers boot — the registered surface now names every page carrying the shared nav, adult-nav.test.cjs (which pins the guidance marker across the gate, game list, both quests and Explore, and boots the game list and Explore) is a recorded consumer, and the consumer areas cover every area those pages belong to. The map lock re-derives both from the tree and fails on drift.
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
  name: 'ui-contracts',
  dataFiles: ['ui-contracts.cjs'],
  logicFiles: [],
  suites: [
    'addition-rendered.test.cjs', 'addition-ui.test.cjs',
    'cancellation-map.test.cjs', 'adult-nav.test.cjs',
  ],
  consumerAreas: ['addition', 'cancellation', 'explore', 'site', 'word', 'count', 'shapes'],
  memberFiles: [
    'adult-nav.js', 'adult-nav.css', 'index.html', 'games.html',
    'addition-quest.html', 'cancellation-quest.html', 'free-play.html',
    'word-quest.html', 'count-quest.html', 'shape-quest.html',
  ],
};
