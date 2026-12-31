/* Solve Planner Table — the unified Solve planner's one
 * share/deadline table and the guided-eligibility derivation
 * (solve-planner-table.js; solve-planner.js is the dealer
 * that deals by this table). Split from the dealer at the
 * size cap along the seam the proposal itself draws: WHAT
 * the shares and deadlines are (here — the single source
 * every consumer reads: the picker, the session wiring, the
 * state links, the simulation) vs HOW slots are dealt.
 *
 * The table, per 20 slots in the all-enabled configuration:
 * the ordinary pool (60%) split equally over the enabled
 * ordinary types (six at 10% each; eight with Shapes at 7.5%
 * each, and the coverage window widens 10 → 14), and the
 * guided pool (40%) split by unit points over the eligible
 * guided units — Power (lesson 10% + chained practice 10%)
 * and the Inverse pair (20% over its two halves). A unit
 * that is ineligible renormalises out by the same
 * proportions; with no unit eligible the guided pool folds
 * back into the ordinary pool (proposal §3/§3.1).
 */
(function (root) {
  'use strict';

  var ORDINARY_POOL = 0.60;
  var GUIDED_POOL = 0.40;
  var UNIT_POINTS = 20;          /* lesson+practice, or the pair */
  var WINDOW_BASE = 10;          /* coverage window, slots */
  var WINDOW_SHAPES = 14;        /* window when Shapes is enabled */
  var LESSON_FIRST = 5;          /* first lesson by this slot */
  var LESSON_GAP = 10;           /* a lesson at least every N slots */
  var PAIR_FIRST = 10;           /* first pair complete by this slot */
  var PAIR_GAP = 10;             /* a pair at least every N slots */
  var SUPER_EVERY = 5;

  /* The ordinary types, from each subject's enabled operations
   * (a subject with none is off). Direction names are the
   * pages' own: math operations, reading modes, shapes dirs. */
  function ordinaryTypes(cfg) {
    var types = [];
    function add(list, make) {
      (list || []).forEach(function (op) { types.push(make(op)); });
    }
    add(cfg.mathOperations, function (op) {
      return { key: op === 'addition' ? 'add' : 'sub',
        subject: 'numbers', direction: op, kind: 'ordinary' };
    });
    add(cfg.countOperations, function (op) {
      return { key: op === 'encoding' ? 'count-enc' : 'count-dec',
        subject: 'counting', direction: op, kind: 'ordinary' };
    });
    add(cfg.wordOperations, function (op) {
      return { key: op === 'encoding' ? 'word-enc' : 'word-dec',
        subject: 'words', direction: op, kind: 'ordinary' };
    });
    add(cfg.shapesOperations, function (op) {
      return { key: op === 'find-shape' ? 'shapes-enc' : 'shapes-dec',
        subject: 'shapes', direction: op, kind: 'ordinary' };
    });
    return types;
  }

  function hasSubject(types, subject) {
    return types.some(function (t) { return t.subject === subject; });
  }

  /* THE TABLE. One derivation of shares, deadlines and the
   * coverage window from the session configuration. Guided
   * eligibility arrives pre-derived through guidedEligibility
   * (QuestRange's own predicates — the one source); this
   * function only renormalises: an ineligible unit's points
   * redistribute over the eligible units by the same
   * proportions, and with no unit eligible the guided pool
   * folds back into the ordinary pool (proposal §3.1). */
  function deriveTable(cfg) {
    var ordinary = ordinaryTypes(cfg);
    var mathOn = hasSubject(ordinary, 'numbers');
    var units = [];
    if (cfg.guided && mathOn && cfg.powerEligible) {
      units.push({ unit: 'power', points: UNIT_POINTS });
    }
    if (cfg.guided && mathOn && cfg.pairEligible) {
      units.push({ unit: 'pair', points: UNIT_POINTS });
    }
    var totalPoints = units.reduce(function (n, u) { return n + u.points; }, 0);
    var guidedPool = totalPoints ? GUIDED_POOL : 0;
    var ordinaryPool = 1 - guidedPool;
    var types = ordinary.map(function (t) {
      return { key: t.key, subject: t.subject, direction: t.direction,
        kind: 'ordinary', share: ordinary.length ? ordinaryPool / ordinary.length : 0 };
    });
    function push(key, kind, share, chainOnly) {
      types.push({ key: key, subject: 'numbers', direction: null,
        kind: kind, share: share, chainOnly: !!chainOnly });
    }
    units.forEach(function (u) {
      var half = guidedPool * (u.points / totalPoints) / 2;
      if (u.unit === 'power') {
        push('power-lesson', 'lesson', half);
        push('power-practice', 'practice', half, true);
      } else {
        push('inverse-1', 'pair-1', half);
        push('inverse-2', 'pair-2', half, true);
      }
    });
    return { types: types, superEvery: SUPER_EVERY,
      window: hasSubject(ordinary, 'shapes') ? WINDOW_SHAPES : WINDOW_BASE,
      power: units.some(function (u) { return u.unit === 'power'; }),
      pair: units.some(function (u) { return u.unit === 'pair'; }) };
  }

  /* Guided eligibility from QuestRange's own predicates — the
   * ONE derivation, shared by the picker, the wiring and the
   * tests. Power needs a legal lesson+practice pair: at least
   * two distinct ten-crossing problems in an enabled operation.
   * A pair needs both operations on and a non-empty pool. */
  function guidedEligibility(QR, range, mathOperations) {
    var out = { power: false, pair: false };
    if (!QR || !range) return out;
    (mathOperations || []).forEach(function (op) {
      var seen = {};
      var distinct = 0;
      QR.legalProblems(op, range).forEach(function (p) {
        if (!QR.hasOnesRegrouping(op, p.a, p.b)) return;
        var k = p.a + ':' + p.b;
        if (!seen[k]) { seen[k] = true; distinct++; }
      });
      if (distinct >= 2) out.power = true;
    });
    var both = (mathOperations || []).indexOf('addition') >= 0 &&
      (mathOperations || []).indexOf('cancellation') >= 0;
    out.pair = both && QR.inversePool(range).length > 0;
    return out;
  }

  var api = { deriveTable: deriveTable,
    guidedEligibility: guidedEligibility,
    WINDOW_BASE: WINDOW_BASE, WINDOW_SHAPES: WINDOW_SHAPES,
    LESSON_FIRST: LESSON_FIRST, LESSON_GAP: LESSON_GAP,
    PAIR_FIRST: PAIR_FIRST, PAIR_GAP: PAIR_GAP,
    SUPER_EVERY: SUPER_EVERY };
  root.SolvePlannerTable = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
