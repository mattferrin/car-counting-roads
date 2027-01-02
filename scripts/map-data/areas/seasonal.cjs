'use strict';
/* Test-map registration data — the seasonal area.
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
    prefixes: ['holiday-', 'little-treasures-'],
    files: ['seasonal-calendar.js', 'seasonal-packs.json',
      'little-treasures.js', 'little-treasures.css'],
    suites: [
      'holiday-effects.test.cjs', 'holiday-new-year.test.cjs',
      'holiday-lunar-new-year.test.cjs',
      'seasonal-calendar.test.cjs', 'seasonal-lifecycle.test.cjs',
      'little-treasures.test.cjs', 'error-trap.test.cjs',
      // environment/startup-resilience verify seasonal state on the
      // pages the seasonal engine decorates.
      'environment.test.cjs', 'startup-resilience.test.cjs',
      'waiting-room.test.cjs',
      'pressable-contract.test.cjs', 'counting-lane-occlusion.test.cjs',
    ],
    gates: ['seasonal'],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'error-trap.test.cjs', reason: 'seasonal silo suite: root with every other suite, co-located with the /test/ error trap it boots from scripts/seasonal' },
// (b2) Seasonal pack assets: the pack contract (HOLIDAYS.md) and
  // the pinned assembler place every pack's three assets at the
  // slice root — the loader fetches holiday-<id>.js/.css and
  // little-treasures-holiday-<id>.js by those root paths. The
  // Christmas/New Year files predate this gate and stand as
  // base-tree violations; a NEW pack's files are declared here.
  { file: 'holiday-lunar-new-year.js', reason: 'pin-blocked: seasonal pack data at the slice root; the pinned assembler emits its pack metadata at root and the loader fetches it by that path' },
{ file: 'holiday-lunar-new-year.css', reason: 'pin-blocked: seasonal pack colours at the slice root; the pinned assembler emits its pack metadata at root and the loader fetches it by that path' },
{ file: 'little-treasures-holiday-lunar-new-year.js', reason: 'pin-blocked: generated seasonal sprite at the slice root; the build script emits it there and the pinned assembler/loader name it at root' },
{ file: 'holiday-lunar-new-year.test.cjs', reason: 'seasonal silo suite: root with every other pack suite; the shared pack battery harness loads pack files by bare name from the root' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
