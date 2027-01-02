'use strict';
/* Test-map registration data — the free-play.html page-loads entry.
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
    bootArea: 'explore',
    bootSuites: [
      'durable-restore.test.cjs', 'idle-restore.test.cjs',
      'liveness-invariant.test.cjs', 'startup-resilience.test.cjs',
      'waiting-room.test.cjs',
      'road-scene.test.cjs', 'porcelain-controls.test.cjs',
      'song-list.test.cjs', 'quest-clip-preload.test.cjs',
      'counting-audio-stall.test.cjs', 'number-trail.test.cjs',
      'road-controls.test.cjs', 'find-out-why.test.cjs',
      'here-to-stay.test.cjs', 'look-again.test.cjs',
      'still-ten.test.cjs', 'ten-in-one.test.cjs',
      'little-treasures.test.cjs', 'telemetry.test.cjs',
    ],
    loads: ['adult-nav.css', 'adult-nav.js', 'brand-footer.css', 'brand-footer.js', 'cancellation-board.js', 'cancellation-quest.css', 'counting-base.css', 'counting-board.css', 'counting-numbers.js', 'counting-plan.js', 'counting-presentation.css', 'counting-presentation.js', 'depth.css', 'free-play-board.js', 'free-play-controller.js', 'free-play-state.js', 'free-play.css', 'holiday-effects.js', 'holiday-engine.js', 'little-treasures-controls.js', 'little-treasures-registry.js', 'little-treasures.css', 'mathachoo-harmony.css', 'no-zoom.js', 'power-of-ten.css', 'profiles.js', 'quantity-annotations.css', 'quest-audio.js', 'quest-celebration.css', 'quest-clip-preload.js', 'quest-geometry.js', 'quest-range.js', 'quest-shared.css', 'quest-songs.js', 'release-check.js', 'resize-observers.js', 'road-controls.js', 'road-motion.js', 'road-scene.css', 'road-transit.js', 'seasonal-calendar.js', 'storybook.css', 'telemetry-registry.js', 'telemetry-ui.js', 'telemetry.js', 'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-switch.js'],
  };
