/* Physical projection of the two garages. CancellationLayout owns the
 * identities and the active slots. Only the history row allocator owns
 * new slots, shared by the two ends of each actual cancellation pair. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CancellationBoard = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function rowCount(positions) {
    return positions.reduce(function (count, p) { return Math.max(count, p.y + 1); }, 0);
  }

  function activeSlots(positions, side) {
    if (!positions.length || side === 'left') return positions;
    // The layout offsets the bottom ones onto their partners. In a
    // stacked garage there is a separate landing for alignment, so
    // show this operand in its own compact rows before it flies.
    var tens = positions.filter(function (p) { return p.group === 'ten'; }).length / 10;
    var ones = 0;
    var rows = Math.ceil(positions.length / 10);
    return positions.map(function (p) {
      if (p.group === 'ten') return { id: p.id, x: p.x, y: rows - 1 - p.y, group: p.group };
      var index = ones++;
      return { id: p.id, x: index % 10, y: rows - 1 - tens - Math.floor(index / 10), group: p.group };
    });
  }

  function activeGeometry(geometry, side, rows) {
    if (side === 'left') return geometry;
    var height = geometry.rows(0, rows).height;
    function mirror(box) {
      box.top = height - box.top - box.height;
      return box;
    }
    return {
      rows: function (first, count) { return mirror(geometry.rows(rows - first - count, count)); },
      slot: function (x, y) { return mirror(geometry.slot(x, rows - 1 - y)); }
    };
  }

  function history() {
    var rows = 0;
    var looseRow = -1;
    var looseCount = 0;
    return function reserve(amount) {
      var slots = [];
      for (var ten = 0; ten < Math.floor(amount / 10); ten++) {
        for (var x = 0; x < 10; x++) slots.push({ x: x, y: rows, ten: true });
        rows++;
      }
      for (var one = 0; one < amount % 10; one++) {
        if (!looseCount) looseRow = rows++;
        slots.push({ x: looseCount, y: looseRow, ten: false });
        looseCount = (looseCount + 1) % 10;
      }
      return slots;
    };
  }

  function historicalSlot(geometry, side, slot) {
    var box = geometry.slot(slot.x, slot.y);
    if (side === 'left') box.top = -box.top - box.height;
    return box;
  }

  return { activeSlots: activeSlots, activeGeometry: activeGeometry, rowCount: rowCount, history: history,
    historicalSlot: historicalSlot };
});
