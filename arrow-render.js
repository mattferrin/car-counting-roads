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
 * (hops, annotations). Shaft shapes: a quadratic arc
 * (quadD) or a polyline through routed points (polyD);
 * both end in the same head. A caller that drives its own
 * draw-on (the inverse's riding dot, the word trace's
 * staggered hops) takes headFragment and the head's share
 * of the dash length, and keeps its own timing.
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

  /* A quadratic shaft from `from` through `ctrl` to the
   * tip `to`, with the head appended in the same path. */
  function quadD(from, ctrl, to, hero) {
    var head = headFragment(to, ctrl, hero);
    return { d: 'M ' + from.x + ' ' + from.y +
        ' Q ' + ctrl.x + ' ' + ctrl.y + ' ' + to.x + ' ' + to.y + head.d,
      len: head.len };
  }

  /* A polyline shaft through routed points (at least
   * two), with the head appended in the same path; the
   * head takes its direction from the last segment. */
  function polyD(points, hero) {
    var tip = points[points.length - 1];
    var ctrl = points[points.length - 2];
    var head = headFragment(tip, ctrl, hero);
    var d = 'M ' + points[0].x + ' ' + points[0].y;
    var len = head.len;
    for (var i = 1; i < points.length; i++) {
      d += ' L ' + points[i].x + ' ' + points[i].y;
      len += Math.hypot(points[i].x - points[i - 1].x,
        points[i].y - points[i - 1].y);
    }
    return { d: d + head.d, len: len };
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

  /* The arc-length walk of a polyline shaft: exact
   * segment lengths, and the point at a walked distance
   * (clamped to the tip past the end). */
  function polySampler(points) {
    var segs = [];
    var total = 0;
    for (var i = 1; i < points.length; i++) {
      var l = Math.hypot(points[i].x - points[i - 1].x,
        points[i].y - points[i - 1].y);
      segs.push({ from: points[i - 1], to: points[i], start: total, len: l });
      total += l;
    }
    return { len: total, pointAt: function (dist) {
      for (var j = 0; j < segs.length; j++) {
        var s = segs[j];
        if (dist <= s.start + s.len) {
          var f = s.len ? (dist - s.start) / s.len : 0;
          return { x: s.from.x + (s.to.x - s.from.x) * f,
            y: s.from.y + (s.to.y - s.from.y) * f };
        }
      }
      return points[points.length - 1];
    } };
  }

  /* The drawn stroke (Matt, 2026-12-31): an arrow is
   * DRAWN, not faded in — a dot lands at the shaft's
   * start and travels, the line grows behind it, and the
   * dot stays down at the tip while the head's strokes
   * pencil in, one continuous movement in the one path.
   * This is the inverse diagram's draw, shared: `path`
   * already carries its full d (a shaft + head built by
   * this module); `sampler` walks the shaft; `headLen`
   * is the head's share of the dash length, so the head
   * draws in after the shaft at the same hand speed.
   * The dot is the caller's own element (its class is
   * the caller's styling); it starts on the shaft's
   * first point and is removed when the draw completes.
   * Duration 0 (or absent) draws the arrow whole and
   * dotless — the reduced-motion form. Returns a cancel
   * function: stops the draw where it stands, for a
   * caller that is clearing or re-rendering. */
  function drawOn(path, dot, sampler, headLen, duration, onDone) {
    var total = sampler.len + headLen;
    var raf = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame
      : function (cb) { return setTimeout(function () { cb(Date.now()); }, 16); };
    var caf = typeof cancelAnimationFrame === 'function'
      ? cancelAnimationFrame : clearTimeout;
    path.style.strokeDasharray = String(total);
    if (!duration || !(total > 0)) {
      path.style.strokeDashoffset = '0';
      if (dot) dot.remove();
      if (onDone) onDone();
      return function () {};
    }
    path.style.strokeDashoffset = String(total);
    if (dot) {
      var start = sampler.pointAt(0);
      dot.setAttribute('cx', String(start.x));
      dot.setAttribute('cy', String(start.y));
    }
    var id = 0, t0 = null, dead = false;
    var frame = function (now) {
      if (dead) return;
      if (t0 == null) t0 = now;
      var t = Math.min(1, (now - t0) / duration);
      path.style.strokeDashoffset = String(total * (1 - t));
      if (dot) {
        var p = sampler.pointAt(Math.min(total * t, sampler.len));
        dot.setAttribute('cx', String(p.x));
        dot.setAttribute('cy', String(p.y));
      }
      if (t < 1) { id = raf(frame); return; }
      if (dot) dot.remove();
      if (onDone) onDone();
    };
    id = raf(frame);
    return function () { dead = true; caf(id); };
  }

  return { headFragment: headFragment, quadD: quadD, polyD: polyD, INK: INK,
    quadSampler: quadSampler, polySampler: polySampler, drawOn: drawOn };
});
