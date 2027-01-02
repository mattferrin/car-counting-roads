'use strict';
/* Test-map registration data — the session area: the unified
 * Solve session machinery.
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
 * shared Solve core left by Step 3). The Solve Stage (the
 * subject pages' paint door and the twins' stage wiring), the
 * Solve Planner and its share/deadline table, the session's
 * planner half, the shared framing gate, the universal submit
 * ledger and the clarity sheet — with the suites that pin the
 * session end to end: the stage and planner proofs, the
 * handoff guard, the arrival phases, and the unified-quest
 * drive. solve-session.js itself is claimed by the site area,
 * where it has always lived; it rides this family's contracts
 * as a solve-planner member, unchanged.
 */

const AREA = {
    prefixes: [],
    files: [
      'solve-stage.js', 'quest-stage.js',
      'solve-planner.js', 'solve-planner-table.js',
      'solve-plan.js', 'solve-framing.js',
      'solve-submit-ledger.js', 'solve-clarity.css',
    ],
    suites: [
      'solve-stage.test.cjs', 'solve-stage-math.test.cjs',
      'solve-planner.test.cjs', 'solve-plan.test.cjs',
      'solve-acceptance.test.cjs', 'solve-handoff.test.cjs',
      'solve-clarity.test.cjs', 'unified-quest.test.cjs',
      'arrival-phases.test.cjs', 'arrival-phases-math.test.cjs',
      'post-win-landing.test.cjs',
      'stuck-next-recovery.test.cjs',
      'liveness-invariant.test.cjs',
      'phase-visibility.test.cjs',
    ],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'arrival-phases.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Arrival Phases pins F1-F12 for the Solve subject pages: Count, Word, Shapes)' },
{ file: 'arrival-phases-math.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Arrival Phases pins for the arithmetic pages and the Power of Ten lesson)' },
{ file: 'post-win-landing.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the one-post-win-screen landing pins: a picked plan landing deals at once on the numbers pages — fresh draw and committed problem — while plain landings keep the entry visit and the continuation banner)' },
{ file: 'solve-framing.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 ONE shared framing gate (song\u2192question arbitration: arm, settle, bound, release), loaded by word-quest.html and count-quest.html at the slice root path' },
{ file: 'solve-stage.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 ONE paint door (the Solve Stage: the session layer resolves a fully-composed spec, the Stage commits it whole in one task, resume re-presents without re-dealing, and its first commit is the only gate release), loaded by count-quest.html, word-quest.html and shape-quest.html at the slice root path' },
{ file: 'solve-planner.js', reason: 'quest silo subject at the root: the unified Solve session\u2019s ONE scheduling policy (the share/deadline table and the deal: eligibility, hard guards, deadline pressure, chains, interest, deficit ledger), loaded by games.html and every Solve page ahead of solve-session.js at the slice root path' },
{ file: 'solve-plan.js', reason: 'quest silo subject at the root: the Solve session\u2019s planner half (solve-session.js\u2019s delegation target: standing deals, served-settling via the planner\u2019s correctServed, and the shown/interest premise doors), loaded right after solve-session.js by games.html and every Solve page at the slice root path' },
{ file: 'solve-planner-table.js', reason: 'quest silo subject at the root: the unified Solve planner\u2019s ONE share/deadline table and guided-eligibility derivation (the dealer\u2019s WHAT, split from solve-planner.js at the size cap), loaded ahead of solve-planner.js by games.html and every Solve page at the slice root path' },
{ file: 'solve-planner.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Solve Planner proof: the table pinned against the proposal, guided eligibility against QuestRange\u2019s enumeration, and the 10,000-session-per-configuration simulation with per-session hard assertions)' },
{ file: 'solve-plan.test.cjs', reason: 'quest silo suite: root with every other quest suite (the Solve Plan seam proof: entry deal, boundary guarantees and the shown/interest premises at the session door \u2014 split from unified-solve.test.cjs at the size cap)' },
{ file: 'solve-acceptance.test.cjs', reason: 'quest silo suite: root with every other quest suite (the unified Solve planner acceptance tick-list: one long all-subject session drive at the session seam plus the math directive seam pins)' },
{ file: 'quest-stage.js', reason: 'quest silo subject at the root: the math twins\u2019 Solve Stage wiring (PR 2: every boot/Next deal is a named spec source, showJourney\u2019s entry board is a kind:review spec, and quest-boot\u2019s gate release is the Stage\u2019s releaseGate dep), loaded by addition-quest.html and cancellation-quest.html at the slice root path' },
{ file: 'solve-submit-ledger.js', reason: 'quest silo subject at the root: the universal submit rule\u2019s ONE shared ledger (per-exercise wrong-submit exclusion only — the hear-once book is retired, hearing never ends), loaded by count-quest.html and word-quest.html at the slice root path and consumed by Count Solve\u2019s pad and decoding and Word Solve\u2019s decoding' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
