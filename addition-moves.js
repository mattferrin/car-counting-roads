/* Strategic Arithmetic — strategy-selection policy (addition only).
 *
 * Pure deterministic move selection for the Addition Quest. No DOM, no
 * audio, no rendering here. Given an addition state
 * { left: L, right: R, sourceSide } (problem operands L, R <= 100
 * each; mid-problem the destination may hold up to the total, 200),
 * offers every move that is a NAMED STRATEGY (PHASE4-OFFER-RULE.md
 * rule V5, the same rule as subtraction's strategic-moves.js, with
 * addition's kind table from DESIGN.md §2.2): a round landing (the
 * resulting state scores >= 1 on the DESIGN.md §3.1 landmark score:
 * multiples of 10 worth 2 per side, multiples of 5 worth 1 per side;
 * 0 counts as a multiple of 10), a whole place-value component
 * (TENS, whatever it scores), or the safe step of 1, which is ALWAYS
 * offered whenever a move of 1 is valid (Matt, Dec 5: "moving 1 should
 * ALWAYS be an option", players are 4 and 6). The invariant L + R
 * never changes, so when the source side reaches 0 the other side IS
 * the answer.
 *
 * Source / destination: the source is the SMALLER side at the start
 * of the problem; ties transfer right -> left (matches
 * addition-engine.js solve()). A move transfers k from the source to
 * the destination. The source only shrinks and the destination only
 * grows, so the source stays the smaller side for the whole problem
 * and sourceSide never changes mid-problem. If sourceSide is omitted
 * it is derived (smaller side, ties -> 'right'); if it is given it
 * must agree with the values, or selectMoves throws — a disagreement
 * is a caller bug, not a state to guess at.
 *
 * Offer range is 1-4 choices (cap 4): the kept moves are deduplicated
 * by amount keeping the higher-priority kind, capped at maxChoices
 * (default 4) keeping the highest-priority kinds first — except 1,
 * which takes the last slot and is NEVER the move cut by the cap —
 * then sorted ascending by amount for display.
 *
 * TOP (demo / auto-play move): among the offered moves, the one
 * minimizing 1 + optimalCompletionLength(nextState); ties broken by
 * kind priority, then smaller k — the same implemented-TOP rule as
 * subtraction. Fewest-clicks is NOT the objective for offer
 * generation — it only chooses which offered move the demo plays — and
 * the FINISH gate still forbids finishing early to save clicks.
 *
 * FINISH applies iff S <= 5 (S = source value), or S == D (doubles,
 * D = destination value), or the make-ten finish S <= 10 AND
 * (D + S) is a multiple of 10. When it applies the offer is FINISH
 * PLUS 1 (V5, overriding the Addition Map's FINISH-alone
 * recommendation): a source <= 5 with only "move it all" leaves a
 * 4-year-old no safe step, and the child who moves 1 just counts one
 * object over and FINISH reappears at the next state, so nothing is
 * lost. The two coincide only when S == 1, where the offer is the
 * single move {1}. TOP still plays FINISH, so demos are unchanged.
 * `finishOnly` in the return value means "FINISH applies at this
 * state" (the offer is FINISH plus 1 when S > 1), NOT "FINISH is the
 * only offer". A kind whose k equals the whole source is finishing in
 * disguise and is never offered outside FINISH.
 *
 * P0 HIERARCHICAL BRIDGING RULE: a grouped move must not skip past
 * the boundary at its own place-value scale, on EITHER pile. The
 * scale is set by the move's amount k, not by its kind label:
 *   - ones-based (k % 10 !== 0): no multiple of 5 or 10 may lie
 *     strictly between a pile's start and landing values. Five is
 *     now an enforced boundary, not just a scored landmark: 13+4
 *     cannot finish with +4 (the destination 13 -> 17 passes 15),
 *     and 23+6 cannot open with +2 (the source 6 -> 4 passes 5).
 *   - tens-based (k % 10 === 0, k % 100 !== 0): no multiple of 50 or
 *     100 may lie strictly between the piles' values — evaluated at
 *     the tens-component scale, floor(value / 10) against multiples
 *     of 5 and 10, with the ones digit preserved. 90+40 cannot open
 *     with +20 (90 -> 110 skips 100); 40+30 cannot move +30 (40 ->
 *     70 skips 50). Landing exactly on a boundary is legal (84 ->
 *     104 lands on the ten-tens boundary with four ones remaining;
 *     94 -> 104 is a legal one-ten transition), and departing from
 *     one is legal. One unit at the active place must remain legal:
 *     a single ten (or a single one) can never skip a boundary.
 *   - hundreds-based (k % 100 === 0): whole-hundred operations are
 *     exempt; a hundred travels as one unit and is not decomposed
 *     merely because it traverses lower-place boundaries.
 * A boundary strictly between the starting and ending component
 * values blocks the grouped move. The rule applies to BOTH piles:
 * a transfer moves k out of the source and into the destination,
 * and a move that completes the destination's boundary can still
 * blow through the source's — e.g. 11+11 offering MAKETEN 9 lands
 * the destination on 20 while the source drops 11 -> 2, through 10.
 * Either side crossing blocks the move. The rule applies to FINISH
 * too: when FINISH's k would cross a boundary on either side,
 * FINISH is not offered at that state — the boundary move plus 1
 * remain offered, and FINISH reappears once a side lands on its
 * boundary. Guided mode already bridges correctly (whole tens,
 * then ones one at a time, on both sides); this rule stops
 * strategic mode's grouped offers from bypassing the boundary the
 * guided path teaches.
 *
 * P1 BOUNDARY-REACHING MOVES: the candidate table also generates
 * the nearest tens-boundary move on each pile — DTEN lands the
 * destination's tens component on its next multiple of 5 or 10
 * (84 -> 104 is +20), STEN lands the source's tens component on
 * its previous multiple of 5 or 10 — so the legal step that reaches
 * a fifty or hundred is offered, not merely the moves that happen
 * to survive filtering. A farther boundary is never generated: any
 * tens move reaching it would pass the nearer one and be blocked.
 * DTEN / STEN are whole place-value components, so they are kept
 * whatever they score, and they rank above the five landmarks
 * (D5 / S5) so the four-choice cap cannot cut a boundary-reaching
 * move in favour of a midpoint one.
 *
 * Score-0 UNIT/HALF moves stay EXCLUDED (except 1, the safe step, and
 * FINISH): every offered move is explainable in one clause from the
 * kind table ("complete the ten", "move all the tens", "move one").
 * TENS, DTEN and STEN are the only score-0 kinds admitted, and only
 * because they are whole place-value components, never arbitrary
 * groups.
 *
 * NO close-number gate for addition (Addition Map §0): the subtraction
 * gate exists because compensation / counting up beats subtract-only
 * moves on close numbers and is a different verb the game does not
 * teach. Addition has no competing verb: transfer IS the addition
 * strategy, and there is no alternative move type that beats it on any
 * problem shape. Doubles / near-doubles are handled inside the offer
 * table (doubles = FINISH, near-doubles = ordinary offers), not by
 * gating. So strategic = Medium/Big only, Easy always guided, and
 * there is deliberately no isCloseNumberProblem analogue here.
 *
 * NOTE ON DUPLICATION: the score function (sideScore/landmarkScore),
 * normalizeMaxChoices, and the optimal-length/TOP machinery below are
 * near-duplicates of the same machinery in strategic-moves.js. That is
 * deliberate, not an oversight: the shared surface is ~40 lines, the
 * two modules' transition functions differ (addition transfers k from
 * a source side that varies per problem; subtraction cancels k from
 * both sides), and a shared helper module would impose a load-order
 * dependency on both quest HTML files for a saving that small. Each
 * policy module stays a single self-contained drop-in file. If a third
 * operation ever needs the same machinery, extract it then.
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

  /* Kind priority order (DESIGN.md §2.2). Index is the tie-break rank:
   * lower wins. FINISH is listed first but is handled separately —
   * when it applies it is offered as FINISH plus 1. */
  var KIND_PRIORITY = ['FINISH', 'MAKETEN', 'DTEN', 'STEN', 'D5', 'TENS', 'STRIPONES', 'S5', 'HALF', 'UNIT10', 'UNIT5', 'UNIT1'];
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
   * Identical to subtraction's — the score measures round landings,
   * whichever operation produced the state. */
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

  /* Amount that lands floor(value / 10) exactly on its next multiple
   * of 5 (a fifty or a hundred at the value scale), preserving the
   * ones digit — 84 -> 104 is +20, 47 -> 57 is +10. Always 10..50. */
  function tensBoundaryUp(value) {
    var t = Math.floor(value / 10);
    return ((Math.floor(t / 5) + 1) * 5 - t) * 10;
  }

  /* Amount that lands floor(value / 10) exactly on its previous
   * multiple of 5 (0 counts: the tens run out), preserving the ones
   * digit — 87 -> 57 is +30, 37 -> 7 is +30. 0 when the value has no
   * tens to give up; otherwise 10..50. */
  function tensBoundaryDown(value) {
    var t = Math.floor(value / 10);
    if (t === 0) return 0;
    var prev = (t % 5 === 0) ? t - 5 : Math.floor(t / 5) * 5;
    return (t - prev) * 10;
  }

  /* The amount each non-FINISH kind proposes at this state, or null when
   * the kind yields nothing here. Returned in priority order. A kind
   * yields nothing when its k is 0, or when k >= S: k == S outside
   * FINISH is finishing in disguise and is never offered. MAKETEN/D5
   * round the DESTINATION up (addition's mirror of subtraction's
   * round-down landmarks); DTEN lands the destination's tens
   * component on its next fifty/hundred; TENS/STRIPONES/S5/STEN strip
   * the SOURCE down, STEN to its previous fifty/hundred at the tens
   * scale. */
  function candidateKinds(source, dest) {
    var raw = [
      { kind: 'MAKETEN', k: (dest % 10 === 0) ? 0 : 10 - (dest % 10) },
      { kind: 'DTEN', k: tensBoundaryUp(dest) },
      { kind: 'STEN', k: tensBoundaryDown(source) },
      { kind: 'D5', k: (dest % 5 === 0) ? 0 : 5 - (dest % 5) },
      { kind: 'TENS', k: 10 * Math.floor(source / 10) },
      { kind: 'STRIPONES', k: source % 10 },
      { kind: 'S5', k: source % 5 },
      { kind: 'HALF', k: (source % 2 === 0) ? source / 2 : 0 },
      { kind: 'UNIT10', k: 10 },
      { kind: 'UNIT5', k: 5 },
      { kind: 'UNIT1', k: 1 }
    ];
    var out = [];
    for (var j = 0; j < raw.length; j++) {
      if (raw[j].k >= 1 && raw[j].k < source) out.push(raw[j]);
    }
    return out;
  }

  function finishApplies(source, dest) {
    return source <= 5 || source === dest || (source <= 10 && (dest + source) % 10 === 0);
  }

  /* Apply a transfer of k from the source side; returns the next state
   * { left, right, sourceSide } (sourceSide never changes). */
  function applyMove(left, right, sourceSide, k) {
    if (sourceSide === 'left') return { left: left - k, right: right + k, sourceSide: 'left' };
    return { left: left + k, right: right - k, sourceSide: 'right' };
  }

  /* The offered moves for a non-terminal state, without choosing TOP.
   * Kept separate from selectMoves so optimalCompletionLength can use
   * it without recursing through TOP selection. Returns
   * { offered, finishOnly }. Offered entries are
   * { k, kind, next: { left, right, sourceSide }, score }, sorted
   * ascending by k.
   *
   * V5 keep-rule (PHASE4-OFFER-RULE.md §1, addition column): keep a
   * candidate iff its resulting state scores >= 1 (a round landing)
   * OR its kind is a whole place-value component (TENS, DTEN, STEN,
   * whatever it scores). Deduplicate by k keeping the higher-priority
   * kind's label. If no kept move has k == 1, append { k: 1, kind: UNIT1 }.
   * Then cap at maxChoices by removing the lowest-priority move with
   * k != 1: 1 takes the last slot and is never cut. On top of the
   * keep-rule, the hierarchical bridging rule removes any candidate
   * (and a bridging-blocked FINISH, which falls through to here)
   * that would skip past a boundary at its own scale — see
   * moveCrossesBoundary. */
  function computeOffered(left, right, sourceSide, maxChoices) {
    var source = sourceValue(left, right, sourceSide);
    var dest = destValue(left, right, sourceSide);
    /* Bridging rule: a FINISH that would skip past a boundary at its
     * own scale on EITHER side is not offered at this state — fall
     * through to the ordinary offers (the boundary move plus 1);
     * FINISH reappears once a side lands on its boundary. A
     * whole-hundred FINISH (k % 100 === 0, e.g. doubles 100+100) is
     * exempt, and a single-unit FINISH can never cross. */
    var finishBlocked = finishApplies(source, dest) &&
      moveCrossesBoundary(source, dest, dest + source, source, 0);
    if (finishApplies(source, dest) && !finishBlocked) {
      /* FINISH PLUS 1 (V5): FINISH alone only when S == 1, where the
       * two coincide. TOP still plays FINISH, so demos are unchanged. */
      var finishNext = applyMove(left, right, sourceSide, source);
      var finishOffered = [{ k: source, kind: 'FINISH', next: finishNext, score: landmarkScore(finishNext.left, finishNext.right) }];
      if (source > 1) {
        var oneNext = applyMove(left, right, sourceSide, 1);
        finishOffered.push({ k: 1, kind: 'UNIT1', next: oneNext, score: landmarkScore(oneNext.left, oneNext.right) });
      }
      finishOffered.sort(function (a, b) { return a.k - b.k; });
      return { offered: finishOffered, finishOnly: true };
    }
    var candidates = candidateKinds(source, dest);
    var scored = [];
    for (var j = 0; j < candidates.length; j++) {
      var c = candidates[j];
      /* Bridging rule: a grouped move that would skip past a boundary
       * at its own scale on EITHER side is not offered. Note MAKETEN
       * / D5 land the destination exactly on a boundary or a five and
       * never cross THERE — but the same k can still cross the
       * source's boundary (11+11 offering MAKETEN 9 takes the source
       * 11 -> 2, through 10; 23+6 offering D5 2 takes the source
       * 6 -> 4, through 5), so the check must run on both sides; it
       * bites MAKETEN / D5 / STRIPONES / S5 / HALF / UNIT5, and at
       * the tens scale it bites TENS / DTEN / STEN / HALF / UNIT10
       * (90+40 offering HALF 20 takes the destination 90 -> 110,
       * through 100). */
      if (moveCrossesBoundary(c.k, dest, dest + c.k, source, source - c.k)) continue;
      var n = applyMove(left, right, sourceSide, c.k);
      scored.push({ k: c.k, kind: c.kind, next: n, score: landmarkScore(n.left, n.right) });
    }
    /* UNIT1 is always valid when FINISH does not apply at this state
     * (then S > 5, so 1 < S) — and when FINISH applies but is blocked
     * by the bridging rule, S >= 2 still holds (a move of 1 never
     * crosses a boundary), so 1 < S there too — so the candidate list
     * is never empty here. */
    var seen = {};
    var kept = [];
    for (var t = 0; t < scored.length; t++) {
      if (scored[t].score < 1 && scored[t].kind !== 'TENS' && scored[t].kind !== 'DTEN' && scored[t].kind !== 'STEN') continue;
      if (seen[scored[t].k]) continue;
      seen[scored[t].k] = true;
      kept.push(scored[t]);
    }
    /* kept is in kind-priority order (scored is). Append 1 if absent. */
    if (!seen[1]) {
      var unitNext = applyMove(left, right, sourceSide, 1);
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
