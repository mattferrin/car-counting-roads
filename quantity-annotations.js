/* One view of a grouping relationship in either direction. Planned
 * slots determine the axis even while the objects are moving. */
(function (root) {
  'use strict';

  var LABEL_WIDTH = 26, VERTICAL_LABEL_WIDTH = 29, LABEL_HEIGHT = 18;
  var LANE_CLEARANCE = 8;

  function previewMs(auto) { return auto ? 140 : 500; }
  function readingMs(auto) { return auto ? 140 : 1500; }

  function intersects(a, b) {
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

  // Use intended logical slot membership; IDs are scoped to the current panel.
  // Return null for a genuinely ambiguous/unavailable arrangement rather than
  // inventing membership or selecting an axis by the quantity's numeric value.
  function orientationFor(event, positions) {
    if (!positions || event.parts.length !== 2) return null;
    var slots = new Map(positions.map(function (p) { return [String(p.id), p]; }));
    var boxes = event.parts.map(function (part) {
      var p = part.ids.map(function (id) { return slots.get(String(id)); });
      if (!p.length || p.some(function (v) { return !v; })) return null;
      return bounds(p.map(function (v) { return { left: v.x, right: v.x, top: v.y, bottom: v.y }; }));
    });
    if (boxes.some(function (b) { return !b; })) return null;
    var a = boxes[0], b = boxes[1];
    if (a.bottom < b.top || b.bottom < a.top) return 'vertical';
    if (a.top === a.bottom && b.top === b.bottom && a.top === b.top &&
        (a.right < b.left || b.right < a.left)) return 'horizontal';
    return null;
  }

  // One normalized primary/cross-axis representation. Positive cross axis
  // points from the parts-facing edge toward the whole-facing edge.
  function frameFor(axis, side) {
    var vertical = axis === 'vertical';
    var mirrored = vertical && side === 'left';
    function point(x, y) {
      return vertical ? [y, mirrored ? -x : x] : [x, y];
    }
    function inverse(u, v) {
      return vertical ? [mirrored ? -v : v, u] : [u, v];
    }
    function mapBox(box, fn) {
      var a = fn(box.left, box.top), b = fn(box.right, box.bottom);
      return { left: Math.min(a[0], b[0]), right: Math.max(a[0], b[0]),
        top: Math.min(a[1], b[1]), bottom: Math.max(a[1], b[1]) };
    }
    return {
      vertical: vertical,
      normalize: function (b) { return mapBox(b, point); },
      physical: function (b) { return mapBox(b, inverse); },
      primaryLabel: vertical ? LABEL_HEIGHT : LABEL_WIDTH,
      crossLabel: vertical ? VERTICAL_LABEL_WIDTH : LABEL_HEIGHT,
      partsEdge: vertical ? (side === 'left' ? 'right' : 'left') : 'top',
      wholeEdge: vertical ? (side === 'left' ? 'left' : 'right') : 'bottom'
    };
  }

  function labelRect(x, y, width, height) {
    return { left: x, top: y, right: x + (width || LABEL_WIDTH), bottom: y + (height || LABEL_HEIGHT) };
  }

  function partLabel(box, gridBox, frame, partsTop) {
    var b = frame.normalize(box), g = frame.normalize(gridBox);
    var edge = frame.vertical ? g.top - LANE_CLEARANCE : partsTop - 1;
    return frame.physical(labelRect((b.left + b.right - frame.primaryLabel) / 2,
      edge - frame.crossLabel, frame.primaryLabel, frame.crossLabel));
  }

  function wholePlacement(box, gridBox, frame) {
    var b = frame.normalize(box), g = frame.normalize(gridBox);
    var edge = frame.vertical ? g.bottom + LANE_CLEARANCE : b.bottom + 5;
    var label = labelRect((b.left + b.right - frame.primaryLabel) / 2,
      edge, frame.primaryLabel, frame.crossLabel);
    return {
      label: frame.physical(label),
      cue: frame.physical({ left: b.left, right: b.right, top: b.top, bottom: edge + 1 })
    };
  }

  function place(node, rect, origin) {
    node.style.left = rect.left - origin.left + 'px';
    node.style.top = rect.top - origin.top + 'px';
    node.style.width = rect.right - rect.left + 'px';
    node.style.height = rect.bottom - rect.top + 'px';
  }

  function textRect(node) {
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

  // Set once at problem initialization, not when a move's annotations appear.
  function reserveBoard(grid, maxQuantity) {
    var board = grid.closest('.quantities');
    // Fewer than two complete tens cannot require a vertical tens bond.
    // Retain the full Increment 4 width for those small problems. This
    // is only a space-reservation optimization, not an eligibility rule.
    if (maxQuantity !== undefined && maxQuantity < 20) {
      delete board.dataset.annotationSide;
      return;
    }
    board.dataset.annotationSide = grid.closest('.side').classList.contains('right') ? 'right' : 'left';
  }

  function show(event, initial, grid, options) {
    var doc = grid.ownerDocument;
    var layer = doc.createElement('div');
    layer.className = 'quantity-annotations';
    layer.setAttribute('aria-hidden', 'true');
    var side = grid.closest('.side').classList.contains('right') ? 'right' : 'left';
    var axis = options && options.axis || 'horizontal';
    var axes = frameFor(axis, side);
    layer.dataset.axis = axis;
    layer.dataset.annotationSide = side;
    var parts = event.parts.map(function (part) { return createMark(doc, part, 'part'); });
    var opened = options && options.opened;
    var spanning = parts.find(function (part) { return opened && part.quantity.eventId === opened; });
    if (spanning) {
      spanning.cue.className = 'quantity-annotation-member-bracket';
      // Preserve existing horizontal spanning-cue styling; vertical spans face the part label.
      if (axes.vertical) spanning.cue.dataset.edge = axes.partsEdge;
    }
    var whole = createMark(doc, event.whole, 'whole');
    whole.cue.dataset.edge = axes.wholeEdge;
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
      if (shown.parts && spanning) {
        var memberBox = boxes[parts.indexOf(spanning)];
        var members = new Set(spanning.quantity.ids.map(function (id) { return byId.get(String(id)); }));
        if (objects.some(function (node) { return !members.has(node) && intersects(memberBox, rects.get(node)); })) return false;
      }

      var obstacles = Array.from(rects.values()).concat(headings.map(textRect), controls.map(function (node) {
        return node.getBoundingClientRect();
      }));
      function fits(label) {
        return label.left >= 2 && label.right <= root.innerWidth - 2 &&
          label.top >= 0 && label.bottom <= root.innerHeight &&
          !obstacles.some(function (r) { return intersects(label, r); });
      }
      var origin = grid.getBoundingClientRect();
      var labels = [];
      var partsTop = boxes.reduce(function (top, box) { return Math.min(top, box.top); }, Infinity);
      if (!boxes.every(function (box) {
        var label = partLabel(box, origin, axes, partsTop);
        if (!fits(label)) return false;
        labels.push(label);
        obstacles.push(label);
        return true;
      })) return false;

      var placement;
      if (wholeBox) {
        placement = wholePlacement(wholeBox, origin, axes);
        if (!fits(placement.label)) return false;
      }
      boxes.forEach(function (box, i) {
        var cueBox = box;
        if (parts[i] === spanning) {
          if (axes.vertical) {
            // Span the actual original membership, opening the cue toward the
            // opposite side, rather than outlining only the surviving rows.
            cueBox = axes.physical((function (b) {
              return { left: b.left + 1, right: b.right - 1, top: b.top, bottom: b.bottom };
            })(axes.normalize(box)));
          } else {
            cueBox = { left: box.left + 3, right: box.right - 3, top: box.top, bottom: box.bottom + 1 };
          }
        }
        place(parts[i].cue, cueBox, origin);
        place(parts[i].label, labels[i], origin);
      });
      if (placement) {
        place(whole.cue, placement.cue, origin);
        place(whole.label, placement.label, origin);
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
        if (options && options.host) { shown[kind] = false; return false; }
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

    (options && options.host || grid).appendChild(layer);
    if (!reveal(initial)) { remove(); return null; }
    return { layer: layer, reveal: reveal, follow: follow, remove: remove };
  }

  function sequence(events, grid, positions) {
    var render = this.show;
    var axes = events.map(function (event) { return orientationFor(event, positions); });
    var host = null, view = null;
    if (events.length > 1) {
      host = grid.ownerDocument.createElement('div');
      host.className = 'quantity-annotation-sequence';
      grid.appendChild(host);
    }

    function showStep(index, opened) {
      if (host && !host.isConnected) return false;
      var event = events[index];
      var first = event.direction === 'compose' ? 'parts' : 'whole';
      // An unsupported arrangement retains the old behavior; explicitly mark
      // it as legacy so acceptance tests cannot mistake it for vertical support.
      view = render(event, first, grid, { host: host, opened: opened, axis: axes[index] || 'horizontal' });
      if (view && !axes[index]) view.layer.dataset.legacyAxis = '';
      return !!view;
    }

    function completeStep(index) {
      return view && view.reveal(events[index].direction === 'compose' ? 'whole' : 'parts');
    }

    function remove() {
      if (view) view.remove();
      if (host) host.remove();
    }

    function begin() {
      if (showStep(0)) return view.layer;
      remove();
      return null;
    }

    function follow() {
      if (view) view.follow();
    }

    function clearOfFooter() {
      if (!host) return false;
      var footer = grid.ownerDocument.querySelector('.quest-footer');
      var footerRect = footer && footer.getBoundingClientRect();
      if (footerRect && footerRect.height) {
        var overlap = grid.parentElement.getBoundingClientRect().bottom - footerRect.top + 8;
        if (overlap > 0) root.scrollTo(0, root.scrollY + overlap);
      }
      return true;
    }

    async function finish(wait, auto, holdFinal, separated) {
      if (!completeStep(0)) { remove(); return false; }
      for (var i = 1; i < events.length; i++) {
        await wait(readingMs(auto));
        if (!view.layer.isConnected) { remove(); return false; }
        view.remove();
        if (!showStep(i, separated ? events[i - 1].id : null) || !completeStep(i)) {
          remove();
          return false;
        }
      }
      if (holdFinal) await wait(readingMs(auto));
      return view.layer.isConnected;
    }

    return { begin: begin, follow: follow, finish: finish, remove: remove, clearOfFooter: clearOfFooter };
  }

  function clear(doc) {
    doc.querySelectorAll('.quantity-annotation-sequence, .quantity-annotations')
      .forEach(function (layer) { layer.remove(); });
  }

  root.addEventListener('pagehide', function () { clear(root.document); });
  root.QuantityAnnotations = { show: show, sequence: sequence, clear: clear, previewMs: previewMs, readingMs: readingMs,
    orientationFor: orientationFor, reserveBoard: reserveBoard };
})(window);
