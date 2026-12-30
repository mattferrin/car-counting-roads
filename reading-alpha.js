/* Word Solve — the ALPHABET LINE (reading-alpha.js).
 *
 * Part of the game (promoted from the scenario=alpha
 * experiment on 2026-12-28): when a word is completed, the
 * completed word stays in place in the equation bar and the
 * alphabet fades in across it as a stream of little boxes
 * running on one flowing curve through the answered letter's
 * box, so she can see that letter inside the alphabet, with
 * its two neighbours beside it. The word remains the main
 * thing; the line runs BEHIND the word's letters and every
 * control (the z-order and the card clip live in
 * word-quest.css), and the stream runs off the card's edges
 * and is clipped there — a tail leaving the card is the
 * design, not a defect.
 *
 * The look is the one Matt iterated to approval in mock-ups
 * (2026-12-30): each stream box wears the answered box's own
 * rounded-square style, subdued — varying pale greys and
 * off-whites, quiet letters, faint borders — the two
 * neighbours the most present of the greys and a touch
 * larger, letters far from the answered one fading further.
 * The curve is a diagonal with a gentle sine wander and each
 * box turns to the curve's local tangent; a whisper-faint
 * soft path under the boxes joins their centres. The
 * answered letter has no stream box of its own: its yellow
 * box IS the station, painted above the stream.
 *
 * The overlap rule (the heart of the approval): boxes may
 * tuck behind the answered box and overlap each other
 * artistically, but no letter's GLYPH may be covered by the
 * answered box — the layout nudges a station along the
 * curve, the smallest step at a time, until its glyph clears
 * the box's face. Nothing else gets clearance: snug is
 * wanted.
 *
 * The layout is MEASURED from the real box at paint time
 * (the geometry lesson of 2026-12-30): the mock's sizes are
 * proportions of its 44px answered box, so every size scales
 * from the measured box (never below the mock's own scale),
 * and the box's CENTRE comes from its rect — the shared
 * answer-pop scales the box about its centre, so the centre
 * is steady while the pop runs — but its SIZE comes from
 * its layout size (offsetWidth/Height): a rect read during
 * the pop reports the pop's scale, and a layout fitted to
 * that size would strand the neighbours under the settled
 * box. Geometry is measured from the real revealed box, like
 * the decoding trace (reading-decode.js).
 *
 * The line belongs to the completion moment ONLY: it is
 * never present while the question is open. The controller
 * (word-quest.js) re-renders the equation at every state
 * change and calls renderLine() after each render; the line
 * paints only when the equation shows the completed word
 * (a .q.revealed box), and any other render clears it.
 *
 * Loaded before the controller, like reading-decode.js and
 * reading-naked.js; the controller hands its context (deps)
 * to create() once, at session setup. */
(function () {
  'use strict';

  var MOCK_BOX = 44;    // the approved mock's answered box (px):
                        // every size below is a proportion of it
  var SLOPE = 0.34;     // the curve's diagonal (mock-approved)
  var PITCH = 23.5;     // the station pitch at mock scale
  var AMP = 13;         // the sine wander's amplitude, mock scale
  var WAVE = 47;        // the sine wander's wavelength, mock scale
  var NUDGE = 2;        // the glyph-clearance step at mock scale
  var GLYPH_NEAR = 8;   // a neighbour glyph's half-extent, mock scale
                        // (the rotated glyph's bounding box in the
                        // app's font, drive-measured — the mock's
                        // font ran slightly smaller)
  var GLYPH = 7;        // any other glyph's half-extent, mock scale
  var FAR_AT = 9;       // distance past which letters fade further
  var MAX_TILT = 32;    // a box never turns past this, in degrees
  var GREYS = 6;        // the varying pale fills (word-quest.css)

  /* The curve's height at travel s from the answered centre,
   * and its tilt there, in degrees. Pure. */
  function curveY(s, u) {
    return SLOPE * s + AMP * u * Math.sin(s / (WAVE * u));
  }
  function curveTilt(s, u) {
    var d = SLOPE + (AMP / WAVE) * Math.cos(s / (WAVE * u));
    var deg = Math.atan(d) * 180 / Math.PI;
    return Math.max(-MAX_TILT, Math.min(MAX_TILT, deg));
  }

  /* The whole layout, pure: the stream's 25 stations (the
   * answered letter has none — its box is the station) as
   * centre offsets from the answered box's centre, in letter
   * order, for answered letter idx and the measured box.
   * Stations walk the curve outward from the centre at the
   * pitch; a station whose glyph would fall under the box
   * is nudged along the curve until the glyph clears the
   * box's face — the overlap rule, and the only clearance
   * there is. */
  function layoutLine(boxW, boxH, idx) {
    var u = Math.max(boxW / MOCK_BOX, 1);
    function covered(x, y, gh) {
      return Math.abs(x) < boxW / 2 + gh && Math.abs(y) < boxH / 2 + gh;
    }
    function walk(dir, count) {
      var out = [], x = 0;
      for (var n = 0; n < count; n++) {
        x += dir * PITCH * u;
        var y = curveY(x, u);
        var gh = (n === 0 ? GLYPH_NEAR : GLYPH) * u;
        var guard = 0;
        while (covered(x, y, gh) && guard < 60) {
          x += dir * NUDGE * u; y = curveY(x, u); guard++;
        }
        out.push({ x: x, y: y, near: n === 0 });
      }
      return out;
    }
    var stations = [];
    walk(-1, idx).reverse().forEach(function (p, k) {
      stations.push({ i: k, x: p.x, y: p.y, near: p.near });
    });
    walk(1, 25 - idx).forEach(function (p, k) {
      stations.push({ i: idx + 1 + k, x: p.x, y: p.y, near: p.near });
    });
    stations.forEach(function (st) {
      st.tilt = curveTilt(st.x, u);
      st.far = Math.abs(st.i - idx) > FAR_AT;
      st.grey = (st.i * 7) % GREYS;
    });
    return { u: u, stations: stations };
  }

  /* Measure, in the host's own coordinates: the revealed
   * box (the station) and the card that clips the line, as
   * the box's centre, its size and the card's rect. The
   * box's CENTRE comes from its rect (steady under the
   * answer-pop, which scales about the centre) but its SIZE
   * comes from its layout size — see the header. */
  function measureStation(host, targetSpan) {
    var hostRect = host.getBoundingClientRect();
    var boxRect = targetSpan.getBoundingClientRect();
    var cardEl = host.closest ? host.closest('.eqbar') : null;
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
   * station centre and the answered centre in letter order,
   * drawn over the card's whole rect (its stroke and width
   * live in word-quest.css). */
  function pathUnderlay(st, idx, stations) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'wq-alpha-path');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.left = st.cardX + 'px';
    svg.style.top = st.cardY + 'px';
    svg.style.width = st.cardW + 'px';
    svg.style.height = st.cardH + 'px';
    svg.setAttribute('viewBox', '0 0 ' + st.cardW + ' ' + st.cardH);
    var byIndex = {};
    stations.forEach(function (s) { byIndex[s.i] = s; });
    var pts = [];
    for (var i = 0; i < 26; i++) {
      var p = i === idx ? { x: 0, y: 0 } : byIndex[i];
      pts.push((st.cx - st.cardX + p.x).toFixed(1) + ' ' +
        (st.cy - st.cardY + p.y).toFixed(1));
    }
    var path = document.createElementNS(NS, 'path');
    path.setAttribute('d', 'M' + pts.join(' L'));
    svg.appendChild(path);
    return svg;
  }

  function cellClass(station) {
    return 'wq-alpha-cell wq-alpha-g' + station.grey +
      (station.near ? ' wq-alpha-near' : '') +
      (station.far ? ' wq-alpha-far' : '');
  }

  function create(deps) {

    /* (Re)paint the alphabet line over the completed word,
     * crossing at the just-answered letter; clear it whenever
     * the equation is not showing a completed word. Called by
     * the controller after every equation render, and on
     * resize. */
    function renderLine() {
      var host = deps.$('word-equation');
      var old = host.querySelector('.wq-alpha');
      if (old) old.remove();
      var cur = deps.cur();
      if (!cur || deps.mode() !== 'encoding' || cur.stage === 5) return;
      var targetSpan = host.querySelector('.q.revealed');
      if (!targetSpan) return; // the question is still open
      var unit = cur.word.units[cur.pos];
      if (!unit) return;
      var idx = unit.g.charCodeAt(0) - 97;
      if (idx < 0 || idx > 25) return;

      var st = measureStation(host, targetSpan);
      var layout = layoutLine(st.boxW, st.boxH, idx);
      var wrap = deps.el('div', 'wq-alpha');
      wrap.setAttribute('aria-hidden', 'true');
      wrap.style.setProperty('--wq-alpha-u', layout.u);
      wrap.appendChild(pathUnderlay(st, idx, layout.stations));
      layout.stations.forEach(function (station) {
        var span = deps.el('span', cellClass(station),
          'abcdefghijklmnopqrstuvwxyz'[station.i]);
        span.style.left = (st.cx + station.x) + 'px';
        span.style.top = (st.cy + station.y) + 'px';
        span.style.transform = 'translate(-50%, -50%) rotate(' +
          station.tilt.toFixed(1) + 'deg)';
        wrap.appendChild(span);
      });
      host.appendChild(wrap);
    }

    return { renderLine: renderLine };
  }

  window.ReadingAlpha = { create: create };
})();
