/* Word Solve — GLYPH CENTRING (reading-glyph-centre.js).
 *
 * Two treatments live behind this one door, because the page
 * has two genuinely different situations and they must not be
 * confused (Matt, 2026-12-29, both halves):
 *
 * A letter ALONE in a box — encoding's .q boxes (asking and
 * .q.revealed) — is centred on its INK, not on its text box:
 * the layout box centres the font's ascent/descent line box
 * plus the trailing letter-spacing, so the visible ink rides
 * low and slightly left, by an amount that differs per glyph
 * (an x-height letter, an ascender and a descender letter
 * have genuinely different ink boxes in any font) and per
 * platform font. No fixed padding or per-letter table in CSS
 * can centre them all; the correction is MEASURED, in the
 * page's own rendered font, on the device that is playing:
 * centreBox() rasterises the text once on a canvas, pixel-
 * scans the ink box (the same ink-centring standard the
 * game-list card's letters already use — word-quest-card.js),
 * locates that ink inside the outer box from the text's Range
 * rect and the font's baseline metrics, and translates the
 * inner .wq-glyph span by the exact delta. The outer box —
 * its size, border, background and layout place — never
 * moves; only the ink moves inside it.
 *
 * A letter IN A WORD — decoding's .wq-lit highlight in the
 * word banner — is NOT ink-centred vertically. A multi-letter
 * word sits on ONE shared baseline: the unlit letters stand
 * on the line's baseline, so centring the lit letter's ink
 * inside its highlight pill lifts it off that baseline (an
 * x-height letter by ~1.3px, a descender like g or p by
 * ~4.5px in the banner font — the S of SUN sat visibly higher
 * than its u and n). centreOnBaseline() therefore centres
 * the lit ink only HORIZONTALLY inside its pill and pins its
 * baseline to the word's shared baseline, which centreAll()
 * measures from the word's own letter spans in the same pass.
 * The lit treatment never lifts or drops its letter off the
 * line the rest of the word stands on.
 *
 * Measurements are cached per font+text (a word's letters
 * re-render constantly). Where measurement is impossible (no
 * canvas 2d, no layout — the jsdom suites) every treatment is
 * a no-op and the glyph stands exactly where layout put it.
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

  /* Measure a text-carrying element (a .wq-glyph inner span,
   * or a plain letter span): its ink metrics, the Range rect
   * of its text, and where its alphabetic baseline sits in
   * page coordinates — the baseline inside the text's line
   * box is half the leading above the font's ascent. The
   * caller lifts any earlier transform before measuring.
   * Null when nothing can be measured. */
  function measure(el) {
    if (!el || !el.textContent) return null;
    var cs = window.getComputedStyle(el);
    var font = cs.fontStyle + ' ' + cs.fontWeight + ' ' +
      cs.fontSize + ' ' + cs.fontFamily;
    var met = inkBox(font, el.textContent);
    if (!met) return null;
    var range = document.createRange();
    range.selectNodeContents(el);
    var rects = range.getClientRects();
    if (!rects.length || !rects[0].width) return null;
    var rr = rects[0];
    return { met: met, rr: rr,
      baselineY: rr.top +
        (rr.height - (met.fontAscent + met.fontDescent)) / 2 +
        met.fontAscent,
      inkCx: rr.left + (met.left + met.right) / 2 };
  }

  /* A running animation on the box (the revealed box's
   * answer-pop, the lit letter's won-pop) makes every rect
   * transient — the range rect and the border rect scale
   * about the box's origin while the canvas ink does not, so
   * a measurement taken mid-pop mixes two scales and lands
   * wrong. While the box is animating, the correction waits
   * for the animation to finish and measures the resting
   * geometry; the glyph rides the pop as layout painted it
   * and settles corrected. Returns true when deferred. */
  function deferIfAnimating(outer, again) {
    if (!outer.getAnimations) return false;
    var running = outer.getAnimations().filter(function (a) {
      return a.playState === 'running' || a.playState === 'pending';
    });
    if (!running.length) return false;
    Promise.all(running.map(function (a) { return a.finished; }))
      .then(function () { again(); }, function () {});
    return true;
  }

  function applyShift(inner, dx, dy) {
    if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) return;
    inner.style.transform =
      'translate(' + dx.toFixed(2) + 'px, ' + dy.toFixed(2) + 'px)';
  }

  /* The BOX treatment (a letter alone in its box): centre the
   * ink of outer's .wq-glyph child inside outer's border box,
   * both axes. Safe to call repeatedly: any earlier
   * correction is lifted before measuring. */
  function centreBox(outer) {
    if (!outer) return;
    var inner = outer.querySelector('.wq-glyph');
    if (!inner || !inner.textContent) return;
    if (deferIfAnimating(outer, function () { centreBox(outer); })) return;
    inner.style.transform = '';
    var m = measure(inner);
    if (!m) return;
    var rect = outer.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var inkCy = m.baselineY + (m.met.top + m.met.bottom) / 2;
    applyShift(inner,
      rect.left + rect.width / 2 - m.inkCx,
      rect.top + rect.height / 2 - inkCy);
  }

  /* The WORD treatment (a letter inside a multi-letter word —
   * the .wq-lit highlight): centre the ink horizontally
   * inside the highlight, and pin the glyph's baseline to the
   * word's shared baseline (measured by centreAll from the
   * word's own letters; when no shared value is supplied the
   * glyph keeps its own laid-out baseline, which is the same
   * line in practice). The letter is never lifted or dropped
   * off the line its word stands on. */
  function centreOnBaseline(outer, sharedBaselineY) {
    if (!outer) return;
    var inner = outer.querySelector('.wq-glyph');
    if (!inner || !inner.textContent) return;
    if (deferIfAnimating(outer, function () {
      /* Re-measure from a fresh pass, never the captured
       * baseline (Matt's device, 2027-01-02 — the vanishing
       * T): the shared baseline is a PAGE coordinate, and
       * between this pass and the animation's end the layout
       * can move — at the stage-4 completion the celebration
       * arriving above shifts the whole word. Replaying the
       * stale coordinate then translates the glyph by the
       * layout's whole delta, out of its pill: the letter
       * vanished at the completion's start while its plate
       * and ring stood. A fresh centreAll lifts every
       * correction and measures the word as it now stands. */
      var root = outer.parentElement;
      if (root) centreAll(root);
      else centreOnBaseline(outer, null);
    })) return;
    inner.style.transform = '';
    var m = measure(inner);
    if (!m) return;
    var rect = outer.getBoundingClientRect();
    if (!rect.width) return;
    var target = (typeof sharedBaselineY === 'number')
      ? sharedBaselineY : m.baselineY;
    applyShift(inner,
      rect.left + rect.width / 2 - m.inkCx,
      target - m.baselineY);
  }

  /* The word's shared baseline: the median baseline of the
   * host's own letter spans (a span's .wq-glyph where it
   * carries one, the span itself otherwise). Flex baseline
   * alignment puts them on one line already; the median is
   * the line, robust to any one span measuring oddly. Null
   * when nothing under root can be measured. */
  function sharedBaseline(root) {
    var ys = [];
    var spans = root.querySelectorAll(':scope > span');
    for (var i = 0; i < spans.length; i++) {
      var carrier = spans[i].querySelector('.wq-glyph') || spans[i];
      var m = measure(carrier);
      if (m) ys.push(m.baselineY);
    }
    if (!ys.length) return null;
    ys.sort(function (a, b) { return a - b; });
    var mid = Math.floor(ys.length / 2);
    return ys.length % 2 ? ys[mid] : (ys[mid - 1] + ys[mid]) / 2;
  }

  /* Centre one boxed span: the treatment follows the span's
   * situation — a letter in a word (.wq-lit) is pinned to the
   * baseline; a letter alone in a box is ink-centred. */
  function centre(outer) {
    if (!outer) return;
    if (outer.classList && outer.classList.contains('wq-lit')) {
      centreOnBaseline(outer, null);
    } else {
      centreBox(outer);
    }
  }

  /* Centre every treated span under root: encoding's .q boxes
   * and decoding's .wq-lit highlight share this one door. A
   * word's lit letter is measured against the word's own
   * shared baseline, computed in this same pass (any earlier
   * corrections are lifted first, so the line is measured as
   * layout laid it). */
  function centreAll(root) {
    if (!root) return;
    var boxes = root.querySelectorAll('.q, .wq-lit');
    var hasLit = root.querySelector('.wq-lit') !== null;
    var shared = null;
    if (hasLit) {
      var glyphs = root.querySelectorAll('.wq-glyph');
      for (var i = 0; i < glyphs.length; i++) glyphs[i].style.transform = '';
      shared = sharedBaseline(root);
    }
    for (var j = 0; j < boxes.length; j++) {
      if (boxes[j].classList.contains('wq-lit')) {
        centreOnBaseline(boxes[j], shared);
      } else {
        centreBox(boxes[j]);
      }
    }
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

  /* The revealed unit's spans, appended into the equation
   * host: the plain case is the one revealed box, returned
   * for the caller's own append. A TWO-LETTER unit's reveal
   * boxes its letters SEPARATELY (Matt's answered-boxes
   * audition, 2027-01-02 — the FISH ruling): one of the
   * two, chosen at random for the encounter and held on
   * the encounter state (holder.bandPick) so every
   * re-render keeps the same draw, wears the revealed box;
   * the other stands plain beside it. The first span is
   * appended here, the second returned. The alphabet band
   * keys to the boxed letter (reading-alpha.js reads it
   * off the box). */
  function revealedInto(host, el, boxed, unit, text, holder) {
    if (!unit || unit.g.length !== 2 || text.length !== 2) {
      return boxed('q revealed', text);
    }
    if (holder.bandPick == null) holder.bandPick = Math.random() < 0.5 ? 0 : 1;
    var first = holder.bandPick === 0
      ? boxed('q revealed', text.charAt(0)) : el('span', null, text.charAt(0));
    var second = holder.bandPick === 1
      ? boxed('q revealed', text.charAt(1)) : el('span', null, text.charAt(1));
    host.appendChild(first);
    return second;
  }

  window.ReadingGlyphCentre = { centre: centre, centreAll: centreAll, boxed: boxed, wrap: wrap, revealedInto: revealedInto };
})();
