'use strict';
/* Power of Ten — the big-10 callout (Matt, 2026-12-31;
 * arcs reworked 2027-01-01 on his device verdict): a
 * fairly large green "10" naming the focal ten on the
 * board itself. Where the page margin holds it, it stands
 * right of the top garage, level with the crack above the
 * focal ten; on a phone, where the column fills the
 * width, it drops into the focal garage's own count lane,
 * directly under its ten. From either seat it draws ONE
 * smooth arc per green box the moment names — two boxes,
 * two arcs; one box, one arc — each arc drawn by the
 * travelling dot through the shared animator. The first
 * drawn build's short straight stub to the row band
 * pointed at no box and read as a tick (Matt's verdict,
 * 2027-01-01); the bracket pair and the seam route are
 * both retired designs.
 *
 * The lifecycle this suite pins, on both operations:
 *   - absent before the ten's moment (question 1 in
 *     addition, the approach in subtraction);
 *   - present from the ten's moment (the completion /
 *     landing beat) through the second question — exactly
 *     one arc, a true curve, ending on the focal ten's
 *     green box;
 *   - retired at the second answer;
 *   - back at the settle with the outlines — a
 *     subtraction settle's two arcs landing on the opened
 *     ten's two boxes (the grid cluster's box and the
 *     corridor cluster's box, the second by the two-arc
 *     road sweep);
 *   - a first-ten lesson centres the numeral on its single
 *     row; reduced motion draws the arrows whole (.still);
 *   - every arrow is one ArrowRender path (shaft and
 *     hand-drawn head in a single stroke);
 *   - addition's first question also earns the panel-ten
 *     arrow: once the ten completes and the bridge dance
 *     settles, a dot draws from beside the panel's bridge
 *     10 up to beside the focal box, through the same
 *     shared draw, in the shared arrow ink; it stands
 *     through the second question, retires at the second
 *     answer, and does not return at the settle.
 *     Subtraction draws none;
 *   - document coordinates: a scroll change plus a layout
 *     redraw leaves every coordinate untouched, and the
 *     module registers no scroll listener.
 *
 * Geometry is stubbed at the prototype level (the pattern
 * the quantity suites use, generalised): every .obj glyph,
 * rowband, grid and side reports a fixed DOCUMENT rect,
 * reported viewport-shifted by the suite's scroll offset,
 * exactly as a real browser reports it — so docRect in the
 * panel nets the same document coordinates at any scroll. */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

const drive = require('./test-helpers/power-lesson-drive.cjs');
drive.bindOk(ok);
const { bootPowerQuest, settle, startLesson, tapAnswer, panelOf } = drive;
const source = readFileSync('power-of-ten.js', 'utf8');

async function tick(t, ms) { for (let i = 0; i < ms; i += 100) await t.vt.advance(100); }

const GEO_DESKTOP = { pageW: 1024, side: [80, 180, 640, 740],
  grid: [100, 577], band: [97, 583], car: [110, 56, 44], laneTop: 600 };
const GEO_PORTRAIT = Object.assign({}, GEO_DESKTOP, { pageW: 806 });
const GEO_PHONE = { pageW: 540, side: [4, 180, 532, 740],
  grid: [10, 520], band: [7, 526], car: [17, 52, 40], laneTop: 600 };

function stubGeometry(t, scroll, geo) {
  const R = (left, top, width, height) => ({ left: left, top: top - scroll.y,
    right: left + width, bottom: top - scroll.y + height,
    width: width, height: height, x: left, y: top - scroll.y });
  const orig = t.w.Element.prototype.getBoundingClientRect;
  function objRect(obj) {
    const grid = obj.closest('.grid');
    if (grid) {
      const idx = Array.from(grid.querySelectorAll('.obj')).indexOf(obj);
      const baseTop = grid.id === 'left-grid' ? 200 : 700;
      return R(geo.car[0] + (idx % 10) * geo.car[1],
        baseTop + 6 + Math.floor(idx / 10) * 60, geo.car[2], 30);
    }
    const corridor = obj.closest('.cancel-corridor, .quest-seam');
    if (corridor) {
      const idx = Array.from(corridor.querySelectorAll('.obj')).indexOf(obj);
      return R(300 + idx * 56, 500, 44, 30);
    }
    return R(0, 0, 0, 0);
  }
  t.w.Element.prototype.getBoundingClientRect = function () {
    const el = this;
    const cls = el.classList;
    const obj = cls && cls.contains('obj') ? el
      : (el.parentElement && el.parentElement.classList &&
         el.parentElement.classList.contains('obj') ? el.parentElement : null);
    if (obj) return objRect(obj);
    if (cls && cls.contains('rowband')) {
      const grid = el.closest('.grid');
      const i = Array.from(grid.querySelectorAll('.rowband')).indexOf(el);
      const baseTop = grid.id === 'left-grid' ? 200 : 700;
      return R(geo.band[0], baseTop + i * 60, geo.band[1], 44);
    }
    if (cls && cls.contains('grid')) {
      return el.id === 'left-grid' ? R(geo.grid[0], 200, geo.grid[1], 360)
        : R(geo.grid[0], 700, geo.grid[1], 200);
    }
    if (cls && cls.contains('side')) {
      return R(geo.side[0], geo.side[1], geo.side[2], geo.side[3]);
    }
    if (cls && cls.contains('count-lane')) {
      return R(geo.grid[0], geo.laneTop, geo.grid[1], 67);
    }
    if (cls && cls.contains('power-ten-anchor')) {
      /* The panel sits below the board: its bridge "10"
       * reports a fixed rect down there, so the panel-ten
       * arrow has real endpoints to draw between. */
      return R(150, 1080, 34, 30);
    }
    return orig.call(el);
  };
  Object.defineProperty(t.d.documentElement, 'clientWidth',
    { value: geo.pageW, configurable: true });
  Object.defineProperty(t.w, 'scrollY', { configurable: true, get: () => scroll.y });
}

function callout(t) {
  const num = t.d.querySelector('.power-ten-bignum');
  const arrows = Array.from(t.d.querySelectorAll('.power-ten-callout-arrow'));
  const dots = Array.from(t.d.querySelectorAll('.power-ten-callout-dot'));
  return { num: num, arrows: arrows, dots: dots,
    shaftQs: arrows.map((p) => {
      /* Quadratic segments in the whole path, minus the
       * head's own three: what remains is the shaft's —
       * a true arc carries at least one, a routed chain
       * two; a straight stub carries none. */
      return (p.getAttribute('d').match(/ Q /g) || []).length - 3;
    }),
    ends: arrows.map((p) => {
      /* Each arrow is one ArrowRender path — shaft and
       * hand-drawn head in a single stroke — so the path's
       * last two numbers are the head's tip. */
      const nums = p.getAttribute('d').match(/-?\d+(\.\d+)?/g);
      return nums.slice(-2).join(' ');
    }) };
}

/* The drawn arrows, caught at the standing moment:
 * poll in small steps until the numeral appears, then
 * judge the draw before any more time passes — no arrow
 * may exist drawn before its moment, and every arrow
 * starts with its dot down by the numeral. */
async function judgeDrawStart(t, opts, op) {
  for (let i = 0; i < 900 && !callout(t).num; i++) await t.vt.advance(10);
  const c0 = callout(t);
  ok(!!c0.num, op + ': the big 10 appears at the ten\'s moment');
  if (opts.still) {
    ok(c0.dots.length === 0 &&
      c0.arrows.every((p) => !p.style.strokeDashoffset),
      op + ': reduced motion stands the arrows whole, dotless, undrawn');
    return;
  }
  ok(c0.arrows.length > 0 && c0.dots.length === c0.arrows.length,
    op + ': a dot lands by the numeral for every arrow at the draw\'s start');
  ok(c0.arrows.every((p) => parseFloat(p.style.strokeDashoffset) >=
      0.8 * parseFloat(p.style.strokeDasharray)),
    op + ': no arrow is drawn before its moment — each starts un-drawn and grows');
}

function panelArrow(t) {
  return t.d.querySelector('.power-ten-panel-arrow');
}

/* The panel-ten arrow is DELETED (Matt, 2027-01-01):
 * the long violet perimeter arrow from the panel's
 * bridge 10 up the board's right lane pointed from the
 * wrong thing to the wrong thing, so it goes entirely —
 * no element, and no draw call for it, at any point of
 * the lesson, on either operation. */
function panelArrowPins(t, op, opts, drawCalls) {
  ok(!panelArrow(t),
    op + ': no panel-ten arrow stands at the second question (deleted)');
  ok(drawCalls.filter((x) => x === 'power-ten-panel-arrow').length === 0,
    op + ': the panel-ten arrow is never drawn (deleted)');
}

/* The second question's arc ends (and, on the phone
 * lane seat, its start): the tip lands a hair short of
 * the focal box — at its right edge on the crack seat,
 * at its middle on Matt's lane route — and the lane
 * route leaves from the numeral's left side. */
/* The head's width across its base corners — the
 * settle pair's cute triangle spans 19, the dart
 * every other callout arc keeps spans 13. */
function headWidth(d) {
  const pts = Array.from(d.matchAll(/Q\s*-?[\d.]+ -?[\d.]+ (-?[\d.]+) (-?[\d.]+)/g))
    .map((m) => [parseFloat(m[1]), parseFloat(m[2])]);
  const b1 = pts[pts.length - 3], b2 = pts[pts.length - 2];
  return Math.round(Math.hypot(b1[0] - b2[0], b1[1] - b2[1]));
}

/* Concavity (Matt, 2027-01-02): the standard head
 * SCOOPS inward — every head curve's midpoint lies
 * strictly inside the straight triangle tip–b1–b2.
 * A convex head bulges out, its midpoints fall
 * outside, and it reads not cute. */
function headScoopsIn(d) {
  const segs = Array.from(d.matchAll(/Q\s*(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+)/g))
    .map((m) => ({ c: [parseFloat(m[1]), parseFloat(m[2])],
      e: [parseFloat(m[3]), parseFloat(m[4])] }));
  const head = segs.slice(-3);
  const tip = segs[segs.length - 4].e;
  const b1 = head[0].e, b2 = head[1].e;
  const mid = (p0, c, p1) => [0.25 * p0[0] + 0.5 * c[0] + 0.25 * p1[0],
    0.25 * p0[1] + 0.5 * c[1] + 0.25 * p1[1]];
  const inside = (p) => {
    const s = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) -
      (b[1] - a[1]) * (c[0] - a[0]);
    const d1 = s(tip, b1, p), d2 = s(b1, b2, p), d3 = s(b2, tip, p);
    return (d1 > 0.5 && d2 > 0.5 && d3 > 0.5) ||
      (d1 < -0.5 && d2 < -0.5 && d3 < -0.5);
  };
  return inside(mid(tip, head[0].c, b1)) &&
    inside(mid(b1, head[1].c, b2)) &&
    inside(mid(b2, head[2].c, tip));
}

function judgeQ2Ends(c, opts, op) {
if (opts.q2End) {
  ok(c.ends.indexOf(opts.q2End) >= 0,
    op + ': the arc lands on the focal ten\'s green box (' +
      c.ends.join(' / ') + ')');
}
if (opts.q2End) {
  ok(c.arrows.every((p) => headWidth(p.getAttribute('d')) === 13),
    op + ': the second-question arcs keep the dart head (' +
      c.arrows.map((p) => headWidth(p.getAttribute('d'))).join(' / ') + ')');
}
if (opts.q2Start) {
  const starts = c.arrows.map((p) => {
    const m = p.getAttribute('d').match(/M\s*(-?[\d.]+) (-?[\d.]+)/);
    return m ? m[1] + ' ' + m[2] : '';
  });
  ok(starts.indexOf(opts.q2Start) >= 0,
    op + ': the arc leaves from the pinned start (' +
      starts.join(' / ') + ')');
}
}

async function driveCallout(page, op, problem, opts) {
  const t = bootPowerQuest(page, op, problem);
  const scroll = { y: 0 };
  stubGeometry(t, scroll, opts.geo || GEO_DESKTOP);
  if (!opts.reduced) {
    t.w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  }
  t.w.scrollTo = () => {};
  /* The shared draw is the only draw-on mechanism: spy
   * on it so the drives can pin who drew what. */
  const drawCalls = [];
  const realDrawArc = t.w.ArrowRender.drawArc;
  t.w.ArrowRender.drawArc = function (svg, spec) {
    drawCalls.push(spec && spec.pathClass);
    return realDrawArc.apply(null, arguments);
  };
  const seen = [];
  try {
    await startLesson(t, seen, op);
    ok(!callout(t).num, op + ': no callout before the ten\'s moment');
    const a = Number(t.d.querySelector('.power-ten-base').textContent);
    const b = Number(t.d.querySelector('.power-ten-operand').textContent);
    const spec = t.w.PowerOfTen.plan(op, a, b);
    await tapAnswer(t, seen, spec.distance,
      { slot: 'question1:' + op, reached: op + ': the first piece starts' });
    await judgeDrawStart(t, opts, op);
    await settle(t, seen, () => drive.choicesOf(t).length > 0 &&
        panelOf(t).dataset.stage === '1', op + ': the second question presents');
    await tick(t, 2000);
    let c = callout(t);
    ok(!!c.num && c.num.textContent === '10',
      op + ': the big 10 stands through the second question');
    ok(c.num.style.left === opts.numLeft && c.num.style.top === opts.numTop,
      op + ': the numeral seats right of the board at the crack (left ' +
        c.num.style.left + ', top ' + c.num.style.top + ')');
    ok(c.arrows.length === 1,
      op + ': the second question carries ONE callout arc — one green ' +
        'box, one arc (got ' + c.arrows.length + ')');
    ok(c.shaftQs.every((q) => q >= 1),
      op + ': the arc is a true curve, not a straight stub (shaft Qs ' +
        c.shaftQs.join(' / ') + ')');
    judgeQ2Ends(c, opts, op);
    ok(c.arrows.every((p) => p.getAttribute('class').includes(opts.still ? 'still' : 'draw')),
      op + ': the arrows ' + (opts.still ? 'stand whole under reduced motion' : 'draw on'));
    if (!opts.still) {
      ok(c.dots.length === 0 &&
        c.arrows.every((p) => p.style.strokeDashoffset === '0'),
        op + ': the draw completes — every arrow stands whole, the dots are gone');
    }
    panelArrowPins(t, op, opts, drawCalls);
    await finishCallout(t, seen, spec, opts, scroll, c, op);
  } finally { t.close(); }
}

/* Scroll integrity, the second answer's retirement, and
 * the settle return — the back half of every drive. */
/* The settle's end pins (Matt's gap rule + his
 * direct-pair rule): every arc stops a hair short of
 * the outline it points to, on the line from the
 * numeral's centre to its box's centre. */
function judgeSettleEnds(t, c, opts, op) {
  /* The two-box settle (subtraction): BOTH arcs are
   * Matt's direct pair (2027-01-01) — one natural
   * curve each from the numeral's centre toward its
   * box's centre, stopping the 5px gap short of the
   * outline where that line meets it. The ends are
   * pinned literally per drive (the geometry is the
   * spec), and each arc must be a SINGLE shaft curve:
   * the routed two-arc road chain the corridor arc
   * used to be reversed direction mid-draw and is
   * gone. */
  const rends = c.ends.map((e) => e.split(' ')
    .map((v) => Math.round(parseFloat(v))).join(' '));
  if (opts.corridorEnd) {
    const ci = rends.indexOf(opts.corridorEnd);
    ok(ci >= 0,
      op + ': a settle arc stops a hair short of the corridor box (' +
        c.ends.join(' / ') + ', want ' + opts.corridorEnd + ')');
    ok(ci >= 0 && c.shaftQs[ci] === 1,
      op + ': the corridor arc is one natural curve, not a routed chain');
  }
  if (opts.settleStarts) {
    const starts = c.arrows.map((p) => {
      const m = p.getAttribute('d').match(/M\s*(-?[\d.]+) (-?[\d.]+)/);
      return m ? Math.round(parseFloat(m[1])) + ' ' +
        Math.round(parseFloat(m[2])) : '';
    });
    ok(JSON.stringify(starts) === JSON.stringify(opts.settleStarts),
      op + ': the pair starts a breath clear of the digit (' +
        starts.join(' / ') + ', want ' + opts.settleStarts.join(' / ') + ')');
  }
  if (opts.corridorEnd || opts.settleGridEnd) {
    ok(c.arrows.every((p) => headWidth(p.getAttribute('d')) === 19),
      op + ': the settle pair finishes in the cute triangle head (' +
        c.arrows.map((p) => headWidth(p.getAttribute('d'))).join(' / ') + ')');
    ok(c.arrows.every((p) => headScoopsIn(p.getAttribute('d'))),
      op + ': the triangle head scoops concave on every side, never convex');
  }
  if (opts.settleGridEnd) {
    const gi = rends.indexOf(opts.settleGridEnd);
    ok(gi >= 0,
      op + ': the grid settle arc stops a hair short of its box (' +
        c.ends.join(' / ') + ', want ' + opts.settleGridEnd + ')');
    ok(gi >= 0 && c.shaftQs[gi] === 1,
      op + ': the grid settle arc is one natural curve');
  }
}

async function finishCallout(t, seen, spec, opts, scroll, c, op) {
  const beforeD = c.arrows.map((p) => p.getAttribute('d')).join('|');
  scroll.y = 900;
  t.w.dispatchEvent(new t.w.Event('resize'));
  await tick(t, 120);
  c = callout(t);
  ok(!!c.num && c.num.style.left === opts.numLeft && c.num.style.top === opts.numTop &&
      c.arrows.map((p) => p.getAttribute('d')).join('|') === beforeD,
    op + ': scrolling and redrawing move nothing (document coordinates)');
  scroll.y = 0;
  const btn = drive.choicesOf(t).find((x) =>
    Number(x.dataset.value) === spec.remainder);
  btn.click();
  await tick(t, 800);
  ok(!callout(t).num, op + ': the second answer retires the callout');
  ok(!panelArrow(t), op + ': still no panel-ten arrow after the second answer (deleted)');
  const speak = t.d.querySelector('.power-ten-speak');
  await settle(t, seen, () => panelOf(t).classList.contains('power-ten-complete') &&
      speak && !speak.hidden, op + ': the lesson completes');
  c = callout(t);
    ok(!!c.num, op + ': the callout stands again at the settle');
    ok(!panelArrow(t),
      op + ': no panel-ten arrow at the settle either (deleted)');
    ok(c.arrows.length === opts.settleArrows,
      op + ': the settle draws ' + opts.settleArrows + ' arrows (got ' + c.arrows.length + ')');
    ok(c.shaftQs.every((q) => q >= 1),
      op + ': every settle arrow is a true arc (shaft Qs ' +
        c.shaftQs.join(' / ') + ')');
    if (opts.corridorEnd) judgeSettleEnds(t, c, opts, op);
    await tick(t, 2000);
    const cDone = callout(t);
    if (opts.still) {
      ok(cDone.dots.length === 0,
        op + ': the settle stands its arrows whole, dotless');
    } else {
      ok(cDone.dots.length === 0 &&
        cDone.arrows.every((p) => p.style.strokeDashoffset === '0'),
        op + ': the settle draw completes — arrows whole, dots gone');
    }
}

(async () => {
  /* 15 + 6 and 25 − 6: the focal ten's cars span the
   * second row (union 110..658 × 266..296), so its green
   * box (pad 5) ends at x 663, centre height 281; the
   * board column's right edge is 720, so the numeral
   * seats at 744, top 252 − 33 = 219, and the one arc
   * stops a hair short of the box's right edge (Matt's
   * rule: the head never touches the outline) at
   * 668 281 — the outline's edge plus the 5px gap. */
  const later = { numLeft: '744px', numTop: '219px', q2End: '668 281',
    still: false, settleArrows: 1 };
  await driveCallout('addition-quest.html', 'addition',
    { operation: 'addition', a: 15, b: 6 }, later);
  await driveCallout('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 25, b: 6 },
    Object.assign({}, later, { settleArrows: 2, corridorEnd: '850 515', settleGridEnd: '612 281', settleStarts: ['739 255', '799 290'] }));
  /* 11 − 7, reduced motion: the ten is the single row
   * (union top 206..236), its box centre 221; the
   * numeral centres on the crack above it. */
  await driveCallout('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 11, b: 7 },
    { numLeft: '744px', numTop: '189px', q2End: '668 221',
      still: true, reduced: true, settleArrows: 2, corridorEnd: '746 515', settleGridEnd: '338 221', settleStarts: ['739 222', '758 259'] });
  /* Portrait tablet (page 806, column right edge 720 —
   * an 86px margin): the seat adapts instead of falling
   * back — a 10px gap and the size capped by the margin
   * (56px), still at the crack above the focal row. */
  await driveCallout('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 25, b: 6 },
    { numLeft: '730px', numTop: '224px', q2End: '668 281',
      still: false, settleArrows: 2, corridorEnd: '850 515', settleGridEnd: '612 281', settleStarts: ['725 255', '779 285'], geo: GEO_PORTRAIT });
  /* Phone (page 540, the column filling the width): the
   * margin cannot hold the numeral, so it drops into the
   * focal garage's own count lane (stubbed at top 600,
   * height 67, right edge 530) — size capped by the lane
   * (61px), right-aligned (left 446), vertically centred
   * (top 603). At the second question its arc leaves
   * the numeral's LEFT side (443, at the lane's centre
   * height 633.5) and rises to the MIDDLE of the focal
   * box (box centre x 271), stopping a hair below its
   * bottom edge (box bottom 301, tip y 306 — the 5px
   * gap): Matt's route (2027-01-01) — the old hop off
   * the numeral's top read as a cramped tick above the
   * "1". (The settle's lane arc keeps the top route —
   * the final arrow he called perfect.) At the settle
   * the corridor cluster
   * gets its own arc too (Matt, 2027-01-01: two green
   * boxes, two arcs, on every seat) — the two-arc road
   * sweep down the board's right side. */
  await driveCallout('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 25, b: 6 },
    { numLeft: '446px', numTop: '603px', q2End: '271 306', q2Start: '443 633.5',
      still: false, settleArrows: 2, corridorEnd: '850 515', settleGridEnd: '483 281', settleStarts: ['461 599', '527 621'], geo: GEO_PHONE });
  ok(!/addEventListener\('scroll'/.test(source),
    'the panel registers no scroll listener (document coordinates only)');
  console.log('power-big-ten: ' + checks + ' checks passed — the big-10 callout arcs to the green boxes of the focal ten, on both operations');
})().catch((e) => { console.error(e); process.exit(1); });
