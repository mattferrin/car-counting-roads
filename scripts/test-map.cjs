'use strict';
/* Test-selection map — the ONE inventory of checks, directory-scoped.
 *
 * Pipeline model (Matt, 2026-12-25; see scripts/TESTING.md "Pipeline
 * gating"): there is a single inventory of suites and gates. Pre-merge
 * CI runs the subset of that inventory whose scope a PR touches;
 * post-merge CI on main runs the complete inventory, in the same
 * commands, before anything deploys to /test/. Production promotion
 * requires main's full-inventory run green on the exact tree.
 *
 * This file is the single declared place where scope lives. Selection
 * is directory-first: real directories (scripts/*, audio/, art/,
 * test-helpers/, .github/) carry directory rules, and the flat repo
 * root — where game code and its suites are co-located in one
 * directory — is partitioned into declared subject AREAS. A suite
 * lives in the area of the page/flow it boots (integration suites are
 * marked `integration: true` in their area's notes below and in
 * TESTING.md); a suite whose subject is genuinely everywhere
 * (registries, global locks) belongs to the full-suite fallback class.
 *
 * FAIL-SAFE, by construction (enforced by affected-tests.test.cjs):
 *   - a changed file that resolves to nothing here selects the FULL
 *     inventory;
 *   - a change to the map, the selector, the runner, the workflows,
 *     the registries, the test harness, the assembler or any other
 *     shared infrastructure selects the FULL inventory;
 *   - every tracked file must resolve here (area, directory rule,
 *     per-file exception, docs class, or full-suite class) — a new
 *     unmapped file fails the lock suite.
 *
 * Per-file exceptions are the ONLY per-file entries, each with a
 * reason. Everything else is a directory rule or an area (prefix /
 * exact-name groups declared once, here).
 */

// ---------------------------------------------------------------------
// Areas: the root directory, partitioned by subject. `prefixes` match
// root file names; `files` are exact root file names. `suites` are the
// inventory items scoped to the area — the suites co-located with the
// subject at the root (same directory) whose subject this is.
// ---------------------------------------------------------------------
const AREAS = {
  addition: {
    prefixes: ['addition-'],
    files: ['strategic-moves.js'],
    suites: [
      'addition-layout.test.cjs', 'addition-moves.test.cjs',
      'addition-quest.test.cjs', 'addition-rendered.test.cjs',
      'addition-strategic-quest.test.cjs', 'addition-ui.test.cjs',
      'strategic-moves.test.cjs', 'strategic-quest.test.cjs',
      'bridging-moves.test.cjs', 'flexible-hierarchical-moves.test.cjs',
      'regrouping.test.cjs', 'regrouping-speech.test.cjs',
      'stylesheet-parity.test.cjs',
    ],
    // integration suites: addition-rendered, addition-strategic-quest,
    // addition-ui (they boot the addition quest page/flow).
  },
  cancellation: {
    prefixes: ['cancellation-'],
    files: [],
    suites: [
      'cancellation-board.test.cjs', 'cancellation-flight.test.cjs',
      'cancellation-garage.test.cjs',
      'cancellation-highlight.test.cjs', 'cancellation-layout.test.cjs',
      'cancellation-map.test.cjs', 'cancellation-quest.test.cjs',
      'cancellation-ui.test.cjs', 'stylesheet-parity.test.cjs',
      // Regrouping/bridging are taught across both operations; their
      // suites exercise the cancellation engine as the mirror case.
      'regrouping.test.cjs', 'bridging-moves.test.cjs',
    ],
  },
  counting: {
    prefixes: ['counting-'],
    // game.js is the counting movement model: test.cjs/test-themes.cjs
    // are its suites, wherever else it is also loaded.
    files: ['game.js'],
    suites: [
      'test.cjs', 'test-themes.cjs',
      'counting-layout.test.cjs', 'counting-plan.test.cjs',
      'counting-presentation.test.cjs', 'counting-voice.test.cjs',
      'counting-voice-recovery.test.cjs',
      'counting-audio-stall.test.cjs',
      'counting-lane-occlusion.test.cjs', 'number-trail.test.cjs',
    ],
  },
  quest: {
    // The twin Solve quests and everything they share. quest-* is a
    // prefix family, minus the harness exception below.
    prefixes: ['quest-'],
    files: [
      // depth.css: the one shared depth-motion sheet, linked by
      // both quest pages (and Explore/gate/install/Word Solve);
      // its behaviour is pinned by the quest celebration suites.
      'depth.css',
      'solve-clarity.css', 'quantity-annotations.css',
      'quantity-annotations.js', 'keypad-modal.css', 'win-sequence.js',
      // number-pad.css: the ONE keypad language's geometry,
      // single-source — linked by both quest pages (their
      // answer keypad) and by Count Solve (its digit pad).
      'number-pad.css',
      'prediction-engine.js', 'grouping.js', 'celebration-fallback.js',
      'road-controls.js', 'road-motion.js', 'road-transit.js',
      'road-scene.css', 'pattern-victories.js', 'pattern-units.js',
      'pattern-state.js', 'pattern-play.js',
      // The treasures engine is embedded in both quest pages (via
      // little-treasures-quest.js); quest suites exercise it there.
      'little-treasures.js',
      // Word Solve (2026-12-28): the third Solve page — a declared
      // subject variant of the shared Solve machinery, at the root
      // beside the twin quests it shares it with.
      'word-quest.html', 'word-quest.css', 'word-quest.js',
      'word-quest-celebration.js', 'word-quest-pattern.js', 'word-arrival.js', 'word-stage.js', 'reading-words.js',
      'reading-rotation.js', 'reading-session.js',
      'reading-decode.js', 'reading-trace-geometry.js', 'reading-naked.js', 'reading-alpha.js',
      'reading-glyph-centre.js',
      'reading-keyboard.js', 'reading-chant.js', 'reading-submit.js',
      'reading-voice-warm.js', 'reading-letter-channel.js', 'reading-plans.js', 'reading-voices.js', 'reading-word-clips.js',
      'reading-letter-clips.js',
      // Count Solve (2026-12-29): the fourth Solve page — the
      // counting subject variant of the same shared machinery,
      // at the root beside the pages it shares it with. (Its
      // counting-* modules also match the legacy counting area's
      // prefix; they are filed here, with their subject.)
      'count-quest.html', 'count-quest.css', 'count-quest.js',
      'count-pad.js', 'count-arrival.js', 'count-seed.js', 'count-next.js',
      'count-entry-display.js',
      // The Solve pages' shared framing gate (the one
      // song→question arbitration), loaded by both subject
      // pages ahead of their chant/arrival modules.
      'solve-framing.js',
      // The Solve subject pages' ONE paint door (the Solve
      // Stage), loaded by all three subject pages ahead of
      // their controllers.
      'solve-stage.js',
      // The unified Solve session's ONE scheduling policy (the
      // Solve Planner: the share/deadline table and the deal),
      // loaded by the game list and every Solve page ahead of
      // solve-session.js.
      'solve-planner.js',
      // The planner's one share/deadline table and guided
      // eligibility (the dealer's WHAT; solve-planner.js is
      // the HOW), loaded ahead of solve-planner.js everywhere.
      'solve-planner-table.js',
      // The Solve session's planner half (solve-session.js's
      // delegation target: standing deals, served-settling and
      // the premise doors), loaded right after solve-session.js
      // by the game list and every Solve page.
      'solve-plan.js',
      // The math twins' Solve Stage wiring (PR 2), loaded by
      // both quest pages ahead of their controllers.
      'quest-stage.js',
      // The universal submit rule's ONE ledger (wrong-submit
      // exclusion only — the hear-once book is retired),
      // consumed by Count Solve's pad and decoding,
      // Word Solve's decoding and Shape Solve.
      'solve-submit-ledger.js',
      'counting-bank.js', 'counting-session.js',
      'counting-decode.js', 'counting-voices.js', 'counting-cars.js',
      'counting-alpha.js',
      // The Solve subject pages' shared sound toggle and
      // celebration/exit-duties module (Word Solve + Count
      // Solve controllers both create them).
      'solve-sound.js', 'solve-party.js',
      // The Solve subject pages' shared per-exercise sound
      // detector (the essential-set judgement behind the
      // toggle's state), loaded beside the toggle.
      'solve-sound-judge.js',
      // The Solve subject pages' shared Pattern host binding
      // (solve-pattern-host.js), named per page by
      // word-quest-pattern.js / count-quest-pattern.js.
      'solve-pattern-host.js', 'count-quest-pattern.js',
      'shape-quest.html', 'shape-quest.css', 'shape-quest.js',
      'shape-quest-pattern.js', 'shape-stage.js',
      'shapes-bank.js', 'shapes-session.js', 'shapes-voices.js',
      'shape-quest-harness.cjs',
      // The icon sheet: count-quest.html links it (its banner
      // Next is an lt-icon), as the quest pages already did.
      'little-treasures.css',
    ],
    suites: [
      'quest-geometry.test.cjs', 'quest-grouping.test.cjs',
      'quest-prediction.test.cjs', 'quest-progression.test.cjs',
      'quest-completion.test.cjs', 'quest-review.test.cjs',
      'quest-preview.test.cjs', 'quest-preview-pattern.test.cjs',
      'quest-preview-planner.test.cjs', 'quest-preview-catalog.test.cjs',
      'parent-config.test.cjs', 'level-picker.test.cjs',
      'release-check.test.cjs',
      'quest-celebration.test.cjs', 'quest-super-mystery.test.cjs',
      'quest-audio-recovery.test.cjs', 'quest-clip-preload.test.cjs',
      'quest-audio-policy.test.cjs', 'unified-quest.test.cjs',
      'solve-clarity.test.cjs', 'stuck-next-recovery.test.cjs',
      'ten-in-one.test.cjs', 'still-ten.test.cjs',
      'here-to-stay.test.cjs', 'place-value-highlight.test.cjs',
      'boundary-landings.test.cjs', 'liveness-invariant.test.cjs',
      'phase-visibility.test.cjs', 'gate-clear.test.cjs',
      'durable-restore.test.cjs', 'idle-restore.test.cjs',
      'floor-discard.test.cjs', 'floor-absence.test.cjs',
      'celebration-next-at-start.test.cjs',
      'celebration-reliability.test.cjs',
      'celebration-container.test.cjs',
      'keypad-answer-speaker.test.cjs', 'keypad-digit-speech.test.cjs', 'keypad-modal.test.cjs',
      'song-list.test.cjs', 'song-window.test.cjs',
      'sound-spinner.test.cjs', 'opening-song-first-tap.test.cjs',
      'audio-load-retry.test.cjs', 'audio-load-settle.test.cjs',
      'find-out-why.test.cjs', 'look-again.test.cjs',
      'power-song.test.cjs', 'power-song-dominance.test.cjs', 'power-song-story.test.cjs',
      'grouping.test.cjs', 'grouping-transitions.test.cjs',
      'adaptive-patterns.test.cjs', 'pattern-victories.test.cjs',
      'pattern-play.test.cjs', 'pattern-stash.test.cjs',
      'pattern-rework.test.cjs', 'pattern-display.test.cjs',
      'pattern-undo-return.test.cjs', 'pattern-strip-face.test.cjs',
      'pattern-redo-reliability.test.cjs',
      'pattern-celebration.test.cjs', 'pattern-power.test.cjs',
      'pattern-inverse-visit.test.cjs',
      'pattern-single-celebration.test.cjs',
      'pattern-seasonal-reliability.test.cjs',
      'profiles-quest.test.cjs', 'approach-pause-fuse.test.cjs',
      'selector-geometry.test.cjs', 'number-trail.test.cjs',
      'road-scene.test.cjs', 'prediction-engine.test.cjs',
      'quantity-annotations.test.cjs', 'road-controls.test.cjs',
      'road-motion.test.cjs', 'road-transit-bounded-finish.test.cjs',
      'startup-resilience.test.cjs',
      // The whole-tree registry locks whose registered surface is the
      // quest machinery: shared-module bodies are hash-pinned in
      // twin-parity-registry, quest sheets in stylesheet-parity, and
      // storage keys in storage-registry. A quest change can break
      // any of them, so they are quest-scoped as well as tooling.
      'twin-parity.test.cjs', 'stylesheet-parity.test.cjs',
      'storage-registry.test.cjs', 'environment.test.cjs',
      'word-quest.test.cjs', 'word-quest-page.test.cjs',
      'word-quest-chant.test.cjs', 'word-quest-framing.test.cjs',
      'word-quest-keyboard.test.cjs', 'word-quest-pattern.test.cjs',
      'reading-bank.test.cjs',
      'reading-decode.test.cjs', 'reading-decode-check.test.cjs', 'reading-trace.test.cjs',
      'count-quest.test.cjs', 'counting-bank.test.cjs',
      'theme-leak-guard.test.cjs',
      'count-quest-pattern.test.cjs', 'count-quest-speech.test.cjs',
      'count-staged-entry.test.cjs',
      'count-submit-exclusion.test.cjs',
      'delete-visibility.test.cjs',
      'count-calculator-box.test.cjs',
      'counting-praise.test.cjs',
      'count-arrival.test.cjs', 'arrival-controls.test.cjs', 'audio-arbitration.test.cjs',
      'arrival-phases.test.cjs', 'arrival-phases-math.test.cjs',
      'sound-state.test.cjs', 'sound-state-pages.test.cjs', 'sound-state-repro.test.cjs',
      'sound-state-recovery.test.cjs', 'sound-reliability-twins.test.cjs',
      'solve-stage.test.cjs', 'solve-stage-math.test.cjs',
      'solve-planner.test.cjs',
      'solve-handoff.test.cjs',
      'solve-plan.test.cjs', 'solve-acceptance.test.cjs',
      'shapes-bank.test.cjs', 'shape-quest.test.cjs', 'shape-quest-hearing.test.cjs',
      'shape-quest-chant-voices.test.cjs',
      'celebration-sequence.test.cjs', 'celebration-scroll.test.cjs',
      'counting-alpha.test.cjs',
    ],
    // integration suites (boot one or both quest pages): quest-prediction,
    // quest-completion, quest-super-mystery, unified-quest, solve-clarity,
    // stuck-next-recovery, keypad-answer-speaker, profiles-quest.
  },
  explore: {
    prefixes: [],
    files: [
      'explore-engine.js', 'free-play-board.js',
      'free-play-controller.js', 'free-play-state.js', 'free-play.css',
      'free-play.html',
    ],
    suites: [
      'explore-engine.test.cjs', 'explore-controller.test.cjs',
      'explore-wave-freeze.test.cjs', 'explore-wave-spacing.test.cjs',
      'explore-beat-cost.test.cjs',
      'floor-discard-explore.test.cjs', 'floor-absence.test.cjs',
      'free-play.test.cjs', 'free-play-state.test.cjs',
      'selector-geometry.test.cjs', 'test-themes.cjs',
      'theme-switch.test.cjs',
    ],
  },
  inverse: {
    prefixes: ['inverse-'],
    files: [],
    suites: ['inverse-quest.test.cjs', 'inverse-highlight.test.cjs',
      'inverse-variety.test.cjs', 'inverse-cues.test.cjs',
      'inverse-cue-drives.test.cjs', 'inverse-dance-choreography.test.cjs',
      'inverse-colour-resting.test.cjs', 'inverse-arrow-geometry.test.cjs',
      'inverse-speak-scroll.test.cjs', 'inverse-resize.test.cjs'],
  },
  power: {
    prefixes: ['power-'],
    // The Power lesson interleaves with pattern invitations and the
    // quest range/progression machinery; the power suites exercise
    // these files in the lesson's context.
    files: ['pattern-victories.js', 'quest-range.js', 'quest-progression.js'],
    suites: [
      'power-final-box.test.cjs', 'power-flight-freeze.test.cjs',
      'power-next-iteration.test.cjs', 'power-resume.test.cjs',
      'power-speak-scroll.test.cjs', 'power-big-ten.test.cjs',
      'power-presentation-ledger.test.cjs', 'power-range.test.cjs',
      'floor-discard.test.cjs',
      'power-song.test.cjs', 'power-song-dominance.test.cjs', 'power-song-story.test.cjs',
      // The exhaustive range-contract property suite: quest-range.js
      // is declared in this area, and the suite pins its enumeration
      // together with the Power crossing pool drawn from it.
      'quest-range.test.cjs',
    ],
  },
  seasonal: {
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
      'pressable-contract.test.cjs', 'counting-lane-occlusion.test.cjs',
    ],
    gates: ['seasonal'],
  },
  site: {
    prefixes: [],
    files: [
      'index.html', 'games.html', 'games.js', 'profiles.js',
      'word-quest-settings.js',
      'settings-ui-kit.js', 'counting-settings-ui.js', 'settings-op-sections.js',
      'shapes-settings-ui.js',
      'solve-session.js', 'parent-games.js',
      'subject-badges.js',
      'parent-settings.js', 'dual-range.js', 'age-presets.js', 'parent-age.js',
      'adult-nav.css', 'adult-nav.js',
      'brand-footer.css', 'brand-footer.js', 'resize-observers.js', 'install.css',
      'install.html', 'install.js', 'privacy.html', 'no-zoom.js',
      'theme-switch.js', 'theme-vocab.js', 'play-controls.js', 'counting-worlds.css',
      'mathachoo-harmony.css', 'storybook.css', 'telemetry.js',
      'telemetry-ui.js', 'telemetry-registry.js', 'release-check.js',
      'app-icon-192.png', 'app-icon-512.png',
      'app-icon-maskable-512.png', 'apple-touch-icon.png',
      'favicon.ico', 'mathachoo-brand.svg', 'site.webmanifest',
      'screenshot-wide.png', 'screenshot-narrow.png',
      'og-image.png',
    ],
    suites: [
      'adult-nav.test.cjs', 'brand-footer.test.cjs',
      'resize-observers.test.cjs',
      'floor-absence.test.cjs',
      'branding.test.cjs', 'install.test.cjs',
      'level-picker.test.cjs', 'parent-config.test.cjs',
      'parent-settings-first-visit.test.cjs',
      'profiles.test.cjs', 'profiles-quest.test.cjs',
      'profiles-junk.test.cjs',
      'theme-switch.test.cjs', 'test-themes.cjs', 'no-zoom.test.cjs',
      'play-capacity.test.cjs',
      'navigation-terminology.test.cjs', 'visual-harmony.test.cjs',
      'interaction-grammar.test.cjs', 'environment.test.cjs',
      'release-check.test.cjs', 'telemetry.test.cjs',
      'telemetry-allowlist.test.cjs', 'banner-next-whites.test.cjs',
      'porcelain-controls.test.cjs', 'road-scene.test.cjs',
      'startup-resilience.test.cjs', 'pressable-contract.test.cjs',
      'selector-geometry.test.cjs', 'storage-registry.test.cjs',
      'gate-clear.test.cjs', 'song-list.test.cjs',
      'quest-clip-preload.test.cjs', 'audio-preload.test.cjs',
      'durable-restore.test.cjs', 'stuck-next-recovery.test.cjs',
      'little-treasures.test.cjs', 'unified-solve.test.cjs',
      'solve-subtitle.test.cjs', 'solve-handoff.test.cjs',
      'word-quest-settings.test.cjs', 'word-quest-settings-harmony.test.cjs',
      'word-quest-settings-games.test.cjs', 'settings-groups.test.cjs',
      'age-presets.test.cjs',
      'word-quest-integration.test.cjs', 'counting-settings.test.cjs',
      'theme-nouns.test.cjs', 'dual-range.test.cjs',
    ],
    gates: ['telemetry'],
    // integration suites: navigation-terminology, visual-harmony,
    // environment (they enumerate/boot the whole page set).
  },
  tooling: {
    // Suites whose subjects are the deployment/build tooling. Their
    // subject files are full-suite-class (below), so these suites run
    // pre-merge exactly when the fallback fires, and always post-merge.
    prefixes: [],
    files: [],
    suites: [
      'deployment-tooling.test.cjs', 'deployment-verification.test.cjs',
      'publication-safety.test.cjs', 'workflow.test.cjs',
      'assemble-pages.test.cjs', 'affected-tests.test.cjs',
      // Whole-tree registry locks: their subjects are the full-suite-
      // class registries, so they run pre-merge exactly when the
      // fallback fires, and always in the post-merge full inventory.
      'twin-parity.test.cjs', 'stylesheet-parity.test.cjs',
      'storage-registry.test.cjs', 'pressable-contract.test.cjs',
      'hygiene.test.cjs', 'android-glyph-guard.test.cjs',
      'move-invitation-guard.test.cjs',
      // The floor engine-age gates (floor-fire-hd8-v1, 2026-12-31):
      // the static too-new-API scan and the absence boots are
      // whole-tree by subject, like the glyph guard above.
      'floor-engine-age.test.cjs', 'floor-absence.test.cjs',
    ],
  },
};

// ---------------------------------------------------------------------
// Directory rules for real directories (repo-relative prefixes).
// `full: true` = any change under the prefix selects the full
// inventory. Otherwise the rule contributes suites/gates.
// ---------------------------------------------------------------------
const DIRECTORY_RULES = [
  { prefix: 'tooling/', suites: AREAS.tooling.suites, reason: 'tooling silo folder (first silo, 2026-12-25): suites whose subjects are the deployment/build tooling' },
  { prefix: '.github/', full: true, reason: 'workflow definitions gate everything' },
  { prefix: 'scripts/deployment/', full: true, reason: 'trusted deployment tooling' },
  { prefix: 'scripts/cloudflare/', full: true, reason: 'trusted deployment tooling' },
  { prefix: 'scripts/telemetry/', full: true, gates: ['telemetry'], reason: 'telemetry Worker + tooling (shared infrastructure)' },
  { prefix: 'scripts/seasonal/', suites: AREAS.seasonal.suites, gates: ['seasonal'], reason: 'seasonal build tooling; the seasonal gate verifies its output' },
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

// ---------------------------------------------------------------------
// Full-suite class: shared infrastructure. Any change to one of these
// files selects the FULL inventory pre-merge. This is the fallback
// class the spec names (registries, build, assembler, Worker, map,
// runner, workflows — the directory rules above cover the last four).
// ---------------------------------------------------------------------
const FULL_SUITE_FILES = [
  'PRODUCTION_SHA', // promotion pointer: a promotion PR always runs full
  'quest-test-harness.cjs', // shared suite harness (would match quest- prefix)
  'twin-parity-registry.cjs', // duplication registry (whole-tree)
  'stylesheet-parity-registry.cjs', // duplication registry (whole-tree)
  'storage-registry.cjs', // storage registry (whole-tree)
  'pressable-registry.cjs', // pressable registry (whole-tree)
  'ui-contracts.cjs', // shared UI contracts
  'holiday-pack-battery.cjs', // cross-pack test battery tooling
];

// Per-file exceptions: files a prefix/area rule would otherwise claim,
// re-routed, each with its reason. (quest-test-harness.cjs is claimed
// by the quest- prefix; it is excepted into the full-suite class.)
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
];

// ---------------------------------------------------------------------
// Top-level (flat root) gate — folders as silos (Matt, 2026-12-25).
//
// Files are being organized into folders that act as silos: a subject
// and the suites that cover it live together in the folder named for
// its area, and the folder is the subset unit. Enforcement is
// GRADUAL and DECOUPLED from ordinary fixes (Matt, 2026-12-25:
// "decouple the gates so the fixes land first"), and applies ONLY
// to files a change touches (the selector's own changed set — the
// delta files main brought in are NOT the PR author's touches and
// never trigger it):
//
//   - the check runs on BOTH the merge-base tree (before) and the
//     PR head tree (after), in parallel, and the PR fails only on
//     a violation present after that was not present before — so
//     in practice only a GENUINELY NEW top-level file (not on the
//     allowed list below) fails, with a message naming the silo
//     folder it belongs in;
//   - a file at the top level in BOTH trees passes, edited or not
//     — the flat files are grandfathered by the comparison itself
//     (the before tree is the baseline, computed fresh each PR),
//     an ordinary fix may touch one freely, and moving files into
//     silo folders happens ONLY in dedicated restructure PRs;
//   - a file deleted by the change, or moved out of the root by it,
//     is not at the top level in the resulting tree and never fails.
//   Backstop: main runs the full inventory after merge and
//   production promotion requires that full verify green, so
//   anything the comparison misses is caught on main first.
//
// The allowed list is short and explicit, one reason per entry, in
// the same exception style as WORKFLOW_STEPS. Two classes:
//   (a) PIN-BLOCKED (category 2): the file's deployed URL is public,
//       or the TRUSTED_TOOLING_SHA-pinned deployment tooling names
//       it at the root (the pinned verifier enumerates the slice
//       root's pages and checks named root assets; the pinned
//       assembler's sitemap names root pages). Moving one needs a
//       pin advance — a Matt-only decision — so it is allowed at
//       the top until that decision is taken, and a routine change
//       to it is never trapped by this gate.
//   (b) TRULY SHARED: whole-tree registries / the shared harness —
//       they belong to every silo, so they belong to none.
// Docs-class files (.md/.txt/.gitignore) are repo prose, handled by
// the docs class, and are not listed here.
// ---------------------------------------------------------------------
const TOP_LEVEL_ALLOWED = [
  // (a) Pin-blocked pages: public URLs, pinned verifier + assembler
  // name them at the slice root.
  { file: 'index.html', reason: 'pin-blocked: the home page — public URL; pinned verifier enumerates root pages and pinned assembler sitemap names it at root' },
  { file: 'games.html', reason: 'pin-blocked: public page URL; pinned verifier requires it at the slice root' },
  { file: 'addition-quest.html', reason: 'pin-blocked: public page URL; pinned verifier requires it at the slice root' },
  { file: 'cancellation-quest.html', reason: 'pin-blocked: public page URL; pinned verifier requires it at the slice root' },
  { file: 'free-play.html', reason: 'pin-blocked: public page URL; pinned verifier enumerates root pages' },
  { file: 'install.html', reason: 'pin-blocked: the shareable public install URL; pinned assembler sitemap names it at root' },
  { file: 'privacy.html', reason: 'pin-blocked: public page URL; pinned assembler sitemap names it at root' },
  { file: 'quest-celebration-preview.html', reason: 'pin-blocked: preview page enumerated with the root pages by the pinned verifier' },
  // (a) Pin-blocked root contract assets.
  { file: 'site.webmanifest', reason: 'pin-blocked: manifest at the root URL; pinned verifier checks it at the slice root' },
  { file: 'app-icon-192.png', reason: 'pin-blocked: manifest icon at a root URL; pinned verifier checks it at the slice root' },
  { file: 'app-icon-512.png', reason: 'pin-blocked: manifest icon at a root URL, part of the pinned root contract' },
  { file: 'app-icon-maskable-512.png', reason: 'pin-blocked: manifest icon at a root URL, part of the pinned root contract' },
  { file: 'apple-touch-icon.png', reason: 'pin-blocked: icon served from the root URL by platform convention; the pinned verifier enumerates root assets' },
  { file: 'favicon.ico', reason: 'pin-blocked: icon served from the root URL by platform convention; the pinned verifier enumerates root assets' },
  { file: 'og-image.png', reason: 'pin-blocked: referenced by absolute public URL (og:image); moving it is part of the pinned root contract' },
  { file: 'screenshot-wide.png', reason: 'pin-blocked: manifest screenshot at a root URL; pinned verifier checks it at the slice root' },
  { file: 'screenshot-narrow.png', reason: 'pin-blocked: manifest screenshot at a root URL; pinned verifier checks it at the slice root' },
  { file: 'release-check.js', reason: 'pin-blocked: pinned verifier checks it at the slice root; every page loads it at that path' },
  // (b) Truly shared: whole-tree registries and the shared harness.
  { file: 'quest-test-harness.cjs', reason: 'truly shared: the quest suites\u2019 shared harness — every quest silo uses it, no single silo owns it' },
  { file: 'shape-quest-harness.cjs', reason: 'quest silo suite harness at the root: the Shape Solve suites\u2019 shared page boot (HTML, script sources in load order, the JSDOM), required by the hearing and chant-voices suites, beside the suites it serves' },
  { file: 'quest-preview.js', reason: 'quest silo subject at the root: shared Quest module loaded by both Solve pages at the slice root path, beside every other quest-* module' },
  { file: 'quest-preview-early.js', reason: 'quest silo subject at the root: the preview fragment parser, split from quest-preview.js so both Solve pages can load it ahead of adult-nav.js, beside every other quest-* module' },
  { file: 'audio-load-retry.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Quest transport\'s wedged-load recovery)' },
  { file: 'audio-load-settle.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the counting transport\'s load-settle guarantee under Count and Shape Solve)' },
  { file: 'quest-preview.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject' },
  { file: 'quest-preview-pattern.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the preview kind=pattern state links, split from quest-preview.test.cjs at the size cap)' },
  { file: 'quest-preview-planner.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the preview kind=planner state links for the unified Solve planner, beside the kind=pattern split)' },
  { file: 'quest-preview-catalog.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the preview catalog and the generated dev-config index block, split from quest-preview.test.cjs at the size cap)' },
  { file: 'power-song.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subjects (the Power lesson and the shared song transport)' },
  { file: 'power-song-dominance.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Power lesson song\'s dominance over the move lifecycle, split from power-song.test.cjs at the size cap)' },
  { file: 'power-song-story.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Power lesson song\'s settled state after the story-layer step back — the stray-dancer fix and the green fix pinned, split from power-song.test.cjs at the size cap)' },
  { file: 'power-resume.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Power lesson resumed over a board restored mid-lesson — the panel starts at the question the board is on; the 2026-12-31 device freeze)' },
  { file: 'power-speak-scroll.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Power lesson\'s Speak tap frames the song\'s stage — the focal ten — when it starts the song; the 2026-12-31 tablet report)' },
  { file: 'inverse-speak-scroll.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the inverse pair\'s Speak framing — the board framed when, and only when, its replay song starts; pinned 2026-12-31 alongside the Power Speak-scroll fix)' },
  { file: 'power-big-ten.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Power lesson\'s big-10 callout — the green 10 in the right margin bracketing the focal ten from its moment through the second question, retired at the second answer, back at the settle; 2026-12-31)' },
  { file: 'preview-scenario-drive.cjs', reason: 'truly shared: the preview catalog\u2019s shared driver — the preview suite and the regeneration script both drive the real app through it' },
  { file: 'preview-catalog.json', reason: 'truly shared: the preview scenario catalog data, read by the driver, the suite and the index-page generation at the root' },
  { file: 'twin-parity-registry.cjs', reason: 'truly shared: whole-tree registry, read across silos' },
  { file: 'stylesheet-parity-registry.cjs', reason: 'truly shared: whole-tree registry, read across silos' },
  { file: 'storage-registry.cjs', reason: 'truly shared: whole-tree registry, read across silos' },
  { file: 'pressable-registry.cjs', reason: 'truly shared: whole-tree registry, read across silos' },
  { file: 'ui-contracts.cjs', reason: 'truly shared: shared UI contracts used across silos' },
  { file: 'resize-observers.js', reason: 'truly shared: the one ResizeObserver creation wrapper — every page loads it at the slice root beside brand-footer.js, and the /test/ error trap reads its in-page registry' },
  { file: 'resize-observers.test.cjs', reason: 'site silo suite: root with every other site suite, co-located with its subject (the named ResizeObserver registry and its no-raw-observer guard)' },
  { file: 'error-trap.test.cjs', reason: 'seasonal silo suite: root with every other suite, co-located with the /test/ error trap it boots from scripts/seasonal' },
  { file: 'depth.css', reason: 'truly shared: the one depth-motion sheet — every gameplay surface (both Solve pages, Explore, gate, install, Word Solve) links it at the slice root, beside counting-base.css' },
  { file: 'holiday-pack-battery.cjs', reason: 'truly shared: cross-pack test battery tooling, not one pack\u2019s silo' },
  { file: 'android-glyph-guard.test.cjs', reason: 'truly shared: whole-tree glyph guard — scans every silo\u2019s UI source, no single silo owns it' },
  { file: 'floor-engine-age.test.cjs', reason: 'truly shared: whole-tree floor engine-age scan (floor-fire-hd8-v1) — scans every shipped root source for post-floor APIs, no single silo owns it' },
  { file: 'floor-absence.test.cjs', reason: 'truly shared: floor engine-age absence boots — boots every game page with the post-floor globals deleted, no single silo owns it' },
  { file: 'floor-discard.test.cjs', reason: 'quest silo suite (floor discard/restore: the Power lesson simulated-discard cases, both operations): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'floor-discard-explore.test.cjs', reason: 'explore silo suite (floor discard/restore: Explore mid-count discard): root with every other explore suite' },
  { file: 'move-invitation-guard.test.cjs', reason: 'truly shared: whole-tree move-invitation lock — scans every shipped root source for the invitation literals and second writers, no single silo owns it' },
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
  // (c) Quest-silo subjects split out of pattern-play.js by the
  // size-cap shrink inside PR #132 (2026-12-25): the quest silo
  // folder does not exist yet (quest moves last, in its own
  // dedicated restructure PR), and both quest pages load these
  // by bare name alongside pattern-play.js, so they sit at the
  // root with it until that move.
  { file: 'pattern-units.js', reason: 'quest silo subject (pattern data + unit mathematics split from pattern-play.js, PR #132): root until the dedicated quest silo move; both quest pages load it by bare name' },
  { file: 'pattern-state.js', reason: 'quest silo subject (pattern state + serialization split from pattern-play.js, PR #132): root until the dedicated quest silo move; both quest pages load it by bare name' },
  { file: 'pattern-stash.test.cjs', reason: 'quest silo suite (display reads + stash model split from pattern-play.test.cjs by the PR #132 size-cap shrink): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'pattern-display.test.cjs', reason: 'quest silo suite (final-wireframe display scenarios split from pattern-rework.test.cjs by the PR #132 size-cap shrink): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'pattern-undo-return.test.cjs', reason: 'quest silo suite (the strip Undo return visit, 2026-12-27 — the fat-finger trip back to the pattern step and the same-exercise resume): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'pattern-strip-face.test.cjs', reason: 'quest silo suite (the strip return button\u2019s hit-testing and face metrics through the real CSS cascade, split from pattern-undo-return.test.cjs at the size cap): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'pattern-redo-reliability.test.cjs', reason: 'quest silo suite (the cancelled-stash paths into the strip return\u2019s Redo face, split from pattern-undo-return.test.cjs at the size cap): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'pattern-celebration.test.cjs', reason: 'quest silo suite (pattern celebration on landing — the practice/transfer completion pin, PR #138): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'pattern-power.test.cjs', reason: 'quest silo suite (Power of Ten in the pattern process — selection before the lesson + celebration on a Power landing): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'pattern-inverse-visit.test.cjs', reason: 'quest silo suite (pattern process uniformity — the visit follows the inverse-scheduling win, the pair interior stays visit-free): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'pattern-seasonal-reliability.test.cjs', reason: 'quest silo suite (seasonal pattern icons never render blank — cold-load fallback, late-pack re-render, season turn, the Lunar row, and the no-pick Next pin): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'inverse-cues.test.cjs', reason: 'quest silo suite (inverse stage cues — wiring + shared-transport discipline for the pair\'s label/phrase songs): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'inverse-cue-drives.test.cjs', reason: 'quest silo suite (inverse stage cues — full-page pair drives for both orders, resume and supersession): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'inverse-dance-choreography.test.cjs', reason: 'quest silo suite (inverse end replay arrow dance — colour gate, song-start anchor, hop-arrow chains, both-copies answer glows, direct label arrows, end fade, tap-stop freeze, ones=2 hold, reduced motion, and the line-time table pin against the transport slice tables): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'inverse-colour-resting.test.cjs', reason: 'quest silo suite (inverse compare colouring resting state — the real linked cascade\'s computed background/transform before, during and after a full replay): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'inverse-arrow-geometry.test.cjs', reason: 'quest silo suite (inverse replay arrow geometry — the drawn arrows stay in the layout\'s reserved gutter, inside the lane and clear of the digits at 320/360/390px board widths): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'inverse-resize.test.cjs', reason: 'quest silo suite (inverse board ResizeObserver loop guard — the watcher schedules layout on an animation frame, never synchronously; the 2026-12-31 device error): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'quest-range.test.cjs', reason: 'quest silo suite (the range contract, exhaustively — every range x both operations: the legal enumeration, draws, Power specs and the inverse pool): root until the dedicated quest silo move, with every other quest suite' },
  { file: 'parent-settings-first-visit.test.cjs', reason: 'site silo suite (Parental settings restructure + first-visit direction, 2026-12-27): root until the dedicated site silo move, with every other gate suite' },
  { file: 'profiles-junk.test.cjs', reason: 'site silo suite (the normalizeConfig junk-input contract attack — generated and legacy-fixture inputs, output contract, idempotence, save/load round-trip): root until the dedicated site silo move, with every other site suite' },
  { file: 'word-quest.html', reason: 'pin-blocked: page URL — the Word Solve page, reached on the test slice by its state links; the pinned assembler enumerates root pages and requires it at the slice root' },
  { file: 'word-quest.css', reason: 'quest silo subject at the root: the Word Solve page sheet, loaded by word-quest.html at the slice root path, beside every other quest sheet' },
  { file: 'word-quest.js', reason: 'quest silo subject at the root: the Word Solve page controller, loaded by word-quest.html at the slice root path, beside every other quest module' },
  { file: 'word-quest-celebration.js', reason: 'quest silo subject at the root: the Word Solve page\u2019s binding to the shared QuestCelebration system, loaded by word-quest.html at the slice root path' },
  { file: 'word-quest-pattern.js', reason: 'quest silo subject at the root: the Word Solve page\u2019s binding to the shared Solve session\u2019s Pattern strand (the PowerTen host, the win settlement, the pattern entry), loaded by word-quest.html at the slice root path' },
  { file: 'reading-words.js', reason: 'quest silo subject at the root: the Word Solve word bank and keyboard data, loaded by word-quest.html at the slice root path' },
  { file: 'reading-rotation.js', reason: 'quest silo subject at the root: the Word Solve rotation engine, loaded by word-quest.html at the slice root path' },
  { file: 'reading-session.js', reason: 'quest silo subject at the root: the Word Solve session setup and state-link parser, loaded by word-quest.html at the slice root path' },
  { file: 'reading-decode.js', reason: 'quest silo subject at the root: the Word Solve decoding encounters, loaded by word-quest.html at the slice root path' },
  { file: 'reading-trace-geometry.js', reason: 'quest silo subject at the root: the Word Solve decoding trace’s pure geometry (glyph edge anchors, bowed hop paths, points along them), split from reading-decode.js at the size cap in the reading-glyph-centre.js shape, loaded by word-quest.html at the slice root path' },
  { file: 'reading-naked.js', reason: 'quest silo subject at the root: the Word Solve naked-word capstone, loaded by word-quest.html at the slice root path' },
  { file: 'reading-alpha.js', reason: 'quest silo subject at the root: the Word Solve post-answer alphabet line, loaded by word-quest.html at the slice root path' },
  { file: 'reading-glyph-centre.js', reason: 'quest silo subject at the root: the Word Solve glyph centring (boxed letters centred on their measured ink, one treatment for the .q boxes and the decoding lit highlight), loaded by word-quest.html at the slice root path' },
  { file: 'reading-keyboard.js', reason: 'quest silo subject at the root: the Word Solve keyboard surface and case machine (the board renders as a pure reflection of encounter state), loaded by word-quest.html at the slice root path' },
  { file: 'reading-chant.js', reason: 'quest silo subject at the root: the Word Solve chant — its dispatch, session framing gate, first-tap rescue and Hear again replay (split from word-quest.js at the size cap), loaded by word-quest.html at the slice root path' },
  { file: 'word-arrival.js', reason: 'quest silo subject at the root: the Word Solve session arrival binding — the cover, the opening-song claim for the first encounter, and the deal (split from word-quest.js at the size cap; the arrival factory itself is reading-chant.js\u2019s, Count\u2019s one-button lifecycle on the shared framing gate), loaded by word-quest.html at the slice root path' },
  { file: 'reading-submit.js', reason: 'quest silo subject at the root: the Word Solve separate submit — the hear/preview half of both operations and the check button that answers (taps only hear; the submit is the answer, 2026-12-30), loaded by word-quest.html at the slice root path' },
  { file: 'reading-voices.js', reason: 'quest silo subject at the root: the Word Solve chant voices (the word bank\u2019s canonical clips, alternating girl/guy), loaded by word-quest.html at the slice root path' },
  { file: 'reading-voice-warm.js', reason: 'quest silo subject at the root: the Word Solve chant channel\u2019s warming half (split from reading-voices.js at the size cap), loaded by word-quest.html at the slice root path' },
  { file: 'reading-letter-channel.js', reason: 'quest silo subject at the root: the Word Solve chant channel\u2019s letter-clip half (split from reading-voices.js at the size cap), loaded by word-quest.html at the slice root path' },
  { file: 'reading-plans.js', reason: 'quest silo subject at the root: the Word Solve chant channel\u2019s plan builders (split from reading-voices.js at the size cap), loaded by word-quest.html at the slice root path' },
  { file: 'reading-word-clips.js', reason: 'quest silo subject at the root: the Word Solve chant clip manifest (generated by scripts/generate-word-clips.py — which of the 3-sound bank\u2019s canonical clips passed the Whisper gate), loaded by word-quest.html at the slice root path' },
  { file: 'reading-letter-clips.js', reason: 'quest silo subject at the root: the Word Solve letter clip manifest (generated by scripts/generate-letter-clips.py \u2014 which letter sounds and letter names passed the Whisper gate), loaded by word-quest.html at the slice root path' },
  { file: 'word-quest.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Word Solve page)' },
  { file: 'word-quest-page.test.cjs', reason: 'quest silo suite (the Word Solve page itself: arrival and state-link semantics, settings-shaped sessions, free case keys, the Back anchor, the state-link catalog — split from word-quest.test.cjs at the size cap): root with every other quest suite, co-located with its subject' },
  { file: 'word-quest-chant.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Word Solve chant, its voices and its alpha line)' },
  { file: 'word-quest-framing.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Word Solve session framing — opening song, first-encounter announcement — and the Hear again audio interrupt)' },
  { file: 'word-quest-keyboard.test.cjs', reason: 'quest silo suite (the Word Solve keyboard state: Hear again state fidelity, the completion board treatment and the Shift/Caps case machine — split from word-quest.test.cjs at the size cap): root with every other quest suite, co-located with its subject' },
  { file: 'word-quest-pattern.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (Pattern woven into Word Solve sessions: the shared strand, counter and celebration)' },
  { file: 'celebration-container.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the shared celebration container in quest-celebration.css — no page sheet may grow its own)' },
  { file: 'reading-bank.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Word Solve bank)' },
  { file: 'reading-decode.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (Word Solve decoding)' },
  { file: 'reading-decode-check.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the decoding selected-picture check, split from reading-decode.test.cjs at the size cap)' },
  { file: 'reading-trace.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the decoding arrow trace)' },
  { file: 'count-quest.html', reason: 'pin-blocked: page URL — the Count Solve page, reached on the test slice by its state links; the pinned assembler enumerates root pages and requires it at the slice root' },
  { file: 'count-quest.css', reason: 'quest silo subject at the root: the Count Solve page sheet, loaded by count-quest.html at the slice root path, beside every other quest sheet' },
  { file: 'count-quest.js', reason: 'quest silo subject at the root: the Count Solve page controller, loaded by count-quest.html at the slice root path, beside every other quest module' },
  { file: 'counting-bank.js', reason: 'quest silo subject at the root: the Count Solve number bank (names, the counted sequence, the chant as data, rivals), loaded by count-quest.html and by the gate (for the settings examples) at the slice root path' },
  { file: 'counting-session.js', reason: 'quest silo subject at the root: the Count Solve session setup and state-link parser, loaded by count-quest.html at the slice root path' },
  { file: 'counting-decode.js', reason: 'quest silo subject at the root: the Count Solve decoding encounters, loaded by count-quest.html at the slice root path' },
  { file: 'counting-voices.js', reason: 'quest silo subject at the root: the Count Solve chant voices (the Quests\u2019 canonical number sprites, alternating boy/girl), loaded by count-quest.html at the slice root path' },
  { file: 'solve-sound.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 shared sound toggle (the app\u2019s sound-button contract + the mute duties), loaded by word-quest.html and count-quest.html at the slice root path' },
  { file: 'solve-sound-judge.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 ONE shared per-exercise sound detector (the essential-set judgement behind solve-sound.js\u2019s state: the dealt exercise\u2019s song + chant/question + feedback clips, judged at every deal on a bound, a suspended song start counted as failed), loaded by word-quest.html, count-quest.html and shape-quest.html at the slice root path' },
  { file: 'counting-cars.js', reason: 'quest silo subject at the root: the Count Solve car-group builder (one quantity of cars for the encoding given and decoding choices, hue by place value), loaded by count-quest.html at the slice root path' },
  { file: 'count-seed.js', reason: 'quest silo subject at the root: Count Solve\u2019s completion seed (the ribbon state links\u2019 boot: no arrival, the seeded encounter completed through the correct door), loaded by count-quest.html at the slice root path' },
  { file: 'count-next.js', reason: 'quest silo subject at the root: Count Solve\u2019s party present and Next door (the win\u2019s settle-and-present glue and the road onward: pattern visit, unified handoff, next turn), loaded by count-quest.html at the slice root path' },
  { file: 'counting-alpha.js', reason: 'quest silo subject at the root: the Count Solve number ribbon (the alphabet line\u2019s analogue: the neighbouring-numbers window behind a committed number, on reading-alpha.js\u2019s mirrored walk-and-nudge mechanism, negatives spun around zero), loaded by count-quest.html at the slice root path' },
  { file: 'counting-alpha.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count Solve number ribbon and zero-serving: the window, the mirrored signs, the loose walk and the nudge overlap rule under stubbed geometry, the empty scene and the empty chip)' },
  { file: 'settings-ui-kit.js', reason: 'site silo subject at the root: the Parental Settings panel\u2019s shared UI pieces (element builder, switch, badge, category card, operation row/section, sync bridge) as one factory, loaded by index.html and games.html at the slice root path' },
  { file: 'counting-settings-ui.js', reason: 'site silo subject at the root: Count Solve\u2019s Parental Settings sections (the counting pair inside Numbers) as one factory over the settings UI kit, loaded by index.html and games.html at the slice root path' },
  { file: 'shape-quest.html', reason: 'pin-blocked: page URL — the Shape Solve page, reached on the test slice by its state links; the pinned assembler enumerates root pages and requires it at the slice root' },
  { file: 'shape-quest.css', reason: 'quest silo subject at the root: the Shape Solve page sheet, loaded by shape-quest.html at the slice root path, beside every other quest sheet' },
  { file: 'shape-quest.js', reason: 'quest silo subject at the root: the Shape Solve page controller, loaded by shape-quest.html at the slice root path, beside every other quest module' },
  { file: 'shape-quest-pattern.js', reason: 'quest silo subject at the root: Shape Solve’s thin naming wrapper over solve-pattern-host.js, loaded by shape-quest.html at the slice root path' },
  { file: 'shapes-bank.js', reason: 'quest silo subject at the root: the Shapes bank (the nine Stage 1 shapes as data: silhouettes, countable attributes, rivals, the chant as data), loaded by shape-quest.html at the slice root path' },
  { file: 'shapes-session.js', reason: 'quest silo subject at the root: the Shapes session setup and state-link parser, loaded by shape-quest.html at the slice root path' },
  { file: 'shapes-voices.js', reason: 'quest silo subject at the root: the Shapes chant voices (canonical shape-name clips or silence, the counted middle on the canonical number sprites), loaded by shape-quest.html at the slice root path' },
  { file: 'shapes-bank.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Shapes bank)' },
  { file: 'shape-quest.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Shape Solve page)' },
  { file: 'shape-quest-hearing.test.cjs', reason: 'quest silo suite (the Shape Solve page\u2019s hearing-never-ends pins: speech counted at the Shapes voice door, the spent choice\u2019s repeatable hearing, and the canonical shape-name clip inventory \u2014 split from shape-quest.test.cjs at the size cap): root with every other quest suite, co-located with its subject' },
  { file: 'shape-quest-chant-voices.test.cjs', reason: 'quest silo suite (the Shape Solve chant\u2019s two-voice pins, Matt 2026-12-31: phrases and pacing counted at the shared counting transport \u2014 the no-count shapes\u2019 successive wholes get the pause and the other voice, the counting shapes\u2019 chant is untouched, and the chain settles with sound on and off): root with every other quest suite, co-located with its subject' },
  { file: 'settings-op-sections.js', reason: 'site silo subject at the root: the Arithmetic and Words operation-section builders for Parental Settings as one factory over the settings UI kit, loaded by index.html at the slice root path' },
  { file: 'shapes-settings-ui.js', reason: 'site silo subject at the root: Shape Solve\u2019s Parental Settings sections (the Shapes pair: find the shape, find the name) as one factory over the settings UI kit, loaded by index.html at the slice root path' },
  { file: 'theme-vocab.js', reason: 'site silo subject at the root: the themes\u2019 own vocabulary (each world\u2019s countable-object nouns — thing/things/thingsTitle) as one declaration, read by the Parental Settings copy that names the world\u2019s objects, loaded by index.html and games.html at the slice root path' },
  { file: 'solve-party.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 shared celebration binding + exit stop-duties (pagehide/visibilitychange), loaded by word-quest.html and count-quest.html at the slice root path' },
  { file: 'solve-pattern-host.js', reason: 'quest silo subject at the root: the Solve subject pages\u2019 ONE shared Pattern host binding (the PowerTen host over the shared session + the shared pattern entry), loaded by word-quest.html and count-quest.html at the slice root path' },
  { file: 'count-quest-pattern.js', reason: 'quest silo subject at the root: Count Solve\u2019s thin naming wrapper over solve-pattern-host.js, loaded by count-quest.html at the slice root path' },
  { file: 'count-quest-pattern.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (Pattern woven into Count Solve sessions: the shared strand, counter and celebration, state-by-state against Numbers)' },
  { file: 'count-quest.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count Solve page, its unified-plan arrival/handoff, and the one-Solve game list)' },
  { file: 'theme-leak-guard.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the theme-leak guard: the parent configuration\u2019s world reaches first paint, Count Solve\u2019s objects and labels, the shared Back artwork and the game-list card)' },
  { file: 'count-quest-speech.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count Solve speech door: one utterance at a time, the tap-result lock and the transition stop)' },
  { file: 'count-staged-entry.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (Count Solve staged big-number entry, serving legality against the configured span, and the one keypad language shared with the arithmetic keypad)' },
  { file: 'keypad-digit-speech.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the arithmetic keypad\u2019s digit speech: every digit tap speaks its own name through the canonical door, repeats and capped taps included, Delete silent, Enter unchanged)' },
  { file: 'count-calculator-box.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count Solve calculator box: the boxed pad, the entry strip repeating the equation\u2019s slots from the same state, the strip\u2019s Hear again seat on the one replay, the keys\u2019 unshrunk scale, exploratory taps staying free)' },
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
  { file: 'count-submit-exclusion.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count entry package: clear-on-wrong-submit and auto-replace as separate pins, wrong-value exclusion in both deal shapes and decoding, hearing never ends on the pad keys and the spent decoding chip, the ledger exclusion-only with the hear-once book retired, Delete and first-submit scoring unchanged)' },
  { file: 'delete-visibility.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (Delete-visibility, Matt 2026-12-31: the Delete key as Enter\u2019s mirror on the only two pads that carry one \u2014 the arithmetic dialog via quest-keypad.js renderKeypad and the Count pad via count-pad.js, the mermaid counting exercise being the same pad \u2014 present only while an entry stands to delete, absent while empty, standing small and disabled with the pad on a settled board, the spent-value deletability pin, and the audit scan pinning that no other surface carries a Delete key)' },
  { file: 'word-stage.js', reason: 'quest silo subject at the root: Word Solve\u2019s Solve Stage wiring + unified handoff (split from word-quest.js at the size cap), loaded by word-quest.html at the slice root path' },
  { file: 'shape-stage.js', reason: 'quest silo subject at the root: Shape Solve\u2019s Solve Stage wiring + unified handoff (split from shape-quest.js at the size cap), loaded by shape-quest.html at the slice root path' },
  { file: 'solve-stage.test.cjs', reason: 'truly shared: the Solve Stage guard \u2014 the spec/commit contract, the recorded-opening rotation deal (no specimen survives restore), the one-source scans (no firstPick side channel, one deal call per page, one gate releaser per page) with negative controls, and the cross-subject transition drives; no single silo owns it' },
  { file: 'solve-stage-math.test.cjs', reason: 'truly shared: the Solve Stage guard\u2019s math half (PR 2, split from solve-stage.test.cjs at the size cap) \u2014 the twins\u2019 one-source scans with negative controls, the planner-pick entry drive, the converted journey-entry (M1) drives, the inverse-stage commit-at-tap (F2) drive, and the sampled Next-transition atomicity drive; no single silo owns it' },
  { file: 'solve-handoff.test.cjs', reason: 'truly shared: the unified handoff guard \u2014 the advanceFrom mathPage contract (only a numbers caller writes the plan\u2019s mathPage), the one-source scan over every advanceFrom call site with negative controls, the Shapes pattern-visit exit drive (the 2026-12-30 defect: the exit retargeted numbers turns to the shapes page and the completed exercise was re-dealt), and the plan-return arrival over the stored snapshot; no single silo owns it' },
  { file: 'count-arrival.js', reason: 'quest silo subject at the root: Count Solve\u2019s session arrival (the opening song, then the question, then the input \u2014 Start once, then Hear again on the one question button), loaded by count-quest.html at the slice root path' },
  { file: 'count-arrival.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count Solve arrival drives: song\u2192question ordering on the sources, the Start handoff, the speaking cue, the input reveal, the replay lock, the state-link holds)' },
  { file: 'sound-state-pages.test.cjs', reason: 'truly shared: the truthful sound state on the real pages — the Count, Word and Shapes drives of sound-state.test.cjs\u2019s state model (healthy entry actually playing; song-missing, full-fail and locked-window arrivals rendered before any interaction; silent progression into a re-judged next exercise; the suspended start; the retry tap), split from the unit suite at the file cap; the reopened gate\u2019s scenario-link and first-tap drives live in sound-state-repro.test.cjs; no single silo owns it' },
  { file: 'sound-state-repro.test.cjs', reason: 'truly shared: the truthful sound state, the reopened gate (Repros #9/#10/#11, 2026-12-30) — the EXACT scenario links (Count arrival/fresh, Word arrival/rival, Shapes arrival) under a genuinely locked context, repeated, with and without a stale opening-song claim from a previous document in the tab (one deterministic judged outcome: failed, the failed exit, the note standing, the dashed ghost in the muted seat — never icon-on over a song never attempted), the first-tap re-judgement (a locked natural entry judged failed clears to ready on the unlocking tap, its own clip sounding, the note retired), and the visible loading state (un-mute/retry taps show LOADING from the tap, land WORKING only on demonstrated playback, and fall back to OFF); split from sound-state-pages.test.cjs at the file cap; no single silo owns it' },
  { file: 'sound-state-recovery.test.cjs', reason: 'truly shared: the truthful sound state, recovery (Repros #12\u2013#17, 2026-12-30) \u2014 the wedged-context drives: a context resume() will never run (the iOS interrupted shape; only replacement runs) on Count, Word and Shapes alike, where the un-mute/retry RESET (latch dropped, wedged contexts closed and replaced inside the gesture, channels re-derived) restores DEMONSTRATED playback in-page without a reload, repeatedly, the second time after a mid-page re-wedge and a full mute cycle; the playback heal on the real Word page (a demonstrably sounding letter clears a landed failed verdict with no tap on the icon, the note retiring and Hear again returning), the icon acting on what it shows (a mute only from the working display the heal restores), the first-tap un-mute standard from a true mute, and the session flow (page A\u2019s demonstrated playback writes the session proof; page B inherits WORKING \u2014 never OFF \u2014 with its own song locked out and its Start seat kept; a fresh Shapes page\u2019s first un-mute tap restores demonstrated playback); no single silo owns it' },
  { file: 'sound-state.test.cjs', reason: 'truly shared: the truthful sound state \u2014 the shared per-exercise state machine (ready/loading/failed/muted, the tap by state, recovery never un-muting, the first-tap re-judgement on any pointerdown), the detector (essential set, partial failure, the bound, superseded-key discard, same-key accumulation, per-exercise re-judgement), the song watch (started is not playing), and the probes\u2019 shapes (the null-handle rule at arrivals, the retry\u2019s load-plus-running-clock evidence, hasProbe); its real-page drives live in sound-state-pages.test.cjs and sound-state-repro.test.cjs; no single silo owns it' },
  { file: 'explore-beat-cost.test.cjs', reason: 'explore silo suite: root with every other explore suite, co-located with its subject (the per-beat cost contract on the real Explore page — snapshot geometry derived from the board\u2019s own placement records with zero per-unit measurement during a move, the move landing exactly; plus the Object.hasOwn hardening drives: the page booting and playing with the API absent, and the too-new-API scan over shipped sources)' },
  { file: 'sound-reliability-twins.test.cjs', reason: 'truly shared: the sound-reliability drives on the quest twins (Matt, 2026-12-31) \u2014 the wedged-context drives on the real Addition and Cancellation pages (a context resume() will never run, the iOS interrupted shape; only the reset\u2019s close-and-replace recovers): the icon leaving WORKING once gestures meet demonstrably absent playback (the proof watch), the toggle tap taking the reset door out of the wedged state, three mute/unmute cycles across mid-page re-wedges each recovering on demonstrated playback only, and the owed opening song (a load-time arrival attempt that died against a never-running context sounds at the first unlocking gesture); the Solve pages\u2019 counterparts live in sound-state-recovery.test.cjs; no single silo owns it' },
  { file: 'arrival-controls.test.cjs', reason: 'truly shared: the arrival-controls guard — the ONE shared seat pattern (solve-framing.js) driven through every phase and mute state, the gate exits that need no Hear again tap, the effectiveMuted derivation (solve-sound.js), the one-source face scan, and the seat invariant with its negative controls; no single silo owns it' },
  { file: 'arrival-phases.test.cjs', reason: 'truly shared: the Arrival Phases pins (F1-F12, 2026-12-31) on the subject pages — the pattern visit as the universal arrival (the opening song on the visit and only there, no exercise during Pick, Next stops the song and the Ask runs in quiet, no Start anywhere), the entry visits on Count, Word and Shapes, the sound-off edge and the direct-entry deal; no single silo owns it' },
  { file: 'arrival-phases-math.test.cjs', reason: 'truly shared: the Arrival Phases pins on the arithmetic pages — the visit song on entry and post-win visits, the quiet deal, Power of Ten Q1 arriving already open after a visit, the resume straight to Play, and the inverse pair dealt only through its visit; no single silo owns it' },
  { file: 'audio-arbitration.test.cjs', reason: 'truly shared: whole-tree audio arbitration guard \u2014 scans every shipped root source for playback primitives and fails on any outside its registered doors, no single silo owns it' },
  { file: 'celebration-sequence.test.cjs', reason: 'truly shared: the celebration-sequence guard \u2014 praise before the celebration song on every Solve page and every exercise, keyed off the commit contract (solve-party celebrateCommitted), driven on the Count and Word pages\u2019 real audio sources' },
  { file: 'celebration-scroll.test.cjs', reason: 'truly shared: the celebration scroll guarantee \u2014 the shared scrollToCelebration helper\u2019s geometry contract (span framing, pill clearance, reduced motion, measured no-ops) and the two commit doors\u2019 presentation framing (SolveParty.celebrateCommitted, WinSequence.presentRequired), driven under stubbed geometry; no single silo owns it' },
  { file: 'number-pad.css', reason: 'quest silo subject at the root: the ONE keypad language\u2019s geometry (calculator order, the 1.5x corner zero, backspace/check seats), single-source for Count Solve\u2019s digit pad and both arithmetic quests\u2019 answer keypad, loaded by all three pages at the slice root path' },
  { file: 'count-entry-display.js', reason: 'quest silo subject at the root: Count Solve\u2019s entry display (the equation\u2019s slots and the calculator box\u2019s entry-strip repeat, rendered from the one encounter state), loaded by count-quest.html at the slice root path' },
  { file: 'count-pad.js', reason: 'quest silo subject at the root: the Count Solve encoding digit pad (both entry modes: direct commit and staged composition) as a factory over the page controller\u2019s live state, loaded by count-quest.html at the slice root path' },
  { file: 'counting-bank.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count Solve bank)' },
  { file: 'counting-praise.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the Count Solve praise rebalance: praise exclusive to the correct answer, a wrong pick\u2019s name the whole of its feedback, the vouched slices pinned byte-for-byte)' },
  { file: 'counting-settings.test.cjs', reason: 'site silo suite (the counting pair inside the Parental Settings Numbers category + its persisted spans and switches): root until the dedicated site silo move, with every other site suite' },
  { file: 'theme-nouns.test.cjs', reason: 'site silo suite (the theme-noun guard: settings copy reads the world\u2019s nouns from theme-vocab.js and follows the world toggle live): root until the dedicated site silo move, with every other site suite' },
  { file: 'solve-session.js', reason: 'site silo subject (the picker capability registry and the unified Solve session plan, loaded by the game list, the gate, and the Solve pages at the slice root): root until the dedicated site silo move' },
  { file: 'parent-games.js', reason: 'site silo subject (the Parental Settings Games list (per-game toggles over derived eligibility), Subjects row chips and Solve description — gate only, driven by word-quest-settings.js at the slice root beside it): root until the dedicated site silo move' },
  { file: 'unified-solve.test.cjs', reason: 'site silo suite (the unified Solve picker: the capability-registry truth table, the one Solve card and its art, and the session plan dealing): root until the dedicated site silo move, with every other site suite' },
  { file: 'solve-subtitle.test.cjs', reason: 'site silo suite (the Solve card subtitle composition from the capability registry — split from unified-solve.test.cjs at the size cap): root until the dedicated site silo move, with every other site suite' },
  { file: 'word-quest-settings.js', reason: 'site silo subject (the Word Solve settings store — the parent config\u2019s wordQuest section — + its Parental Settings Words block, loaded by the gate, the game list and the Word Solve page at the slice root): root until the dedicated site silo move' },
  { file: 'subject-badges.js', reason: 'site silo subject (the Parental Settings subject badges — pure SVG glyph-circle builders consumed only by word-quest-settings.js, loaded by the gate at the slice root beside it): root until the dedicated site silo move' },
  { file: 'word-quest-settings.test.cjs', reason: 'site silo suite (the Words category in Parental Settings + the persisted settings store): root until the dedicated site silo move, with every other site suite' },
  { file: 'word-quest-integration.test.cjs', reason: 'site silo suite (Word Solve integrated: config migration, settings persistence across pages, and the words-only acceptance flow): root until the dedicated site silo move, with every other site suite' },
  { file: 'word-quest-settings-harmony.test.cjs', reason: 'site silo suite (the Parental Settings harmonization pins — harmony tokens, bridge form, Words default-off, EXPERIMENTAL tag — split from word-quest-settings.test.cjs at the size cap): root until the dedicated site silo move' },
  { file: 'word-quest-settings-games.test.cjs', reason: 'site silo suite (the Subjects row, the derived Games list, and the last-subject guard — split from word-quest-settings.test.cjs at the size cap): root until the dedicated site silo move' },
  { file: 'settings-groups.test.cjs', reason: 'site silo suite (the unified toggle-group contract — fixture-item property, the one notice colour token, the Numbers→Arithmetic+Counting legacy migration): root until the dedicated site silo move' },
  { file: 'dual-range.js', reason: 'site silo subject (the shared two-ended range slider every Parental Settings range runs on, loaded by the gate at the slice root beside parent-settings.js): root until the dedicated site silo move' },
  { file: 'dual-range.test.cjs', reason: 'site silo suite (the shared range slider mechanism — integer latching, clamping, keyboard): root until the dedicated site silo move, with every other site suite' },
  { file: 'age-presets.js', reason: 'site silo subject at the root: the Parental Settings age presets — the one age-to-settings table, its span merge and the derived lit-state derivation, as a pure module loaded by index.html at the slice root path' },
  { file: 'parent-age.js', reason: 'site silo subject at the root: the Parental Settings age section wiring (the age chips, the one-write preset application, the derived re-render and the /test/ age state links), loaded by index.html at the slice root path' },
  { file: 'age-presets.test.cjs', reason: 'site silo suite (the age presets: the table against both stores\u2019 validators, the span merge, the derived lit state, and the panel drive — tap an age, the settings below move; change one, Custom): root until the dedicated site silo move, with every other site suite' },
  // Repo pointer: the workflow reads it at the root by contract.
  { file: 'PRODUCTION_SHA', reason: 'repo contract: the promotion pointer the workflow reads at the root' },
];

// The silo folder a top-level file belongs in: the area that claims
// it (subject files/prefixes first, then suite membership). null
// when no area claims it — a new top-level file must be filed into
// a silo (and declared here) or added to the allowed list with a
// reason, in the change that introduces it.
function siloAreaFor(rel) {
  for (const [name, area] of Object.entries(AREAS)) {
    if (area.files.includes(rel) || area.prefixes.some((p) => rel.startsWith(p))) return name;
  }
  for (const [name, area] of Object.entries(AREAS)) {
    if (area.suites.includes(rel)) return name;
  }
  return null;
}

// All unallowed top-level files among a file set, for ONE tree.
// `exists(rel)` tells whether the file sits at the top level in
// that tree (a deleted or moved-away file does not). This is the
// raw check; the gate's fail decision is the before/after diff
// the selector makes between two runs of it (see
// scripts/affected-tests.cjs).
function topLevelViolations(files, exists) {
  const allowed = new Set(TOP_LEVEL_ALLOWED.map((e) => e.file));
  const out = [];
  for (const rel of files) {
    if (rel.includes('/')) continue;
    if (isDocsFile(rel)) continue;
    if (allowed.has(rel)) continue;
    if (exists && !exists(rel)) continue;
    out.push({ file: rel, area: siloAreaFor(rel) });
  }
  return out;
}

// Docs class: prose and metadata only. The lock suite proves this
// class can only ever match these shapes — never code.
const DOCS_PATTERNS = [/\.md$/, /\.txt$/, /^\.gitignore$/];

// Page rule (failure-log seed, PR #115): every root HTML page is
// booted or enumerated by suites outside its own area — environment,
// release, terminology, harmony, theme, zoom, capacity/controls and
// the seasonal page effects. A change to (or deletion of) any root
// page therefore also selects these suites, whatever area the page
// belongs to. Learned from PR #115; see scripts/pipeline-failure-log.md.
const PAGE_SUITES = [
  'environment.test.cjs', 'release-check.test.cjs',
  'navigation-terminology.test.cjs', 'visual-harmony.test.cjs',
  'theme-switch.test.cjs', 'no-zoom.test.cjs',
  'play-capacity.test.cjs',
  'holiday-effects.test.cjs', 'holiday-new-year.test.cjs',
  'holiday-lunar-new-year.test.cjs',
  // Suites that enumerate the page set or verify the shared page
  // chrome (nav, footer, brand, install, telemetry, treasures):
  'adult-nav.test.cjs', 'brand-footer.test.cjs', 'branding.test.cjs',
  'install.test.cjs', 'interaction-grammar.test.cjs',
  'telemetry.test.cjs', 'little-treasures.test.cjs',
];

// Page-loads rule: a file loaded by a page is exercised by the suites
// that boot that page, whatever area the file belongs to. `loads` is
// the page's local .js/.css reference set, re-derived and pinned by
// the lock suite (affected-tests.test.cjs) — editing a page's script
// list without updating this table fails the lock. `bootArea` names
// the area whose suites boot the page; `bootSuites` are the
// additional page-booting suites from other areas.
const QUEST_BOOT_EXTRAS = [
  'addition-rendered.test.cjs', 'addition-ui.test.cjs',
  'addition-strategic-quest.test.cjs', 'strategic-quest.test.cjs',
  'regrouping-speech.test.cjs', 'cancellation-ui.test.cjs',
  'cancellation-flight.test.cjs',
  'counting-lane-occlusion.test.cjs', 'audio-preload.test.cjs',
  'banner-next-whites.test.cjs', 'interaction-grammar.test.cjs',
  'seasonal-lifecycle.test.cjs', 'little-treasures.test.cjs',
  'power-flight-freeze.test.cjs', 'power-next-iteration.test.cjs',
  'power-range.test.cjs', 'inverse-quest.test.cjs', 'inverse-variety.test.cjs',
  'inverse-highlight.test.cjs', 'telemetry.test.cjs',
  'parent-config.test.cjs', 'profiles.test.cjs',
  'explore-wave-spacing.test.cjs', 'cancellation-highlight.test.cjs',
  'cancellation-map.test.cjs', 'cancellation-quest.test.cjs',
  'counting-presentation.test.cjs',
];
const PAGE_LOADS = {
  'addition-quest.html': {
    bootArea: 'quest',
    bootSuites: QUEST_BOOT_EXTRAS,
    loads: ['addition-engine.js', 'addition-layout.js', 'addition-moves.js', 'addition-quest.css', 'addition-quest.js', 'adult-nav.css', 'adult-nav.js', 'brand-footer.css', 'brand-footer.js', 'cancellation-engine.js', 'celebration-fallback.js', 'counting-base.css', 'counting-board.css', 'counting-numbers.js', 'counting-plan.js', 'counting-presentation.css', 'counting-presentation.js', 'depth.css', 'grouping.js', 'holiday-effects.js', 'holiday-engine.js', 'inverse-quest.css', 'inverse-quest.js', 'number-pad.css', 'keypad-modal.css', 'little-treasures-controls.js', 'little-treasures-quest.js', 'little-treasures-registry.js', 'little-treasures.css', 'mathachoo-harmony.css', 'no-zoom.js', 'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.css', 'power-of-ten.js', 'prediction-engine.js', 'profiles.js', 'quantity-annotations.css', 'quantity-annotations.js', 'quest-attempt.js', 'quest-audio.js', 'quest-boot.js', 'quest-celebration.css', 'quest-celebration.js', 'quest-chest.js', 'quest-clip-preload.js', 'quest-counting.js', 'quest-dom.js', 'quest-emphasis.js', 'quest-geometry.js', 'quest-grouping.js', 'quest-keypad.js', 'quest-pattern-entry.js', 'quest-planners.js', 'quest-prediction.js', 'quest-preview-early.js', 'quest-preview.js', 'quest-progression.js', 'quest-range.js', 'quest-resize.js', 'quest-shared.css', 'quest-solve-routes.js', 'quest-song-dance.js', 'quest-songs.js', 'quest-stage.js', 'quest-sounds.js', 'quest-status.js', 'quest-storage.js', 'quest-super.js', 'release-check.js', 'resize-observers.js', 'road-motion.js', 'road-scene.css', 'road-transit.js', 'seasonal-calendar.js', 'solve-clarity.css', 'solve-session.js', 'solve-plan.js', 'solve-planner-table.js', 'solve-planner.js', 'solve-stage.js', 'storybook.css', 'telemetry-registry.js', 'telemetry-ui.js', 'telemetry.js', 'theme-switch.js', 'win-sequence.js'],
  },
  'cancellation-quest.html': {
    bootArea: 'quest',
    bootSuites: QUEST_BOOT_EXTRAS,
    loads: ['addition-engine.js', 'adult-nav.css', 'adult-nav.js', 'brand-footer.css', 'brand-footer.js', 'cancellation-board.js', 'cancellation-engine.js', 'cancellation-layout.js', 'cancellation-quest.css', 'cancellation-quest.js', 'celebration-fallback.js', 'counting-base.css', 'counting-board.css', 'counting-numbers.js', 'counting-plan.js', 'counting-presentation.css', 'counting-presentation.js', 'depth.css', 'grouping.js', 'holiday-effects.js', 'holiday-engine.js', 'inverse-quest.css', 'inverse-quest.js', 'number-pad.css', 'keypad-modal.css', 'little-treasures-controls.js', 'little-treasures-quest.js', 'little-treasures-registry.js', 'little-treasures.css', 'mathachoo-harmony.css', 'no-zoom.js', 'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.css', 'power-of-ten.js', 'prediction-engine.js', 'profiles.js', 'quantity-annotations.css', 'quantity-annotations.js', 'quest-attempt.js', 'quest-audio.js', 'quest-boot.js', 'quest-celebration.css', 'quest-celebration.js', 'quest-chest.js', 'quest-clip-preload.js', 'quest-counting.js', 'quest-dom.js', 'quest-emphasis.js', 'quest-geometry.js', 'quest-grouping.js', 'quest-keypad.js', 'quest-pattern-entry.js', 'quest-planners.js', 'quest-prediction.js', 'quest-preview-early.js', 'quest-preview.js', 'quest-progression.js', 'quest-range.js', 'quest-resize.js', 'quest-shared.css', 'quest-solve-routes.js', 'quest-song-dance.js', 'quest-songs.js', 'quest-stage.js', 'quest-sounds.js', 'quest-status.js', 'quest-storage.js', 'quest-super.js', 'release-check.js', 'resize-observers.js', 'road-motion.js', 'road-scene.css', 'road-transit.js', 'seasonal-calendar.js', 'solve-clarity.css', 'solve-session.js', 'solve-plan.js', 'solve-planner-table.js', 'solve-planner.js', 'solve-stage.js', 'storybook.css', 'strategic-moves.js', 'telemetry-registry.js', 'telemetry-ui.js', 'telemetry.js', 'theme-switch.js', 'win-sequence.js'],
  },
  'free-play.html': {
    bootArea: 'explore',
    bootSuites: [
      'durable-restore.test.cjs', 'idle-restore.test.cjs',
      'liveness-invariant.test.cjs', 'startup-resilience.test.cjs',
      'road-scene.test.cjs', 'porcelain-controls.test.cjs',
      'song-list.test.cjs', 'quest-clip-preload.test.cjs',
      'counting-audio-stall.test.cjs', 'number-trail.test.cjs',
      'road-controls.test.cjs', 'find-out-why.test.cjs',
      'here-to-stay.test.cjs', 'look-again.test.cjs',
      'still-ten.test.cjs', 'ten-in-one.test.cjs',
      'little-treasures.test.cjs', 'telemetry.test.cjs',
    ],
    loads: ['adult-nav.css', 'adult-nav.js', 'brand-footer.css', 'brand-footer.js', 'cancellation-board.js', 'cancellation-quest.css', 'counting-base.css', 'counting-board.css', 'counting-numbers.js', 'counting-plan.js', 'counting-presentation.css', 'counting-presentation.js', 'depth.css', 'free-play-board.js', 'free-play-controller.js', 'free-play-state.js', 'free-play.css', 'holiday-effects.js', 'holiday-engine.js', 'little-treasures-controls.js', 'little-treasures-registry.js', 'little-treasures.css', 'mathachoo-harmony.css', 'no-zoom.js', 'power-of-ten.css', 'profiles.js', 'quantity-annotations.css', 'quest-audio.js', 'quest-celebration.css', 'quest-clip-preload.js', 'quest-geometry.js', 'quest-range.js', 'quest-shared.css', 'quest-songs.js', 'release-check.js', 'resize-observers.js', 'road-controls.js', 'road-motion.js', 'road-scene.css', 'road-transit.js', 'seasonal-calendar.js', 'storybook.css', 'telemetry-registry.js', 'telemetry-ui.js', 'telemetry.js', 'theme-switch.js'],
  },
  'word-quest.html': {
    bootArea: 'quest',
    bootSuites: [],
    loads: ['addition-engine.js', 'adult-nav.css', 'adult-nav.js', 'brand-footer.css', 'brand-footer.js', 'cancellation-engine.js', 'celebration-fallback.js', 'counting-base.css', 'depth.css', 'holiday-effects.js', 'holiday-engine.js', 'little-treasures-controls.js', 'little-treasures-quest.js', 'little-treasures-registry.js', 'mathachoo-harmony.css', 'no-zoom.js', 'pattern-play.js', 'pattern-state.js', 'pattern-units.js', 'pattern-victories.js', 'power-of-ten.css', 'power-of-ten.js', 'profiles.js', 'quest-audio.js', 'quest-celebration.css', 'quest-celebration.js', 'quest-clip-preload.js', 'quest-pattern-entry.js', 'quest-progression.js', 'quest-range.js', 'quest-shared.css', 'quest-songs.js', 'reading-alpha.js', 'reading-chant.js', 'reading-decode.js', 'reading-glyph-centre.js', 'reading-keyboard.js', 'reading-letter-channel.js', 'reading-letter-clips.js', 'reading-naked.js', 'reading-plans.js', 'reading-rotation.js', 'reading-session.js', 'reading-submit.js', 'reading-trace-geometry.js', 'reading-voice-warm.js', 'reading-voices.js', 'reading-word-clips.js', 'reading-words.js', 'release-check.js', 'resize-observers.js', 'seasonal-calendar.js', 'solve-clarity.css', 'solve-framing.js', 'solve-party.js', 'solve-pattern-host.js', 'solve-session.js', 'solve-plan.js', 'solve-planner-table.js', 'solve-planner.js', 'solve-sound.js', 'solve-sound-judge.js', 'solve-stage.js', 'solve-submit-ledger.js', 'telemetry-registry.js', 'telemetry-ui.js', 'telemetry.js', 'word-arrival.js', 'word-quest-celebration.js', 'word-quest-pattern.js', 'word-quest-settings.js', 'word-quest.css', 'solve-stage.js', 'word-stage.js', 'word-quest.js'],
  },
  'count-quest.html': {
    bootArea: 'quest',
    bootSuites: [],
    loads: ['addition-engine.js', 'adult-nav.css', 'adult-nav.js', 'brand-footer.css', 'brand-footer.js', 'cancellation-engine.js', 'celebration-fallback.js', 'count-arrival.js', 'count-entry-display.js', 'count-next.js', 'count-quest-pattern.js', 'count-pad.js', 'count-quest.css', 'count-quest.js', 'count-seed.js', 'counting-alpha.js', 'counting-bank.js', 'counting-base.css', 'counting-cars.js', 'counting-decode.js', 'counting-numbers.js', 'counting-session.js', 'counting-voices.js', 'depth.css', 'holiday-effects.js', 'holiday-engine.js', 'little-treasures-controls.js', 'little-treasures.css', 'little-treasures-quest.js', 'little-treasures-registry.js', 'mathachoo-harmony.css', 'no-zoom.js', 'number-pad.css', 'pattern-play.js', 'pattern-state.js', 'pattern-units.js', 'pattern-victories.js', 'power-of-ten.css', 'power-of-ten.js', 'profiles.js', 'quest-audio.js', 'quest-celebration.css', 'quest-celebration.js', 'quest-clip-preload.js', 'quest-pattern-entry.js', 'quest-progression.js', 'quest-range.js', 'quest-shared.css', 'quest-songs.js', 'reading-rotation.js', 'release-check.js', 'resize-observers.js', 'seasonal-calendar.js', 'solve-clarity.css', 'solve-framing.js', 'solve-party.js', 'solve-pattern-host.js', 'solve-session.js', 'solve-plan.js', 'solve-planner-table.js', 'solve-planner.js', 'solve-sound.js', 'solve-sound-judge.js', 'solve-stage.js', 'solve-submit-ledger.js', 'telemetry-registry.js', 'telemetry-ui.js', 'telemetry.js', 'word-quest-celebration.js', 'word-quest-settings.js'],
  },
};

// Gates: verify-job steps beyond the suite inventory, directory-scoped
// the same way. 'seasonal' = Indian-calendar assembly check + india
// verify; 'telemetry' = telemetry adversarial tests + call-site
// validator; 'hygiene' = Phase B duplication + dead-file ratchet
// (scripts/check-hygiene.cjs, stdlib only, ~6–9 s local measured
// 2026-12-25 — fast enough to stay pre-merge); 'types' = the two
// scoped JSDoc type checks (scripts/check-types.cjs) over
// quest-range.js and profiles.js, the typed core data modules.
// All always run post-merge (full inventory); pre-merge,
// seasonal/telemetry run when their scope is touched or the mode
// is full, hygiene runs on any non-docs change set (its scope is
// the whole tree), and types runs when its scope is touched (see
// TYPE_GATE_FILES in resolveChangeSet) or the mode is full.
const GATES = ['seasonal', 'telemetry', 'hygiene', 'types'];

// The types gate's scope: the two typed modules, their scoped
// checker configs, and the checker itself. (The three scripts/
// files would select the full inventory via the scripts/ directory
// rule anyway; they are named here so the gate's scope is declared
// in one place, next to the gate.) A change to any of these files
// selects the gate pre-merge; post-merge it always runs.
const TYPE_GATE_FILES = [
  'quest-range.js',
  'profiles.js',
  'scripts/tsconfig.quest-range.json',
  'scripts/tsconfig.profiles.json',
  'scripts/check-types.cjs',
];

// ---------------------------------------------------------------------
// CONTRACT-FIRST STEP 1 — REPORT-ONLY DATA (2026-12-31).
//
// The declarations below are DATA for the contract-first design's
// report mode (scripts/contract-report.cjs) ONLY. They are not read
// by resolveFile / resolveChangeSet or by any selection path, and
// they change no selection: the selector's behaviour is byte-for-
// byte what it was before this section existed. Step 1 exists to
// MEASURE, on real history, what contract-first selection would
// pick, before any step-2 proposal may touch selection itself.
//
// CORE scope: the shared Solve core modules — the quest-* shared
// factories, the solve-* shared machinery, win-sequence, the road-*
// trio, grouping, the prediction engine and the quantity
// annotations, exactly as the quest area above declares them — and
// the suites that test those modules DIRECTLY (a suite whose
// subject is a core module itself, not a page that loads it).
//
// CONTRACT scopes: one entry per registry contract. `dataFiles`
// are the registry/data files a contract-first change would treat
// as DATA (today they are full-suite class); `logicFiles` are the
// files carrying that contract's checking LOGIC (its suite) — a
// change there stays FULL, fail-safe; `suites` pin the contract;
// `consumerAreas` are the map areas the contract registers (its
// consumers, at area granularity); `memberFiles` are the files
// whose behaviour the contract pins (its registered surface).
// ---------------------------------------------------------------------
const CORE_SCOPE = {
  files: [
    'grouping.js', 'prediction-engine.js',
    'quantity-annotations.js', 'quantity-annotations.css',
    'quest-attempt.js', 'quest-audio.js', 'quest-boot.js',
    'quest-celebration.css', 'quest-celebration.js', 'quest-chest.js',
    'quest-clip-preload.js', 'quest-counting.js', 'quest-dom.js',
    'quest-emphasis.js', 'quest-geometry.js', 'quest-grouping.js',
    'quest-keypad.js', 'quest-pattern-entry.js', 'quest-planners.js',
    'quest-prediction.js', 'quest-preview-early.js', 'quest-preview.js',
    'quest-progression.js', 'quest-range.js', 'quest-resize.js',
    'quest-shared.css', 'quest-solve-routes.js', 'quest-song-dance.js',
    'quest-songs.js', 'quest-sounds.js', 'quest-stage.js',
    'quest-status.js', 'quest-storage.js', 'quest-super.js',
    'road-controls.js', 'road-motion.js', 'road-transit.js',
    'road-scene.css',
    'solve-clarity.css', 'solve-framing.js', 'solve-party.js',
    'solve-pattern-host.js', 'solve-plan.js', 'solve-planner-table.js',
    'solve-planner.js', 'solve-session.js', 'solve-sound-judge.js',
    'solve-sound.js', 'solve-stage.js', 'solve-submit-ledger.js',
    'win-sequence.js', 'celebration-fallback.js',
    'pattern-victories.js', 'pattern-units.js', 'pattern-state.js',
    'pattern-play.js',
  ],
  suites: [
    'adaptive-patterns.test.cjs', 'boundary-landings.test.cjs',
    'celebration-container.test.cjs',
    'celebration-next-at-start.test.cjs',
    'celebration-reliability.test.cjs', 'durable-restore.test.cjs',
    'floor-discard.test.cjs', 'gate-clear.test.cjs',
    'grouping.test.cjs', 'grouping-transitions.test.cjs',
    'here-to-stay.test.cjs', 'idle-restore.test.cjs',
    'keypad-answer-speaker.test.cjs', 'keypad-digit-speech.test.cjs',
    'keypad-modal.test.cjs', 'liveness-invariant.test.cjs',
    'pattern-play.test.cjs', 'pattern-victories.test.cjs',
    'phase-visibility.test.cjs', 'place-value-highlight.test.cjs',
    'prediction-engine.test.cjs', 'quantity-annotations.test.cjs',
    'quest-audio-policy.test.cjs', 'quest-celebration.test.cjs',
    'quest-clip-preload.test.cjs', 'quest-geometry.test.cjs',
    'quest-grouping.test.cjs', 'quest-prediction.test.cjs',
    'quest-progression.test.cjs', 'quest-range.test.cjs',
    'road-controls.test.cjs', 'road-motion.test.cjs',
    'road-scene.test.cjs', 'road-transit-bounded-finish.test.cjs',
    'solve-acceptance.test.cjs', 'solve-clarity.test.cjs',
    'solve-handoff.test.cjs', 'solve-plan.test.cjs',
    'solve-planner.test.cjs', 'solve-stage-math.test.cjs',
    'solve-stage.test.cjs', 'song-list.test.cjs',
    'still-ten.test.cjs', 'stuck-next-recovery.test.cjs',
    'ten-in-one.test.cjs',
  ],
};

// Files carrying SELECTOR / contract-checking logic: a change to
// any of them is FULL under contract-first too (fail-safe).
const CONTRACT_LOGIC_FILES = [
  'scripts/test-map.cjs', 'scripts/affected-tests.cjs',
  'scripts/run-tests.cjs', '.github/workflows/deploy-pages.yml',
];

const CONTRACT_SCOPES = [
  {
    name: 'twin-parity',
    dataFiles: ['twin-parity-registry.cjs'],
    logicFiles: ['twin-parity.test.cjs'],
    suites: ['twin-parity.test.cjs'],
    consumerAreas: ['addition', 'cancellation'],
    // The two controllers, plus every shared module the registry
    // names as a `shared` entry's home (sharedIn).
    memberFiles: [
      'addition-quest.js', 'cancellation-quest.js',
      'quest-dom.js', 'quest-sounds.js', 'quest-resize.js',
      'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js',
      'quest-chest.js', 'quest-keypad.js', 'quest-counting.js',
      'quest-boot.js', 'quest-planners.js', 'quest-super.js',
      'quest-pattern-entry.js', 'quest-emphasis.js',
      'quest-solve-routes.js', 'quest-status.js',
      'quest-song-dance.js', 'win-sequence.js',
    ],
  },
  {
    name: 'stylesheet-parity',
    dataFiles: ['stylesheet-parity-registry.cjs'],
    logicFiles: ['stylesheet-parity.test.cjs'],
    suites: ['stylesheet-parity.test.cjs'],
    consumerAreas: ['addition', 'cancellation'],
    memberFiles: [
      'addition-quest.css', 'cancellation-quest.css',
      'quest-shared.css',
    ],
  },
  {
    name: 'storage',
    dataFiles: ['storage-registry.cjs'],
    logicFiles: ['storage-registry.test.cjs'],
    suites: ['storage-registry.test.cjs'],
    // The registry's own site list spans every gameplay area plus
    // the site and seasonal areas — this is the widest contract.
    consumerAreas: [
      'addition', 'cancellation', 'explore', 'power', 'quest',
      'seasonal', 'site',
    ],
    // The registry entries' site/validator files, as declared in
    // storage-registry.cjs itself.
    memberFiles: [
      'addition-quest.js', 'adult-nav.js', 'cancellation-quest.js',
      'free-play-controller.js', 'holiday-engine.js', 'index.html',
      'power-of-ten.js', 'prediction-engine.js', 'profiles.js',
      'quest-attempt.js', 'quest-audio.js', 'quest-clip-preload.js',
      'quest-progression.js', 'quest-storage.js', 'release-check.js',
      'scripts/seasonal/error-trap.js',
      'scripts/seasonal/seasonal-clock.js', 'solve-session.js',
      'solve-sound-judge.js', 'telemetry.js',
    ],
  },
  {
    name: 'pressable',
    dataFiles: ['pressable-registry.cjs'],
    logicFiles: ['pressable-contract.test.cjs'],
    suites: ['pressable-contract.test.cjs'],
    // The registry's PAGES list: every user-facing page.
    consumerAreas: [
      'addition', 'cancellation', 'explore', 'quest', 'site',
    ],
    // The sheets whose selectors the registry claims, across the
    // registered pages.
    memberFiles: [
      'addition-quest.css', 'adult-nav.css', 'brand-footer.css',
      'cancellation-quest.css', 'count-quest.css',
      'counting-worlds.css', 'depth.css', 'free-play.css',
      'install.css', 'inverse-quest.css', 'keypad-modal.css',
      'little-treasures.css', 'mathachoo-harmony.css',
      'number-pad.css', 'power-of-ten.css', 'quest-shared.css',
      'road-scene.css', 'shape-quest.css', 'solve-clarity.css',
      'storybook.css', 'word-quest.css',
    ],
  },
  {
    name: 'ui-contracts',
    dataFiles: ['ui-contracts.cjs'],
    logicFiles: [],
    // The suites that consume the shared navigation contract.
    suites: [
      'addition-rendered.test.cjs', 'addition-ui.test.cjs',
      'cancellation-map.test.cjs',
    ],
    consumerAreas: ['addition', 'cancellation'],
    // The shared navigation module and the pages whose navigation
    // the contract asserts.
    memberFiles: [
      'adult-nav.js', 'adult-nav.css', 'index.html', 'games.html',
      'addition-quest.html', 'cancellation-quest.html',
      'free-play.html', 'word-quest.html', 'count-quest.html',
      'shape-quest.html',
    ],
  },
];

// ---------------------------------------------------------------------
// Workflow-step inventory (pipeline-principles enforcement, 2026-12-25).
//
// The one-inventory rule applies to the workflow itself, not just to
// suites: EVERY step of .github/workflows/deploy-pages.yml is declared
// here, exactly once, in one of these classes:
//
//   - 'inventory-suites' — the step runs the suite inventory above
//     (scope: 'subset' pre-merge, 'full' post-merge; same inventory).
//   - 'inventory-gate'   — the step runs one of GATES (gate field);
//     subset-selected pre-merge, always run post-merge.
//   - 'inventory-machinery' — the selection machinery itself.
//   - 'exception'        — the step is NOT part of the two-scopes
//     inventory. Every exception carries its scope and the reason no
//     subset path exists or is wanted. Post-merge-only checks are
//     exceptions by position (they operate on the merged snapshots,
//     the shared artifact, or the live site); where their LOGIC is
//     covered by an inventory suite, the reason says so — the suite
//     is the pre-merge form of the same check.
//
// The map lock (affected-tests.test.cjs) parses the workflow and
// fails if a step exists that is not declared here, a declaration
// names a step that no longer exists, or an exception lacks its
// reason/scope. Adding a workflow step therefore requires declaring
// its class in the same change — a check with no subset path and no
// named exception cannot land silently.
// ---------------------------------------------------------------------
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

// Checks that exist in the repo but run OUTSIDE the workflow. Each is
// declared so the lock can require the declaration to stay honest;
// none may be added silently either.
const NON_WORKFLOW_CHECKS = [
  {
    name: 'scripts/check-publication.cjs',
    scope: 'pre-push, manual (AGENTS.md publishing rule)',
    reason: 'scans the exact staged content and outbound text an agent is about to publish — a set CI never sees. Its behaviour is inventory-covered by publication-safety.test.cjs; the scan itself stays manual because its input is the act of publishing, not a tree',
  },
  {
    name: 'scripts/contract-report.cjs',
    scope: 'local, manual report (contract-first Step 1 proof)',
    reason: 'report-only Step 1 tool: prints the actual selection beside the contract-first selection the CORE_SCOPE / CONTRACT_SCOPES data above would pick, for a given change set. It is never imported by the selector and changes no selection; its data declarations are inventory-covered by affected-tests.test.cjs, which is what CI runs',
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

function isSuiteFile(rel) {
  return !rel.includes('/') &&
    (rel.endsWith('.test.cjs') || rel === 'test.cjs' || rel === 'test-themes.cjs');
}

function isDocsFile(rel) {
  const base = rel.split('/').pop();
  return DOCS_PATTERNS.some((re) => re.test(base)) && !isSuiteFile(rel);
}

// Resolve one changed file to { suites, gates, full, docs, matched }.
// `matched` is the list of scope names that claimed the file (for
// reporting); empty matched + not docs means UNMAPPED (fail-safe full).
function resolveFile(rel) {
  const out = { suites: new Set(), gates: new Set(), full: false, docs: false, matched: [] };
  if (isDocsFile(rel)) { out.docs = true; out.matched.push('docs'); return out; }

  for (const ex of PER_FILE_EXCEPTIONS) {
    if (ex.file === rel) {
      out.matched.push(`exception:${ex.file}`);
      if (ex.full) out.full = true;
      if (ex.suites) for (const s of ex.suites) out.suites.add(s);
      if (ex.gates) for (const g of ex.gates) out.gates.add(g);
      return out;
    }
  }
  if (FULL_SUITE_FILES.includes(rel)) {
    out.full = true; out.matched.push('full-suite-class');
    return out;
  }

  if (rel.includes('/')) {
    for (const rule of DIRECTORY_RULES) {
      if (rel.startsWith(rule.prefix)) {
        out.matched.push(`dir:${rule.prefix}`);
        if (rule.full) out.full = true;
        if (rule.suites) for (const s of rule.suites) out.suites.add(s);
        if (rule.gates) for (const g of rule.gates) out.gates.add(g);
        return out;
      }
    }
    return out; // unmapped non-root path -> caller fails safe
  }

  // Root files.
  if (isSuiteFile(rel)) {
    out.suites.add(rel); out.matched.push('self (changed suite)');
    return out;
  }
  const claimed = claimAreas(rel, out);
  if (claimed) applyPageRules(rel, out);
  return out;
}

// Area claims for a root file: every area whose exact-file list or
// prefixes name it contributes its suites and gates.
function claimAreas(rel, out) {
  let claimed = false;
  for (const [name, area] of Object.entries(AREAS)) {
    const hit = area.files.includes(rel) ||
      area.prefixes.some((p) => rel.startsWith(p));
    if (hit) {
      claimed = true;
      out.matched.push(`area:${name}`);
      for (const s of area.suites) out.suites.add(s);
      if (area.gates) for (const g of area.gates) out.gates.add(g);
    }
  }
  return claimed;
}

// Page rule + page-loads rule for a claimed root file (extracted
// from resolveFile 2026-12-25 when the size-cap gate — which this
// change adds — flagged resolveFile's own complexity on touch).
function applyPageRules(rel, out) {
  if (rel.endsWith('.html')) {
    out.matched.push('page-rule');
    for (const s of PAGE_SUITES) out.suites.add(s);
  }
  for (const [page, entry] of Object.entries(PAGE_LOADS)) {
    if (rel === page) {
      out.matched.push(`page-boots:${page}`);
      for (const s of AREAS[entry.bootArea].suites) out.suites.add(s);
      for (const s of entry.bootSuites) out.suites.add(s);
    }
    if (entry.loads.includes(rel)) {
      out.matched.push(`page-loads:${page}`);
      for (const s of AREAS[entry.bootArea].suites) out.suites.add(s);
      for (const s of entry.bootSuites) out.suites.add(s);
    }
  }
}

// Resolve a whole change set. Returns { mode, suites, gates, reasons }
// where mode is 'full' if any file forces it (shared infrastructure
// or unmapped), else 'subset'.
function resolveChangeSet(files) {
  const suites = new Set();
  const gates = new Set();
  const reasons = [];
  let full = false;
  let anyNonDocs = false;
  for (const rel of files) {
    const r = resolveFile(rel);
    if (!r.docs) anyNonDocs = true;
    if (r.full) { full = true; reasons.push(`${rel}: FULL (${r.matched.join(', ')})`); }
    else if (!r.matched.length) { full = true; reasons.push(`${rel}: FULL (unmapped — fail-safe)`); }
    else {
      reasons.push(`${rel}: ${r.matched.join(', ')}`);
      for (const s of r.suites) suites.add(s);
      for (const g of r.gates) gates.add(g);
    }
  }
  // The hygiene gate's scope is the whole tree (a dead file or a
  // duplicate block can be created by any code/asset change), so
  // any non-docs change set selects it; docs-only sets skip it.
  if (anyNonDocs) gates.add('hygiene');
  // The types gate's scope is the two typed modules and their
  // checker machinery (TYPE_GATE_FILES above): a change to any of
  // them selects it, whatever area the file otherwise belongs to.
  if (files.some((rel) => TYPE_GATE_FILES.includes(rel))) gates.add('types');
  if (full) return { mode: 'full', suites: [], gates: [...GATES], reasons };
  return { mode: 'subset', suites: [...suites].sort(), gates: [...gates].sort(), reasons };
}

module.exports = {
  AREAS, DIRECTORY_RULES, FULL_SUITE_FILES, PER_FILE_EXCEPTIONS,
  DOCS_PATTERNS, PAGE_SUITES, PAGE_LOADS, GATES, WORKFLOW_STEPS,
  NON_WORKFLOW_CHECKS, TOP_LEVEL_ALLOWED, siloAreaFor, topLevelViolations,
  isSuiteFile, isDocsFile,
  resolveFile, resolveChangeSet,
  // Report-only Step 1 data (see the section above): exported for
  // scripts/contract-report.cjs and the map lock; NOT used by any
  // selection path in this file.
  CORE_SCOPE, CONTRACT_SCOPES, CONTRACT_LOGIC_FILES,
};
