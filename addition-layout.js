/* Addition Quest — pure coordinates and identities.
 *
 * Coordinates are shared pool-local grid slots, derived ONLY from the
 * solution state + move history. Object identities are global unique
 * ids: the left pool owns 0..a-1, the right pool owns a..a+b-1.
 * Survivors keep their identity; no object is ever duplicated or lost.
 *
 * Grid shape (fixed for the whole problem): R = floor(total/10) + 1
 * rows. The ones row is BOTTOM-ANCHORED at y = R-1 in BOTH pools, at
 * the same height, throughout — tens stack above it from y = 0 down,
 * so the two pools share one positional grid and a one-move is a slide
 * across the bottom row into the next free square. A ten-move takes the
 * FIRST whole row (top row) off the source pool and appends it AFTER
 * the destination pool's existing complete ten-rows — it lands just
 * above the ones row (the lowest ten row), so the destination's
 * existing tens keep their list positions and a hundred already there
 * (its first 100 ids) does not move. A one-move takes the LAST object
 * off the source pool and appends it to the destination pool's ones
 * row; when that row reaches ten it becomes a new complete ten row just
 * above the ones row (the tens above it shift up one row), which is the
 * regrouping. The source side is unchanged: its tens still shift up one
 * row when the top row leaves, which is the existing stack behaviour.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AdditionLayout = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Ordered id lists after `step` moves have been played. A move of k
   * takes whole ten-rows first (from the START of the source list,
   * like the old ten-move) and the rest as single objects from the END
   * of the source list (like the old one-move): tensPart =
   * 10*floor(k/10) ids off the top, onesPart = k%10 ids off the
   * bottom. The tens land AFTER the destination's existing complete
   * ten-rows (insert at index floor(destCount/10)*10, computed from the
   * destination's list length before insertion) and the ones are
   * appended to its ones row — so k = 1 and k = 10 behave exactly as
   * before, and every other k (5, 7, 20, 35, 100 — the strategic
   * offers) moves exactly k ids with no duplication or loss. */
  function orderedLists(solution, step) {
    var left = [], right = [], i;
    for (i = 0; i < solution.a; i++) left.push(i);
    for (i = 0; i < solution.b; i++) right.push(solution.a + i);
    var lists = { left: left, right: right };
    for (var k = 0; k < step; k++) {
      var amount = solution.moves[k];
      var src = lists[solution.sourceSide];
      var dst = lists[solution.destSide];
      if (!amount || amount < 1 || amount > src.length) throw new Error('Invalid surviving identity');
      var tensPart = 10 * Math.floor(amount / 10);
      var onesPart = amount - tensPart;
      if (tensPart > 0) {
        var row = src.splice(0, tensPart);
        // Append AFTER the destination's existing complete ten-rows:
        // insert at index floor(dst.length/10)*10, so the new tens land
        // just above the ones row (the lowest ten row) and the
        // destination's existing tens keep their list positions — a
        // hundred already there (its first 100 ids) does not move.
        var insertAt = Math.floor(dst.length / 10) * 10;
        for (var j = 0; j < row.length; j++) dst.splice(insertAt + j, 0, row[j]);
      }
      if (onesPart > 0) {
        // The last onesPart objects off the source, appended to the
        // destination's ones row — the old one-move, generalised.
        var ones = src.splice(src.length - onesPart, onesPart);
        for (var m = 0; m < ones.length; m++) dst.push(ones[m]);
      }
    }
    return lists;
  }

  /* Ids that move on move index `step` (the next move to play) —
   * the same tens-first / ones-last split as orderedLists, so the
   * moving ids are exactly the ids orderedLists removes. */
  function movingIds(solution, step) {
    if (step >= solution.moves.length) return [];
    var lists = orderedLists(solution, step);
    var src = lists[solution.sourceSide];
    var amount = solution.moves[step];
    if (!amount || amount < 1 || amount > src.length) return [];
    var tensPart = 10 * Math.floor(amount / 10);
    var onesPart = amount - tensPart;
    return src.slice(0, tensPart).concat(src.slice(src.length - onesPart));
  }

  function plan(solution, step) {
    if (!solution || !solution.states || step < 0 || step >= solution.states.length) {
      throw new Error('Invalid surviving identity');
    }
    var st = solution.states[step];
    var lists = orderedLists(solution, step);
    // Fixed rows for the whole problem: the ones row sits at y = R-1
    // in both pools, at the same height, from the first state to the last.
    var R = Math.floor(solution.total / 10) + 1;
    var result = { left: [], right: [], rows: R };
    var seen = {};
    ['left', 'right'].forEach(function (side) {
      var list = lists[side];
      var count = st[side];
      if (list.length !== count) throw new Error('Invalid surviving identity');
      var tenCount = Math.floor(count / 10) * 10;
      for (var i = 0; i < list.length; i++) {
        var id = list[i];
        // Ids are global: any original object may now live in either pool.
        if (id < 0 || id >= solution.a + solution.b) throw new Error('Invalid surviving identity');
        if (seen[id]) throw new Error('Invalid surviving identity');
        seen[id] = true;
        var x, y;
        // Tens stack from the top (y = 0); the ones row is anchored to
        // the bottom (y = R-1) in both pools.
        if (i < tenCount) { x = i % 10; y = Math.floor(i / 10); }
        else { x = i - tenCount; y = R - 1; }
        result[side].push({ id: id, x: x, y: y });
      }
    });
    return result;
  }

  return { plan: plan, movingIds: movingIds, orderedLists: orderedLists };
});
