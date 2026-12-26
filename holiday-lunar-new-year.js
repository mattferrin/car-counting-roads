/* Lunar New Year pack data. The shared engine (holiday-engine.js,
 * loaded by every page before the loader) supplies the whole
 * lifecycle — same timing, placement and particle budgets as
 * every other pack; this file is data only (artwork, topper,
 * fallback, music), handed to HolidayEngine.create, which
 * exposes the effects object on this script element for the
 * loader to commit. The loader commits only a complete, current
 * pack; if the engine is missing this file stays inert and the
 * plain game is intact. */
(function (script) {
  'use strict';
  if (!script || !window.HolidayEngine) return;

  /* The full Lunar New Year list, as supplied local SVG assets
   * (approved artwork package, pack ID aligned to the calendar
   * ID 'lunar-new-year'). EVERY falling/riding pool draws from
   * all eleven — ambient snowfall, quest seasonal accent,
   * move-burst riders and the solve snowfall alike — shuffled
   * in bags so the whole set shows before any icon repeats.
   * No generic stars or sparkles are added by this layer, and
   * no emoji stand-ins: every particle is the supplied artwork.
   * The garland lights are CSS dots, not emoji. The set is
   * year-proof: no zodiac animal, so it serves every Lunar New
   * Year the calendar schedules. */
  var LUNAR_NEW_YEAR_ICONS = ['holidays/lunar-new-year/lantern',
    'holidays/lunar-new-year/gold-coins',
    'holidays/lunar-new-year/red-envelope',
    'holidays/lunar-new-year/dragon',
    'holidays/lunar-new-year/lion-dance',
    'holidays/lunar-new-year/firecrackers',
    'holidays/lunar-new-year/mandarin',
    'holidays/lunar-new-year/gold-ingot',
    'holidays/lunar-new-year/dumpling',
    'holidays/lunar-new-year/plum-blossom',
    'holidays/lunar-new-year/koi'];

  var PACKS = {
    'lunar-new-year': {
      /* Fallback single icon (the approved gold coin, the one
       * icon that stays legible at particle size); the ambient
       * layer uses the full set. */
      snowIcon: 'holidays/lunar-new-year/gold-coins',
      /* Signature icon: the lantern tops the answer. */
      topperIcon: 'holidays/lunar-new-year/lantern',
      ambientIcons: LUNAR_NEW_YEAR_ICONS.slice(),
      accentIcons: LUNAR_NEW_YEAR_ICONS.slice(),
      /* Extra Lunar New Year art riding on each existing move burst. */
      moveIcons: LUNAR_NEW_YEAR_ICONS.slice(),
      /* Solve / regroup / round-number snowfall. */
      solveIcons: LUNAR_NEW_YEAR_ICONS.slice(),
      /* Festive pentatonic motif (original, C major pentatonic):
       * C D E G E D C D, E G A G E D C G(low). 0 is a rest. */
      jingle: [523, 587, 659, 784, 659, 587, 523, 587,
        659, 784, 880, 784, 659, 587, 523, 392],
      jingleStep: 0.17,
      /* Two-note rising celebration chime for the explosion. */
      chime: [659, 988],
      chimeStep: 0.14
    }
  };

  window.HolidayEngine.create(script, PACKS);
})(document.currentScript);
