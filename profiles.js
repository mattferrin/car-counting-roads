/* Quest profiles — which capabilities a quest offers, by player.
 *
 * A profile is capabilities and objectives only, independent of numeric
 * range: no age or level is hardcoded here. The serving path decides
 * which profile a visit gets; under /test/ a stored choice may override
 * the default, so Matt can preview either child's quest there.
 *
 *   ayan    mentalAnswer + strategic moves, objectives cycle, cars
 *   aliya   no mental answer, no strategic moves, no objectives, mermaids
 *   default mentalAnswer + strategic moves, no objectives, cars
 *
 * The first-paint inline script in each quest page inlines the same
 * path check (it cannot wait for this file) and exposes the resolved
 * profile NAME as window.__questProfile; game code then calls
 * QuestProfiles.getProfile(window.__questProfile) for the object.
 * Keep the two in sync: resolveProfile() below is the definition, the
 * inline copy is its mirror.
 *
 * Storage is namespaced per environment path (storageKeyFor), so a
 * /test/ choice can never leak into /ayan/ or /aliya/ — each path has
 * its own key.
 *
 * Works in browsers and in Node (for tests):
 *   <script src="profiles.js">  -> window.QuestProfiles
 *   const P = require('./profiles.js');
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.QuestProfiles = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var profiles = {
    ayan: { mentalAnswer: true, strategic: true, objectives: 'cycle', theme: 'cars' },
    aliya: { mentalAnswer: false, strategic: false, objectives: 'none', theme: 'mermaids' },
    default: { mentalAnswer: true, strategic: true, objectives: 'none', theme: 'cars' },
  };

  function isKnown(name) {
    return typeof name === 'string' && Object.prototype.hasOwnProperty.call(profiles, name);
  }

  // Pure: pathname + the stored /test/ override (if any) -> profile NAME.
  // '/ayan/' -> 'ayan'; '/aliya/' -> 'aliya'; '/test/' -> the stored
  // override when it names a known profile, else 'default'; anything
  // else (production '/') -> 'default'. Nested paths count: the check
  // is "contains", the same as the theme branch in the pages.
  function resolveProfile(pathname, storedOverride) {
    pathname = pathname || '';
    if (pathname.indexOf('/ayan/') !== -1) return 'ayan';
    if (pathname.indexOf('/aliya/') !== -1) return 'aliya';
    if (pathname.indexOf('/test/') !== -1) return isKnown(storedOverride) ? storedOverride : 'default';
    return 'default';
  }

  // The profile object for a name; unknown names fall back to default.
  function getProfile(name) {
    return profiles[isKnown(name) ? name : 'default'];
  }

  // localStorage key for the stored profile choice, namespaced per
  // environment path so a choice made in one environment can never leak
  // into another. Only /test/ reads a stored override today; the other
  // paths still get their own key so a future stored choice stays
  // scoped to its own environment.
  function storageKeyFor(pathname) {
    pathname = pathname || '';
    if (pathname.indexOf('/ayan/') !== -1) return 'quest-profile:/ayan/';
    if (pathname.indexOf('/aliya/') !== -1) return 'quest-profile:/aliya/';
    if (pathname.indexOf('/test/') !== -1) return 'quest-profile:/test/';
    return 'quest-profile:/';
  }

  return {
    profiles: profiles,
    resolveProfile: resolveProfile,
    getProfile: getProfile,
    storageKeyFor: storageKeyFor,
  };
});
