/* Theme vocabulary — each world's own words for its
 * countable objects, declared once, here, in the themes'
 * own words (the same nouns the games' theme tables use:
 * car/cars, mermaid/mermaids). Copy that names the world's
 * objects — Parental Settings' counting pair above all —
 * reads its nouns from this declaration and never carries
 * its own: a settings string that hard-codes one world's
 * noun names the wrong world to every family in the other
 * (Matt, 2026-12-29). Adding a world is adding its entry;
 * no consumer changes. */
(function (root) {
  'use strict';

  var THEMES = {
    cars: { thing: 'car', things: 'cars', thingsTitle: 'Cars' },
    mermaids: { thing: 'mermaid', things: 'mermaids', thingsTitle: 'Mermaids' }
  };

  /* The vocabulary of a world; an unknown name resolves to
   * the default world (cars), as everywhere else on the site. */
  function forTheme(theme) {
    return THEMES[theme === 'mermaids' ? 'mermaids' : 'cars'];
  }

  var api = { THEMES: THEMES, forTheme: forTheme };
  root.ThemeVocab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
