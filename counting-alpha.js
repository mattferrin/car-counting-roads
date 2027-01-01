/* Count Solve — the NUMBER RIBBON (counting-alpha.js).
 *
 * The alphabet line's analogue (reading-alpha.js), on the SAME
 * mechanism, with a numbers provider: when an exercise
 * completes, the committed number stays in place — in the
 * question box for encoding, where its question was asked;
 * in the equation bar for decoding, whose numeral stands
 * there asking and answered alike — and a subdued stream
 * of neighbouring numbers fades in behind it — a window on
 * the number line, ±7 stations — running on one flowing
 * curve through the answered box, so the child can see the
 * number inside its neighbourhood. The answered number has
 * no stream box of its own: its revealed box IS the
 * station, painted above the stream. The stream runs
 * BEHIND the answered box and every control (the z-order
 * and the card clip live in count-quest.css), and a tail
 * too long for the card leaves through its edge — a tail
 * leaving the card is the design, not a defect.
 *
 * The mechanism is reading-alpha.js's, mirrored module for
 * module (the typing chat owns reading-alpha.js; the two
 * providers pin their shared constants and palette in
 * counting-alpha.test.cjs so they cannot drift silently —
 * the eventual single-source merge is one module with two
 * sequence providers):
 *
 *   - stations walk the curve outward from the centre; a
 *     station whose glyph would fall under the answered box
 *     is nudged along the curve, the smallest step at a
 *     time, until the glyph clears the box's face — the
 *     overlap rule, and the only clearance there is (boxes
 *     may tuck; a glyph is never covered);
 *   - sizes scale from the measured box; the layout is
 *     measured from the real box and the real card at paint
 *     time, the box's centre from its rect (steady under
 *     the answer-pop) and its size from its layout size;
 *   - a whisper-faint path under the boxes joins their
 *     centres across the whole card;
 *   - the neighbours wear the most present of the greys, a
 *     touch larger; the palette is the alphabet's own.
 *
 * The numbers provider's declared differences:
 *
 *   - the scale reference is the box's HEIGHT (MOCK_H): a
 *     number box grows WIDER with its digits but never
 *     taller, so the height is the steady measure (the
 *     alphabet's one-letter box scales from its width);
 *   - station boxes size to their digits (1-digit narrow,
 *     2 wider, 3 widest), so the walk's step is the wider
 *     of the base pitch and the two half-widths plus air
 *     — the stream stays loose (more air than box) even
 *     around two-digit stations;
 *   - the curve climbs for numbers (larger numbers rise to
 *     the right) and runs calmer than the letters' (SLOPE /
 *     AMP / WAVE below): a mild climb with a slight bow,
 *     never a steep up-and-down;
 *   - tens are landmarks in a deeper shade (the alphabet
 *     has no landmark class);
 *   - past zero the window runs into the negatives, and a
 *     negative station is spun a half-turn around the
 *     station (the number line turned around zero: upside
 *     down and backwards). Its minus rides INSIDE the box
 *     as normal notation ("-3"), turning with the glyph it
 *     belongs to (Matt, 2026-12-30: mark negative numbers
 *     normally, inside the boxes — no floating signs
 *     outside them); positives stay plain, zero stays
 *     unsigned, and negatives are never choices or
 *     answers.
 *
 * The ribbon belongs to the completion moment ONLY: it is
 * never present while the question is open. The controller
 * (count-quest.js) re-renders the equation at every state
 * change and calls renderLine() after each render; the
 * ribbon paints only when the answered surface shows a
 * committed number, and any other render clears it. Both
 * operations get it — a committed number is a committed
 * number — each in its own question's home: the question
 * box for encoding, the bar for decoding.
 *
 * Loaded before the controller; the controller hands its
 * context (deps) to create() once, at session setup. */
(function () {
  'use strict';

  var MOCK_H = 76;      // the count answer box's height at
                        // mock scale (px): the scale reference
  var SLOPE = 0.30;     // the climb (provider: calmer than
                        // the letters' 0.34)
  var AMP = 7;          // the bow's amplitude, mock scale
                        // (letters: 13 — numbers run gentler)
  var WAVE = 64;        // the bow's wavelength, mock scale
  var PITCH = 34;       // the walk's base step, mock scale
  var AIR = 6;          // the least air between two station
                        // boxes along the walk, mock scale
  var NUDGE = 2;        // the glyph-clearance step (shared
                        // with reading-alpha.js, pinned)
  var FAR_AT = 9;       // distance past which stations fade
                        // further (shared, pinned)
  var MAX_TILT = 32;    // a box never turns past this
                        // (shared, pinned)
  var WINDOW = 7;       // stations each way on the line
  var GREYS = 6;        // the varying pale fills
                        // (count-quest.css, the alphabet's
                        // own palette, pinned)
  var BASE_W = { 1: 30, 2: 42, 3: 54 };  // by digit count
  var NEAR_UP = 1.18;   // the neighbours, a touch larger

  /* The curve's height at travel s from the answered
   * centre, and its tilt there, in degrees. Pure. Screen y
   * grows downward, so the climb is negative: larger
   * numbers rise to the right. */
  function curveY(s, u) {
    return -(SLOPE * s) - AMP * u * Math.sin(s / (WAVE * u));
  }
  function curveTilt(s, u) {
    var d = -(SLOPE + (AMP / WAVE) * Math.cos(s / (WAVE * u)));
    var deg = Math.atan(d) * 180 / Math.PI;
    return Math.max(-MAX_TILT, Math.min(MAX_TILT, deg));
  }

  function digitsOf(v) { return String(Math.abs(v)).length; }

  /* A station's box width at scale u: sized to its digits,
   * the neighbours a touch larger. (Heights live in
   * count-quest.css: a number box never grows taller.) */
  function stationSize(v, near, u) {
    var d = Math.min(digitsOf(v), 3);
    var w = BASE_W[d] + Math.max(0, digitsOf(v) - 3) * 12;
    if (near) { w = Math.round(w * NEAR_UP); }
    return { w: Math.round(w * u), wClass: 'cq-num-w' + d };
  }

  /* The whole layout, pure: the window's stations (the
   * answered value has none — its box is the station) as
   * centre offsets from the answered box's centre, in value
   * order, for the answered value and the measured box.
   * Stations walk the curve outward from the centre; each
   * step is the looser of the base pitch and the two
   * half-widths plus air, and a station whose glyph would
   * fall under the box is nudged along the curve until the
   * glyph clears the box's face — the overlap rule. */
  function layoutWindow(boxW, boxH, value) {
    var u = Math.max(boxH / MOCK_H, 1);
    function covered(x, y, gh) {
      return Math.abs(x) < boxW / 2 + gh && Math.abs(y) < boxH / 2 + gh;
    }
    function walk(dir, values) {
      var out = [], x = 0, prevHalf = 0;
      values.forEach(function (v, n) {
        var near = Math.abs(v - value) === 1;
        var size = stationSize(v, near, u);
        var step = Math.max(PITCH * u,
          prevHalf + size.w / 2 + AIR * u);
        x += dir * step;
        var y = curveY(x, u);
        var gh = size.w / 2 * 0.55 + (near ? 1.5 * u : 0);
        var guard = 0;
        while (covered(x, y, gh) && guard < 80) {
          x += dir * NUDGE * u; y = curveY(x, u); guard++;
        }
        out.push({ v: v, x: x, y: y, near: near, size: size });
        prevHalf = size.w / 2;
      });
      return out;
    }
    var left = [], right = [];
    for (var d = 1; d <= WINDOW; d++) {
      left.push(value - d); right.push(value + d);
    }
    var stations = walk(-1, left).reverse().concat(walk(1, right));
    stations.forEach(function (st) {
      st.tilt = curveTilt(st.x, u);
      st.neg = st.v < 0;
      st.ten = st.v % 10 === 0;
      st.far = Math.abs(st.v - value) > FAR_AT;
      st.grey = ((st.v % GREYS) + GREYS) % GREYS;
    });
    return { u: u, stations: stations };
  }

  /* Measure, in the host's own coordinates: the revealed
   * box (the station) and the card that clips the ribbon,
   * as the box's centre, its size and the card's rect. The
   * card is the answered surface's own card: the bar for
   * decoding's numeral (the host's .eqbar ancestor), the
   * question box itself for encoding's answer (the host IS
   * the box). The box's CENTRE comes from its rect (steady
   * under the answer-pop, which scales about the centre)
   * but its SIZE comes from its layout size — see the
   * header. */
  function measureStation(host, targetSpan) {
    var hostRect = host.getBoundingClientRect();
    var boxRect = targetSpan.getBoundingClientRect();
    var cardEl = host.closest
      ? (host.closest('.eqbar') || host.closest('.cq-question')) : null;
    var cardRect = cardEl ? cardEl.getBoundingClientRect() : hostRect;
    return {
      cx: boxRect.left + boxRect.width / 2 - hostRect.left,
      cy: boxRect.top + boxRect.height / 2 - hostRect.top,
      boxW: targetSpan.offsetWidth, boxH: targetSpan.offsetHeight,
      cardX: cardRect.left - hostRect.left,
      cardY: cardRect.top - hostRect.top,
      cardW: cardRect.width, cardH: cardRect.height };
  }

  /* The whisper-faint path under the boxes, joining every
   * station centre and the answered centre in value order,
   * drawn over the card's whole rect (its stroke and width
   * live in count-quest.css). */
  function pathUnderlay(st, value, stations) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'cq-num-path');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.left = st.cardX + 'px';
    svg.style.top = st.cardY + 'px';
    svg.style.width = st.cardW + 'px';
    svg.style.height = st.cardH + 'px';
    svg.setAttribute('viewBox', '0 0 ' + st.cardW + ' ' + st.cardH);
    var byValue = {};
    stations.forEach(function (s) { byValue[s.v] = s; });
    var pts = [];
    for (var v = value - WINDOW; v <= value + WINDOW; v++) {
      var p = v === value ? { x: 0, y: 0 } : byValue[v];
      pts.push((st.cx - st.cardX + p.x).toFixed(1) + ' ' +
        (st.cy - st.cardY + p.y).toFixed(1));
    }
    var path = document.createElementNS(NS, 'path');
    path.setAttribute('d', 'M' + pts.join(' L'));
    svg.appendChild(path);
    return svg;
  }

  function cellClass(station) {
    return 'cq-num-st ' + station.size.wClass + ' cq-num-g' + station.grey +
      (station.near ? ' cq-num-near' : '') +
      (station.ten ? ' cq-num-ten' : '') +
      (station.neg ? ' cq-num-neg' : '') +
      (station.far ? ' cq-num-far' : '');
  }

  function create(deps) {

    /* (Re)paint the number ribbon behind the committed
     * number; clear it whenever the answered surface is not
     * showing a committed number. Called by the controller
     * after every equation render, and on resize. The host
     * is the operation's own question surface: the bar for
     * decoding, the question box for encoding. */
    function renderLine() {
      var cur = deps.cur();
      var host = deps.$(cur && cur.decoding
        ? 'count-equation' : 'question-box');
      var old = host.querySelector('.cq-num');
      if (old) old.remove();
      if (!cur) return;
      var targetSpan = null;
      if (cur.decoding) {
        /* Decoding's station is its given numeral — but only
         * once the exercise is finished: while the question
         * is open the numeral stands alone, ribbonless. */
        if (!(cur.done || cur.complete)) return;
        targetSpan = host.querySelector('span');
      } else {
        targetSpan = host.querySelector('.q.revealed');
      }
      if (!targetSpan) return; // the question is still open
      var value = cur.value;

      var st = measureStation(host, targetSpan);
      var layout = layoutWindow(st.boxW, st.boxH, value);
      var wrap = deps.el('div', 'cq-num');
      wrap.setAttribute('aria-hidden', 'true');
      wrap.style.setProperty('--cq-num-u', layout.u);
      wrap.appendChild(pathUnderlay(st, value, layout.stations));
      layout.stations.forEach(function (station) {
        /* The glyph is the number as written: a negative
         * station's text is "-3" — minus and digits
         * together, turning with the station's flip, since
         * the text rides inside the turned span. */
        var span = deps.el('span', cellClass(station),
          String(station.v));
        span.style.left = (st.cx + station.x) + 'px';
        span.style.top = (st.cy + station.y) + 'px';
        span.style.transform = 'translate(-50%, -50%) rotate(' +
          (station.tilt + (station.neg ? 180 : 0)).toFixed(1) + 'deg)';
        wrap.appendChild(span);
      });
      host.appendChild(wrap);
    }

    return { renderLine: renderLine };
  }

  window.CountingAlpha = { create: create };
})();
