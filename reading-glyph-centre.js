/* Word Solve — GLYPH CENTRING (reading-glyph-centre.js).
 *
 * The word's boxed letters must sit centred on their INK, not
 * on their text box (Matt, 2026-12-29: the C in the asking
 * highlight and in the revealed box did not look centred in
 * either). The layout box centres the font's ascent/descent
 * line box plus the trailing letter-spacing, so the visible
 * ink rides low and slightly left — by an amount that differs
 * per glyph (an x-height letter, an ascender and a descender
 * letter have genuinely different ink boxes in any font) and
 * per platform font. No fixed padding or per-letter table in
 * CSS can centre them all; the correction is therefore
 * MEASURED, in the page's own rendered font, on the device
 * that is playing:
 *
 * Each boxed span carries its text in an inner .wq-glyph
 * span. centre() rasterises the text once on a canvas in the
 * span's computed font, pixel-scans the ink box (the same
 * ink-centring standard the game-list card's letters already
 * use — word-quest-card.js), locates that ink inside the
 * outer box from the text's Range rect and the font's
 * baseline metrics, and translates the inner span by the
 * exact delta. The outer box — its size, border, background
 * and layout place — never moves; only the ink moves inside
 * it. Measurements are cached per font+text (a word's letters
 * re-render constantly).
 *
 * One treatment for both box styles on this page: encoding's
 * .q boxes (asking and .q.revealed) and decoding's .wq-lit
 * highlight. Where measurement is impossible (no canvas 2d,
 * no layout — the jsdom suites) centre() is a no-op and the
 * glyph stands exactly where layout put it.
 *
 * Loaded before reading-decode.js and the controller, like
 * the other reading modules. */
(function () {
  'use strict';

  var SCALE = 3, PAD = 6;
  var cv = null, cx = null, cxTried = false, cache = {};

  function context2d() {
    if (cxTried) return cx;
    cxTried = true;
    /* Probe for a real canvas implementation WITHOUT calling
     * getContext: in a DOM without one (the jsdom suites),
     * getContext itself reports a not-implemented error,
     * which the suites' error capture rightly treats as a
     * runtime error. CanvasRenderingContext2D exists exactly
     * where a 2d context can actually be obtained. */
    if (typeof window.CanvasRenderingContext2D === 'undefined') return cx;
    try {
      cv = document.createElement('canvas');
      cx = cv.getContext('2d');
    } catch (e) { cx = null; }
    return cx;
  }

  /* The ink box of `text` in `font`, relative to the text
   * origin (x) and the alphabetic baseline (y): left/right
   * from the origin, top/bottom from the baseline (top is
   * negative). Plus the font's own ascent/descent, which the
   * caller needs to place the baseline inside the line box.
   * Null when nothing can be measured. */
  function inkBox(font, text) {
    var key = font + '|' + text;
    if (Object.prototype.hasOwnProperty.call(cache, key)) return cache[key];
    var out = null;
    var c = context2d();
    if (c) {
      try {
        c.font = font;
        var m = c.measureText(text);
        var fa = m.fontBoundingBoxAscent, fd = m.fontBoundingBoxDescent;
        if (typeof fa === 'number' && m.width > 0) {
          var w = Math.ceil(m.width) + PAD * 2;
          var h = Math.ceil(fa + fd) + PAD * 2;
          cv.width = w * SCALE; cv.height = h * SCALE;
          c.setTransform(SCALE, 0, 0, SCALE, 0, 0);
          c.font = font;
          c.textAlign = 'left'; c.textBaseline = 'alphabetic';
          c.clearRect(0, 0, w, h);
          c.fillStyle = '#000';
          c.fillText(text, PAD, PAD + fa);
          var img = c.getImageData(0, 0, cv.width, cv.height).data;
          var minX = Infinity, maxX = -1, minY = Infinity, maxY = -1;
          for (var y = 0; y < cv.height; y++) {
            for (var x = 0; x < cv.width; x++) {
              if (img[(y * cv.width + x) * 4 + 3] > 100) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          if (maxX >= 0) {
            out = {
              left: minX / SCALE - PAD,
              right: (maxX + 1) / SCALE - PAD,
              top: minY / SCALE - (PAD + fa),
              bottom: (maxY + 1) / SCALE - (PAD + fa),
              fontAscent: fa, fontDescent: fd,
            };
          }
        }
      } catch (e) { out = null; }
    }
    cache[key] = out;
    return out;
  }

  /* Centre the ink of outer's .wq-glyph child inside outer's
   * border box. Safe to call repeatedly: any earlier
   * correction is lifted before measuring.
   *
   * A running animation on the box (the revealed box's
   * answer-pop) makes every rect transient — the range rect
   * and the border rect scale about the box's origin while
   * the canvas ink does not, so a measurement taken mid-pop
   * mixes two scales and lands wrong. While the box is
   * animating, centring waits for the animation to finish
   * and measures the resting geometry; the glyph rides the
   * pop as layout painted it and settles centred. */
  function centre(outer) {
    if (!outer) return;
    var inner = outer.querySelector('.wq-glyph');
    if (!inner || !inner.textContent) return;
    if (outer.getAnimations) {
      var running = outer.getAnimations().filter(function (a) {
        return a.playState === 'running' || a.playState === 'pending';
      });
      if (running.length) {
        Promise.all(running.map(function (a) { return a.finished; }))
          .then(function () { centre(outer); }, function () {});
        return;
      }
    }
    inner.style.transform = '';
    var cs = window.getComputedStyle(inner);
    var font = cs.fontStyle + ' ' + cs.fontWeight + ' ' +
      cs.fontSize + ' ' + cs.fontFamily;
    var met = inkBox(font, inner.textContent);
    if (!met) return;
    var range = document.createRange();
    range.selectNodeContents(inner);
    var rects = range.getClientRects();
    if (!rects.length) return;
    var rr = rects[0];
    var rect = outer.getBoundingClientRect();
    if (!rr.width || !rect.width || !rect.height) return;
    /* The baseline inside the text's line box: half the
     * leading above the font's ascent. */
    var baselineY = rr.top +
      (rr.height - (met.fontAscent + met.fontDescent)) / 2 +
      met.fontAscent;
    var inkCx = rr.left + (met.left + met.right) / 2;
    var inkCy = baselineY + (met.top + met.bottom) / 2;
    var dx = rect.left + rect.width / 2 - inkCx;
    var dy = rect.top + rect.height / 2 - inkCy;
    if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) return;
    inner.style.transform =
      'translate(' + dx.toFixed(2) + 'px, ' + dy.toFixed(2) + 'px)';
  }

  /* Centre every boxed glyph under root: encoding's .q boxes
   * and decoding's .wq-lit highlight share this one door. */
  function centreAll(root) {
    if (!root) return;
    var boxes = root.querySelectorAll('.q, .wq-lit');
    for (var i = 0; i < boxes.length; i++) centre(boxes[i]);
  }

  /* Build a boxed span (the .q boxes): the outer span with
   * its text riding in the inner .wq-glyph span. */
  function boxed(cls, text) {
    var span = document.createElement('span');
    if (cls) span.className = cls;
    wrap(span, text);
    return span;
  }

  /* Put text into el as its .wq-glyph inner span (the
   * decoding lit slot builds its own outer span). */
  function wrap(el, text) {
    var g = document.createElement('span');
    g.className = 'wq-glyph';
    g.textContent = text;
    el.appendChild(g);
    return g;
  }

  /* A resize re-flows the equation (the font size is
   * viewport-clamped), so the corrections are re-measured —
   * the module owns its own refresh, like the alphabet line
   * owns its redraw. */
  window.addEventListener('resize', function () {
    var host = document.getElementById('word-equation');
    if (host) centreAll(host);
  });

  window.ReadingGlyphCentre = { centre: centre, centreAll: centreAll, boxed: boxed, wrap: wrap };
})();
