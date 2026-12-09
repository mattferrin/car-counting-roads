/* One view of a grouping relationship in either direction. Planned
 * slots determine the axis even while the objects are moving. */
(function (root) {
  'use strict';

  var LABEL_WIDTH = 26, VERTICAL_LABEL_WIDTH = 29, LABEL_HEIGHT = 18;
  var LANE_CLEARANCE = 8;
  var views = new WeakMap();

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
    layer.dataset.axis = options && options.ambiguous ? 'mixed' : axis;
    layer.dataset.annotationSide = side;
    var parts = event.parts.map(function (part) { return createMark(doc, part, 'part'); });
    var whole = createMark(doc, event.whole, 'whole');
    parts.forEach(function (mark, i) { mark.label.dataset.part = i; });
    whole.cue.dataset.edge = axes.wholeEdge;
    var shown = { parts: false, whole: false };
    var frame = null;
    var trackingFlight = false;
    var spatialRects = [];
    var retained = false;
    var summary = options && options.summary;
    var board = grid.closest('.quantities');
    var objects = Array.from(board.querySelectorAll('.grid .obj'));
    var memberNodes = new Map(Array.from(grid.querySelectorAll('.obj'), function (node) {
      return [node.dataset.id, node];
    }));
    if (options && options.source) {
      Array.from(options.source.querySelectorAll('.obj')).forEach(function (node) {
        memberNodes.set(node.dataset.id, node);
      });
      trackingFlight = true;
    }
    var members = [whole].concat(parts).map(function (mark) {
      return mark.quantity.ids.map(function (id) { return memberNodes.get(String(id)); });
    });
    var rail, railLabels = [];
    if (summary) {
      rail = doc.createElement('span');
      rail.className = 'quantity-annotation-rail';
      // The rail is an independent equation: its own label nodes, so it
      // can stay visible alongside the spatial marks instead of
      // borrowing (and repositioning) them. Subtraction reads
      // whole − moving = stationary.
      var equation = event.direction === 'compose' ? [parts[0], parts[1], whole] : [whole, parts[1], parts[0]];
      var operators = event.direction === 'compose' ? ['+', '='] : ['−', '='];
      equation.forEach(function (mark, i) {
        var node = doc.createElement('span');
        node.className = 'quantity-annotation-rail-label';
        node.dataset.quantity = mark === whole ? 'whole' : 'part';
        if (mark !== whole) node.dataset.part = parts.indexOf(mark);
        node.textContent = mark.quantity.value;
        node.style.left = (3 + 39 * i) + 'px';
        node.style.top = '3px';
        node.style.width = '26px';
        node.style.height = '18px';
        node.style.visibility = 'hidden';
        rail.appendChild(node);
        railLabels.push({ node: node, whole: mark === whole });
      });
      operators.forEach(function (sign, i) {
        var separator = doc.createElement('span');
        separator.className = 'quantity-annotation-rail-separator';
        separator.textContent = sign;
        separator.style.left = (30 + 39 * i) + 'px';
        rail.appendChild(separator);
      });
      layer.appendChild(rail);
    }
    var headings = Array.from(board.querySelectorAll('.who, .bignum, .caption, .plus-badge, .minus-badge'));
    var controls = Array.from(doc.querySelectorAll('.caption-bar, .choice-row, .quest-footer'));

    var outline = null;
    function outlineMembers(showOutline) {
      var state = !showOutline ? null : shown.parts ? 'parts' : 'whole';
      if (outline === state) return;
      outline = state;
      members[0].forEach(function (node) {
        if (node) delete node.dataset.bondMember;
      });
      if (!state) return;
      (state === 'parts' ? members.slice(1) : [members[0]]).forEach(function (nodes, index) {
        nodes.forEach(function (node) {
          if (node && node.isConnected) node.dataset.bondMember = state === 'parts' ? String(index) : 'whole';
        });
      });
    }

    // The rail is drawn independently of the spatial marks, on its
    // own label nodes, and pushed below any spatial label so the two
    // never overlap. It stays visible whenever it fits.
    function drawRail() {
      var origin = grid.getBoundingClientRect();
      var footer = doc.querySelector('.quest-footer');
      var footerTop = footer && footer.getBoundingClientRect().top;
      var limit = footerTop > 0 ? Math.min(root.innerHeight, footerTop) : root.innerHeight;
      var top = Math.max(2, Math.min(origin.bottom + 7, limit - 26));
      if (spatialRects.length) {
        top = Math.max(top, Math.max.apply(null, spatialRects.map(function (r) { return r.bottom; })) + 7);
      }
      if (top + 24 > limit) { layer.dataset.rail = ''; return false; }
      var left = Math.max(2, Math.min((origin.left + origin.right - 110) / 2, root.innerWidth - 112));
      place(rail, labelRect(left, top, 110, 24), origin);
      railLabels.forEach(function (entry) {
        entry.node.style.visibility = entry.whole ? (shown.whole ? '' : 'hidden')
          : (shown.parts ? '' : 'hidden');
      });
      layer.dataset.rail = 'true';
      return true;
    }

    function drawSpatial() {
      spatialRects = [];
      if (trackingFlight || summary && options.ambiguous) return false;
      var rects = new Map(objects.map(function (node) { return [node, node.getBoundingClientRect()]; }));
      function boxFor(nodes) {
        var boxes = nodes.map(function (node) { return rects.get(node); });
        if (!boxes.length || !boxes.every(function (r) { return r && r.width && r.height; })) return null;
        var box = bounds(boxes);
        var scoped = new Set(nodes);
        // A rectangle that includes another arithmetic quantity is
        // ambiguous, even if its label itself has room.
        if (summary && objects.some(function (node) { return !scoped.has(node) && intersects(box, rects.get(node)); })) return null;
        return box;
      }
      var boxes = shown.parts ? members.slice(1).map(boxFor) : [];
      var wholeBox = shown.whole ? boxFor(members[0]) : null;
      if ((shown.whole && !wholeBox) || boxes.some(function (box, i) {
        return !box || boxes.slice(0, i).some(function (other) { return intersects(box, other); });
      })) return false;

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
        place(parts[i].cue, box, origin);
        place(parts[i].label, labels[i], origin);
      });
      if (placement) {
        place(whole.cue, placement.cue, origin);
        place(whole.label, placement.label, origin);
      }
      spatialRects = labels.slice();
      if (placement) spatialRects.push(placement.label);
      return true;
    }

    // Spatial marks only read while they have a safe rectangle; in
    // rail-only mode they stay out of the way (and unmeasured).
    function setSpatialVisible(visible) {
      parts.concat([whole]).forEach(function (mark) {
        mark.cue.style.display = visible ? '' : 'none';
        mark.label.style.display = visible ? '' : 'none';
      });
    }

    function draw() {
      // A retained equation no longer tracks geometry: only the rail.
      if (retained) {
        if (summary && rail) drawRail();
        layer.dataset.placement = 'rail';
        return true;
      }
      var spatial = drawSpatial();
      var railOk = !!summary && !!rail && drawRail();
      if (spatial) {
        layer.dataset.placement = 'spatial';
        outlineMembers(false);
        setSpatialVisible(true);
        return true;
      }
      if (railOk) {
        layer.dataset.placement = 'rail';
        outlineMembers(true);
        setSpatialVisible(false);
        return true;
      }
      setSpatialVisible(false);
      layer.dataset.rail = '';
      return false;
    }

    function stopFollowing() {
      if (frame !== null) root.cancelAnimationFrame(frame);
      frame = null;
    }

    function reveal(kind, settled) {
      stopFollowing();
      if (settled) trackingFlight = false;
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
      if (rail) rail.dataset.complete = String(shown.parts && shown.whole);
      layer.style.visibility = '';
      return true;
    }

    function follow(flight) {
      trackingFlight = !!flight;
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
      outlineMembers(false);
      layer.remove();
      views.delete(layer);
    }

    // Keep only the equation after the objects it annotated are gone:
    // drop every spatial mark, stop tracking geometry, leave the rail.
    function retain() {
      if (!rail) { remove(); return; }
      stopFollowing();
      outlineMembers(false);
      retained = true;
      parts.concat([whole]).forEach(function (mark) { mark.cue.remove(); mark.label.remove(); });
      layer.dataset.placement = 'rail';
      layer.dataset.rail = 'true';
      rail.dataset.complete = 'true';
      railLabels.forEach(function (entry) { entry.node.style.visibility = ''; });
    }

    (options && options.host || grid).appendChild(layer);
    if (!reveal(initial)) { remove(); return null; }
    views.set(layer, remove);
    return { layer: layer, reveal: reveal, follow: follow, remove: remove, retain: retain };
  }

  function move(event, grid, positions, source) {
    var render = this.show;
    var axis = orientationFor(event, positions);
    var host = grid.ownerDocument.createElement('div');
    host.className = 'quantity-annotation-sequence';
    grid.appendChild(host);
    var view;
    var compose = event.direction === 'compose';

    function remove() {
      if (view) view.remove();
      host.remove();
    }

    function retain() {
      if (view) view.retain();
    }

    function begin() {
      if (!host.isConnected) return null;
      view = render(event, compose ? 'parts' : 'whole', grid, {
        host: host, axis: axis || 'horizontal', ambiguous: !axis, summary: true, source: source
      });
      if (view) return view.layer;
      remove();
      return null;
    }

    function follow(flight) {
      if (view) view.follow(flight);
    }

    function clearOfFooter() {
      var footer = grid.ownerDocument.querySelector('.quest-footer');
      var footerRect = footer && footer.getBoundingClientRect();
      if (footerRect && footerRect.height) {
        var overlap = grid.parentElement.getBoundingClientRect().bottom - footerRect.top + 8;
        if (overlap > 0) root.scrollTo(0, root.scrollY + overlap);
      }
      return true;
    }

    async function finish(wait, auto, hold) {
      if (!view || !view.reveal(compose ? 'whole' : 'parts', true)) { remove(); return false; }
      if (hold) await wait(readingMs(auto));
      return view.layer.isConnected;
    }

    return { begin: begin, follow: follow, finish: finish, remove: remove, retain: retain, clearOfFooter: clearOfFooter };
  }

  function clear(doc) {
    doc.querySelectorAll('.quantity-annotations').forEach(function (layer) {
      var remove = views.get(layer);
      if (remove) remove();
      else layer.remove();
    });
    doc.querySelectorAll('.quantity-annotation-sequence').forEach(function (host) { host.remove(); });
  }

  root.addEventListener('pagehide', function () { clear(root.document); });
  root.QuantityAnnotations = { show: show, move: move, clear: clear, previewMs: previewMs, readingMs: readingMs,
    orientationFor: orientationFor, reserveBoard: reserveBoard };
})(window);
