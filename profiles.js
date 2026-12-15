/* Quest profiles — which capabilities a quest offers, by player, and
 * which level it plays at.
 *
 * A profile is capabilities, objectives, and (for the kids) a
 * hardcoded level. The default/general profile has no level: the
 * parent picks one on the landing page and it is remembered per
 * environment. The serving path decides which profile a visit gets;
 * under /test/ a stored choice may override the default, so Matt can
 * preview either child's quest there.
 *
 *   ayan    mentalAnswer + strategic moves, objectives cycle, cars, Medium
 *   aliya   no mental answer, no strategic moves, no objectives, mermaids, Easy
 *   default mentalAnswer + strategic moves, no objectives, cars, parent-chosen level
 *
 * Level precedence (resolveLevel): the profile's hardcoded level
 * (ayan/aliya) > the stored parent choice > the ?level= URL param >
 * 'medium'. The URL param can never override a kid's level.
 *
 * The first-paint inline script in each quest page inlines the same
 * path check (it cannot wait for this file) and exposes the resolved
 * profile NAME as window.__questProfile; game code then calls
 * QuestProfiles.getProfile(window.__questProfile) for the object and
 * QuestProfiles.resolveLevel(...) for the level.
 * Keep the two in sync: resolveProfile() below is the definition, the
 * inline copy is its mirror.
 *
 * Storage is namespaced per environment path (storageKeyFor,
 * levelStorageKeyFor), so a /test/ choice can never leak into /ayan/
 * or /aliya/ — each path has its own key.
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

  // level: the profile's hardcoded level, or null when the parent
  // picks it (default/general profile only). ayan plays Medium
  // (problems 10-50), aliya plays Easy (problems 2-20); the ranges
  // are the engines' LEVELS.
  /* questOperations / playOperations are the profile CEILINGS: the
   * operations this profile may ever be offered. A grown-up's stored
   * config (below) can only narrow within the ceiling, never widen
   * it. Today every profile's ceiling is both operations — the mixed
   * Quest is the default everywhere, including /ayan/ and /aliya/. */
  var OPERATIONS = ['addition', 'cancellation'];
  var profiles = {
    ayan: { mentalAnswer: true, strategic: true, objectives: 'cycle', theme: 'cars', level: 'medium',
      questOperations: ['addition', 'cancellation'], playOperations: ['addition', 'cancellation'] },
    aliya: { mentalAnswer: false, strategic: false, objectives: 'none', theme: 'mermaids', level: 'easy',
      questOperations: ['addition', 'cancellation'], playOperations: ['addition', 'cancellation'] },
    default: { mentalAnswer: true, strategic: true, objectives: 'none', theme: 'cars', level: null,
      questOperations: ['addition', 'cancellation'], playOperations: ['addition', 'cancellation'] },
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

  // localStorage key for the stored parent level choice, namespaced
  // per environment path exactly like storageKeyFor: a choice made on
  // /test/ never leaks into production, and the kid routes never get
  // a choice written (they have no picker) — but each path still gets
  // its own key so a stored value stays scoped to its environment.
  function levelStorageKeyFor(pathname) {
    pathname = pathname || '';
    if (pathname.indexOf('/ayan/') !== -1) return 'quest-level:/ayan/';
    if (pathname.indexOf('/aliya/') !== -1) return 'quest-level:/aliya/';
    if (pathname.indexOf('/test/') !== -1) return 'quest-level:/test/';
    return 'quest-level:/';
  }

  function isKnownLevel(name) {
    return name === 'easy' || name === 'medium' || name === 'big';
  }

  // The level a visit plays at, given the resolved profile NAME, the
  // stored parent choice (may be null) and the ?level= URL param (may
  // be null). Precedence: the profile's hardcoded level > the stored
  // parent choice > the URL param > 'medium'. A kid profile's level
  // can never be overridden by a stored choice or a URL — resolveLevel
  // returns it before looking at either. Unknown profile names fall
  // back to default (no hardcoded level).
  function resolveLevel(profileName, storedLevel, urlLevel) {
    var prof = getProfile(profileName);
    if (prof.level) return prof.level;
    if (isKnownLevel(storedLevel)) return storedLevel;
    if (isKnownLevel(urlLevel)) return urlLevel;
    return 'medium';
  }

  // ---- grown-up operation config -------------------------------------
  // A parent may narrow which operations the Quest mixes and which
  // Free Play cards show, per environment + profile. Defaults are
  // all-on: no stored config means the full mixed Quest and both
  // Play cards, zero extra effort. The config lives in localStorage
  // under configStorageKeyFor(); writing it never touches the
  // sessionStorage victory session.
  function environmentFor(pathname) {
    pathname = pathname || '';
    if (pathname.indexOf('/ayan/') !== -1) return '/ayan/';
    if (pathname.indexOf('/aliya/') !== -1) return '/aliya/';
    if (pathname.indexOf('/test/') !== -1) return '/test/';
    return '/';
  }

  function configStorageKeyFor(pathname, profileName) {
    var name = isKnown(profileName) ? profileName : 'default';
    return 'quest-config:' + environmentFor(pathname) + ':' + name;
  }

  function ceilingFor(profileName, group) {
    var prof = getProfile(profileName);
    var ceiling = group === 'play' ? prof.playOperations : prof.questOperations;
    var ops = OPERATIONS.filter(function (op) {
      return Array.isArray(ceiling) && ceiling.indexOf(op) !== -1;
    });
    return ops.length ? ops : OPERATIONS.slice();
  }

  /* Normalize a raw stored config (object, JSON string, or junk)
   * into a FRESH {quest:{addition,cancellation},play:{...}} object.
   * Corrupt/missing -> all true. A group with both false -> both
   * true (a quest with no operations is not a choice we honour).
   * The result is intersected with the profile ceiling; if that
   * intersection is empty the ceiling itself wins. The shared
   * profile object is never mutated. */
  function normalizeConfig(raw, profileName) {
    var parsed = raw;
    if (typeof raw === 'string') {
      try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) parsed = {};
    var out = {};
    ['quest', 'play'].forEach(function (group) {
      var ceiling = ceilingFor(profileName, group);
      var stored = parsed[group] && typeof parsed[group] === 'object' ? parsed[group] : {};
      var flags = {};
      OPERATIONS.forEach(function (op) {
        flags[op] = ceiling.indexOf(op) !== -1 && stored[op] !== false;
      });
      if (!OPERATIONS.some(function (op) { return flags[op]; })) {
        OPERATIONS.forEach(function (op) { flags[op] = ceiling.indexOf(op) !== -1; });
      }
      out[group] = flags;
    });
    return out;
  }

  // Stored JSON (or null/junk) -> normalized config for a profile.
  function resolveConfig(profileName, storedJson) {
    return normalizeConfig(storedJson, profileName);
  }

  function enabledOperations(config, group) {
    var flags = config && config[group] ? config[group] : {};
    var ops = OPERATIONS.filter(function (op) { return flags[op] !== false; });
    return ops.length ? ops : OPERATIONS.slice();
  }
  function enabledQuestOperations(config) { return enabledOperations(config, 'quest'); }
  function enabledPlayOperations(config) { return enabledOperations(config, 'play'); }


  return {
    profiles: profiles,
    OPERATIONS: OPERATIONS.slice(),
    resolveProfile: resolveProfile,
    getProfile: getProfile,
    storageKeyFor: storageKeyFor,
    levelStorageKeyFor: levelStorageKeyFor,
    isKnownLevel: isKnownLevel,
    resolveLevel: resolveLevel,
    configStorageKeyFor: configStorageKeyFor,
    normalizeConfig: normalizeConfig,
    resolveConfig: resolveConfig,
    enabledQuestOperations: enabledQuestOperations,
    enabledPlayOperations: enabledPlayOperations,
  };
});
