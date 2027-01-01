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

    var opts = { wordIds: Bank.ids(), startStage: 1,
      freshFirst: true,
      freshGate: function (id) { return debutEligible(id); } };
    var rotation = R.create(opts);
    var dirIndex = 0;

    function introducedIds() {
      var seen = {};
      rotation.active.forEach(function (w) { seen[w.id] = true; });
      rotation.resting.forEach(function (w) { seen[w.id] = true; });
      (rotation.retired || []).forEach(function (id) { seen[id] = true; });
      (rotation.parked || []).forEach(function (id) { seen[id] = true; });
      /* The gate's stamps are the session's other record of
       * introduction — and for a state-link seed they are the
       * ONLY complete one: rotation.seed keeps just the
       * first three shapes active, while seedSession stamps
       * every shape up to the link's target as introduced
       * (its declared model). Without this union a link past
       * the third shape dealt trios whose true rival was
       * "not introduced" — Star's link omitted Heart, its
       * rival (found by the trio-integrity suite, 2026-12-30). */
      Object.keys(gate.introducedAt).forEach(function (id) { seen[id] = true; });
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
      firstDir: null,
      firstPreview: null,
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

    var progress = bandProgress(spec, settings, rotation, opts, debutEligible);
    seedSession(spec, rotation, gate, noteIntroduced, out, progress);
    return out;
  }

  /* The working band and the durable record, for one
   * session (the age-presets audit, 2026-12-31) — the same
   * bandProgress shape as the other rotation subjects: the
   * preset's band steers the rotation (the opening trio is
   * dealt from the band's entry rung; fresh draws stay
   * inside the band), and the per-item record
   * (rotation-progress.js) restores the last session's
   * stages and graduations. The band gate COMPOSES with
   * this subject's own freshGate — Diamond's debut spacing
   * still decides first; a draw must satisfy both. Only
   * ordinary sessions (no state link) restore or record. */
  function bandProgress(spec, settings, rotation, opts, debutEligible) {
    var band = null, plan = null;
    /* A state link drops into its named encounter on its own
     * terms; the band steers ordinary sessions only, so a
     * link's refills deal from the whole introduced bank
     * exactly as they did before bands. */
    var bands = settings && settings.bands;
    var rungs = !(spec && spec.shape) && bands && bands.shapes;
    if (Array.isArray(rungs) && rungs.length) {
      var candidate = R.bandPlan({ rotation: rotation,
        order: Bank.LADDER.order, band: rungs, itemsOf: Bank.LADDER.itemsFor });
      if (candidate.seedIds.length >= 3) {
        band = rungs.slice();
        plan = candidate;
        var bandGate = plan.gate;
        opts.freshGate = function (id) {
          return debutEligible(id) && bandGate(id);
        };
      }
    }
    var progress = { plan: plan, restored: false };
    if (window.RotationProgress) {
      var begun = window.RotationProgress.begin(rotation, {
        subject: 'shapes',
        sig: window.RotationProgress.signature(Bank.ids(), band),
        ordinary: !(spec && spec.shape),
        pathname: window.location.pathname
      });
      progress.restored = begun.restored;
    }
    return progress;
  }

  /* The session's seeding: a state link seeds AT its shape
   * (every shape up to and including the target introduced,
   * the target the first encounter, the spacing gate
   * recorded as satisfied — the link is a deliberate drop
   * into that encounter); an ordinary session seeds the
   * whole bank and starts at the first shape. */
  function seedSession(spec, rotation, gate, noteIntroduced, out, progress) {
    if (spec && spec.shape) {
      var order = Bank.ids();
      var upto = order.slice(0, order.indexOf(spec.shape) + 1);
      while (upto.length < 3) upto.push(order[upto.length]);
      rotation.seed(upto);
      upto.forEach(function (id) { gate.introducedAt[id] = 0; });
      gate.encounters = 99; // seeded: the gate is satisfied by the link
      rotation.seedOpening(spec.shape);
      out.firstDir = spec.dir || null;
      /* A preview seed (the counting scenario=preview
       * precedent, in this fragment family's own key):
       * the named shape stands as the encounter's preview
       * on arrival, so one ✓ tap reproduces the submit —
       * the controller stands it only if the dealt trio
       * actually contains it, and consumes it once. */
      out.firstPreview = spec.preview || null;
    } else if (progress.restored) {
      /* A restored day: the rotation deals its own first
       * exercise from the last session's working set — no
       * opening is seeded over it. The introductions the
       * spacing gate reads are re-stamped from the restored
       * state, exactly as an ordinary seed stamps them. */
      noteIntroduced();
    } else if (progress.plan) {
      rotation.seed(progress.plan.seedIds);
      noteIntroduced();
      rotation.seedOpening(progress.plan.seedIds[0]);
    } else {
      rotation.seed(Bank.ids());
      noteIntroduced();
      rotation.seedOpening('circle');
    }
  }

  /* ---------- state-link parsing (fragment, /test/ only) ----------
   * The link is the session's initializer: v + kind + shape +
   * dir, each exactly once, nothing else (the counting-session
   * rule), plus the OPTIONAL preview key (a Stage 1 id, at
   * most once — the preview seed above). kind=shapes, shape
   * is a Stage 1 id, dir is one of the two directions. Any
   * defect is not a state link at all, and the page plays
   * the ordinary session. */
  function validPair(key, value) {
    if (key === 'v') return value === '1';
    if (key === 'kind') return value === 'shapes';
    if (key === 'shape') return !!Bank.shape(value);
    if (key === 'dir') return DIRECTIONS.indexOf(value) >= 0;
    if (key === 'preview') return !!Bank.shape(value);
    return false;
  }

  function parseScenario(hash, pathname) {
    if (!/^\/test\//.test(pathname || '')) return null;
    if (!hash || hash === '#') return null;
    var params = new URLSearchParams(hash.slice(1));
    var seen = {};
    var shape = null, dir = null, preview = null;
    for (var entry of params.entries()) {
      if (seen[entry[0]] || !validPair(entry[0], entry[1])) return null;
      seen[entry[0]] = true;
      if (entry[0] === 'shape') shape = entry[1];
      if (entry[0] === 'dir') dir = entry[1];
      if (entry[0] === 'preview') preview = entry[1];
    }
    return (seen.v && seen.kind && shape && dir)
      ? { shape: shape, dir: dir, preview: preview } : null;
  }

  window.ShapesSession = { create: create, parseScenario: parseScenario,
    DIRECTIONS: DIRECTIONS };
})();
