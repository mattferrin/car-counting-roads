/* Strategic Arithmetic — strategy-selection policy (subtraction only).
 *
 * Pure deterministic move selection for the Cancellation (Subtraction)
 * Quest. No DOM, no audio, no rendering here. Given a subtraction state
 * { left: L, right: R } (L >= R >= 0, L <= 999), selectMoves() offers
 * only the moves whose resulting state ties for the most round landings
 * (multiples of 10 worth 2 per side, multiples of 5 worth 1 per side;
 * 0 counts as a multiple of 10), drawn from a fixed table of kinds
 * (landmark rounding, place-value components, halving, plain unit
 * groups). The invariant L - R never changes, so when R reaches 0 the
 * left side IS the answer.
 *
 * Offer range is 1-4 choices (cap 4): offer every top-tier candidate,
 * deduplicated by amount keeping the higher-priority kind, capped at
 * maxChoices (default 4) keeping the highest-priority kinds first,
 * then sorted ascending by amount for display.
 *
 * TOP (demo / auto-play move, DECISION.md Fix A, superseding DESIGN.md
 * RULE TOP): among the offered moves, the one minimizing
 * 1 + optimalCompletionLength(nextState); ties broken by kind priority,
 * then smaller k. Fewest-clicks is NOT the objective for offer
 * generation — it only chooses which offered move the demo plays — and
 * the FINISH gate still forbids finishing early to save clicks.
 *
 * FINISH applies iff R <= 5, or L == 2 * R (doubles). When it applies
 * the offer is FINISH alone. A kind whose k equals the whole remainder
 * is finishing in disguise and is never offered outside FINISH.
 *
 * Close numbers (DECISION.md Fix B, B2 for this prototype): compensation
 * (add k to both sides to reach a round number) and counting up would
 * beat subtract-only moves outright on close numbers — e.g. 91 - 89 is
 * counting up 2, and 32 - 27 is 2 moves by compensation (+3 both sides,
 * then -30) against 3 subtract-only — but both are deliberately out of
 * scope for this prototype: the cancellation game has one verb,
 * removing, and adding to both sides is a different game, taught later.
 * So isCloseNumberProblem() gates such problems out of strategic mode
 * and they stay on the one-unit guided path. The gate is
 * difference <= 3 AND subtrahend >= 20 (see isCloseNumberProblem for
 * why the threshold is 3, not the literal 5 in the DECISION.md example:
 * <= 5 would have gated out the flagship 32 - 27, diff 5).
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

  /* Kind priority order (DESIGN.md §2.1). Index is the tie-break rank:
   * lower wins. FINISH is listed first but is handled separately —
   * when it applies it is offered alone. */
  var KIND_PRIORITY = ['FINISH', 'L10', 'R10', 'HUND', 'TENS', 'L5', 'R5', 'HALF', 'UNIT10', 'UNIT5', 'UNIT1'];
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

  /* Landmark score of a resulting state (DESIGN.md §3.1): per side, 2 if
   * a multiple of 10 (0 counts), else 1 if a multiple of 5, else 0. */
  function sideScore(n) {
    if (n % 10 === 0) return 2;
    if (n % 5 === 0) return 1;
    return 0;
  }

  function landmarkScore(left, right) {
    return sideScore(left) + sideScore(right);
  }

  /* The amount each non-FINISH kind proposes at this state, or null when
   * the kind yields nothing here. Returned in priority order. A kind
   * yields nothing when its k is 0, or when k >= R: k == R outside
   * FINISH is finishing in disguise and is never offered. */
  function candidateKinds(left, right) {
    var raw = [
      { kind: 'L10', k: left % 10 },
      { kind: 'R10', k: right % 10 },
      { kind: 'HUND', k: 100 * Math.floor(right / 100) },
      { kind: 'TENS', k: 10 * Math.floor(right / 10) },
      { kind: 'L5', k: left % 5 },
      { kind: 'R5', k: right % 5 },
      { kind: 'HALF', k: (right % 2 === 0) ? right / 2 : 0 },
      { kind: 'UNIT10', k: 10 },
      { kind: 'UNIT5', k: 5 },
      { kind: 'UNIT1', k: 1 }
    ];
    var out = [];
    for (var j = 0; j < raw.length; j++) {
      if (raw[j].k >= 1 && raw[j].k < right) out.push(raw[j]);
    }
    return out;
  }

  function finishApplies(left, right) {
    return right <= 5 || left === 2 * right;
  }

  /* The offered moves for a non-terminal state, without choosing TOP.
   * Kept separate from selectMoves so optimalCompletionLength can use
   * it without recursing through TOP selection. Returns
   * { offered, finishOnly }. Offered entries are
   * { k, kind, next: { left, right }, score }, sorted ascending by k. */
  function computeOffered(left, right, maxChoices) {
    if (finishApplies(left, right)) {
      var next = { left: left - right, right: 0 };
      return {
        offered: [{ k: right, kind: 'FINISH', next: next, score: landmarkScore(next.left, next.right) }],
        finishOnly: true
      };
    }
    var candidates = candidateKinds(left, right);
    var scored = [];
    for (var j = 0; j < candidates.length; j++) {
      var c = candidates[j];
      var n = { left: left - c.k, right: right - c.k };
      scored.push({ k: c.k, kind: c.kind, next: n, score: landmarkScore(n.left, n.right) });
    }
    /* UNIT1 is always valid when FINISH does not apply (then R > 5, so
     * 1 < R), so the candidate list is never empty here. */
    var best = -1;
    for (var m = 0; m < scored.length; m++) if (scored[m].score > best) best = scored[m].score;
    /* Top tier only, deduplicated by k keeping the higher-priority kind
     * (candidates are already in priority order, so first wins), capped
     * at maxChoices keeping the highest-priority kinds first. */
    var seen = {};
    var topTier = [];
    for (var t = 0; t < scored.length; t++) {
      if (scored[t].score !== best) continue;
      if (seen[scored[t].k]) continue;
      seen[scored[t].k] = true;
      topTier.push(scored[t]);
      if (topTier.length >= maxChoices) break;
    }
    topTier.sort(function (a, b) { return a.k - b.k; });
    return { offered: topTier, finishOnly: false };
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
   * good subtract-only landmarks (32 - 27 offers 2 and 7). The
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
   * only on Medium/Big levels, and never on close-number problems.
   * Easy is never strategic. No child name is hardcoded anywhere. */
  function isStrategicEligible(a, b, level) {
    if (level !== 'medium' && level !== 'big') return false;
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
