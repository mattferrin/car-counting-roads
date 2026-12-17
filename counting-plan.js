/* Synchronized mathematical counting — one shared, pure plan.
 *
 * Both Quest controllers (and a future unified Free Play) consume
 * this plan; neither calculates counting changes independently in
 * its movement, digit, annotation or audio code.
 *
 * A move is decomposed into denomination units, largest first —
 * the existing place-value order: moving 5 ones is five beats,
 * moving 10 is one ten, 30 is three tens, 50 is five tens and
 * 100 is one hundred. A mixed amount counts one denomination at
 * a time (35 = three tens, then five ones).
 *
 * Each beat names the full quantities before/after (what the
 * panels show), the count of the beat's denomination on each
 * side before/after (what the voices say and the spatial labels
 * show, always 0..10), the direction each side moves, any
 * grouping transition, and whether a side reaches zero. Counting
 * denomination units — not full quantities — is what makes the
 * existing voices sufficient: "seventy-four" was never recorded,
 * but seven tens are seven countable rows, and the panel and the
 * caption carry the full quantity beside the count.
 *
 * Grouping transitions never narrate a digit wrapping to zero as
 * a decreasing quantity. Addition reaching a boundary establishes
 * ten lower units first (ones 9 -> 10, then they compose a ten);
 * subtraction leaving a boundary establishes ten available units
 * first (a ten opens into ten ones, then they cancel 10 -> 9).
 * The count therefore passes through ten, never 9 -> 0 while the
 * quantity grows or 0 -> 9 while it shrinks.
 *
 * Speech is only the count words, alternating left voice then
 * right voice, with no denomination words, conjunctions or
 * explanations between counts: 5 + 3 speaks "five, three, six,
 * two, seven, one, eight, zero". Starting quantities are spoken
 * when a sequence is established; a consecutive move continuing
 * the same denomination sequence does not repeat them.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.CountingPlan = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six',
    'seven', 'eight', 'nine', 'ten'];
  var DENOMINATIONS = [100, 10, 1];
  var NAMES = { 1: 'ones', 10: 'tens', 100: 'hundreds' };

  function isWhole(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }

  function digitAt(value, denomination) {
    return Math.floor(value / denomination) % 10;
  }

  /* The denomination count a side shows before a beat. A side
   * decreasing from an exact boundary establishes ten available
   * units first: 40 counting ones starts at ten ones (the opened
   * ten), 100 counting tens at ten tens — in subtraction on both
   * sides, in addition on the shrinking source side. */
  function countBefore(value, denomination, direction) {
    var boundary = denomination * 10;
    if (direction < 0 && value > 0 &&
        Math.floor((value - denomination) / boundary) <
          Math.floor(value / boundary)) return 10;
    return digitAt(value, denomination);
  }

  /* The denomination count after a beat. A side increasing onto
   * an exact boundary establishes ten lower units before they
   * compose: 79 + 1 counts ones 9 -> 10, never 9 -> 0. */
  function countAfter(before, after, denomination) {
    var boundary = denomination * 10;
    if (after > before &&
        Math.floor(after / boundary) > Math.floor(before / boundary)) return 10;
    return digitAt(after, denomination);
  }

  function groupingFor(side, denomination, countB, countA, direction) {
    if (direction > 0 && countA === 10) {
      return { type: 'compose', size: denomination * 10, side: side };
    }
    if (direction < 0 && countB === 10) {
      return { type: 'decompose', size: denomination * 10, side: side };
    }
    return null;
  }

  /* plan({ operation, left, right, amount, destSide })
   * addition: destSide ('left'|'right') grows, the other shrinks.
   * subtraction: both sides shrink by the same amount.
   * Returns { operation, amount, start, end, segments, beats,
   *           continuation } where each segment is one denomination
   * and beats is every segment's beats in order. */
  function plan(input) {
    if (!input || (input.operation !== 'addition' && input.operation !== 'subtraction')) {
      throw new Error('CountingPlan.plan needs operation addition|subtraction.');
    }
    var operation = input.operation;
    var left = input.left, right = input.right, amount = input.amount;
    if (!isWhole(left) || left < 0 || !isWhole(right) || right < 0 ||
        !isWhole(amount) || amount < 1) {
      throw new Error('CountingPlan.plan needs whole quantities and amount >= 1.');
    }
    var destSide = operation === 'addition' ? input.destSide : null;
    if (operation === 'addition' && destSide !== 'left' && destSide !== 'right') {
      throw new Error('CountingPlan.plan addition needs destSide left|right.');
    }
    var sourceSide = operation === 'addition'
      ? (destSide === 'left' ? 'right' : 'left') : 'right';
    if (amount > (operation === 'addition' ? input[sourceSide] : Math.min(left, right))) {
      throw new Error('CountingPlan.plan amount exceeds the available quantity.');
    }

    var direction = operation === 'addition'
      ? (destSide === 'left' ? { left: 1, right: -1 } : { left: -1, right: 1 })
      : { left: -1, right: -1 };

    var segments = [];
    var beats = [];
    var cur = { left: left, right: right };
    DENOMINATIONS.forEach(function (denomination) {
      var units = Math.floor(amount / denomination) -
        (denomination === 100 ? 0 : Math.floor(amount / (denomination * 10)) * 10);
      for (var u = 0; u < units; u++) {
        var before = { left: cur.left, right: cur.right };
        var after = {
          left: before.left + direction.left * denomination,
          right: before.right + direction.right * denomination
        };
        var countsBefore = {
          left: countBefore(before.left, denomination, direction.left),
          right: countBefore(before.right, denomination, direction.right)
        };
        var countsAfter = {
          left: countAfter(before.left, after.left, denomination),
          right: countAfter(before.right, after.right, denomination)
        };
        /* A grouping boundary crossed mid-denomination ends the
         * segment: the composed ten (or opened ten) is established,
         * then a fresh segment of the same denomination re-establishes
         * its starting counts. Without the split, counting would
         * jump 10 -> 1 or wrap 0 -> 9 while the quantity moves the
         * other way (43 - 15 counts ones 3,2,1,0, then ten,9,8). */
        var segment = segments[segments.length - 1];
        var prevBeat = segment && segment.denomination === denomination
          ? segment.beats[segment.beats.length - 1] : null;
        if (!prevBeat ||
            prevBeat.countsAfter.left !== countsBefore.left ||
            prevBeat.countsAfter.right !== countsBefore.right) {
          segment = {
            denomination: denomination,
            name: NAMES[denomination],
            units: 0,
            start: { left: before.left, right: before.right },
            initialCounts: countsBefore,
            beats: []
          };
          segments.push(segment);
        }
        var grouping = ['left', 'right'].map(function (side) {
          return groupingFor(side, denomination,
            countsBefore[side], countsAfter[side], direction[side]);
        }).filter(Boolean);
        var beat = {
          index: beats.length,
          segmentIndex: segments.length - 1,
          unitIndex: u,
          denomination: denomination,
          name: NAMES[denomination],
          before: before,
          after: after,
          countsBefore: countsBefore,
          countsAfter: countsAfter,
          direction: { left: direction.left, right: direction.right },
          grouping: grouping,
          zeroAfter: {
            left: countsAfter.left === 0,
            right: countsAfter.right === 0
          },
          // The exercise completes when the quantity being emptied
          // reaches zero: the addition source, the subtraction right.
          completeAfter: after[sourceSide] === 0,
          final: false
        };
        segment.beats.push(beat);
        segment.units = segment.beats.length;
        segment.end = { left: after.left, right: after.right };
        segment.finalCounts = countsAfter;
        beats.push(beat);
        cur = after;
      }
    });
    if (beats.length) beats[beats.length - 1].final = true;
    /* Zero celebration is for zero remaining at the end of a
     * denomination's counting (or the exercise), not for a zero
     * that a boundary re-establishment immediately continues past
     * (43 - 15 counts ones to (0,5), opens a ten, and continues). */
    beats.forEach(function (beat, i) {
      var next = beats[i + 1];
      beat.celebrateZero = {};
      ['left', 'right'].forEach(function (side) {
        beat.celebrateZero[side] = beat.zeroAfter[side] &&
          (!next || next.denomination !== beat.denomination ||
            next.countsBefore[side] === 0);
      });
    });

    var lastSegment = segments[segments.length - 1];
    return {
      operation: operation,
      amount: amount,
      destSide: destSide,
      sourceSide: sourceSide,
      start: { left: left, right: right },
      end: { left: cur.left, right: cur.right },
      segments: segments,
      beats: beats,
      /* What a following move needs to decide whether it continues
       * this counting sequence (and so skips repeating the starting
       * quantities). Controllers store this only for the immediately
       * preceding ordinary move of the same problem. */
      continuation: {
        operation: operation,
        denomination: lastSegment.denomination,
        values: { left: cur.left, right: cur.right },
        counts: {
          left: lastSegment.finalCounts.left,
          right: lastSegment.finalCounts.right
        },
        endedWithGrouping: beats[beats.length - 1].grouping.length > 0
      }
    };
  }

  /* Whether this plan continues the previous counting sequence:
   * same operation, same denomination as the previous move ended
   * on, quantities exactly where that move left them, counts
   * unchanged, and no grouping transition at either seam (a
   * composed ten or an opened ten is a new establishment and its
   * starting quantities are spoken again). */
  function continues(previous, p) {
    if (!previous || !p || previous.operation !== p.operation) return false;
    var first = p.segments[0];
    if (previous.denomination !== first.denomination) return false;
    if (previous.values.left !== p.start.left ||
        previous.values.right !== p.start.right) return false;
    if (previous.counts.left !== first.initialCounts.left ||
        previous.counts.right !== first.initialCounts.right) return false;
    if (previous.endedWithGrouping) return false;
    if (first.beats[0].grouping.some(function (g) { return g.type === 'decompose'; })) {
      return false;
    }
    return true;
  }

  /* The exact spoken sequence: count words only, left voice then
   * right voice for every pair. Initial pairs establish each
   * denomination segment; the first segment's initial pair is
   * skipped only when the move continues the previous sequence.
   * Each event: { kind: 'initial'|'beat', segmentIndex, beatIndex
   * (null for initial), side, count, word, denomination }. */
  function speech(p, previous) {
    var events = [];
    var skipFirstInitial = continues(previous, p);
    p.segments.forEach(function (segment, segmentIndex) {
      if (!(segmentIndex === 0 && skipFirstInitial)) {
        ['left', 'right'].forEach(function (side) {
          var count = segment.initialCounts[side];
          events.push({
            kind: 'initial', segmentIndex: segmentIndex, beatIndex: null,
            side: side, count: count, word: WORDS[count],
            denomination: segment.denomination
          });
        });
      }
      segment.beats.forEach(function (beat) {
        ['left', 'right'].forEach(function (side) {
          var count = beat.countsAfter[side];
          events.push({
            kind: 'beat', segmentIndex: segmentIndex, beatIndex: beat.index,
            side: side, count: count, word: WORDS[count],
            denomination: segment.denomination
          });
        });
      });
    });
    return events;
  }

  /* The visible caption for the whole sequence, e.g.
   * "Counting ones: 5, 3 → 6, 2 → 7, 1 → 8, 0". Mixed amounts
   * name each denomination segment in turn. */
  function caption(p, uptoBeatIndex, initialSegmentIndex) {
    var parts = [];
    p.segments.forEach(function (segment, segmentIndex) {
      if (uptoBeatIndex !== undefined &&
          segment.beats[0].index > uptoBeatIndex &&
          segmentIndex !== initialSegmentIndex) return;
      var pairs = [segment.initialCounts.left + ', ' + segment.initialCounts.right];
      segment.beats.forEach(function (beat) {
        if (uptoBeatIndex === undefined || beat.index <= uptoBeatIndex) {
          pairs.push(beat.countsAfter.left + ', ' + beat.countsAfter.right);
        }
      });
      parts.push('Counting ' + segment.name + ': ' + pairs.join(' → '));
    });
    return parts.join(' · ');
  }

  /* Partition object identities into per-beat groups. Addition
   * passes its moving ids (tens-part ids first, ones last — the
   * layout's order); cancellation passes each side's picked ids.
   * Beat i takes the next `denomination` ids, so a ten beat is
   * exactly one intact row and a one beat exactly one object. */
  function partitionIds(p, ids) {
    var out = [];
    var at = 0;
    p.beats.forEach(function (beat) {
      out.push(ids.slice(at, at + beat.denomination));
      at += beat.denomination;
    });
    return out;
  }

  return {
    plan: plan,
    speech: speech,
    caption: caption,
    continues: continues,
    partitionIds: partitionIds,
    WORDS: WORDS.slice(),
    NAMES: NAMES
  };
});
