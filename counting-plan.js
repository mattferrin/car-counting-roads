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
 * panels, trails and voices all say), the count of the beat's
 * denomination on each side before/after (grouping semantics,
 * always 0..10), the direction each side moves, any grouping
 * transition, and whether a side reaches zero. Denomination
 * decomposition sets the step size; the spoken and displayed
 * quantities are always whole numbers — a tens move counts
 * 70, 30 -> 80, 20 -> 90, 10 -> 100, 0, never "seven, three".
 *
 * Grouping transitions never narrate a digit wrapping to zero as
 * a decreasing quantity. Addition reaching a boundary establishes
 * ten lower units first (ones 9 -> 10, then they compose a ten);
 * subtraction leaving a boundary establishes ten available units
 * first (a ten opens into ten ones, then they cancel 10 -> 9).
 * The count therefore passes through ten, never 9 -> 0 while the
 * quantity grows or 0 -> 9 while it shrinks.
 *
 * Speech is only whole-number words, alternating left voice then
 * right voice, with no denomination words, conjunctions or
 * explanations between numbers: 18 + 12 by ones speaks "eighteen,
 * twelve, nineteen, eleven, twenty, ten". The starting pair is
 * spoken when a sequence is established; a consecutive move that
 * starts exactly where the last ended does not repeat it, and a
 * denomination segment change mid-move does not re-speak the
 * shared endpoint.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.CountingPlan = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six',
    'seven', 'eight', 'nine', 'ten'];
  var ONES_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six',
    'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
    'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  var TENS_WORDS = ['', '', 'twenty', 'thirty', 'forty', 'fifty',
    'sixty', 'seventy', 'eighty', 'ninety'];

  /* The whole-number word(s) for a quantity: "seventy-four",
   * "one hundred twenty-three". Used for device-speech fallback
   * text; recorded/synthesized clips carry the same words. */
  function numberWord(n) {
    if (n < 20) return ONES_WORDS[n];
    if (n < 100) {
      var rest = n % 10;
      return TENS_WORDS[Math.floor(n / 10)] +
        (rest ? '-' + ONES_WORDS[rest] : '');
    }
    var hundreds = Math.floor(n / 100);
    var tail = n % 100;
    return ONES_WORDS[hundreds] + ' hundred' +
      (tail ? ' ' + numberWord(tail) : '');
  }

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
    var free = input.movement === true;
    var left = input.left, right = input.right, amount = input.amount;
    if (!isWhole(left) || left < 0 || !isWhole(right) || right < 0 ||
        !isWhole(amount) || amount < 1) {
      throw new Error('CountingPlan.plan needs whole quantities and amount >= 1.');
    }
    var destSide = operation === 'addition' ? input.destSide : null;
    if (!free && operation === 'addition' && destSide !== 'left' && destSide !== 'right') {
      throw new Error('CountingPlan.plan addition needs destSide left|right.');
    }
    var sourceSide = operation === 'addition'
      ? (destSide === 'left' ? 'right' : 'left') : 'right';
    if (!free && amount > (operation === 'addition' ? input[sourceSide] : Math.min(left, right))) {
      throw new Error('CountingPlan.plan amount exceeds the available quantity.');
    }

    var direction = operation === 'addition'
      ? (destSide === 'left' ? { left: 1, right: -1 } : { left: -1, right: 1 })
      : { left: -1, right: -1 };

    if (free) {
      direction = input.direction;
      if (!direction || ![-1,0,1].includes(direction.left) || ![-1,0,1].includes(direction.right) || (!direction.left && !direction.right)) throw new Error('Invalid movement direction');
      direction = {left: direction.left, right: direction.right};
      if (left + amount * direction.left < 0 || right + amount * direction.right < 0) throw new Error('Movement exceeds available quantity');
      sourceSide = destSide = null;
    }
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
          completeAfter: !free && after[sourceSide] === 0,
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
        beat.celebrateZero[side] = (!free || direction[side] !== 0) && beat.zeroAfter[side] &&
          (!next || next.denomination !== beat.denomination ||
            next.countsBefore[side] === 0);
      });
    });

    var lastSegment = segments[segments.length - 1];
    var result = {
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
    if (free) {
      result.movementDirection = direction;
      result.continuation.movementDirection = direction;
    }
    return result;
  }

  function planMovement(input) { return plan(Object.assign({}, input, {movement:true})); }
  function spokenSides(p) { return ['left','right'].filter(function(side) { return !p.movementDirection || p.movementDirection[side] !== 0; }); }

  /* Whether this plan continues the previous counting sequence:
   * same operation and quantities exactly where the previous move
   * left them. Whole-number speech then needs no repeated starting
   * pair, whatever denomination either move counted by — the last
   * spoken pair already named these quantities. */
  function continues(previous, p) {
    if (!previous || !p || previous.operation !== p.operation) return false;
    if (!!previous.movementDirection !== !!p.movementDirection) return false;
    if (p.movementDirection && spokenSides(p).some(function(side) { return !previous.movementDirection[side]; })) return false;
    return previous.values.left === p.start.left &&
      previous.values.right === p.start.right;
  }

  /* The exact spoken sequence: whole quantities only, left voice
   * then right voice for every pair. The starting pair establishes
   * the sequence (skipped when the previous move ended on exactly
   * these quantities); each beat speaks its resulting pair. A
   * denomination segment change mid-move speaks no extra initial
   * pair — the shared endpoint was the previous beat's pair.
   * Each event: { kind: 'initial'|'beat', segmentIndex, beatIndex
   * (null for initial), side, count, word, denomination } where
   * count is the whole quantity and denomination the step size. */
  function speech(p, previous) {
    var events = [];
    if (!continues(previous, p)) {
      spokenSides(p).forEach(function (side) {
        var count = p.start[side];
        events.push({
          kind: 'initial', segmentIndex: 0, beatIndex: null,
          side: side, count: count, word: numberWord(count),
          denomination: p.segments[0].denomination
        });
      });
    }
    p.segments.forEach(function (segment, segmentIndex) {
      segment.beats.forEach(function (beat) {
        spokenSides(p).forEach(function (side) {
          var count = beat.after[side];
          events.push({
            kind: 'beat', segmentIndex: segmentIndex, beatIndex: beat.index,
            side: side, count: count, word: numberWord(count),
            denomination: segment.denomination
          });
        });
      });
    });
    return events;
  }

  /* The visible caption for the whole sequence, whole quantities
   * at the segment's step size, e.g. "Counting by ones: 18, 12
   * \u2192 19, 11 \u2192 20, 10" or "Counting by tens: 70, 30
   * \u2192 80, 20". Mixed amounts name each segment in turn. */
  function caption(p, uptoBeatIndex, initialSegmentIndex) {
    var parts = [];
    p.segments.forEach(function (segment, segmentIndex) {
      if (uptoBeatIndex !== undefined &&
          segment.beats[0].index > uptoBeatIndex &&
          segmentIndex !== initialSegmentIndex) return;
      var pairs = [spokenSides(p).map(function(side) { return segment.start[side]; }).join(', ')];
      segment.beats.forEach(function (beat) {
        if (uptoBeatIndex === undefined || beat.index <= uptoBeatIndex) {
          pairs.push(spokenSides(p).map(function(side) { return beat.after[side]; }).join(', '));
        }
      });
      parts.push('Counting by ' + segment.name + ': ' + pairs.join(' \u2192 '));
    });
    return parts.join(' \u00b7 ');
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
    planMovement: planMovement,
    speech: speech,
    caption: caption,
    continues: continues,
    partitionIds: partitionIds,
    WORDS: WORDS.slice(),
    numberWord: numberWord,
    NAMES: NAMES
  };
});
