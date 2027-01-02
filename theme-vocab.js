/* Theme vocabulary — each world's own words for its countable
 * objects. Since the theme-consistency redesign (2027-01-01) the
 * nouns live in the theme bundles (theme-bundle-cars.js /
 * theme-bundle-mermaids.js, the nouns role) and this file is the
 * derivation every existing consumer already reads: same API
 * (THEMES, forTheme), no literals of its own. Copy that names the
 * world's objects — Parental Settings' counting pair above all —
 * reads its nouns from here and never carries its own: a settings
 * string that hard-codes one world's noun names the wrong world
 * to every family in the other (Matt, 2026-12-29). */
(function (root) {
  'use strict';

  /* In the Node realm (suites require this file directly) the
   * bundles are not loaded yet: pull them — they register on
   * the same root. In the browser the pages load them first. */
  if (typeof require === 'function' &&
      !(root.ThemeBundles && root.ThemeBundles.cars)) {
    try {
      require('./theme-bundle-cars.js');
      require('./theme-bundle-mermaids.js');
    } catch (e) {}
  }

  var THEMES = {};
  var all = root.ThemeBundles || {};
  Object.keys(all).forEach(function (key) {
    if (all[key] && all[key].nouns) THEMES[key] = all[key].nouns;
  });

  /* The vocabulary of a world; an unknown name resolves to the
   * resolved world's vocabulary (the resolver's verdict on this
   * page), never to a hard-coded world. */
  function forTheme(theme) {
    if (THEMES[theme]) return THEMES[theme];
    var resolved = root.ThemeRuntime ? root.ThemeRuntime.theme() : null;
    return THEMES[resolved] || { thing: '', things: '', thingsTitle: '' };
  }

  var api = { THEMES: THEMES, forTheme: forTheme };
  root.ThemeVocab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
