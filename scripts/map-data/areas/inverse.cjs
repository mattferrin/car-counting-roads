'use strict';
/* Test-map registration data — the inverse area.
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 */

const AREA = {
    prefixes: ['inverse-'],
    files: [],
    suites: ['inverse-quest.test.cjs', 'inverse-highlight.test.cjs',
      'inverse-variety.test.cjs', 'inverse-cues.test.cjs',
      'inverse-cue-drives.test.cjs', 'inverse-dance-choreography.test.cjs',
      'inverse-colour-resting.test.cjs', 'inverse-arrow-geometry.test.cjs',
      'inverse-speak-scroll.test.cjs', 'inverse-resize.test.cjs',
      'inverse-live-arrows.test.cjs'],
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
{ file: 'inverse-speak-scroll.test.cjs', reason: 'quest silo suite: root with every other quest suite, co-located with its subject (the inverse pair\'s Speak framing — the board framed when, and only when, its replay song starts; pinned 2026-12-31 alongside the Power Speak-scroll fix)' },
{ file: 'inverse-cues.test.cjs', reason: 'quest silo suite (inverse stage cues — wiring + shared-transport discipline for the pair\'s label/phrase songs): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'inverse-cue-drives.test.cjs', reason: 'quest silo suite (inverse stage cues — full-page pair drives for both orders, resume and supersession): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'inverse-dance-choreography.test.cjs', reason: 'quest silo suite (inverse end replay arrow dance — colour gate, song-start anchor, hop-arrow chains, both-copies answer glows, direct label arrows, end fade, tap-stop freeze, ones=2 hold, reduced motion, and the line-time table pin against the transport slice tables): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'inverse-colour-resting.test.cjs', reason: 'quest silo suite (inverse compare colouring resting state — the real linked cascade\'s computed background/transform before, during and after a full replay): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'inverse-arrow-geometry.test.cjs', reason: 'quest silo suite (inverse replay arrow geometry — the drawn arrows stay in the layout\'s reserved gutter, inside the lane and clear of the digits at 320/360/390px board widths): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'inverse-resize.test.cjs', reason: 'quest silo suite (inverse board ResizeObserver loop guard — the watcher schedules layout on an animation frame, never synchronously; the 2026-12-31 device error): root until the dedicated quest silo move, with every other quest suite' },
{ file: 'inverse-live-arrows.test.cjs', reason: 'quest silo suite (inverse live arrows — the replay’s hop/direct arrows drawn DURING the exercise: per-beat hops, the stage-end direct, silent/reduced/resume forms, the colour-settle redraw, the replay’s clear-and-redraw, and the shared arrow ink/width pins; 2026-12-31): root until the dedicated quest silo move, with every other quest suite' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
