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

  /* One handler per fragment key: spec field in, false rejects
   * the link. Two kinds carry a stage: kind=super (which Super
   * surface the link lands on — the promise screen, the
   * default, or the keypad dialog itself) and kind=pattern
   * (which face of the strip's return the seeded slot wears —
   * the empty slot, the default, or the standing stash); the
   * stage vocabulary is the union, and each kind's own stages
   * are validated against the kind once the whole fragment is
   * read, since the keys may arrive in any order. */
  var PARAM_HANDLERS = {
    v: function (spec, value) { return value === String(VERSION); },
    kind: function (spec, value) {
      if (['power', 'reset', 'solve', 'super', 'landing', 'inverse', 'pattern', 'planner', 'solved'].indexOf(value) < 0) return false;
      spec.kind = value; return true;
    },
    stage: function (spec, value) {
      if (['promise', 'dialog', 'empty', 'stash', 'lesson', 'pair', 'due'].indexOf(value) < 0) return false;
      spec.stage = value; return true;
    },
    op: function (spec, value) {
      if (!OPERATIONS[value]) return false;
      spec.operation = OPERATIONS[value]; return true;
    },
    range: function (spec, value) {
      spec.range = parseRange(value);
      return !!spec.range;
    },
    seed: function (spec, value) {
      if (!/^\d{1,9}$/.test(value)) return false;
      spec.seed = Number(value); return true;
    },
    /* No theme handler (theme-consistency redesign): the
     * fragment theme parameter is deleted — a link naming one
     * is not a valid preview link, like any unknown key. */
  };

  function applyParam(spec, key, value) {
    var handler = PARAM_HANDLERS[key];
    return handler ? handler(spec, value) : false;
  }

  /* The kinds that carry a stage, with each kind's stages:
   * the first is the default the kind lands on when the
   * link names none. A stage on any other kind — or a
   * stage from another kind's list — invalidates the
   * link, in validateSpec below. */
  var KIND_STAGES = {
    super: ['promise', 'dialog'],
    pattern: ['empty', 'stash'],
    planner: ['lesson', 'pair', 'due']
  };

  /* The whole-fragment verdict: version + kind present, an
   * operation wherever the kind names one (every kind but
   * reset, which forbids one), and a stage only on a kind
   * that carries one, defaulted to its first stage. */
  function validateSpec(spec, seen) {
    if (!seen.v || !spec.kind) return false;
    if (spec.kind !== 'reset' && !spec.operation) return false;
    if (spec.kind === 'reset' && spec.operation) return false;
    var stages = KIND_STAGES[spec.kind];
    if (stages) {
      if (!spec.stage) spec.stage = stages[0];
      if (stages.indexOf(spec.stage) < 0) return false;
    } else if (spec.stage) return false;
    return true;
  }

  /* Fragment -> spec, or null when the fragment is not a valid
   * preview link. Unknown keys and malformed values invalidate
   * the whole link: a preview must never half-apply. */
  function parseFragment(hash) {
    if (!hash || hash === '#') return null;
    var params = new URLSearchParams(hash.charAt(0) === '#' ? hash.slice(1) : hash);
    var spec = { kind: null, operation: null, range: null, seed: DEFAULT_SEED };
    var seen = {};
    for (var entry of params.entries()) {
      if (seen[entry[0]]) return null;
      seen[entry[0]] = true;
      if (!applyParam(spec, entry[0], entry[1])) return null;
    }
    return validateSpec(spec, seen) ? spec : null;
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
