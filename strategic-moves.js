/* Strategic Arithmetic — strategy-selection policy (subtraction only).
 *
 * Pure deterministic move selection for the Cancellation (Subtraction)
 * Quest. No DOM, no audio, no rendering here. Given a subtraction state
 * { left: L, right: R } (L >= R >= 0, L <= 999), selectMoves() offers
 * every move that is a NAMED STRATEGY (PHASE4-OFFER-RULE.md rule V5,
 * superseding DESIGN.md §3.2 top-tier-only): a round landing (the
 * resulting state scores >= 1 on the DESIGN.md §3.1 landmark score:
 * multiples of 10 worth 2 per side, multiples of 5 worth 1 per side;
 * 0 counts as a multiple of 10), a whole place-value component
 * (TENS / HUND, whatever it scores — this is what brings TENS 20 on
 * 32-27 into the set despite scoring 0), or the safe step of 1, which
 * is ALWAYS offered whenever a move of 1 is valid (Matt, Dec 5:
 * "moving 1 should ALWAYS be an option", players are 4 and 6). The
 * invariant L - R never changes, so when R reaches 0 the left side IS
 * the answer.
 *
 * Offer range is 1-4 choices (cap 4): the kept moves are deduplicated
 * by amount keeping the higher-priority kind, capped at maxChoices
 * (default 4) keeping the highest-priority kinds first — except 1,
 * which takes the last slot and is NEVER the move cut by the cap —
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
 * the offer is FINISH PLUS 1 (V5, overriding the Addition Map's
 * FINISH-alone recommendation and DESIGN.md R5): a remainder <= 5 with
 * only "take it all" leaves a 4-year-old no safe step, and the child
 * who takes 1 just counts down one object and FINISH reappears at the
 * next state, so nothing is lost. The two coincide only when R == 1,
 * where the offer is the single move {1}. TOP still plays FINISH, so
 * demos are unchanged. `finishOnly` in the return value means "FINISH
 * applies at this state" (the offer is FINISH plus 1 when R > 1), NOT
 * "FINISH is the only offer" — the old V0 meaning changed with V5.
 * A kind whose k equals the whole remainder is finishing in disguise
 * and is never offered outside FINISH.
 *
 * P0 HIERARCHICAL BRIDGING RULE: a grouped move must not skip past
 * the boundary at its own place-value scale, on EITHER side. The
 * scale is set by the move's amount k, not by its kind label:
 *   - ones-based (k % 10 !== 0): no multiple of 5 or 10 may lie
 *     strictly between a side's start and landing values. Five is
 *     now an enforced boundary, not just a scored landmark: 17-4
 *     cannot finish with -4 (the left 17 -> 13 passes 15).
 *   - tens-based (k % 10 === 0, k % 100 !== 0): no multiple of 50 or
 *     100 may lie strictly between the sides' values — evaluated at
 *     the tens-component scale, floor(value / 10) against multiples
 *     of 5 and 10, with the ones digit preserved. 110-40 cannot open
 *     with -20 (110 -> 90 skips 100); 160-80 cannot finish with -80
 *     (160 -> 80 skips 150 and 100, and 80 -> 0 skips 50). Landing
 *     exactly on a boundary is legal (94 -> 104 is a legal one-ten
 *     transition in addition; 104 -> 94 is the same move in
 *     subtraction), and departing from one is legal. One unit at the
 *     active place must remain legal: a single ten (or a single one)
 *     can never skip a boundary.
 *   - hundreds-based (k % 100 === 0): whole-hundred operations are
 *     exempt; a hundred travels as one unit and is not decomposed
 *     merely because it traverses lower-place boundaries.
 * A boundary strictly between the starting and ending component
 * values blocks the grouped move. The rule applies to BOTH sides: a
 * move removes the same k from the left and the right, and both piles
 * are counted down together, so a move that lands the left exactly
 * on its boundary (L10) can still blow through the right's — e.g.
 * 12-11 offering 2 takes the right from 11 through 10 to 9. Either
 * side crossing blocks the move. The rule applies to FINISH too:
 * when FINISH's k would cross a boundary on either side, FINISH is
 * not offered at that state — the boundary move (L10 or R10) plus 1
 * remain offered, and FINISH reappears once a side lands on the
 * boundary. Guided mode already bridges correctly (whole tens, then
 * ones one at a time, on both sides); this rule stops strategic
 * mode's grouped offers from bypassing the boundary the guided path
 * teaches.
 *
 * P1 BOUNDARY-REACHING MOVES: the candidate table also generates
 * the nearest tens-boundary move on each side — LTEN lands the
 * left's tens component on its previous multiple of 5 or 10, RTEN
 * the right's — so the legal step that reaches a fifty or hundred
 * is offered, not merely the moves that happen to survive
 * filtering. A farther boundary is never generated: any tens move
 * reaching it would pass the nearer one and be blocked. LTEN / RTEN
 * are whole place-value components, so they are kept whatever they
 * score, and they rank above the five landmarks (L5 / R5) so the
 * four-choice cap cannot cut a boundary-reaching move in favour of
 * a midpoint one.
 *
 * Score-0 UNIT/HALF moves stay EXCLUDED (except 1, the safe step, and
 * FINISH): every offered move is explainable in one clause from the
 * kind table ("round it down to a ten", "take all the tens", "take
 * one"). TENS/HUND/LTEN/RTEN are the only score-0 kinds admitted, and only
 * because they are whole place-value components, never arbitrary
 * groups.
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
 * NOTE ON DUPLICATION: the score function (sideScore/landmarkScore),
 * normalizeMaxChoices, and the optimal-length/TOP machinery below are
 * near-duplicates of the same machinery in addition-moves.js. That is
 * deliberate, not an oversight: the shared surface is ~40 lines, the
 * two modules' transition functions differ (subtraction cancels k from
 * both sides; addition transfers k from a source side that varies per
 * problem), and a shared helper module would impose a load-order
 * dependency on both quest HTML files for a saving that small. Each
 * policy module stays a single self-contained drop-in file. If a third
 * operation ever needs the same machinery, extract it then.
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
  var KIND_PRIORITY = ['FINISH', 'L10', 'R10', 'HUND', 'TENS', 'LTEN', 'RTEN', 'L5', 'R5', 'HALF', 'UNIT10', 'UNIT5', 'UNIT1'];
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

  /* Hierarchical boundary policy (see the header). True iff some
   * multiple of 5 lies strictly between from and to — the move passes
   * THROUGH a five or ten boundary. Landing exactly ON a boundary is
   * allowed (the boundary is the end, not strictly between), and
   * moving 1 away from a boundary is allowed (no multiple lies
   * strictly between two adjacent numbers). Either direction.
   * Multiples of 10 are multiples of 5, so this one check covers
   * both five and ten at the ones scale. */
  function crossesFiveBoundary(from, to) {
    if (from === to) return false;
    var lo = Math.min(from, to), hi = Math.max(from, to);
    return Math.floor((hi - 1) / 5) > Math.floor(lo / 5);
  }

  /* The same check at the tens-component scale: true iff the move
   * passes THROUGH a multiple of 50 or 100 — floor(value / 10)
   * passes a multiple of 5 or 10 strictly between the endpoints.
   * The ones digit is preserved by construction (tens moves are
   * multiples of 10), so only the tens component is evaluated. */
  function crossesTensScaleBoundary(from, to) {
    return crossesFiveBoundary(Math.floor(from / 10), Math.floor(to / 10));
  }

  /* Whether a grouped move of k, taking one pile fromA -> toA and the
   * other fromB -> toB, skips a prohibited boundary at its own scale:
   * ones-based moves are checked at the ones scale (fives and tens),
   * tens-based moves at the tens-component scale (fifties and
   * hundreds), and whole-hundred moves are exempt. A single unit at
   * the active place (k 1, 10 or 100) can never satisfy either check,
   * so it always stays legal. */
  function moveCrossesBoundary(k, fromA, toA, fromB, toB) {
    if (k % 100 === 0) return false;
    if (k % 10 === 0) return crossesTensScaleBoundary(fromA, toA) || crossesTensScaleBoundary(fromB, toB);
    return crossesFiveBoundary(fromA, toA) || crossesFiveBoundary(fromB, toB);
  }

  /* Amount that lands floor(value / 10) exactly on its previous
   * multiple of 5 (0 counts: the tens run out), preserving the ones
   * digit — 87 -> 57 is 30, 37 -> 7 is 30. 0 when the value has no
   * tens to give up; otherwise 10..50. */
  function tensBoundaryDown(value) {
    var t = Math.floor(value / 10);
    if (t === 0) return 0;
    var prev = (t % 5 === 0) ? t - 5 : Math.floor(t / 5) * 5;
    return (t - prev) * 10;
  }

  /* The amount each non-FINISH kind proposes at this state, or null when
   * the kind yields nothing here. Returned in priority order. A kind
   * yields nothing when its k is 0, or when k >= R: k == R outside
   * FINISH is finishing in disguise and is never offered. LTEN / RTEN
   * land the left's / right's tens component on its previous fifty or
   * hundred at the tens scale. */
  function candidateKinds(left, right) {
    var raw = [
      { kind: 'L10', k: left % 10 },
      { kind: 'R10', k: right % 10 },
      { kind: 'HUND', k: 100 * Math.floor(right / 100) },
      { kind: 'TENS', k: 10 * Math.floor(right / 10) },
      { kind: 'LTEN', k: tensBoundaryDown(left) },
      { kind: 'RTEN', k: tensBoundaryDown(right) },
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
   * { k, kind, next: { left, right }, score }, sorted ascending by k.
   *
   * V5 keep-rule (PHASE4-OFFER-RULE.md §1): keep a candidate iff its
   * resulting state scores >= 1 (a round landing) OR its kind is a
   * whole place-value component (TENS/HUND/LTEN/RTEN, whatever it
   * scores). Deduplicate by k keeping the higher-priority kind's label
   * (candidates are in priority order, so first wins). If no kept move
   * has k == 1, append { k: 1, kind: UNIT1 } — the safe step, always
   * present. Then cap at maxChoices by removing the lowest-priority
   * move with k != 1: 1 takes the last slot and is never cut. (With
   * maxChoices 1 the single slot is 1's — the degenerate case the UI
   * never uses, since it always passes 4.) On top of the keep-rule,
   * the hierarchical bridging rule removes any candidate (and a
   * bridging-blocked FINISH, which falls through to here) that would
   * skip past a boundary at its own scale — see moveCrossesBoundary. */
  function computeOffered(left, right, maxChoices) {
    /* Bridging rule: a FINISH that would skip past a boundary at its
     * own scale on EITHER side is not offered at this state — fall
     * through to the ordinary offers (the boundary move plus 1);
     * FINISH reappears once a side lands on the boundary. A
     * whole-hundred FINISH (k % 100 === 0, e.g. doubles 200-100) is
     * exempt, and a single-unit FINISH can never cross. */
    var finishBlocked = finishApplies(left, right) &&
      moveCrossesBoundary(right, left, left - right, right, 0);
    if (finishApplies(left, right) && !finishBlocked) {
      /* FINISH PLUS 1 (V5): FINISH alone only when R == 1, where the
       * two coincide. TOP still plays FINISH, so demos are unchanged. */
      var finishNext = { left: left - right, right: 0 };
      var finishOffered = [{ k: right, kind: 'FINISH', next: finishNext, score: landmarkScore(finishNext.left, finishNext.right) }];
      if (right > 1) {
        var oneNext = { left: left - 1, right: right - 1 };
        finishOffered.push({ k: 1, kind: 'UNIT1', next: oneNext, score: landmarkScore(oneNext.left, oneNext.right) });
      }
      finishOffered.sort(function (a, b) { return a.k - b.k; });
      return { offered: finishOffered, finishOnly: true };
    }
    var candidates = candidateKinds(left, right);
    var scored = [];
    for (var j = 0; j < candidates.length; j++) {
      var c = candidates[j];
      /* Bridging rule: a grouped move that would skip past a boundary
       * at its own scale on EITHER side is not offered. Note L10
       * lands the left exactly on a boundary and never crosses THERE
       * — but the same k can still cross the right's boundary (12-11
       * offering 2 takes the right 11 -> 9, through 10), so the check
       * must run on both sides; at the tens scale it bites TENS /
       * LTEN / RTEN / HALF / UNIT10 (110-40 offering HALF 20 takes
       * the left 110 -> 90, through 100). */
      if (moveCrossesBoundary(c.k, left, left - c.k, right, right - c.k)) continue;
      var n = { left: left - c.k, right: right - c.k };
      scored.push({ k: c.k, kind: c.kind, next: n, score: landmarkScore(n.left, n.right) });
    }
    /* UNIT1 is always valid when FINISH does not apply (then R > 5, so
     * 1 < R) — and when FINISH applies but is blocked by the bridging
     * rule, R >= 2 still holds (a move of 1 never crosses a boundary),
     * so 1 < R there too — so the candidate list is never empty here. */
    var seen = {};
    var kept = [];
    for (var t = 0; t < scored.length; t++) {
      if (scored[t].score < 1 && scored[t].kind !== 'TENS' && scored[t].kind !== 'HUND' && scored[t].kind !== 'LTEN' && scored[t].kind !== 'RTEN') continue;
      if (seen[scored[t].k]) continue;
      seen[scored[t].k] = true;
      kept.push(scored[t]);
    }
    /* kept is in kind-priority order (scored is). Append 1 if absent. */
    if (!seen[1]) {
      var unitNext = { left: left - 1, right: right - 1 };
      kept.push({ k: 1, kind: 'UNIT1', next: unitNext, score: landmarkScore(unitNext.left, unitNext.right) });
    }
    /* Cap: remove the lowest-priority move with k != 1 until the cap
     * is met. Lowest priority is the end of the priority-ordered list,
     * skipping 1 (which sits last when appended, or wherever its
     * higher-priority label put it — hence the scan, not a pop). */
    while (kept.length > maxChoices) {
      var cut = -1;
      for (var u = kept.length - 1; u >= 0; u--) {
        if (kept[u].k !== 1) { cut = u; break; }
      }
      if (cut === -1) break; /* only 1 left; cannot cut below the cap */
      kept.splice(cut, 1);
    }
    kept.sort(function (a, b) { return a.k - b.k; });
    return { offered: kept, finishOnly: false };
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
   * good subtract-only landmarks (32 - 27 offers 2 and 20 — the
   * bridging rule removes the old 7, which skipped past 30). The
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
