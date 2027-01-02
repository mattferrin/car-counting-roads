/* THE one arrow construction, shared by every drawn arrow
 * in the app (Matt, 2026-12-31: one way arrows are drawn
 * everywhere — unify toward the inverse diagram's arrows,
 * never redesign them; no per-feature arrow forks).
 *
 * The reference is the inverse addition/subtraction
 * diagram's arrow, and this module is that construction,
 * extracted verbatim: a shaft that runs TO the tip point,
 * with the head as part of the shaft's own path — the line
 * curves back a little for one side of the point, dips
 * across, then curves forward to the tip again. Three
 * quick strokes without lifting the pencil, one continuous
 * gesture, one stroke for line and tip alike (a filled
 * marker can never match its line's shade; a head drawn in
 * the same path cannot mismatch). The barbs are quadratic
 * curves pulled gently inward, so the head reads as a
 * hand-drawn dart, and the stroke across the back dips
 * toward the tip, like the top of a heart. No filled
 * marker anywhere.
 *
 * Consumers declare only their variant: hero (the inverse
 * diagram's direct arrows, a larger head) or ordinary
 * (hops, annotations). Shaft shapes: one quadratic arc, or
 * a chain of quadratic arcs through routed waypoints
 * (quadChainD); every shape ends in the same head.
 *
 * THE one drawn behaviour (drawArc, below): an arrow is
 * DRAWN, not faded in — a dot lands at the shaft's start
 * and travels, the line grows behind it, and the dot
 * stays down at the tip while the head pencils in, one
 * continuous movement. This is the inverse diagram's own
 * animator, lifted here unchanged in feel (Matt,
 * 2027-01-01: the drawn arrows everywhere run this one
 * mechanism; a second animator with a different feel is
 * the bug he rejected in the big-10 callout's first drawn
 * build). The inverse diagram and the Power big-10
 * callout both consume it; the word trace's staggered
 * hops still take headFragment and keep their own timing
 * until they adopt drawArc too.
 *
 * THE one arrow ink (INK, below): a deep violet — the
 * app's own Power purple (#6633a1, power-of-ten.css's
 * --power-purple), chosen 2026-12-31 when the inverse
 * arrows were made prominent and moved into the exercise:
 * clearly distinct from the blue cars (#1668d6) and the
 * gold cars (#c98a04) the arrows point between, distinct
 * from every place-value digit hue (tens blue, ones
 * orange, hundreds magenta), and strong against the cream
 * boards and the green strips. Stylesheets cannot read
 * this constant, so a consumer's sheet carries the same
 * value as its --arrow-ink token; the inverse live-arrows
 * suite pins the two together.
 */
(function (/** @type {*} */ root, /** @type {function(): *} */ factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ArrowRender = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* The hand-drawn head, as a path fragment appended to a
   * shaft whose last segment runs from ctrl toward to:
   * tip, curve back one side, dip across, curve forward to
   * the tip. Barb controls sit just off each barb's chord
   * midpoint, pulled INWARD toward the shaft axis, so the
   * head's sides are gently concave — a hand-drawn dart —
   * and the stroke across the back dips toward the tip.
   * (Bowing the barbs outward instead makes the whole head
   * a convex leaf outline — a loop, not an arrowhead.)
   * len is the head's share of the dash length, so a
   * draw-on traces the head after the shaft at the same
   * hand speed. */
  function headFragment(to, ctrl, hero) {
    var angH = Math.atan2(to.y - ctrl.y, to.x - ctrl.x);
    var HL = hero ? 15 : 11, HW = hero ? 8.5 : 6.5;
    var uxH = Math.cos(angH), uyH = Math.sin(angH);
    var pxH = -uyH, pyH = uxH;
    var bxH = to.x - uxH * HL, byH = to.y - uyH * HL;
    var b1x = bxH + pxH * HW, b1y = byH + pyH * HW;
    var b2x = bxH - pxH * HW, b2y = byH - pyH * HW;
    var c1x = (to.x + b1x) / 2 - pxH * HW * 0.45,
      c1y = (to.y + b1y) / 2 - pyH * HW * 0.45;
    var c2x = bxH + uxH * HL * 0.3, c2y = byH + uyH * HL * 0.3;
    var c3x = (to.x + b2x) / 2 + pxH * HW * 0.45,
      c3y = (to.y + b2y) / 2 + pyH * HW * 0.45;
    return { d: ' Q ' + c1x + ' ' + c1y + ' ' + b1x + ' ' + b1y +
        ' Q ' + c2x + ' ' + c2y + ' ' + b2x + ' ' + b2y +
        ' Q ' + c3x + ' ' + c3y + ' ' + to.x + ' ' + to.y,
      len: 2 * Math.hypot(HL, HW) * 1.12 + 2 * HW * 1.08 };
  }

  /* The cute triangle head (Matt, 2027-01-01): the
   * way people finish a hand-drawn arrow without
   * lifting the pen — the stroke loops into a small
   * CLOSED triangle at the tip and comes back to the
   * point. Its curves SCOOP, like the dart's: each
   * side's control is pulled INWARD toward the shaft
   * axis, so the sides are gently concave, and the
   * stroke across the base dips TOWARD the tip, like
   * the top of a heart. (Matt, 2027-01-02: the first
   * cut of this head bowed every side OUTWARD —
   * convex — and read not cute; concave is the
   * standard form, the one the original arrows have.
   * Bowing outward makes a leaf outline, not an
   * arrowhead — the same warning the dart carries
   * above.) One continuation of the same path, drawn
   * by the same dash as the shaft. A declared
   * variant, not the default: the dart above remains
   * the head of the inverse arrows, the Word trace
   * and the callout's one-box arcs; this triangle is,
   * for now, the two-box callout pair's finish, the
   * pair Matt asked to end the way the exercise's
   * own arrows do. len is the head's share of the
   * dash length. */
  function triangleHeadFragment(to, ctrl) {
    var ang = Math.atan2(to.y - ctrl.y, to.x - ctrl.x);
    var TL = 14, TW = 9.5;
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var px = -uy, py = ux;
    var bx = to.x - ux * TL, by = to.y - uy * TL;
    var b1x = bx + px * TW, b1y = by + py * TW;
    var b2x = bx - px * TW, b2y = by - py * TW;
    var c1x = (to.x + b1x) / 2 - px * TW * 0.45,
      c1y = (to.y + b1y) / 2 - py * TW * 0.45;
    var c2x = bx + ux * TL * 0.3, c2y = by + uy * TL * 0.3;
    var c3x = (to.x + b2x) / 2 + px * TW * 0.45,
      c3y = (to.y + b2y) / 2 + py * TW * 0.45;
    return { d: ' Q ' + c1x + ' ' + c1y + ' ' + b1x + ' ' + b1y +
        ' Q ' + c2x + ' ' + c2y + ' ' + b2x + ' ' + b2y +
        ' Q ' + c3x + ' ' + c3y + ' ' + to.x + ' ' + to.y,
      len: 2 * Math.hypot(TL, TW) * 1.06 + 2 * TW * 1.08 };
  }

  /* A shaft of one or more quadratic arcs through
   * continuous segments ({from, ctrl, to} each, every
   * segment starting where the last ended), with the
   * head appended in the same path; the head takes its
   * direction from the last segment. len is the head's
   * share of the dash length (the shaft's share is the
   * matching sampler's len). */
  function quadChainD(segments, hero, headStyle) {
    var last = segments[segments.length - 1];
    var head = headStyle === 'triangle'
      ? triangleHeadFragment(last.to, last.ctrl)
      : headFragment(last.to, last.ctrl, hero);
    var d = 'M ' + segments[0].from.x + ' ' + segments[0].from.y;
    for (var i = 0; i < segments.length; i++) {
      d += ' Q ' + segments[i].ctrl.x + ' ' + segments[i].ctrl.y +
        ' ' + segments[i].to.x + ' ' + segments[i].to.y;
    }
    return { d: d + head.d, len: head.len };
  }

  /* The shared arrow ink (see the header): deep violet,
   * the app's Power purple. */
  var INK = '#6633a1';

  /* The arc-length walk of a quadratic shaft: 24 samples
   * with cumulative lengths, and the point at a walked
   * distance (clamped to the tip past the end). The
   * inverse diagram's riding dot walks this table — no
   * SVG geometry APIs, so the walk behaves identically
   * in every environment that can run the page. */
  function quadSampler(from, ctrl, to) {
    var samples = [];
    var len = 0, prev = from;
    for (var i = 1; i <= 24; i++) {
      var t = i / 24, u = 1 - t;
      var p = { x: u * u * from.x + 2 * u * t * ctrl.x + t * t * to.x,
        y: u * u * from.y + 2 * u * t * ctrl.y + t * t * to.y };
      len += Math.hypot(p.x - prev.x, p.y - prev.y);
      samples.push({ p: p, at: len });
      prev = p;
    }
    return { len: len, pointAt: function (dist) {
      for (var j = 0; j < samples.length; j++) {
        if (samples[j].at >= dist) return samples[j].p;
      }
      return to;
    } };
  }

  /* The arc-length walk of a chain of quadratic arcs:
   * each segment's own walk, composed with offsets; the
   * point at a walked distance, clamped to the final
   * tip past the end. */
  function quadChainSampler(segments) {
    var parts = [], total = 0;
    for (var i = 0; i < segments.length; i++) {
      var s = quadSampler(segments[i].from, segments[i].ctrl, segments[i].to);
      parts.push(s);
      total += s.len;
    }
    return { len: total, pointAt: function (dist) {
      for (var j = 0; j < parts.length; j++) {
        if (dist <= parts[j].len) return parts[j].pointAt(dist);
        dist -= parts[j].len;
      }
      return segments[segments.length - 1].to;
    } };
  }

  /* THE drawn arrow (the inverse diagram's animator,
   * shared): builds the arrow's path in `svg` (a chain of
   * quadratic arcs + the hand-drawn head, one path), then
   * — for a nonzero duration — draws it the way a hand
   * does: a dot (r=5, the caller's class) lands at the
   * shaft's start and travels the growing end, the line
   * grows behind it, and the dot stays down at the tip
   * while the head's strokes pencil in; at completion
   * the dot lifts (is removed) and onDone fires. The
   * progress is linear in time over the whole dash
   * length, head included, so the head draws at the same
   * hand speed as the shaft. Duration 0 (or absent)
   * stands the arrow whole and dotless and fires onDone
   * at once — the reduced-motion form. spec.isDead, when
   * given, is consulted every frame (the inverse diagram
   * stops a draw when its owning state dies). Returns
   * the handle {dot, raf, path, cancel}: dot and raf are
   * kept current as the draw runs, exactly as the
   * inverse's own bookkeeping has always read them;
   * cancel stops the draw and removes the dot, for a
   * caller that is clearing or re-rendering. */
  function drawArc(svg, spec) {
    var segments = spec.segments ||
      [{ from: spec.from, ctrl: spec.ctrl, to: spec.to }];
    var built = quadChainD(segments, spec.hero, spec.head);
    var sampler = quadChainSampler(segments);
    var total = sampler.len + built.len;
    var doc = svg.ownerDocument;
    var NS = svg.namespaceURI || 'http://www.w3.org/2000/svg';
    var path = doc.createElementNS(NS, 'path');
    path.setAttribute('d', built.d);
    if (spec.pathClass) path.setAttribute('class', spec.pathClass);
    svg.appendChild(path);
    var raf = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame
      : function (cb) { return setTimeout(function () {
          cb(typeof performance !== 'undefined' ? performance.now() : Date.now());
        }, 16); };
    var caf = typeof cancelAnimationFrame === 'function'
      ? cancelAnimationFrame : clearTimeout;
    var dead = false;
    var handle = { dot: null, raf: 0, path: path, cancel: function () {
      dead = true;
      if (handle.raf) caf(handle.raf);
      if (handle.dot) { handle.dot.remove(); handle.dot = null; }
    } };
    if (!spec.duration || !(total > 0)) {
      if (spec.onDone) spec.onDone();
      return handle;
    }
    var dot = doc.createElementNS(NS, 'circle');
    dot.setAttribute('r', '5');
    if (spec.dotClass) dot.setAttribute('class', spec.dotClass);
    svg.appendChild(dot);
    handle.dot = dot;
    path.style.strokeDasharray = String(total);
    path.style.strokeDashoffset = String(total);
    var start = sampler.pointAt(0);
    dot.setAttribute('cx', String(start.x));
    dot.setAttribute('cy', String(start.y));
    var t0 = null;
    var frame = function (now) {
      if (dead || (spec.isDead && spec.isDead())) return;
      if (t0 == null) t0 = now;
      var t = Math.min(1, (now - t0) / spec.duration);
      path.style.strokeDashoffset = String(total * (1 - t));
      var p = sampler.pointAt(total * t);
      dot.setAttribute('cx', String(p.x));
      dot.setAttribute('cy', String(p.y));
      if (t < 1) { handle.raf = raf(frame); return; }
      dot.remove();
      handle.dot = null;
      if (spec.onDone) spec.onDone();
    };
    handle.raf = raf(frame);
    return handle;
  }

  return { headFragment: headFragment, quadChainD: quadChainD,
    quadChainSampler: quadChainSampler, drawArc: drawArc, INK: INK };
});
