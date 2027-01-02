'use strict';
/* Test-map registration data — the word-quest.html page-loads entry.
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
    bootArea: 'word',
    bootSuites: [],
    loads: ['addition-engine.js', 'adult-nav.css', 'adult-nav.js', 'answer-band.css', 'answer-band.js', 'arrow-render.js', 'brand-footer.css', 'brand-footer.js', 'cancellation-engine.js', 'celebration-fallback.js', 'counting-base.css', 'depth.css', 'holiday-effects.js', 'holiday-engine.js', 'little-treasures-controls.js', 'little-treasures-quest.js', 'little-treasures-registry.js', 'mathachoo-harmony.css', 'narration-hold.js', 'no-zoom.js', 'pattern-play.js', 'pattern-state.js', 'pattern-units.js', 'pattern-victories.js', 'power-of-ten.css', 'power-of-ten.js', 'profiles.js', 'quest-audio.js', 'quest-celebration.css', 'quest-celebration.js', 'quest-clip-preload.js', 'quest-pattern-entry.js', 'quest-progression.js', 'quest-range.js', 'quest-shared.css', 'quest-songs.js', 'reading-alpha.js', 'reading-chant.js', 'reading-decode.js', 'reading-glyph-centre.js', 'reading-guide.js', 'reading-keyboard.js', 'reading-letter-channel.js', 'reading-letter-clips.js', 'reading-naked.js', 'reading-plans.js', 'reading-rotation.js', 'reading-session.js', 'reading-submit.js', 'reading-trace-geometry.js', 'reading-trace.js', 'reading-voice-warm.js', 'reading-voices.js', 'reading-word-clips.js', 'reading-words.js', 'release-check.js', 'resize-observers.js', 'rotation-progress.js', 'seasonal-calendar.js', 'solve-clarity.css', 'solve-framing.js', 'solve-party.js', 'solve-pattern-host.js', 'solve-plan.js', 'solve-planner-table.js', 'solve-planner.js', 'solve-session.js', 'solve-sound-judge.js', 'solve-sound.js', 'solve-stage.js', 'solve-stage.js', 'solve-submit-ledger.js', 'tap-speech-dedupe.js', 'telemetry-registry.js', 'telemetry-ui.js', 'telemetry.js', 'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'word-arrival.js', 'word-equation.js', 'word-quest-celebration.js', 'word-quest-pattern.js', 'word-quest-settings.js', 'word-quest.css', 'word-quest.js', 'word-stage.js'],
  };
