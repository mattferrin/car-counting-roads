/* Word Solve — the ALPHABET LINE (reading-alpha.js).
 *
 * Part of the game (promoted from the scenario=alpha
 * experiment on 2026-12-28): when a word is completed, the
 * completed word stays in place in the equation bar and a
 * faint a–z line fades in across it — diagonally, lower-left
 * to upper-right — crossing exactly at the letter that was
 * just answered, so she can see that letter inside the
 * alphabet, with its two neighbours beside it. The answered
 * letter stands at full strength, the neighbours a step
 * behind, the rest faint; the word remains the main thing.
 * The line runs BEHIND the word's letters and every control
 * (the z-order and the card clip live in word-quest.css), and
 * the answered letter's box is much larger than the word's
 * other letters — the box is the station the line streams
 * through, its solid face standing in for the strip's own
 * target glyph.
 *
 * The layout is MEASURED from the real box and the real
 * card at paint time (the geometry lesson of 2026-12-30):
 * the experiment's fixed 16px pitch and −18° tilt were tuned
 * while the strip painted OVER the word; once the strip
 * moved behind it, the pitch put both neighbours INSIDE the
 * ~90px station box — hidden behind its face — and the tilt
 * carried the stream out of the card's clip after a handful
 * of letters, so the completed state showed no alphabet at
 * all. Now the neighbours are placed by the box itself:
 * each sits one station gap clear of the box's face along
 * the line's axis, and the tilt and the pitch past them are
 * fitted to the card's measured rooms, so as much of the
 * stream as the card can hold stays inside it. A tail too
 * long for the card at a legible pitch leaves through the
 * card's edge, the way a stream does; the letters nearest
 * the station — the ones the line exists for — always fit.
 *
 * The line belongs to the completion moment ONLY: it is
 * never present while the question is open. The controller
 * (word-quest.js) re-renders the equation at every state
 * change and calls renderLine() after each render; the line
 * paints only when the equation shows the completed word
 * (a .q.revealed box), and any other render clears it.
 * Geometry is measured from the real revealed box, like the
 * decoding trace (reading-decode.js).
 *
 * Loaded before the controller, like reading-decode.js and
 * reading-naked.js; the controller hands its context (deps)
 * to create() once, at session setup. */
(function () {
  'use strict';

  var CELL = 16;         // the strip glyphs' cell (word-quest.css)
  var BASE_PITCH = 16;   // the stream's natural pitch past the neighbours
  var MIN_PITCH = 11;    // below this the far letters crowd into mush —
                         // a tail that needs less leaves the card instead
  var FLOOR_PITCH = 8;   // the layout pitch when no tilt fits at all
  var STATION_GAP = 12;  // clear air between the box's face and a
                         // neighbour glyph along the axis — also more
                         // than the wrap's drift (±9px, word-quest.css),
                         // so a neighbour never touches the box
  var CARD_MARGIN = 10;  // the fit keeps this much air inside the card
  var TILTS = [18, 15, 12, 10, 8]; // candidate tilts, the design's first

  /* The line's fit, pure: from the revealed box's size, the
   * card's rooms around its centre and the letter counts on
   * each side, choose the tilt and the pitch past the
   * neighbours. The first tilt (the design's 18° first) whose
   * pitch stays legible wins; if none fits, the roomiest tilt
   * at the floor pitch, tails leaving the card. The
   * neighbours' distance (gap) is set by the box at the
   * chosen tilt, never by the pitch. */
  function fitLine(boxW, boxH, roomL, roomR, roomT, roomB, upCount, downCount) {
    var chosen = null, fallback = null;
    TILTS.forEach(function (deg) {
      var rad = deg * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
      var gap = (boxW * cos + boxH * sin) / 2 + CELL / 2 + STATION_GAP;
      var runU = Math.min(roomR / cos, roomT / sin);
      var runD = Math.min(roomL / cos, roomB / sin);
      var fit = BASE_PITCH;
      if (upCount > 1) fit = Math.min(fit, (runU - gap) / (upCount - 1));
      if (downCount > 1) fit = Math.min(fit, (runD - gap) / (downCount - 1));
      if (!fallback || fit > fallback.fit) {
        fallback = { deg: deg, gap: gap, fit: fit };
      }
      if (!chosen && fit >= MIN_PITCH) {
        chosen = { deg: deg, gap: gap, pitch: fit };
      }
    });
    if (!chosen) {
      chosen = { deg: fallback.deg, gap: fallback.gap,
        pitch: Math.max(fallback.fit, FLOOR_PITCH) };
    }
    return chosen;
  }

  /* Measure, in the host's own coordinates: the revealed
   * box (the station) and the card that clips the line, as
   * the box's centre, its size and the card's rooms around
   * the centre. The box's CENTRE comes from its rect — the
   * shared answer-pop scales the box about its centre, so
   * the centre is steady while the pop runs — but its SIZE
   * comes from its layout size (offsetWidth/Height): a rect
   * read during the pop reports the pop's scale (a third of
   * the true size on the first frame, over it at the
   * overshoot), and a gap fitted to that size would strand
   * the neighbours under the settled box. */
  function measureStation(host, targetSpan) {
    var hostRect = host.getBoundingClientRect();
    var boxRect = targetSpan.getBoundingClientRect();
    var cardEl = host.closest ? host.closest('.eqbar') : null;
    var cardRect = cardEl ? cardEl.getBoundingClientRect() : hostRect;
    var cx = boxRect.left + boxRect.width / 2 - hostRect.left;
    var cy = boxRect.top + boxRect.height / 2 - hostRect.top;
    return { cx: cx, cy: cy,
      boxW: targetSpan.offsetWidth, boxH: targetSpan.offsetHeight,
      roomL: Math.max(0, cx - (cardRect.left - hostRect.left + CARD_MARGIN)),
      roomR: Math.max(0, (cardRect.right - hostRect.left - CARD_MARGIN) - cx),
      roomT: Math.max(0, cy - (cardRect.top - hostRect.top + CARD_MARGIN)),
      roomB: Math.max(0, (cardRect.bottom - hostRect.top - CARD_MARGIN) - cy) };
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
      var upCount = 25 - idx;   // letters past the target, up the line
      var downCount = idx;      // letters before it, down the line

      var chosen = fitLine(st.boxW, st.boxH, st.roomL, st.roomR,
        st.roomT, st.roomB, upCount, downCount);
      var tilt = chosen.deg, gap = chosen.gap, pitch = chosen.pitch;

      /* Positions along the axis, target at 0: the neighbours
       * at the station gap, the rest at the fitted pitch. */
      function along(k) {
        var d = k - idx;
        if (d === 0) return 0;
        var steps = Math.abs(d);
        return (d > 0 ? 1 : -1) * (steps === 1 ? gap : gap + (steps - 1) * pitch);
      }
      var sMin = along(0), sMax = along(25);
      var originX = -sMin + CELL / 2; // the target's centre, in strip coords

      var wrap = deps.el('div', 'wq-alpha');
      wrap.setAttribute('aria-hidden', 'true');
      var strip = deps.el('div', 'wq-alpha-strip');
      'abcdefghijklmnopqrstuvwxyz'.split('').forEach(function (g, i) {
        var span = deps.el('span',
          i === idx ? 'wq-alpha-target'
            : Math.abs(i - idx) === 1 ? 'wq-alpha-near' : null, g);
        span.style.left = (originX + along(i) - CELL / 2) + 'px';
        strip.appendChild(span);
      });
      strip.style.width = (sMax - sMin + CELL) + 'px';
      wrap.appendChild(strip);
      host.appendChild(wrap);
      strip.style.transformOrigin = originX + 'px 50%';
      strip.style.transform = 'translate(' + (st.cx - originX) + 'px,' +
        (st.cy - strip.offsetHeight / 2) + 'px) rotate(' + (-tilt) + 'deg)';
    }

    return { renderLine: renderLine };
  }

  window.ReadingAlpha = { create: create };
})();
