/* Share the physical shape of a quest grid. Layouts still own the slots,
 * identities and group membership, including partially occupied rows. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.QuestGeometry = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var INSET = 4;

  function rect(left, top, width, height) {
    return { left: left, top: top, width: width, height: height };
  }

  function create(width, theme, spacing) {
    spacing = Object.assign({ five: 0.4, fifty: 0.34, onesLabelRows: [] }, spacing);
    var nominalWidth = width / 10;
    var rowHeight = theme === 'mermaids'
      ? Math.max(20, nominalWidth * 266 / 460 + 8)
      : Math.max(22, nominalWidth * 0.65 + 10);
    var objectWidth = width / (10 + spacing.five);
    var objectHeight = rowHeight - 2 * INSET;
    var fiveGap = objectWidth * spacing.five;
    var fiftyGap = rowHeight * spacing.fifty;

    function column(x) { return x * objectWidth + (x >= 5 ? fiveGap : 0); }
    // Fit the 18px label between the ones and the upper row's band.
    // Reuse the existing object insets and any fifty divider.
    var labelGaps = spacing.onesLabelRows.filter(function (y) { return y > 0; }).map(function (y) {
      var gap = 2 * INSET + (y % 5 === 0 ? fiftyGap : 0);
      return { row: y, height: Math.max(0, 24 - gap) };
    });
    function row(y) {
      return labelGaps.reduce(function (top, gap) {
        return gap.row <= y ? top + gap.height : top;
      }, y * rowHeight + Math.floor(y / 5) * fiftyGap);
    }
    function slot(x, y) { return rect(column(x), row(y) + INSET, objectWidth, objectHeight); }

    function bounds(slots) {
      var left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      slots.forEach(function (p) {
        var box = slot(p.x, p.y);
        left = Math.min(left, box.left);
        top = Math.min(top, box.top);
        right = Math.max(right, box.left + box.width);
        bottom = Math.max(bottom, box.top + box.height);
      });
      return slots.length ? rect(left, top, right - left, bottom - top) : null;
    }

    function rows(start, count) {
      var top = row(start);
      return rect(0, top, width, count ? row(start + count - 1) + rowHeight - top : 0);
    }

    return {
      objectWidth: objectWidth, objectHeight: objectHeight, column: column, row: row,
      slot: slot, bounds: bounds, rows: rows
    };
  }

  function inViewport(rect, origin) {
    return { left: rect.left + origin.left, top: rect.top + origin.top, width: rect.width, height: rect.height };
  }

  /* The viewport rect of one object at rest in its layout slot:
   * the slot box the layout plan assigns it, offset by the grid's
   * own viewport origin. Both boards position objects purely from
   * geometry slots (their layout writes translate(slot.left,
   * slot.top) at the geometry's object size and nothing else), so
   * an object at rest has exactly this rect — move/flight code
   * takes positions from the plan instead of measuring nodes,
   * because every mid-move getBoundingClientRect forces the
   * browser to re-style the whole scene on a weak tablet (the
   * floor-profile finding, 2026-12-31). The caller supplies the
   * origin: one grid read per batch, never one per object.
   * `geometry` is anything with slot(x, y) — a QuestGeometry or a
   * board projection of one. */
  function slotRect(geometry, pos, origin) {
    var box = geometry.slot(pos.x, pos.y);
    var left = box.left + origin.left, top = box.top + origin.top;
    return { left: left, top: top, width: box.width, height: box.height,
      right: left + box.width, bottom: top + box.height, x: left, y: top };
  }

  /* Fit nodes to a new slot pattern within the flight's existing clock.
   * The wrapper still supplies the trajectory and landing centre. */
  function aimObject(node, left, top, timing) {
    var dx = left - parseFloat(node.style.left);
    var dy = top - parseFloat(node.style.top);
    if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) return;
    if (timing && node.animate) {
      return node.animate([{ transform: 'none' }, { transform: 'translate(' + dx + 'px,' + dy + 'px)' }], timing);
    }
    node.style.transition = 'none';
    node.style.left = left + 'px';
    node.style.top = top + 'px';
  }

  /* Minimal scroll delta that brings a viewport-coordinate union
   * [top, bottom] inside the viewport with margin to spare, when
   * the union fits at all. Zero when already framed, and zero when
   * the union is taller than the viewport: a too-tall board keeps
   * its current framing rather than trading one hidden endpoint
   * for the other. */
  function frameScrollDelta(top, bottom, viewportHeight, margin) {
    if (!(viewportHeight > 0) || bottom - top > viewportHeight - margin * 2) return 0;
    if (bottom > viewportHeight - margin) return bottom - (viewportHeight - margin);
    if (top < margin) return top - margin;
    return 0;
  }

  return { create: create, inViewport: inViewport, slotRect: slotRect,
    aimObject: aimObject, frameScrollDelta: frameScrollDelta };
});
