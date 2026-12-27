/* Pattern Units — the icon data and pure unit mathematics
 * of Pattern Play (pattern-play.js): the fixed Little
 * Treasures palette, the seasonal rows, and the shared
 * notions of a valid repeating unit (exact period, core
 * validity, rotation, run length, backwards detection,
 * and the shortest-unit reading of a placed sequence).
 * Pure functions of icon names and sequences — no state,
 * no DOM, no audio. The victory ledger shares the notion
 * of a valid core; both suites pin the agreement.
 *
 * Works in browsers and in Node (for tests):
 *   <script src="pattern-units.js"> -> window.PatternUnits
 *   const U = require('./pattern-units.js');
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PatternUnits = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MIN_CORE = 2;
  var MAX_CORE = 6;
  var MAX_ICONS = 18;

  /* The core palette: ten Little Treasures icons in fixed tray
   * order — celebrations star/heart/gem, then worlds shell, car,
   * rocket, dolphin, octopus, whale, flame. Every name is
   * registered in the quest sprite (little-treasures-quest.js). */
  var PALETTE = [
    'celebrations/star', 'celebrations/heart', 'celebrations/gem',
    'worlds/shell', 'worlds/car', 'worlds/rocket',
    'worlds/dolphin', 'worlds/octopus', 'worlds/whale',
    'worlds/flame'
  ];
  var PALETTE_LABELS = {
    'celebrations/star': 'star', 'celebrations/heart': 'heart',
    'celebrations/gem': 'gem', 'worlds/shell': 'shell',
    'worlds/car': 'car', 'worlds/rocket': 'rocket',
    'worlds/dolphin': 'dolphin', 'worlds/octopus': 'octopus',
    'worlds/whale': 'whale', 'worlds/flame': 'flame'
  };
  /* Seasonal rows: added beside the core palette while the
   * matching holiday pack is active; core positions never move,
   * and icons already placed stay placed when the season turns. */
  var SEASONAL = {
    'christmas': [
      'holidays/christmas/bell', 'holidays/christmas/candy',
      'holidays/christmas/cookie', 'holidays/christmas/elf',
      'holidays/christmas/present', 'holidays/christmas/reindeer',
      'holidays/christmas/santa', 'holidays/christmas/sleigh',
      'holidays/christmas/snowflake', 'holidays/christmas/snowman',
      'holidays/christmas/tree'
    ],
    'new-year': [
      'holidays/new-year/balloons', 'holidays/new-year/confetti-cannon',
      'holidays/new-year/firework', 'holidays/new-year/january-one',
      'holidays/new-year/midnight-ball', 'holidays/new-year/midnight-bells',
      'holidays/new-year/midnight-clock', 'holidays/new-year/party-blower',
      'holidays/new-year/party-face', 'holidays/new-year/party-hat',
      'holidays/new-year/streamers'
    ],
    'lunar-new-year': [
      'holidays/lunar-new-year/dragon', 'holidays/lunar-new-year/dumpling',
      'holidays/lunar-new-year/firecrackers',
      'holidays/lunar-new-year/gold-coins',
      'holidays/lunar-new-year/gold-ingot', 'holidays/lunar-new-year/koi',
      'holidays/lunar-new-year/lantern',
      'holidays/lunar-new-year/lion-dance',
      'holidays/lunar-new-year/mandarin',
      'holidays/lunar-new-year/plum-blossom',
      'holidays/lunar-new-year/red-envelope'
    ]
  };
  var KNOWN = {};
  PALETTE.forEach(function (n) { KNOWN[n] = true; });
  Object.keys(SEASONAL).forEach(function (season) {
    SEASONAL[season].forEach(function (n) { KNOWN[n] = true; });
  });

  function isWhole(n) {
    return typeof n === 'number' && Number.isFinite(n) && Math.floor(n) === n;
  }
  function knownIcon(name) {
    return typeof name === 'string' && !!KNOWN[name];
  }

  /* Smallest COMPLETE repeating unit length of a word (a proper
   * divisor d such that the word is repetitions of its first d
   * symbols), or the word's own length. Same definition as the
   * victory ledger's exactPeriod — the two models share the
   * notion of a valid core, pinned by both suites. */
  function exactPeriod(seq) {
    for (var d = 1; d <= seq.length; d++) {
      if (seq.length % d !== 0) continue;
      var ok = true;
      for (var i = d; i < seq.length; i++) {
        if (seq[i] !== seq[i % d]) { ok = false; break; }
      }
      if (ok) return d;
    }
    return seq.length;
  }

  /* A valid core: length 2..max, at least two distinct icons,
   * and itself the shortest complete repeating unit. */
  function isValidCore(core, maxLen) {
    if (!Array.isArray(core) || core.length < MIN_CORE ||
        core.length > (maxLen || MAX_CORE)) return false;
    if (!core.every(knownIcon)) return false;
    var distinct = {};
    core.forEach(function (s) { distinct[s] = true; });
    if (Object.keys(distinct).length < 2) return false;
    return exactPeriod(core) === core.length;
  }

  function isRotation(core, existing) {
    if (!core || !existing || core.length !== existing.length) return false;
    for (var offset = 0; offset < core.length; offset++) {
      var ok = true;
      for (var i = 0; i < core.length; i++) {
        if (core[i] !== existing[(offset + i) % core.length]) ok = false;
      }
      if (ok) return true;
    }
    return false;
  }

  /* The current run: the longest suffix of `icons` that is a
   * prefix of repetitions of `core`, read from the core's start.
   * runLength(icons, core) counts icons; complete repetitions
   * in the run are floor(runLength / core.length). */
  function runLength(icons, core) {
    if (!core || !core.length || !icons.length) return 0;
    for (var k = Math.min(icons.length, MAX_ICONS); k > 0; k--) {
      var ok = true;
      for (var i = 0; i < k; i++) {
        if (icons[icons.length - k + i] !== core[i % core.length]) {
          ok = false; break;
        }
      }
      if (ok) return k;
    }
    return 0;
  }

  /* Backwards detection: the shortest plausible repeating unit
   * the child is building, read off the END of what they placed.
   * A unit of length p is supported when the longest suffix that
   * is a prefix of its own repetitions (phase-aligned: the
   * suffix's first p icons are the unit) reaches at least p + 1
   * icons — one complete unit plus the start of its repetition;
   * a single unit alone is not yet repetition evidence. A
   * rotation of the current proposal wins over a shorter novel
   * unit; otherwise the shortest supported unit wins. */
  /* One candidate unit length p, tested against the end of
   * `icons`: the supported unit it finds there, or null. */
  function supportedUnit(icons, p) {
    /* Longest p-periodic suffix: start from the final unit
     * (length p, vacuously periodic) and extend left while
     * the icon entering the suffix matches the icon one unit
     * ahead of it — exactly the condition suffix[i] ===
     * suffix[i - p] for every i >= p inside the suffix. */
    var start = icons.length - p;
    while (start > 0 && icons[start - 1 + p] === icons[start - 1]) {
      start--;
    }
    var length = icons.length - start;
    if (length < p + 1) return null;
    var core = icons.slice(start, start + p);
    if (!isValidCore(core)) return null;
    /* The suffix must genuinely repeat: verify every icon
     * against the unit read from the suffix's start. */
    for (var i = p; i < length; i++) {
      if (icons[start + i] !== core[i % p]) return null;
    }
    return { core: core, p: p, startIndex: start,
      suffixLength: length };
  }

  function detectUnit(icons, existingCore) {
    var supported = [];
    for (var p = MIN_CORE; p <= MAX_CORE; p++) {
      if (icons.length < p + 1) continue;
      var unit = supportedUnit(icons, p);
      if (unit) supported.push(unit);
    }
    if (!supported.length) return null;
    if (existingCore) {
      for (var j = 0; j < supported.length; j++) {
        if (isRotation(supported[j].core, existingCore)) return supported[j];
      }
    }
    return supported[0];
  }

  /* The shortest-unit reading of a placed sequence: the
   * shortest valid core (2..6 icons, at least two distinct —
   * the same validity bar as everywhere else) whose
   * repetitions the whole sequence is a prefix of, or null.
   * This is the early-math reading of what a child is
   * building: AB from star,heart; still AB from
   * star,heart,star (never the longer star,heart,star unit);
   * AAB from star,star,heart. A single repeated element has
   * no reading — it is not a pattern. DISPLAY ONLY: this
   * never feeds detection or credit (detectUnit's stricter
   * bar — a unit plus the start of its repetition — still
   * governs adoption). */
  function shortestUnitReading(icons) {
    if (!icons || icons.length < MIN_CORE) return null;
    for (var p = MIN_CORE; p <= MAX_CORE && p <= icons.length; p++) {
      var core = icons.slice(0, p);
      if (!isValidCore(core)) continue;
      var ok = true;
      for (var i = p; i < icons.length; i++) {
        if (icons[i] !== core[i % p]) { ok = false; break; }
      }
      if (ok) return core;
    }
    return null;
  }

  return {
    MIN_CORE: MIN_CORE,
    MAX_CORE: MAX_CORE,
    MAX_ICONS: MAX_ICONS,
    PALETTE: PALETTE,
    PALETTE_LABELS: PALETTE_LABELS,
    SEASONAL: SEASONAL,
    isWhole: isWhole,
    knownIcon: knownIcon,
    exactPeriod: exactPeriod,
    isValidCore: isValidCore,
    isRotation: isRotation,
    runLength: runLength,
    detectUnit: detectUnit,
    shortestUnitReading: shortestUnitReading
  };
});
