/* Shared questions and board cues. The quests still execute each move. */
(function (root) {
  'use strict';

  /* One crossing, any ten: the base's ones digit plus the operand
   * passes the next ten (addition) or the operand takes the base
   * below its round ten (subtraction). The anchor is that ten —
   * 10 for 7 + 5 and 12 − 5, 30 for 27 + 8, 40 for 43 − 7 — so
   * the two-question structure is identical at every tens digit. */
  function plan(operation, a, b) {
    var add = operation === 'addition';
    var base = add ? Math.max(a, b) : a;
    var operand = add ? Math.min(a, b) : b;
    if (!Number.isInteger(base) || !Number.isInteger(operand) ||
        operand < 2 || operand >= 10 || base < 2 || base % 10 === 0 ||
        (!add && base <= 10)) return null;
    var ones = base % 10;
    var distance = add ? 10 - ones : ones;
    if (operand <= distance) return null;
    var anchor = add ? base + distance : base - distance;
    return { base: base, operand: operand, distance: distance, anchor: anchor,
      remainder: operand - distance, answer: add ? base + operand : base - operand };
  }

  // The test URL controls only the reward draw. A qualifying win is still required.
  var testReward = /\/test\//.test(root.location.pathname) &&
    new URLSearchParams(root.location.search).get('powerReward');

  function hasRegrouping(operation, a, b) {
    while (a || b) {
      if (operation === 'addition' ? a % 10 + b % 10 >= 10 : a % 10 < b % 10) return true;
      a = Math.floor(a / 10);
      b = Math.floor(b / 10);
    }
    return false;
  }

  /* Ordinary play: Easy stays gentle (no regrouping anywhere), but
   * Medium and Big mix regrouping into everyday problems — about
   * two in five — so crossing a ten is practised in normal play and
   * not only inside the earned Power of Ten adventure. The regrouping
   * draws target the ones place (addition: mostly past ten, sometimes
   * exactly ten with no leftover; subtraction: borrowing), at any
   * tens digit, so 36 + 7 and 43 − 7 occur, not just 7 + 5. The
   * other draws keep the old no-regrouping constraint at every
   * place, so the mix is deliberate rather than whatever the level
   * ranges happen to produce. */
  var REGROUPING_SHARE = 0.4;
  function ordinaryProblem(operation, engine, level, rand) {
    var r = rand || Math.random;
    if ((level === 'medium' || level === 'big') && r() < REGROUPING_SHARE) {
      var objective = operation === 'addition'
        ? (r() < 0.25 ? 'make-ten' : 'regroup')
        : 'cross-ten';
      for (var draw = 0; draw < 10; draw++) {
        var targeted = engine.randomProblem(level, r, objective);
        if (hasOnesRegrouping(operation, targeted.a, targeted.b)) return targeted;
      }
      // A targeted draw that never lands falls through to the
      // no-regrouping draw below rather than looping forever.
    }
    for (var attempt = 0; attempt < 40; attempt++) {
      var problem = engine.randomProblem(level, r);
      if (!hasRegrouping(operation, problem.a, problem.b)) return problem;
    }
    // Keep the constraint even on a run of rejected draws.
    var minimum = (engine.LEVELS[level] || engine.LEVELS.easy).minA;
    return { a: minimum, b: minimum };
  }

  /* Half the adventures cross the first ten, half a later ten
   * (tens digit 1–4), so the move generalises instead of reading
   * as a 7 + 5 trick. Callers pass allowNextTen=false for the
   * youngest profile, which stays on the first ten. */
  function freshProblem(operation, previous, allowNextTen) {
    var add = operation === 'addition';
    var prevBase = add ? Math.max(previous.a, previous.b) : previous.a;
    var prevOperand = add ? Math.min(previous.a, previous.b) : previous.b;
    var tiers = [[], []];
    for (var base = 2; base <= 49; base++) {
      for (var operand = 2; operand <= 9; operand++) {
        if (base === prevBase && operand === prevOperand) continue;
        if (!plan(operation, base, operand)) continue;
        tiers[base < (add ? 10 : 20) ? 0 : 1].push({ a: base, b: operand });
      }
    }
    var candidates = allowNextTen === false || !tiers[1].length || Math.random() < 0.5
      ? tiers[0] : tiers[1];
    var problem = candidates[Math.floor(Math.random() * candidates.length)];
    return add && Math.random() < 0.5 ? { a: problem.b, b: problem.a } : problem;
  }

  function hasOnesRegrouping(operation, a, b) {
    return operation === 'addition' ? a % 10 + b % 10 >= 10 : a % 10 < b % 10;
  }

  function create(row, operation, hooks, storageKey) {
    var doc = row.ownerDocument;
    var panel = doc.createElement('section');
    panel.className = 'power-ten';
    panel.hidden = true;
    var add = operation === 'addition';
    var sign = add ? '+' : '\u2212';
    panel.innerHTML = '<div class="power-ten-title"><h2>\u26a1 Power of Ten</h2><button type="button" data-power-exit aria-label="Exit Power of Ten">\u00d7</button></div>' +
      '<p class="power-ten-caption" aria-hidden="true"></p>' +
      '<div class="power-ten-lesson">' +
        '<div class="power-ten-split" role="group" aria-label="The operand split into two parts">' +
          '<span class="power-ten-operand"></span><span class="power-ten-branches" aria-hidden="true"></span>' +
          '<span class="power-ten-parts"><span data-part="0"></span><span class="power-ten-plus">+</span><span data-part="1"></span></span>' +
        '</div>' +
        '<div class="power-ten-equations">' +
          '<div class="power-ten-bridge"><span class="power-ten-base"></span> ' + sign + ' <span data-part="0"></span> = <strong class="power-ten-anchor">10</strong></div>' +
          '<div class="power-ten-remainder"><strong class="power-ten-anchor-2">10</strong> ' + sign + ' <span data-part="1"></span> = <span class="power-ten-result">\u2026</span></div>' +
        '</div>' +
      '</div><div class="power-ten-choices" role="group"></div><span class="power-ten-status" role="status"></span>';
    var rail = doc.querySelector('.quantity-equation-row');
    (rail || row).after(panel);

    /* Choreography overlay: actual connecting lines and group
     * outlines, drawn in DOCUMENT coordinates above the board.
     * The overlay is absolutely positioned at the document origin,
     * so scrolling carries lines and boxes with the cars/tiles
     * they annotate — no scroll handler, no lag, no misalignment
     * in either direction. Pointer-events none; recomputed only
     * on resize (layout change), never on scroll. */
    var overlay = doc.createElement('div');
    overlay.className = 'power-ten-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = '<svg class="power-ten-lines" aria-hidden="true"></svg>';
    doc.body.appendChild(overlay);
    var svg = overlay.querySelector('svg');

    var invitation = doc.createElement('dialog');
    invitation.className = 'power-ten-invitation';
    invitation.setAttribute('aria-label', 'Power of Ten adventure');
    invitation.innerHTML = '<button type="button" data-power-dismiss aria-label="Dismiss adventure">\u00d7</button>' +
      '<button type="button" data-power-play><span aria-hidden="true">\u25b6</span>\u26a1 Power of Ten</button>';
    doc.body.appendChild(invitation);
    var play = invitation.querySelector('[data-power-play]');
    var chestParent = hooks.chest.parentNode;

    function closeInvitation() {
      if (!invitation.open) return;
      if (invitation.close) invitation.close();
      else invitation.removeAttribute('open');
      chestParent.appendChild(hooks.chest);
      doc.querySelectorAll('.chest-burst, .stars').forEach(function (burst) { burst.remove(); });
    }

    play.addEventListener('click', function () {
      if (!invitation.open) return;
      closeInvitation();
      hooks.start();
    });
    invitation.querySelector('[data-power-dismiss]').addEventListener('click', hooks.exit);
    invitation.addEventListener('cancel', function (event) { event.preventDefault(); hooks.exit(); });
    panel.querySelector('[data-power-exit]').addEventListener('click', hooks.exit);
    var status = panel.querySelector('.power-ten-status');
    var caption = panel.querySelector('.power-ten-caption');
    var result = panel.querySelector('.power-ten-result');
    var parts = [0, 1].map(function (part) { return panel.querySelectorAll('[data-part="' + part + '"]'); });
    var choices = panel.querySelector('.power-ten-choices');
    var challenge, stage, playing, observed, assisted;
    var countedProblem, pendingReward, rewardRemaining;
    var rewardKey = storageKey + ':reward-remaining';
    var exitButton = panel.querySelector('[data-power-exit]');
    var token = 0;
    var lineSpecs = [];
    var boxSpecs = [];
    var followTimer = null;

    var COLORS = { base: '#1668d6', operand: '#b36608', gold: '#925006', purple: '#6633a1', green: '#17864e', tan: '#b36608' };
    var ONES = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
    var TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];
    function words(n) {
      if (n < 20) return ONES[n];
      var t = TENS[Math.floor(n / 10)], o = n % 10;
      return o ? t + '-' + ONES[o] : t;
    }
    function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
    function reduced() { return hooks.reducedMotion && hooks.reducedMotion(); }
    function wait(ms) {
      var scaled = reduced() ? Math.min(ms, 400) : ms;
      return new Promise(function (resolve) { root.setTimeout(resolve, scaled); });
    }
    function alive(t) { return t === token && !!challenge; }

    /* ---- music: complementary, mathematical, WebAudio ---- */
    var audioCtx = null;
    function soundOn() {
      if (hooks.soundOn) return hooks.soundOn();
      var toggle = doc.querySelector('#sound-toggle');
      return !toggle || toggle.getAttribute('aria-pressed') !== 'false';
    }
    function tone(freq, delayMs, durMs, type, vol) {
      if (!soundOn()) return;
      try {
        var Ctor = root.AudioContext || root.webkitAudioContext;
        if (!Ctor) return;
        audioCtx = audioCtx || new Ctor();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        var t0 = audioCtx.currentTime + (delayMs || 0) / 1000;
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = type || 'sine'; o.frequency.value = freq;
        var peak = (vol || 0.07) * (reduced() ? 0.6 : 1);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(peak, t0 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + durMs / 1000);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t0); o.stop(t0 + durMs / 1000 + 0.05);
      } catch (e) {}
    }
    function gliss(from, to, durMs) {
      if (!soundOn()) return;
      try {
        var Ctor = root.AudioContext || root.webkitAudioContext;
        if (!Ctor) return;
        audioCtx = audioCtx || new Ctor();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        var t0 = audioCtx.currentTime;
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(from, t0);
        o.frequency.exponentialRampToValueAtTime(to, t0 + durMs / 1000);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + durMs / 1000);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t0); o.stop(t0 + durMs / 1000 + 0.05);
      } catch (e) {}
    }
    var MUSIC = {
      establish: function () { tone(392, 0, 420, 'triangle'); tone(523, 260, 520, 'triangle'); },
      question: function () { tone(523, 0, 360, 'sine', 0.05); },
      separate: function () { tone(659, 0, 300, 'triangle'); tone(523, 220, 420, 'triangle'); },
      transfer: function () { gliss(440, 880, 650); },
      wrong: function () { tone(330, 0, 220, 'sine', 0.045); tone(262, 160, 300, 'sine', 0.04); },
      chord: function (strong) {
        [523, 659, 784].forEach(function (f) { tone(f, 0, strong ? 900 : 650, 'triangle', strong ? 0.08 : 0.06); });
        if (strong) tone(1047, 120, 900, 'triangle', 0.07);
      },
      final: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 170, 700, 'triangle', 0.08); }); }
    };

    /* ---- geometry: lines and group boxes ---- */
    /* All geometry is in document coordinates: viewport rects plus
     * the current scroll offset, captured once at draw time. The
     * absolutely-positioned overlay then scrolls with the page. */
    function docRect(r) {
      var sx = root.scrollX || 0, sy = root.scrollY || 0;
      return { left: r.left + sx, top: r.top + sy, right: r.right + sx,
        bottom: r.bottom + sy, width: r.width, height: r.height };
    }
    function sizeOverlay() {
      var de = doc.documentElement;
      var w = de.clientWidth || root.innerWidth || 0;
      overlay.style.height = '0px';
      var h = Math.max(de.scrollHeight || 0, doc.body ? doc.body.scrollHeight : 0);
      overlay.style.width = w + 'px';
      overlay.style.height = h + 'px';
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      return { width: w, height: h };
    }
    function rectOf(target) {
      if (target && target.rect) return target.rect;
      var els = Array.isArray(target) ? target.filter(Boolean) : (target ? [target] : []);
      if (!els.length) return null;
      /* Cars/mermaids are scaled (and, when separated, translated)
       * inside their slot: measure the visible glyph, not the slot,
       * or group outlines sit where the cars used to be and read
       * as empty capsules. */
      var rects = els.map(function (el) {
          var visual = el.classList && el.classList.contains('obj') && el.firstElementChild
            ? el.firstElementChild : el;
          return docRect(visual.getBoundingClientRect());
        })
        .filter(function (r) { return r.width || r.height; });
      if (!rects.length) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
      var left = Math.min.apply(null, rects.map(function (r) { return r.left; }));
      var top = Math.min.apply(null, rects.map(function (r) { return r.top; }));
      var right = Math.max.apply(null, rects.map(function (r) { return r.right; }));
      var bottom = Math.max.apply(null, rects.map(function (r) { return r.bottom; }));
      return { left: left, top: top, right: right, bottom: bottom, width: right - left, height: bottom - top };
    }
    /* The visible glyphs, not the block box: the anchor "10" is a
     * full-width block, and a line ending at its box edge never
     * visibly reaches the numeral. */
    function textRect(el) {
      if (!el || !el.firstChild) return rectOf(el);
      try {
        var range = doc.createRange();
        range.selectNodeContents(el);
        var r = range.getBoundingClientRect();
        if (r.width || r.height) return docRect(r);
      } catch (e) {}
      return rectOf(el);
    }
    function expand(r, by) {
      return { left: r.left - by, top: r.top - by, right: r.right + by, bottom: r.bottom + by,
        width: r.width + by * 2, height: r.height + by * 2 };
    }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

    /* Routed connector lines. Endpoints sit on entity EDGES (dots
     * offset outside the glyph/tile so numerals stay readable), and
     * the long runs travel in the page-margin channels and the gaps
     * between cards — never across the panel heading or caption.
     * Kinds:
     *  eq-to-group    top equation numeral -> car group, via margin
     *  group-to-tile  car group -> panel tile, via margin + approach
     *  group-to-group facing edges (separation / transfer trail) */
    function routePoints(spec, lane) {
      var panelR = docRect(panel.getBoundingClientRect());
      var vw = doc.documentElement.clientWidth || root.innerWidth || panelR.right + 12;
      var marginL = 6 + lane * 7, marginR = vw - 6 - lane * 7;
      if (spec.kind === 'eq-to-group') {
        var eq = textRect(spec.from), grp = expand(rectOf(spec.to), 6);
        if (!eq || !grp) return null;
        var leftSide = spec.channel ? spec.channel === 'left'
          : grp.left + grp.width / 2 < vw / 2;
        var chX = leftSide ? marginL : marginR;
        /* Out the bottom of the numeral, along the clear strip
         * below the equation (above the pills), then down the
         * margin — never across the = or the answer box. */
        var eqCx = eq.left + eq.width / 2;
        var stripY = eq.bottom + 18 + lane * 6;
        var end = [leftSide ? grp.left - 2 : grp.right + 2, grp.top + grp.height / 2];
        return [[eqCx, eq.bottom + 3], [eqCx, stripY], [chX, stripY], [chX, end[1]], end];
      }
      if (spec.kind === 'group-to-tile') {
        var g = expand(rectOf(spec.from), 6);
        var tile = spec.tileText ? textRect(spec.to) : rectOf(spec.to);
        if (!g || !tile) return null;
        var gLeft = spec.approach === 'side'
          ? tile.left + tile.width / 2 < panelR.left + panelR.width / 2
          : g.left + g.width / 2 < vw / 2;
        var chanX = gLeft ? marginL : marginR;
        var gapY = panelR.top - 8 - lane * 6;
        var startX = clamp(chanX, g.left + 8, g.right - 8);
        var pts = [[startX, g.bottom + 2], [startX, gapY], [chanX, gapY]];
        var tcx = tile.left + tile.width / 2, tcy = tile.top + tile.height / 2;
        if (spec.approach === 'top') {
          var capR = docRect(caption.getBoundingClientRect());
          var appY = Math.max(capR.bottom + 4, tile.top - 16) + lane * 6;
          pts.push([chanX, appY], [tcx, appY], [tcx, tile.top - 3]);
        } else if (spec.approach === 'side') {
          var edgeX = gLeft ? tile.left - 4 : tile.right + 4;
          pts.push([chanX, tcy], [edgeX, tcy]);
        } else { /* bottom: horizontal run in the lesson's lower gap */
          var appY2 = tile.bottom + 9 + lane * 7;
          pts.push([chanX, appY2], [tcx, appY2], [tcx, tile.bottom + 3]);
        }
        return pts;
      }
      /* group-to-group */
      var a = expand(rectOf(spec.from), 6), b = expand(rectOf(spec.to), 6);
      if (!a || !b) return null;
      var acx = a.left + a.width / 2, acy = a.top + a.height / 2;
      var bcx = b.left + b.width / 2, bcy = b.top + b.height / 2;
      if (Math.abs(bcy - acy) > Math.max(a.height, b.height) + 24) {
        var midY = (a.bottom + b.top) / 2 + lane * 6;
        return [[acx, a.bottom + 2], [acx, midY], [bcx, midY], [bcx, b.top - 2]];
      }
      var aEdge = bcx >= acx ? a.right + 2 : a.left - 2;
      var bEdge = bcx >= acx ? b.left - 2 : b.right + 2;
      var y = acy + lane * 7;
      return [[aEdge, y], [(aEdge + bEdge) / 2, y], [(aEdge + bEdge) / 2, bcy], [bEdge, bcy]];
    }
    function drawLines(specs) {
      lineSpecs = specs || [];
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      sizeOverlay();
      var lanes = {};
      lineSpecs.forEach(function (spec) {
        var laneKey = spec.kind || 'group-to-group';
        var lane = lanes[laneKey] = (lanes[laneKey] || 0) + 1;
        lane -= 1;
        var pts = routePoints(spec, lane);
        if (!pts) return;
        var d = pts.map(function (pt, i) {
          return (i ? 'L' : 'M') + Math.round(pt[0] * 10) / 10 + ' ' + Math.round(pt[1] * 10) / 10;
        }).join(' ');
        var path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', d);
        path.setAttribute('class', 'power-ten-line' + (spec.dashed ? ' dashed' : '') + (spec.trail ? ' trail' : ''));
        path.setAttribute('stroke', spec.color || COLORS.base);
        path.setAttribute('pathLength', '100');
        svg.appendChild(path);
        [pts[0], pts[pts.length - 1]].forEach(function (pt) {
          var dot = doc.createElementNS('http://www.w3.org/2000/svg', 'circle');
          dot.setAttribute('cx', pt[0]); dot.setAttribute('cy', pt[1]); dot.setAttribute('r', '3');
          dot.setAttribute('fill', spec.color || COLORS.base);
          dot.setAttribute('class', 'power-ten-line-dot' + (spec.trail ? ' trail' : ''));
          svg.appendChild(dot);
        });
      });
    }
    function boxAround(target, color, dashed, cls) {
      var r = rectOf(target);
      if (!r) return null;
      var box = doc.createElement('div');
      box.className = 'power-ten-groupbox' + (dashed ? ' dashed' : '') + (cls ? ' ' + cls : '');
      box.style.left = (r.left - 5) + 'px';
      box.style.top = (r.top - 5) + 'px';
      box.style.width = (r.width + 10) + 'px';
      box.style.height = (r.height + 10) + 'px';
      box.style.borderColor = color;
      sizeOverlay();
      overlay.appendChild(box);
      boxSpecs.push({ target: target, el: box });
      return box;
    }
    function clearArt() {
      lineSpecs = [];
      boxSpecs = [];
      overlay.style.height = '0px';
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      overlay.querySelectorAll('.power-ten-groupbox, .power-ten-flight-num').forEach(function (n) { n.remove(); });
      doc.querySelectorAll('.power-ten-separated, .power-ten-related').forEach(function (n) {
        n.classList.remove('power-ten-separated', 'power-ten-related');
      });
      if (followTimer) { root.cancelAnimationFrame(followTimer); followTimer = null; }
    }
    function clearCues() {
      doc.querySelectorAll('[data-power-mark]').forEach(function (node) { delete node.dataset.powerMark; });
      doc.querySelectorAll('.power-ten-slot').forEach(function (node) { node.remove(); });
    }
    var redrawQueued = false;
    function redraw() {
      if (redrawQueued || !challenge) return;
      redrawQueued = true;
      root.requestAnimationFrame(function () {
        redrawQueued = false;
        if (!challenge) return;
        /* Layout changed (rotation, iOS toolbar): reposition the
         * boxes as well as the lines against the new layout.
         * Scrolling needs no redraw — document coordinates move
         * with the page. */
        boxSpecs.forEach(function (spec) {
          var r = rectOf(spec.target);
          if (!r) return;
          spec.el.style.left = (r.left - 5) + 'px';
          spec.el.style.top = (r.top - 5) + 'px';
          spec.el.style.width = (r.width + 10) + 'px';
          spec.el.style.height = (r.height + 10) + 'px';
        });
        if (lineSpecs.length) drawLines(lineSpecs);
        else sizeOverlay();
      });
    }
    root.addEventListener('resize', redraw);
    if (root.visualViewport) root.visualViewport.addEventListener('resize', redraw);

    function anchors() {
      if (hooks.anchors) return hooks.anchors(challenge);
      return {};
    }

    /* Focal framing: a brief emphasis the child cannot see teaches
     * nothing. At beat transitions (never while thinking at a
     * question), scroll just enough that the relationship about to
     * be emphasised is in view — the whole union when it fits,
     * otherwise the focal entity. No scroll when already visible. */
    async function frameFocal(targets, t) {
      var rects = (targets || []).map(function (target) {
        return Array.isArray(target) ? rectOf(target) : rectOf(target);
      }).filter(function (r) { return r && (r.width || r.height); });
      if (!rects.length || !root.innerHeight) return;
      var top = Math.min.apply(null, rects.map(function (r) { return r.top; }));
      var bottom = Math.max.apply(null, rects.map(function (r) { return r.bottom; }));
      var vh = root.innerHeight, y = root.scrollY || 0, margin = 10;
      if (top >= y + margin && bottom <= y + vh - margin) return;
      var dest;
      if (bottom - top <= vh - margin * 2) dest = top - margin;
      else dest = top - margin; /* too tall: focal top wins */
      dest = Math.max(0, dest);
      if (Math.abs(dest - y) < 4) return;
      try { root.scrollTo({ top: dest, behavior: reduced() ? 'auto' : 'smooth' }); }
      catch (e) { root.scrollTo(0, dest); }
      if (!reduced()) await wait(480);
      if (t !== undefined && !alive(t)) return;
    }

    function beat(name, text) {
      panel.dataset.beat = name;
      caption.textContent = text || '';
      if (text) status.textContent = text;
    }
    function disclose(level) { panel.dataset.disclose = level; }
    function drawPart(index, state, value) {
      parts[index].forEach(function (part) {
        part.dataset.state = state;
        part.textContent = value;
      });
    }
    function partEl(index, inBond) {
      var list = Array.from(parts[index]);
      return inBond ? list[0] : (list[1] || list[0]);
    }

    /* ---- questions ---- */
    function question() {
      var A = anchors();
      panel.dataset.stage = stage;
      drawPart(stage, 'question', '?');
      var answer = stage === 0 ? challenge.distance : challenge.remainder;
      var expression = stage === 0
        ? challenge.base + ' ' + sign + ' ? = ' + challenge.anchor
        : challenge.anchor + ' ' + sign + ' ? = \u2026';
      var themeInfo = hooks.things ? hooks.things() : null;
      var leftPrompt = themeInfo
        ? 'How many ' + themeInfo.color.toLowerCase() + ' ' + themeInfo.things + ' are left?'
        : 'How many are left?';
      var prompt = stage === 0
        ? (add ? 'How many spaces need filling?' : 'How many loose ones reach the round ten?')
        : (add ? leftPrompt : 'How many are still to take away?');
      if (!add && stage === 0) prompt = 'How many loose ones reach the round ten?';
      beat(stage === 0 ? 'question1' : 'question2', prompt);
      choices.setAttribute('aria-label', prompt + ' ' + expression);
      choices.replaceChildren();
      var low = Math.max(1, answer - 1);
      var offset = Math.floor(Math.random() * 3);
      [0, 1, 2].forEach(function (index) {
        var value = low + (index + offset) % 3;
        var button = doc.createElement('button');
        button.type = 'button';
        button.dataset.value = value;
        if (hooks.badge) button.innerHTML = hooks.badge(value);
        else button.textContent = value;
        button.setAttribute('aria-label', String(value));
        button.addEventListener('click', function () {
          if (playing || !button.isConnected) return;
          if (value !== answer) {
            status.textContent = 'Try again \u2014 ' + prompt;
            button.dataset.retry = '';
            panel.classList.add('power-ten-hint');
            MUSIC.wrong();
            root.setTimeout(function () {
              delete button.dataset.retry;
              panel.classList.remove('power-ten-hint');
            }, 650);
            return;
          }
          advance(button, answer);
        });
        choices.appendChild(button);
      });
      /* Simultaneous highlighting of the relationship being asked:
       * need <-> ? tile, base <-> bridge base (Q1); remainder <->
       * bond ?, bridging <-> bond part (Q2). Focus by adding
       * outlines/lines, never by dimming the rest. */
      clearArt();
      if (stage === 0) {
        boxAround(A.needEls, COLORS.tan, false);
        boxAround(A.operandCars, COLORS.operand, true);
        drawLines([
          { kind: 'group-to-tile', approach: 'top', from: A.needEls, to: partEl(0, false), color: COLORS.tan, dashed: true }
        ]);
      } else {
        boxAround(A.remainderCars, COLORS.purple, false);
        if (A.bridgingCars && A.bridgingCars.length) boxAround(A.bridgingCars, COLORS.gold, true);
        drawLines([
          { kind: 'group-to-tile', approach: 'bottom', from: A.remainderCars, to: partEl(1, true), color: COLORS.purple },
          { kind: 'group-to-tile', approach: 'bottom', from: A.bridgingCars, to: partEl(0, true), color: COLORS.tan }
        ]);
      }
      MUSIC.question();
      frameFocal([panel, stage === 0 ? A.needEls : A.remainderCars]);
      choices.firstElementChild.focus({ preventScroll: true });
    }

    /* Complementary musical number dancing: operands sway in
     * opposition on alternating beats (one dips, the other rises,
     * then they swap), +/= stay still, and only then does the
     * result celebrate with a bigger bounce and a chord. */
    async function dance(operandEls, resultEl, strong, t) {
      panel.dataset.dancing = strong ? 'strong' : 'bridge';
      var cycles = strong ? 3 : 2;
      for (var i = 0; i < cycles; i++) {
        if (!alive(t)) return;
        operandEls[0].classList.remove('power-ten-dip', 'power-ten-rise');
        operandEls[1].classList.remove('power-ten-dip', 'power-ten-rise');
        void operandEls[0].offsetWidth;
        operandEls[0].classList.add(i % 2 ? 'power-ten-rise' : 'power-ten-dip');
        operandEls[1].classList.add(i % 2 ? 'power-ten-dip' : 'power-ten-rise');
        tone(i % 2 ? 659 : 523, 0, 340, 'triangle', 0.07);
        tone(i % 2 ? 523 : 659, 170, 340, 'triangle', 0.07);
        await wait(700);
      }
      operandEls.forEach(function (el) { el.classList.remove('power-ten-dip', 'power-ten-rise'); });
      delete panel.dataset.dancing;
      if (!alive(t)) return;
      resultEl.classList.remove('power-ten-result-bounce', 'power-ten-result-bounce-strong');
      void resultEl.offsetWidth;
      resultEl.classList.add(strong ? 'power-ten-result-bounce-strong' : 'power-ten-result-bounce');
      MUSIC.chord(strong);
      await wait(strong ? 950 : 800);
    }

    function followFlight(color, originRect) {
      if (followTimer) root.cancelAnimationFrame(followTimer);
      /* The flying cars carry the game's own flight highlight;
       * a second outline box lagged behind them as an empty
       * capsule. Instead, redraw the dashed trail every frame
       * from the flying group itself to its destination, so both
       * ends always connect and nothing lingers after arrival. */
      var tick = function () {
        var flying = Array.from(doc.querySelectorAll('.flying, .garage-flight'));
        if (!flying.length) {
          while (svg.firstChild) svg.removeChild(svg.firstChild);
          lineSpecs = [];
          followTimer = null;
          return;
        }
        if (originRect) {
          var rects = [];
          flying.forEach(function (wrap) {
            var kids = wrap.querySelectorAll('.obj');
            (kids.length ? Array.from(kids) : [wrap]).forEach(function (k) {
              var visual = k.classList && k.classList.contains('obj') && k.firstElementChild
                ? k.firstElementChild : k;
              var r = docRect(visual.getBoundingClientRect());
              if (r.width || r.height) rects.push(r);
            });
          });
          if (rects.length) {
            var union = {
              left: Math.min.apply(null, rects.map(function (r) { return r.left; })),
              top: Math.min.apply(null, rects.map(function (r) { return r.top; })),
              right: Math.max.apply(null, rects.map(function (r) { return r.right; })),
              bottom: Math.max.apply(null, rects.map(function (r) { return r.bottom; }))
            };
            union.width = union.right - union.left;
            union.height = union.bottom - union.top;
            drawLines([{ kind: 'group-to-group', from: { rect: originRect }, to: { rect: union },
              color: color, dashed: true, trail: true }]);
          }
        }
        followTimer = root.requestAnimationFrame(tick);
      };
      followTimer = root.requestAnimationFrame(tick);
    }

    async function advance(button, answer) {
      playing = true;
      var t = token;
      var lesson = challenge;
      var answeredStage = stage;
      var A = anchors();
      try {
        choices.replaceChildren();
        if (answeredStage === 0) {
          /* C: visible separation BEFORE transfer. The selected
           * cars slide apart inside their garage with their own
           * outline and a gap; the remainder stays exactly in
           * place, purple. The bond appears now, remainder as a
           * placeholder dot — not a question yet. */
          disclose('bond');
          drawPart(0, 'filled', answer);
          drawPart(1, 'future', '\u00b7');
          var selected = A.selectedCars ? A.selectedCars(answer, 0) : [];
          var remainder = A.remainderCars || [];
          beat('separation', add
            ? 'Take ' + words(answer) + ' of the ' + words(challenge.operand) + '.'
            : 'Take ' + words(answer) + ' of the ' + words(challenge.operand) + ' first.');
          clearArt();
          /* Slot outlines (data-power-mark) would stay behind as
           * empty capsules once the glyphs slide apart; the group
           * boxes below carry the identity from here. */
          selected.concat(remainder).forEach(function (n) { delete n.dataset.powerMark; });
          selected.forEach(function (n) { n.classList.add('power-ten-separated'); });
          await frameFocal([panel, selected, remainder], t);
          if (!alive(t)) return;
          MUSIC.separate();
          await wait(520);
          if (!alive(t)) return;
          boxAround(selected, COLORS.gold, false);
          boxAround(remainder, COLORS.purple, false);
          drawLines([
            { kind: 'group-to-group', from: A.needEls, to: selected, color: COLORS.tan, dashed: true },
            { kind: 'group-to-tile', approach: 'bottom', from: selected, to: partEl(0, true), color: COLORS.gold }
          ]);
          await wait(1080);
          if (!alive(t)) return;
          /* D: transfer with continuity — same cars, outline
           * follows the flight, dashed trail behind them. */
          beat('transfer', add ? 'These ' + words(answer) + ' are coming with us.'
            : 'These ' + words(answer) + ' take us to ' + words(challenge.anchor) + '.');
          var originRect = rectOf(selected);
          doc.querySelectorAll('.power-ten-slot').forEach(function (node) { node.remove(); });
          clearArt();
          MUSIC.transfer();
          followFlight(COLORS.gold, originRect && originRect.width ? originRect : null);
          var moved = await hooks.move(button, answer);
          if (followTimer) { root.cancelAnimationFrame(followTimer); followTimer = null; }
          if (!alive(t) || challenge !== lesson) return;
          if (!moved) { clearArt(); clearCues(); hooks.cues(challenge, stage); question(); return; }
          stage = 1;
          if (root.QuantityAnnotations) root.QuantityAnnotations.clear(doc);
          clearCues();
          hooks.cues(challenge, stage);
          /* E: the ten completes. Green outline on the whole
           * anchor group, bridging subgroup still gold inside it,
           * line to the equation result, operands dance, then
           * the anchor celebrates. */
          A = anchors();
          panel.dataset.stage = 'bridge';
          beat('ten', add
            ? cap(words(challenge.base)) + ' and ' + words(answer) + ' make ' + words(challenge.anchor) + '.'
            : cap(words(challenge.base)) + ' take away ' + words(answer) + ' lands on ' + words(challenge.anchor) + '.');
          await frameFocal([panel, A.anchorCars], t);
          if (!alive(t)) return;
          clearArt();
          boxAround(A.anchorCars, COLORS.green, false, 'power-ten-tenbox');
          if (A.bridgingCars && A.bridgingCars.length) boxAround(A.bridgingCars, COLORS.gold, true);
          drawLines([{ kind: 'group-to-tile', approach: 'side', tileText: true, from: A.anchorCars, to: panel.querySelector('.power-ten-anchor'), color: COLORS.green }]);
          await dance([panel.querySelector('.power-ten-base'), partEl(0, false)],
            panel.querySelector('.power-ten-anchor'), false, t);
          if (!alive(t)) return;
          panel.dataset.stage = 1;
          question();
        } else {
          /* G: re-identify the same remainder before it moves.
           * Final equation disclosed with ellipsis; lines tie the
           * anchor group and the remainder cars to their numerals. */
          disclose('remainder');
          drawPart(1, 'filled', answer);
          result.textContent = '\u2026';
          beat('reidentify', add
            ? 'Add these same ' + words(answer) + ' to the ' + words(challenge.anchor) + '.'
            : 'Take these same ' + words(answer) + ' from the ' + words(challenge.anchor) + '.');
          await frameFocal([panel, A.remainderCars, A.anchorCars], t);
          if (!alive(t)) return;
          clearArt();
          boxAround(A.remainderCars, COLORS.purple, false);
          boxAround(A.anchorCars, COLORS.green, true);
          drawLines([
            { kind: 'group-to-tile', approach: 'side', tileText: true, from: A.anchorCars, to: panel.querySelector('.power-ten-anchor-2'), color: COLORS.green },
            { kind: 'group-to-tile', approach: 'bottom', from: A.remainderCars, to: partEl(1, true), color: COLORS.purple },
            { kind: 'group-to-tile', approach: 'side', from: A.remainderCars, to: partEl(1, false), color: COLORS.purple, dashed: true }
          ]);
          MUSIC.separate();
          await wait(1400);
          if (!alive(t)) return;
          /* H: remainder transfer, same cars, purple trail. */
          beat('transfer2', add ? 'Here come the last ' + words(answer) + '.'
            : 'The ten opens for these ' + words(answer) + '.');
          var remOriginRect = rectOf(A.remainderCars);
          clearArt();
          MUSIC.transfer();
          followFlight(COLORS.purple, remOriginRect && remOriginRect.width ? remOriginRect : null);
          var moved2 = await hooks.move(button, answer);
          if (followTimer) { root.cancelAnimationFrame(followTimer); followTimer = null; }
          if (!alive(t) || challenge !== lesson) return;
          if (!moved2) { clearArt(); question(); return; }
          stage = 2;
          if (root.QuantityAnnotations && !hooks.keepFinalAnnotations) root.QuantityAnnotations.clear(doc);
          clearCues();
          hooks.cues(challenge, stage);
          /* I: result, stronger dance, then the answer flies up
           * to resolve the original top equation. */
          A = anchors();
          disclose('final');
          result.textContent = challenge.answer;
          panel.dataset.stage = 2;
          beat('result', add
            ? cap(words(challenge.anchor)) + ' and ' + words(answer) + ' make ' + words(challenge.answer) + '.'
            : cap(words(challenge.anchor)) + ' take away ' + words(answer) + ' is ' + words(challenge.answer) + '.');
          await frameFocal([panel, A.finalCars], t);
          if (!alive(t)) return;
          clearArt();
          boxAround(A.finalCars, COLORS.green, false, 'power-ten-tenbox');
          drawLines([{ kind: 'group-to-tile', approach: 'bottom', tileText: true, from: A.finalCars, to: result, color: COLORS.green }]);
          await dance([panel.querySelector('.power-ten-anchor-2'), partEl(1, false)], result, true, t);
          if (!alive(t)) return;
          beat('final', cap(words(challenge.base)) + (add ? ' plus ' : ' take away ') +
            words(challenge.operand) + ' equals ' + words(challenge.answer) + '.');
          await wait(380);
          if (!alive(t)) return;
          A = anchors();
          clearArt();
          clearCues();
          boxAround(A.finalCars, COLORS.green, false, 'power-ten-tenbox power-ten-finalbox');
          panel.classList.add('power-ten-complete');
          panel.querySelector('h2').textContent = '\u26a1 Power of Ten \u2713';
          MUSIC.final();
          await frameFocal([A.eqResult, result], t);
          if (!alive(t)) return;
          await flyResultToEquation(A, t);
          if (!alive(t)) return;
          if (A.eqResult) A.eqResult.classList.add('power-ten-resolved');
          /* Hold on the demonstration's conclusion — final caption
           * read, answer landed in the top equation — before the
           * ordinary banner/New Mystery/counts release, so the
           * process leading to the answer is absorbed first and
           * the generic celebration never crowds it. */
          await wait(1200);
          if (!alive(t)) return;
          /* Ordinary celebration (banner, cheer) only now, after
           * the choreography's own result beat and answer flight —
           * never talking over or pre-revealing them. */
          if (hooks.finished) hooks.finished();
          /* The released banner pushes the board down; redraw the
           * final outline/lines against the settled layout. */
          await wait(650);
          if (!alive(t)) return;
          A = anchors();
          clearArt();
          clearCues();
          /* Settled final state: outline only, all connecting
           * lines removed (prototype final), so no line strikes
           * through the completed equation. */
          boxAround(A.finalCars, COLORS.green, false, 'power-ten-tenbox power-ten-finalbox');
        }
      } finally {
        playing = false;
      }
    }

    async function flyResultToEquation(A, t) {
      var from = docRect(result.getBoundingClientRect());
      var to = A.eqResult ? docRect(A.eqResult.getBoundingClientRect()) : null;
      if (!to || (!from.width && !to.width) || reduced()) { await wait(500); return; }
      var num = doc.createElement('span');
      num.className = 'power-ten-flight-num';
      num.textContent = challenge.answer;
      num.style.left = from.left + 'px';
      num.style.top = from.top + 'px';
      num.style.width = Math.max(from.width, 36) + 'px';
      num.style.height = Math.max(from.height, 36) + 'px';
      sizeOverlay();
      overlay.appendChild(num);
      var dx = (to.left + to.width / 2) - (from.left + from.width / 2);
      var dy = (to.top + to.height / 2) - (from.top + from.height / 2);
      if (num.animate) {
        var anim = num.animate([
          { transform: 'translate(0,0) scale(1)' },
          { transform: 'translate(' + dx + 'px,' + (dy - 26) + 'px) scale(1.25)', offset: 0.65 },
          { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1.05)' }
        ], { duration: 950, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
        try { await anim.finished; } catch (e) {}
      } else {
        await wait(950);
      }
      if (num.isConnected) num.remove();
    }

    async function establish(t) {
      var A = anchors();
      disclose('none');
      beat('establish', cap(words(challenge.base)) + ' and ' + words(challenge.operand) + '.');
      clearArt();
      // Let the new board finish laying out before measuring it.
      await wait(320);
      if (!alive(t)) return;
      A = anchors();
      await frameFocal([A.eqBase, A.eqOperand, A.baseCars, A.operandCars], t);
      if (!alive(t)) return;
      boxAround(A.baseCars, COLORS.base, false);
      boxAround(A.operandCars, COLORS.operand, false);
      drawLines([
        { kind: 'eq-to-group', channel: 'left', from: A.eqBase, to: A.baseCars, color: COLORS.base },
        { kind: 'eq-to-group', channel: 'right', from: A.eqOperand, to: A.operandCars, color: COLORS.operand }
      ]);
      MUSIC.establish();
      await wait(1250);
      if (!alive(t)) return;
      disclose('bridge');
      drawPart(0, 'question', '?');
      drawPart(1, 'future', '\u00b7');
      hooks.cues(challenge, 0);
      question();
    }

    function observations(kind) {
      try {
        var values = JSON.parse(root.localStorage.getItem(storageKey + ':' + kind));
        return Array.isArray(values) ? values.filter(function (value) {
          return typeof value === 'boolean';
        }).slice(-3) : [];
      } catch (e) { return []; }
    }

    function save(kind, values) {
      try {
        root.localStorage.setItem(storageKey + ':' + kind, JSON.stringify(values));
        return true;
      } catch (e) { return false; }
    }

    function record(a, b, correct) {
      if (observed || assisted || challenge) return false;
      observed = true;
      var kind = hasOnesRegrouping(operation, a, b) ? 'regrouping' : 'other';
      save(kind, observations(kind).concat(correct).slice(-3));
      return true;
    }

    function rewardDue() {
      if (testReward === '1' || testReward === '0') return testReward === '1';
      try {
        var stored = Number(root.localStorage.getItem(rewardKey));
        if (Number.isInteger(stored) && stored >= 1 && stored <= 5) rewardRemaining = stored;
      } catch (e) {}
      if (!rewardRemaining) rewardRemaining = 3 + Math.floor(Math.random() * 3);
      rewardRemaining--;
      var due = rewardRemaining === 0;
      if (due) rewardRemaining = 3 + Math.floor(Math.random() * 3);
      try { root.localStorage.setItem(rewardKey, rewardRemaining); } catch (e) {}
      return due;
    }

    function queueReward(problem, followUp) {
      if (problem === countedProblem || followUp || challenge) return false;
      countedProblem = problem;
      if (!rewardDue()) return false;
      pendingReward = problem;
      return true;
    }

    function completeProblem(problem) {
      if (!pendingReward || pendingReward !== problem || invitation.open) return;
      pendingReward = null;
      invitation.prepend(hooks.chest);
      if (invitation.showModal) invitation.showModal();
      else invitation.setAttribute('open', '');
      hooks.reward();
      play.focus({ preventScroll: true });
    }

    return {
      sync: function (busy) {
        panel.hidden = !challenge;
        exitButton.disabled = !!busy;
        row.hidden = !!challenge;
        doc.body.classList.toggle('power-ten-playing', !!challenge);
        if (!challenge) clearArt();
      },
      active: function () { return !!challenge; },
      record: record,
      queueReward: queueReward,
      completeProblem: completeProblem,
      assist: function () { assisted = true; },
      start: function (spec) {
        token++;
        challenge = spec;
        stage = 0;
        playing = false;
        panel.hidden = false;
        panel.classList.remove('power-ten-complete', 'power-ten-hint');
        panel.querySelector('h2').textContent = '\u26a1 Power of Ten';
        panel.querySelector('.power-ten-base').textContent = spec.base;
        panel.querySelector('.power-ten-operand').textContent = spec.operand;
        panel.querySelector('.power-ten-anchor').textContent = spec.anchor;
        panel.querySelector('.power-ten-anchor-2').textContent = spec.anchor;
        result.textContent = '\u2026';
        result.classList.remove('power-ten-result-bounce', 'power-ten-result-bounce-strong');
        drawPart(0, 'question', '?');
        drawPart(1, 'future', '\u00b7');
        choices.replaceChildren();
        establish(token);
      },
      clear: function () {
        token++;
        if (challenge) doc.querySelectorAll('.stars').forEach(function (burst) { burst.remove(); });
        challenge = pendingReward = null;
        observed = assisted = false;
        playing = false;
        closeInvitation();
        clearCues();
        clearArt();
        panel.classList.remove('power-ten-complete', 'power-ten-hint');
        doc.querySelectorAll('.power-ten-resolved').forEach(function (n) { n.classList.remove('power-ten-resolved'); });
      },
      refresh: function () {
        if (!challenge || playing) return;
        if (panel.dataset.beat === 'question1' || panel.dataset.beat === 'question2') {
          clearCues();
          hooks.cues(challenge, stage);
          question();
        } else {
          redraw();
        }
      },
      mark: function (nodes, kind) {
        nodes.forEach(function (node) { node.dataset.powerMark = kind; });
      },
      slots: function (grid, geometry, rowIndex, from, to) {
        for (var x = from; x < to; x++) {
          var slot = geometry.slot(x, rowIndex);
          var node = doc.createElement('span');
          node.className = 'power-ten-slot';
          node.setAttribute('aria-hidden', 'true');
          Object.assign(node.style, { left: slot.left + 'px', top: slot.top + 'px',
            width: geometry.objectWidth + 'px', height: geometry.objectHeight + 'px' });
          grid.appendChild(node);
        }
      }
    };
  }

  root.PowerOfTen = { plan: plan, create: create, freshProblem: freshProblem, ordinaryProblem: ordinaryProblem };
})(window);
