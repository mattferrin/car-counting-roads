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
 * The record may also carry a `wordQuest` section: the Word
 * Solve settings record, whose shape and validation belong to
 * word-quest-settings.js (its store, WordQuestSettings, is the
 * section's only writer). Normalization preserves the section
 * untouched when present and never invents one — an absent
 * section means the Words defaults, which the store supplies
 * on read. A writer holding a whole-config draft of this
 * record (parent-settings.js) takes the section from storage
 * at save time, never from the draft, so the record's two
 * writers cannot clobber each other's fields.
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
/* ---- Types -------------------------------------------------------
 * JSDoc typedefs for the shapes this module's contract uses, stated
 * from the header contract above and from the module's consumers
 * (the settings page and every entry point consume the normalized
 * config; quest-range.js consumes its range). Checked with
 * `tsc --checkJs` via scripts/tsconfig.profiles.json — see that
 * file for the one-line command.
 *
 * Two sides of one door. The raw input is deliberately untyped
 * (`*` at every boundary below): it may be a stored JSON string or
 * an in-memory value of any shape, written by this or an older
 * version of the app, any field present, missing, or of the wrong
 * type — RawConfig inventories the fields an input may carry, each
 * one unknown. NormalizedConfig is what normalizeConfig returns:
 * every field present, the range bounds finite integers (never
 * strings, never NaN), ordered and clamped per the header
 * contract. Its range is named RangeBounds, the same name and
 * shape quest-range.js declares for the normalized range it
 * consumes — one shape, named once in each module that speaks
 * it. */
/**
 * @typedef {{lower: number, upper: number}} RangeBounds
 * @typedef {'cars'|'mermaids'} ThemeName
 * @typedef {{addition: boolean, cancellation: boolean}} OperationFlags
 * @typedef {{guided: boolean, free: boolean}} ModeFlags
 * @typedef {{quest: OperationFlags, play: OperationFlags}} NeedsResolution
 * @typedef {Object} RawConfig
 * @property {unknown} [version]
 * @property {unknown} [operations]
 * @property {unknown} [modes]
 * @property {unknown} [independentAnswers]
 * @property {unknown} [soundAllowed]
 * @property {unknown} [theme]
 * @property {unknown} [range]
 * @property {unknown} [wordQuest]
 * @property {unknown} [needsResolution]
 * @property {unknown} [quest]
 * @property {unknown} [play]
 * @typedef {Object} NormalizedConfig
 * @property {number} version
 * @property {OperationFlags} operations
 * @property {ModeFlags} modes
 * @property {boolean} independentAnswers
 * @property {boolean} soundAllowed
 * @property {ThemeName|null} theme the family's world, or null when
 *   no world has been chosen yet (theme-consistency redesign,
 *   2027-01-01: an absent or invalid stored theme stays UNSET —
 *   "no answer" never silently becomes a world; the gate asks, and
 *   only Parental Settings' saveTheme may set the field)
 * @property {RangeBounds} range
 * @property {Object} [wordQuest] the Word Solve settings record,
 *   carried through untouched when present (word-quest-settings.js
 *   owns its shape and validates it on every read)
 * @property {NeedsResolution} [needsResolution]
 * @typedef {Object} QuestProfile
 * @property {boolean} mentalAnswer
 * @property {boolean} strategic
 * @property {string} objectives
 * @property {ThemeName} theme
 * @property {RangeBounds} defaultRange
 * @property {boolean} defaultIndependentAnswers
 * @property {string[]} questOperations
 * @property {string[]} playOperations
 * @typedef {Object} LoadedConfig
 * @property {string} profileName
 * @property {QuestProfile} profile
 * @property {NormalizedConfig} config
 * @property {string} configKey
 * @property {boolean} hadStoredConfig
 * @property {boolean} hadLegacyLevel
 * @property {boolean} adoptedLegacyConfig
 */
/* The module's public surface, as returned by the factory. */
/**
 * @typedef {Object} QuestProfilesApi
 * @property {number} CONFIG_VERSION
 * @property {string[]} OPERATIONS
 * @property {string[]} MODES
 * @property {ThemeName[]} THEMES
 * @property {Object.<string, RangeBounds>} LEVEL_RANGES
 * @property {Object.<string, QuestProfile>} profiles
 * @property {function(*, *): string} resolveProfile
 * @property {function(*): QuestProfile} getProfile
 * @property {function(string=): string} environmentFor
 * @property {function(string=): string} storageKeyFor
 * @property {function(string=): string} levelStorageKeyFor
 * @property {function(string=, *): string} configStorageKeyFor
 * @property {function(*): boolean} isKnownLevel
 * @property {function(*): NormalizedConfig} defaultConfig
 * @property {function(*, *, *): NormalizedConfig} normalizeConfig
 * @property {function(NormalizedConfig=): string[]} enabledOperations
 * @property {function(NormalizedConfig=): string[]} enabledModes
 * @property {function(NormalizedConfig=): string[]} enabledQuestOperations
 * @property {function(NormalizedConfig=): string[]} enabledPlayOperations
 * @property {function(NormalizedConfig, string, string): boolean} isEnabled
 * @property {function(NormalizedConfig, *): boolean} effectiveIndependentAnswers
 * @property {function(string=, *): LoadedConfig} loadConfig
 * @property {function(string=, *, *, *): NormalizedConfig} saveConfig
 * @property {function(string=, *, *, *): NormalizedConfig} saveTheme
 */
(function (/** @type {*} */ root, /** @type {function(): QuestProfilesApi} */ factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.QuestProfiles = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CONFIG_VERSION = 2;
  var OPERATIONS = ['addition', 'cancellation'];
  var MODES = ['guided', 'free'];
  /** @type {ThemeName[]} */
  var THEMES = ['cars', 'mermaids'];
  /** @type {Object.<string, RangeBounds>} */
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
  /** @type {Object.<string, QuestProfile>} */
  var profiles = {
    default: { mentalAnswer: true, strategic: true, objectives: 'none', theme: 'cars',
      defaultRange: { lower: 0, upper: 20 }, defaultIndependentAnswers: true,
      questOperations: ['addition', 'cancellation'], playOperations: ['addition', 'cancellation'] }
  };

  /** @param {*} name @returns {boolean} */
  function isKnown(name) {
    return typeof name === 'string' && Object.prototype.hasOwnProperty.call(profiles, name);
  }
  /** @param {*} name @returns {string} */
  function profileName(name) { return isKnown(name) ? name : 'default'; }
  /** @param {*} name @returns {QuestProfile} */
  function getProfile(name) { return profiles[profileName(name)]; }

  /** @param {*} pathname @param {*} storedOverride @returns {string} */
  function resolveProfile(pathname, storedOverride) {
    /* One profile for every environment: the retired kid
     * environments no longer resolve a personalized profile, and
     * no stored or URL override is honoured. */
    void pathname;
    void storedOverride;
    return 'default';
  }

  /** @param {string} [pathname] @returns {string} */
  function environmentFor(pathname) {
    pathname = pathname || '';
    if (pathname.indexOf('/test/') !== -1) return '/test/';
    return '/';
  }
  /** @param {string} [pathname] @returns {string} */
  function storageKeyFor(pathname) { return 'quest-profile:' + environmentFor(pathname); }
  /** @param {string} [pathname] @returns {string} */
  function levelStorageKeyFor(pathname) { return 'quest-level:' + environmentFor(pathname); }
  /** @param {string|undefined} pathname @param {*} name @returns {string} */
  function configStorageKeyFor(pathname, name) {
    return 'quest-config:' + environmentFor(pathname) + ':' + profileName(name);
  }
  /** @param {*} name @returns {boolean} */
  function isKnownLevel(name) {
    return name === 'easy' || name === 'medium' || name === 'big';
  }

  /** @template T @param {T} value @returns {T} */
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  /** @param {*} raw @returns {*} */
  function parse(raw) {
    if (typeof raw !== 'string') return raw;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }
  /** @param {*} value @returns {boolean} */
  function isObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }
  /** @param {*} value @param {number} fallback @returns {number} */
  function clampInteger(value, fallback) {
    var n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) n = fallback;
    return Math.max(0, Math.min(100, Math.round(n)));
  }
  /** @template {Object.<string, boolean>} T
   * @param {*} raw @param {string[]} keys @param {T} defaults
   * @param {boolean} [allowAllOff] @returns {T} */
  function normalizeFlags(raw, keys, defaults, allowAllOff) {
    /* Built key by key from the caller's key list, so the scratch
     * object itself is dynamic; the declared T at the boundary is
     * the contract, and the junk suite verifies it at runtime. */
    /** @type {*} */
    var out = {};
    keys.forEach(function (key) {
      out[key] = isObject(raw) && typeof raw[key] === 'boolean' ? raw[key] : defaults[key];
    });
    if (!allowAllOff && !keys.some(function (key) { return out[key]; })) {
      keys.forEach(function (key) { out[key] = defaults[key]; });
    }
    return out;
  }
  /** @param {*} raw @param {RangeBounds} fallback @param {boolean} [guided] @returns {RangeBounds} */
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
  /** @param {RangeBounds} range @param {OperationFlags} operations @param {boolean} guided @returns {RangeBounds} */
  function rangeWithFeasibilityFloor(range, operations, guided) {
    if (!guided || !operations || !operations.addition) return range;
    var floor = 2 * Math.max(1, range.lower);
    if (floor > 100) return { lower: 50, upper: 100 };
    if (range.upper < floor) return { lower: range.lower, upper: floor };
    return range;
  }

  /** @param {*} name @returns {NormalizedConfig} */
  function defaultConfig(name) {
    var prof = getProfile(name);
    return {
      version: CONFIG_VERSION,
      operations: { addition: true, cancellation: true },
      modes: { guided: true, free: true },
      independentAnswers: !!prof.defaultIndependentAnswers,
      soundAllowed: true,
      /* A fresh setup has NO world until a parent chooses one in
       * Parental Settings (theme-consistency redesign): the
       * profile's theme names the world legacy setups were served,
       * and only the legacy migration below may still adopt it. */
      theme: null,
      range: clone(prof.defaultRange)
    };
  }

  /** @param {*} raw @param {string} group @returns {OperationFlags} */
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
  /** @param {OperationFlags} a @param {OperationFlags} b @returns {boolean} */
  function sameRow(a, b) {
    return a.addition === b.addition && a.cancellation === b.cancellation;
  }

  /* The Word Solve settings section rides the record untouched:
   * word-quest-settings.js owns its shape and validates on every
   * read, so normalization only preserves it. An absent section
   * stays absent — the store reads absence as the Words
   * defaults. */
  /** @param {NormalizedConfig} out @param {*} parsed */
  function carryWordQuestSection(out, parsed) {
    if (isObject(parsed.wordQuest)) out.wordQuest = clone(parsed.wordQuest);
  }

  /* Normalize v2, migrate the legacy shape, or return the profile
   * default. legacy may be { level: 'easy'|'medium'|'big' } — the
   * stored level for this environment, read by loadConfig(). */
  /** @param {*} raw @param {*} [name] @param {{level?: *}} [legacy] @returns {NormalizedConfig} */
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
      /* Modes are the parents' per-game toggles (guided = Solve,
       * free = Explore); both off is still a storable state (an
       * older record can hold it), so they skip the at-least-one
       * reset. Operations join them (Matt, 2026-12-29): the
       * settings toggle groups hold the at-least-one rule now —
       * Arithmetic's group spans its own operations, and a
       * parent who keeps only Counting on stores both
       * arithmetic operations off on purpose; healing that back
       * to both-on would silently undo their choice. */
      var modes = normalizeFlags(parsed.modes, MODES, defaults.modes, true);
      /** @type {NormalizedConfig} */
      var out = {
        version: CONFIG_VERSION,
        operations: normalizeFlags(parsed.operations, OPERATIONS, defaults.operations, true),
        modes: modes,
        independentAnswers: prof.mentalAnswer &&
          (typeof parsed.independentAnswers === 'boolean'
            ? parsed.independentAnswers : defaults.independentAnswers),
        soundAllowed: parsed.soundAllowed !== false,
        theme: THEMES.indexOf(parsed.theme) !== -1 ? parsed.theme : null,
        range: normalizeRange(parsed.range, defaults.range, modes.guided)
      };
      out.range = rangeWithFeasibilityFloor(out.range, out.operations, modes.guided);
      carryWordQuestSection(out, parsed);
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
      /* Legacy per-mode records predate the world choice and were
       * served the profile's world by the old app; migration keeps
       * the world those families actually had, recorded in the
       * record itself — a one-time adoption, not a default: a
       * record with no legacy rows (above) stays unset. */
      migrated.theme = prof.theme;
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


  /** @param {NormalizedConfig} [config] @returns {string[]} */
  function enabledOperations(config) {
    /* No operations record at all reads as the defaults (both
     * on) — the pre-settings case. A record that IS present
     * speaks for itself, both-off included: that state is a
     * parent's deliberate choice (Counting carries Numbers
     * practice on its own), and masking it as both-on would
     * put arithmetic problems back into play behind their
     * back. Callers already derive from the length (the
     * picker's Numbers narrowing, Explore's empty check). */
    if (!config || !isObject(config.operations)) return OPERATIONS.slice();
    /** @type {Object.<string, boolean>} */
    var flags = config.operations;
    return OPERATIONS.filter(function (op) { return flags[op] !== false; });
  }
  /** @param {NormalizedConfig} [config] @returns {string[]} */
  function enabledModes(config) {
    /** @type {Object.<string, boolean>} */
    var flags = config && config.modes ? config.modes : {};
    var modes = MODES.filter(function (mode) { return flags[mode] !== false; });
    return modes.length ? modes : MODES.slice();
  }
  /** @param {NormalizedConfig} [config] @returns {string[]} */
  function enabledQuestOperations(config) {
    return config && config.modes && config.modes.guided === false
      ? [] : enabledOperations(config);
  }
  /** @param {NormalizedConfig} [config] @returns {string[]} */
  function enabledPlayOperations(config) {
    return config && config.modes && config.modes.free === false
      ? [] : enabledOperations(config);
  }
  /** @param {NormalizedConfig} config @param {string} operation @param {string} mode @returns {boolean} */
  function isEnabled(config, operation, mode) {
    if (!config || config.needsResolution) return false;
    if (OPERATIONS.indexOf(operation) === -1 || MODES.indexOf(mode) === -1) return false;
    return enabledOperations(config).indexOf(operation) !== -1 &&
      enabledModes(config).indexOf(mode) !== -1;
  }
  /** @param {NormalizedConfig} config @param {*} name @returns {boolean} */
  function effectiveIndependentAnswers(config, name) {
    return !!(config && !config.needsResolution && config.modes &&
      config.modes.guided !== false && config.independentAnswers &&
      getProfile(name).mentalAnswer);
  }

  /** @param {*} storage @returns {*} */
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
  /** @param {string} [pathname] @param {*} [storage] @returns {LoadedConfig} */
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
  /** @param {string|undefined} pathname @param {*} name @param {NormalizedConfig} normalized @param {*} [storage] @returns {NormalizedConfig} */
  function writeConfig(pathname, name, normalized, storage) {
    var store = storageOrNull(storage);
    try {
      if (store) store.setItem(configStorageKeyFor(pathname, name), JSON.stringify(normalized));
    } catch (e) {}
    return normalized;
  }

  /* The stored record's theme, read raw (never normalized through
   * a caller's draft): the value saveConfig must preserve and the
   * only thing that may carry a world across a whole-record save. */
  /** @param {string|undefined} pathname @param {*} name @param {*} [storage] @returns {ThemeName|null} */
  function storedTheme(pathname, name, storage) {
    var store = storageOrNull(storage);
    if (!store) return null;
    try {
      var parsed = parse(store.getItem(configStorageKeyFor(pathname, name)));
      return isObject(parsed) && THEMES.indexOf(parsed.theme) !== -1
        ? parsed.theme : null;
    } catch (e) { return null; }
  }

  /** @param {string|undefined} pathname @param {*} name @param {*} config @param {*} [storage] @returns {NormalizedConfig} */
  function saveConfig(pathname, name, config, storage) {
    var normalized = normalizeConfig(config, name);
    /* Theme is structurally unwritable through saveConfig
     * (theme-consistency redesign): whole-record writers
     * (word-quest-settings, parent-games, the settings panel's
     * other fields) carry a possibly stale draft, so the field is
     * preserved from the stored record by construction — a
     * caller's theme value, right or wrong, never reaches storage.
     * Parental Settings' world toggle writes through saveTheme,
     * the field's only writer. */
    normalized.theme = storedTheme(pathname, name, storage);
    return writeConfig(pathname, name, normalized, storage);
  }

  /* The theme field's ONLY writer, called by Parental Settings'
   * world toggle and by nothing else: set the stored record's
   * world, preserving every other field as stored. An invalid
   * world writes nothing and returns the current record. */
  /** @param {string|undefined} pathname @param {*} name @param {*} theme @param {*} [storage] @returns {NormalizedConfig} */
  function saveTheme(pathname, name, theme, storage) {
    var current = loadConfig(pathname, storage).config;
    if (THEMES.indexOf(theme) === -1) return current;
    var next = clone(current);
    next.theme = theme;
    return writeConfig(pathname, name, normalizeConfig(next, name), storage);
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
    saveConfig: saveConfig,
    saveTheme: saveTheme
  };
});
