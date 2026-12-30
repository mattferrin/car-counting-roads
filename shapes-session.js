/* Shapes — session setup for the Shape Solve page: the
 * rotation over the Stage 1 bank, the direction the settings
 * describe, and the state-link scenario seeding. The rotation
 * is the shared ReadingRotation engine — three active shapes,
 * counters, rescue, streaks, retirement — because a subject
 * declares its data and rides the shared machinery (the
 * counting-session.js pattern), with two opt-in rotation
 * hooks this subject alone uses:
 *
 *   freshFirst — fresh draws come in bank order, because the
 *     bank's order IS this subject's strict introduction
 *     order (Circle first, Pentagon last);
 *   freshGate — Diamond's spacing, declared as data in
 *     shapes-bank.js (debutAfter + debutGap): Diamond is not
 *     fresh until `debutGap` encounters have passed since
 *     Rectangle, the shape it must not crowd, was introduced.
 *     The gate reads this session's live encounter count, so
 *     the spacing is the session's own bookkeeping, not a
 *     second scheduler.
 *
 * Directions: 'find-shape' (Direction A — the name is spoken
 * and shown, the child taps the shape) and 'find-name'
 * (Direction B — the shape is shown, the child taps its name
 * from speaking name chips). The settings record's
 * shapesOperations switches gate them; with both on, a
 * session alternates directions per encounter, starting with
 * find-shape (listed first in settings, the decoding-parallel
 * direction).
 */
(function () {
  'use strict';
  var R = window.ReadingRotation;
  var Bank = window.ShapesBank;

  var DIRECTIONS = ['find-shape', 'find-name'];

  function create(spec) {
    var settings = (window.WordQuestSettings && window.WordQuestSettings.read)
      ? window.WordQuestSettings.read() : null;
    var ops = (settings && settings.shapesOperations) ||
      { 'find-shape': true, 'find-name': true };
    var enabledDirs = DIRECTIONS.filter(function (d) { return ops[d] !== false; });
    if (!enabledDirs.length) enabledDirs = DIRECTIONS.slice();

    /* The gate's view of the session, filled in as encounters
     * complete: how many encounters have passed, and the
     * encounter count at which each shape was introduced. */
    var gate = { encounters: 0, introducedAt: {} };
    function debutEligible(id) {
      var s = Bank.shape(id);
      if (!s || !s.debutAfter) return true;
      if (!(s.debutAfter in gate.introducedAt)) return false;
      return gate.encounters - gate.introducedAt[s.debutAfter] >= (s.debutGap || 0);
    }

    var rotation = R.create({ wordIds: Bank.ids(), startStage: 1,
      freshFirst: true,
      freshGate: function (id) { return debutEligible(id); } });
    var dirIndex = 0;

    function introducedIds() {
      var seen = {};
      rotation.active.forEach(function (w) { seen[w.id] = true; });
      rotation.resting.forEach(function (w) { seen[w.id] = true; });
      (rotation.retired || []).forEach(function (id) { seen[id] = true; });
      (rotation.parked || []).forEach(function (id) { seen[id] = true; });
      return Bank.ids().filter(function (id) { return seen[id]; });
    }
    function noteIntroduced() {
      introducedIds().forEach(function (id) {
        if (!(id in gate.introducedAt)) gate.introducedAt[id] = gate.encounters;
      });
    }

    var out = {
      rotation: rotation,
      ops: ops,
      firstPick: null,
      firstDir: null,
      introducedIds: introducedIds,
      debutEligible: debutEligible,
      /* One encounter completed: advance the count the
       * spacing gate reads, and stamp any shape the refill
       * just introduced. */
      noteEncounter: function () { gate.encounters++; noteIntroduced(); },
      /* The direction for the next encounter of this session:
       * the state link's direction for the first encounter,
       * then strict alternation across the enabled
       * directions. */
      directionFor: function () {
        if (out.firstDir && dirIndex === 0) { dirIndex++; return out.firstDir; }
        var d = enabledDirs[dirIndex % enabledDirs.length];
        dirIndex++;
        return d;
      }
    };

    if (spec && spec.shape) {
      /* A state link seeds the session AT its shape: every
       * shape up to and including the target is introduced
       * (the rotation seeds its first three actives from the
       * front of that list, the rest enter by the ordinary
       * refill), and the target is the first encounter. A
       * state link is a deliberate drop into the shape's
       * first encounter, so the seeded session records the
       * spacing gate as satisfied for the shapes it seeds. */
      var order = Bank.ids();
      var upto = order.slice(0, order.indexOf(spec.shape) + 1);
      while (upto.length < 3) upto.push(order[upto.length]);
      rotation.seed(upto);
      upto.forEach(function (id) { gate.introducedAt[id] = 0; });
      gate.encounters = 99; // seeded: the gate is satisfied by the link
      out.firstPick = { id: spec.shape, via: 'forced' };
      out.firstDir = spec.dir || null;
    } else {
      rotation.seed(Bank.ids());
      noteIntroduced();
      out.firstPick = { id: 'circle', via: 'forced' };
    }
    return out;
  }

  /* ---------- state-link parsing (fragment, /test/ only) ----------
   * The link is the session's initializer: v + kind + shape +
   * dir, each exactly once, nothing else (the counting-session
   * rule). kind=shapes, shape is a Stage 1 id, dir is one of
   * the two directions. Any defect is not a state link at
   * all, and the page plays the ordinary session. */
  function validPair(key, value) {
    if (key === 'v') return value === '1';
    if (key === 'kind') return value === 'shapes';
    if (key === 'shape') return !!Bank.shape(value);
    if (key === 'dir') return DIRECTIONS.indexOf(value) >= 0;
    return false;
  }

  function parseScenario(hash, pathname) {
    if (!/^\/test\//.test(pathname || '')) return null;
    if (!hash || hash === '#') return null;
    var params = new URLSearchParams(hash.slice(1));
    var seen = {};
    var shape = null, dir = null;
    for (var entry of params.entries()) {
      if (seen[entry[0]] || !validPair(entry[0], entry[1])) return null;
      seen[entry[0]] = true;
      if (entry[0] === 'shape') shape = entry[1];
      if (entry[0] === 'dir') dir = entry[1];
    }
    return (seen.v && seen.kind && shape && dir)
      ? { shape: shape, dir: dir } : null;
  }

  window.ShapesSession = { create: create, parseScenario: parseScenario,
    DIRECTIONS: DIRECTIONS };
})();
