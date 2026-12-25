/* Christmas pack data. The shared engine (holiday-engine.js,
 * loaded by every page before the loader) supplies the whole
 * lifecycle; this file is data only — artwork pools, fallback,
 * topper and music — handed to HolidayEngine.create, which
 * exposes the effects object on this script element for the
 * loader to commit. The loader commits only a complete, current
 * pack; if the engine is missing this file stays inert and the
 * plain game is intact. */
(function (script) {
  'use strict';
  if (!script || !window.HolidayEngine) return;

  /* The full Christmas list, as supplied local SVG assets.
   * EVERY falling/riding pool draws from all eleven — ambient
   * snowfall, quest seasonal accent, move-burst riders and the
   * solve snowfall alike — shuffled in bags so the whole set
   * shows before any icon repeats. No generic stars or sparkles
   * anywhere in this layer: a five-pointed yellow star could
   * just be a star to a kid. The candy and cookie assets are
   * real artwork now, not emoji stand-ins. Christmas lights
   * are CSS dots, not emoji. */
  var CHRISTMAS_ICONS = ['holidays/christmas/snowflake',
    'holidays/christmas/tree', 'holidays/christmas/santa',
    'holidays/christmas/snowman', 'holidays/christmas/reindeer',
    'holidays/christmas/present', 'holidays/christmas/sleigh',
    'holidays/christmas/elf', 'holidays/christmas/bell',
    'holidays/christmas/candy', 'holidays/christmas/cookie'];

  var PACKS = {
    christmas: {
      /* Fallback single icon; the ambient layer uses the full set. */
      snowIcon: 'holidays/christmas/snowflake',
      /* Signature icon: the tree tops the answer. */
      topperIcon: 'holidays/christmas/tree',
      ambientIcons: CHRISTMAS_ICONS.slice(),
      accentIcons: CHRISTMAS_ICONS.slice(),
      /* Extra Christmas art riding on each existing move burst. */
      moveIcons: CHRISTMAS_ICONS.slice(),
      /* Solve / regroup / round-number snowfall. */
      solveIcons: CHRISTMAS_ICONS.slice(),
      /* Jingle Bells opening: E E E, E E E, E G C D E. 0 is a rest. */
      jingle: [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659],
      jingleStep: 0.16,
      /* Two-note bell for the Christmas explosion. */
      chime: [1047, 784],
      chimeStep: 0.14
    }
  };

  window.HolidayEngine.create(script, PACKS);
})(document.currentScript);
