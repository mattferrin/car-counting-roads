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

  function makeDiv(host, cls) { var n = host.ownerDocument.createElement('div'); n.className = cls; return n; }
  function pairKey(slot) { return slot.x + ',' + slot.y; }
  function corridorMetrics(width, theme, corridorRows, corridorExpanded) {
    var cellW = width / 10;
    var objW = cellW * 0.92;
    var fullH = theme === 'mermaids' ? objW * 266 / 460 : objW * 26 / 44;
    var rows = Math.max(1, corridorRows);
    var scale = corridorExpanded
      ? (rows > 6 ? 0.8 : 1)
      : (rows <= 3 ? 0.85 : rows <= 6 ? 0.7 : 0.55);
    var objH = Math.max(9, fullH * scale);
    var bond = corridorExpanded ? 16 : 6;
    return {
      width: width, cellW: cellW, objW: objW, objH: objH, bond: bond,
      pairH: objH * 2 + bond + 4, rows: corridorRows
    };
  }

  function corridorSlotBox(side, slot, metrics) {
    var m = metrics;
    return {
      left: slot.x * m.cellW + (m.cellW - m.objW) / 2,
      top: slot.y * m.pairH + 2 + (side === 'right' ? m.objH + m.bond : 0),
      width: m.objW, height: m.objH
    };
  }

  function pairCrossHtml(host) {
    var view = host && host.ownerDocument && host.ownerDocument.defaultView;
    var LT = view && view.LittleTreasures;
    if (!LT || !LT.has || !LT.has('controls/cross')) return '';
    if (LT.available && !LT.available('controls/cross')) return '';
    return LT.html('controls/cross', 'pair-cross-icon');
  }

  function ensurePairMarks(host, slot) {
    if (!host) return;
    var key = pairKey(slot);
    if (host.querySelector('.pair-bond[data-pair="' + key + '"]')) return;
    var bond = makeDiv(host, 'pair-bond');
    bond.dataset.pair = key;
    bond.setAttribute('aria-hidden', 'true');
    var cross = makeDiv(host, 'pair-cross');
    cross.dataset.pair = key;
    cross.setAttribute('aria-hidden', 'true');
    var crossHtml = pairCrossHtml(host);
    if (crossHtml) cross.innerHTML = crossHtml;
    else cross.textContent = '\u00d7';
    cross.hidden = true;
    host.appendChild(bond);
    host.appendChild(cross);
  }

  function markPairCancelled(host, slot) {
    ensurePairMarks(host, slot);
    if (!host) return;
    var key = pairKey(slot);
    var bond = host.querySelector('.pair-bond[data-pair="' + key + '"]');
    var cross = host.querySelector('.pair-cross[data-pair="' + key + '"]');
    if (bond) bond.classList.add('cancelled');
    if (cross) cross.hidden = false;
  }

  /* Retained-scene writes (Stage 2, 2026-12-31): the corridor
   * is re-laid on every board layout, and a style or dataset
   * write whose value is already in place still dirties the
   * node's style — repaid as scene recalculation at the next
   * measurement. Write only on change; what is drawn is
   * unchanged. */
  function setStyleText(node, prop, text) {
    if (node.style[prop] !== text) node.style[prop] = text;
  }
  function setDataText(node, key, text) {
    if (node.dataset[key] !== text) node.dataset[key] = text;
  }
  function layoutCorridor(host, m, corridorExpanded) {
    if (!host) return;
    var corridorRows = m.rows;
    setStyleText(host, 'height', (corridorRows ? corridorRows * m.pairH : 0) + 'px');
    setDataText(host, 'expanded', corridorExpanded ? 'true' : 'false');
    setDataText(host, 'rows', String(corridorRows));
    var rowCounts = {};
    Array.from(host.querySelectorAll('.obj')).forEach(function (node) {
      var slot = {
        x: Number(node.dataset.historyX), y: Number(node.dataset.historyY)
      };
      if (!isFinite(slot.x) || !isFinite(slot.y)) return;
      var box = corridorSlotBox(node.dataset.side || 'left', slot, m);
      /* Canonical slot wins over any stale transit fill-forwards. */
      if (typeof window !== 'undefined' && window.RoadTransit)
        window.RoadTransit.cancelAnimations(node);
      setStyleText(node, 'left', '0px');
      setStyleText(node, 'top', '0px');
      setStyleText(node, 'width', box.width + 'px');
      setStyleText(node, 'height', box.height + 'px');
      setStyleText(node, 'transform',
        'translate(' + box.left + 'px,' + box.top + 'px)');
      if (node.dataset.side === 'left') {
        rowCounts[slot.y] = (rowCounts[slot.y] || 0) + 1;
      }
    });
    Array.from(host.querySelectorAll('.pair-bond')).forEach(function (bond) {
      var parts = bond.dataset.pair.split(',');
      var x = Number(parts[0]), y = Number(parts[1]);
      setStyleText(bond, 'left', ((x + 0.5) * m.cellW) + 'px');
      /* Bond runs through the pair: centre-to-centre plus 6px
       * overshoot each end, behind the cross, symmetric about the
       * pair centre (Matt, 2026-12-29; the gap-only line was
       * swallowed by the cross once the corridor shrank). */
      setStyleText(bond, 'top', (y * m.pairH + 2 + m.objH / 2 - 6) + 'px');
      setStyleText(bond, 'height', (m.objH + m.bond + 12) + 'px');
    });
    Array.from(host.querySelectorAll('.pair-cross')).forEach(function (cross) {
      var parts = cross.dataset.pair.split(',');
      var x = Number(parts[0]), y = Number(parts[1]);
      setStyleText(cross, 'left', (x * m.cellW) + 'px');
      setStyleText(cross, 'top', (y * m.pairH) + 'px');
      setStyleText(cross, 'width', m.cellW + 'px');
      setStyleText(cross, 'height', m.pairH + 'px');
      setStyleText(cross, 'fontSize', Math.min(30, m.pairH * 0.72) + 'px');
    });
    paintPreservedBands(host, m, rowCounts, corridorRows);
  }

  /* The preserved-group bands are rebuilt only when the band
   * set actually changes (Stage 2): removing and re-creating
   * identical bands on every corridor layout was pure
   * remove/insert churn. The check reads the bands' own
   * standing geometry (never a remembered signature), so a
   * corridor emptied by a new problem's teardown repaints on
   * the next layout exactly as before. */
  function paintPreservedBands(host, m, rowCounts, corridorRows) {
    var bandSpecs = [];
    Object.keys(rowCounts).forEach(function (row) {
      if (rowCounts[row] === 10) bandSpecs.push([Number(row), 1]);
    });
    for (var y = 0; y + 10 <= corridorRows; y += 10) {
      var full = true;
      for (var k = 0; k < 10; k++) if (rowCounts[y + k] !== 10) full = false;
      if (full) bandSpecs.push([y, 10]);
    }
    var standing = Array.from(host.querySelectorAll('.corridor-preserved-group'));
    var bandsCurrent = standing.length === bandSpecs.length &&
      standing.every(function (n, i) {
        return n.style.top === (bandSpecs[i][0] * m.pairH) + 'px' &&
          n.style.height === (bandSpecs[i][1] * m.pairH) + 'px' &&
          n.style.width === m.width + 'px';
      });
    if (bandsCurrent) return;
    standing.forEach(function (n) { n.remove(); });
    bandSpecs.forEach(function (spec) {
      var node = makeDiv(host, 'corridor-preserved-group');
      node.style.left = '0px';
      node.style.top = (spec[0] * m.pairH) + 'px';
      node.style.width = m.width + 'px';
      node.style.height = (spec[1] * m.pairH) + 'px';
      host.appendChild(node);
    });
  }

  return { corridorMetrics: corridorMetrics, corridorSlotBox: corridorSlotBox, ensurePairMarks: ensurePairMarks, markPairCancelled: markPairCancelled, layoutCorridor: layoutCorridor,
    activeSlots: activeSlots, activeGeometry: activeGeometry, rowCount: rowCount, history: history,
    historicalSlot: historicalSlot };
});
