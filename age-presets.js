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
 * Each row ALSO picks a working band per rotation subject
 * (the `bands` field, expanded into the snapshot's wordQuest
 * section beside the spans it complements): the ranges say
 * how far the eligible pool extends; the band says where in
 * the pool the child WORKS — the rotation seeds its opening
 * trio from the band's entry rung and refills from the band
 * (the age-presets audit, 2026-12-31). The bands are rung
 * ids on ladders the banks declare in their own terms
 * (counting-bank.js, reading-words.js, shapes-bank.js);
 * this table names them, it does not restate them. A record
 * carrying no bands (written before they existed) derives
 * Custom until a preset is tapped again — bands join the
 * derived comparison like every other field, so the lit age
 * still cannot drift from the settings themselves.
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
  /* The arithmetic ladder, stated here because arithmetic
   * has no bank file of its own: per age, the FLUENCY band
   * (the range a child of that age should meet as everyday
   * work) inside the PROBLEMS ceiling the preset writes.
   * Data only — arithmetic's dealing is untouched by this
   * build; the ladder records the expert map (the audit,
   * 2026-12-31), including age 5's softening: fluent within
   * 10, problems to 20. */
  var ARITHMETIC_LADDER = {
    a3: { fluency: 5, problems: 5 },
    a4: { fluency: 5, problems: 10 },
    a5: { fluency: 10, problems: 20 },
    a6: { fluency: 20, problems: 50 },
    a7: { fluency: 20, problems: 100 }
  };

  /* Each row also picks RUNGS on the rotation subjects'
   * ladders (counting-bank.js, reading-words.js,
   * shapes-bank.js declare them): the WORKING BAND per
   * subject and operation — where in the eligible pool the
   * child's work lives, as the ranges above say how far the
   * pool extends. Reading runs about one band ahead of
   * building in Words, and half a band ahead in Counting
   * (the decoding rungs), per the audit's direction note. */
  var ROWS = {
    3: { subjects: ['counting', 'shapes'],
      arithOps: ['addition'], arithUpper: 5, arithRung: 'a3',
      countUpper: 5,
      wordOps: ['decoding'], wordEncMax: 3, wordDecMax: 3,
      independent: false,
      bands: { counting: { encoding: 'c1', decoding: 'c1d' },
        words: { encoding: ['w1'], decoding: ['w1'] },
        shapes: ['stage-1-first'] } },
    4: { subjects: ['counting', 'shapes'],
      arithOps: ['addition'], arithUpper: 10, arithRung: 'a4',
      countUpper: 10,
      wordOps: ['decoding'], wordEncMax: 3, wordDecMax: 3,
      independent: false,
      bands: { counting: { encoding: 'c2', decoding: 'c2d' },
        words: { encoding: ['w1'], decoding: ['w1'] },
        shapes: ['stage-1'] } },
    5: { subjects: ['arithmetic', 'counting', 'words', 'shapes'],
      arithOps: ['addition', 'cancellation'], arithUpper: 20,
      arithRung: 'a5', countUpper: 20,
      wordOps: ['decoding'], wordEncMax: 3, wordDecMax: 4,
      independent: false,
      bands: { counting: { encoding: 'c3', decoding: 'c3d' },
        words: { encoding: ['w1', 'w2'], decoding: ['w1', 'w2', 'w3'] },
        shapes: ['stage-1'] } },
    6: { subjects: ['arithmetic', 'counting', 'words', 'shapes'],
      arithOps: ['addition', 'cancellation'], arithUpper: 50,
      arithRung: 'a6', countUpper: 30,
      wordOps: ['decoding', 'encoding'], wordEncMax: 4, wordDecMax: 5,
      independent: true,
      bands: { counting: { encoding: 'c4', decoding: 'c4d' },
        words: { encoding: ['w4', 'w5'], decoding: ['w5', 'w6'] },
        shapes: ['stage-1', 'stage-2'] } },
    7: { subjects: ['arithmetic', 'counting', 'words', 'shapes'],
      arithOps: ['addition', 'cancellation'], arithUpper: 100,
      arithRung: 'a7', countUpper: 50,
      wordOps: ['decoding', 'encoding'], wordEncMax: 5, wordDecMax: 5,
      independent: true,
      bands: { counting: { encoding: 'c5', decoding: 'c5d' },
        words: { encoding: ['w4', 'w5', 'w6'],
          decoding: ['w5', 'w6', 'w7'] },
        shapes: ['stage-1', 'stage-2'] } }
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
      arithRung: b.arithRung,
      countUpper: a.countUpper,
      wordOps: union(a.wordOps, b.wordOps),
      wordEncMax: Math.max(a.wordEncMax, b.wordEncMax),
      wordDecMax: Math.max(a.wordDecMax, b.wordDecMax),
      independent: a.independent,
      /* The bands merge as their fields do: the word band
       * follows the OLDEST row (like the word ceilings),
       * the counting and shapes bands the YOUNGEST (like
       * the counting ceiling — the shared working set is
       * set by the child a too-big pile or a too-fast
       * introduction would break, not stretch). */
      bands: { counting: a.bands.counting, words: b.bands.words,
        shapes: a.bands.shapes }
    };
  }

  /* The snapshot's copy of a row's band picks: a deep copy,
   * so a snapshot never aliases the table (a caller may
   * mutate what it holds — the Custom near-miss seed does). */
  function bandsCopy(bands) {
    return JSON.parse(JSON.stringify(bands));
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
        shapesOperations: { 'find-shape': true, 'find-name': true },
        bands: bandsCopy(row.bands)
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
    /* The working bands, in the snapshot's shape: rung-id
     * lists per subject and operation, or null when the live
     * record carries none (a record written before bands
     * existed, or the store's defaults — both then derive
     * Custom until a preset is tapped again, the same
     * honesty every other field shows). Structural only:
     * whether a rung id exists is its bank ladder's fact,
     * pinned where the ladders live. */
    function rungList(v) {
      return Array.isArray(v) && v.every(function (x) {
        return typeof x === 'string';
      }) ? v.slice() : null;
    }
    function bandsOf(b) {
      if (!b || typeof b !== 'object') return null;
      var w = b.words || {}, c = b.counting || {};
      return {
        words: { encoding: rungList(w.encoding),
          decoding: rungList(w.decoding) },
        counting: {
          encoding: typeof c.encoding === 'string' ? c.encoding : null,
          decoding: typeof c.decoding === 'string' ? c.decoding : null },
        shapes: rungList(b.shapes)
      };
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
          ['find-shape', 'find-name']),
        bands: bandsOf(wordQuest.bands)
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
    ARITHMETIC_LADDER: JSON.parse(JSON.stringify(ARITHMETIC_LADDER)),
    snapshotFor: snapshotFor,
    materialize: materialize,
    derive: derive,
    tapTarget: tapTarget,
    labelFor: labelFor
  };
});
