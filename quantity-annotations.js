/* One view of a grouping relationship in either direction. */
(function (root) {
  'use strict';

  var LABEL_WIDTH = 28, LABEL_HEIGHT = 20;

  function readingMs(auto) { return auto ? 140 : 500; }

  function intersects(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }

  function bounds(rects) {
    return {
      left: Math.min.apply(null, rects.map(function (r) { return r.left; })),
      right: Math.max.apply(null, rects.map(function (r) { return r.right; })),
      top: Math.min.apply(null, rects.map(function (r) { return r.top; })),
      bottom: Math.max.apply(null, rects.map(function (r) { return r.bottom; }))
    };
  }

  function labelOptions(box, panel) {
    var centerX = (box.left + box.right - LABEL_WIDTH) / 2;
    var centerY = (box.top + box.bottom - LABEL_HEIGHT) / 2;
    var x = Math.max(panel.left, Math.min(centerX, panel.right - LABEL_WIDTH));
    return [
      [x, box.bottom + 1], [x, box.top - LABEL_HEIGHT - 1],
      [box.right + 1, centerY], [box.left - LABEL_WIDTH - 1, centerY]
    ].map(function (point) {
      return { left: point[0], top: point[1], right: point[0] + LABEL_WIDTH, bottom: point[1] + LABEL_HEIGHT };
    });
  }

  function place(node, rect, origin) {
    node.style.left = rect.left - origin.left + 'px';
    node.style.top = rect.top - origin.top + 'px';
    node.style.width = rect.right - rect.left + 'px';
    node.style.height = rect.bottom - rect.top + 'px';
  }

  // The grid scopes ID lookup (cancellation sides reuse IDs) and keeps
  // annotations attached as the page scrolls. Each call owns its layer.
  function show(event, state, grid) {
    var doc = grid.ownerDocument;
    var parts = state === 'open' ? event.parts : [event.whole];
    var byId = new Map(Array.from(grid.querySelectorAll('.obj'), function (node) {
      return [node.dataset.id, node.getBoundingClientRect()];
    }));
    var groups = parts.map(function (part) {
      var rects = part.ids.map(function (id) { return byId.get(String(id)); });
      if (rects.some(function (r) { return !r || !r.width || !r.height; })) return null;
      return { part: part, box: bounds(rects) };
    });
    if (groups.some(function (g) { return !g; })) return null;
    // Require distinct object bounds. This also stops a staged overlap from
    // implying both numbers describe the same objects.
    if (groups.some(function (g, i) {
      return groups.slice(0, i).some(function (other) { return intersects(g.box, other.box); });
    })) return null;

    var origin = grid.getBoundingClientRect();
    var panel = grid.parentElement.getBoundingClientRect();
    var obstacles = Array.from(byId.values());
    var labels = [];
    if (!groups.every(function (group) {
      var options = labelOptions(group.box, panel);
      var label = options.find(function (candidate) {
        return candidate.left >= panel.left && candidate.right <= panel.right &&
          candidate.top >= 0 && candidate.bottom <= root.innerHeight &&
          !obstacles.some(function (obstacle) { return intersects(candidate, obstacle); });
      });
      if (!label) return false;
      labels.push(label);
      obstacles.push(label);
      return true;
    })) return null;

    var layer = doc.createElement('div');
    layer.className = 'quantity-annotations';
    layer.dataset.state = state;
    layer.setAttribute('aria-hidden', 'true');
    groups.forEach(function (group, i) {
      var outline = doc.createElement('span');
      outline.className = 'quantity-annotation-outline';
      place(outline, group.box, origin);
      var label = doc.createElement('span');
      label.className = 'quantity-annotation-label';
      label.textContent = group.part.value;
      place(label, labels[i], origin);
      layer.append(outline, label);
    });
    grid.appendChild(layer);
    return layer;
  }

  function clear(doc) {
    doc.querySelectorAll('.quantity-annotations').forEach(function (layer) { layer.remove(); });
  }

  root.QuantityAnnotations = { show: show, clear: clear, readingMs: readingMs };
})(window);
