/* Word Solve — the decoding trace's pure geometry: where a
 * hop's stroke leaves one glyph's ink and enters the next's,
 * the bowed hop paths over those anchors, and the point at a
 * drawn length along a sampled hop. Points in, geometry out
 * — no DOM, no encounter state: the same shape as
 * reading-glyph-centre.js. Split from reading-decode.js at
 * the size cap (2026-12-31) so the decoding module stays one
 * readable unit; the draw itself — the elements, the timing,
 * the dot — stays in reading-decode.js and consumes this
 * geometry. Loaded before reading-decode.js. */
(function () {
  'use strict';

  var TRACE_GAP = 6; // px of clear air kept between ink and stroke

  /* Where the ray from a glyph's centre along dir leaves its
   * ink box, pushed TRACE_GAP further along the ray — the
   * hop's anchor, just off the letter it belongs to. */
  function traceExit(p, dir) {
    var t = Infinity;
    if (dir.x > 0) t = Math.min(t, (p.r - p.x) / dir.x);
    else if (dir.x < 0) t = Math.min(t, (p.l - p.x) / dir.x);
    if (dir.y > 0) t = Math.min(t, (p.b - p.y) / dir.y);
    else if (dir.y < 0) t = Math.min(t, (p.t - p.y) / dir.y);
    if (!isFinite(t) || t < 0) t = 0;
    return { x: p.x + dir.x * (t + TRACE_GAP),
      y: p.y + dir.y * (t + TRACE_GAP) };
  }
  function traceDir(a, b, fallback) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.5) return fallback;
    return { x: dx / len, y: dy / len };
  }
  function traceFmt(p) {
    return (Math.round(p.x * 10) / 10) + ' ' + (Math.round(p.y * 10) / 10);
  }

  /* Edge anchors for every glyph in the word: the way out
   * toward the next letter and the way in from the previous
   * one, each just off the glyph's ink — see traceExit. */
  function traceAnchors(pts) {
    var exits = [], entries = [];
    var lastDir = { x: 1, y: 0 };
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      if (i > 0) entries[i] = traceExit(p,
        traceDir(p, pts[i - 1], { x: -lastDir.x, y: -lastDir.y }));
      if (i < pts.length - 1) {
        var dOut = traceDir(p, pts[i + 1], lastDir);
        exits[i] = traceExit(p, dOut);
        lastDir = dOut;
      }
    }
    return { exits: exits, entries: entries };
  }

  /* The hops (edge to edge, bowed like a hand-drawn stroke):
   * the whole trace as one path string — a Q per hop, an M
   * lift across each letter — AND each hop on its own (its
   * own path string, its own sampled polyline with cumulative
   * lengths), because every hop is drawn as its own path
   * element with its own arrowhead and staggered start (see
   * drawTrace in reading-decode.js). The sampling drives the
   * draw and the dot. */
  function tracePath(exits, entries) {
    var hops = [];
    for (var j = 1; j < entries.length; j++) {
      var from = exits[j - 1], to = entries[j];
      var seg = Math.sqrt(Math.pow(to.x - from.x, 2) +
        Math.pow(to.y - from.y, 2));
      var h = { p0: from, p1: to, c: {
        x: (from.x + to.x) / 2,
        y: (from.y + to.y) / 2 - Math.min(14, seg / 4) } };
      h.d = 'M ' + traceFmt(h.p0) + ' Q ' + traceFmt(h.c) + ' ' +
        traceFmt(h.p1);
      /* The hop's head is ArrowRender's (arrow-render.js) —
       * the one shared construction, the inverse diagram's
       * hand-drawn head appended to the hop's own path, so
       * tip and line are one stroke and can never mismatch
       * in shade (the filled marker it replaces could, and
       * did — Matt, 2026-12-31). headLen is the head's
       * share of the hop's dash length: it draws in as the
       * shaft completes, at the same hand speed. The
       * whole-trace `d` below stays headless — only the
       * per-hop paths are ever painted. */
      var head = (typeof ArrowRender !== 'undefined' && ArrowRender)
        ? ArrowRender.headFragment(h.p1, h.c, false) : { d: '', len: 0 };
      h.d += head.d;
      h.headLen = head.len;
      hops.push(h);
    }
    var d = 'M ' + traceFmt(hops[0].p0);
    hops.forEach(function (h, hi) {
      d += ' Q ' + traceFmt(h.c) + ' ' + traceFmt(h.p1);
      if (hi < hops.length - 1) d += ' M ' + traceFmt(hops[hi + 1].p0);
    });
    var line = [hops[0].p0], cum = [0], len = 0;
    hops.forEach(function (h) {
      h.line = [h.p0]; h.cum = [0]; h.len = 0;
      for (var s = 1; s <= 12; s++) {
        var t = s / 12, u = 1 - t;
        var pt = {
          x: u * u * h.p0.x + 2 * u * t * h.c.x + t * t * h.p1.x,
          y: u * u * h.p0.y + 2 * u * t * h.c.y + t * t * h.p1.y };
        var prev = line[line.length - 1];
        len += Math.sqrt(Math.pow(pt.x - prev.x, 2) +
          Math.pow(pt.y - prev.y, 2));
        line.push(pt); cum.push(len);
        var hprev = h.line[h.line.length - 1];
        h.len += Math.sqrt(Math.pow(pt.x - hprev.x, 2) +
          Math.pow(pt.y - hprev.y, 2));
        h.line.push(pt); h.cum.push(h.len);
      }
    });
    return { d: d, line: line, cum: cum, len: len, hops: hops };
  }

  /* The point at drawn length L along a sampled polyline. */
  function tracePointAt(tp, L) {
    var k = 1;
    while (k < tp.cum.length - 1 && tp.cum[k] < L) k++;
    var span = tp.cum[k] - tp.cum[k - 1];
    var f = span > 0 ? (L - tp.cum[k - 1]) / span : 0;
    return { x: tp.line[k - 1].x + (tp.line[k].x - tp.line[k - 1].x) * f,
      y: tp.line[k - 1].y + (tp.line[k].y - tp.line[k - 1].y) * f };
  }

  window.ReadingTraceGeometry = { traceAnchors: traceAnchors,
    tracePath: tracePath, tracePointAt: tracePointAt };
})();
