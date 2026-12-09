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
 * reversed exactly. stageFrames is the same ladder read as the
 * Approach-Pause-Fuse choreography: approach (gather to the staging
 * arrangement) -> pause (hold at the staging arrangement) -> fuse
 * (staging -> fused) -> settle; decompose plays it backwards as
 * settle -> separate -> pause -> depart, so the two directions share
 * one definition, not two resembling effects.
 *
 * compositionEvent(before, after, amount) names the genuine boundary
 * event of a move from actual group-count changes, not endpoint
 * divisibility alone: a boundary s is involved when the count of whole
 * groups of size s changes by more than the whole groups the move
 * itself carries. That catches a ten forming mid-move (8 -> 12, +4)
 * or a fifty crossed without landing on it (45 -> 60, +15), which the
 * endpoint rule misses, and still drops whole-group transfers
 * (60 -> 50, +10; 100 -> 200 by an intact hundred). Largest involved
 * boundary only, except a hundred event reports the whole cascade.
 * Known limit, inherited from the endpoint rule: it cannot tell a
 * group that opened on an earlier move from one opening now
 * (30 -> 29, +1, after the ten already broke), so Cancellation Quest
 * keeps its diff-based beat gating and this function gates the
 * Addition composition choreography, where the count only grows.
 * A fresh group arriving whole (0 -> 5 by a 5-move) is not a
 * composition by this rule — the move carried the whole group.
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

  // A complete group keeps its identity across partition and order changes.
  function groupKey(ids) {
    return JSON.stringify(ids.map(function (id) { return JSON.stringify(id); }).sort());
  }

  function indexPartitions(partitions) {
    if (!Array.isArray(partitions)) throw new Error('Expected an array of groupsFor trees.');
    var partitionById = new Map();
    var completeGroups = new Map();
    function visit(node) {
      if (node.size === 1) return;
      if (node.complete) completeGroups.set(groupKey(node.ids), node);
      node.children.forEach(visit);
    }
    partitions.forEach(function (tree, partition) {
      if (!tree || !Array.isArray(tree.ids) || !Array.isArray(tree.children)) {
        throw new Error('Expected an array of groupsFor trees.');
      }
      tree.ids.forEach(function (id) {
        if (typeof id !== 'string' && !Number.isFinite(id)) {
          throw new Error('Grouping transitions need string or finite number ids.');
        }
        if (partitionById.has(id)) throw new Error('Grouping transitions need unique ids within each snapshot.');
        partitionById.set(id, partition);
      });
      tree.children.forEach(visit);
    });
    return { partitionById: partitionById, completeGroups: completeGroups };
  }

  function quantity(ids) {
    return { value: ids.length, ids: ids.slice() };
  }

  function changedGroups(closed, open, direction) {
    var events = [];
    closed.completeGroups.forEach(function (whole, key) {
      if (open.completeGroups.has(key)) return;
      var parts = [];
      var partsByPartition = new Map();
      whole.children.forEach(function (child) {
        var childKey = child.size > 1 ? groupKey(child.ids) : null;
        if (childKey && !open.completeGroups.has(childKey)) {
          parts.push(Object.assign(quantity(child.ids), { eventId: childKey }));
          return;
        }
        // An intact child (or a single object) belongs to one open partition.
        var partition = open.partitionById.get(child.ids[0]);
        var part = partsByPartition.get(partition);
        if (!part) {
          part = quantity([]);
          partsByPartition.set(partition, part);
          parts.push(part);
        }
        part.ids.push.apply(part.ids, child.ids);
        part.value = part.ids.length;
      });
      // A regrouping can occur entirely within one partition. Its immediate
      // children still give a valid whole-and-parts relationship.
      if (parts.length === 1) parts = whole.children.map(function (child) { return quantity(child.ids); });
      events.push({ id: key, size: whole.size, direction: direction, whole: quantity(whole.ids), parts: parts });
    });
    return events;
  }

  /* Compare two explicit logical snapshots, each an array of groupsFor
   * roots over disjoint partitions. Include transferred objects in both
   * snapshots, even when they leave the active pool. Split a prepared
   * group into its real intact chunks and loose objects before indexing.
   * Use one identity namespace per call (e.g. one cancellation side).
   *
   * Events are sorted for emphasis, smallest boundary first in both
   * directions, with ties ordered by opaque membership id. A part's
   * optional eventId names the changed immediate child on the same
   * closed side. It expresses containment, independent of emphasis or
   * the order in which physical movements execute. Other children are
   * combined by open-side partition for labels such as 20 + 30 -> 50.
   * A part is a quantity over explicit ids and may span multiple groups.
   */
  function groupingTransitions(before, after) {
    var previous = indexPartitions(before);
    var next = indexPartitions(after);
    if (previous.partitionById.size !== next.partitionById.size ||
        Array.from(previous.partitionById.keys()).some(function (id) { return !next.partitionById.has(id); })) {
      throw new Error('Grouping transitions need the same ids in both snapshots.');
    }
    return changedGroups(next, previous, 'compose').concat(changedGroups(previous, next, 'decompose'))
      .sort(function (a, b) { return a.size - b.size || (a.id < b.id ? -1 : 1); });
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

  /* The genuine boundary event of one move, from actual group-count
   * changes: boundary s is involved when the count of whole groups
   * of size s changes by more than the whole groups the move itself
   * carries. Endpoint divisibility alone misses a group forming
   * mid-move (8 -> 12 by 4 forms a ten; 45 -> 60 by 15 crosses
   * fifty) and this rule catches those, while still dropping a
   * whole group arriving or leaving intact (60 -> 50 by 10 opens
   * nothing; 0 -> 100 by 100 composes nothing). Largest involved
   * boundary only, except a hundred event reports the whole cascade
   * of involved boundaries, like diff. */
  function compositionEvent(before, after, amount) {
    validateCount(before, 'compositionEvent(before)');
    validateCount(after, 'compositionEvent(after)');
    if (!isWhole(amount) || amount <= 0) throw new Error('compositionEvent needs a whole amount > 0.');
    if (after === before) return { direction: 'none', boundaries: [], from: before, to: after };
    var dir = after > before ? 'compose' : 'decompose';
    var involved = HIERARCHY.filter(function (s) {
      var change = dir === 'compose'
        ? Math.floor(after / s) - Math.floor(before / s)
        : Math.floor(before / s) - Math.floor(after / s);
      return change > Math.floor(amount / s);
    });
    if (involved.length === 0) return { direction: 'none', boundaries: [], from: before, to: after };
    var boundaries = involved.indexOf(100) !== -1 ? involved : [involved[involved.length - 1]];
    if (dir === 'decompose') boundaries = boundaries.slice().reverse();
    return { direction: dir, boundaries: boundaries, from: before, to: after };
  }

  /* Phase of one animation frame: 'open' at 0, 'closed' at 1,
   * 'forming' strictly between. */
  function phaseOf(progress) {
    if (progress <= 0) return 'open';
    if (progress >= 1) return 'closed';
    return 'forming';
  }

  /* The Approach-Pause-Fuse ladder, one definition played both ways:
   * compose gathers constituents to the staging arrangement
   * (approach, progress 0 -> 0.5), holds them there distinguishable
   * (pause, 0.5), brings them together into the group (fuse, 0.5 ->
   * 1) and rests (settle, 1); decompose is the same ladder reversed
   * (settle -> separate -> pause -> depart). The 0.5 waypoint is the
   * staging arrangement both directions share: composition stops
   * there before fusing, decomposition pauses there before departing.
   * Progress 0 is fully separate, 1 is fully fused, in both
   * directions — only the play order reverses. */
  var STAGE_FRAMES = {
    compose: [
      { progress: 0, stage: 'approach' },
      { progress: 0.25, stage: 'approach' },
      { progress: 0.5, stage: 'pause' },
      { progress: 0.75, stage: 'fuse' },
      { progress: 1, stage: 'settle' }
    ],
    decompose: [
      { progress: 1, stage: 'settle' },
      { progress: 0.75, stage: 'separate' },
      { progress: 0.5, stage: 'pause' },
      { progress: 0.25, stage: 'depart' },
      { progress: 0, stage: 'depart' }
    ]
  };
  function validateDirection(direction) {
    if (direction !== 'compose' && direction !== 'decompose') throw new Error("direction must be 'compose' or 'decompose'.");
  }
  function stageFrames(size, direction) {
    if (HIERARCHY.indexOf(size) === -1) throw new Error('stageFrames needs a boundary size (5, 10, 50 or 100).');
    validateDirection(direction);
    return STAGE_FRAMES[direction].map(function (f) { return { progress: f.progress, stage: f.stage }; });
  }
  /* The choreography stage at one progress value: the pause is the
   * single waypoint 0.5, shared by both directions; either side of
   * it the movement reads as approach/fuse (compose) or
   * separate/depart (decompose). */
  function stageAt(progress, direction) {
    validateDirection(direction);
    if (typeof progress !== 'number' || !isFinite(progress) || progress < 0 || progress > 1) throw new Error('stageAt needs progress 0..1.');
    if (progress === 0.5) return 'pause';
    if (direction === 'compose') {
      if (progress >= 1) return 'settle';
      return progress < 0.5 ? 'approach' : 'fuse';
    }
    if (progress >= 1) return 'settle';
    return progress > 0.5 ? 'separate' : 'depart';
  }

  /* THE one boundary animation, used both ways: progress runs 0 -> 1
   * for 'compose' and the decompose frames are the exact reverse (the
   * same frame objects, reversed), progress 1 -> 0. */
  function boundaryTransform(size, direction) {
    if (HIERARCHY.indexOf(size) === -1) throw new Error('boundaryTransform needs a boundary size (5, 10, 50 or 100).');
    validateDirection(direction);
    var frames = FRAME_PROGRESS.map(function (p) { return { progress: p, phase: phaseOf(p) }; });
    if (direction === 'decompose') frames.reverse();
    return { size: size, direction: direction, frames: frames, stages: stageFrames(size, direction) };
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
    groupingTransitions: groupingTransitions,
    completedBoundaries: completedBoundaries,
    openedBoundaries: openedBoundaries,
    diff: diff,
    compositionEvent: compositionEvent,
    stageFrames: stageFrames,
    stageAt: stageAt,
    boundaryTransform: boundaryTransform,
    intermediateStates: intermediateStates,
    numericSteps: numericSteps,
    composeNumeric: composeNumeric,
    decomposeNumeric: decomposeNumeric,
    isComplete: isComplete
  };
});
