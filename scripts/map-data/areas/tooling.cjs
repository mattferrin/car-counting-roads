'use strict';
/* Test-map registration data — the tooling area.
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
    // Suites whose subjects are the deployment/build tooling. Their
    // subject files are full-suite-class (below), so these suites run
    // pre-merge exactly when the fallback fires, and always post-merge.
    prefixes: [],
    files: [],
    suites: [
      'deployment-tooling.test.cjs', 'deployment-verification.test.cjs',
      'publication-safety.test.cjs', 'workflow.test.cjs',
      'assemble-pages.test.cjs', 'affected-tests.test.cjs',
      'contract-map.test.cjs',
      // Whole-tree registry locks: their subjects are the full-suite-
      // class registries, so they run pre-merge exactly when the
      // fallback fires, and always in the post-merge full inventory.
      'twin-parity.test.cjs', 'stylesheet-parity.test.cjs',
      'storage-registry.test.cjs', 'pressable-contract.test.cjs',
      'hygiene.test.cjs', 'android-glyph-guard.test.cjs',
      'move-invitation-guard.test.cjs',
      // The floor engine-age gates (floor-fire-hd8-v1, 2026-12-31):
      // the static too-new-API scan and the absence boots are
      // whole-tree by subject, like the glyph guard above. The
      // scan additionally joins ANY subset-mode change set that
      // touches a shipped root source, via the set-level rule in
      // scripts/test-map.cjs (resolveChangeSet) — its home stays
      // here; the absence boots remain fallback/full only.
      'floor-engine-age.test.cjs', 'floor-absence.test.cjs',
    ],
  };

const TOP_LEVEL_ALLOWED = [];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
