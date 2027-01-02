'use strict';
/* Test-map registration data — the cancellation-quest.html page-loads entry.
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 */

const { QUEST_BOOT_EXTRAS } = require('./shared.cjs');

module.exports = {
    // Step 4 (2027-01-01): the twin pages boot the twins area —
    // the twin-shared factory layer is what their loads are.
    bootArea: 'twins',
    bootSuites: QUEST_BOOT_EXTRAS,
    loads: ['addition-engine.js', 'adult-nav.css', 'adult-nav.js', 'answer-band.css', 'answer-band.js', 'arrow-render.js', 'brand-footer.css', 'brand-footer.js', 'cancellation-board.js', 'cancellation-engine.js', 'cancellation-layout.js', 'cancellation-quest.css', 'cancellation-quest.js', 'celebration-fallback.js', 'counting-base.css', 'counting-board.css', 'counting-numbers.js', 'counting-plan.js', 'counting-presentation.css', 'counting-presentation.js', 'depth.css', 'grouping.js', 'holiday-effects.js', 'holiday-engine.js', 'inverse-quest.css', 'inverse-quest.js', 'keypad-modal.css', 'little-treasures-controls.js', 'little-treasures-quest.js', 'little-treasures-registry.js', 'little-treasures.css', 'mathachoo-harmony.css', 'no-zoom.js', 'number-pad.css', 'pattern-play.js', 'pattern-state.js', 'pattern-units.js', 'pattern-victories.js', 'power-of-ten.css', 'power-of-ten.js', 'prediction-engine.js', 'profiles.js', 'quantity-annotations.css', 'quantity-annotations.js', 'quest-attempt.js', 'quest-audio.js', 'quest-boot.js', 'quest-celebration.css', 'quest-celebration.js', 'quest-chest.js', 'quest-clip-preload.js', 'quest-counting.js', 'quest-dom.js', 'quest-emphasis.js', 'quest-geometry.js', 'quest-grouping.js', 'quest-keypad.js', 'quest-pattern-entry.js', 'quest-planners.js', 'quest-prediction.js', 'quest-preview-early.js', 'quest-preview-solved.js', 'quest-preview-planner.js', 'quest-preview.js', 'quest-progression.js', 'quest-range.js', 'quest-resize.js', 'quest-shared.css', 'quest-solve-routes.js', 'quest-song-dance.js', 'quest-songs.js', 'quest-sounds.js', 'quest-stage.js', 'quest-status.js', 'quest-storage.js', 'quest-super.js', 'release-check.js', 'resize-observers.js', 'road-motion.js', 'road-scene.css', 'road-transit.js', 'seasonal-calendar.js', 'solve-clarity.css', 'solve-plan.js', 'solve-planner-table.js', 'solve-planner.js', 'solve-session.js', 'solve-stage.js', 'storybook.css', 'strategic-moves.js', 'tap-speech-dedupe.js', 'telemetry-registry.js', 'telemetry-ui.js', 'telemetry.js', 'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-switch.js', 'win-sequence.js'],
  };
