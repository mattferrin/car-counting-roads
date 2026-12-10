/* Logical move snapshots for the quests, using layout-owned identities. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory(require('./grouping'), require('./addition-layout'), require('./cancellation-layout'));
  } else if (root.Grouping) {
    root.QuestGrouping = factory(root.Grouping, root.AdditionLayout, root.CancellationLayout);
  }
})(typeof self !== 'undefined' ? self : this, function (Grouping, AdditionLayout, CancellationLayout) {
  'use strict';

  function tree(ids) {
    return Grouping.groupsFor(ids.length, ids);
  }

  function additionEvents(solution, step) {
    var before = AdditionLayout.orderedLists(solution, step);
    var after = AdditionLayout.orderedLists(solution, step + 1);
    var destination = new Set(after[solution.destSide]);
    var moving = new Set(AdditionLayout.movingIds(solution, step));
    return Grouping.groupingTransitions([tree(before.left), tree(before.right)], [tree(after.left), tree(after.right)])
      .filter(function (event) {
        return event.direction === 'compose' && event.whole.ids.every(function (id) { return destination.has(id); }) &&
          event.whole.ids.some(function (id) { return moving.has(id); });
      });
  }

  function cancellationEvents(solution, step, side) {
    var original = CancellationLayout.orderedLists(solution, 0)[side];
    var before = CancellationLayout.orderedLists(solution, step)[side];
    var after = CancellationLayout.orderedLists(solution, step + 1)[side];
    var outgoing = CancellationLayout.removingIds(solution, step)[side];
    var originalMembership = Grouping.groupMembership(original.length, original);
    // The plan marks opened ten members as ones. Keep those members
    // loose through this demonstration, even when their IDs fill a row.
    var prepared = new Set(CancellationLayout.plan(solution, step)[side]
      .filter(function (p) { return p.group === 'one' && originalMembership[p.id].indexOf(10) >= 0; })
      .map(function (p) { return p.id; }));
    function partitions(ids) {
      var grouped = ids.filter(function (id) { return !prepared.has(id); });
      var loose = ids.filter(function (id) { return prepared.has(id); });
      return [tree(grouped)].concat(loose.map(function (id) { return tree([id]); }));
    }
    var removed = new Set(outgoing);
    // Use the pre-move preparation in both snapshots. The after-plan
    // may prepare the next move's ones phase, separate from this split.
    return Grouping.groupingTransitions(partitions(before), partitions(after).concat(partitions(outgoing)))
      .filter(function (event) {
        return event.direction === 'decompose' && event.whole.ids.some(function (id) { return removed.has(id); });
      });
  }

  // The physical beat stages one stationary quantity and one moving quantity.
  function singleRelationship(events, movingIds) {
    if (events.length !== 1 || events[0].parts.length !== 2 || !movingIds.length) return null;
    var event = events[0];
    var moving = new Set(movingIds);
    return event.parts.some(function (part) {
      return part.ids.length === moving.size && part.ids.every(function (id) { return moving.has(id); });
    }) ? event : null;
  }

  function relationshipSequence(events, movingIds) {
    if (events.length > 2 || !singleRelationship(events.slice(0, 1), movingIds)) return [];
    if (events.length === 2) {
      var child = events[0], parent = events[1];
      if (parent.size <= child.size || parent.direction !== child.direction || parent.parts.length !== 2 ||
          !parent.parts.some(function (part) { return part.eventId === child.id; })) return [];
    }
    return events;
  }

  function relationship(direction, stationary, moving, zeroStationary) {
    // An empty operand has no objects to mark. A pure relocation gets
    // the existing flight without a fabricated group of zero objects.
    if ((!stationary.length && !zeroStationary) || !moving.length) return null;
    function part(ids) { return { value: ids.length, ids: ids }; }
    return {
      direction: direction,
      parts: [part(stationary), part(moving)],
      whole: part(stationary.concat(moving))
    };
  }

  // Keep complete higher places that did not participate out of the
  // bond. Compare the endpoints so crossing a hundred includes the
  // tens that actually completed or broke it.
  function affectedHundred(smaller, larger) {
    return Math.floor(smaller / 100) !== Math.floor(larger / 100);
  }

  function additionBond(solution, step) {
    var before = AdditionLayout.orderedLists(solution, step)[solution.destSide];
    var moving = AdditionLayout.movingIds(solution, step);
    var amount = moving.length;
    var crossesHundred = affectedHundred(before.length, before.length + amount);
    var cutoff = amount < 10 && !crossesHundred ? Math.floor(before.length / 10) * 10
      : amount < 100 ? Math.floor(before.length / 100) * 100 : 0;
    var stationary = before.slice(cutoff, amount % 10 === 0 && amount >= 10
      ? Math.floor(before.length / 10) * 10 : before.length);
    // If the local place is empty, include the nearest occupied place
    // rather than saying that adding to an existing pile was relocation.
    if (!stationary.length) stationary = before.slice(Math.floor(Math.max(0, before.length - 1) / 100) * 100);
    return relationship('compose', stationary, moving);
  }

  function cancellationBond(solution, step, side, zeroStationary) {
    var before = CancellationLayout.orderedLists(solution, step)[side];
    var moving = CancellationLayout.removingIds(solution, step)[side];
    var picked = new Set(moving);
    var amount = moving.length;
    var left = before.length - amount;
    var crossesHundred = affectedHundred(left, before.length);
    var slots = CancellationLayout.plan(solution, step)[side];
    var ones = new Set(slots.filter(function (p) { return p.group === 'one'; }).map(function (p) { return p.id; }));
    // Mixed removals may touch an earlier row as well as the tail.
    // Include the hundred containing the first actual removed object.
    var firstPicked = before.findIndex(function (id) { return picked.has(id); });
    var cutoff = amount < 100 && firstPicked >= 0 ? Math.floor(Math.min(left, firstPicked) / 100) * 100 : 0;
    var stationary = before.slice(cutoff).filter(function (id) {
      if (picked.has(id)) return false;
      if (amount % 10 === 0) return !ones.has(id);
      // A prepared ten is physically loose and can span two rows.
      return amount >= 10 || crossesHundred || ones.has(id);
    });
    if (!stationary.length) {
      stationary = before.filter(function (id) { return !picked.has(id); })
        .slice(Math.floor(Math.max(0, left - 1) / 100) * 100);
    }
    return relationship('decompose', stationary, moving, zeroStationary);
  }

  return { additionEvents: additionEvents, cancellationEvents: cancellationEvents,
    singleRelationship: singleRelationship, relationshipSequence: relationshipSequence,
    additionBond: additionBond, cancellationBond: cancellationBond };
});
