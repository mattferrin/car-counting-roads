/* Shapes — the shape bank: pure data and pure logic for the
 * Shapes subject (Name -> Shape and Shape -> Name), the
 * declared-data half of the subject the way counting-bank.js
 * is Count Solve's and reading-words.js is Word Solve's. No
 * DOM, no audio, no state: the nine Stage 1 shapes in their
 * strict introduction order, each with its prototypical
 * silhouette drawn as own-drawn SVG segments (one segment per
 * counted side, so the chant's outline trace lights one side
 * per number from one), its countable attribute, its true
 * rival, and the chant as data.
 *
 * Stage 1 order (expert-ruled, Matt's delegation 2026-12-29;
 * proposal: shapes-stage1-proposal.md as corrected by the
 * task brief — Pentagon takes #9, Hexagon opens Stage 2 and
 * is NOT Stage 1 content):
 *   1 Circle, 2 Square, 3 Triangle, 4 Rectangle, 5 Oval,
 *   6 Diamond, 7 Heart, 8 Star, 9 Pentagon.
 *
 * The chant is whole -> part -> whole, exactly as words and
 * quantities: "Square — zero, one, two, three, four sides —
 * square!" Every count starts from zero, as all counting in
 * the app does: zero is spoken with the existing canonical
 * "zero" and traces NOTHING (there is no zeroth side), then
 * each side lights as its number sounds from one. Polygons
 * count sides (and declare corners, equal in Stage 1); Star
 * counts its five points the same way. Circle, Oval and
 * Heart do not count at all — a circle has no countable
 * sides, and "zero sides" is not a lesson — so their chant
 * is the whole name twice: "Circle — circle!" One chant
 * rule covers all nine shapes.
 *
 * Oval's Stage 1 name is "oval" ONLY. `formalNameVariant`
 * records 'ellipse' as data for the later formal-names stage
 * (with rhombus for diamond); it is never taught, spoken or
 * shown in Stage 1.
 *
 * Diamond's spacing hook: its introduction order is #6, but
 * its appearances are spaced well after Rectangle's
 * consolidation (its whole lesson is "Square, turned", and
 * Square's own rival Rectangle arrives at #4). That spacing
 * is declared here as data — `debutAfter` (the shape whose
 * consolidation gates it) and `debutGap` (encounters of the
 * rotation that must pass after that shape's introduction
 * before Diamond can be dealt as a fresh introduction) — and
 * shapes-session.js is its one consumer. The deep
 * share/deadline planner is a later build; this hook is the
 * honest Stage 1 encoding of the spacing rule.
 */
(function (root) {
  'use strict';

  var Numbers = root.CountingBank;
  if (!Numbers && typeof require === 'function') {
    try { Numbers = require('./counting-bank.js'); } catch (e) { Numbers = null; }
  }

  function numName(n) {
    return Numbers ? Numbers.numberName(n) : String(n);
  }
  function cap(text) { return text.charAt(0).toUpperCase() + text.slice(1); }

  /* ----- silhouette geometry (viewBox 0 0 100 100) -----
   * Each shape is a list of outline segments; a segment is
   * one SVG path. Polygons carry one segment per side, in
   * tracing order from the top. The curved shapes carry ONE
   * loop segment: an unbroken outline with no corner stops,
   * and no count traces it — they do not count. Star's
   * outline is one path, and its five
   * counted points are five point markers (the trace lights
   * one point per number). All art is drawn here — no emoji,
   * no OS glyphs, no external files. */
  function line(x1, y1, x2, y2) {
    return 'M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2;
  }
  function polySegments(points) {
    var segs = [];
    for (var i = 0; i < points.length; i++) {
      var a = points[i], b = points[(i + 1) % points.length];
      segs.push(line(a[0], a[1], b[0], b[1]));
    }
    return segs;
  }
  function regularPoints(cx, cy, r, n, startDeg) {
    var pts = [];
    for (var i = 0; i < n; i++) {
      var a = (startDeg + i * 360 / n) * Math.PI / 180;
      pts.push([Math.round((cx + r * Math.cos(a)) * 10) / 10,
        Math.round((cy + r * Math.sin(a)) * 10) / 10]);
    }
    return pts;
  }
  function starPoints(cx, cy, rOuter, rInner) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var r = i % 2 === 0 ? rOuter : rInner;
      var a = (-90 + i * 36) * Math.PI / 180;
      pts.push([Math.round((cx + r * Math.cos(a)) * 10) / 10,
        Math.round((cy + r * Math.sin(a)) * 10) / 10]);
    }
    return pts;
  }
  function closedPath(points) {
    return 'M' + points.map(function (p) { return p[0] + ' ' + p[1]; })
      .join(' L') + ' Z';
  }

  var STAR = starPoints(50, 52, 44, 18);
  var STAR_TIPS = [STAR[0], STAR[2], STAR[4], STAR[6], STAR[8]];

  var SHAPES = [
    { id: 'circle', name: 'circle', sides: 0, corners: 0,
      countKind: 'none', count: 0, rival: 'oval', order: 1,
      segments: ['M50 6 A44 44 0 1 1 49.9 6 Z'] },
    { id: 'square', name: 'square', sides: 4, corners: 4,
      countKind: 'sides', count: 4, rival: 'rectangle', order: 2,
      segments: polySegments([[12, 12], [88, 12], [88, 88], [12, 88]]) },
    { id: 'triangle', name: 'triangle', sides: 3, corners: 3,
      countKind: 'sides', count: 3, rival: 'square', order: 3,
      segments: polySegments([[50, 8], [90, 86], [10, 86]]) },
    { id: 'rectangle', name: 'rectangle', sides: 4, corners: 4,
      countKind: 'sides', count: 4, rival: 'square', order: 4,
      segments: polySegments([[6, 26], [94, 26], [94, 74], [6, 74]]) },
    { id: 'oval', name: 'oval', sides: 0, corners: 0,
      countKind: 'none', count: 0, rival: 'circle', order: 5,
      formalNameVariant: 'ellipse',
      segments: ['M50 22 A44 28 0 1 1 49.9 22 Z'] },
    { id: 'diamond', name: 'diamond', sides: 4, corners: 4,
      countKind: 'sides', count: 4, rival: 'square', order: 6,
      debutAfter: 'rectangle', debutGap: 6,
      segments: polySegments([[50, 6], [88, 50], [50, 94], [12, 50]]) },
    { id: 'heart', name: 'heart', sides: 0, corners: 0,
      countKind: 'none', count: 0, rival: 'star', order: 7,
      segments: ['M50 88 C20 62 8 44 8 29 C8 15 19 6 31 6 ' +
        'C40 6 47 11 50 19 C53 11 60 6 69 6 C81 6 92 15 92 29 ' +
        'C92 44 80 62 50 88 Z'] },
    { id: 'star', name: 'star', sides: 0, corners: 0,
      countKind: 'points', count: 5, rival: 'heart', order: 8,
      segments: [closedPath(STAR)], points: STAR_TIPS },
    { id: 'pentagon', name: 'pentagon', sides: 5, corners: 5,
      countKind: 'sides', count: 5, rival: 'square', order: 9,
      segments: polySegments(regularPoints(50, 52, 44, 5, -90)) }
  ];
  /* Pentagon's rival, documented: the introduced set's
   * off-by-one-in-sides neighbour for five sides would be a
   * four-sided shape; Square is the most-owned four-sided
   * shape and the set's standing off-by-one rival (Triangle
   * already pairs to it the same way). Hexagon, the other
   * candidate, is not introduced in Stage 1 at all. */

  var BY_ID = {};
  SHAPES.forEach(function (s) { BY_ID[s.id] = s; });

  function shape(id) { return BY_ID[id] || null; }
  function ids() { return SHAPES.map(function (s) { return s.id; }); }

  /* The counted middle of the chant, as values: [] for the
   * shapes that do not count (Circle, Oval, Heart — no
   * counted middle at all), [0..count] for the counting
   * shapes: zero first, spoken with nothing traced, then
   * one up to the count as each side or point lights. */
  function countSteps(s) {
    if (s.countKind === 'none') return [];
    var steps = [0];
    for ( var v = 1; v <= s.count; v++) steps.push(v);
    return steps;
  }

  /* The chant as data: whole, counted, whole. Spoken only in
   * play; chantText exists as DATA for the suites, exactly
   * like counting-bank's chantText. */
  function chantText(s) {
    var name = cap(s.name);
    if (s.countKind === 'none') {
      return name + ' — ' + s.name + '!';
    }
    var unit = s.countKind === 'points' ? 'points' : 'sides';
    var words = countSteps(s).map(function (v) { return numName(v); });
    return name + ' — ' + words.join(', ') + ' ' + unit +
      ' — ' + s.name + '!';
  }

  /* The chant plan for the voices module: the whole name in
   * voice A, each counted value in voice B, the whole name
   * again in voice A — the word/number chant's alternation.
   * `trace` is the outline segment (or star point) index the
   * step lights. The zero step's trace is null — an explicit
   * no-trace, not an omitted field: zero sounds with the
   * outline unlit, and the sides or points light from one.
   * The shapes that do not count have no steps at all. */
  function chantPlan(s) {
    var plan = [{ part: 'whole', shape: s.id }];
    countSteps(s).forEach(function (v) {
      plan.push({ part: 'step', value: v,
        trace: v === 0 ? null : v - 1 });
    });
    plan.push({ part: 'whole', shape: s.id });
    return plan;
  }

  /* The trio for a target: the target, its TRUE RIVAL, and
   * one other — drawn only from shapes already introduced
   * (a rival never enters a trio before its own
   * introduction; the caller passes the introduced ids in
   * introduction order). When the rival is not yet
   * introduced, the trio is target + two others: the rival
   * rule yields to the introduction rule, never the reverse.
   * Returns [{id, role}] in draw order; the caller shuffles
   * the presentation. */
  function trioFor(targetId, introduced, rng) {
    var rand = rng || Math.random;
    var target = shape(targetId);
    if (!target) return [];
    var pool = (introduced || ids()).filter(function (id) {
      return id !== targetId && shape(id);
    });
    var items = [{ id: targetId, role: 'target' }];
    var used = { }; used[targetId] = true;
    if (pool.indexOf(target.rival) !== -1) {
      items.push({ id: target.rival, role: 'rival' });
      used[target.rival] = true;
    }
    var rest = pool.filter(function (id) { return !used[id]; });
    while (items.length < 3 && rest.length) {
      var pick = rest.splice(Math.floor(rand() * rest.length), 1)[0];
      items.push({ id: pick, role: 'other' });
    }
    return items;
  }

  /* One shape's SVG, as a string: the filled silhouette
   * (class sq-fill) under its outline segments (class
   * sq-seg, one per segment, data-seg indexed for the trace),
   * plus Star's point markers (class sq-point). The page
   * builds its display and its choice buttons from this one
   * builder, so a shape looks the same everywhere it stands.
   * `label` becomes the svg's accessible name. */
  function svgFor(s, label) {
    /* The fill is the closed silhouette: for segmented
     * polygons the segments are open lines, so the fill path
     * walks their start points in order and closes;
     * single-segment shapes fill their own path. */
    var fillD;
    if (s.segments.length > 1) {
      var starts = s.segments.map(function (d) {
        var m = /M([\d.]+) ([\d.]+)/.exec(d);
        return m[1] + ' ' + m[2];
      });
      fillD = 'M' + starts.join(' L') + ' Z';
    } else fillD = s.segments[0];
    var fill = '<path class="sq-fill" d="' + fillD + '"/>';
    var segs = s.segments.map(function (d, i) {
      return '<path class="sq-seg" data-seg="' + i + '" d="' + d + '"/>';
    }).join('');
    var pts = (s.points || []).map(function (p, i) {
      return '<circle class="sq-point" data-point="' + i + '" cx="' +
        p[0] + '" cy="' + p[1] + '" r="5"/>';
    }).join('');
    return '<svg viewBox="0 0 100 100" role="img" aria-label="' +
      (label || cap(s.name)) + '">' + fill + segs + pts + '</svg>';
  }

  /* The difficulty ladder, declared once, in this subject's
   * own terms: stages. The age presets (age-presets.js) pick
   * a band of rungs; the band is the WORKING SET — which of
   * the eligible shapes the rotation introduces and works —
   * while the bank itself stays the eligibility pool.
   * Stage 1 comes in two bands: its first half (introduction
   * orders 1–5, Circle → Oval) for the youngest, and the
   * whole stage. Stage 2 is declared ahead of its content:
   * no shape carries stage 2 yet (Hexagon opens it, per the
   * header), so the rung stands empty until the Stage 2
   * content build lands — an empty rung is a destination,
   * not an error. A shape joins a rung by its `stage`
   * (absent = 1) and its introduction `order`. */
  var LADDER_RUNGS = {
    'stage-1-first': { stage: 1, maxOrder: 5 },
    'stage-1': { stage: 1, maxOrder: 9 },
    'stage-2': { stage: 2, maxOrder: Infinity }
  };
  var LADDER_ORDER = ['stage-1-first', 'stage-1', 'stage-2'];
  function ladderItems(rungIds) {
    var wanted = (rungIds || []).map(function (id) {
      return LADDER_RUNGS[id];
    }).filter(Boolean);
    return SHAPES.filter(function (s) {
      return wanted.some(function (rung) {
        return (s.stage || 1) === rung.stage && s.order <= rung.maxOrder;
      });
    }).map(function (s) { return s.id; });
  }
  var LADDER = { rungs: LADDER_RUNGS, order: LADDER_ORDER,
    itemsFor: ladderItems };

  var api = { SHAPES: SHAPES, shape: shape, ids: ids,
    countSteps: countSteps, chantText: chantText,
    chantPlan: chantPlan, trioFor: trioFor, svgFor: svgFor,
    LADDER: LADDER };
  root.ShapesBank = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
