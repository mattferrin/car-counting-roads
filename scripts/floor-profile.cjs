'use strict';
/* floor-fire-hd8-v1 — the ONE underpowered-device profile every
 * floor check runs under (Matt, 2026-12-31: hold the game to the
 * worst still-commonly-purchased tablet, not the developer's iPad).
 *
 * Reference hardware: Amazon Fire HD 8 (2020, 10th gen) — MediaTek
 * MT8168, 4x Cortex-A53 @ 2.0 GHz, 2 GB RAM, 1280x800, Fire OS 7 /
 * Silk (Amazon developer specs). The 2022 HD 8 is faster and the
 * Fire 7 (2022) is CPU-comparable, so the 2020 HD 8 binds.
 *
 * Calibration anchor: the 6x CPU throttle is the factor used for
 * the 2026-12-31 Explore counting measurement (Chromium harness),
 * whose numbers matched the stalls reported on the device. Anchor
 * baselines measured under this profile on the harness host: idle
 * page 0 long tasks, worst frame 17 ms; counting a small move
 * peaked ~200-270 ms per task; counting at quantity 90 produced a
 * ~750-1250 ms task and frame gaps to 1.4 s. If the harness host
 * changes, re-anchor the idle baseline before trusting a run.
 *
 * Every consumer imports this module — the scan suite, the
 * absence boots and the real-browser budget rig. No per-suite
 * improvisation: a profile change is a change here, versioned. */

const PROFILE = {
  name: 'floor-fire-hd8-v1',
  version: 1,
  /* CDP Emulation.setCPUThrottlingRate rate (real-browser rig). */
  cpuThrottleRate: 6,
  /* The panel's native resolution, landscape — the largest layout
   * the game paints, worst case for layout cost. Touch on. */
  viewport: { width: 1280, height: 800, isMobile: true, hasTouch: true },
  /* Engine-age floor: shipped code may only use APIs that exist
   * in Chromium 90 / ES2021. Anything newer is rewritten to the
   * older form or feature-detected with a working fallback. */
  engineFloor: { chromium: 90, ecmascript: 2021 },
  /* Budgets under this profile (real-browser rig; jsdom cannot
   * measure real CPU time). The rig's metric is PROBE LATENCY:
   * every 200 ms it asks for an animation frame and records how
   * long the answer took — how long a child's tap would wait.
   * (Longtask totals and frame gaps proved unusable for paced
   * flows: they conflate the flows' deliberate song/choreography
   * pacing with blocking. Probe latency measures blocking only;
   * see scripts/floor-budgets.cjs.) */
  budgets: {
    /* A probe over this long is a stall (a tap that waited).
     * The enforcement threshold for the rig budgets: a flow
     * is over budget when more than maxStallShare of its
     * probes stall. Recorded here in v1; the rig reports
     * against it but does not fail on it yet — its host is
     * shared and load swamps the signal (see
     * scripts/floor-budgets.cjs, ENFORCEMENT). Enforcement
     * turns on with the phase-2 runner decision. */
    maxLatencyMs: 250,
    maxStallShare: 0.10,
    /* Page arrival target ON THE DEVICE: gate to first live
     * control within 2.5 s. The rig reports its own arrival
     * wall time but does not gate on it in v1 — first-run
     * evidence (2026-12-31) put rig arrival at ~22 s throttled
     * and ~14 s unthrottled, dominated by the designed gate
     * splash, the quest pages' clip preload and rig overhead
     * rather than CPU, so the rig number measures the rig.
     * The 2.5 s figure stands as the device target, verified
     * by device verdict, until a rig arrival measure that
     * isolates page work exists. */
    arrivalMs: 2500,
  },
};

/* Post-floor APIs the shipped code must not use. `pattern` is the
 * static-scan form (matched against shipped root *.js sources);
 * `absent` names what the absence boots delete from the window
 * before the page's scripts run: { object: 'Object'|'Array'|
 * 'String'|'Promise'|'window', key } resolved against the page
 * window (prototype chains included where the entry says so). */
const DENYLIST = [
  { name: 'Object.hasOwn', since: 'Chromium 93',
    pattern: /\bObject\.hasOwn\s*\(/,
    absent: { object: 'Object', key: 'hasOwn' } },
  { name: 'Array.prototype.at / String.prototype.at', since: 'Chromium 92',
    pattern: /\.at\s*\(/,
    absent: { object: 'Array.prototype', key: 'at' },
    absentAlso: { object: 'String.prototype', key: 'at' } },
  { name: 'structuredClone', since: 'Chromium 98',
    pattern: /\bstructuredClone\s*\(/,
    absent: { object: 'window', key: 'structuredClone' } },
  { name: 'String.prototype.replaceAll', since: 'Chromium 85 / ES2021 — allowed',
    pattern: null, /* at the floor line: not denied */
    absent: null },
  { name: 'Array.prototype.findLast / findLastIndex', since: 'Chromium 97',
    pattern: /\.findLast(Index)?\s*\(/,
    absent: { object: 'Array.prototype', key: 'findLast' },
    absentAlso: { object: 'Array.prototype', key: 'findLastIndex' } },
  { name: 'Object.groupBy / Map.groupBy', since: 'Chromium 117',
    pattern: /\b(?:Object|Map)\.groupBy\s*\(/,
    absent: { object: 'Object', key: 'groupBy' },
    absentAlso: { object: 'Map', key: 'groupBy' } },
  { name: 'Promise.withResolvers', since: 'Chromium 119',
    pattern: /\bPromise\.withResolvers\s*\(/,
    absent: { object: 'Promise', key: 'withResolvers' } },
  { name: 'Array.prototype.toSorted / toReversed / toSpliced / with',
    since: 'Chromium 110',
    pattern: /\.(?:toSorted|toReversed|toSpliced|with)\s*\(/,
    absent: { object: 'Array.prototype', key: 'toSorted' },
    absentAlso: { object: 'Array.prototype', key: 'with' } },
  { name: 'Set.prototype union/intersection/difference family',
    since: 'Chromium 122',
    pattern: /\.(?:union|intersection|difference|symmetricDifference|isSubsetOf|isSupersetOf|isDisjointFrom)\s*\(/,
    absent: { object: 'Set.prototype', key: 'union' },
    absentAlso: { object: 'Set.prototype', key: 'intersection' } },
  { name: 'Array.fromAsync', since: 'Chromium 121',
    pattern: /\bArray\.fromAsync\b/,
    absent: { object: 'Array', key: 'fromAsync' } },
];

/* The scan enforces only entries with a pattern (replaceAll sits
 * at the floor line and is listed so the line is explicit). */
const SCAN_DENYLIST = DENYLIST.filter((e) => e.pattern);

/* Declared scan exceptions: exact file + denylist name + reason,
 * shrink-only — the scan suite fails if an exception no longer
 * matches, so an exception cannot rot in place (the
 * error-capture-allowlist pattern). History: the founding
 * exception (free-play-state.js Object.hasOwn) was removed in
 * this change when the Explore build's hardening landed
 * (hasOwnProperty.call, PR #375) — the list starts empty and
 * any future entry must name its removal path the same way. */
const SCAN_EXCEPTIONS = [];

module.exports = { PROFILE, DENYLIST, SCAN_DENYLIST, SCAN_EXCEPTIONS };
