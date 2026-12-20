/* Shared road movement: pure route geometry, identity reconciliation
 * and bounded convoy scheduling. No arithmetic, mode, operation, theme
 * or DOM knowledge lives here — adapters (Explore, Addition Solve,
 * Cancellation Solve) supply real object identities, source/destination
 * centres and measured gate portals, and this module supplies the one
 * physical route every visible unit travels: horizontally to its lane
 * (left column travels down, right column travels up), vertically
 * through each intervening arch on the lane axis, then horizontally
 * into its parking slot. A route never detours to manufacture a tunnel
 * crossing: portals are only the gates physically between the zones. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RoadMotion = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  function finite(p) { return p && Number.isFinite(p.x) && Number.isFinite(p.y); }
  function dist(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }
  function point(x, y) { return { x: x, y: y }; }

  function polyline(points) {
    if (!Array.isArray(points) || points.length < 2 || !points.every(finite)) {
      throw Error('Invalid route points');
    }
    var p = points.filter(function (v, i) { return !i || dist(v, points[i - 1]) > 1e-6; });
    if (p.length < 2) p = [points[0], points[0]];
    var lengths = [0];
    for (var i = 1; i < p.length; i++) lengths.push(lengths[i - 1] + dist(p[i - 1], p[i]));
    return { points: p, lengths: lengths, length: lengths[lengths.length - 1] };
  }

  function sample(route, progress) {
    if (!Number.isFinite(progress)) throw Error('Invalid progress');
    if (!route.length) return point(route.points[0].x, route.points[0].y);
    var d = route.length * Math.max(0, Math.min(1, progress));
    var i = 1;
    while (i < route.lengths.length - 1 && route.lengths[i] < d) i++;
    var a = route.points[i - 1], b = route.points[i];
    var span = route.lengths[i] - route.lengths[i - 1];
    var t = span ? (d - route.lengths[i - 1]) / span : 0;
    return point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
  }

  /* One portal: {x (arch axis), top, bottom, aperture} measured in the
   * same coordinate space as the endpoints. Validates that the route
   * genuinely crosses the arch opening on its axis, in the direction
   * of travel, with endpoints on opposite sides. */
  function through(from, to, portal, direction) {
    if (direction !== 'up' && direction !== 'down') throw Error('Invalid direction');
    if (!portal || !Number.isFinite(portal.x) ||
        !Number.isFinite(portal.top) || !Number.isFinite(portal.bottom) ||
        !(portal.top < portal.bottom)) throw Error('Invalid portal geometry');
    if (direction === 'down' ? (from.y > portal.top || to.y < portal.bottom)
                             : (from.y < portal.bottom || to.y > portal.top)) {
      throw Error('Route endpoints on wrong side of portal');
    }
    return polyline([from, point(portal.x, from.y),
      point(portal.x, (portal.top + portal.bottom) / 2),
      point(portal.x, to.y), to]);
  }

  /* The shared physical route. `laneX` is the measured axis of the
   * direction column; `portals` are the gates physically between the
   * source and destination zones (possibly none — e.g. the lower
   * cancellation approach, which travels the visible road into the
   * corridor without crossing a facade). Every portal must sit on the
   * lane axis and between the endpoints; anything else is a fake
   * detour and is rejected so adapters cannot invent one. */
  function route(from, to, laneX, portals, direction) {
    if (!finite(from) || !finite(to) || !Number.isFinite(laneX)) {
      throw Error('Invalid route endpoints');
    }
    if (direction !== 'up' && direction !== 'down') throw Error('Invalid direction');
    var gates = (portals || []).slice();
    gates.forEach(function (portal) {
      if (!portal || Math.abs(portal.x - laneX) > 1 ||
          !Number.isFinite(portal.top) || !Number.isFinite(portal.bottom) ||
          !(portal.top < portal.bottom)) {
        throw Error('Portal off lane axis');
      }
      var lo = Math.min(from.y, to.y), hi = Math.max(from.y, to.y);
      if (portal.bottom <= lo || portal.top >= hi) {
        throw Error('Portal not between route endpoints');
      }
    });
    gates.sort(function (a, b) {
      return direction === 'down' ? a.top - b.top : b.top - a.top;
    });
    var points = [from, point(laneX, from.y)];
    gates.forEach(function (portal) {
      points.push(point(laneX, (portal.top + portal.bottom) / 2));
    });
    points.push(point(laneX, to.y), to);
    return polyline(points);
  }

  /* Identity reconciliation between two visual snapshots. Records are
   * {id, zone, point} with globally unique stable IDs (adapters own
   * namespacing). Returns enter/exit/travel/reflow per changed ID;
   * an unchanged record produces no entry. */
  function reconcile(before, after) {
    function index(items) {
      var m = new Map();
      items.forEach(function (i) {
        if (i.id == null || m.has(i.id) || !finite(i.point) ||
            typeof i.zone !== 'string') {
          throw Error('Invalid/duplicate visual identity');
        }
        m.set(i.id, i);
      });
      return m;
    }
    var a = index(before), b = index(after), out = [];
    new Set([].concat(Array.from(a.keys()), Array.from(b.keys()))).forEach(function (id) {
      var from = a.get(id), to = b.get(id);
      if (!from) out.push({ id: id, kind: 'enter', from: null, to: to });
      else if (!to) out.push({ id: id, kind: 'exit', from: from, to: null });
      else if (from.zone !== to.zone) out.push({ id: id, kind: 'travel', from: from, to: to });
      else if (dist(from.point, to.point) > 0.01) {
        out.push({ id: id, kind: 'reflow', from: from, to: to });
      }
    });
    return out;
  }

  /* Bounded stagger, never a serial queue: every unit finishes inside
   * the allotted budget however large the convoy (1..100). */
  function schedule(count, budget, options) {
    var opts = options || {};
    var maxStagger = opts.maxStagger == null ? 420 : opts.maxStagger;
    if (!Number.isInteger(count) || count < 0 ||
        !Number.isFinite(budget) || budget < 0 ||
        !Number.isFinite(maxStagger) || maxStagger < 0) {
      throw Error('Invalid schedule');
    }
    var spread = (opts.reduced || count < 2) ? 0 : Math.min(maxStagger, budget * 0.35);
    var out = [];
    for (var i = 0; i < count; i++) {
      out.push({
        delay: count < 2 ? 0 : spread * i / (count - 1),
        duration: opts.reduced ? 0 : budget - spread
      });
    }
    return out;
  }

  return { polyline: polyline, sample: sample, through: through,
           route: route, reconcile: reconcile, schedule: schedule };
});
