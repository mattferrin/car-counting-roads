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

  return { additionEvents: additionEvents, cancellationEvents: cancellationEvents,
    singleRelationship: singleRelationship, relationshipSequence: relationshipSequence };
});
