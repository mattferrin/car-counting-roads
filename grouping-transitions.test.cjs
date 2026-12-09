'use strict';
const assert = require('node:assert/strict');
const { groupsFor, groupingTransitions } = require('./grouping');

function range(start, end) {
  return Array.from({ length: end - start }, (_, i) => start + i);
}

function snapshot(...partitions) {
  return partitions.map(ids => groupsFor(ids.length, ids));
}

function verify(before, after) {
  const events = groupingTransitions(before, after);
  const reverse = groupingTransitions(after, before);
  const byId = new Map(events.map(event => [event.id, event]));
  assert.equal(byId.size, events.length);
  assert.deepEqual(reverse, events.map(event => ({
    ...event, direction: event.direction === 'compose' ? 'decompose' : 'compose'
  })));
  assert.deepEqual(events.map(event => event.size), events.map(event => event.size).sort((a, b) => a - b));
  for (const event of events) {
    const partIds = event.parts.flatMap(part => part.ids);
    assert(event.parts.length > 1);
    assert.equal(new Set(partIds).size, partIds.length);
    assert.deepEqual(new Set(partIds), new Set(event.whole.ids));
    assert.equal(event.whole.value, event.whole.ids.length);
    assert.equal(event.whole.value, event.size);
    assert.equal(event.parts.reduce((sum, part) => sum + part.value, 0), event.whole.value);
    for (const part of event.parts) {
      assert.equal(part.value, part.ids.length);
      if (part.eventId) {
        const child = byId.get(part.eventId);
        assert.equal(child.direction, event.direction);
        assert(child.size < event.size);
        assert.deepEqual({ value: part.value, ids: part.ids }, child.whole);
      }
    }
  }
  return events;
}

function describe(events) {
  return events.map(({ size, whole, parts }) => [size, whole.ids, parts.map(part => part.ids)]);
}

function addition(left, right, expected, incoming = range(left, left + right)) {
  const events = verify(snapshot(range(0, left), incoming), snapshot(range(0, left + right)));
  assert(events.every(event => event.direction === 'compose'));
  assert.deepEqual(describe(events), expected, `${left} + ${right}`);
  return events;
}

addition(3, 2, [[5, range(0, 5), [range(0, 3), range(3, 5)]]]);
addition(23, 2, [[5, range(20, 25), [range(20, 23), range(23, 25)]]]);
const ten = [10, range(0, 10), [range(0, 5), range(5, 10)]];
addition(7, 3, [[5, range(5, 10), [range(5, 7), range(7, 10)]], ten]);
addition(9, 1, [[5, range(5, 10), [range(5, 9), [9]]], ten]);
addition(20, 30, [[50, range(0, 50), [range(0, 20), range(20, 50)]]]);
addition(30, 20, [[50, range(0, 50), [range(0, 30), range(30, 50)]]]);

addition(49, 1, [
  [5, range(45, 50), [range(45, 49), [49]]],
  [10, range(40, 50), [range(40, 45), range(45, 50)]],
  [50, range(0, 50), [range(0, 40), range(40, 50)]]
]);
const hundred = [100, range(0, 100), [range(0, 50), range(50, 100)]];
const tenTransfer = addition(90, 10, [
  [50, range(50, 100), [range(50, 90), range(90, 100)]],
  hundred
]);
assert.equal(tenTransfer[1].parts[1].eventId, tenTransfer[0].id);
const cascade = addition(99, 1, [
  [5, range(95, 100), [range(95, 99), [99]]],
  [10, range(90, 100), [range(90, 95), range(95, 100)]],
  [50, range(50, 100), [range(50, 90), range(90, 100)]],
  hundred
]);
assert.deepEqual(cascade.map(event => event.parts[1].eventId), [undefined, ...cascade.slice(0, 3).map(event => event.id)]);
addition(109, 1, [
  [5, range(105, 110), [range(105, 109), [109]]],
  [10, range(100, 110), [range(100, 105), range(105, 110)]]
]);

// The source's four tens and one five can transfer intact with its three loose objects.
addition(52, 48, [
  [5, range(50, 55), [[50, 51], range(52, 55)]],
  [10, range(50, 60), [range(50, 55), range(55, 60)]],
  [50, range(50, 100), [range(50, 60), range(60, 100)]],
  hundred
], [...range(60, 100), ...range(55, 60), ...range(52, 55)]);

// The same ordered ids can describe different histories at the same totals.
assert.deepEqual(verify(snapshot([], range(0, 5)), snapshot(range(0, 5), [])), []);
assert.deepEqual(describe(verify(snapshot([], [0, 1, 2], [3, 4]), snapshot(range(0, 5), []))),
  [[5, range(0, 5), [[0, 1, 2], [3, 4]]]]);
assert.deepEqual(verify(snapshot([], range(0, 50)), snapshot(range(0, 50), [])), []);
assert.deepEqual(verify(snapshot(range(0, 60), []), snapshot(range(0, 50), range(50, 60))), []);
// Moving the whole ten does open the enclosing fifty in the inverse.
addition(40, 10, [[50, range(0, 50), [range(0, 40), range(40, 50)]]]);

// Crossings with a remainder and with mixed incoming scales.
addition(8, 4, [[5, range(5, 10), [[5, 6, 7], [8, 9]]], ten]);
addition(45, 15, [
  [10, range(40, 50), [range(40, 45), range(45, 50)]],
  [50, range(0, 50), [range(0, 40), range(40, 50)]]
], [...range(50, 60), ...range(45, 50)]);

// Same counts but a differently grouped incoming ten. Its two fives stay
// intact and now belong to two new tens, so both directions occur in one move.
const mixed = verify(snapshot(range(0, 45), range(45, 60)), snapshot(range(0, 60)));
assert.deepEqual(mixed.map(event => [event.size, event.direction, event.whole.ids[0]]), [
  [10, 'compose', 40], [10, 'decompose', 45], [10, 'compose', 50], [50, 'compose', 0]
]);
assert.deepEqual(mixed[3].parts.map(part => part.eventId), [undefined, mixed[0].id]);

// A prepared ten can already be open while its fives are still intact.
const fiveOnly = verify(snapshot(range(0, 5), range(5, 10)), snapshot(range(0, 9), [9]));
assert.deepEqual(describe(fiveOnly), [[5, range(5, 10), [range(5, 9), [9]]]]);
assert.deepEqual(verify(snapshot(range(0, 5), range(5, 9), [9]), snapshot(range(0, 9), [9])), []);

// Opposing cancellation sides can use the same numeric ids independently.
const left = verify(snapshot(range(0, 5)), snapshot(range(0, 4), [4]));
const right = verify(snapshot(range(0, 4), [4]), snapshot(range(0, 4), [4]));
assert.deepEqual(left.map(event => event.direction), ['decompose']);
assert.deepEqual(right, []);
assert.throws(() => groupingTransitions(snapshot([0], [0]), snapshot([0])), /unique ids/);
assert.throws(() => groupingTransitions(snapshot([0], [1]), snapshot([0])), /same ids/);
assert.throws(() => groupingTransitions(snapshot([0], [1]), snapshot([0], [2])), /same ids/);

// A whole group's membership is independent of order and distinguishes id types.
const typed = [1, '1', 'two', 'three', 'four'];
assert.deepEqual(verify(snapshot(typed), snapshot(typed.slice().reverse())), []);

console.log('Grouping transitions: constituent identities, nested links, inverse relationships and intact transfers verified.');
