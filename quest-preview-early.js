/* Quest Preview — early fragment parser, /test/ Solve pages only.
 *
 * The preview link's fragment must be validated BEFORE adult-nav.js
 * runs its entry bounce: a fresh arrival on a quest page with no
 * Play marker is replaced by the landing gate, and adult-nav (with
 * its InverseQuest.preview exemption) executes several script
 * blocks before quest-preview.js. This module is the parser half
 * of quest-preview.js, split out so it can load ahead of adult-nav
 * on both Solve pages: it fully validates the fragment (format
 * version, kind, operation; an unknown or malformed key
 * invalidates the whole link — a preview never half-applies) and
 * exposes the valid spec as root.QuestPreviewEarly.spec. It
 * installs nothing and touches no storage; the overlay install
 * stays in quest-preview.js, at its existing load point ahead of
 * the controllers.
 *
 * Single source: quest-preview.js consumes THIS parser (in the
 * browser from root.QuestPreviewEarly, in Node via require) and
 * keeps no copy of it.
 *
 * Production pathnames never produce a spec: the page gate below
 * matches only the /test/ Solve pages, exactly the pages
 * quest-preview.js itself accepts.
 */
(function (root) {
  'use strict';

  var VERSION = 1;
  var DEFAULT_SEED = 1;
  var OPERATIONS = { add: 'addition', sub: 'cancellation' };
  var OPERATION_KEYS = { addition: 'add', cancellation: 'sub' };

  function parseRange(text) {
    var m = /^(\d{1,3})-(\d{1,3})$/.exec(text || '');
    if (!m) return null;
    var lower = Number(m[1]), upper = Number(m[2]);
    if (!(lower <= upper) || upper > 100) return null;
    return { lower: lower, upper: upper };
  }

  /* One fragment key -> spec field; false rejects the link. */
  function applyParam(spec, key, value) {
    if (key === 'v') return value === String(VERSION);
    if (key === 'kind') {
      if (value !== 'power' && value !== 'reset' && value !== 'solve' &&
          value !== 'super') return false;
      spec.kind = value; return true;
    }
    if (key === 'stage') {
      /* Only kind=super carries a stage: which Super surface
       * the link lands on — the promise screen (the default)
       * or the keypad dialog itself. Validated against the
       * kind once the whole fragment is read, since the keys
       * may arrive in any order. */
      if (value !== 'promise' && value !== 'dialog') return false;
      spec.stage = value; return true;
    }
    if (key === 'op') {
      if (!OPERATIONS[value]) return false;
      spec.operation = OPERATIONS[value]; return true;
    }
    if (key === 'range') {
      spec.range = parseRange(value);
      return !!spec.range;
    }
    if (key === 'seed') {
      if (!/^\d{1,9}$/.test(value)) return false;
      spec.seed = Number(value); return true;
    }
    if (key === 'theme') {
      if (value !== 'cars' && value !== 'mermaids') return false;
      spec.theme = value; return true;
    }
    return false;
  }

  /* Fragment -> spec, or null when the fragment is not a valid
   * preview link. Unknown keys and malformed values invalidate
   * the whole link: a preview must never half-apply. */
  function parseFragment(hash) {
    if (!hash || hash === '#') return null;
    var params = new URLSearchParams(hash.charAt(0) === '#' ? hash.slice(1) : hash);
    var spec = { kind: null, operation: null, range: null, seed: DEFAULT_SEED, theme: null };
    var seen = {};
    for (var entry of params.entries()) {
      if (seen[entry[0]]) return null;
      seen[entry[0]] = true;
      if (!applyParam(spec, entry[0], entry[1])) return null;
    }
    if (!seen.v || !spec.kind) return null;
    if ((spec.kind === 'power' || spec.kind === 'solve' || spec.kind === 'super') &&
        !spec.operation) return null;
    if (spec.kind === 'reset' && spec.operation) return null;
    if (spec.kind === 'super') {
      if (!spec.stage) spec.stage = 'promise';
    } else if (spec.stage) return null;
    return spec;
  }

  var api = { VERSION: VERSION, DEFAULT_SEED: DEFAULT_SEED,
    OPERATIONS: OPERATIONS, OPERATION_KEYS: OPERATION_KEYS,
    parseRange: parseRange, parseFragment: parseFragment,
    spec: null };
  root.QuestPreviewEarly = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  /* ---- Browser entry: /test/ Solve pages only ---- */
  var location = root.location;
  if (!location || !root.document) return;
  var page = /^\/test\/(addition|cancellation)-quest(?:\.html)?$/.exec(location.pathname || '');
  if (!page) return;
  api.spec = parseFragment(location.hash || '');
})(typeof self !== 'undefined' ? self : this);
