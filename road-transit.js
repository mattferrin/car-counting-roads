/* Shared road transit: the DOM half of road movement, used identically
 * by Explore and both Solve quests. Two responsibilities:
 *
 * 1. Scene facades. Gate artwork is a separate decorative layer
 *    (z 61: above travelers at 60, below counting lanes at 65 and
 *    below controls), JS-positioned exactly over each gate slot or
 *    Explore road-control, so the scenery persists when a control is
 *    hidden and travelers pass visibly through the masked arch and
 *    briefly behind the roof. Slots are measured, never assumed.
 *
 * 2. Unit animation. Each real unit (or an aria-hidden transit clone
 *    in Explore) travels its RoadMotion route as sampled WAAPI
 *    keyframes — the same animation contract the quests already use,
 *    so landed/finished promises, interruption and reduced-motion
 *    behaviour are preserved. Convoys stagger inside one budget;
 *    a unit scales uniformly only while inside a facade whose clear
 *    aperture is narrower than the unit, and is full size at parking.
 *
 * This module knows no arithmetic, operation, mode or theme. */
(function (root, factory) {
  var api = factory(typeof module === 'object' && module.exports
    ? require('./road-motion.js') : root.RoadMotion);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RoadTransit = api;
})(typeof globalThis === 'object' ? globalThis : this, function (RoadMotion) {
  'use strict';

  /* Clear arch opening in the gate art: x 79..116 of a 195-wide
   * viewBox, opening top at y ~30.5 of 104. */
  var APERTURE_FRACTION = 37 / 195;
  var OPEN_TOP_FRACTION = 30.5 / 104;

  function createScene(host, slots) {
    var doc = host.ownerDocument;
    var layer = doc.createElement('div');
    layer.className = 'road-facade-layer';
    layer.setAttribute('aria-hidden', 'true');
    var gates = slots.map(function (slot) {
      var el = doc.createElement('div');
      el.className = 'road-facade road-facade--' + slot.art;
      el.dataset.roadGate = slot.key;
      layer.appendChild(el);
      return { key: slot.key, slot: slot.element, el: el };
    });
    host.appendChild(layer);

    /* Full-height road extension (Matt, 2026-12-20): the two lanes
     * run the whole page, top to bottom, behind everything, so
     * entering/leaving units travel a real road from the page edge.
     * The surface stops below the holiday garland (never drawn
     * through the lights) and fades at both ends; travellers pass
     * behind the garland layer itself. One extension per scene,
     * aligned to the measured down/up gate axes. */
    var extension = null, extensionLanes = {};
    if (doc.body) {
      extension = doc.createElement('div');
      extension.className = 'road-extension-layer';
      extension.setAttribute('aria-hidden', 'true');
      ['down', 'up'].forEach(function (key) {
        var lane = doc.createElement('div');
        lane.className = 'road-extension-lane';
        lane.dataset.roadLane = key;
        extension.appendChild(lane);
        extensionLanes[key] = lane;
      });
      doc.body.appendChild(extension);
    }
    /* Retained-scene writes (Stage 2, 2026-12-31): a sync whose
     * measured geometry is already written writes nothing —
     * an unchanged style value still dirties the node's style,
     * and on the Solve scene that dirt is repaid as a whole-
     * scene recalculation at the next measurement. The writes
     * below land exactly the values they always landed; only
     * the redundant ones are skipped. */
    function setStyleText(node, prop, text) {
      if (node.style[prop] !== text) node.style[prop] = text;
    }
    function syncExtension() {
      if (!extension) return null;
      var view = doc.defaultView;
      var scrollX = view ? view.scrollX || 0 : 0;
      var scrollY = view ? view.scrollY || 0 : 0;
      var garland = doc.querySelector('.holiday-garland');
      var top = garland
        ? garland.getBoundingClientRect().bottom + scrollY : 0;
      /* Measure the page WITHOUT the extension: lanes sized from a
       * scrollHeight that already includes them feed back through
       * the body ResizeObserver — each sync can ratchet the page
       * taller, and adding vehicles (more syncs, taller garages)
       * made the roads run thousands of px past the footer on
       * device (Matt, 2026-12-20). Hidden, scrollHeight is the
       * real content height; the layer is then clipped to exactly
       * that, so the extension can never add scroll height. */
      extension.style.display = 'none';
      /* Body rect, not scrollHeight: scrollHeight also counts
       * absolutely-positioned overlays (departure marks, travellers
       * mid-exit, the extension itself), so a sync mid-move could
       * bake a transient overlay into the lane height. The body
       * box is in-flow content only (footer spacer included). */
      var height = doc.body
        ? Math.floor(doc.body.getBoundingClientRect().bottom + scrollY)
        : Math.floor(doc.documentElement
          ? doc.documentElement.scrollHeight : 0);
      extension.style.display = '';
      extension.style.height = height + 'px';
      ['down', 'up'].forEach(function (key) {
        var gate = gates.find(function (g) { return g.key === key; });
        var lane = extensionLanes[key];
        if (!gate || !lane) return;
        var r = gate.slot.getBoundingClientRect();
        if (!r.width) { setStyleText(lane, 'display', 'none'); return; }
        setStyleText(lane, 'display', '');
        setStyleText(lane, 'left', (r.left + r.width / 2 + scrollX - 18) + 'px');
        setStyleText(lane, 'top', top + 'px');
        setStyleText(lane, 'height', Math.max(0, Math.floor(height - top)) + 'px');
      });
      return height;
    }

    /* The last sync's measured inputs (Stage 2): when a sync
     * finds every input standing where the last sync left it,
     * the extension measure — which hides the layer to read
     * the body, forcing a full-page style and layout pass —
     * is skipped entirely. Garage growth, scrolling, garland
     * insertion and window resizes all move at least one
     * input, so a genuine change still measures in the same
     * sync that observes it. */
    var lastSyncKey = null;
    function sync() {
      /* Measure against the layer itself: its containing block is the
       * nearest positioned ancestor, which need not be the host. */
      var layerRect = layer.getBoundingClientRect();
      var rects = gates.map(function (gate) {
        return gate.slot.getBoundingClientRect();
      });
      gates.forEach(function (gate, i) {
        var r = rects[i];
        setStyleText(gate.el, 'left', (r.left - layerRect.left) + 'px');
        setStyleText(gate.el, 'top', (r.top - layerRect.top) + 'px');
        setStyleText(gate.el, 'width', r.width + 'px');
        setStyleText(gate.el, 'height', r.height + 'px');
      });
      if (extension) {
        var view = doc.defaultView;
        var scrollYNow = view ? view.scrollY || 0 : 0;
        var garland = doc.querySelector('.holiday-garland');
        /* The body height the extension currently stands at,
         * read with the layer visible: the layer is absolutely
         * positioned, so it cannot inflate the body's own box,
         * and a visible read that matches the applied height
         * proves the hidden re-measure would land on the same
         * value. (If a browser ever did let the layer feed the
         * body box — the 2026-12-20 ratchet — the visible read
         * would disagree with the applied height on every sync
         * and the full measure would run every time, exactly
         * as it did before this guard.) */
        var bodyBottom = doc.body
          ? Math.floor(doc.body.getBoundingClientRect().bottom + scrollYNow)
          : -1;
        var key = [
          view ? view.scrollX || 0 : 0, scrollYNow,
          garland ? garland.getBoundingClientRect().bottom : -1,
          bodyBottom
        ].concat(rects.map(function (r) {
          return [r.left, r.top, r.width, r.height].join('/');
        })).join('|');
        if (key === lastSyncKey) return;
        var applied = syncExtension();
        lastSyncKey = applied === null || bodyBottom === applied
          ? key : null;
        return;
      }
      syncExtension();
    }

    /* Measured portal for a gate key, in viewport coordinates (the
     * same space adapters measure unit rects in). */
    function portal(key) {
      sync();
      var gate = gates.find(function (g) { return g.key === key; });
      if (!gate) return null;
      var r = gate.el.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return {
        x: r.left + r.width / 2,
        top: r.top, bottom: r.top + r.height,
        left: r.left, right: r.left + r.width,
        aperture: r.width * APERTURE_FRACTION,
        openTop: r.top + r.height * OPEN_TOP_FRACTION
      };
    }

    sync();
    /* Layout above/around the seam can settle after first sync
     * (fonts, banners, garage growth); keep facades glued to their
     * slots whenever host or slot geometry changes. */
    var view = doc.defaultView;
    if (view && view.requestAnimationFrame) {
      view.requestAnimationFrame(sync);
    }
    if (view && view.ResizeObservers) {
      var observer = view.ResizeObservers.create('road-scene', sync);
      if (observer) {
        observer.observe(host);
        gates.forEach(function (gate) { observer.observe(gate.slot); });
        /* Garland insertion / page growth shifts the scene without
         * resizing host or slots; body growth is the signal. */
        if (doc.body) observer.observe(doc.body);
      }
    }
    if (view && view.addEventListener) {
      view.addEventListener('load', sync);
    }
    return { layer: layer, sync: sync, portal: portal };
  }

  function smoothstep(t) {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  }

  /* Uniform scale for a unit at a route point: full size except while
   * passing through a facade narrower than the unit, ramping over
   * 18px either side of the facade band so there is no pop. */
  function scaleAt(point, width, portals) {
    var scale = 1;
    (portals || []).forEach(function (portal) {
      if (!portal.aperture || width <= portal.aperture) return;
      var fit = Math.max(0.4, (portal.aperture - 2) / width);
      var inside = Math.min(point.y - portal.top, portal.bottom - point.y);
      var ramp = smoothstep((inside + 18) / 18);
      scale = Math.min(scale, 1 - (1 - fit) * ramp);
    });
    return scale;
  }

  var SAMPLES = 28;

  /* Route fraction at which a traveller has perceptibly LEFT: its
   * centre beyond the far edge of the last arch it crosses, in its
   * direction of travel. No arch (corridor approach): halfway.
   * Departure places stay marked/reserved until this point, then
   * collapse — mirror of the marked destination on entry. */
  function clearFraction(route, portals, direction) {
    if (!portals || !portals.length) return 0.5;
    var edge = direction === 'down'
      ? Math.max.apply(null, portals.map(function (p) { return p.bottom; }))
      : Math.min.apply(null, portals.map(function (p) { return p.top; }));
    for (var s = 0; s <= SAMPLES; s++) {
      var t = s / SAMPLES;
      var p = RoadMotion.sample(route, t);
      if (direction === 'down' ? p.y >= edge : p.y <= edge) return t;
    }
    return 1;
  }

  /* Inverse of ease-in-out (cubic-bezier .42,0,.58,1): the wall-time
   * fraction at which eased progress reaches `progress`, so a
   * setTimeout lands on the same route point the eye sees. */
  function easeInOutTimeFor(progress) {
    if (progress <= 0) return 0;
    if (progress >= 1) return 1;
    var lo = 0, hi = 1;
    for (var i = 0; i < 24; i++) {
      var t = (lo + hi) / 2;
      var u = 1 - t;
      var y = 3 * u * t * t + t * t * t; /* bezier y with y1=0,y2=1 */
      if (y < progress) lo = t; else hi = t;
    }
    var s = (lo + hi) / 2, v = 1 - s;
    return 3 * v * v * s * 0.42 + 3 * v * s * s * 0.58 + s * s * s;
  }

  /* A WAAPI animation's finished promise settles on completion or
   * cancellation, but NOT while its timeline is paused — and WebKit
   * can leave a timeline paused after an interruption (app switch,
   * system gesture, a flight created while the page was hidden),
   * which stranded a Solve Power flight on device (2026-12-22: the
   * final +3 of 74 + 9 sat staged forever, every control dead).
   * boundedFinished races the promise against the animation's own
   * scheduled end plus a grace: at the bound it tries finish() —
   * which applies the final keyframe, so landing measurements still
   * read the destination — and resolves regardless. It never hangs
   * and never rejects. */
  var FINISH_GRACE_MS = 350;
  function boundedFinished(anim, budgetMs) {
    if (!anim || !anim.finished) return Promise.resolve();
    return new Promise(function (resolve) {
      var settled = false;
      function settle() { if (!settled) { settled = true; resolve(); } }
      anim.finished.then(settle, settle);
      setTimeout(function () {
        /* Never resurrect a cancelled animation. Landing adapters
         * cancel a unit's transit fill before writing its canonical
         * slot transform (see cancelAnimations), which leaves the
         * animation idle; finish() on an idle animation re-attaches
         * it in the finished state, re-applying its fill-forwards
         * final keyframe over the slot transform indefinitely.
         * That race fired whenever this bound landed after the
         * adapter's cancel — i.e. for the later-staggered units of
         * a group flight (device 2026-12-22, Power subtraction
         * 12 - 4: the second cancelled pair's cars stayed pinned a
         * flight's height below their corridor slots, one of them
         * inside the Power panel, and the stage-2 bridging
         * annotation box stretched down to meet it). Only an
         * animation this flight still owns (running, paused or
         * pending) may be finished at the bound. */
        try {
          if (anim.finish && anim.playState !== 'idle') anim.finish();
        } catch (e) {}
        settle();
      }, Math.max(0, budgetMs || 0));
    });
  }

  /* Animate units along their routes.
   * units: [{node, from:{x,y}, to:{x,y}, width}] — centres in viewport
   * coordinates; each node's layout box is its source box, so the
   * transform is centre-to-centre and the final keyframe lands exactly
   * on the destination centre at full size.
   * opts: {laneX, portals, direction, duration, delay, reduced,
   *        easing, onArrive(unit), onClear(unit)} — onClear fires
   *        once when the unit has perceptibly left (through its
   *        arch), or on arrival if that never happens first.
   * Returns {finished, anims}. `finished` resolves on completion,
   * cancellation, missing WAAPI or reduced motion, and — via
   * boundedFinished — even if a timeline pauses past its scheduled
   * end; it never hangs and never rejects. */
  function animateUnits(units, opts) {
    var options = opts || {};
    var duration = options.duration || 0;
    var delay = options.delay || 0;
    var anims = [];
    if (!units.length || options.reduced || !duration) {
      units.forEach(function (unit) {
        if (options.onClear) options.onClear(unit);
        if (options.onArrive) options.onArrive(unit);
      });
      return { finished: Promise.resolve('completed'), anims: anims };
    }
    var timing = RoadMotion.schedule(units.length, duration);
    var jobs = units.map(function (unit, i) {
      /* A portal that layout shift left outside this unit's span is
       * dropped, never fatal: route() rightly rejects fake detours,
       * but aborting the whole move over one shifted gate froze
       * Explore controls on the previous state (device, 2026-12-20).
       * Adapters measure in one frame; this is the safety net. */
      var lo = Math.min(unit.from.y, unit.to.y);
      var hi = Math.max(unit.from.y, unit.to.y);
      var portals = (options.portals || []).filter(function (portal) {
        return portal && portal.bottom > lo && portal.top < hi;
      });
      var route = RoadMotion.route(unit.from, unit.to, options.laneX,
        portals, options.direction);
      var frames = [];
      for (var s = 0; s <= SAMPLES; s++) {
        var t = s / SAMPLES;
        var p = RoadMotion.sample(route, t);
        var scale = s === SAMPLES ? 1 : scaleAt(p, unit.width || 0, portals);
        frames.push({
          transform: 'translate(' + (p.x - unit.from.x) + 'px,' +
            (p.y - unit.from.y) + 'px) scale(' + scale + ')',
          offset: t
        });
      }
      var anim = null;
      if (unit.node.animate) {
        anim = unit.node.animate(frames, {
          duration: timing[i].duration,
          delay: delay + timing[i].delay,
          easing: options.easing || 'ease-in-out',
          /* Fill both ways: during the telegraph/counting delay the
           * unit holds its first (source) keyframe instead of falling
           * back to its underlying style, so a waiting traveller can
           * never paint somewhere other than its marked place. The
           * forwards fill is cancelled on landing (cancelAnimations). */
          fill: 'both'
        });
        anims.push(anim);
      } else {
        unit.node.style.transform = frames[frames.length - 1].transform;
      }
      var cleared = false;
      function clear() {
        if (cleared) return;
        cleared = true;
        if (options.onClear) options.onClear(unit);
      }
      if (options.onClear) {
        var cf = clearFraction(route, portals, options.direction);
        var at = delay + timing[i].delay +
          timing[i].duration * easeInOutTimeFor(cf);
        setTimeout(clear, Math.max(0, at));
      }
      var done = boundedFinished(anim,
        delay + timing[i].delay + timing[i].duration + FINISH_GRACE_MS);
      return done.then(function () {
        clear();
        if (options.onArrive) options.onArrive(unit);
      });
    });
    return {
      finished: Promise.all(jobs).then(function () { return 'completed'; }),
      anims: anims
    };
  }

  /* Cancel a node's WAAPI animations (never CSS animations).
   * Road travel fills forwards so the unit holds its destination
   * through landing measurement and pair holds — but that fill
   * would override the canonical slot transform forever after
   * (Matt device bug 2026-12-20: 33 transferred cars stranded at
   * the top of the page, canonical places empty). Every adapter
   * MUST cancel transit animations once the unit is landed and
   * its canonical transform is about to be written. */
  function cancelAnimations(node) {
    if (!node || !node.getAnimations) return;
    node.getAnimations().forEach(function (anim) {
      if (anim.constructor && anim.constructor.name === 'CSSAnimation') return;
      try { anim.cancel(); } catch (e) {}
    });
  }

  /* One scene per board, created from its [data-road-gate] slots and
   * re-synced on every call (layouts move the seam as garages grow). */
  var scenes = new WeakMap();
  function sceneFor(board) {
    if (!board || !board.querySelectorAll) return null;
    var scene = scenes.get(board);
    if (!scene) {
      var slots = Array.prototype.map.call(
        board.querySelectorAll('[data-road-gate]'), function (el) {
          return { key: el.dataset.roadGate, element: el, art: 'mid' };
        });
      if (!slots.length) return null;
      scene = createScene(board, slots);
      scenes.set(board, scene);
    }
    scene.sync();
    return scene;
  }

  return { createScene: createScene, sceneFor: sceneFor,
           animateUnits: animateUnits,
           boundedFinished: boundedFinished,
           scaleAt: scaleAt,
           clearFraction: clearFraction,
           cancelAnimations: cancelAnimations,
           APERTURE_FRACTION: APERTURE_FRACTION,
           OPEN_TOP_FRACTION: OPEN_TOP_FRACTION };
});
