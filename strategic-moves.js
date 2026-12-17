/* Strategic Arithmetic — flexible hierarchical movement (subtraction only).
 *
 * Pure deterministic move selection for the Cancellation (Subtraction)
 * Quest. No DOM, no audio, no rendering here. Given a subtraction
 * state { left: L, right: R } (L >= R >= 0, L <= 999), a move
 * cancels k from both sides. The invariant L - R never changes, so
 * when R reaches 0 the left side IS the answer.
 *
 * FLEXIBLE HIERARCHICAL MOVEMENT: half-group landmarks are optional,
 * full-group boundaries require stopping. The scale is set by k:
 *   - ones-based (k % 10 !== 0): no multiple of 10 may lie strictly
 *     between either side's start and landing values. Crossing a
 *     five is allowed (40-19 may move 9, visibly opening the left
 *     ten as the right lands on 10); landing on or departing from
 *     a ten is legal.
 *   - tens-based (k % 10 === 0, k % 100 !== 0): evaluated at the
 *     tens-component scale, floor(value / 10), preserving the ones
 *     digit: no multiple of 10 tens (a hundred) may lie strictly
 *     between either side's tens components. Crossing fifty is
 *     allowed; skipping the hundred is not. Landing on or departing
 *     from the hundred boundary is legal.
 *   - hundreds-based (k % 100 === 0): whole-hundred operations are
 *     exempt; a hundred travels as one unit and is not decomposed
 *     merely because it traverses lower-place boundaries. The
 *     existing whole-hundreds component (HUND, all the right side's
 *     hundreds at once) is preserved on exactly those terms.
 * Both operands are evaluated independently: a move that lands the
 * left exactly on its boundary can still skip the right's (12-11
 * moving 2 takes the right 11 -> 9, through 10), and either side
 * crossing blocks the move. Explicit group formation, decomposition
 * and object identity are the quest's rendering concern; this policy
 * only decides which amounts may be offered.
 *
 * CANDIDATES are generated from reachable landmarks on either
 * operand, never from dedicated half, near-half, third or
 * arbitrary-quantity strategies:
 *   - ones reaching a ten: L10 / R10 (each side down to its
 *     previous ten);
 *   - one intact ten (UNIT10), when the right side holds one;
 *   - the whole hundreds component (HUND), when present;
 *   - tens reaching a hundred: LHUND / RHUND (each side's tens
 *     down to the previous hundred, ones preserved — 32-27 moving
 *     20 lands the right on 7, its tens run out at the hundred
 *     boundary, while 7 is prohibited for skipping 30);
 *   - the legal finishing movement (FINISH, the whole right side),
 *     whenever it skips no mandatory boundary — finishing is a
 *     choice among the others, not a gate that suppresses them
 *     (20-8 offers 1, 3, 5, 8);
 *   - optional five/fifty landmarks: L5 / R5 (nearest five below
 *     each side, including departing a five) and LTEN / RTEN
 *     (nearest fifty at the tens scale; when that landing is
 *     itself a hundred it is the LHUND / RHUND amount).
 * A candidate amount equal to the whole right side is the finishing
 * movement and is labelled FINISH whichever landmark generated it.
 *
 * CHOICE POLICY: at most four visible buttons, deduplicated by
 * amount, displayed ascending. Selection first reserves one
 * representative per priority tier, smallest quantity winning ties:
 *   1. one;  2. ones movement reaching a ten;  3. one intact ten;
 *   then the whole hundreds component, so a newly legal
 *   fifty-crossing boundary move cannot displace it;
 *   4. tens movement reaching a hundred;  5. legal finishing
 *   movement. Remaining slots then fill from the other legal
 *   candidates in the same priority order (further ten/hundred
 *   landmarks on the other operand, then optional five/fifty
 *   landmarks, smallest first). `finishOnly` means a FINISH move
 * is among the offers; it no longer means FINISH plus 1 only.
 *
 * TOP (demo / auto-play move): among the offered moves only, the
 * one minimizing 1 + optimalCompletionLength(nextState); ties by
 * kind priority, then smaller k. Fewest-clicks chooses only which
 * offered move the demo plays, never which moves are offered.
 * The `score` field (landmarkScore: multiples of 10 worth 2 per
 * side, multiples of 5 worth 1, 0 counting as a multiple of 10)
 * is retained as a descriptive landing score; it no longer drives
 * selection.
 *
 * Close numbers stay gated out of strategic mode by
 * isCloseNumberProblem (difference <= 3 with subtrahend >= 20):
 * compensation / counting up is a different verb the game does not
 * teach, so those problems stay on the guided path. Guided paths,
 * eligibility gates, Power of Ten exercises, narration, grouping
 * visuals, history, accessibility and rewards live outside this
 * module and are untouched by the policy.
 *
 * NOTE ON DUPLICATION: the boundary checks, landmark amounts and
 * optimal-length/TOP machinery are near-duplicates of
 * addition-moves.js. That is deliberate: the transition functions
 * differ (subtraction cancels from both sides; addition transfers
 * from a source side that varies per problem) and a shared helper
 * would impose a load-order dependency on both quest pages. Each
 * policy module stays a single self-contained drop-in file.
 *
 * Works in browsers and in Node (for tests):
 *   <script src="strategic-moves.js">  -> window.StrategicMoves
 *   (note: the closing tag is deliberately not written here — that literal
 *   text inside a comment would end an inlined script block early in HTML)
 *   const S = require('./strategic-moves.js');
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StrategicMoves = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Kind label precedence and TOP tie-break rank: lower wins. When
   * several landmarks generate the same amount, the label is the
   * most specific reading of that amount (FINISH for the whole
   * right side, then ten/hundred landings, the whole hundreds
   * component, the intact ten, then optional landmarks); the
   * amount's selection priority is the best tier that generated
   * it, tracked separately per candidate. */
  var KIND_PRIORITY = ['FINISH', 'L10', 'R10', 'HUND', 'LHUND', 'RHUND', 'UNIT10', 'LTEN', 'RTEN', 'L5', 'R5', 'UNIT1'];
  var KIND_RANK = {};
  for (var i = 0; i < KIND_PRIORITY.length; i++) KIND_RANK[KIND_PRIORITY[i]] = i;

  var DEFAULT_MAX_CHOICES = 4;
  var MAX_STATE = 999;

  function isWhole(n) { return typeof n === 'number' && Number.isFinite(n) && Math.floor(n) === n; }

  function validateState(state) {
    if (!state || typeof state !== 'object') throw new Error('selectMoves needs a state { left, right }.');
    if (!isWhole(state.left) || !isWhole(state.right)) throw new Error('Both sides must be whole numbers.');
    if (state.left < 0 || state.right < 0) throw new Error('Sides must not be negative.');
    if (state.right > state.left) throw new Error('The right side must not be bigger than the left.');
    if (state.left > MAX_STATE) throw new Error('Numbers above 999 are not supported.');
  }

  /* maxChoices is clamped to 1..4; anything missing or unusable means 4. */
  function normalizeMaxChoices(config) {
    if (!config || typeof config.maxChoices !== 'number' || !Number.isFinite(config.maxChoices)) return DEFAULT_MAX_CHOICES;
    var n = Math.floor(config.maxChoices);
    if (n < 1) return 1;
    if (n > DEFAULT_MAX_CHOICES) return DEFAULT_MAX_CHOICES;
    return n;
  }

  /* Landmark score of a resulting state: per side, 2 if a multiple
   * of 10 (0 counts), else 1 if a multiple of 5, else 0. Descriptive
   * only: selection follows the choice-policy tiers, not this score. */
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

  /* Amount landing value on its previous five strictly below it
   * (20 -> 15 is 5; a value under 5 lands on 0 by its whole self). */
  function fiveDown(value) {
    return value % 5 === 0 ? 5 : value % 5;
  }

  /* Amount landing floor(value / 10) on its previous multiple of 5
   * strictly below it — the nearest fifty-or-hundred landmark at
   * the tens scale, ones preserved (87 -> 57 is 30, 37 -> 7 is 30,
   * the tens running out). 0 when there are no tens to give. */
  function tensLandmarkDown(value) {
    var t = Math.floor(value / 10);
    if (t === 0) return 0;
    var prev = (t % 5 === 0) ? t - 5 : Math.floor(t / 5) * 5;
    return (t - prev) * 10;
  }

  /* Amount landing floor(value / 10) on its previous multiple of 10
   * strictly below it — the previous hundred, ones preserved
   * (87 -> 7 is 80, crossing fifty; 845 -> 805 is 40; 100 -> 0 is
   * 100). 0 when the value holds no tens. */
  function hundredDown(value) {
    var t = Math.floor(value / 10);
    if (t === 0) return 0;
    return ((t - 1) % 10 + 1) * 10;
  }

  /* Every landmark candidate at this state, with its choice-policy
   * tier (see the header; the whole hundreds component sits between
   * the intact ten and the tens-to-hundred tier). Amounts are
   * filtered by the caller: 1 <= k <= right and no mandatory
   * boundary skipped on either side. LTEN / RTEN carry tier 4 when
   * their nearest tens landmark is itself a hundred and tier 6
   * when it is a fifty. */
  function candidateKinds(left, right) {
    var lTen = tensLandmarkDown(left);
    var rTen = tensLandmarkDown(right);
    return [
      { kind: 'UNIT1', k: 1, priority: 1 },
      { kind: 'L10', k: left % 10, priority: 2 },
      { kind: 'R10', k: right % 10, priority: 2 },
      { kind: 'UNIT10', k: 10, priority: 3 },
      { kind: 'HUND', k: 100 * Math.floor(right / 100), priority: 3.5 },
      { kind: 'LHUND', k: hundredDown(left), priority: 4 },
      { kind: 'RHUND', k: hundredDown(right), priority: 4 },
      { kind: 'FINISH', k: right, priority: 5 },
      { kind: 'LTEN', k: lTen, priority: lTen && Math.floor((left - lTen) / 10) % 10 === 0 ? 4 : 6 },
      { kind: 'RTEN', k: rTen, priority: rTen && Math.floor((right - rTen) / 10) % 10 === 0 ? 4 : 6 },
      { kind: 'L5', k: fiveDown(left), priority: 6 },
      { kind: 'R5', k: fiveDown(right), priority: 6 }
    ];
  }

  /* The offered moves for a non-terminal state, without choosing
   * TOP. Kept separate from selectMoves so optimalCompletionLength
   * can use it without recursing through TOP selection. Returns
   * { offered, finishOnly }; offered entries are
   * { k, kind, next: { left, right }, score }, sorted ascending by
   * k, and finishOnly is true exactly when a FINISH move is offered.
   *
   * Selection (see the header): deduplicate legal candidates by
   * amount, keeping each amount's best tier and most specific
   * label; reserve one representative per tier 1, 2, 3, the whole
   * hundreds component, 4 and 5 (smallest quantity first); fill any
   * remaining slots from the other legal candidates in tier order,
   * smallest first — optional five/fifty landmarks are tier 6 and
   * only ever fill. */
  function computeOffered(left, right, maxChoices) {
    var raw = candidateKinds(left, right);
    var byK = {};
    var candidates = [];
    for (var j = 0; j < raw.length; j++) {
      var c = raw[j];
      if (c.k < 1 || c.k > right) continue;
      /* Either side skipping its mandatory boundary blocks the
       * move: L10 can land the left on its ten while the right
       * skips its own (12-11 moving 2), and a tens move can land
       * one side on its hundred while skipping the other's. */
      if (moveCrossesBoundary(c.k, left, left - c.k, right, right - c.k)) continue;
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
    var tiers = [1, 2, 3, 3.5, 4, 5];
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
      var n = { left: left - move.k, right: right - move.k };
      return { k: move.k, kind: move.kind, next: n, score: landmarkScore(n.left, n.right) };
    });
    offered.sort(function (a, b) { return a.k - b.k; });
    return {
      offered: offered,
      finishOnly: offered.some(function (m) { return m.kind === 'FINISH'; })
    };
  }

  /* Minimum number of offered moves from this state to terminal, via
   * memoized search over offered sets. Every move strictly reduces R,
   * so the search terminates; the state space per problem is one chain
   * per difference value, so the memo stays small. The memo is a cache
   * only — results are deterministic and do not depend on call order. */
  var optimalMemo = {};
  function optimalLength(left, right, maxChoices) {
    if (right === 0) return 0;
    var key = maxChoices * 1000000 + left * 1000 + right;
    if (optimalMemo[key] !== undefined) return optimalMemo[key];
    var offered = computeOffered(left, right, maxChoices).offered;
    var best = Infinity;
    for (var j = 0; j < offered.length; j++) {
      var total = 1 + optimalLength(offered[j].next.left, offered[j].next.right, maxChoices);
      if (total < best) best = total;
    }
    optimalMemo[key] = best;
    return best;
  }

  function optimalCompletionLength(state, config) {
    validateState(state);
    return optimalLength(state.left, state.right, normalizeMaxChoices(config));
  }

  /* TOP: among the offered moves, the one minimizing
   * 1 + optimalCompletionLength(next); ties by kind priority, then
   * smaller k. */
  function chooseTop(offered, maxChoices) {
    var top = null;
    var topTotal = Infinity;
    for (var j = 0; j < offered.length; j++) {
      var move = offered[j];
      var total = 1 + optimalLength(move.next.left, move.next.right, maxChoices);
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
    validateState(state);
    var left = state.left;
    var right = state.right;
    var maxChoices = normalizeMaxChoices(config);
    if (right === 0) {
      return { offered: [], top: null, terminal: true, finishOnly: false };
    }
    var result = computeOffered(left, right, maxChoices);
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

  /* Close-number gate (DECISION.md Fix B, B2): true when the problem
   * must stay on the one-unit guided path because compensation /
   * counting up — not subtract-only landmark moves — is the natural
   * strategy here. Compensation would beat subtract-only outright on
   * these problems (91 - 89 is counting up 2; 32 - 27 is 2 moves by
   * compensation against 3 subtract-only) and is deliberately out of
   * scope for this prototype, so the problem is excluded from
   * strategic mode rather than taught badly.
   *
   * Threshold, a deliberate deviation from the literal example in
   * DECISION.md §2.3 B2 ("difference <= 5 with operands >= 20"): that
   * example would have gated out the flagship 32 - 27 (difference 5),
   * which DECISION.md treats as strategic throughout. The threshold
   * here is difference <= 3 with subtrahend >= 20: difference <= 3 is
   * where counting up is unambiguously the taught strategy and
   * subtract-only demo paths run long, while difference 4-5 still has
   * good subtract-only landmarks (32 - 27 offers 2, 10 and 20 —
   * the boundary rule removes 7, which would skip past 30). The
   * subtrahend floor keeps small problems strategic: 9 - 6 (diff 3)
   * finishes in one move via FINISH anyway, and 20 - 17 (diff 3,
   * subtrahend 17) stays strategic. Difference 0 (equal operands,
   * e.g. 40 - 40) is not a counting-up problem — the answer is 0 by
   * inspection — so it is not gated either. */
  function isCloseNumberProblem(a, b) {
    if (!isWhole(a) || !isWhole(b) || b < 0 || b > a) return false;
    var diff = a - b;
    return diff >= 1 && diff <= 3 && b >= 20;
  }

  /* Level gating lives here so the UI just calls it: strategic mode
   * on every known level (Easy included — the default level is
   * Medium and there is no level UI, so Easy must offer choices
   * too), and never on close-number problems.
   * No child name is hardcoded anywhere. */
  function isStrategicEligible(a, b, level) {
    if (level !== 'easy' && level !== 'medium' && level !== 'big') return false;
    return !isCloseNumberProblem(a, b);
  }

  return {
    selectMoves: selectMoves,
    topMove: topMove,
    optimalCompletionLength: optimalCompletionLength,
    isCloseNumberProblem: isCloseNumberProblem,
    isStrategicEligible: isStrategicEligible,
    landmarkScore: landmarkScore
  };
});
