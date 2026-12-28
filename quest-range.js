/* Shared range-aware Quest feasibility and ordinary-problem choice.
 *
 * The mathematical contract:
 *   - Both initial operands of a newly generated ordinary Quest
 *     problem lie in the inclusive configured range.
 *   - Ordinary movement operands are positive, so an effective
 *     lower bound of 0 still starts at 1. Quest therefore requires
 *     upper >= 1 (parent configuration enforces that invariant).
 *   - Subtraction keeps first operand >= second operand.
 *   - The answer never exceeds the upper bound: the maximum
 *     bounds the starting numbers AND the answer. The minimum
 *     bounds the starting numbers only — a result may be as
 *     small as the operands allow (15 − 12 = 3 is legal in a
 *     10–20 range), so no result lower bound is ever applied.
 *
 * This predicate is the ONE definition of a legal problem, and
 * legalProblems is its enumeration: every problem the app serves
 * is DRAWN FROM that enumeration — never constructed
 * arithmetically and then checked or filtered — so the range
 * contract holds by construction, not by tests watching for
 * violations (the exhaustive suite is a safety net, not the
 * mechanism).
 *
 * Feasibility is decided by exact enumeration of the at most
 * 100x100 starting pairs. There is no rejection sampling: a
 * category is offered only when an enumerated problem genuinely
 * earns it, preferred-category weights are renormalized over the
 * categories that are actually attainable, and a legal fallback is
 * chosen from the enumerated legal set when no preferred category
 * exists. Equal and narrow ranges therefore cannot deadlock.
 *
 * Categories preserve the existing pedagogy:
 *   star    no regrouping at any place and no hundred crossing
 *   regroup ones-place regrouping and no hundred crossing
 *           (addition make-ten is the ones-sum-exactly-10 subset;
 *            subtraction cross-ten is the same ones condition)
 *   chest   an ordinary-distribution problem played independently;
 *           attainable exactly when an ordinary problem is
 * Gentle play prefers star only. Other play prefers star/regroup
 * 60/40, with addition regroup split make-ten/past-ten 25/75.
 * Pattern invitations need both star and regroup attainable for
 * the operation being planned; otherwise they suspend for that
 * opportunity without touching pattern state or arithmetic credit
 * (callers own that state). Chest never counts as a category.
 *
 * This module is also the single home of the draw primitives the
 * other exercise types select with (drawUniform / drawByKey /
 * avoidKey) and of the inverse pair's fit pool (inversePool /
 * inversePair): enumerate the fit pool, draw, anti-repeat with a
 * fallback, defer on an empty pool — one mechanism, with each
 * exercise type's pool and weighting declared at its call site.
 */
/* ---- Types -------------------------------------------------------
 * JSDoc typedefs for the shapes this module's contract uses, stated
 * from the header contract above and from the module's callers
 * (profiles.js supplies the configured range; the engines, Power
 * and the inverse pair consume the shapes below). Checked with
 * `tsc --checkJs` via scripts/tsconfig.quest-range.json — see that
 * file for the one-line command. RangeInput is what a caller may
 * hand in (normalizeRange coerces and clamps it); RangeBounds is
 * the normalized shape normalizeRange returns and every internal
 * enumeration works with. */
/**
 * @typedef {'addition'|'cancellation'} QuestOperation
 * @typedef {{lower?: unknown, upper?: unknown}} RangeInput
 * @typedef {{lower: number, upper: number}} RangeBounds
 * @typedef {{a: number, b: number}} Problem
 * @typedef {'star'|'regroup'|'other'} ProblemCategory
 * @typedef {'star'|'regroup'|'hundred'} OrdinaryStamp
 * @typedef {{ten: number, ones: number, total: number}} InversePair
 * @typedef {{operation: QuestOperation, a: number, b: number}} IllustrativeProblem
 * @typedef {function(): number} RandFn
 * @typedef {{gentle?: boolean, rand?: RandFn, avoid?: Problem|Problem[]}} DrawOptions
 * @typedef {{pool: Problem[], weight: number}} WeightedPool
 */
/* The category pools for one operation+range, keyed 'legal',
 * 'star', 'regroup', 'makeTen', 'pastTen', 'other'. */
/**
 * @typedef {Object.<string, Problem[]>} ProblemPools
 */
/* The module's public surface, as returned by the factory. */
/**
 * @typedef {Object} QuestRangeApi
 * @property {QuestOperation[]} OPERATIONS
 * @property {number} REGROUPING_SHARE
 * @property {function(RangeInput): RangeBounds} normalizeRange
 * @property {function(RangeInput): number} effectiveLower
 * @property {function(QuestOperation, number, number): (number|null)} resultOf
 * @property {function(QuestOperation, number, number, RangeInput): boolean} isLegalOrdinary
 * @property {function(QuestOperation, RangeInput): Problem[]} legalProblems
 * @property {function(QuestOperation, RangeInput): boolean} canFormProblem
 * @property {function(QuestOperation, number, number): boolean} hasRegrouping
 * @property {function(QuestOperation, number, number): boolean} hasOnesRegrouping
 * @property {function(QuestOperation, number, number): boolean} crossesHundred
 * @property {function(QuestOperation, number, number): OrdinaryStamp} ordinaryStamp
 * @property {function(QuestOperation, number, number): ProblemCategory} categoryOf
 * @property {function(QuestOperation, RangeInput, DrawOptions=): ProblemCategory[]} attainableCategories
 * @property {function(QuestOperation, RangeInput, DrawOptions=): ProblemCategory[]} patternCategories
 * @property {function(QuestOperation, RangeInput, DrawOptions=): (Problem|null)} ordinaryProblem
 * @property {function(QuestOperation, RangeInput, string, DrawOptions=): (Problem|null)} planCategoryProblem
 * @property {function(Array<*>, RandFn=): *} drawUniform
 * @property {function(Array<*>, function(*): *, RandFn=): *} drawByKey
 * @property {function(Array<*>, function(*): *, *): Array<*>} avoidKey
 * @property {function(RangeInput): number[]} inversePool
 * @property {function(RangeInput, (number|null)=, RandFn=): (InversePair|null)} inversePair
 * @property {function(RangeInput, string[]=): IllustrativeProblem[]} illustrativeProblems
 */
(function (/** @type {*} */ root, /** @type {function(): QuestRangeApi} */ factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.QuestRange = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** @type {QuestOperation[]} */
  var OPERATIONS = ['addition', 'cancellation'];
  var REGROUPING_SHARE = 0.4;
  var MAKE_TEN_SHARE_OF_REGROUPING = 0.25;

  /** @param {QuestOperation} operation @returns {boolean} */
  function isOperation(operation) { return OPERATIONS.indexOf(operation) !== -1; }
  /** @param {*} value @param {number} fallback @returns {number} */
  function clampInteger(value, fallback) {
    var n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) n = fallback;
    return Math.max(0, Math.min(100, Math.round(n)));
  }
  /** @param {RangeInput} range @returns {RangeBounds} */
  function normalizeRange(range) {
    /** @type {RangeInput} */
    var source = range && typeof range === 'object' ? range : {};
    var lower = clampInteger(source.lower, 0);
    var upper = clampInteger(source.upper, 20);
    if (lower > upper) lower = upper;
    return { lower: lower, upper: upper };
  }
  /* Positive ordinary operands: the first usable starting value. */
  /** @param {RangeInput} range @returns {number} */
  function effectiveLower(range) {
    return Math.max(1, normalizeRange(range).lower);
  }
  /* The answer a problem asks for — the largest number in it,
   * and the one the range's upper bound also binds. */
  /** @param {QuestOperation} operation @param {number} a @param {number} b @returns {number|null} */
  function resultOf(operation, a, b) {
    if (!isOperation(operation) || !Number.isInteger(a) || !Number.isInteger(b)) return null;
    return operation === 'addition' ? a + b : a - b;
  }
  /* THE definition of a legal problem (see the header contract):
   * both starting operands in [max(1, lower), upper], subtraction
   * first >= second, and the answer <= upper. There is no answer
   * lower bound. Every enumeration and authorization in the app
   * goes through this predicate or its enumerated set below. */
  /** @param {QuestOperation} operation @param {number} a @param {number} b @param {RangeInput} range @returns {boolean} */
  function isLegalOrdinary(operation, a, b, range) {
    if (!isOperation(operation) || !Number.isInteger(a) || !Number.isInteger(b)) return false;
    var normalized = normalizeRange(range);
    if (a < Math.max(1, normalized.lower) || a > normalized.upper) return false;
    if (b < Math.max(1, normalized.lower) || b > normalized.upper) return false;
    if (operation === 'cancellation' && a < b) return false;
    return resultOf(operation, a, b) <= normalized.upper;
  }
  /* The legal set itself: the operand grid filtered by the one
   * predicate above. Draws select from this list; nothing builds
   * a problem any other way. */
  /** @param {QuestOperation} operation @param {RangeInput} range @returns {Problem[]} */
  function legalProblems(operation, range) {
    var normalized = normalizeRange(range);
    var first = Math.max(1, normalized.lower);
    /** @type {Problem[]} */
    var out = [];
    if (!isOperation(operation) || normalized.upper < first) return out;
    for (var a = first; a <= normalized.upper; a++) {
      var bMax = operation === 'addition' ? normalized.upper : a;
      for (var b = first; b <= bMax; b++) {
        if (isLegalOrdinary(operation, a, b, normalized)) out.push({ a: a, b: b });
      }
    }
    return out;
  }
  /* Whether the operation can form at least one complete
   * in-range problem in this range — derived from the same
   * enumeration that defines legality, never from a restated
   * formula. (Addition can fail: its smallest sum, twice the
   * effective lower, may already exceed the upper bound.
   * Subtraction always can when one operand fits, because its
   * answer only shrinks.) */
  /** @param {QuestOperation} operation @param {RangeInput} range @returns {boolean} */
  function canFormProblem(operation, range) {
    return legalProblems(operation, range).length > 0;
  }

  /** @param {QuestOperation} operation @param {number} a @param {number} b @returns {boolean} */
  function hasRegrouping(operation, a, b) {
    var x = a;
    var y = b;
    while (x || y) {
      if (operation === 'addition' ? x % 10 + y % 10 >= 10 : x % 10 < y % 10) return true;
      x = Math.floor(x / 10);
      y = Math.floor(y / 10);
    }
    return false;
  }
  /** @param {QuestOperation} operation @param {number} a @param {number} b @returns {boolean} */
  function hasOnesRegrouping(operation, a, b) {
    return operation === 'addition' ? a % 10 + b % 10 >= 10 : a % 10 < b % 10;
  }
  /** @param {QuestOperation} operation @param {number} a @param {number} b @returns {boolean} */
  function crossesHundred(operation, a, b) {
    return operation === 'addition'
      ? Math.floor(Math.max(a, b) / 100) < Math.floor((a + b) / 100)
      : a >= 100 && a - b < 100;
  }
  /* The stamp an ordinary (non-Super, non-Power) win earns. This is
   * the same priority power-of-ten.js uses for ordinary wins. */
  /** @param {QuestOperation} operation @param {number} a @param {number} b @returns {OrdinaryStamp} */
  function ordinaryStamp(operation, a, b) {
    if (crossesHundred(operation, a, b)) return 'hundred';
    if (hasOnesRegrouping(operation, a, b)) return 'regroup';
    return 'star';
  }
  /** @param {QuestOperation} operation @param {number} a @param {number} b @returns {ProblemCategory} */
  function categoryOf(operation, a, b) {
    if (ordinaryStamp(operation, a, b) === 'star' && !hasRegrouping(operation, a, b)) {
      return 'star';
    }
    if (ordinaryStamp(operation, a, b) === 'regroup') return 'regroup';
    return 'other';
  }
  /** @param {QuestOperation} operation @param {number} a @param {number} b @returns {boolean} */
  function isMakeTen(operation, a, b) {
    return operation === 'addition' && a % 10 + b % 10 === 10;
  }

  /** @param {Problem|Problem[]|undefined} avoid @returns {Object.<string, boolean>} */
  function avoidSet(avoid) {
    var list = Array.isArray(avoid) ? avoid : avoid ? [avoid] : [];
    /** @type {Object.<string, boolean>} */
    var set = {};
    list.forEach(function (p) {
      if (p && Number.isInteger(p.a) && Number.isInteger(p.b)) set[p.a + ',' + p.b] = true;
    });
    return set;
  }
  /** @type {Object.<string, ProblemPools>} */
  var poolCache = {};
  /** @param {QuestOperation} operation @param {RangeInput} range @param {Problem|Problem[]|undefined} [avoid] @returns {ProblemPools} */
  function pools(operation, range, avoid) {
    var avoided = avoidSet(avoid);
    var normalized = normalizeRange(range);
    var cacheKey = operation + ':' + normalized.lower + ':' + normalized.upper;
    /** @type {ProblemPools} */
    var full = poolCache[cacheKey];
    if (!full) {
      full = { legal: legalProblems(operation, normalized), star: [], regroup: [],
        makeTen: [], pastTen: [], other: [] };
      full.legal.forEach(function (p) {
        var category = categoryOf(operation, p.a, p.b);
        full[category].push(p);
        if (category === 'regroup') {
          if (isMakeTen(operation, p.a, p.b)) full.makeTen.push(p);
          else full.pastTen.push(p);
        }
      });
      poolCache[cacheKey] = full;
    }
    /* Avoiding a repeat is a preference, never a feasibility
     * filter: in a narrow range the only genuine category problem
     * may be the avoided one, and it must still be offered. */
    /** @type {ProblemPools} */
    var out = {};
    Object.keys(full).forEach(function (key) {
      var preferred = full[key].filter(function (p) {
        return !avoided[p.a + ',' + p.b];
      });
      out[key] = preferred.length ? preferred : full[key];
    });
    return out;
  }
  /** @param {QuestOperation} operation @param {RangeInput} range @param {DrawOptions} [options] @returns {ProblemCategory[]} */
  function attainableCategories(operation, range, options) {
    var gentle = !!(options && options.gentle);
    var found = pools(operation, range);
    /** @type {ProblemCategory[]} */
    var categories = [];
    if (found.star.length) categories.push('star');
    if (!gentle && found.regroup.length) categories.push('regroup');
    return categories;
  }
  /* Pattern choices are genuine only when both stamps can be
   * planned in the operation being offered. With mixed operations
   * this is evaluated per opportunity: one operation may support a
   * fork while the other suspends it. */
  /** @param {QuestOperation} operation @param {RangeInput} range @param {DrawOptions} [options] @returns {ProblemCategory[]} */
  function patternCategories(operation, range, options) {
    if (!isOperation(operation) || (options && options.gentle)) return [];
    return attainableCategories(operation, range, options).length >= 2
      ? ['star', 'regroup'] : [];
  }

  /* ---- shared draw primitives ------------------------------------
   * The one selection mechanism every exercise type draws with:
   * enumerate the fit pool, draw with the path's declared weighting,
   * anti-repeat as a preference with a safe fallback, and defer
   * (null) when the pool is empty. Pool definitions stay with each
   * exercise type — they are conceptually distinct — but the draw
   * itself lives here exactly once. */
  /* Uniform element of a list, or null when empty. */
  /** @template T @param {T[]} list @param {RandFn} [rand] @returns {T|null} */
  function drawUniform(list, rand) {
    if (!list || !list.length) return null;
    var r = rand || Math.random;
    return list[Math.min(list.length - 1, Math.floor(r() * list.length))];
  }
  /* Draw a KEY uniformly among the distinct keys present, then an
   * element uniformly among those carrying it — the answer-first
   * draw that keeps any one answer from dominating a lesson pool
   * just because more problems make it. */
  /** @template T @template K @param {T[]} list @param {function(T): K} keyOf @param {RandFn} [rand] @returns {T|null} */
  function drawByKey(list, keyOf, rand) {
    if (!list || !list.length) return null;
    var r = rand || Math.random;
    /** @type {K[]} */
    var keys = [];
    list.forEach(function (item) {
      var key = keyOf(item);
      if (keys.indexOf(key) === -1) keys.push(key);
    });
    var key = keys[Math.min(keys.length - 1, Math.floor(r() * keys.length))];
    var matching = list.filter(function (item) { return keyOf(item) === key; });
    return matching[Math.min(matching.length - 1,
      Math.floor(r() * matching.length))];
  }
  /* Anti-repeat at the level the child experiences: drop the items
   * whose key equals the previous key, but only when something
   * else remains — a one-member pool still offers its member, so
   * anti-repeat can never strand or defer an exercise. */
  /** @template T @template K @param {T[]} list @param {function(T): K} keyOf @param {K|null|undefined} previousKey @returns {T[]} */
  function avoidKey(list, keyOf, previousKey) {
    if (!list || !list.length || previousKey === null ||
        previousKey === undefined) return list;
    var fresh = list.filter(function (item) {
      return keyOf(item) !== previousKey;
    });
    return fresh.length ? fresh : list;
  }

  /* ---- the inverse-pair pool --------------------------------------
   * The inverse demonstration shows ONE whole ten and the ones
   * part that makes the total, moving the ones part onto the ten
   * (10 + ones = total) and back off it (total − ones = 10). Its
   * fit pool is therefore NOT every ordinary problem: a problem
   * like 7 + 5 has no whole-ten group for the board to move
   * between. A ones part fits when it is 2 up to the legibility
   * cap below (a one-car move is no demonstration) and every
   * number that appears as a starting operand in either stage
   * lies in the configured range — addition stage: the ten and
   * the ones part; subtraction stage: the total and the ones
   * part. An empty pool defers the pair, exactly as an
   * infeasible Power lesson defers: nothing is consumed and the
   * next slot rechecks. */
  var INVERSE_TEN = 10;
  /* Legibility cap (Matt, 2026-12-25): the inverse board's
   * counting line is a fixed four-column trail (inverse-quest.css
   * narrows the shared trail grid to the four columns the lane
   * leaves room for, brackets on the doubled eight), and the lane
   * is one row tall, so the line cannot wrap the way the full
   * board's trail does. A single move of the whole ones part puts
   * ones + 1 endpoints on that line: up to four endpoints every
   * number sits in a designed column at full width (measured
   * 41px cells at a 390px viewport), and the fifth endpoint
   * already spills into an implicit column and starts the
   * compression — by ones = 9 the designed columns are crushed
   * to ~14px and the numbers are illegible. Eligibility
   * therefore stops where the line is still exact: ones ≤ 3, so
   * no number in a served pair exceeds 13. A range that cannot
   * form a pair under the cap defers, like any infeasible range;
   * pairs already committed above the cap are honoured as
   * committed — the cap governs what is served, never what is
   * rendered. */
  var INVERSE_MAX_ONES = 3;
  /** @param {RangeInput} range @returns {number[]} */
  function inversePool(range) {
    var normalized = normalizeRange(range);
    /** @param {number} value @returns {boolean} */
    var inRange = function (value) {
      return value >= normalized.lower && value <= normalized.upper;
    };
    /** @type {number[]} */
    var out = [];
    if (!inRange(INVERSE_TEN)) return out;
    for (var ones = 2; ones <= INVERSE_MAX_ONES; ones++) {
      if (inRange(ones) && inRange(INVERSE_TEN + ones)) out.push(ones);
    }
    return out;
  }
  /* One inverse pair {ten, ones, total} drawn uniformly from the
   * fit pool, never repeating the previous pair's ones part when
   * the pool offers an alternative; null when the pool is empty. */
  /** @param {RangeInput} range @param {number|null} [previousOnes] @param {RandFn} [rand] @returns {InversePair|null} */
  function inversePair(range, previousOnes, rand) {
    var pool = inversePool(range);
    if (!pool.length) return null;
    var candidates = avoidKey(pool, function (ones) { return ones; },
      previousOnes);
    var ones = drawUniform(candidates, rand);
    return { ten: INVERSE_TEN, ones: ones, total: INVERSE_TEN + ones };
  }

  /** @param {Problem[]} list @param {RandFn} [rand] @param {QuestOperation} [operation] @returns {Problem|null} */
  function pick(list, rand, operation) {
    if (!list.length) return null;
    var r = rand || Math.random;
    if (operation === 'cancellation') {
      /* Preserve the old subtraction shape: first operand uniform
       * over values present in the pool, then second uniform for
       * that first operand, rather than uniform over pairs. */
      /** @type {Object.<number, Problem[]>} */
      var byFirst = {};
      /** @type {number[]} */
      var firsts = [];
      list.forEach(function (p) {
        if (!byFirst[p.a]) { byFirst[p.a] = []; firsts.push(p.a); }
        byFirst[p.a].push(p);
      });
      var first = firsts[Math.min(firsts.length - 1, Math.floor(r() * firsts.length))];
      var group = byFirst[first];
      var chosen = group[Math.min(group.length - 1, Math.floor(r() * group.length))];
      return { a: chosen.a, b: chosen.b };
    }
    var index = Math.floor(r() * list.length);
    if (index < 0) index = 0;
    if (index >= list.length) index = list.length - 1;
    return { a: list[index].a, b: list[index].b };
  }
  /** @param {WeightedPool[]} entries @param {RandFn} [rand] @param {QuestOperation} [operation] @returns {Problem|null} */
  function weightedPick(entries, rand, operation) {
    var available = entries.filter(function (entry) { return entry.pool.length && entry.weight > 0; });
    if (!available.length) return null;
    var total = available.reduce(function (sum, entry) { return sum + entry.weight; }, 0);
    var r = rand || Math.random;
    var draw = r() * total;
    for (var i = 0; i < available.length; i++) {
      draw -= available[i].weight;
      if (draw < 0 || i === available.length - 1) return pick(available[i].pool, r, operation);
    }
    return pick(available[available.length - 1].pool, r, operation);
  }

  /* One ordinary problem from the preferred pedagogical mix,
   * renormalized over attainable categories. If neither preferred
   * category exists (for example 100+100, or gentle 9+9), any legal
   * enumerated problem is the truthful fallback. Null only when the
   * range admits no complete in-range problem for the operation,
   * which parent configuration's selector floor prevents for every
   * enabled operation. */
  /** @param {QuestOperation} operation @param {RangeInput} range @param {DrawOptions} [options] @returns {Problem|null} */
  function ordinaryProblem(operation, range, options) {
    options = options || {};
    var found = pools(operation, range, options.avoid);
    if (!found.legal.length) return null;
    var chosen;
    if (options.gentle) {
      chosen = pick(found.star, options.rand, operation);
    } else if (operation === 'addition') {
      /* Renormalize hierarchically: star/regroup first (60/40 when
       * both attainable), then make-ten/past-ten within regroup
       * (25/75 when both attainable). Flat weights would shrink the
       * regroup share when only one regroup sub-pool exists. */
      var branch = weightedPick([
        { pool: found.star, weight: 1 - REGROUPING_SHARE },
        { pool: found.regroup, weight: REGROUPING_SHARE }
      ], options.rand, operation);
      chosen = branch && categoryOf(operation, branch.a, branch.b) === 'regroup'
        ? weightedPick([
            { pool: found.makeTen, weight: MAKE_TEN_SHARE_OF_REGROUPING },
            { pool: found.pastTen, weight: 1 - MAKE_TEN_SHARE_OF_REGROUPING }
          ], options.rand, operation)
        : branch;
    } else {
      chosen = weightedPick([
        { pool: found.star, weight: 1 - REGROUPING_SHARE },
        { pool: found.regroup, weight: REGROUPING_SHARE }
      ], options.rand, operation);
    }
    return chosen || pick(found.legal, options.rand, operation);
  }

  /* A problem that genuinely earns the requested stamp, or null.
   * Chest uses the ordinary distribution (its stamp is earned by
   * independent solving, and peeking falls back to the ordinary
   * stamp these numbers carry). */
  /** @param {QuestOperation} operation @param {RangeInput} range @param {string} stamp @param {DrawOptions} [options] @returns {Problem|null} */
  function planCategoryProblem(operation, range, stamp, options) {
    options = options || {};
    if (stamp === 'chest') return ordinaryProblem(operation, range, options);
    if (stamp !== 'star' && stamp !== 'regroup') return null;
    if (stamp === 'regroup' && options.gentle) return null;
    var found = pools(operation, range, options.avoid);
    return pick(found[stamp], options.rand, operation);
  }

  /* Deterministic, valid examples for the parent range control:
   * the middle problem of the enumerated legal pool itself, never
   * constructed arithmetically, so an example can never show a
   * problem the range would not serve. An operation with no legal
   * problem in the range — and a Free-Play-only 0-0 range —
   * illustrates 0. */
  /** @param {RangeInput} range @param {string[]} [operations] @returns {IllustrativeProblem[]} */
  function illustrativeProblems(range, operations) {
    var normalized = normalizeRange(range);
    var ops = OPERATIONS.filter(function (op) {
      return !Array.isArray(operations) || operations.indexOf(op) !== -1;
    });
    return ops.map(function (operation) {
      if (normalized.upper < 1) return { operation: operation, a: 0, b: 0 };
      var pool = legalProblems(operation, normalized);
      if (!pool.length) return { operation: operation, a: 0, b: 0 };
      var picked = pool[Math.floor(pool.length / 2)];
      return { operation: operation, a: picked.a, b: picked.b };
    });
  }

  return {
    OPERATIONS: OPERATIONS.slice(),
    REGROUPING_SHARE: REGROUPING_SHARE,
    normalizeRange: normalizeRange,
    effectiveLower: effectiveLower,
    resultOf: resultOf,
    isLegalOrdinary: isLegalOrdinary,
    legalProblems: legalProblems,
    canFormProblem: canFormProblem,
    hasRegrouping: hasRegrouping,
    hasOnesRegrouping: hasOnesRegrouping,
    crossesHundred: crossesHundred,
    ordinaryStamp: ordinaryStamp,
    categoryOf: categoryOf,
    attainableCategories: attainableCategories,
    patternCategories: patternCategories,
    ordinaryProblem: ordinaryProblem,
    planCategoryProblem: planCategoryProblem,
    drawUniform: drawUniform,
    drawByKey: drawByKey,
    avoidKey: avoidKey,
    inversePool: inversePool,
    inversePair: inversePair,
    illustrativeProblems: illustrativeProblems
  };
});
