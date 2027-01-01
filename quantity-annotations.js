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

  /* Retained-scene writes (Stage 2, 2026-12-31): the follow and
   * settle loops redraw these marks every animation frame, and
   * a style, dataset or attribute write whose value is already
   * in place still dirties the node's style — repaid as scene
   * recalculation at the next measurement. Every per-frame
   * write in this module goes through these guards, so a frame
   * in which a mark does not move writes nothing at all. What
   * is drawn is unchanged; only the redundant writes go. */
  function setStyleText(node, prop, text) {
    if (node.style[prop] !== text) node.style[prop] = text;
  }
  function setDataText(node, key, text) {
    if (node.dataset[key] !== text) node.dataset[key] = text;
  }
  function place(node, rect, origin) {
    setStyleText(node, 'left', rect.left - origin.left + 'px');
    setStyleText(node, 'top', rect.top - origin.top + 'px');
    setStyleText(node, 'width', rect.right - rect.left + 'px');
    setStyleText(node, 'height', rect.bottom - rect.top + 'px');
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

  function membershipCue(doc, mark) {
    var svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    var path = doc.createElementNS(svg.namespaceURI, 'path');
    svg.setAttribute('class', 'quantity-member-cue');
    svg.dataset.part = mark.label.dataset.part || 'whole';
    svg.appendChild(path);
    mark.cue = svg;
    return path;
  }

  // Rectangles describe runs of actual members, not the intervening
  // unrelated objects or empty space. Only the connector spans runs.
  function memberRuns(nodes) {
    var runs = [];
    nodes.map(function (node) { return node.getBoundingClientRect(); })
      .sort(function (a, b) { return a.top - b.top || a.left - b.left; })
      .forEach(function (box) {
        var last = runs[runs.length - 1];
        if (last && Math.abs(last.top - box.top) < 1 && box.left - last.right < box.width * .6) {
          last.right = box.right;
        } else {
          runs.push({ left: box.left, top: box.top, right: box.right, bottom: box.bottom });
        }
      });
    return runs.reduce(function (chunks, run) {
      var last = chunks[chunks.length - 1];
      if (last && Math.abs(last.left - run.left) < 1 && Math.abs(last.right - run.right) < 1 &&
          run.top > last.bottom && run.top - last.bottom < 21) {
        last.bottom = run.bottom;
      } else chunks.push(run);
      return chunks;
    }, []);
  }

  function drawMembership(grid, marks, paths, members, shown) {
    /* Board-relative: member rects are measured in the viewport and
     * drawn relative to the annotation layer's grid, so the same
     * renderer understands the garages and the cancellation
     * corridor between the counting lanes. Each constituent group
     * gets a local bracket around its actual members in whichever
     * region they currently occupy; no connector crosses a counting
     * lane. When the whole is split across garage + corridor its
     * spatial mark stands down and the rail equation (same colours)
     * carries the whole, while both parts stay annotated in place.
     * The member measurement here is deliberately live (not the
     * host's remembered layout): the membership marks TRACK their
     * members through flights via the follow loop, and a member
     * mid-flight stands wherever its animation has taken it —
     * a position no rest/slot geometry can know. */
    var origin = grid.getBoundingClientRect();
    if (!origin.width) return false;
    function inCorridor(node) {
      return !!(node && node.closest && node.closest('#corridor-pairs'));
    }
    var wholeSplit = members[0].some(inCorridor) &&
      members[0].some(function (node) { return node && !inCorridor(node); });
    var partEnd = -Infinity;
    marks.forEach(function (mark, i) {
      var whole = i === 0;
      var visible = (whole ? shown.whole && !wholeSplit : shown.parts);
      setStyleText(mark.cue, 'display', visible ? '' : 'none');
      setStyleText(mark.label, 'display', visible ? '' : 'none');
      setDataText(mark.cue, 'spatialHidden', String(!visible));
      setDataText(mark.label, 'spatialHidden', String(!visible));
      if (!visible) return;
      var nodes = members[i].filter(Boolean);
      var corridor = nodes.length && nodes.every(inCorridor);
      var rects = memberRuns(nodes);
      var width = VERTICAL_LABEL_WIDTH;
      var viewW = (grid.ownerDocument.defaultView || {}).innerWidth;
      /* Bracket side: whole above its members, stationary part
       * below, corridor part above (below would cross the paired
       * row). Labels ride the outer gutter for garage groups and
       * sit on the bracket for corridor groups, whose region spans
       * the full board width. */
      var above = whole || corridor;
      var ys = rects.map(function (r) {
        return (above ? r.top - 4 : r.bottom + 4) - origin.top;
      });
      var path = rects.map(function (r, index) {
        var l = r.left - origin.left + 1, rr = r.right - origin.left - 1;
        var edge = (above ? r.top : r.bottom) - origin.top;
        var h = ys[index];
        var tick = above ? 3 : -3;
        return 'M' + l + ' ' + (edge + tick) + ' V' + h + ' H' + rr +
          ' V' + (edge + tick);
      }).join(' ');
      var labelLeft, labelTop;
      if (corridor && rects.length) {
        var first = rects[0];
        labelLeft = Math.max(2 - origin.left,
          Math.min(first.left + (first.right - first.left) / 4 - origin.left - width / 2,
            (viewW || first.right) - 2 - width - origin.left));
        labelTop = ys[0] - LABEL_HEIGHT / 2;
      } else {
        var gutter = whole ? origin.width + 5 : -5;
        var y = ys.length ? (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2 : 10;
        if (!whole) {
          y = Math.max(y, partEnd + LABEL_HEIGHT + 3);
          partEnd = y;
        }
        labelLeft = whole ? gutter : gutter - width;
        if (viewW) {
          labelLeft = Math.max(2 - origin.left,
            Math.min(labelLeft, viewW - 2 - width - origin.left));
        }
        if (ys.length) {
          var min = Math.min.apply(null, ys.concat(y));
          var max = Math.max.apply(null, ys.concat(y));
          path += ' M' + gutter + ' ' + min + ' V' + max;
          path += ' M' + gutter + ' ' + y + ' H' +
            (whole ? labelLeft : labelLeft + width);
        }
        labelTop = y - LABEL_HEIGHT / 2;
      }
      if (paths[i].getAttribute('d') !== path) paths[i].setAttribute('d', path);
      place(mark.label,
        labelRect(origin.left + labelLeft, origin.top + labelTop, width), origin);
      if (i === 2) setDataText(mark.label, 'cancelled', String(corridor));
    });
    return true;
  }

  // Set once at problem initialization, not when a move's annotations appear.
  function reserveBoard(grid, maxQuantity, stripOnly) {
    var board = grid.closest('.quantities');
    var side = grid.closest('.side').classList.contains('right') ? 'right' : 'left';
    // The decomposition strip between this garage's objects and its
    // counting lane is reserved for every problem, however small:
    // a horizontal ones bond puts the whole chip (left garage) or
    // the part chips (right garage, ones row only) on the lane side
    // of the ones row, and without reserved space that chip lands
    // on the lane's interval bracket. Reserving from problem init
    // keeps the lane still while a move's annotations appear.
    board.dataset.annotationStrip = side;
    if (stripOnly) return;
    // Fewer than two complete tens cannot require a vertical tens bond.
    // Retain the full Increment 4 width for those small problems. This
    // is only a space-reservation optimization, not an eligibility rule.
    if (maxQuantity !== undefined && maxQuantity < 20) {
      delete board.dataset.annotationSide;
      return;
    }
    board.dataset.annotationSide = side;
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
    var membershipLanes = options && options.membershipLanes;
    var measureObjects = options && options.measureObjects;
    var marks = [whole].concat(parts);
    var membershipPaths = membershipLanes && marks.map(function (mark) { return membershipCue(doc, mark); });
    if (membershipLanes) layer.dataset.membershipLanes = '';
    var shown = { parts: false, whole: false };
    var frame = null;
    var trackingFlight = false;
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
    var row = board.nextElementSibling;
    if (summary && row && row.classList.contains('quantity-equation-row')) {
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
        node.style.visibility = 'hidden';
        rail.appendChild(node);
        railLabels.push({ node: node, whole: mark === whole });
        if (i < operators.length) {
          var separator = doc.createElement('span');
          separator.className = 'quantity-annotation-rail-separator';
          separator.textContent = operators[i];
          rail.appendChild(separator);
        }
      });
      row.appendChild(rail);
    }
    var headings = Array.from(board.querySelectorAll('.who, .bignum, .caption, .plus-badge, .minus-badge'));
    var controls = Array.from(doc.querySelectorAll('.quantity-equation-row, .caption-bar, .choice-row, .quest-footer'));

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

    function drawSpatial() {
      if (membershipLanes) {
        return members.every(function (nodes) {
          return nodes.every(function (node) { return node && node.isConnected; });
        }) && drawMembership(grid, marks, membershipPaths, members, shown);
      }
      if (trackingFlight || summary && options.ambiguous) return false;
      var present = retained ? objects.filter(function (node) { return board.contains(node); }) : objects;
      var rects = measureObjects ? measureObjects(present)
        : new Map(present.map(function (node) { return [node, node.getBoundingClientRect()]; }));
      function boxFor(nodes) {
        var boxes = nodes.map(function (node) { return rects.get(node); });
        if (!boxes.length || !boxes.every(function (r) { return r && r.width && r.height; })) return null;
        var box = bounds(boxes);
        var scoped = new Set(nodes);
        // A rectangle that includes another arithmetic quantity is
        // ambiguous, even if its label itself has room.
        if (summary && present.some(function (node) { return !scoped.has(node) && intersects(box, rects.get(node)); })) return null;
        return box;
      }
      var partMembers = retained ? [members[1]] : shown.parts ? members.slice(1) : [];
      var boxes = partMembers.map(boxFor);
      var showWhole = shown.whole && !retained;
      var wholeBox = showWhole ? boxFor(members[0]) : null;
      if ((showWhole && !wholeBox) || boxes.some(function (box, i) {
        return !box || boxes.slice(0, i).some(function (other) { return intersects(box, other); });
      })) return false;

      // The counting lanes are obstacles too: a spatial label must
      // never cover trail numbers, interval brackets or their
      // labels. The reserved annotation strip normally keeps the
      // whole/part chips clear; if geometry ever defeats it, the
      // rail equation carries the bond instead of overlapping.
      var lanes = Array.from(board.querySelectorAll('.count-lane'));
      var obstacles = Array.from(rects.values()).concat(headings.map(textRect),
        lanes.map(function (node) { return node.getBoundingClientRect(); }),
        controls.map(function (node) {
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
      function clampLabel(label) {
        var w = label.right - label.left;
        label.left = Math.max(2, Math.min(label.left, root.innerWidth - 2 - w));
        label.right = label.left + w;
        return label;
      }
      if (!boxes.every(function (box) {
        var label = clampLabel(partLabel(box, origin, axes, partsTop));
        if (!fits(label)) return false;
        labels.push(label);
        obstacles.push(label);
        return true;
      })) return false;

      var placement;
      if (wholeBox) {
        placement = wholePlacement(wholeBox, origin, axes);
        placement.label = clampLabel(placement.label);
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
      return true;
    }

    // Spatial marks only read while they have a safe rectangle; in
    // rail-only mode they stay out of the way (and unmeasured).
    function setSpatialVisible(visible) {
      parts.concat([whole]).forEach(function (mark) {
        setStyleText(mark.cue, 'display', visible &&
          mark.cue.dataset.spatialHidden !== 'true' ? '' : 'none');
        setStyleText(mark.label, 'display', visible &&
          mark.label.dataset.spatialHidden !== 'true' ? '' : 'none');
      });
    }

    function draw() {
      var spatial = drawSpatial();
      if (spatial) {
        setDataText(layer, 'placement', 'spatial');
        outlineMembers(false);
        setSpatialVisible(true);
        return true;
      }
      if (rail) {
        setDataText(layer, 'placement', 'rail');
        outlineMembers(!retained && !membershipLanes);
        setSpatialVisible(false);
        return true;
      }
      setSpatialVisible(false);
      return false;
    }

    /* Geometry invalidation: spatial marks are measured in viewport
     * coordinates and drawn relative to the host grid, so any later
     * layout change that moves members relative to that grid —
     * celebration compaction, corridor contraction, viewport resize
     * or rotation — invalidates the drawn coordinates. The view
     * therefore re-measures itself whenever the board's boxes change
     * size, instead of trusting callers to settle() after every
     * layout change (the celebration banner, for one, is shown after
     * the final settle in both quests). */
    var resizeObserver = null;
    var redrawFrame = null;
    var settleFrame = null;
    function redraw() {
      if (layer.isConnected && (shown.parts || shown.whole)) {
        setStyleText(layer, 'visibility', draw() ? '' : 'hidden');
      }
    }
    function scheduleRedraw() {
      if (redrawFrame !== null || !root.requestAnimationFrame) return;
      redrawFrame = root.requestAnimationFrame(function () {
        redrawFrame = null;
        redraw();
      });
    }
    function watchGeometry() {
      root.addEventListener('resize', scheduleRedraw);
      if (!root.ResizeObservers) return;
      resizeObserver =
        root.ResizeObservers.create('quantity-annotations', scheduleRedraw);
      if (!resizeObserver) return;
      var targets = [grid, board];
      Array.from(board.querySelectorAll('.side, .cancel-corridor, .corridor-pairs'))
        .forEach(function (node) { targets.push(node); });
      targets.forEach(function (node) {
        if (node) resizeObserver.observe(node);
      });
    }
    function unwatchGeometry() {
      root.removeEventListener('resize', scheduleRedraw);
      if (resizeObserver) resizeObserver.disconnect();
      resizeObserver = null;
      if (redrawFrame !== null) root.cancelAnimationFrame(redrawFrame);
      redrawFrame = null;
    }

    function stopFollowing() {
      if (frame !== null) root.cancelAnimationFrame(frame);
      frame = null;
      if (settleFrame !== null) root.cancelAnimationFrame(settleFrame);
      settleFrame = null;
    }

    function reveal(kind, settled) {
      stopFollowing();
      if (settled) trackingFlight = false;
      if (!layer.isConnected || shown[kind]) return false;
      var marks = kind === 'parts' ? parts : [whole];
      shown[kind] = true;
      if (!draw()) {
        shown[kind] = false;
        return false;
      }
      marks.forEach(function (mark) { layer.append(mark.cue, mark.label); });
      setDataText(layer, 'state', shown.parts && shown.whole ? 'complete' : kind);
      if (rail) {
        railLabels.forEach(function (entry) {
          setStyleText(entry.node, 'visibility', shown[entry.whole ? 'whole' : 'parts'] ? '' : 'hidden');
        });
        setDataText(rail, 'complete', String(shown.parts && shown.whole));
      }
      setStyleText(layer, 'visibility', '');
      return true;
    }

    function follow(flight) {
      trackingFlight = !!flight;
      stopFollowing();
      function followFrame() {
        if (!layer.isConnected) { frame = null; return; }
        setStyleText(layer, 'visibility', draw() ? '' : 'hidden');
        frame = root.requestAnimationFrame(followFrame);
      }
      followFrame();
    }

    function remove() {
      stopFollowing();
      unwatchGeometry();
      outlineMembers(false);
      layer.remove();
      views.delete(layer);
      if (rail) {
        rail.remove();
        views.delete(rail);
      }
    }

    // Keep the equation and the original stationary mark. Only that
    // constituent still has its complete membership after cancellation.
    function retain() {
      if (!rail) { remove(); return; }
      if (!layer.isConnected) return;
      retained = true;
      outlineMembers(false);
      [whole, parts[1]].forEach(function (mark) { mark.cue.remove(); mark.label.remove(); });
      follow(false);
    }

    function settle() {
      stopFollowing();
      redraw();
      /* The corridor's CSS transitions (450ms) can outlast the
       * move's settle budget (300ms manual / 140ms automatic), so
       * members may still be travelling when settle() is called.
       * Keep re-measuring while board animations/transitions run —
       * bounded, and only until they finish — so the final drawn
       * geometry is the settled geometry, not an intermediate one.
       * Later layout changes are covered by watchGeometry(). */
      if (!board.getAnimations || !root.requestAnimationFrame) return;
      var frames = 0;
      function watchSettling() {
        settleFrame = null;
        if (!layer.isConnected || frames++ > 180) return;
        var running = board.getAnimations({ subtree: true }).some(function (anim) {
          return anim.playState === 'running' && anim.effect &&
            anim.effect.target && !layer.contains(anim.effect.target);
        });
        if (!running) { redraw(); return; }
        redraw();
        settleFrame = root.requestAnimationFrame(watchSettling);
      }
      settleFrame = root.requestAnimationFrame(watchSettling);
    }

    (options && options.host || grid).appendChild(layer);
    watchGeometry();
    if (!reveal(initial)) { remove(); return null; }
    views.set(layer, remove);
    if (rail) views.set(rail, remove);
    return { layer: layer, reveal: reveal, follow: follow, remove: remove, retain: retain, settle: settle };
  }

  function move(event, grid, positions, source, presentation) {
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

    function settle() {
      if (view) view.settle();
    }

    function begin() {
      if (!host.isConnected) return null;
      view = render(event, compose ? 'parts' : 'whole', grid, {
        host: host, axis: axis || 'horizontal', ambiguous: !axis, summary: true, source: source,
        membershipLanes: presentation && presentation.membershipLanes,
        /* Optional host-supplied geometry: measureObjects(nodes)
         * -> Map(node -> rect). The addition host derives the
         * board objects' rects from its remembered layout plan
         * (its spatial draws happen with the board at rest), so
         * the draw costs no per-object layout reads. Hosts that
         * do not supply it keep live measurement. */
        measureObjects: presentation && presentation.measureObjects
      });
      if (view) return view.layer;
      remove();
      return null;
    }

    function follow(flight) {
      if (view) view.follow(flight);
    }

    function clearOfFooter() {
      if (root.__lastUserScrollAt && Date.now() - root.__lastUserScrollAt < 2500) return true;
      var doc = grid.ownerDocument;
      var footer = doc.querySelector('.quest-footer');
      var row = doc.querySelector('.quantity-equation-row');
      var footerRect = footer && footer.getBoundingClientRect();
      if (footerRect && footerRect.height) {
        var bottom = row ? row.getBoundingClientRect().bottom : grid.parentElement.getBoundingClientRect().bottom;
        var overlap = bottom - footerRect.top + 8;
        if (overlap > 0) root.scrollTo(0, root.scrollY + overlap);
      }
      return true;
    }

    async function finish(wait, auto, hold) {
      if (!view || !view.reveal(compose ? 'whole' : 'parts', true)) { remove(); return false; }
      if (hold) await wait(readingMs(auto));
      return view.layer.isConnected;
    }

    return { begin: begin, follow: follow, finish: finish, remove: remove, retain: retain, settle: settle, clearOfFooter: clearOfFooter };
  }

  function clear(doc) {
    doc.querySelectorAll('.quantity-annotations, .quantity-annotation-rail').forEach(function (layer) {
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
