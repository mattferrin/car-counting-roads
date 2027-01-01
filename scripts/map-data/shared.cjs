'use strict';
/* Test-map registration data — the cross-cutting tables.
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 */

const DIRECTORY_RULES = [
  { prefix: 'tooling/', suites: require('./areas/tooling.cjs').area.suites, reason: 'tooling silo folder (first silo, 2026-12-25): suites whose subjects are the deployment/build tooling' },
  { prefix: '.github/', full: true, reason: 'workflow definitions gate everything' },
  { prefix: 'scripts/deployment/', full: true, reason: 'trusted deployment tooling' },
  { prefix: 'scripts/cloudflare/', full: true, reason: 'trusted deployment tooling' },
  { prefix: 'scripts/telemetry/', full: true, gates: ['telemetry'], reason: 'telemetry Worker + tooling (shared infrastructure)' },
  { prefix: 'scripts/seasonal/', suites: require('./areas/seasonal.cjs').area.suites, gates: ['seasonal'], reason: 'seasonal build tooling; the seasonal gate verifies its output' },
  { prefix: 'scripts/', full: true, reason: 'build/runner/map/assembler tooling (loose files under scripts/)' },
  { prefix: 'test-helpers/', full: true, reason: 'shared test infrastructure' },
  {
    prefix: 'audio/',
    suites: [
      'audio-preload.test.cjs', 'counting-voice.test.cjs',
      'counting-voice-recovery.test.cjs',
      'counting-audio-stall.test.cjs', 'quest-clip-preload.test.cjs',
      'quest-audio-policy.test.cjs', 'quest-audio-recovery.test.cjs',
      'song-list.test.cjs', 'song-window.test.cjs',
      'sound-spinner.test.cjs', 'look-again.test.cjs',
      'audio-load-retry.test.cjs', 'audio-load-settle.test.cjs',
      'find-out-why.test.cjs', 'opening-song-first-tap.test.cjs',
      'ten-in-one.test.cjs', 'still-ten.test.cjs',
      'here-to-stay.test.cjs', 'power-song.test.cjs',
      'power-song-dominance.test.cjs', 'power-song-story.test.cjs',
    ],
    reason: 'audio assets are consumed by the voice/song suites',
  },
  {
    prefix: 'art/',
    suites: [
      'branding.test.cjs', 'visual-harmony.test.cjs',
      'road-scene.test.cjs', 'little-treasures.test.cjs',
      'explore-controller.test.cjs', 'explore-wave-freeze.test.cjs',
      'explore-wave-spacing.test.cjs',
    ],
    reason: 'art assets are consumed by the visual/world suites',
  },
];

// Full-suite class, Step 2 form: what remains here is genuinely
// cross-cutting — the promotion pointer, the shared harness, the
// cross-pack battery, and the two registry INDEX files (their
// per-piece data files are contract data, declared in
// scripts/map-data/contracts/; the index that assembles the pieces
// is structural, so it stays full-class). The registry data files
// themselves (twin-parity-registry.cjs, stylesheet-parity-
// registry.cjs, the storage/pressable pieces) and ui-contracts.cjs
// left this list in Step 2: they are contract DATA now and select
// their contract's scope (see the contracts/ data files).
const FULL_SUITE_FILES = [
  'PRODUCTION_SHA', // promotion pointer: a promotion PR always runs full
  'quest-test-harness.cjs', // shared suite harness (would match quest- prefix)
  'storage-registry.cjs', // registry index: assembles the per-group pieces
  'pressable-registry.cjs', // registry index: assembles the per-family pieces
  'holiday-pack-battery.cjs', // cross-pack test battery tooling
];

// Files carrying SELECTOR / contract-checking logic: a change to
// any of them selects FULL, forever (fail-safe). The per-contract
// checking suites are declared per contract (logicFiles in each
// contracts/ data file); this list is the shared machinery.
const CONTRACT_LOGIC_FILES = [
  'scripts/test-map.cjs', 'scripts/affected-tests.cjs',
  'scripts/run-tests.cjs', 'scripts/contract-report.cjs',
  'scripts/selector-measure.cjs',
  '.github/workflows/deploy-pages.yml',
];

const PER_FILE_EXCEPTIONS = [
  {
    file: 'quest-test-harness.cjs',
    full: true,
    reason: 'shared harness for the quest suites; a prefix rule would scope it to quest only',
  },
  {
    file: 'preview-catalog.json',
    suites: ['quest-preview.test.cjs', 'quest-preview-pattern.test.cjs', 'quest-preview-planner.test.cjs', 'quest-preview-catalog.test.cjs'],
    reason: 'the preview scenario catalog data; the preview suites verify its goldens and the index page against it',
  },
  {
    file: 'preview-scenario-drive.cjs',
    suites: ['quest-preview.test.cjs', 'quest-preview-pattern.test.cjs', 'quest-preview-planner.test.cjs', 'quest-preview-catalog.test.cjs'],
    reason: 'the preview catalog driver shared by the preview suites and the regeneration script; no prefix claims the preview- root files',
  },
  {
    file: 'arrow-render.js',
    suites: ['power-big-ten.test.cjs', 'inverse-arrow-geometry.test.cjs',
      'inverse-dance-choreography.test.cjs', 'inverse-cues.test.cjs',
      'inverse-cue-drives.test.cjs', 'inverse-quest.test.cjs',
      'inverse-variety.test.cjs', 'inverse-speak-scroll.test.cjs',
      'reading-trace.test.cjs'],
    reason: 'the one shared arrow construction (the inverse diagram\'s hand-drawn head in the shaft\'s own path); consumers: the Power big-10 callout, the inverse diagram (its reference — output byte-identical) and the Word decoding trace (its faded marker head replaced by the shared head in the hop\'s own stroke)',
  },
];

const GATES = ['seasonal', 'telemetry', 'hygiene', 'types'];

const TYPE_GATE_FILES = [
  'quest-range.js',
  'profiles.js',
  'scripts/tsconfig.quest-range.json',
  'scripts/tsconfig.profiles.json',
  'scripts/check-types.cjs',
];

const WORKFLOW_STEPS = {
  verify: [
    { step: 'Check out trusted freshness tooling', kind: 'exception', scope: 'both', reason: 'infrastructure: sparse checkout of pinned tooling; runs no check' },
    { step: 'Check out this ref (test source)', kind: 'exception', scope: 'both', reason: 'infrastructure: source checkout; runs no check' },
    { step: 'Read promotion pointers', kind: 'exception', scope: 'both (always, unsubsetted)', reason: 'promotion-pointer validation must run on every PR including docs-only ones; a subset path could let a pointer change skip it. Cost is seconds of shell; placement re-measured like every check' },
    { step: 'Skip if a newer run supersedes this one', kind: 'exception', scope: 'post-merge + dispatch', reason: 'freshness/supersession control flow (trusted freshness.cjs), not a check; pull requests are never superseded-skipped' },
    { step: 'Select the affected test subset (pull requests)', kind: 'inventory-machinery', scope: 'pre-merge', reason: 'the selector itself (scripts/affected-tests.cjs over this map); the step also fails on the selector\u2019s gradual gates (top-level silo, size caps) for files the PR touches' },
    { step: 'Install jsdom and fake-timers for the test suites', kind: 'exception', scope: 'both', reason: 'infrastructure: pinned test dependencies for the inventory; runs no check' },
    { step: 'Run the affected test subset (pull requests)', kind: 'inventory-suites', scope: 'subset (pre-merge)' },
    { step: 'No suites selected (docs-only change)', kind: 'inventory-machinery', scope: 'pre-merge', reason: 'reporting step: a docs-only selection is announced, never silently green' },
    { step: 'Run the full test suite (HEAD source)', kind: 'inventory-suites', scope: 'full (post-merge; also full-mode PRs)' },
    { step: 'Set up Node for telemetry tooling', kind: 'exception', scope: 'both', reason: 'infrastructure: runtime setup for the gates; runs no check' },
    { step: 'Verify Indian calendar generation and promotion coverage', kind: 'inventory-gate', gate: 'seasonal', scope: 'subset-selected pre-merge; always post-merge' },
    { step: 'Install pinned telemetry tooling', kind: 'exception', scope: 'both', reason: 'infrastructure: pinned dependencies for the telemetry gate; runs no check' },
    { step: 'Run telemetry adversarial tests and call-site validator', kind: 'inventory-gate', gate: 'telemetry', scope: 'subset-selected pre-merge; always post-merge' },
    { step: 'Run hygiene gate (duplication + dead files)', kind: 'inventory-gate', gate: 'hygiene', scope: 'any non-docs change pre-merge; always post-merge' },
    { step: 'Run type-contract gate (JSDoc types for quest-range + profiles)', kind: 'inventory-gate', gate: 'types', scope: 'subset-selected pre-merge (typed modules, their configs, or the checker touched); always post-merge' },
  ],
  prepare: [
    { step: 'Check out trusted assembly tooling', kind: 'exception', scope: 'post-merge only', reason: 'infrastructure: sparse checkout of pinned tooling; runs no check' },
    { step: 'Check out the verified commit (test source)', kind: 'exception', scope: 'post-merge only', reason: 'infrastructure: snapshot checkout; runs no check' },
    { step: 'Check out production snapshot', kind: 'exception', scope: 'post-merge only', reason: 'infrastructure: snapshot checkout; runs no check' },
    { step: 'Validate snapshot provenance', kind: 'exception', scope: 'post-merge only', reason: 'check on the two merged snapshots, which do not exist pre-merge; its pre-merge counterpart is the pointer validation in verify' },
    { step: 'Assemble the two slices and verify bytes', kind: 'exception', scope: 'post-merge only', reason: 'operates on both snapshots together (post-merge by construction); the assembler logic itself is inventory-covered pre-merge by assemble-pages.test.cjs' },
    { step: 'Validate assembled artifact', kind: 'exception', scope: 'post-merge only', reason: 'operates on the assembled artifact, which exists only post-merge; the validator logic is inventory-covered pre-merge by deployment-verification.test.cjs' },
    { step: 'Upload shared site artifact', kind: 'exception', scope: 'post-merge only', reason: 'infrastructure: artifact hand-off to the publication job; runs no check' },
  ],
  'deploy-cloudflare': [
    { step: 'Check out trusted Cloudflare tooling', kind: 'exception', scope: 'post-merge only', reason: 'infrastructure: sparse checkout of pinned tooling; runs no check' },
    { step: 'Require Cloudflare configuration', kind: 'exception', scope: 'post-merge only', reason: 'check on this job\u2019s own secrets/variables, which exist only in the publication job; failing visibly here is the check' },
    { step: 'Download shared site artifact', kind: 'exception', scope: 'post-merge only', reason: 'infrastructure: artifact retrieval by immutable ID; runs no check' },
    { step: 'Validate downloaded artifact', kind: 'exception', scope: 'post-merge only', reason: 're-validation of the artifact as received; validator logic is inventory-covered pre-merge by deployment-verification.test.cjs' },
    { step: 'Set up Node for Wrangler', kind: 'exception', scope: 'post-merge only', reason: 'infrastructure: runtime setup; runs no check' },
    { step: 'Install pinned Wrangler', kind: 'exception', scope: 'post-merge only', reason: 'infrastructure: pinned tooling install from the trusted lockfile; runs no check' },
    { step: 'Stage Cloudflare copy of the verified artifact', kind: 'exception', scope: 'post-merge only', reason: 'transform of the verified artifact for publication; staging limits are asserted pre-merge by workflow.test.cjs / deployment-tooling.test.cjs in the inventory' },
    { step: 'Validate staged Cloudflare configuration', kind: 'exception', scope: 'post-merge only', reason: 'check on the staged copy, which exists only in this job; the config invariants are asserted pre-merge by workflow.test.cjs in the inventory' },
    { step: 'Re-check freshness immediately before Cloudflare deploy', kind: 'exception', scope: 'post-merge only', reason: 'late freshness gate: its position immediately before publication is the check; the same freshness.cjs also runs in verify' },
    { step: 'Deploy to Cloudflare Workers Static Assets', kind: 'exception', scope: 'post-merge only', reason: 'the publication action itself, not a check' },
    { step: 'Verify Cloudflare deployment', kind: 'exception', scope: 'post-merge only', reason: 'live-site verification: no deployed tree exists pre-merge, so no subset path is possible. Its requirements live in TRUSTED_TOOLING_SHA-pinned tooling — the failure class behind the 2026-12-25 stale-gate entries in scripts/pipeline-failure-log.md; a pin advance is a separate owner decision' },
    { step: 'Report telemetry allowlist registration pending (manual)', kind: 'exception', scope: 'post-merge only', reason: 'reporting step (step summary), not a check; runs last so it can never mask a verification failure' },
  ],
};

const NON_WORKFLOW_CHECKS = [
  {
    name: 'scripts/check-publication.cjs',
    scope: 'pre-push, manual (AGENTS.md publishing rule)',
    reason: 'scans the exact staged content and outbound text an agent is about to publish — a set CI never sees. Its behaviour is inventory-covered by publication-safety.test.cjs; the scan itself stays manual because its input is the act of publishing, not a tree',
  },
  {
    name: 'scripts/contract-report.cjs',
    scope: 'local, manual report (contract-first audit)',
    reason: 'report tool: prints the wired contract-first selection beside the frozen pre-Step-2 (legacy) selection for a given change set, and regenerates the per-contract width table from the declared scopes. It is never imported by the selector and changes no selection; the scopes it reads are inventory-covered by affected-tests.test.cjs, which is what CI runs',
  },
  {
    name: 'scripts/counting-lane-occlusion.cjs',
    scope: 'local, manual diagnostic',
    reason: 'standalone diagnostic script; its assertions live in the inventory as counting-lane-occlusion.test.cjs, which is what CI runs',
  },
  {
    name: 'scripts/floor-budgets.cjs',
    scope: 'local, required step of the affected silo subset (explore / power / quest / site areas)',
    reason: 'the floor-fire-hd8-v1 timing budgets need a real browser (jsdom cannot measure CPU time), so they run in the local real-browser rig under the profile in scripts/floor-profile.cjs, not in the workflow; their structural halves are inventory suites (explore-beat-cost, floor-discard, floor-absence). A CI browser step is a separate, later decision (it needs an approved pinned browser source under the download rules)',
  },
];

// Top-level-allowed entries with no single silo: the pin-blocked
// root assets and the truly-shared files (the gate's allowed list
// is assembled from every area file + this list).
const TOP_LEVEL_ALLOWED = [
// (b) Truly shared: whole-tree registries and the shared harness.
  { file: 'quest-test-harness.cjs', reason: 'truly shared: the quest suites\u2019 shared harness — every quest silo uses it, no single silo owns it' },
{ file: 'preview-scenario-drive.cjs', reason: 'truly shared: the preview catalog\u2019s shared driver — the preview suite and the regeneration script both drive the real app through it' },
{ file: 'preview-catalog.json', reason: 'truly shared: the preview scenario catalog data, read by the driver, the suite and the index-page generation at the root' },
{ file: 'twin-parity-registry.cjs', reason: 'truly shared: whole-tree registry, read across silos' },
{ file: 'stylesheet-parity-registry.cjs', reason: 'truly shared: whole-tree registry, read across silos' },
{ file: 'storage-registry.cjs', reason: 'truly shared: whole-tree registry, read across silos' },
{ file: 'pressable-registry.cjs', reason: 'truly shared: whole-tree registry, read across silos' },
{ file: 'ui-contracts.cjs', reason: 'truly shared: shared UI contracts used across silos' },
{ file: 'resize-observers.js', reason: 'truly shared: the one ResizeObserver creation wrapper — every page loads it at the slice root beside brand-footer.js, and the /test/ error trap reads its in-page registry' },
{ file: 'arrow-render.js', reason: 'truly shared: the one arrow construction — the inverse diagram\'s hand-drawn head drawn in the shaft\'s own path, consumed across silos (Power callout, inverse diagram, Word trace); no per-feature arrow forks' },
{ file: 'depth.css', reason: 'truly shared: the one depth-motion sheet — every gameplay surface (both Solve pages, Explore, gate, install, Word Solve) links it at the slice root, beside counting-base.css' },
{ file: 'holiday-pack-battery.cjs', reason: 'truly shared: cross-pack test battery tooling, not one pack\u2019s silo' },
{ file: 'android-glyph-guard.test.cjs', reason: 'truly shared: whole-tree glyph guard — scans every silo\u2019s UI source, no single silo owns it' },
{ file: 'floor-engine-age.test.cjs', reason: 'truly shared: whole-tree floor engine-age scan (floor-fire-hd8-v1) — scans every shipped root source for post-floor APIs, no single silo owns it' },
{ file: 'floor-absence.test.cjs', reason: 'truly shared: floor engine-age absence boots — boots every game page with the post-floor globals deleted, no single silo owns it' },
{ file: 'move-invitation-guard.test.cjs', reason: 'truly shared: whole-tree move-invitation lock — scans every shipped root source for the invitation literals and second writers, no single silo owns it' },
{ file: 'solve-stage.test.cjs', reason: 'truly shared: the Solve Stage guard \u2014 the spec/commit contract, the recorded-opening rotation deal (no specimen survives restore), the one-source scans (no firstPick side channel, one deal call per page, one gate releaser per page) with negative controls, and the cross-subject transition drives; no single silo owns it' },
{ file: 'solve-stage-math.test.cjs', reason: 'truly shared: the Solve Stage guard\u2019s math half (PR 2, split from solve-stage.test.cjs at the size cap) \u2014 the twins\u2019 one-source scans with negative controls, the planner-pick entry drive, the converted journey-entry (M1) drives, the inverse-stage commit-at-tap (F2) drive, and the sampled Next-transition atomicity drive; no single silo owns it' },
{ file: 'solve-handoff.test.cjs', reason: 'truly shared: the unified handoff guard \u2014 the advanceFrom mathPage contract (only a numbers caller writes the plan\u2019s mathPage), the one-source scan over every advanceFrom call site with negative controls, the Shapes pattern-visit exit drive (the 2026-12-30 defect: the exit retargeted numbers turns to the shapes page and the completed exercise was re-dealt), and the plan-return arrival over the stored snapshot; no single silo owns it' },
{ file: 'sound-state-pages.test.cjs', reason: 'truly shared: the truthful sound state on the real pages — the Count, Word and Shapes drives of sound-state.test.cjs\u2019s state model (healthy entry actually playing; song-missing, full-fail and locked-window arrivals rendered before any interaction; silent progression into a re-judged next exercise; the suspended start; the retry tap), split from the unit suite at the file cap; the reopened gate\u2019s scenario-link and first-tap drives live in sound-state-repro.test.cjs; no single silo owns it' },
{ file: 'sound-state-repro.test.cjs', reason: 'truly shared: the truthful sound state, the reopened gate (Repros #9/#10/#11, 2026-12-30) — the EXACT scenario links (Count arrival/fresh, Word arrival/rival, Shapes arrival) under a genuinely locked context, repeated, with and without a stale opening-song claim from a previous document in the tab (one deterministic judged outcome: failed, the failed exit, the note standing, the dashed ghost in the muted seat — never icon-on over a song never attempted), the first-tap re-judgement (a locked natural entry judged failed clears to ready on the unlocking tap, its own clip sounding, the note retired), and the visible loading state (un-mute/retry taps show LOADING from the tap, land WORKING only on demonstrated playback, and fall back to OFF); split from sound-state-pages.test.cjs at the file cap; no single silo owns it' },
{ file: 'sound-state-recovery.test.cjs', reason: 'truly shared: the truthful sound state, recovery (Repros #12\u2013#17, 2026-12-30) \u2014 the wedged-context drives: a context resume() will never run (the iOS interrupted shape; only replacement runs) on Count, Word and Shapes alike, where the un-mute/retry RESET (latch dropped, wedged contexts closed and replaced inside the gesture, channels re-derived) restores DEMONSTRATED playback in-page without a reload, repeatedly, the second time after a mid-page re-wedge and a full mute cycle; the playback heal on the real Word page (a demonstrably sounding letter clears a landed failed verdict with no tap on the icon, the note retiring and Hear again returning), the icon acting on what it shows (a mute only from the working display the heal restores), the first-tap un-mute standard from a true mute, and the session flow (page A\u2019s demonstrated playback writes the session proof; page B inherits WORKING \u2014 never OFF \u2014 with its own song locked out and its Start seat kept; a fresh Shapes page\u2019s first un-mute tap restores demonstrated playback); no single silo owns it' },
{ file: 'sound-state.test.cjs', reason: 'truly shared: the truthful sound state \u2014 the shared per-exercise state machine (ready/loading/failed/muted, the tap by state, recovery never un-muting, the first-tap re-judgement on any pointerdown), the detector (essential set, partial failure, the bound, superseded-key discard, same-key accumulation, per-exercise re-judgement), the song watch (started is not playing), and the probes\u2019 shapes (the null-handle rule at arrivals, the retry\u2019s load-plus-running-clock evidence, hasProbe); its real-page drives live in sound-state-pages.test.cjs and sound-state-repro.test.cjs; no single silo owns it' },
{ file: 'sound-reliability-twins.test.cjs', reason: 'truly shared: the sound-reliability drives on the quest twins (Matt, 2026-12-31) \u2014 the wedged-context drives on the real Addition and Cancellation pages (a context resume() will never run, the iOS interrupted shape; only the reset\u2019s close-and-replace recovers): the icon leaving WORKING once gestures meet demonstrably absent playback (the proof watch), the toggle tap taking the reset door out of the wedged state, three mute/unmute cycles across mid-page re-wedges each recovering on demonstrated playback only, and the owed opening song (a load-time arrival attempt that died against a never-running context sounds at the first unlocking gesture); the Solve pages\u2019 counterparts live in sound-state-recovery.test.cjs; no single silo owns it' },
{ file: 'arrival-controls.test.cjs', reason: 'truly shared: the arrival-controls guard — the ONE shared seat pattern (solve-framing.js) driven through every phase and mute state, the gate exits that need no Hear again tap, the effectiveMuted derivation (solve-sound.js), the one-source face scan, and the seat invariant with its negative controls; no single silo owns it' },
{ file: 'audio-arbitration.test.cjs', reason: 'truly shared: whole-tree audio arbitration guard \u2014 scans every shipped root source for playback primitives and fails on any outside its registered doors, no single silo owns it' },
{ file: 'celebration-sequence.test.cjs', reason: 'truly shared: the celebration-sequence guard \u2014 praise before the celebration song on every Solve page and every exercise, keyed off the commit contract (solve-party celebrateCommitted), driven on the Count and Word pages\u2019 real audio sources' },
{ file: 'song-yield.test.cjs', reason: 'truly shared: the song-yield guard — a tap’s sound fades the song (Matt, 2026-12-31): every Solve tap-to-hear dispatch yields through the one facade fadeMusic before its door speaks, pinned at the door on the Word, Count and Shapes pages and on the real audio sources for the settled Word and Shapes boards; no single silo owns it' },
{ file: 'celebration-scroll.test.cjs', reason: 'truly shared: the celebration scroll guarantee \u2014 the shared scrollToCelebration helper\u2019s geometry contract (span framing, pill clearance, reduced motion, measured no-ops) and the two commit doors\u2019 presentation framing (SolveParty.celebrateCommitted, WinSequence.presentRequired), driven under stubbed geometry; no single silo owns it' },
// Repo pointer: the workflow reads it at the root by contract.
  { file: 'PRODUCTION_SHA', reason: 'repo contract: the promotion pointer the workflow reads at the root' },
];

module.exports = {
  DIRECTORY_RULES, FULL_SUITE_FILES, PER_FILE_EXCEPTIONS,
  GATES, TYPE_GATE_FILES, WORKFLOW_STEPS, NON_WORKFLOW_CHECKS,
  TOP_LEVEL_ALLOWED, CONTRACT_LOGIC_FILES,
};
