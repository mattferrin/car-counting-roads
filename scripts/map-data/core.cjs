'use strict';
/* Test-map registration data — the CORE scope (contract-first).
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The core scope: the shared Solve core modules — the quest-*
 * shared factories, the solve-* shared machinery, win-sequence,
 * the road-* trio, grouping, the prediction engine and the
 * quantity annotations — and the suites that test those modules
 * DIRECTLY (a suite whose subject is a core module itself, not a
 * page that loads it).
 *
 * `uncovered` names the core files with NO contract coverage:
 * a change to one of them selects FULL (fail-safe), by the
 * selection's standing disposition — an uncovered module stays
 * named and wide until an honest contract exists for it. Step 2
 * wrote contracts for every core family, so the list is empty;
 * the lock fails if a file named here is not in `files`, or if
 * a core file is neither covered nor named here.
 */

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
  // Core files with no contract coverage (see the header): each
  // stays FULL on change until an honest contract covers it.
  uncovered: [],
};

module.exports = { CORE_SCOPE };
