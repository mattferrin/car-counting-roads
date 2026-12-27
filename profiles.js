/* Parent-owned configuration and Quest profiles.
 *
 * One normalized, versioned configuration is shared by every entry
 * point and isolated by environment + profile:
 *
 *   {
 *     version: 2,
 *     operations: { addition: true, cancellation: true },
 *     modes: { guided: true, free: true },
 *     independentAnswers: true,
 *     soundAllowed: true,
 *     theme: 'cars',
 *     range: { lower: 0, upper: 20 }
 *   }
 *
 * "Guided" is Quest; "free" is Free Play. The same operations apply
 * in both enabled modes. Quest ordinary problems are drawn from
 * the single legal set in quest-range.js: both operands in the
 * inclusive range (positive; subtraction first >= second) and the
 * answer never above the range maximum — the minimum bounds the
 * starting numbers only, never the answer. Free Play permits each
 * operand independently from zero through range.upper. URLs never
 * override this configuration.
 *
 * There is one profile, `default`: strategic moves on, cars,
 * new default 0-20, independent answers on. The retired per-kid
 * environments (/ayan/, /aliya/) and their personalized profiles
 * are gone; parents differentiate through this configuration
 * (range, theme, operations, modes, independent answers) alone.
 *
 * Legacy migration: a stored Easy/Medium/Big choice becomes
 * 2-20 / 10-50 / 20-100. The old per-mode operation matrix becomes
 * the shared operations when both rows match. If the rows differ,
 * no shared operations+modes value can represent it without either
 * broadening one mode or eliminating an operation somewhere, so the
 * normalized result carries needsResolution with the exact legacy
 * matrix. Entry points must not start play from that draft; the
 * landing page asks the parent to explicitly confirm a replacement.
 *
 * Works in browsers and in Node:
 *   <script src="profiles.js"> -> window.QuestProfiles
 *   const P = require('./profiles.js');
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.QuestProfiles = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CONFIG_VERSION = 2;
  var OPERATIONS = ['addition', 'cancellation'];
  var MODES = ['guided', 'free'];
  var THEMES = ['cars', 'mermaids'];
  var LEVEL_RANGES = {
    easy: { lower: 2, upper: 20 },
    medium: { lower: 10, upper: 50 },
    big: { lower: 20, upper: 100 }
  };

  /* mentalAnswer is a ceiling, not the effective setting: the
   * single default profile follows the parent configuration.
   * strategic and objectives are likewise profile-level pedagogy,
   * not parent configuration. questOperations/playOperations
   * remain as the (currently both-operations) ceilings for older
   * callers. */
  var profiles = {
    default: { mentalAnswer: true, strategic: true, objectives: 'none', theme: 'cars',
      defaultRange: { lower: 0, upper: 20 }, defaultIndependentAnswers: true,
      questOperations: ['addition', 'cancellation'], playOperations: ['addition', 'cancellation'] }
  };

  function isKnown(name) {
    return typeof name === 'string' && Object.prototype.hasOwnProperty.call(profiles, name);
  }
  function profileName(name) { return isKnown(name) ? name : 'default'; }
  function getProfile(name) { return profiles[profileName(name)]; }

  function resolveProfile(pathname, storedOverride) {
    /* One profile for every environment: the retired kid
     * environments no longer resolve a personalized profile, and
     * no stored or URL override is honoured. */
    void pathname;
    void storedOverride;
    return 'default';
  }

  function environmentFor(pathname) {
    pathname = pathname || '';
    if (pathname.indexOf('/test/') !== -1) return '/test/';
    return '/';
  }
  function storageKeyFor(pathname) { return 'quest-profile:' + environmentFor(pathname); }
  function levelStorageKeyFor(pathname) { return 'quest-level:' + environmentFor(pathname); }
  function configStorageKeyFor(pathname, name) {
    return 'quest-config:' + environmentFor(pathname) + ':' + profileName(name);
  }
  function isKnownLevel(name) {
    return name === 'easy' || name === 'medium' || name === 'big';
  }

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function parse(raw) {
    if (typeof raw !== 'string') return raw;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }
  function isObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }
  function clampInteger(value, fallback) {
    var n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) n = fallback;
    return Math.max(0, Math.min(100, Math.round(n)));
  }
  function normalizeFlags(raw, keys, defaults) {
    var out = {};
    keys.forEach(function (key) {
      out[key] = isObject(raw) && typeof raw[key] === 'boolean' ? raw[key] : defaults[key];
    });
    if (!keys.some(function (key) { return out[key]; })) {
      keys.forEach(function (key) { out[key] = defaults[key]; });
    }
    return out;
  }
  function normalizeRange(raw, fallback, guided) {
    var source = isObject(raw) ? raw : {};
    var lower = clampInteger(source.lower, fallback.lower);
    var upper = clampInteger(source.upper, fallback.upper);
    if (lower > upper) lower = upper;
    if (guided && upper < 1) {
      upper = 1;
      if (lower > upper) lower = upper;
    }
    return { lower: lower, upper: upper };
  }

  /* Selector floor (Matt, 2026-12-27): because the range maximum
   * also binds the answer, a guided configuration must always be
   * able to form at least one complete in-range problem for an
   * enabled operation. Every settings change runs through
   * normalizeConfig and the settings page re-renders its handles
   * from the normalized result, so enforcing the floor here IS
   * selector behaviour: an infeasible combination can never be
   * picked or saved in the first place, and no stored choice is
   * ever widened after the fact. Only addition needs a floor —
   * its smallest complete problem is effLower + effLower, so
   * upper must reach 2 * effLower. Subtraction's answer only
   * shrinks, so any guided-valid range can always form one and
   * gets no floor. When the floor itself exceeds 100, lower
   * comes down to 50, the largest lower bound whose floor (100)
   * still fits. */
  function rangeWithFeasibilityFloor(range, operations, guided) {
    if (!guided || !operations || !operations.addition) return range;
    var floor = 2 * Math.max(1, range.lower);
    if (floor > 100) return { lower: 50, upper: 100 };
    if (range.upper < floor) return { lower: range.lower, upper: floor };
    return range;
  }

  function defaultConfig(name) {
    var prof = getProfile(name);
    return {
      version: CONFIG_VERSION,
      operations: { addition: true, cancellation: true },
      modes: { guided: true, free: true },
      independentAnswers: !!prof.defaultIndependentAnswers,
      soundAllowed: true,
      theme: prof.theme,
      range: clone(prof.defaultRange)
    };
  }

  function legacyRow(raw, group) {
    var source = isObject(raw) && isObject(raw[group]) ? raw[group] : {};
    var row = {
      addition: source.addition !== false,
      cancellation: source.cancellation !== false
    };
    if (!row.addition && !row.cancellation) {
      row.addition = true;
      row.cancellation = true;
    }
    return row;
  }
  function sameRow(a, b) {
    return a.addition === b.addition && a.cancellation === b.cancellation;
  }

  /* Normalize v2, migrate the legacy shape, or return the profile
   * default. legacy may be { level: 'easy'|'medium'|'big' } — the
   * stored level for this environment, read by loadConfig(). */
  function normalizeConfig(raw, name, legacy) {
    var prof = getProfile(name);
    var defaults = defaultConfig(name);
    var parsed = parse(raw);
    var legacyLevel = legacy && isKnownLevel(legacy.level) ? legacy.level : null;
    if (profileName(name) === 'default' && legacyLevel) {
      defaults.range = clone(LEVEL_RANGES[legacyLevel]);
      /* An existing general setup had independent answering through
       * the old default profile; only a brand-new general setup gets
       * the new on default. A legacy operation config below also
       * proves an existing setup. */
      defaults.independentAnswers = true;
    }

    if (!isObject(parsed)) return defaults;

    if (parsed.version === CONFIG_VERSION) {
      var modes = normalizeFlags(parsed.modes, MODES, defaults.modes);
      var out = {
        version: CONFIG_VERSION,
        operations: normalizeFlags(parsed.operations, OPERATIONS, defaults.operations),
        modes: modes,
        independentAnswers: prof.mentalAnswer &&
          (typeof parsed.independentAnswers === 'boolean'
            ? parsed.independentAnswers : defaults.independentAnswers),
        soundAllowed: parsed.soundAllowed !== false,
        theme: THEMES.indexOf(parsed.theme) !== -1 ? parsed.theme : defaults.theme,
        range: normalizeRange(parsed.range, defaults.range, modes.guided)
      };
      out.range = rangeWithFeasibilityFloor(out.range, out.operations, modes.guided);
      if (isObject(parsed.needsResolution) &&
          isObject(parsed.needsResolution.quest) &&
          isObject(parsed.needsResolution.play)) {
        out.needsResolution = {
          quest: legacyRow(parsed.needsResolution, 'quest'),
          play: legacyRow(parsed.needsResolution, 'play')
        };
      }
      return out;
    }

    /* Legacy per-mode operation config (no version). Its presence
     * means this is an existing setup, so general independent
     * answering stays as the old default profile offered it. */
    if (isObject(parsed.quest) || isObject(parsed.play)) {
      var quest = legacyRow(parsed, 'quest');
      var play = legacyRow(parsed, 'play');
      var migrated = clone(defaults);
      migrated.independentAnswers = !!prof.mentalAnswer;
      migrated.operations = {
        addition: quest.addition || play.addition,
        cancellation: quest.cancellation || play.cancellation
      };
      migrated.modes = { guided: true, free: true };
      migrated.range = normalizeRange(migrated.range, defaults.range, true);
      migrated.range = rangeWithFeasibilityFloor(migrated.range, migrated.operations, true);
      if (!sameRow(quest, play)) {
        migrated.needsResolution = { quest: quest, play: play };
      }
      return migrated;
    }

    return defaults;
  }


  function enabledOperations(config) {
    var flags = config && config.operations ? config.operations : {};
    var ops = OPERATIONS.filter(function (op) { return flags[op] !== false; });
    return ops.length ? ops : OPERATIONS.slice();
  }
  function enabledModes(config) {
    var flags = config && config.modes ? config.modes : {};
    var modes = MODES.filter(function (mode) { return flags[mode] !== false; });
    return modes.length ? modes : MODES.slice();
  }
  function enabledQuestOperations(config) {
    return config && config.modes && config.modes.guided === false
      ? [] : enabledOperations(config);
  }
  function enabledPlayOperations(config) {
    return config && config.modes && config.modes.free === false
      ? [] : enabledOperations(config);
  }
  function isEnabled(config, operation, mode) {
    if (!config || config.needsResolution) return false;
    if (OPERATIONS.indexOf(operation) === -1 || MODES.indexOf(mode) === -1) return false;
    return enabledOperations(config).indexOf(operation) !== -1 &&
      enabledModes(config).indexOf(mode) !== -1;
  }
  function effectiveIndependentAnswers(config, name) {
    return !!(config && !config.needsResolution && config.modes &&
      config.modes.guided !== false && config.independentAnswers &&
      getProfile(name).mentalAnswer);
  }

  function storageOrNull(storage) {
    if (storage) return storage;
    try { return (typeof localStorage !== 'undefined' && localStorage) || null; } catch (e) { return null; }
  }
  /* Legacy kid-environment config keys, retired with the /ayan/
   * and /aliya/ environments. Read once by loadConfig's one-time
   * adoption below; never written. */
  var LEGACY_KID_CONFIG_KEYS = [
    'quest-config:/ayan/:ayan',
    'quest-config:/aliya/:aliya'
  ];

  /* The one read path for every entry point. The profile is always
   * the default profile, and both the config and the legacy level
   * are read under this environment's keys only.
   *
   * One-time adoption: when this environment has no stored config
   * yet, a config saved under a retired kid environment is adopted
   * (first found wins), normalized against the default profile,
   * and saved under this environment's key, so a kid's iPad keeps
   * the setup a parent configured there. Only the configuration
   * migrates — no progress or other storage is touched. */
  function loadConfig(pathname, storage) {
    var store = storageOrNull(storage);
    var name = resolveProfile(pathname, null);
    var stored = null;
    var level = null;
    try { stored = store && store.getItem(configStorageKeyFor(pathname, name)); } catch (e) {}
    try { level = store && store.getItem(levelStorageKeyFor(pathname)); } catch (e) {}
    if (stored === null && store && environmentFor(pathname) === '/') {
      for (var i = 0; i < LEGACY_KID_CONFIG_KEYS.length; i++) {
        var legacyStored = null;
        try { legacyStored = store.getItem(LEGACY_KID_CONFIG_KEYS[i]); } catch (e) {}
        if (legacyStored !== null) {
          var adopted = normalizeConfig(legacyStored, name, { level: level });
          try { store.setItem(configStorageKeyFor(pathname, name), JSON.stringify(adopted)); } catch (e) {}
          return {
            profileName: name,
            profile: getProfile(name),
            config: adopted,
            configKey: configStorageKeyFor(pathname, name),
            hadStoredConfig: false,
            hadLegacyLevel: level !== null,
            adoptedLegacyConfig: true
          };
        }
      }
    }
    return {
      profileName: name,
      profile: getProfile(name),
      config: normalizeConfig(stored, name, { level: level }),
      configKey: configStorageKeyFor(pathname, name),
      /* Provenance of this load, for the landing page's one-time
       * first-visit direction: a first visit has none of these. */
      hadStoredConfig: stored !== null,
      hadLegacyLevel: level !== null,
      adoptedLegacyConfig: false
    };
  }
  function saveConfig(pathname, name, config, storage) {
    var store = storageOrNull(storage);
    var normalized = normalizeConfig(config, name);
    try {
      if (store) store.setItem(configStorageKeyFor(pathname, name), JSON.stringify(normalized));
    } catch (e) {}
    return normalized;
  }

  return {
    CONFIG_VERSION: CONFIG_VERSION,
    OPERATIONS: OPERATIONS.slice(),
    MODES: MODES.slice(),
    THEMES: THEMES.slice(),
    LEVEL_RANGES: clone(LEVEL_RANGES),
    profiles: profiles,
    resolveProfile: resolveProfile,
    getProfile: getProfile,
    environmentFor: environmentFor,
    storageKeyFor: storageKeyFor,
    levelStorageKeyFor: levelStorageKeyFor,
    configStorageKeyFor: configStorageKeyFor,
    isKnownLevel: isKnownLevel,
    defaultConfig: defaultConfig,
    normalizeConfig: normalizeConfig,
    enabledOperations: enabledOperations,
    enabledModes: enabledModes,
    enabledQuestOperations: enabledQuestOperations,
    enabledPlayOperations: enabledPlayOperations,
    isEnabled: isEnabled,
    effectiveIndependentAnswers: effectiveIndependentAnswers,
    loadConfig: loadConfig,
    saveConfig: saveConfig
  };
});
