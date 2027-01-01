'use strict';
/* Test-map registration data — the shared page tables.
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 */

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

module.exports = { PAGE_SUITES, QUEST_BOOT_EXTRAS };
