/* Word Solve — the decoding TRACE (split from
 * reading-decode.js at the size cap, in the
 * reading-guide.js shape): the glowing dot that draws
 * little hop arrows across the keyboard in spelling
 * order.
 *
 * A glowing dot draws the spelling path (c→a→t),
 * hand-drawn in the inverse arrows' spirit — but as a
 * SEMI-TRANSPARENT overlay, so every key stays visible
 * through it. Once drawn, the arrows STAY for the rest
 * of the encounter — through the answer and the
 * completion moment; the next encounter's draw replaces
 * them. Every hop carries its OWN arrowhead (Matt,
 * 2026-12-29): a single arrowhead at the very end left
 * each hop's direction to guesswork wherever the path
 * doubles back on itself (c→a runs left, a→t runs right
 * again), so each hop is its own path element and its
 * arrowhead lands the moment that hop's draw completes.
 * The hops draw with staggered starts — the next hop
 * begins half a hop after the previous one started:
 * sequential enough that the order reads at a glance,
 * never a dead wait.
 * Geometry never covers a letter (Matt, 2026-12-28):
 * each key's glyph is measured in its own span, and
 * every hop runs from the EDGE of one glyph's box to
 * the EDGE of the next — the pen lifts across each
 * letter's ink (a moveto, not a stroke). The dot is
 * only the drawing cursor: it rides the head of the hop
 * currently drawing and is removed the moment the draw
 * finishes, so nothing sits on the last letter hiding
 * it or its arrowhead — each arrowhead ends a few px
 * short of its glyph. Geometry is measured from the
 * real keys (never a guessed grid); where measurement
 * is impossible the trace is skipped and the choices
 * simply appear. The choices wait for the trace; a
 * keyboard tap finishes the draw early (the arrows
 * themselves remain).
 *
 * The pure geometry — the glyphs' edge anchors, the
 * bowed hop paths over them, the point at a drawn
 * length — lives in reading-trace-geometry.js (split at
 * the size cap, 2026-12-31); this module consumes it.
 * The decode module owns the encounter; this factory
 * owns the draw, over deps that reach back into it. */
(function () {
  'use strict';

  function create(deps) {
    var traceToken = 0;
    var traceArt = null; // { paths, dot, raf, done } of the live trace
    var G = window.ReadingTraceGeometry;
    var traceAnchors = G.traceAnchors;
    var tracePath = G.tracePath;
    var tracePointAt = G.tracePointAt;

    function drawTrace() {
      var token = ++traceToken;
      clearTrace();
      if (deps.takeSkipTrace()) { deps.revealChoices(); return; }
      var kb = deps.$('keyboard');
      var zone = deps.$('trio-zone');
      function measured() {
        var kr = kb.getBoundingClientRect();
        if (!kr.width || !kr.height) return null;
        var pts = [];
        for (var i = 0; i < deps.cur().word.units.length; i++) {
          var key = kb.querySelector('[data-letter="' + deps.cur().word.units[i].g + '"]');
          if (!key) return null;
          var r = key.getBoundingClientRect();
          var ink = key.querySelector('.wq-key-glyph');
          var gr = ink ? ink.getBoundingClientRect() : r;
          if (!gr.width && !gr.height) gr = r;
          pts.push({ x: r.left - kr.left + r.width / 2,
            y: r.top - kr.top + r.height / 2,
            l: gr.left - kr.left, t: gr.top - kr.top,
            r: gr.right - kr.left, b: gr.bottom - kr.top });
        }
        return { w: kr.width, h: kr.height, pts: pts };
      }
      function go() {
        if (token !== traceToken || !deps.cur() || !deps.cur().decoding) return;
        var m = measured();
        if (!m || m.pts.length < 2) { deps.revealChoices(); return; }
        var NS = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('class', 'wq-trace');
        svg.setAttribute('viewBox', '0 0 ' + m.w + ' ' + m.h);
        svg.setAttribute('aria-hidden', 'true');
        svg.id = 'trace-svg';
        // Edge anchors for every glyph, then the hops over them:
        // a bowed stroke from one glyph's edge to the next, with
        // a pen lift across each letter — ink is never stroked.
        // One path element PER HOP: each hop's own path carries
        // its ArrowRender head in the same stroke (see
        // tracePath), drawing in as that hop's dash completes.
        var anchors = traceAnchors(m.pts);
        var tp = tracePath(anchors.exits, anchors.entries);
        var hopEls = tp.hops.map(function (h) {
          var p = document.createElementNS(NS, 'path');
          p.setAttribute('d', h.d);
          p.setAttribute('class', 'wq-trace-path');
          p.style.strokeDasharray = String(h.len + h.headLen);
          p.style.strokeDashoffset = String(h.len + h.headLen);
          svg.appendChild(p);
          return p;
        });
        var dot = document.createElementNS(NS, 'circle');
        dot.setAttribute('r', '5');
        dot.setAttribute('class', 'wq-trace-dot');
        dot.setAttribute('cx', anchors.exits[0].x);
        dot.setAttribute('cy', anchors.exits[0].y);
        svg.appendChild(dot);
        zone.appendChild(svg);
        var art = { paths: hopEls, dot: dot, raf: 0, done: false };
        traceArt = art;
        var HOP_MS = 420; // ms per hop, at production durations
        /* Staggered starts (Matt, 2026-12-29): hop i+1 begins
         * STAGGER_MS after hop i began — half a hop in, so the
         * order reads unmistakably without a sequential wait. */
        var STAGGER_MS = 210;
        var drawMs = HOP_MS + (tp.hops.length - 1) * STAGGER_MS;
        var t0 = null;
        function frame(ts) {
          if (traceArt !== art || art.done) return;
          if (t0 == null) t0 = ts;
          var t = ts - t0;
          var dotPt = null;
          tp.hops.forEach(function (h, hi) {
            var f = Math.min(1, Math.max(0,
              (t - hi * STAGGER_MS) / HOP_MS));
            var e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
            hopEls[hi].style.strokeDashoffset =
              String((h.len + h.headLen) * (1 - e));
            /* The dot leads the earliest hop still drawing,
             * riding the shaft's own length (the head's share
             * of the dash draws in at the tip, past the dot's
             * ride — the dot parks on the tip for that beat). */
            if (dotPt == null && f < 1) {
              dotPt = tracePointAt(h, Math.min(h.len, (h.len + h.headLen) * e));
            }
          });
          if (art.dot && dotPt) {
            art.dot.setAttribute('cx', dotPt.x);
            art.dot.setAttribute('cy', dotPt.y);
          }
          if (t < drawMs) art.raf = requestAnimationFrame(frame);
        }
        art.raf = requestAnimationFrame(frame);
        schedule(svg, drawMs, token, art);
      }
      function schedule(svg, drawMs, token, art) {
        setTimeout(function () {
          if (token !== traceToken) return;
          deps.revealChoices();
          svg.classList.add('wq-trace-hold');
          if (traceArt === art) dropTraceDot();
        }, drawMs + 60);
      }
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go);
      else go();
    }

    /* The dot was only the drawing cursor: it comes off once
     * the stroke is fully drawn — nothing parked on a letter. */
    function dropTraceDot() {
      if (traceArt && traceArt.dot) {
        traceArt.dot.remove();
        traceArt.dot = null;
      }
    }

    function clearTrace() {
      if (traceArt && traceArt.raf &&
          typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(traceArt.raf);
      }
      traceArt = null;
      var old = deps.$('trace-svg');
      if (old) old.remove();
    }

    /* Snap a still-drawing trace to its finished state — every
     * hop fully drawn, each with its arrowhead, the cursor dot
     * off — without removing the arrows: they stay up for the
     * rest of the encounter (the keyboard tap that hurries the
     * draw and the completion moment both use it). */
    function finishTraceNow() {
      if (!traceArt) return;
      traceArt.done = true;
      if (traceArt.raf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(traceArt.raf);
      }
      traceArt.paths.forEach(function (p) {
        p.style.strokeDashoffset = '0';
      });
      dropTraceDot();
      var svg = deps.$('trace-svg');
      if (svg) svg.classList.add('wq-trace-hold');
    }

    /* Invalidate a pending draw without touching what
     * stands (the pointerdown hurry's first move). */
    function bump() { traceToken++; }

    return { draw: drawTrace, clear: clearTrace,
      finishNow: finishTraceNow, bump: bump };
  }

  window.ReadingTrace = { create: create };
})();
