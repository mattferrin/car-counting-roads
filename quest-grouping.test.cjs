'use strict';
const assert = require('node:assert/strict');
const AQ = require('./addition-engine');
const CQ = require('./cancellation-engine');
const AL = require('./addition-layout');
const CL = require('./cancellation-layout');
const AM = require('./addition-moves');
const SM = require('./strategic-moves');
const Q = require('./quest-grouping');

function firstAddition(a, b, amount) {
  const solution = AQ.solve(a, b);
  solution.moves[0] = amount;
  solution.states[1] = { left: a + amount, right: b - amount, moved: amount };
  return solution;
}
function firstCancellation(a, b, amount) {
  const solution = CQ.solve(a, b);
  solution.moves[0] = amount;
  solution.states[1] = { left: a - amount, right: b - amount, removed: amount };
  return solution;
}
function relationship(event) {
  const part = ({ value, ids }) => ({ value, ids });
  return { size: event.size, whole: part(event.whole), parts: event.parts.map(part) };
}
function verifyPair(a, b, size, offered, cancellationRight = b) {
  const sum = a + b;
  assert.equal(AM.selectMoves({ left: a, right: b, sourceSide: 'right' }, { maxChoices: 4 }).offered.some(m => m.k === b), offered);
  assert.equal(SM.selectMoves({ left: sum, right: cancellationRight }, { maxChoices: 4 }).offered.some(m => m.k === b), offered);
  const add = firstAddition(a, b, b);
  const cancel = firstCancellation(sum, cancellationRight, b);
  const moving = AL.movingIds(add, 0);
  const outgoing = CL.removingIds(cancel, 0);
  const compose = Q.singleRelationship(Q.additionEvents(add, 0), moving);
  const decompose = Q.singleRelationship(Q.cancellationEvents(cancel, 0, 'left'), outgoing.left);
  assert.deepEqual(Q.relationshipSequence(Q.additionEvents(add, 0), moving), [compose]);
  assert.deepEqual(Q.relationshipSequence(Q.cancellationEvents(cancel, 0, 'left'), outgoing.left), [decompose]);
  assert.equal(compose.direction, 'compose');
  assert.equal(decompose.direction, 'decompose');
  assert.deepEqual(relationship(compose), relationship(decompose));
  const expected = AL.orderedLists(add, 1).left.slice(-size);
  assert.deepEqual(compose.whole.ids, expected);
  assert.deepEqual(compose.parts.map(p => p.value), [size - b, b]);
  assert.deepEqual(compose.parts[1].ids, outgoing.left);
  assert.deepEqual(compose.parts.flatMap(p => p.ids), expected);
  assert.deepEqual(CL.orderedLists(cancel, 1).left, AL.orderedLists(add, 0).left);
  assert.equal(outgoing.right.length, b);
  assert.deepEqual(Q.cancellationEvents(cancel, 0, 'right'), []);
}

verifyPair(3, 2, 5, true);
verifyPair(23, 2, 5, true);
verifyPair(30, 20, 50, true); // both games offer the legal finish 20 across the optional fifty
verifyPair(40, 10, 50, true, 20);
const sourceAlsoOpens = firstAddition(23, 5, 2);
const localFive = Q.singleRelationship(Q.additionEvents(sourceAlsoOpens, 0), AL.movingIds(sourceAlsoOpens, 0));
assert.deepEqual(localFive.parts.map(p => p.ids), [[20, 21, 22], [26, 27]]);
assert.deepEqual(Q.additionEvents(firstAddition(20, 5, 5), 0), []); // intact five
assert.deepEqual(Q.cancellationEvents(firstCancellation(60, 10, 10), 0, 'left'), []); // intact ten
assert.deepEqual(Q.cancellationEvents(firstCancellation(10, 3, 3), 0, 'left'), []); // prepared ten
assert.deepEqual(Q.cancellationEvents(firstCancellation(15, 7, 7), 0, 'left'), []); // whole original five and loose prepared objects
const cascade = firstAddition(99, 1, 1);
const nested = Q.additionEvents(cascade, 0);
assert.deepEqual(nested.map(e => e.size), [5, 10, 50, 100]);
assert.equal(Q.singleRelationship(nested, AL.movingIds(cascade, 0)), null);
assert.deepEqual(Q.relationshipSequence(nested, AL.movingIds(cascade, 0)), []);

const offered = (moves, left, right) => moves.selectMoves({ left, right, sourceSide: 'right' }, { maxChoices: 4 })
  .offered.some(move => move.k === 10);
assert(offered(AM, 90, 10));
assert(offered(SM, 100, 10)); // intact ten / legal finish is offered
assert(offered(SM, 100, 20));
const addTen = firstAddition(90, 10, 10);
const removeTen = firstCancellation(100, 20, 10);
const movingTen = AL.movingIds(addTen, 0);
const removedTens = CL.removingIds(removeTen, 0);
const composed = Q.relationshipSequence(Q.additionEvents(addTen, 0), movingTen);
const decomposed = Q.relationshipSequence(Q.cancellationEvents(removeTen, 0, 'left'), removedTens.left);
assert.deepEqual(movingTen, removedTens.left);
assert.deepEqual(removedTens.right, Array.from({ length: 10 }, (_, i) => i + 10));
assert.deepEqual(composed.map(event => [event.size, ...event.parts.map(part => part.value)]), [[50, 40, 10], [100, 50, 50]]);
assert.deepEqual(decomposed, composed.map(event => ({ ...event, direction: 'decompose' })));
assert.deepEqual(decomposed, Q.cancellationEvents(firstCancellation(100, 10, 10), 0, 'left'));
for (const events of [composed, decomposed]) {
  const [child, parent] = events;
  const linked = parent.parts.find(part => part.eventId === child.id);
  assert.deepEqual(linked.ids, child.whole.ids);
  assert.deepEqual(child.parts.find(part => part.value === 10).ids, movingTen);
  assert(movingTen.every(id => linked.ids.includes(id)));
  assert.equal(new Set(parent.parts.flatMap(part => part.ids)).size, 100);
  const disconnected = [{ ...parent, parts: parent.parts.map(({ eventId, ...part }) => part) }];
  assert.deepEqual(Q.relationshipSequence([child, ...disconnected], movingTen), []);
}
assert.deepEqual(Q.cancellationEvents(removeTen, 0, 'right'), []);
console.log('Quest grouping: offered five/fifty moves, inverse identity, prepared groups and cascades verified.');

// Number bonds describe the arithmetic transfer, independent of which
// five/fifty had to move or how many structural transitions took place.
for (const [a, b, stationary, cancellationRight = b] of [
  [2, 2, 2], [14, 3, 4], [28, 2, 8], [30, 10, 30],
  [80, 20, 80], [90, 10, 90, 20], [99, 1, 99],
  [20, 5, 20], [28, 12, 28]
]) {
  const add = firstAddition(a, b, b);
  const cancel = firstCancellation(a + b, cancellationRight, b);
  const compose = Q.additionBond(add, 0);
  const decompose = Q.cancellationBond(cancel, 0, 'left');
  assert.deepEqual(compose.parts.map(p => p.value), [stationary, b]);
  assert.deepEqual(decompose.parts.map(p => p.value), [stationary, b]);
  for (const [bond, moving] of [[compose, AL.movingIds(add, 0)], [decompose, CL.removingIds(cancel, 0).left]]) {
    assert.deepEqual(bond.parts[1].ids, moving);
    assert.deepEqual(bond.whole.ids, bond.parts.flatMap(p => p.ids));
    assert.equal(new Set(bond.whole.ids).size, stationary + b);
    assert.equal(bond.whole.value, stationary + b);
  }
  if (b < 10 || b % 10 === 0) assert.deepEqual(decompose, { ...compose, direction: 'decompose' });
}
const borrowed = firstCancellation(27, 9, 9);
const borrowedBond = Q.cancellationBond(borrowed, 0, 'left');
assert.deepEqual(borrowedBond.whole.ids, CL.plan(borrowed, 0).left.filter(p => p.group === 'one').map(p => p.id));
assert.deepEqual(borrowedBond.parts.map(p => p.value), [8, 9]);
assert.equal(Q.cancellationBond(firstCancellation(7, 7, 7), 0, 'left'), null);
assert.equal(Q.additionBond(AQ.solve(4, 0), 0), null);
console.log('One local number bond per move, including prepared tens and mixed-place fixtures.');
