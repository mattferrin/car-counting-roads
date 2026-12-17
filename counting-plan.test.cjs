/* Synchronized mathematical counting plan — tests.
 * Run: node counting-plan.test.cjs
 */
'use strict';
const assert = require('node:assert/strict');
const CP = require('./counting-plan');

function words(p, previous) {
  return CP.speech(p, previous).map((e) => e.word).join(', ');
}
function pairs(p) {
  const out = [];
  for (const segment of p.segments) {
    out.push([segment.initialCounts.left, segment.initialCounts.right]);
    for (const beat of segment.beats) out.push([beat.countsAfter.left, beat.countsAfter.right]);
  }
  return out;
}

/* --- the brief's examples, exact -------------------------------------- */
{
  const p = CP.plan({ operation: 'addition', left: 5, right: 3, amount: 3, destSide: 'left' });
  assert.deepEqual(pairs(p), [[5, 3], [6, 2], [7, 1], [8, 0]]);
  assert.equal(words(p), 'five, three, six, two, seven, one, eight, zero');
  assert.equal(CP.caption(p), 'Counting by ones: 5, 3 → 6, 2 → 7, 1 → 8, 0');
  assert.equal(p.beats.length, 3);
  assert.ok(p.beats.every((b) => b.denomination === 1));
  assert.equal(p.beats[2].completeAfter, true);
  assert.equal(p.beats[2].zeroAfter.right, true);
  assert.deepEqual(p.end, { left: 8, right: 0 });
}
{
  const p = CP.plan({ operation: 'subtraction', left: 8, right: 4, amount: 4 });
  assert.deepEqual(pairs(p), [[8, 4], [7, 3], [6, 2], [5, 1], [4, 0]]);
  assert.equal(words(p), 'eight, four, seven, three, six, two, five, one, four, zero');
}

/* --- operand order and ties ------------------------------------------- */
{
  // Destination on the right: left shrinks, right grows, voices still
  // alternate left then right.
  const p = CP.plan({ operation: 'addition', left: 3, right: 5, amount: 3, destSide: 'right' });
  assert.deepEqual(pairs(p), [[3, 5], [2, 6], [1, 7], [0, 8]]);
  assert.equal(words(p), 'three, five, two, six, one, seven, zero, eight');
  assert.equal(p.beats[2].completeAfter, true);
}
{
  const tie = CP.plan({ operation: 'addition', left: 6, right: 6, amount: 6, destSide: 'left' });
  assert.deepEqual(tie.end, { left: 12, right: 0 });
  const zeroTie = CP.plan({ operation: 'subtraction', left: 7, right: 7, amount: 7 });
  assert.deepEqual(zeroTie.end, { left: 0, right: 0 });
  assert.equal(zeroTie.beats[6].zeroAfter.left, true);
  assert.equal(zeroTie.beats[6].zeroAfter.right, true);
}

/* --- denominations: 5 ones, 10, 30, 50, 100 --------------------------- */
{
  const five = CP.plan({ operation: 'addition', left: 20, right: 9, amount: 5, destSide: 'left' });
  assert.equal(five.beats.length, 5);
  assert.ok(five.beats.every((b) => b.denomination === 1));

  const ten = CP.plan({ operation: 'addition', left: 20, right: 30, amount: 10, destSide: 'left' });
  assert.equal(ten.beats.length, 1);
  assert.equal(ten.beats[0].denomination, 10);
  assert.deepEqual(pairs(ten), [[2, 3], [3, 2]]);

  const thirty = CP.plan({ operation: 'addition', left: 70, right: 30, amount: 30, destSide: 'left' });
  assert.equal(thirty.beats.length, 3);
  assert.ok(thirty.beats.every((b) => b.denomination === 10));
  // Ten tens established before composing the hundred; zero tens left.
  assert.deepEqual(pairs(thirty), [[7, 3], [8, 2], [9, 1], [10, 0]]);
  assert.equal(words(thirty), 'seventy, thirty, eighty, twenty, ninety, ten, one hundred, zero');
  assert.deepEqual(thirty.beats[2].grouping, [{ type: 'compose', size: 100, side: 'left' }]);
  assert.deepEqual(thirty.end, { left: 100, right: 0 });

  const fifty = CP.plan({ operation: 'addition', left: 40, right: 50, amount: 50, destSide: 'left' });
  assert.equal(fifty.beats.length, 5, '50 counts as five tens, never one intact fifty');
  assert.ok(fifty.beats.every((b) => b.denomination === 10));

  const hundred = CP.plan({ operation: 'addition', left: 100, right: 100, amount: 100, destSide: 'left' });
  assert.equal(hundred.beats.length, 1);
  assert.equal(hundred.beats[0].denomination, 100);
  assert.deepEqual(pairs(hundred), [[1, 1], [2, 0]]);
  assert.equal(words(hundred), 'one hundred, one hundred, two hundred, zero');
}

/* --- mixed amounts: one denomination at a time, tens then ones -------- */
{
  const p = CP.plan({ operation: 'addition', left: 44, right: 37, amount: 35, destSide: 'left' });
  assert.deepEqual(p.segments.map((s) => [s.denomination, s.units]), [[10, 3], [1, 5]]);
  assert.deepEqual(p.end, { left: 79, right: 2 });
  // Whole-number speech: one starting pair, then every beat pair;
  // a denomination segment change never re-speaks the shared endpoint.
  const speech = CP.speech(p);
  const initials = speech.filter((e) => e.kind === 'initial');
  assert.deepEqual(initials.map((e) => [e.side, e.count]),
    [['left', 44], ['right', 37]]);
  assert.equal(words(p),
    'forty-four, thirty-seven, fifty-four, twenty-seven, ' +
    'sixty-four, seventeen, seventy-four, seven, seventy-five, six, ' +
    'seventy-six, five, seventy-seven, four, seventy-eight, three, ' +
    'seventy-nine, two');
  assert.match(CP.caption(p),
    /^Counting by tens: 44, 37 → .* · Counting by ones: 74, 7 → /);
}

/* --- regrouping: composition establishes ten, never wraps to zero ----- */
{
  const p = CP.plan({ operation: 'addition', left: 8, right: 5, amount: 2, destSide: 'left' });
  assert.deepEqual(pairs(p), [[8, 5], [9, 4], [10, 3]]);
  assert.equal(words(p), 'eight, five, nine, four, ten, three');
  assert.deepEqual(p.beats[1].grouping, [{ type: 'compose', size: 10, side: 'left' }]);
  assert.equal(p.continuation.endedWithGrouping, true);
}
{
  // 14 + 6 lands on 20: ones count 4..10 while the panel goes 14..20.
  const p = CP.plan({ operation: 'addition', left: 14, right: 7, amount: 6, destSide: 'left' });
  assert.deepEqual(pairs(p), [[4, 7], [5, 6], [6, 5], [7, 4], [8, 3], [9, 2], [10, 1]]);
  assert.deepEqual(p.beats.map((b) => b.after.left), [15, 16, 17, 18, 19, 20]);
}

/* --- regrouping: decomposition establishes ten available units -------- */
{
  const p = CP.plan({ operation: 'subtraction', left: 40, right: 19, amount: 9 });
  assert.deepEqual(pairs(p),
    [[10, 9], [9, 8], [8, 7], [7, 6], [6, 5], [5, 4], [4, 3], [3, 2], [2, 1], [1, 0]]);
  assert.equal(words(p),
    'forty, nineteen, thirty-nine, eighteen, thirty-eight, seventeen, ' +
    'thirty-seven, sixteen, thirty-six, fifteen, thirty-five, fourteen, ' +
    'thirty-four, thirteen, thirty-three, twelve, thirty-two, eleven, ' +
    'thirty-one, ten');
  assert.deepEqual(p.beats[0].grouping, [{ type: 'decompose', size: 10, side: 'left' }]);
  assert.deepEqual(p.end, { left: 31, right: 10 });
}
{
  // Hundred opens into ten tens.
  const p = CP.plan({ operation: 'subtraction', left: 100, right: 40, amount: 30 });
  assert.deepEqual(pairs(p), [[10, 4], [9, 3], [8, 2], [7, 1]]);
  assert.deepEqual(p.beats[0].grouping, [{ type: 'decompose', size: 100, side: 'left' }]);
}
{
  // Zero remaining tens stops counting tens.
  const p = CP.plan({ operation: 'subtraction', left: 41, right: 17, amount: 10 });
  assert.deepEqual(pairs(p), [[4, 1], [3, 0]]);
  assert.equal(p.beats[0].zeroAfter.right, true);
  assert.equal(p.beats[0].completeAfter, false, 'right quantity is 7, not complete');
}

/* --- boundaries crossed mid-denomination re-establish ---------------- */
{
  // 43 - 28 by 15: tens (4,2)->(3,1), ones 3..0, then the opened
  // ten is established and ones continue 10..8. Never 0 -> 9.
  const p = CP.plan({ operation: 'subtraction', left: 43, right: 28, amount: 15 });
  assert.deepEqual(p.segments.map((s) => [s.denomination, s.units]),
    [[10, 1], [1, 3], [1, 2]]);
  assert.deepEqual(pairs(p), [[4, 2], [3, 1], [3, 8], [2, 7], [1, 6], [0, 5],
    [10, 5], [9, 4], [8, 3]]);
  assert.deepEqual(p.end, { left: 28, right: 13 });
  assert.ok(p.beats[4].grouping.some((g) => g.type === 'decompose' && g.side === 'left'));
}
{
  // Addition source crossing down through a boundary, destination
  // crossing up: both re-establish instead of wrapping.
  const p = CP.plan({ operation: 'addition', left: 28, right: 43, amount: 15, destSide: 'left' });
  // The two sides cross their boundaries on different beats, so
  // ones re-establish twice rather than either side wrapping.
  assert.deepEqual(pairs(p), [[2, 4], [3, 3], [8, 3], [9, 2], [10, 1],
    [0, 1], [1, 0], [1, 10], [2, 9], [3, 8]]);
  assert.deepEqual(p.end, { left: 43, right: 28 });
}
{
  // 95 + 50: tens compose a hundred mid-sequence, then tens restart.
  const p = CP.plan({ operation: 'addition', left: 95, right: 50, amount: 50, destSide: 'left' });
  assert.deepEqual(pairs(p), [[9, 5], [10, 4], [0, 4], [1, 3], [2, 2], [3, 1], [4, 0]]);
  assert.deepEqual(p.end, { left: 145, right: 0 });
}

/* --- continuity: consecutive moves do not repeat starting quantities -- */
{
  const first = CP.plan({ operation: 'addition', left: 5, right: 3, amount: 1, destSide: 'left' });
  assert.equal(words(first), 'five, three, six, two');
  const second = CP.plan({ operation: 'addition', left: 6, right: 2, amount: 1, destSide: 'left' });
  assert.equal(CP.continues(first.continuation, second), true);
  assert.equal(words(second, first.continuation), 'seven, one');
  const third = CP.plan({ operation: 'addition', left: 7, right: 1, amount: 1, destSide: 'left' });
  assert.equal(words(third, second.continuation), 'eight, zero');
  // A denomination change still continues whole-number counting:
  // the last spoken pair already named these quantities.
  const tens = CP.plan({ operation: 'addition', left: 20, right: 30, amount: 10, destSide: 'left' });
  const ones = CP.plan({ operation: 'addition', left: 30, right: 20, amount: 1, destSide: 'left' });
  assert.equal(CP.continues(tens.continuation, ones), true);
  assert.equal(words(ones, tens.continuation), 'thirty-one, nineteen');
  // A grouping seam likewise continues without repeating the pair.
  const compose = CP.plan({ operation: 'addition', left: 8, right: 5, amount: 2, destSide: 'left' });
  const after = CP.plan({ operation: 'addition', left: 10, right: 3, amount: 3, destSide: 'left' });
  assert.equal(CP.continues(compose.continuation, after), true);
  assert.equal(words(after, compose.continuation),
    'eleven, two, twelve, one, thirteen, zero');
  // Stale or foreign continuations never suppress the establishment.
  assert.equal(CP.continues(null, second), false);
  assert.equal(CP.continues(first.continuation,
    CP.plan({ operation: 'subtraction', left: 6, right: 2, amount: 1 })), false);
}

/* --- object identity partitioning -------------------------------------- */
{
  const p = CP.plan({ operation: 'addition', left: 44, right: 37, amount: 35, destSide: 'left' });
  const ids = Array.from({ length: 35 }, (_, i) => i);
  const chunks = CP.partitionIds(p, ids);
  assert.deepEqual(chunks.map((c) => c.length), [10, 10, 10, 1, 1, 1, 1, 1]);
  assert.deepEqual(chunks.flat(), ids);
}

/* --- invariants over the whole reachable space ------------------------- */
{
  let plans = 0;
  for (let left = 0; left <= 100; left += 7) {
    for (let right = 0; right <= 100; right += 11) {
      for (const amount of [1, 2, 5, 9, 10, 20, 30, 50, 99, 100]) {
        if (amount <= right) {
          const p = CP.plan({ operation: 'addition', left, right, amount, destSide: 'left' });
          plans++;
          assert.deepEqual(p.end, { left: left + amount, right: right - amount });
          for (const beat of p.beats) {
            for (const side of ['left', 'right']) {
              assert.ok(beat.countsBefore[side] >= 0 && beat.countsBefore[side] <= 10);
              assert.ok(beat.countsAfter[side] >= 0 && beat.countsAfter[side] <= 10);
            }
            assert.equal(beat.countsAfter.left - beat.countsBefore.left, 1);
            assert.equal(beat.countsAfter.right - beat.countsBefore.right, -1);
            assert.equal(beat.after.left - beat.before.left, beat.denomination);
            assert.equal(beat.before.right - beat.after.right, beat.denomination);
          }
          // Whole numbers only: every spoken word names its quantity,
          // with no denomination word or conjunction between numbers.
          for (const e of CP.speech(p)) {
            assert.equal(e.word, CP.numberWord(e.count));
            assert.ok(!/\b(tens|ones|hundreds)\b/.test(e.word) ||
              e.count >= 100);
          }
        }
        if (amount <= Math.min(left, right)) {
          const p = CP.plan({ operation: 'subtraction', left, right, amount });
          plans++;
          assert.deepEqual(p.end, { left: left - amount, right: right - amount });
          for (const beat of p.beats) {
            assert.equal(beat.countsAfter.left - beat.countsBefore.left, -1);
            assert.equal(beat.countsAfter.right - beat.countsBefore.right, -1);
            assert.equal(beat.before.left - beat.after.left, beat.denomination);
            assert.equal(beat.before.right - beat.after.right, beat.denomination);
          }
        }
      }
    }
  }
  assert.ok(plans > 500);
}

{
  // Zero celebration: denomination exhaustion / completion only,
  // not a boundary zero that counting continues past.
  const borrow = CP.plan({ operation: 'subtraction', left: 43, right: 28, amount: 15 });
  const zeroBeat = borrow.beats.find((b) => b.countsAfter.left === 0);
  assert.equal(zeroBeat.celebrateZero.left, false, 'opened-ten zero is not completion');
  const done = CP.plan({ operation: 'addition', left: 5, right: 3, amount: 3, destSide: 'left' });
  assert.equal(done.beats[2].celebrateZero.right, true, 'source zero completes');
  const tens = CP.plan({ operation: 'subtraction', left: 41, right: 17, amount: 10 });
  assert.equal(tens.beats[0].celebrateZero.right, true, 'zero tens stops counting tens');
  // Progressive caption reveals pairs only up to the current beat.
  assert.equal(CP.caption(done, 0), 'Counting by ones: 5, 3 → 6, 2');
  assert.equal(CP.caption(done), 'Counting by ones: 5, 3 → 6, 2 → 7, 1 → 8, 0');
}

assert.throws(() => CP.plan({ operation: 'addition', left: 5, right: 3, amount: 4, destSide: 'left' }),
  /exceeds/);
{
  // Zero celebration: denomination exhaustion / completion only,
  // not a boundary zero that counting continues past.
  const borrow = CP.plan({ operation: 'subtraction', left: 43, right: 28, amount: 15 });
  const zeroBeat = borrow.beats.find((b) => b.countsAfter.left === 0);
  assert.equal(zeroBeat.celebrateZero.left, false, 'opened-ten zero is not completion');
  const done = CP.plan({ operation: 'addition', left: 5, right: 3, amount: 3, destSide: 'left' });
  assert.equal(done.beats[2].celebrateZero.right, true, 'source zero completes');
  const tens = CP.plan({ operation: 'subtraction', left: 41, right: 17, amount: 10 });
  assert.equal(tens.beats[0].celebrateZero.right, true, 'zero tens stops counting tens');
  // Progressive caption reveals pairs only up to the current beat.
  assert.equal(CP.caption(done, 0), 'Counting by ones: 5, 3 → 6, 2');
  assert.equal(CP.caption(done), 'Counting by ones: 5, 3 → 6, 2 → 7, 1 → 8, 0');
}

assert.throws(() => CP.plan({ operation: 'addition', left: 5, right: 3, amount: 1 }), /destSide/);
assert.throws(() => CP.plan({ operation: 'subtraction', left: 5, right: 3, amount: 0 }), /amount/);

console.log('counting-plan: all checks passed');
