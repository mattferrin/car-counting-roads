/* Strategic Arithmetic — flexible hierarchical movement (addition only).
 *
 * Pure deterministic move selection for the Addition Quest. No DOM, no
 * audio, no rendering here. Given an addition state
 * { left: L, right: R, sourceSide } (problem operands L, R <= 100
 * each; mid-problem the destination may hold up to the total, 200),
 * a move transfers k from the smaller source side to the destination
 * (ties transfer right -> left, matching addition-engine.js). The
 * invariant L + R never changes, so when the source reaches 0 the
 * destination IS the answer. SourceSide never changes mid-problem;
 * if supplied it must agree with the values or selectMoves throws.
 *
 * FLEXIBLE HIERARCHICAL MOVEMENT: half-group landmarks are optional,
 * full-group boundaries require stopping. The scale is set by k:
 *   - ones-based (k % 10 !== 0): no multiple of 10 may lie strictly
 *     between either pile's start and landing values. Crossing a
 *     five is allowed; landing on or departing from a ten is legal.
 *   - tens-based (k % 10 === 0, k % 100 !== 0): evaluated at the
 *     tens-component scale, floor(value / 10), preserving the ones
 *     digit: no multiple of 10 tens (a hundred) may lie strictly
 *     between either pile's tens components. Crossing fifty is
 *     allowed (70 -> 100 by +30, 74 -> 104 by +30); skipping the
 *     hundred is not (90 -> 110 by +20). Landing on or departing
 *     from the hundred boundary is legal.
 *   - hundreds-based (k % 100 === 0): whole-hundred operations are
 *     exempt; a hundred travels as one unit and is not decomposed
 *     merely because it traverses lower-place boundaries.
 * Both operands are evaluated independently: a move that lands the
 * destination exactly on its boundary can still skip the source's,
 * and either side crossing blocks the move. Explicit group
 * formation, decomposition and object identity are the quest's
 * rendering concern; this policy only decides which amounts may be
 * offered, and every offered amount is a whole number of ones, an
 * intact ten, a whole number of tens, or a whole hundred.
 *
 * CANDIDATES are generated from reachable landmarks on either
 * operand, never from dedicated half, near-half, third or
 * arbitrary-quantity strategies:
 *   - ones reaching a ten: MAKETEN (destination up to its next ten)
 *     and STRIPONES (source down to its previous ten);
 *   - one intact ten (UNIT10), when the source holds one;
 *   - tens reaching a hundred: DHUND (destination tens up to the
 *     next hundred, ones preserved) and SHUND (source tens down to
 *     the previous hundred, ones preserved);
 *   - the legal finishing movement (FINISH, the whole source),
 *     whenever it skips no mandatory boundary — finishing is a
 *     choice among the others, not a gate that suppresses them;
 *   - optional five/fifty landmarks: D5 / S5 (nearest five in the
 *     direction of travel on destination / source, including
 *     departing a five) and DTEN / STEN (nearest fifty at the tens
 *     scale; when that landing is itself a hundred it is the
 *     DHUND / SHUND amount, not a separate fifty).
 * A candidate amount equal to the whole source is the finishing
 * movement and is labelled FINISH whichever landmark generated it.
 *
 * CHOICE POLICY: at most four visible buttons, deduplicated by
 * amount, displayed ascending. Selection first reserves one
 * representative per priority tier, smallest quantity winning ties:
 *   1. one;  2. ones movement reaching a ten;  3. one intact ten;
 *   4. tens movement reaching a hundred;  5. legal finishing
 *   movement. Remaining slots then fill from the other legal
 *   candidates in the same priority order (further ten/hundred
 *   landmarks on the other operand, then optional five/fifty
 *   landmarks, smallest first). Reserving representatives is what
 *   keeps smaller optional landmarks from crowding out the hundred
 *   movement (64+28 offers 1, 6, 10, 20 — the optional five 3 is
 *   cut, not the hundred-boundary 20).
 * `finishOnly` means a FINISH move is among the offers; it no
 * longer means the offer is FINISH plus 1.
 *
 * TOP (demo / auto-play move): among the offered moves only, the
 * one minimizing 1 + optimalCompletionLength(nextState); ties by
 * kind priority, then smaller k. Fewest-clicks chooses only which
 * offered move the demo plays, never which moves are offered.
 * The `score` field (landmarkScore: multiples of 10 worth 2 per
 * side, multiples of 5 worth 1, 0 counting as a multiple of 10)
 * is retained as a descriptive landing score for callers and
 * tests; it no longer drives selection.
 *
 * NO close-number gate for addition: transfer is the addition
 * strategy on every problem shape, so strategic mode is gated only
 * by level (every known level, Easy included). Guided paths,
 * eligibility, Power of Ten exercises, narration, grouping
 * visuals, history, accessibility and rewards live outside this
 * module and are untouched by the policy.
 *
 * NOTE ON DUPLICATION: the boundary checks, landmark amounts and
 * optimal-length/TOP machinery are near-duplicates of
 * strategic-moves.js. That is deliberate: the transition functions
 * differ (addition transfers from a source side that varies per
 * problem; subtraction cancels from both sides) and a shared helper
 * would impose a load-order dependency on both quest pages. Each
 * policy module stays a single self-contained drop-in file.
 *
 * Works in browsers and in Node (for tests):
 *   <script src="addition-moves.js">  -> window.AdditionMoves
 *   (note: the closing tag is deliberately not written here — that literal
 *   text inside a comment would end an inlined script block early in HTML)
 *   const A = require('./addition-moves.js');
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AdditionMoves = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Kind label precedence and TOP tie-break rank: lower wins. When
   * several landmarks generate the same amount, the label is the
   * most specific reading of that amount (FINISH for the whole
   * source, then ten/hundred formation, then the intact ten, then
   * optional landmarks); the amount's selection priority is the
   * best tier that generated it, tracked separately per candidate. */
  var KIND_PRIORITY = ['FINISH', 'MAKETEN', 'STRIPONES', 'DHUND', 'SHUND', 'UNIT10', 'DTEN', 'STEN', 'D5', 'S5', 'UNIT1'];
  var KIND_RANK = {};
  for (var i = 0; i < KIND_PRIORITY.length; i++) KIND_RANK[KIND_PRIORITY[i]] = i;

  var DEFAULT_MAX_CHOICES = 4;
  /* Problem operands are <= 100 each (addition-engine.js validate), so
   * the sum — and hence any one side mid-problem, when the destination
   * has absorbed most of the source — is at most 200. A state bound
   * must therefore be on the SUM, not on each side: 100+87 legitimately
   * passes through 180+7. */
  var MAX_OPERAND = 100;
  var MAX_TOTAL = 200;

  function isWhole(n) { return typeof n === 'number' && Number.isFinite(n) && Math.floor(n) === n; }

  /* The source side for values (left, right): the smaller side; ties
   * transfer right -> left, matching addition-engine.js solve(). */
  function derivedSourceSide(left, right) {
    return left < right ? 'left' : 'right';
  }

  function sourceValue(left, right, sourceSide) {
    return sourceSide === 'left' ? left : right;
  }

  function destValue(left, right, sourceSide) {
    return sourceSide === 'left' ? right : left;
  }

  /* Resolves and validates the state. Returns
   * { left, right, sourceSide, source, dest }. Throws on bad shapes,
   * out-of-range operands, or a sourceSide that disagrees with the
   * values (the source is always the smaller side; ties -> 'right'). */
  function resolveState(state) {
    if (!state || typeof state !== 'object') throw new Error('selectMoves needs a state { left, right, sourceSide }.');
    if (!isWhole(state.left) || !isWhole(state.right)) throw new Error('Both sides must be whole numbers.');
    if (state.left < 0 || state.right < 0) throw new Error('Sides must not be negative.');
    if (state.left + state.right > MAX_TOTAL) throw new Error('The total above 200 is not supported.');
    var sourceSide = state.sourceSide;
    if (sourceSide === undefined || sourceSide === null) {
      sourceSide = derivedSourceSide(state.left, state.right);
    } else if (sourceSide !== 'left' && sourceSide !== 'right') {
      throw new Error('sourceSide must be \'left\' or \'right\'.');
    } else if (sourceSide !== derivedSourceSide(state.left, state.right)) {
      throw new Error('sourceSide disagrees with the values: the source is the smaller side (ties -> \'right\').');
    }
    return {
      left: state.left,
      right: state.right,
      sourceSide: sourceSide,
      source: sourceValue(state.left, state.right, sourceSide),
      dest: destValue(state.left, state.right, sourceSide)
    };
  }

  function validateState(state) {
    resolveState(state);
  }

  /* maxChoices is clamped to 1..4; anything missing or unusable means 4. */
  function normalizeMaxChoices(config) {
    if (!config || typeof config.maxChoices !== 'number' || !Number.isFinite(config.maxChoices)) return DEFAULT_MAX_CHOICES;
    var n = Math.floor(config.maxChoices);
    if (n < 1) return 1;
    if (n > DEFAULT_MAX_CHOICES) return DEFAULT_MAX_CHOICES;
    return n;
  }

  /* Landmark score of a resulting state (DESIGN.md §3.1): per side, 2 if
   * a multiple of 10 (0 counts), else 1 if a multiple of 5, else 0.
   * Identical to subtraction's. Descriptive only: selection follows
   * the choice-policy tiers, not this score. */
  function sideScore(n) {
    if (n % 10 === 0) return 2;
    if (n % 5 === 0) return 1;
    return 0;
  }

  function landmarkScore(left, right) {
    return sideScore(left) + sideScore(right);
  }

  /* Flexible hierarchical boundary policy (see the header). True
   * iff some multiple of 10 lies strictly between from and to.
   * Landing exactly ON a ten, or departing from one, is legal;
   * crossing a five is always allowed at this scale. */
  function crossesTenBoundary(from, to) {
    if (from === to) return false;
    var lo = Math.min(from, to), hi = Math.max(from, to);
    return Math.floor((hi - 1) / 10) > Math.floor(lo / 10);
  }

  /* The same check at the tens-component scale: true iff the move
   * skips a hundred — floor(value / 10) passes a multiple of 10
   * strictly between the endpoints. The ones digit is preserved by
   * construction (tens moves are multiples of 10), so only the tens
   * component is evaluated; crossing fifty is allowed. */
  function crossesHundredBoundary(from, to) {
    return crossesTenBoundary(Math.floor(from / 10), Math.floor(to / 10));
  }

  /* Whether a move of k, taking one pile fromA -> toA and the other
   * fromB -> toB, skips a mandatory boundary at its own scale:
   * ones-based moves are checked against tens, tens-based moves
   * against hundreds, whole-hundred moves are exempt. A single unit
   * at the active place (k 1, 10 or 100) can never skip one. */
  function moveCrossesBoundary(k, fromA, toA, fromB, toB) {
    if (k % 100 === 0) return false;
    if (k % 10 === 0) return crossesHundredBoundary(fromA, toA) || crossesHundredBoundary(fromB, toB);
    return crossesTenBoundary(fromA, toA) || crossesTenBoundary(fromB, toB);
  }

  /* Amount landing value on its next five strictly above it
   * (departing a five counts: 20 -> 25 is 5). Always 1..5. */
  function fiveUp(value) {
    return value % 5 === 0 ? 5 : 5 - (value % 5);
  }

  /* Amount landing value on its previous five strictly below it
   * (20 -> 15 is 5; a value under 5 lands on 0 by its whole self). */
  function fiveDown(value) {
    return value % 5 === 0 ? 5 : value % 5;
  }

  /* Amount landing floor(value / 10) on its next multiple of 5
   * strictly above it — the nearest fifty-or-hundred landmark at
   * the tens scale, ones preserved (47 -> 57 is 10, 74 -> 104 is
   * 30). Always 10..50. */
  function tensLandmarkUp(value) {
    var t = Math.floor(value / 10);
    return ((Math.floor(t / 5) + 1) * 5 - t) * 10;
  }

  /* Amount landing floor(value / 10) on its previous multiple of 5
   * strictly below it, ones preserved (87 -> 57 is 30, 37 -> 7 is
   * 30, the tens running out). 0 when there are no tens to give. */
  function tensLandmarkDown(value) {
    var t = Math.floor(value / 10);
    if (t === 0) return 0;
    var prev = (t % 5 === 0) ? t - 5 : Math.floor(t / 5) * 5;
    return (t - prev) * 10;
  }

  /* Amount landing floor(value / 10) on its next multiple of 10
   * strictly above it — the next hundred, ones preserved
   * (74 -> 104 is 30, 47 -> 107 is 60, 100 -> 200 is 100). */
  function hundredUp(value) {
    var t = Math.floor(value / 10);
    return ((Math.floor(t / 10) + 1) * 10 - t) * 10;
  }

  /* Amount landing floor(value / 10) on its previous multiple of 10
   * strictly below it — the previous hundred, ones preserved
   * (87 -> 7 is 80, crossing fifty; 100 -> 0 is 100). 0 when the
   * value holds no tens, so there is no hundred to reach. */
  function hundredDown(value) {
    var t = Math.floor(value / 10);
    if (t === 0) return 0;
    return ((t - 1) % 10 + 1) * 10;
  }

  /* Every landmark candidate at this state, with its choice-policy
   * tier (see the header). Amounts are filtered by the caller:
   * 1 <= k <= source and no mandatory boundary skipped on either
   * pile. DTEN / STEN carry tier 4 when their nearest tens landmark
   * is itself a hundred and tier 6 when it is a fifty. */
  function candidateKinds(source, dest) {
    var dTen = tensLandmarkUp(dest);
    var sTen = tensLandmarkDown(source);
    return [
      { kind: 'UNIT1', k: 1, priority: 1 },
      { kind: 'MAKETEN', k: (dest % 10 === 0) ? 0 : 10 - (dest % 10), priority: 2 },
      { kind: 'STRIPONES', k: source % 10, priority: 2 },
      { kind: 'UNIT10', k: 10, priority: 3 },
      { kind: 'DHUND', k: hundredUp(dest), priority: 4 },
      { kind: 'SHUND', k: hundredDown(source), priority: 4 },
      { kind: 'FINISH', k: source, priority: 5 },
      { kind: 'DTEN', k: dTen, priority: Math.floor((dest + dTen) / 10) % 10 === 0 ? 4 : 6 },
      { kind: 'STEN', k: sTen, priority: sTen && Math.floor((source - sTen) / 10) % 10 === 0 ? 4 : 6 },
      { kind: 'D5', k: fiveUp(dest), priority: 6 },
      { kind: 'S5', k: fiveDown(source), priority: 6 }
    ];
  }

  /* Apply a transfer of k from the source side; returns the next state
   * { left, right, sourceSide } (sourceSide never changes). */
  function applyMove(left, right, sourceSide, k) {
    if (sourceSide === 'left') return { left: left - k, right: right + k, sourceSide: 'left' };
    return { left: left + k, right: right - k, sourceSide: 'right' };
  }

  /* The offered moves for a non-terminal state, without choosing
   * TOP. Kept separate from selectMoves so optimalCompletionLength
   * can use it without recursing through TOP selection. Returns
   * { offered, finishOnly }; offered entries are
   * { k, kind, next: { left, right, sourceSide }, score }, sorted
   * ascending by k, and finishOnly is true exactly when a FINISH
   * move is offered.
   *
   * Selection (see the header): deduplicate legal candidates by
   * amount, keeping each amount's best tier and most specific
   * label; reserve one representative per tier 1-5 (smallest
   * quantity first); fill any remaining slots from the other legal
   * candidates in tier order, smallest first — optional five/fifty
   * landmarks are tier 6 and only ever fill. */
  function computeOffered(left, right, sourceSide, maxChoices) {
    var source = sourceValue(left, right, sourceSide);
    var dest = destValue(left, right, sourceSide);
    var raw = candidateKinds(source, dest);
    var byK = {};
    var candidates = [];
    for (var j = 0; j < raw.length; j++) {
      var c = raw[j];
      if (c.k < 1 || c.k > source) continue;
      /* Either pile skipping its mandatory boundary blocks the
       * move: MAKETEN can land the destination on its ten while
       * the source skips its own (11+11 moving 9 takes the source
       * 11 -> 2, through 10), and a tens move can form the
       * destination's hundred while skipping the source's. */
      if (moveCrossesBoundary(c.k, dest, dest + c.k, source, source - c.k)) continue;
      var existing = byK[c.k];
      if (!existing) {
        existing = byK[c.k] = { k: c.k, kind: c.kind, priority: c.priority };
        candidates.push(existing);
      } else {
        if (c.priority < existing.priority) existing.priority = c.priority;
        if (KIND_RANK[c.kind] < KIND_RANK[existing.kind]) existing.kind = c.kind;
      }
    }
    /* The safe step of 1 is always a legal candidate (a move of 1
     * skips no boundary), so the offer is never empty here. */
    var selected = [];
    var chosen = {};
    function take(move) {
      if (!move || chosen[move.k] || selected.length >= maxChoices) return;
      chosen[move.k] = true;
      selected.push(move);
    }
    var tiers = [1, 2, 3, 4, 5];
    for (var t = 0; t < tiers.length; t++) {
      var best = null;
      for (var u = 0; u < candidates.length; u++) {
        if (candidates[u].priority !== tiers[t] || chosen[candidates[u].k]) continue;
        if (!best || candidates[u].k < best.k) best = candidates[u];
      }
      take(best);
    }
    var fill = candidates.slice().sort(function (a, b) {
      return a.priority - b.priority || a.k - b.k;
    });
    for (var f = 0; f < fill.length; f++) take(fill[f]);
    var offered = selected.map(function (move) {
      var n = applyMove(left, right, sourceSide, move.k);
      return { k: move.k, kind: move.kind, next: n, score: landmarkScore(n.left, n.right) };
    });
    offered.sort(function (a, b) { return a.k - b.k; });
    return {
      offered: offered,
      finishOnly: offered.some(function (m) { return m.kind === 'FINISH'; })
    };
  }

  /* Minimum number of offered moves from this state to terminal, via
   * memoized search over offered sets. Every move strictly reduces the
   * source, so the search terminates; the state space per problem is
   * one chain per sum value, so the memo stays small. The memo is a
   * cache only — results are deterministic and do not depend on call
   * order. */
  var optimalMemo = {};
  function optimalLength(left, right, sourceSide, maxChoices) {
    var source = sourceValue(left, right, sourceSide);
    if (source === 0) return 0;
    var key = maxChoices * 1000000 + left * 1000 + right;
    if (optimalMemo[key] !== undefined) return optimalMemo[key];
    var offered = computeOffered(left, right, sourceSide, maxChoices).offered;
    var best = Infinity;
    for (var j = 0; j < offered.length; j++) {
      var total = 1 + optimalLength(offered[j].next.left, offered[j].next.right, offered[j].next.sourceSide, maxChoices);
      if (total < best) best = total;
    }
    optimalMemo[key] = best;
    return best;
  }

  function optimalCompletionLength(state, config) {
    var resolved = resolveState(state);
    return optimalLength(resolved.left, resolved.right, resolved.sourceSide, normalizeMaxChoices(config));
  }

  /* TOP: among the offered moves, the one minimizing
   * 1 + optimalCompletionLength(next); ties by kind priority, then
   * smaller k. */
  function chooseTop(offered, maxChoices) {
    var top = null;
    var topTotal = Infinity;
    for (var j = 0; j < offered.length; j++) {
      var move = offered[j];
      var total = 1 + optimalLength(move.next.left, move.next.right, move.next.sourceSide, maxChoices);
      if (top === null || total < topTotal ||
          (total === topTotal && KIND_RANK[move.kind] < KIND_RANK[top.kind]) ||
          (total === topTotal && KIND_RANK[move.kind] === KIND_RANK[top.kind] && move.k < top.k)) {
        top = move;
        topTotal = total;
      }
    }
    return top;
  }

  function selectMoves(state, config) {
    var resolved = resolveState(state);
    var left = resolved.left;
    var right = resolved.right;
    var sourceSide = resolved.sourceSide;
    var maxChoices = normalizeMaxChoices(config);
    if (resolved.source === 0) {
      return { offered: [], top: null, terminal: true, finishOnly: false };
    }
    var result = computeOffered(left, right, sourceSide, maxChoices);
    return {
      offered: result.offered,
      top: chooseTop(result.offered, maxChoices),
      terminal: false,
      finishOnly: result.finishOnly
    };
  }

  function topMove(state, config) {
    return selectMoves(state, config).top;
  }

  /* Level gating lives here so the UI just calls it: strategic mode
   * on every known level (Easy included — the default level is
   * Medium and there is no level UI, so Easy must offer choices
   * too). There is NO
   * close-number gate for addition (see the header): transfer is the
   * addition strategy on every problem shape, so no problem is gated
   * out of strategic mode on its numbers. No child name is hardcoded
   * anywhere. */
  function isStrategicEligible(a, b, level) {
    if (level !== 'easy' && level !== 'medium' && level !== 'big') return false;
    if (!isWhole(a) || !isWhole(b) || a < 0 || b < 0) return false;
    if (a > MAX_OPERAND || b > MAX_OPERAND) return false;
    return true;
  }

  return {
    selectMoves: selectMoves,
    topMove: topMove,
    optimalCompletionLength: optimalCompletionLength,
    isStrategicEligible: isStrategicEligible,
    landmarkScore: landmarkScore
  };
});
