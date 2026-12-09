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
verifyPair(30, 20, 50, false); // layout fixture: neither game offers 20 here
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
const reverseCascade = firstCancellation(100, 10, 10);
assert.deepEqual(Q.cancellationEvents(reverseCascade, 0, 'left').map(e => e.size), [50, 100]);
console.log('Quest grouping: offered five/fifty moves, inverse identity, prepared groups and cascades verified.');
