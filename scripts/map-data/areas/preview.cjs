'use strict';
/* Test-map registration data — the preview area: the preview /
 * state-link machinery.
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
 * shared Solve core left by Step 3). The preview fragment, its
 * kind= splits (pattern / planner / solved), the preview page
 * and the catalog suites that drive them: the preview drives
 * every page as a dev surface, but its behaviour is pinned only
 * by its own five suites, so it is its own family. The catalog
 * data and its driver stay per-file exceptions in shared.cjs,
 * exactly as before.
 */

const AREA = {
    prefixes: [],
    files: [
      'quest-celebration-preview.html',
      'quest-preview.js', 'quest-preview-early.js',
      'quest-preview-solved.js', 'quest-preview-planner.js',
    ],
    suites: [
      'quest-preview.test.cjs', 'quest-preview-pattern.test.cjs',
      'quest-preview-planner.test.cjs',
      'quest-preview-catalog.test.cjs',
      'quest-preview-solved.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'quest-celebration-preview.html', reason: 'pin-blocked: preview page enumerated with the root pages by the pinned verifier' },
{ file: 'quest-preview.js', reason: 'quest silo subject at the root: shared Quest module loaded by both Solve pages at the slice root path, beside every other quest-* module' },
{ file: 'quest-preview-early.js', reason: 'quest silo subject at the root: the preview fragment parser, split from quest-preview.js so both Solve pages can load it ahead of adult-nav.js, beside every other quest-* module' },
{ file: 'quest-preview-solved.js', reason: 'quest silo subject at the root: the preview kind=solved seeding (a committed win built through the progression committer), split from quest-preview.js at the size cap, beside every other quest-* module' },
{ file: 'quest-preview-planner.js', reason: 'quest silo subject at the root: the preview kind=planner seeding (a Solve plan record driven through a real planner\u2019s own deals), split from quest-preview.js at the size cap, beside every other quest-* module' },
{ file: 'quest-preview.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject' },
{ file: 'quest-preview-pattern.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the preview kind=pattern state links, split from quest-preview.test.cjs at the size cap)' },
{ file: 'quest-preview-planner.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the preview kind=planner state links for the unified Solve planner, beside the kind=pattern split)' },
{ file: 'quest-preview-catalog.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the preview catalog and the generated dev-config index block, split from quest-preview.test.cjs at the size cap)' },
{ file: 'quest-preview-solved.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the preview kind=solved state links, split from quest-preview.test.cjs at the size cap, beside the kind=pattern split)' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
