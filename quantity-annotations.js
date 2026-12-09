/* One view of a grouping relationship in either direction. */
(function (root) {
  'use strict';

  var LABEL_WIDTH = 26, LABEL_HEIGHT = 18;

  function previewMs(auto) { return auto ? 140 : 500; }
  function readingMs(auto) { return auto ? 140 : 1500; }

  function intersects(a, b) {
    // Adjacent slots can differ by a fraction of a CSS pixel during FLIP.
    return a.left < b.right - 0.25 && a.right > b.left + 0.25 &&
      a.top < b.bottom - 0.25 && a.bottom > b.top + 0.25;
  }

  function bounds(rects) {
    return {
      left: Math.min.apply(null, rects.map(function (r) { return r.left; })),
      right: Math.max.apply(null, rects.map(function (r) { return r.right; })),
      top: Math.min.apply(null, rects.map(function (r) { return r.top; })),
      bottom: Math.max.apply(null, rects.map(function (r) { return r.bottom; }))
    };
  }

  function labelRect(x, y) {
    return { left: x, top: y, right: x + LABEL_WIDTH, bottom: y + LABEL_HEIGHT };
  }

  function partOptions(box) {
    var x = (box.left + box.right - LABEL_WIDTH) / 2;
    var y = (box.top + box.bottom - LABEL_HEIGHT) / 2;
    return [
      labelRect(x, box.top - LABEL_HEIGHT - 1),
      labelRect(x, box.bottom + 1),
      labelRect(box.right + 2, y),
      labelRect(box.left - LABEL_WIDTH - 2, y)
    ];
  }

  function place(node, rect, origin) {
    node.style.left = rect.left - origin.left + 'px';
    node.style.top = rect.top - origin.top + 'px';
    node.style.width = rect.right - rect.left + 'px';
    node.style.height = rect.bottom - rect.top + 'px';
  }

  function textRect(node) {
    // A place caption can share its line with a callout to its right.
    var range = node.ownerDocument.createRange();
    range.selectNodeContents(node);
    return range.getBoundingClientRect ? range.getBoundingClientRect() : node.getBoundingClientRect();
  }

  function createMark(doc, quantity, kind) {
    var cue = doc.createElement('span');
    cue.className = kind === 'part' ? 'quantity-annotation-outline' : 'quantity-annotation-bracket';
    var label = doc.createElement('span');
    label.className = 'quantity-annotation-label';
    label.dataset.quantity = kind;
    label.textContent = quantity.value;
    return { quantity: quantity, cue: cue, label: label };
  }

  // One layer and the same label nodes survive a reveal. The grid scopes
  // ID lookup because cancellation sides reuse numeric IDs.
  function show(event, initial, grid) {
    var doc = grid.ownerDocument;
    var layer = doc.createElement('div');
    layer.className = 'quantity-annotations';
    layer.setAttribute('aria-hidden', 'true');
    var parts = event.parts.map(function (part) { return createMark(doc, part, 'part'); });
    var whole = createMark(doc, event.whole, 'whole');
    var shown = { parts: false, whole: false };
    var frame = null;
    var board = grid.closest('.quantities');
    var objects = Array.from(board.querySelectorAll('.grid .obj'));
    var byId = new Map(Array.from(grid.querySelectorAll('.obj'), function (node) { return [node.dataset.id, node]; }));
    var headings = Array.from(board.querySelectorAll('.who, .bignum, .caption, .plus-badge, .minus-badge'));
    var controls = Array.from(doc.querySelectorAll('.caption-bar, .choice-row, .quest-footer'));

    function draw() {
      var rects = new Map(objects.map(function (node) { return [node, node.getBoundingClientRect()]; }));
      function boxFor(mark) {
        var boxes = mark.quantity.ids.map(function (id) { return rects.get(byId.get(String(id))); });
        return boxes.every(function (r) { return r && r.width && r.height; }) ? bounds(boxes) : null;
      }
      var boxes = shown.parts ? parts.map(boxFor) : [];
      var wholeBox = shown.whole ? boxFor(whole) : null;
      if ((shown.whole && !wholeBox) || boxes.some(function (box, i) {
        return !box || boxes.slice(0, i).some(function (other) { return intersects(box, other); });
      })) return false;

      // Siblings must remain distinct. The whole intentionally spans them.
      var obstacles = Array.from(rects.values()).concat(headings.map(textRect), controls.map(function (node) {
        return node.getBoundingClientRect();
      }));
      function fits(label) {
        return label.left >= 2 && label.right <= root.innerWidth - 2 &&
          label.top >= 0 && label.bottom <= root.innerHeight &&
          !obstacles.some(function (r) { return intersects(label, r); });
      }
      var labels = [];
      if (!boxes.every(function (box) {
        var label = partOptions(box).find(fits);
        if (!label) return false;
        labels.push(label);
        obstacles.push(label);
        return true;
      })) return false;

      var bracket, wholeLabel;
      if (wholeBox) {
        // The open-ended bracket denotes membership, even across a gap.
        var floor = labels.reduce(function (bottom, label) {
          return label.top >= wholeBox.bottom && label.right > wholeBox.left && label.left < wholeBox.right
            ? Math.max(bottom, label.bottom) : bottom;
        }, wholeBox.bottom);
        var x = (wholeBox.left + wholeBox.right - LABEL_WIDTH) / 2;
        wholeLabel = labelRect(x, floor + 5);
        if (!fits(wholeLabel)) return false;
        bracket = { left: wholeBox.left, right: wholeBox.right,
          top: wholeBox.top, bottom: wholeLabel.top + 1 };
      }
      var origin = grid.getBoundingClientRect();
      boxes.forEach(function (box, i) {
        place(parts[i].cue, box, origin);
        place(parts[i].label, labels[i], origin);
      });
      if (wholeBox) {
        place(whole.cue, bracket, origin);
        place(whole.label, wholeLabel, origin);
      }
      return true;
    }

    function stopFollowing() {
      if (frame !== null) root.cancelAnimationFrame(frame);
      frame = null;
    }

    function reveal(kind) {
      stopFollowing();
      if (!layer.isConnected || shown[kind]) return false;
      var marks = kind === 'parts' ? parts : [whole];
      shown[kind] = true;
      if (!draw()) {
        // Use more of the lower margin only when the normal lane
        // cannot fit the labels. Object positions stay fixed.
        var hadRoom = layer.hasAttribute('data-extra-room');
        layer.dataset.extraRoom = '';
        if (hadRoom || !draw()) {
          if (!hadRoom) delete layer.dataset.extraRoom;
          shown[kind] = false;
          return false;
        }
      }
      marks.forEach(function (mark) { layer.append(mark.cue, mark.label); });
      layer.dataset.state = shown.parts && shown.whole ? 'complete' : kind;
      layer.style.visibility = '';
      return true;
    }

    function follow() {
      // Read the game's existing motion. This sampler neither advances
      // its clock nor changes the underlying object transforms.
      stopFollowing();
      function track() {
        if (!layer.isConnected) { frame = null; return; }
        layer.style.visibility = draw() ? '' : 'hidden';
        frame = root.requestAnimationFrame(track);
      }
      track();
    }

    function remove() {
      stopFollowing();
      layer.remove();
    }

    grid.appendChild(layer);
    if (!reveal(initial)) { remove(); return null; }
    return { layer: layer, reveal: reveal, follow: follow, remove: remove };
  }

  function clear(doc) {
    doc.querySelectorAll('.quantity-annotations').forEach(function (layer) { layer.remove(); });
  }

  root.addEventListener('pagehide', function () { clear(root.document); });
  root.QuantityAnnotations = { show: show, clear: clear, previewMs: previewMs, readingMs: readingMs };
})(window);
