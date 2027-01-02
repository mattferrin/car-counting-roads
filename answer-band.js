/* The ANSWER BAND (answer-band.js) — one home for the
 * answered state's decoration, shared by every Solve
 * subject (Matt's answered-boxes audition, rounds 5–8,
 * approved 2027-01-02; this module is that spec's build).
 *
 * When an exercise is answered correctly, the question's
 * card gains a BAND beneath its content — a strip of its
 * own that the frame makes room for, so the decoration
 * never runs behind or under the question, the answer or
 * the controls, and nothing is ever covered. Through the
 * band runs ONE meandering line, the full width of the
 * band, fading out at both ends instead of stopping; the
 * answer's stream — neighbouring numbers, neighbouring
 * letters, or the answered shape's own glyphs — scatters
 * around the line in sequence, in the streams' existing
 * neutral stone palette. The window is symmetric: three
 * neighbours to either side of the answer, and the
 * answer's own station sits beneath the answer itself
 * wearing a subdued warm burst — this is where it fits.
 * A station that would fall off the band is not drawn:
 * the line peters out. Three-digit number stations get
 * a wider pitch. The band belongs to the completion
 * moment only, exactly as the ribbons it succeeds did:
 * the subjects' own doors (counting-alpha.js,
 * reading-alpha.js, quest-status.js, shape-stage.js)
 * call render() at the commit and clear() on every
 * other render.
 *
 * What lives here, single-source: the band layout (the
 * line, the scatter, the anchoring, the petering), the
 * number and letter windows, the shape scatter, and the
 * band's stylesheet (answer-band.css, which also carries
 * the number stations' palette, moved out of
 * count-quest.css so the twins — who load no Count sheet
 * — wear the same stations from the same home). What
 * stays with the subjects: WHEN to paint (their commit
 * paths and gates are unchanged), the letter stations'
 * stylesheet (word-quest.css — letters appear on the
 * Word page only), and the shape bank's glyphs.
 *
 * Power of Ten is excluded by ruling: its panel keeps
 * its own answered presentation, untouched. Word's
 * decoding endings (the chips, the blend underline, the
 * naked word) are declared non-changes and never call
 * here. */
(function () {
  'use strict';

  var WINDOW = 3;       // neighbours to either side of
                        // the answer (the symmetric window)
  var PITCH = 36;       // station pitch in the band (px)
  var PITCH_WIDE = 46;  // three-digit number stations
                        // get more room
  var NUM_U = 0.72;     // the number stations' scale in
                        // the band (the --cq-num-u the
                        // wrap carries)
  var ALPHA_U = 0.8;    // the letter stations' scale
  var GREYS = 6;        // the varying pale fills
  /* The scatter: stations rest around the line, not on
   * it — fixed small offsets and turns, in sequence, so
   * every render of the same window settles the same
   * way (deterministic, like everything else here). */
  var JITTER = [0, -6, 5, -8, 6, -4, 7];
  var JTURN = [-6, 4, -3, 7, -5, 3, -4];

  /* The line's height at x in a band of w × h: one
   * gentle meander, the same curve for every subject. */
  function lineY(x, w, h) {
    return h / 2 + Math.sin((x / w) * 5.2 + 0.6) * 8;
  }

  function digitsOf(v) { return String(Math.abs(v)).length; }

  /* The number window: the answered value and its three
   * neighbours either side, in value order. Stations
   * wear the number ribbon's own classes (answer-band.css
   * carries the palette now): digit-sized widths, the
   * varying greys, tens as landmarks, the answer's own
   * station the most present with the burst class, the
   * far ends receded, negatives marked for the half-turn
   * (their minus rides inside the box, as it always has). */
  function numberStations(value) {
    var out = [];
    for (var d = -WINDOW; d <= WINDOW; d++) {
      var v = value + d;
      var dist = Math.abs(d);
      var cls = 'cq-num-st cq-num-w' + Math.min(digitsOf(v), 3) +
        ' cq-num-g' + (((v % GREYS) + GREYS) % GREYS) +
        (v % 10 === 0 ? ' cq-num-ten' : '') +
        (v < 0 ? ' cq-num-neg' : '') +
        (dist === 0 ? ' cq-num-near ab-answer' : '') +
        (dist === WINDOW ? ' cq-num-far' : '');
      out.push({ text: String(v), cls: cls, answer: dist === 0,
        neg: v < 0, pitch: digitsOf(value) >= 3 ? PITCH_WIDE : PITCH });
    }
    return out;
  }

  /* The letter window: the answered letter and its three
   * neighbours either side in the alphabet, in order —
   * clamped at the alphabet's own ends (A has no left
   * neighbours to draw; the window simply starts there).
   * The letter stations' classes are the alphabet line's
   * own (word-quest.css), with the same near/far reading
   * and the burst on the answer's station. */
  function letterStations(letter) {
    var idx = letter.charCodeAt(0) - 97;
    var out = [];
    for (var d = -WINDOW; d <= WINDOW; d++) {
      var i = idx + d;
      if (i < 0 || i > 25) continue;
      var dist = Math.abs(d);
      var cls = 'wq-alpha-cell wq-alpha-g' + ((i * 7) % GREYS) +
        (dist === 0 ? ' wq-alpha-near ab-answer' : '') +
        (dist === WINDOW ? ' wq-alpha-far' : '');
      out.push({ text: 'abcdefghijklmnopqrstuvwxyz'[i], cls: cls,
        answer: dist === 0, pitch: PITCH });
    }
    return out;
  }

  /* The shape scatter: the answered shape's own glyph,
   * scattered around the line in the streams' stone
   * dress (varied sizes, strengths falling off, one
   * deeper landmark shade near the middle). Positions
   * ride the line as fractions of the band's width, so
   * the weave is the same at every card size. The glyph
   * svg arrives from the shape bank, as it always has;
   * its fill reads --sqfill (answer-band.css), set per
   * item from the stone table. */
  var SHAPE_STONE = ['#e5e1d1', '#eceade', '#edeade', '#eae7d9',
    '#e9e5d6', '#ddd2b2', '#eae7d9', '#edeade', '#e5e1d1',
    '#eceade', '#e9e5d6', '#e5e1d1'];
  var SHAPE_SLOTS = [
    { f: 0.04, dy: -10, s: 15 }, { f: 0.12, dy: 9, s: 9 },
    { f: 0.20, dy: -13, s: 19 }, { f: 0.29, dy: 8, s: 10 },
    { f: 0.37, dy: -8, s: 13 }, { f: 0.46, dy: 10, s: 8 },
    { f: 0.53, dy: -6, s: 12 }, { f: 0.61, dy: 9, s: 9 },
    { f: 0.68, dy: -12, s: 16 }, { f: 0.77, dy: 7, s: 10 },
    { f: 0.85, dy: -9, s: 13 }, { f: 0.94, dy: 6, s: 17 }
  ];
  function shapeStations(svg) {
    return SHAPE_SLOTS.map(function (slot, i) {
      return { html: svg, cls: 'ab-shape', xFrac: slot.f,
        dy: slot.dy, size: slot.s, fill: SHAPE_STONE[i % SHAPE_STONE.length],
        delay: i * 70 };
    });
  }

  /* The picture scatter: the answered word's own picture,
   * scattered around the line — the Word twin of the shape
   * scatter above (Matt, 2027-01-01 on the stage-4 page,
   * extended to every decoding completion the next day:
   * after the answer, the correct picture's scatter at
   * various angles in a subdued colour across the
   * question box's foot). The slots are
   * pic-sized (bigger than the shape glyphs — a picture
   * must read at a glance) and each carries its own turn,
   * riding on the svg itself: the settle animation owns
   * the station span's transform, so the angle lives on
   * the artwork. Sizes and offsets keep every cat inside
   * the band's strip. */
  var PIC_SLOTS = [
    { f: 0.05, dy: -6, s: 26, turn: -14 }, { f: 0.14, dy: 7, s: 20, turn: 9 },
    { f: 0.23, dy: -9, s: 34, turn: -22 }, { f: 0.33, dy: 4, s: 22, turn: 16 },
    { f: 0.43, dy: -3, s: 30, turn: -7 }, { f: 0.54, dy: 8, s: 20, turn: 20 },
    { f: 0.64, dy: -7, s: 32, turn: -11 }, { f: 0.74, dy: 5, s: 22, turn: 13 },
    { f: 0.84, dy: -4, s: 28, turn: -18 }, { f: 0.93, dy: 6, s: 24, turn: 7 }
  ];
  function picStations(svg) {
    return PIC_SLOTS.map(function (slot, i) {
      return { html: svg.replace('<svg',
          '<svg style="transform: rotate(' + slot.turn + 'deg)"'),
        cls: 'ab-shape', xFrac: slot.f,
        dy: slot.dy, size: slot.s, fill: SHAPE_STONE[i % SHAPE_STONE.length],
        delay: i * 70 };
    });
  }

  function lineSvg(pathCls, w, h) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', pathCls);
    svg.setAttribute('aria-hidden', 'true');
    svg.style.left = '0px';
    svg.style.top = '0px';
    svg.style.width = w + 'px';
    svg.style.height = h + 'px';
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.style.maskImage = 'linear-gradient(90deg,transparent,#000 11%,#000 89%,transparent)';
    svg.style.webkitMaskImage = 'linear-gradient(90deg,transparent,#000 11%,#000 89%,transparent)';
    var pts = [];
    for (var k = 0; k <= 32; k++) {
      var x = -4 + (w + 8) * k / 32;
      pts.push(x.toFixed(1) + ' ' + lineY(x, w, h).toFixed(1));
    }
    var path = document.createElementNS(NS, 'path');
    path.setAttribute('d', 'M' + pts.join(' L'));
    svg.appendChild(path);
    return svg;
  }

  /* Paint the band into its seat. opts:
   *   seat     — the .answer-band element (in the card,
   *              in flow: the frame makes the room)
   *   anchor   — the answered element the answer's
   *              station sits beneath (numbers/letters);
   *              omit for the shape scatter
   *   stations — descriptors from the builders above
   *   wrapCls  — the stream wrap's class ('cq-num' /
   *              'wq-alpha' / 'ab-shapes')
   *   pathCls  — the line svg's class (the subject's own
   *              path class, or 'ab-line' for shapes)
   *   u        — the wrap's stream scale (numbers and
   *              letters set their --*-u from it)
   * A station whose centre would fall off the band is
   * not drawn — the line peters out at the edges. */
  function render(opts) {
    var seat = opts.seat;
    if (!seat) return;
    seat.textContent = '';
    seat.classList.add('on');
    /* The seat's own size is the band's canvas (in the app
     * the .on seat is a full-width strip of the card); the
     * nominal fallbacks keep the layout whole in geometry-
     * less harnesses, where the seat reports no size. */
    var w = seat.clientWidth || 360, h = seat.clientHeight || 72;
    var wrap = document.createElement('div');
    wrap.className = opts.wrapCls;
    wrap.setAttribute('aria-hidden', 'true');
    if (opts.u) {
      wrap.style.setProperty('--cq-num-u', opts.u);
      wrap.style.setProperty('--wq-alpha-u', opts.u);
    }
    wrap.appendChild(lineSvg(opts.pathCls, w, h));
    var anchorX = w / 2;
    if (opts.anchor) {
      var sr = seat.getBoundingClientRect();
      var ar = opts.anchor.getBoundingClientRect();
      anchorX = ar.left + ar.width / 2 - sr.left;
      /* An anchor that measures off the band (a geometry-
       * less harness, or a box mid-pop at the seat's edge)
       * centres its station instead of petering the whole
       * window away. */
      if (!(anchorX > 4 && anchorX < w - 4)) anchorX = w / 2;
    }
    var ai = -1;
    opts.stations.forEach(function (st, i) { if (st.answer) ai = i; });
    var pitch = (ai >= 0 && opts.stations[ai].pitch) || PITCH;
    opts.stations.forEach(function (st, i) {
      var x = st.xFrac != null ? st.xFrac * w
        : anchorX + (i - ai) * pitch;
      if (x < 4 || x > w - 4) return; // petered off the band
      var y = lineY(x, w, h) + (st.dy != null ? st.dy
        : JITTER[i % JITTER.length]);
      var span = document.createElement('span');
      span.className = st.cls;
      span.style.left = x.toFixed(1) + 'px';
      span.style.top = y.toFixed(1) + 'px';
      if (st.html) {
        span.innerHTML = st.html;
        span.style.width = st.size + 'px';
        span.style.height = st.size + 'px';
        span.style.setProperty('--sqfill', st.fill);
        span.style.animationDelay = (st.delay || 0) + 'ms';
      } else {
        span.textContent = st.text;
      }
      span.style.transform = 'translate(-50%, -50%) rotate(' +
        ((st.xFrac != null ? 0 : JTURN[i % JTURN.length]) +
          (st.neg ? 180 : 0)) + 'deg)';
      wrap.appendChild(span);
    });
    seat.appendChild(wrap);
  }

  /* Clear the band: the question is open, or the surface
   * has moved on — the seat takes no room again. */
  function clear(seat) {
    if (!seat) return;
    seat.textContent = '';
    seat.classList.remove('on');
  }

  window.AnswerBand = {
    render: render, clear: clear,
    numberStations: numberStations,
    letterStations: letterStations,
    shapeStations: shapeStations,
    picStations: picStations,
    NUM_U: NUM_U, ALPHA_U: ALPHA_U
  };
})();
