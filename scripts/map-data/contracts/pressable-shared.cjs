'use strict';
/* Contract scope — pressable-shared (contract-first Step 2, 2026-12-31).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * One piece of the pressable contract (split along the registry entries’ own pages field, Step 2): the registered pressables of the entries spanning page families (the shared nav, footer and keypad chrome), the retired entries, and the registry’s page table. The piece’s member files are the sheets those pages link, plus the four holiday pack sheets — Step 2 leak fix (2026-12-31): the suite resolves every registered face with the active pack’s sheet appended, so the pack sheets (holiday-shared.css, imported by every pack sheet, and the three per-pack colour sheets the assembler can inject) are part of this contract’s registered surface; the map lock re-derives the pack-sheet set from seasonal-packs.json and the linked-sheet set from the pages themselves.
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
  name: 'pressable-shared',
  dataFiles: [
    'pressable-registry/shared.cjs', 'pressable-registry/pages.cjs',
  ],
  logicFiles: ['pressable-contract.test.cjs'],
  suites: ['pressable-contract.test.cjs'],
  consumerAreas: ['addition', 'cancellation', 'word', 'count', 'shapes', 'explore', 'site'],
  memberFiles: [
    'counting-base.css', 'depth.css', 'little-treasures.css', 'storybook.css',
    'brand-footer.css', 'counting-worlds.css', 'mathachoo-harmony.css',
    'adult-nav.css', 'counting-board.css', 'addition-quest.css',
    'quest-shared.css', 'number-pad.css', 'keypad-modal.css',
    'quantity-annotations.css', 'counting-presentation.css',
    'power-of-ten.css', 'quest-celebration.css', 'solve-clarity.css',
    'road-scene.css', 'inverse-quest.css', 'cancellation-quest.css',
    'free-play.css', 'word-quest.css', 'count-quest.css', 'shape-quest.css',
    'holiday-shared.css', 'holiday-effects.css', 'holiday-new-year.css',
    'holiday-lunar-new-year.css',
  ],
};
