/* Cancellation Quest — pure coordinates and identities.
 *
 * Bottom-cancel layout (Dec 2026): groups are persistent. A cancel
 * removes the BOTTOM-most complete group — the last ten row above
 * the ones row, the last hundred for a 100-cancel — and ones cancel
 * from the right end of the tail. Survivors keep their exact (x, y):
 * no survivor ever crosses a ten or hundred boundary. The only
 * shift the layout ever makes is the ones row re-anchoring directly
 * below the lowest remaining ten when the bottom ten leaves.
 *
 * Identities are stable original ids: the left pool owns 0..a-1, the
 * right pool owns 0..b-1 (each grid's own namespace, as buildGrid
 * creates them). plan() simulates the move list, maintaining per
 * side an ordered list of intact ten-groups (top to bottom) plus a
 * tail of ones, and derives every position from that simulation —
 * never from the state counts alone. The old layout assigned
 * id = bigRemoved + i, i.e. survivors were always the last ids
 * re-indexed from the top, so a 10-cancel silently removed the top
 * row and every survivor shifted up one row (41 -> 31 moved every
 * left object; the single one moved row 4 -> 3). That is gone.
 *
 * The ones phase: when the right side drops below ten, the left
 * pool may need a ten broken open so its ones can match the right
 * side's. That break is a presentation of the ones-phase ENTRY
 * state (the first state with right < 10): if the left tail is
 * shorter than the right count, the bottom ten opens — its objects
 * become tail ones in place, ahead of the original ones — and that
 * same ten stays broken for the rest of the problem. It is decided
 * once, from the entry state, never re-derived per step, so the
 * broken ten's survivors never move. Afterwards the tail simply
 * shrinks from the right as matched ones cancel; unmatched ones
 * never move, and the old closing shift (tailIndex += onesRemoved)
 * is gone.
 *
 * Coordinates are shared pool-local grid slots. In the ones phase
 * the right tail is placed on the left tail's positions (offset by
 * the unmatched ones) so matching ones line up row for row; before
 * alignment (the settle transition) it sits at the top instead.
 * Outside the ones phase the right tail shares its right edge with
 * the left tail, as before.
 *
 * Each positioned object carries `group`: 'ten' for a member of an
 * intact ten row, 'one' for a tail one — including the objects of a
 * broken ten, which are ones now and must not read as an intact
 * ten. The rowbands are classified from these tags, not from the
 * row's head count (a tail row holding ten ones is an ones row).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CancellationLayout = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function invalid() { throw new Error('Invalid surviving identity'); }

  /* One side's grouping state: intact ten-groups in row order
   * (each a list of 10 ids, top group first) and the tail of ones
   * in row order. Invariant: count = 10 * tens.length +
   * tail.length, tail.length < 10 except in the ones phase, where
   * the entry break can leave up to 19 tail ones. */
  function initialState(original) {
    var tens = [], tail = [], i;
    for (i = 0; i + 10 <= original; i += 10) tens.push(range(i, i + 10));
    for (i = tens.length * 10; i < original; i++) tail.push(i);
    return { tens: tens, tail: tail };
  }
  function range(a, b) { var out = []; for (var i = a; i < b; i++) out.push(i); return out; }
  function cloneState(s) {
    return { tens: s.tens.map(function (g) { return g.slice(); }), tail: s.tail.slice() };
  }
  function countOf(s) { return s.tens.length * 10 + s.tail.length; }

  /* Remove amount m from one side, bottom-first: whole tens leave
   * as intact groups from the bottom of the tens list, then the
   * remainder leaves from the right end of the tail — breaking the
   * bottom ten into the tail (in place, ahead of the existing
   * tail) only if the tail runs out. `removed` collects the ids
   * that left, in removal order. */
  function removeFromSide(s, m, removed) {
    var tensToRemove = Math.floor(m / 10), i;
    for (i = 0; i < tensToRemove; i++) {
      var g = s.tens.pop();
      if (!g) invalid();
      for (var j = 0; j < g.length; j++) removed.push(g[j]);
    }
    var r = m % 10;
    while (r > 0) {
      if (s.tail.length === 0) {
        var broken = s.tens.pop();
        if (!broken) invalid();
        s.tail = broken;
      }
      var take = Math.min(r, s.tail.length);
      for (var k = 0; k < take; k++) removed.push(s.tail[s.tail.length - take + k]);
      s.tail.splice(s.tail.length - take, take);
      r -= take;
    }
  }

  /* Grouping state of one side after `step` moves, with the
   * ones-phase entry break applied when the step is at or past the
   * entry. The entry break is decided once from the entry state:
   * the bottom ten opens only if the left tail is shorter than the
   * right count at entry. */
  function stateAt(solution, step, side) {
    var original = side === 'left' ? solution.a : solution.b;
    var states = solution.states, moves = solution.moves;
    var onesStart = -1;
    for (var i = 0; i < states.length; i++) {
      if (states[i].right < 10) { onesStart = i; break; }
    }
    var s = initialState(original);
    var entry = onesStart < 0 ? step : Math.min(onesStart, step);
    for (var k = 0; k < entry; k++) removeFromSide(s, moves[k], []);
    if (onesStart >= 0 && step >= onesStart && side === 'left') {
      var baseRight = states[onesStart].right;
      if (s.tail.length < baseRight) {
        var broken = s.tens.pop();
        if (!broken) invalid();
        s.tail = broken.concat(s.tail);
      }
    }
    for (var m = entry; m < step; m++) removeFromSide(s, moves[m], []);
    if (countOf(s) !== states[step][side]) invalid();
    return s;
  }

  /* Display-order ids: intact tens top to bottom, then the tail. */
  function orderedIds(s) {
    var out = [];
    s.tens.forEach(function (g) { for (var i = 0; i < g.length; i++) out.push(g[i]); });
    for (var j = 0; j < s.tail.length; j++) out.push(s.tail[j]);
    return out;
  }

  function plan(solution, step, beforeAlignment) {
    if (!solution || !solution.states || step < 0 || step >= solution.states.length) invalid();
    var st = solution.states[step];
    var inOnes = st.right < 10;
    var leftState = stateAt(solution, step, 'left');
    var rightState = stateAt(solution, step, 'right');
    var result = { left: [], right: [], rows: 1 };
    var leftTailPos = [];
    // Left positions first: the right tail aligns onto them.
    ['left', 'right'].forEach(function (side) {
      var s = side === 'left' ? leftState : rightState;
      var list = [];
      s.tens.forEach(function (g, gi) {
        for (var i = 0; i < g.length; i++) list.push({ id: g[i], x: i, y: gi, group: 'ten' });
      });
      var tailBase = s.tens.length;
      s.tail.forEach(function (id, j) {
        list.push({ id: id, x: j % 10, y: tailBase + Math.floor(j / 10), group: 'one' });
      });
      if (side === 'left') {
        leftTailPos = list.filter(function (p) { return p.group === 'one'; });
        result.left = list;
      } else if (inOnes) {
        // Match the right tail onto the left tail: the j-th right
        // one sits on the left tail's (unmatched + j)-th slot, so
        // matched ones share exact (x, y) and unmatched ones never
        // move. Before alignment the right tail sits at the top.
        var unmatched = leftTailPos.length - st.right;
        var tailList = list.filter(function (p) { return p.group === 'one'; });
        var tensList = list.filter(function (p) { return p.group === 'ten'; });
        tailList.forEach(function (p, j) {
          var slot = unmatched + j;
          if (beforeAlignment) { p.x = slot % 10; p.y = Math.floor(slot / 10); }
          else if (leftTailPos[slot]) { p.x = leftTailPos[slot].x; p.y = leftTailPos[slot].y; }
        });
        result.right = tensList.concat(tailList);
      } else {
        // Tens phase: the right tail shares its right edge with the
        // left tail, as before.
        var leftTailLen = leftState.tail.length;
        var offset = Math.max(0, leftTailLen - s.tail.length);
        list.forEach(function (p) { if (p.group === 'one') p.x += offset; });
        result.right = list;
      }
      list.forEach(function (p) { result.rows = Math.max(result.rows, p.y + 1); });
    });
    // Keep each side's list in display order (tens, then tail).
    result.left.sort(function (a, b) { return (a.y - b.y) || (a.x - b.x); });
    result.right.sort(function (a, b) { return (a.y - b.y) || (a.x - b.x); });
    return result;
  }

  function orderedLists(solution, step) {
    return {
      left: orderedIds(stateAt(solution, step, 'left')),
      right: orderedIds(stateAt(solution, step, 'right'))
    };
  }

  /* Ids the next move (index `step`) removes from each side, in
   * pre-move display order (row-major). The same bottom-first
   * removal the plan simulates, so the signal highlight, the
   * flight group, the bonds and the final state all agree on which
   * objects cancel. */
  function removingIds(solution, step) {
    if (!solution || !solution.moves || step < 0 || step >= solution.moves.length) return { left: [], right: [] };
    var out = {};
    ['left', 'right'].forEach(function (side) {
      var before = plan(solution, step);
      var posById = {};
      before[side].forEach(function (p) { posById[p.id] = p; });
      var s = stateAt(solution, step, side);
      var removed = [];
      removeFromSide(s, solution.moves[step], removed);
      removed.sort(function (a, b) {
        var pa = posById[a] || { y: 0, x: 0 }, pb = posById[b] || { y: 0, x: 0 };
        return (pa.y - pb.y) || (pa.x - pb.x);
      });
      out[side] = removed;
    });
    return out;
  }

  /* Ids the next move removes, in denomination-beat order: the
   * removal order itself — whole tens (bottom group first, each
   * group intact and left-to-right), then ones (tail segment, then
   * the opened ten's segment). Synchronized counting partitions
   * this order into beats, so a ten beat is exactly one intact
   * row even in a mixed/borrow move (44 - 37 by 35), where display
   * order would slice across rows. Same set as removingIds. */
  function removingBeatIds(solution, step) {
    if (!solution || !solution.moves || step < 0 || step >= solution.moves.length) return { left: [], right: [] };
    var out = {};
    ['left', 'right'].forEach(function (side) {
      var s = stateAt(solution, step, side);
      var removed = [];
      removeFromSide(s, solution.moves[step], removed);
      out[side] = removed;
    });
    return out;
  }

  return { plan: plan, orderedLists: orderedLists, removingIds: removingIds,
    removingBeatIds: removingBeatIds };
});
