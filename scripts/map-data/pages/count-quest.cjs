'use strict';
/* Test-map registration data — the count-quest.html page-loads entry.
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 */

module.exports = {
    bootArea: 'count',
    bootSuites: [],
    loads: ['addition-engine.js', 'adult-nav.css', 'adult-nav.js', 'answer-band.css', 'answer-band.js', 'brand-footer.css', 'brand-footer.js', 'cancellation-engine.js', 'celebration-fallback.js', 'count-arrival.js', 'count-entry-display.js', 'count-next.js', 'count-pad.js', 'count-prompt.js', 'count-quest-pattern.js', 'count-quest.css', 'count-quest.js', 'count-seed.js', 'counting-alpha.js', 'counting-bank.js', 'counting-base.css', 'counting-cars.js', 'counting-decode.js', 'counting-numbers.js', 'counting-session.js', 'counting-transport.js', 'counting-voices.js', 'depth.css', 'holiday-effects.js', 'holiday-engine.js', 'little-treasures-controls.js', 'little-treasures-quest.js', 'little-treasures-registry.js', 'little-treasures.css', 'mathachoo-harmony.css', 'narration-hold.js', 'no-zoom.js', 'number-pad.css', 'pattern-play.js', 'pattern-state.js', 'pattern-units.js', 'pattern-victories.js', 'power-of-ten.css', 'power-of-ten.js', 'profiles.js', 'quest-audio.js', 'quest-celebration.css', 'quest-celebration.js', 'quest-clip-preload.js', 'quest-pattern-entry.js', 'quest-progression.js', 'quest-range.js', 'quest-shared.css', 'quest-songs.js', 'reading-rotation.js', 'release-check.js', 'resize-observers.js', 'rotation-progress.js', 'seasonal-calendar.js', 'solve-clarity.css', 'solve-framing.js', 'solve-party.js', 'solve-pattern-host.js', 'solve-plan.js', 'solve-planner-table.js', 'solve-planner.js', 'solve-session.js', 'solve-sound-judge.js', 'solve-sound.js', 'solve-stage.js', 'solve-submit-ledger.js', 'tap-speech-dedupe.js', 'telemetry-registry.js', 'telemetry-ui.js', 'telemetry.js', 'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'word-quest-celebration.js', 'word-quest-settings.js'],  };
