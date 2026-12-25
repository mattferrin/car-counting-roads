/* New Year pack data. The shared engine (holiday-engine.js,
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

  /* The full New Year list, as supplied local SVG assets
   * (approved artwork package, pack ID aligned to the calendar
   * ID 'new-year'). EVERY falling/riding pool draws from all
   * eleven — ambient snowfall, quest seasonal accent, move-burst
   * riders and the solve snowfall alike — shuffled in bags so
   * the whole set shows before any icon repeats. No generic
   * stars or sparkles are added by this layer, and no emoji
   * stand-ins: every particle is the supplied artwork. The
   * garland lights are CSS dots, not emoji. */
  var NEW_YEAR_ICONS = ['holidays/new-year/midnight-clock',
    'holidays/new-year/firework', 'holidays/new-year/midnight-ball',
    'holidays/new-year/balloons', 'holidays/new-year/party-hat',
    'holidays/new-year/confetti-cannon', 'holidays/new-year/party-blower',
    'holidays/new-year/party-face', 'holidays/new-year/midnight-bells',
    'holidays/new-year/streamers', 'holidays/new-year/january-one'];

  var PACKS = {
    'new-year': {
      /* Fallback single icon (the approved firework); the
       * ambient layer uses the full set. */
      snowIcon: 'holidays/new-year/firework',
      /* Signature icon: the midnight clock tops the answer. */
      topperIcon: 'holidays/new-year/midnight-clock',
      ambientIcons: NEW_YEAR_ICONS.slice(),
      accentIcons: NEW_YEAR_ICONS.slice(),
      /* Extra New Year art riding on each existing move burst. */
      moveIcons: NEW_YEAR_ICONS.slice(),
      /* Solve / regroup / round-number snowfall. */
      solveIcons: NEW_YEAR_ICONS.slice(),
      /* Auld Lang Syne opening (traditional), in G:
       * D G G G B A G A, B G G B D(high) B A G. 0 is a rest. */
      jingle: [294, 392, 392, 392, 494, 440, 392, 440,
        494, 392, 392, 494, 587, 494, 440, 392],
      jingleStep: 0.19,
      /* Two-note midnight-bell chime for the explosion. */
      chime: [1319, 988],
      chimeStep: 0.14
    }
  };

  window.HolidayEngine.create(script, PACKS);
})(document.currentScript);
