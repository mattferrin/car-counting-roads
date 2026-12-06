/* Unified grouping model — pure math for the reversible counting UX.
 *
 * No DOM, no audio, no rendering here. The model is the one definition
 * of grouping shared by Addition Quest and Cancellation Quest:
 *   5 ones -> a five, 2 fives -> a ten, 5 tens -> a fifty,
 *   2 fifties -> a hundred.          HIERARCHY = [5, 10, 50, 100]
 *
 * Tree shape (groupsFor): the root is a container for the whole count,
 *   { size: n, level, ids, children, complete } — complete is true only
 *   when the count is exactly one complete group (n of 5, 10, 50, 100).
 *   Its children are the top-level groups from decompose(n): each group
 *   is { size, level, ids, children, complete }, leaves are single ids
 *   ({ size: 1, level: 0, ids: [id], children: null, complete: true }).
 *   The ones remainder rides as one partial five (complete: false) with
 *   the loose ones as its leaf children. Levels: ones 0, five 1, ten 2,
 *   fifty 3, hundred 4; the root's level is its largest child's level
 *   (0 for the empty count).
 *
 * Boundary events (completedBoundaries / openedBoundaries / diff) are
 * judged from the ENDPOINTS only: a boundary size s is involved when
 * exactly one of before/after is a multiple of s. Ordinarily only the
 * LARGEST involved boundary is reported — the smaller completions are
 * absorbed into it (7 -> 10 reports [10], not [5, 10]: the five at 5
 * was already complete before, and the new five is absorbed into the
 * ten; 49 -> 50 reports [50]; 29 -> 30 reports [10]). The exception is
 * the hundred: when a hundred completes or opens, the whole cascade is
 * reported (99 -> 100 gives [5, 10, 50, 100]; 100 -> 99 gives
 * [100, 50, 10, 5]), because the hundred is built from the whole chain.
 * A whole-group transfer lands on a boundary without opening anything
 * (40 -> 50 reports [50]; 60 -> 50 reports [50]). diff's direction is
 * 'none' when the transition crosses no boundary — including from === to
 * — because direction names the boundary event, not the sign of the
 * count change; the unit movement itself is numericSteps' job.
 *
 * Reversibility is structural, not approximate: a decompose animation
 * is the compose animation played backwards — boundaryTransform's
 * decompose frames are the compose frames reversed (same objects), and
 * intermediateStates('decompose') is intermediateStates('compose')
 * reversed exactly.
 *
 * Works in browsers and in Node (for tests):
 *   <script src="grouping.js">  -> window.Grouping
 *   const G = require('./grouping.js');
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Grouping = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HIERARCHY = [5, 10, 50, 100];
  /* Child size and level per group size: a five holds 5 ones, a ten
   * holds 2 fives, a fifty holds 5 tens, a hundred holds 2 fifties. */
  var CHILD_SIZE = { 5: 1, 10: 5, 50: 10, 100: 50 };
  var LEVEL = { 1: 0, 5: 1, 10: 2, 50: 3, 100: 4 };
  var FRAME_PROGRESS = [0, 0.25, 0.5, 0.75, 1];

  function isWhole(n) { return typeof n === 'number' && Number.isFinite(n) && Math.floor(n) === n; }

  function validateCount(n, what) {
    if (!isWhole(n) || n < 0) throw new Error(what + ' must be a whole number >= 0.');
  }

  /* Mixed-radix counts, largest first, non-zero counts only:
   *   decompose(99)  -> [{size:50,count:1},{size:10,count:4},
   *                     {size:5,count:1},{size:1,count:4}]
   *   decompose(100) -> [{size:100,count:1}]
   *   decompose(0)   -> [] */
  function decompose(n) {
    validateCount(n, 'decompose(n)');
    var out = [];
    var rest = n;
    [100, 50, 10, 5, 1].forEach(function (size) {
      var count = Math.floor(rest / size);
      if (count > 0) out.push({ size: size, count: count });
      rest -= count * size;
    });
    return out;
  }

  /* One group node (complete or partial) over ids slice: a group of
   * size s holds size/childSize child groups; a partial group holds as
   * many complete children as fit plus one partial child for the rest.
   * Leaves are single ids. */
  function buildGroup(size, slice) {
    var node = { size: size, level: LEVEL[size], ids: slice.slice(), children: null, complete: slice.length === size };
    if (size === 1) return node;
    var childSize = CHILD_SIZE[size];
    var children = [];
    for (var i = 0; i < slice.length; i += childSize) {
      children.push(buildGroup(childSize, slice.slice(i, i + childSize)));
    }
    node.children = children;
    return node;
  }

  /* Nested tree of the count's groups over the ordered stable ids.
   * Empty: { size: 0, level: 0, ids: [], children: [], complete: false }. */
  function groupsFor(n, ids) {
    validateCount(n, 'groupsFor(n)');
    if (!Array.isArray(ids) || ids.length !== n) throw new Error('groupsFor needs ids of length n.');
    var seen = {};
    ids.forEach(function (id) {
      var key = typeof id + ':' + String(id);
      if (seen[key]) throw new Error('groupsFor needs unique ids.');
      seen[key] = true;
    });
    if (n === 0) return { size: 0, level: 0, ids: [], children: [], complete: false };
    var children = [];
    var at = 0;
    decompose(n).forEach(function (part) {
      if (part.size === 1) {
        // Ones remainder: one partial five holding the loose ones.
        if (part.count > 0) children.push(buildGroup(5, ids.slice(at, at + part.count)));
        at += part.count;
      } else {
        for (var k = 0; k < part.count; k++) {
          children.push(buildGroup(part.size, ids.slice(at, at + part.size)));
          at += part.size;
        }
      }
    });
    return {
      size: n,
      level: children[0].level,
      ids: ids.slice(),
      children: children,
      complete: children.length === 1 && children[0].complete && children[0].size === n
    };
  }

  /* Flat map id -> enclosing group sizes, innermost first: an id inside
   * a completed ten inside a fifty maps to [5, 10, 50]. Partial groups
   * count as enclosing groups, so membership alone cannot tell a
   * partial five from a complete one — that is the boundary events'
   * job. Returned as a plain object keyed by id. */
  function groupMembership(n, ids) {
    var tree = groupsFor(n, ids);
    var map = {};
    function walk(node, enclosing) {
      if (node.size === 1) {
        map[node.ids[0]] = enclosing.slice().reverse();
        return;
      }
      var next = enclosing.concat(node.size);
      node.children.forEach(function (child) { walk(child, next); });
    }
    tree.children.forEach(function (child) { walk(child, []); });
    return map;
  }

  /* Boundary sizes whose multiple-status differs between the two
   * counts, ascending. Zero counts as a multiple of nothing: it is the
   * empty count, not a complete group of any size (same n > 0 guard
   * as isComplete). */
  function endpointChanges(before, after) {
    return HIERARCHY.filter(function (s) {
      return (before > 0 && before % s === 0) !== (after > 0 && after % s === 0);
    });
  }

  /* Boundaries that become complete as the count grows, ascending.
   * Only the largest involved boundary is reported, except when a
   * hundred completes — then the whole cascade is reported. */
  function completedBoundaries(before, after) {
    validateCount(before, 'completedBoundaries(before)');
    validateCount(after, 'completedBoundaries(after)');
    if (after <= before) return [];
    var changed = endpointChanges(before, after);
    if (changed.length === 0) return [];
    if (changed.indexOf(100) !== -1) return changed;
    return [changed[changed.length - 1]];
  }

  /* Boundaries that must open as the count shrinks, descending.
   * Mirror of completedBoundaries: only the largest involved boundary,
   * except when a hundred opens — then the whole cascade. */
  function openedBoundaries(before, after) {
    validateCount(before, 'openedBoundaries(before)');
    validateCount(after, 'openedBoundaries(after)');
    if (after >= before) return [];
    var changed = endpointChanges(before, after);
    if (changed.length === 0) return [];
    if (changed.indexOf(100) !== -1) return changed.slice().reverse();
    return [changed[changed.length - 1]];
  }

  /* The boundary event of a transition: compose lists the boundaries
   * completed (ascending), decompose lists the boundaries opened
   * (descending), none means the transition crosses no boundary. */
  function diff(before, after) {
    validateCount(before, 'diff(before)');
    validateCount(after, 'diff(after)');
    if (after > before) {
      var completed = completedBoundaries(before, after);
      return { direction: completed.length ? 'compose' : 'none', boundaries: completed, from: before, to: after };
    }
    if (after < before) {
      var opened = openedBoundaries(before, after);
      return { direction: opened.length ? 'decompose' : 'none', boundaries: opened, from: before, to: after };
    }
    return { direction: 'none', boundaries: [], from: before, to: after };
  }

  /* Phase of one animation frame: 'open' at 0, 'closed' at 1,
   * 'forming' strictly between. */
  function phaseOf(progress) {
    if (progress <= 0) return 'open';
    if (progress >= 1) return 'closed';
    return 'forming';
  }

  /* THE one boundary animation, used both ways: progress runs 0 -> 1
   * for 'compose' and the decompose frames are the exact reverse (the
   * same frame objects, reversed), progress 1 -> 0. */
  function boundaryTransform(size, direction) {
    if (HIERARCHY.indexOf(size) === -1) throw new Error('boundaryTransform needs a boundary size (5, 10, 50 or 100).');
    if (direction !== 'compose' && direction !== 'decompose') throw new Error("boundaryTransform direction must be 'compose' or 'decompose'.");
    var frames = FRAME_PROGRESS.map(function (p) { return { progress: p, phase: phaseOf(p) }; });
    if (direction === 'decompose') frames.reverse();
    return { size: size, direction: direction, frames: frames };
  }

  /* Progress values of boundaryTransform, in play order: compose is
   * [0, 0.25, 0.5, 0.75, 1] and decompose is exactly its reverse. */
  function intermediateStates(size, direction) {
    return boundaryTransform(size, direction).frames.map(function (f) { return f.progress; });
  }

  /* Stepwise single-unit steps between counts at the given unit scale,
   * in play order (descending when from > to). The distance must divide
   * evenly by the unit; empty when from === to. */
  function numericSteps(from, to, unit) {
    validateCount(from, 'numericSteps(from)');
    validateCount(to, 'numericSteps(to)');
    if (!isWhole(unit) || unit <= 0) throw new Error('numericSteps needs a whole unit > 0.');
    if ((to - from) % unit !== 0) throw new Error('numericSteps needs (to - from) divisible by unit.');
    var steps = [];
    if (from === to) return steps;
    var dir = to > from ? 1 : -1;
    var cur = from;
    while (cur !== to) {
      var next = cur + dir * unit;
      steps.push({ from: cur, to: next, unit: unit });
      cur = next;
    }
    return steps;
  }

  /* Thin wrappers: add b units / remove b units, stepwise. */
  function composeNumeric(a, b, unit) {
    validateCount(a, 'composeNumeric(a)');
    validateCount(b, 'composeNumeric(b)');
    return numericSteps(a, a + b, unit);
  }
  function decomposeNumeric(a, b, unit) {
    validateCount(a, 'decomposeNumeric(a)');
    validateCount(b, 'decomposeNumeric(b)');
    return numericSteps(a, a - b, unit);
  }

  /* True when n is a positive whole multiple of size. */
  function isComplete(n, size) {
    if (!isWhole(size) || size <= 0) throw new Error('isComplete needs a whole size > 0.');
    return isWhole(n) && n > 0 && n % size === 0;
  }

  return {
    HIERARCHY: HIERARCHY,
    decompose: decompose,
    groupsFor: groupsFor,
    groupMembership: groupMembership,
    completedBoundaries: completedBoundaries,
    openedBoundaries: openedBoundaries,
    diff: diff,
    boundaryTransform: boundaryTransform,
    intermediateStates: intermediateStates,
    numericSteps: numericSteps,
    composeNumeric: composeNumeric,
    decomposeNumeric: decomposeNumeric,
    isComplete: isComplete
  };
});
