/* Age presets — the Parental Settings age section's one table.
 *
 * A parent picks an age (or two, for siblings) and the preset
 * WRITES the existing learning settings below it: the four
 * subjects and their operations, every range and word span,
 * and independent answers (the Super Mystery gate). Nothing
 * underneath changes: there is no stored age, no new setting
 * and no new storage key. The lit age is DERIVED — a chip (or
 * span) lights exactly when the current settings equal that
 * preset's snapshot, field for field — so any manual change
 * below un-lights it and the panel reads Custom, and the
 * derivation can never drift from the settings themselves.
 *
 * What a preset deliberately does NOT write, and the derived
 * comparison therefore does not read: the world (Cars /
 * Mermaids), sound allowed, statistics sharing, and the
 * Explore game toggle. Age does not choose a world or a sound
 * policy, and Explore is a play-style curtain whose stored
 * choice must return as the parent left it (parent-games.js).
 * Solve is written ON by every preset: it is the game every
 * preset's subjects serve, and a preset that left it off
 * would set up an empty picker.
 *
 * Power of Ten and the Inverse pair have no toggles anywhere
 * in the app: their eligibility is derived from Arithmetic's
 * operations and range (solve-planner-table.js's
 * guidedEligibility). The table below respects that — the
 * only gate on them is Arithmetic itself, which stays off
 * until age 5, so both arrive at 5 with it (see the table
 * notes). Pattern follows every counted win and has no
 * setting at any age.
 *
 * The age table (early-education review, 2026-12-31):
 *   3 — Counting and Shapes only. Cardinality and shape
 *       recognition are the three-year-old strands; symbolic
 *       arithmetic and letter-sound words are not. Counting
 *       to 5, both directions; shapes both directions.
 *   4 — Counting to 10, Shapes. Still no Arithmetic: any
 *       addition range reaching 10 makes Power of Ten
 *       eligible with no way to hold it back, and Power
 *       before its strand is ready is exactly what a preset
 *       must not leak. Addition is staged ready underneath
 *       (operation on, range to 10) for the day a parent
 *       turns Arithmetic on by hand.
 *   5 — Everything on except word encoding and independent
 *       answers. Arithmetic to 20, both operations — so
 *       Power of Ten AND the Inverse pair become eligible
 *       together (the pair is do-then-undo with the same
 *       objects, the most concrete form of inverse there
 *       is; it arrives a year earlier than a fact-family
 *       framing would suggest, as a derived consequence,
 *       not a separate choice). Word decoding on (spans
 *       3–4), encoding staged at 3–3. Counting to 20.
 *   6 — Everything on. Arithmetic to 50, counting to 30,
 *       word encoding on (3–4; decoding widens to 3–5),
 *       independent answers on, so Super Mystery joins.
 *   7 — Arithmetic to 100, counting to 50, word spans full
 *       (3–5 both ways).
 * A span (two ages) takes the UNION of subjects and
 * operations and the OLDEST age's arithmetic and word
 * ceilings, but the YOUNGEST age's counting ceiling and
 * independent-answers value: losing a subject or a range
 * would short-change the older child, while counting a
 * big pile one by one and answer-first guessing without
 * the manipulative scaffold are the two demands that
 * break a younger child's turn rather than stretch it —
 * so both wait for the youngest. Because the youngest
 * pulls those two fields down, every span's snapshot
 * differs from every single age's and from every other
 * span's: a span always reads as itself.
 *
 * Pure and dependency-free: the same file runs in Node for
 * the suites and in the browser as window.AgePresets.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AgePresets = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var AGES = [3, 4, 5, 6, 7];
  var SUBJECTS = ['arithmetic', 'counting', 'words', 'shapes'];

  /* One row per age, in the table's own compact terms; the
   * snapshot builder below expands a row (or a span's merged
   * rows) into the stores' exact shapes, so the table is
   * stated once and never restated per field. Ranges are
   * ceilings with the floor always 0; word spans are sound
   * counts with the floor always 3 (the starter words). */
  var ROWS = {
    3: { subjects: ['counting', 'shapes'],
      arithOps: ['addition'], arithUpper: 5, countUpper: 5,
      wordOps: ['decoding'], wordEncMax: 3, wordDecMax: 3,
      independent: false },
    4: { subjects: ['counting', 'shapes'],
      arithOps: ['addition'], arithUpper: 10, countUpper: 10,
      wordOps: ['decoding'], wordEncMax: 3, wordDecMax: 3,
      independent: false },
    5: { subjects: ['arithmetic', 'counting', 'words', 'shapes'],
      arithOps: ['addition', 'cancellation'], arithUpper: 20,
      countUpper: 20,
      wordOps: ['decoding'], wordEncMax: 3, wordDecMax: 4,
      independent: false },
    6: { subjects: ['arithmetic', 'counting', 'words', 'shapes'],
      arithOps: ['addition', 'cancellation'], arithUpper: 50,
      countUpper: 30,
      wordOps: ['decoding', 'encoding'], wordEncMax: 4, wordDecMax: 5,
      independent: true },
    7: { subjects: ['arithmetic', 'counting', 'words', 'shapes'],
      arithOps: ['addition', 'cancellation'], arithUpper: 100,
      countUpper: 50,
      wordOps: ['decoding', 'encoding'], wordEncMax: 5, wordDecMax: 5,
      independent: true }
  };

  function flags(keys, on) {
    var out = {};
    keys.forEach(function (k) { out[k] = on.indexOf(k) !== -1; });
    return out;
  }
  function range(upper) { return { lower: 0, upper: upper }; }
  function span(max) { return { minSounds: 3, maxSounds: max }; }

  /* The merged row a span stands on: union of the two rows'
   * lists, the OLDER row's arithmetic and word ceilings,
   * the YOUNGER row's counting ceiling and independent-
   * answers value (the header states why those two are
   * the younger child's vetoes). */
  function mergedRow(minAge, maxAge) {
    var a = ROWS[minAge], b = ROWS[maxAge];
    function union(x, y) {
      return x.concat(y.filter(function (v) { return x.indexOf(v) === -1; }));
    }
    return {
      subjects: union(a.subjects, b.subjects),
      arithOps: union(a.arithOps, b.arithOps),
      arithUpper: Math.max(a.arithUpper, b.arithUpper),
      countUpper: a.countUpper,
      wordOps: union(a.wordOps, b.wordOps),
      wordEncMax: Math.max(a.wordEncMax, b.wordEncMax),
      wordDecMax: Math.max(a.wordDecMax, b.wordDecMax),
      independent: a.independent
    };
  }

  /* The canonical snapshot: every learning field a preset
   * writes, in the two stores' own shapes — the main
   * configuration's covered fields beside the wordQuest
   * section entire. materialize() builds this same shape
   * from a live record, so a snapshot and a live state are
   * compared like for like, by deep equality alone. */
  function snapshotFor(minAge, maxAge) {
    if (!ROWS[minAge] || !ROWS[maxAge] || minAge > maxAge) return null;
    var row = minAge === maxAge ? ROWS[minAge] : mergedRow(minAge, maxAge);
    return {
      guided: true,
      operations: flags(['addition', 'cancellation'], row.arithOps),
      independentAnswers: row.independent,
      range: range(row.arithUpper),
      wordQuest: {
        minSounds: 3, maxSounds: row.wordEncMax,
        decoding: span(row.wordDecMax),
        categories: flags(SUBJECTS, row.subjects),
        operations: flags(['decoding', 'encoding'], row.wordOps),
        sync: { arithmetic: false, words: false, counting: false },
        numbersRanges: {
          addition: range(row.arithUpper),
          subtraction: range(row.arithUpper)
        },
        counting: {
          encoding: range(row.countUpper),
          decoding: range(row.countUpper)
        },
        countOperations: { encoding: true, decoding: true },
        shapesOperations: { 'find-shape': true, 'find-name': true }
      }
    };
  }

  /* A live record (the normalized main configuration and the
   * settings store's read) in the snapshot's shape. The one
   * materialization: an absent numbersRanges section means
   * Subtraction follows the Addition range (the store's own
   * reading), so the snapshot names both ranges outright. */
  function materialize(config, wordQuest) {
    if (!config || !wordQuest) return null;
    var sub = wordQuest.numbersRanges && wordQuest.numbersRanges.subtraction
      ? wordQuest.numbersRanges.subtraction : config.range;
    function pick(source, keys) {
      var out = {};
      keys.forEach(function (k) { out[k] = !!(source && source[k]); });
      return out;
    }
    function rng(r) {
      return r ? { lower: r.lower, upper: r.upper } : null;
    }
    function sp(s) {
      return s ? { minSounds: s.minSounds, maxSounds: s.maxSounds } : null;
    }
    return {
      guided: !!(config.modes && config.modes.guided !== false),
      operations: pick(config.operations, ['addition', 'cancellation']),
      independentAnswers: !!config.independentAnswers,
      range: rng(config.range),
      wordQuest: {
        minSounds: wordQuest.minSounds, maxSounds: wordQuest.maxSounds,
        decoding: sp(wordQuest.decoding),
        categories: pick(wordQuest.categories, SUBJECTS),
        operations: pick(wordQuest.operations, ['decoding', 'encoding']),
        sync: pick(wordQuest.sync, ['arithmetic', 'words', 'counting']),
        numbersRanges: {
          addition: rng(config.range), subtraction: rng(sub)
        },
        counting: {
          encoding: rng(wordQuest.counting && wordQuest.counting.encoding),
          decoding: rng(wordQuest.counting && wordQuest.counting.decoding)
        },
        countOperations: pick(wordQuest.countOperations,
          ['encoding', 'decoding']),
        shapesOperations: pick(wordQuest.shapesOperations,
          ['find-shape', 'find-name'])
      }
    };
  }

  function deepEqual(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') {
      return false;
    }
    var ka = Object.keys(a), kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every(function (k) { return deepEqual(a[k], b[k]); });
  }

  /* The derivation itself: the single age or span whose
   * snapshot the live state equals, or null (Custom). The
   * table is built so all fifteen snapshots are pairwise
   * distinct (the suites pin this), so at most one can
   * match and the first match is the only match. */
  function derive(snapshot) {
    if (!snapshot) return null;
    for (var i = 0; i < AGES.length; i++) {
      for (var j = i; j < AGES.length; j++) {
        if (deepEqual(snapshot, snapshotFor(AGES[i], AGES[j]))) {
          return { min: AGES[i], max: AGES[j] };
        }
      }
    }
    return null;
  }

  /* The tap rule, stated once: a tap while a span is
   * showing selects the tapped age alone — any tap, inside
   * the span, on an end, or outside it, so leaving a span
   * always costs exactly one tap and a new span from a span
   * exactly two (the first tap picks its near end alone,
   * the second spans to the far end). A tap while one age
   * is lit ADDS the tapped age, spanning the two; from no
   * match, a tap selects that age alone; a tap on the sole
   * lit age changes nothing. So the one cost the rule
   * carries: switching from one lit age to another takes
   * two taps (the span, then the collapse), and a span
   * that leaves out the lit age takes three (add, collapse,
   * span) — every intermediate state is a real applied
   * preset, never a loop or a dead end. */
  function tapTarget(current, age) {
    if (AGES.indexOf(age) === -1) return null;
    if (!current) return { min: age, max: age };
    if (current.min < current.max) return { min: age, max: age };
    if (age === current.min) return null;
    return { min: Math.min(age, current.min),
      max: Math.max(age, current.min) };
  }

  function labelFor(match) {
    if (!match) return 'Custom';
    return match.min === match.max
      ? 'Age ' + match.min
      : 'Ages ' + match.min + '\u2013' + match.max;
  }

  return {
    AGES: AGES.slice(),
    SUBJECTS: SUBJECTS.slice(),
    snapshotFor: snapshotFor,
    materialize: materialize,
    derive: derive,
    tapTarget: tapTarget,
    labelFor: labelFor
  };
});
