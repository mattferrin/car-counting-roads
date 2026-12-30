/* Word Solve — DECODING encounters (Letters → Sounds), the
 * exact inverse of the encoding encounter in word-quest.js.
 * The two operations share one page, one keyboard, one rotation
 * and one streak engine: the controller (word-quest.js) owns
 * the shared machinery and hands this module a context object
 * (S) at the start of every decode encounter; everything that
 * is decoding's own lives here. Loaded before the controller. */
(function () {
  'use strict';
  var S = null; // the controller's shared context, set by start()

  var listenerBound = false;
  function start(shared, entry) {
    S = shared;
    if (!listenerBound) {
      listenerBound = true;
      /* A tap on the keyboard while the trace is still drawing
       * finishes it at once — the prompt never holds her hostage.
       * The finished arrows stay up; only the drawing is hurried. */
      S.$('keyboard').addEventListener('pointerdown', function () {
        if (!S || S.mode !== 'decoding' || !S.cur() || !S.cur().decoding) return;
        if (S.cur().stage === 4 || S.cur().done) return;
        if (S.$('decode-zone').hidden) { traceToken++; finishTraceNow(); revealDecodeChoices(); }
      });
    }
    startDecodeEncounter(entry);
  }

/* ---------- decoding encounter (Letters → Sounds) ----------
 * The exact inverse of the encoding encounter above, on the
 * same screen, keyboard, rotation and streak engines:
 * - The whole word is GIVEN, fully spelled — no picture and
 *   no chant before the answer; both arrive only as the reward.
 * - The keyboard is the PROMPT, not the choices: the word's
 *   keys are enlarged in their true places (minor-key skin —
 *   size only, never the answer's button language), the
 *   stage's letter is lit in the word, and a glowing dot
 *   draws the spelling path across the keys (see drawTrace);
 *   the drawn arrows stay up for the whole encounter.
 *   Tapping any key plays that letter's SOUND — free
 *   exploration, never an answer, never counted, never locked.
 * - The ANSWER is a sound, carried by a picture (stages 1–3),
 *   or the key-by-key blend itself (stage 4). The question is
 *   always the whole word — the rival picture (KITE for CAT)
 *   answers the single-sound question correctly too, and only
 *   the whole word breaks the tie.
 * Stages ("the light grows"): 1 first letter lit, 2 last,
 * 3 middle, 4 the whole word tapped in order and blended,
 * 5 naked (the shared naked screen). */
var traceToken = 0;

function startDecodeEncounter(entry) {
  var word = S.W.wordById(entry.id);
  S.setCur({ id: entry.id, stage: entry.stage, word: word,
    pos: entry.stage === 4 ? 0 : S.targetPos(entry),
    seq: 0, clean: true, wrong: {}, decoding: true, complete: false });
  S.show('encounter');
  S.$('chant-replay').hidden = true; // no chant exists to replay yet
  S.hideCelebration();
  S.$('pic-zone').hidden = true;   // the picture is the reward
  S.$('pic-zone').classList.remove('wq-scaffold');
  S.$('word-equation').classList.remove('wq-eq-won');
  S.noteChant(''); // no chant exists before the answer
  S.$('pic-use').setAttribute('href', '#' + word.pic);
  S.$('captions').textContent = '';
  /* Decoding asks for the whole word: the word group sits
   * centred in the equation bar, asking and answered alike
   * (encoding's problems read from the left; a word is a
   * single group, and the bar centres it). */
  S.$('word-equation').classList.add('wq-eq-centred');
  renderDecodeSlots();
  buildDecodeKeyboard();
  S.syncMods();
  S.$('trio-zone').hidden = false;
  if (S.cur().stage === 4) {
    S.$('decode-zone').hidden = true;
  }
  drawTrace();
}

function decodeTargetPos() {
  if (S.cur().stage === 4) return S.cur().seq;
  return S.targetPos({ id: S.cur().id, stage: S.cur().stage });
}

function renderDecodeSlots() {
  var host = S.$('word-equation');
  host.textContent = '';
  var lit = decodeTargetPos();
  S.cur().word.units.forEach(function (u, i) {
    var done = S.cur().stage === 4 && i < S.cur().seq;
    var isLit = i === lit &&
      !(S.cur().stage === 4 && S.cur().seq >= S.cur().word.units.length);
    var slot = S.el('span',
      (isLit ? 'wq-lit' : '') + (done ? ' wq-done' : ''));
    /* The lit letter rides in the glyph span: the module centres its ink horizontally in the highlight and pins it to the word's shared baseline (reading-glyph-centre.js). */
    if (isLit && window.ReadingGlyphCentre) window.ReadingGlyphCentre.wrap(slot, u.g);
    else slot.textContent = u.g;
    host.appendChild(slot);
  });
  if (window.ReadingGlyphCentre) window.ReadingGlyphCentre.centreAll(host);
}

/* The decoding keyboard: the same one QWERTY surface, but no
 * key is a choice — the word's keys are enlarged in place to
 * the live keys' size, yet keep the minor keys' pale, flat
 * skin: size is their only prominence, because white-and-
 * raised is the app's language for a tappable answer and
 * here the keys are the prompt, never the choices. No key
 * wears a filled "current" treatment either — the pointing
 * is carried by the trace resting on the stage's key and by
 * the lit letter in the word. Shift/Caps keep their real
 * places, free to press; case play changes only how the
 * labels look, never a sound. */
function buildDecodeKeyboard() {
  var kb = S.$('keyboard');
  kb.appendChild(S.$('caps-btn'));
  kb.appendChild(S.$('shift-btn'));
  kb.querySelectorAll('.wq-krow').forEach(function (r) { r.remove(); });
  var wordLetters = S.cur().word.units.map(function (u) { return u.g; });
  S.W.ROWS.forEach(function (rowStr, r) {
    var rowEl = S.el('div', 'wq-krow');
    rowEl.dataset.row = rowStr;
    if (r === 1) rowEl.appendChild(S.$('caps-btn'));
    if (r === 2) rowEl.appendChild(S.$('shift-btn'));
    rowStr.split('').forEach(function (g, col) {
      var cls = 'wq-key-small';
      if (wordLetters.indexOf(g) >= 0) cls += ' wq-key-word';
      var b = S.el('button', cls);
      b.type = 'button';
      // The letter rides in its own span so the trace can
      // measure the glyph's real box and anchor to its edges.
      b.appendChild(S.el('span', 'wq-key-glyph', S.displayCase(g)));
      b.dataset.letter = g;
      b.dataset.row = rowStr;
      b.dataset.col = String(col);
      b.addEventListener('click', function () { onDecodeKey(g); });
      rowEl.appendChild(b);
    });
    kb.appendChild(rowEl);
  });
  // The board's rendered state is the encounter's (the
  // controller's keyboard module derives it): a rebuild can
  // neither resurrect a settled board nor strand the
  // modifier keys in the completion's disabled state.
  S.syncKeyboardState();
}

/* A key tap in decoding: hear the letter's sound — the sound
 * it makes IN THIS WORD when it is one of the word's letters,
 * its default sound otherwise. Free, never counted, never
 * locked. Only in stage 4 does the tap also advance the
 * blend: the right key in order lights the next letter; a
 * key out of order just sounds, and the streak is no longer
 * clean (the blend was not read straight through). */
function onDecodeKey(letter) {
  var unit = null;
  S.cur().word.units.forEach(function (u) { if (u.g === letter && !unit) unit = u; });
  /* The key's sound, from the canonical letter clips — or
   * silence when the gate did not vouch for that sound.
   * Never the device voice. */
  S.speakSound(unit ? unit.sound : S.W.letterSound(letter));
  if (S.cur().stage !== 4 || S.cur().seq >= S.cur().word.units.length) return;
  if (letter === S.cur().word.units[S.cur().seq].g) {
    S.cur().seq++;
    renderDecodeSlots();
    buildDecodeKeyboard();
    S.syncMods();
    if (S.cur().seq >= S.cur().word.units.length) {
      // The blend: her taps, joined — then the whole word,
      // sounded from the letter clips (each unit's sound clip
      // in turn, then the whole-word clip); the caption below
      // still carries the written blend for a sound-off room.
      S.speakBlend(S.cur().word);
      S.$('captions').textContent = S.W.blendText(S.cur().word);
      finishDecode();
    }
  } else {
    S.cur().clean = false;
  }
}

/* The arrow trace: a glowing dot draws little hop arrows
 * across the keyboard in spelling order (c→a→t), hand-drawn
 * in the inverse arrows' spirit — but as a SEMI-TRANSPARENT
 * overlay, so every key stays visible and readable through
 * it. Once drawn, the arrows STAY for the rest of the
 * encounter — through the answer and the completion moment,
 * matching the key highlights; the next encounter's draw
 * replaces them.
 *
 * Every hop carries its OWN arrowhead (Matt, 2026-12-29):
 * a single arrowhead at the very end left each hop's
 * direction to guesswork wherever the path doubles back
 * on itself (c→a runs left, a→t runs right again), so each
 * hop is drawn as its own path element and its arrowhead
 * lands the moment that hop's draw completes. The hops
 * draw with staggered starts — the next hop begins half
 * a hop after the previous one started: sequential enough
 * that the order reads at a glance, never a dead wait for
 * a full hop to finish first.
 *
 * Geometry never covers a letter (Matt, 2026-12-28): each
 * key's glyph is measured in its own span, and every hop
 * runs from the EDGE of one glyph's box to the EDGE of the
 * next — the pen lifts across each letter's ink (a moveto,
 * not a stroke), so the line connects the letters without
 * painting over any of them. The dot is only the drawing
 * cursor: it rides the head of the hop currently drawing
 * and is removed the moment the draw finishes, so nothing
 * sits on the last letter hiding it or its arrowhead —
 * each arrowhead ends a few px short of the glyph it
 * points to, fully visible. Geometry is measured from the
 * real keys (the
 * inverse-arrow rule: anchor to the live layout, never to a
 * guessed grid). Where measurement is impossible the trace
 * is skipped and the choices simply appear. The choices wait
 * for the trace; a tap on the keyboard finishes the drawing
 * early (the arrows themselves remain). */
var TRACE_GAP = 6; // px of clear air kept between ink and stroke
var traceArt = null; // { paths, dot, raf, done } of the live trace

/* Where the ray from a glyph's centre along dir leaves its
 * ink box, pushed TRACE_GAP further along the ray — the
 * hop's anchor, just off the letter it belongs to. */
function traceExit(p, dir) {
  var t = Infinity;
  if (dir.x > 0) t = Math.min(t, (p.r - p.x) / dir.x);
  else if (dir.x < 0) t = Math.min(t, (p.l - p.x) / dir.x);
  if (dir.y > 0) t = Math.min(t, (p.b - p.y) / dir.y);
  else if (dir.y < 0) t = Math.min(t, (p.t - p.y) / dir.y);
  if (!isFinite(t) || t < 0) t = 0;
  return { x: p.x + dir.x * (t + TRACE_GAP),
    y: p.y + dir.y * (t + TRACE_GAP) };
}
function traceDir(a, b, fallback) {
  var dx = b.x - a.x, dy = b.y - a.y;
  var len = Math.sqrt(dx * dx + dy * dy);
  if (len < 0.5) return fallback;
  return { x: dx / len, y: dy / len };
}
function traceFmt(p) {
  return (Math.round(p.x * 10) / 10) + ' ' + (Math.round(p.y * 10) / 10);
}

/* Edge anchors for every glyph in the word: the way out
 * toward the next letter and the way in from the previous
 * one, each just off the glyph's ink. */
function traceAnchors(pts) {
  var exits = [], entries = [];
  var lastDir = { x: 1, y: 0 };
  for (var i = 0; i < pts.length; i++) {
    var p = pts[i];
    if (i > 0) entries[i] = traceExit(p,
      traceDir(p, pts[i - 1], { x: -lastDir.x, y: -lastDir.y }));
    if (i < pts.length - 1) {
      var dOut = traceDir(p, pts[i + 1], lastDir);
      exits[i] = traceExit(p, dOut);
      lastDir = dOut;
    }
  }
  return { exits: exits, entries: entries };
}

/* The hops (edge to edge, bowed like a hand-drawn stroke):
 * the whole trace as one path string — a Q per hop, an M
 * lift across each letter — AND each hop on its own (its
 * own path string, its own sampled polyline with cumulative
 * lengths), because every hop is drawn as its own path
 * element: it carries its own arrowhead and draws on its
 * own staggered start (see drawTrace). The sampling drives
 * the draw and the dot riding its head from this geometry
 * itself, not from SVG measurement APIs. */
function tracePath(exits, entries) {
  var hops = [];
  for (var j = 1; j < entries.length; j++) {
    var from = exits[j - 1], to = entries[j];
    var seg = Math.sqrt(Math.pow(to.x - from.x, 2) +
      Math.pow(to.y - from.y, 2));
    var h = { p0: from, p1: to, c: {
      x: (from.x + to.x) / 2,
      y: (from.y + to.y) / 2 - Math.min(14, seg / 4) } };
    h.d = 'M ' + traceFmt(h.p0) + ' Q ' + traceFmt(h.c) + ' ' +
      traceFmt(h.p1);
    hops.push(h);
  }
  var d = 'M ' + traceFmt(hops[0].p0);
  hops.forEach(function (h, hi) {
    d += ' Q ' + traceFmt(h.c) + ' ' + traceFmt(h.p1);
    if (hi < hops.length - 1) d += ' M ' + traceFmt(hops[hi + 1].p0);
  });
  var line = [hops[0].p0], cum = [0], len = 0;
  hops.forEach(function (h) {
    h.line = [h.p0]; h.cum = [0]; h.len = 0;
    for (var s = 1; s <= 12; s++) {
      var t = s / 12, u = 1 - t;
      var pt = {
        x: u * u * h.p0.x + 2 * u * t * h.c.x + t * t * h.p1.x,
        y: u * u * h.p0.y + 2 * u * t * h.c.y + t * t * h.p1.y };
      var prev = line[line.length - 1];
      len += Math.sqrt(Math.pow(pt.x - prev.x, 2) +
        Math.pow(pt.y - prev.y, 2));
      line.push(pt); cum.push(len);
      var hprev = h.line[h.line.length - 1];
      h.len += Math.sqrt(Math.pow(pt.x - hprev.x, 2) +
        Math.pow(pt.y - hprev.y, 2));
      h.line.push(pt); h.cum.push(h.len);
    }
  });
  return { d: d, line: line, cum: cum, len: len, hops: hops };
}

/* The point at drawn length L along a sampled polyline
 * (the whole trace, or one hop of it) — where the drawing
 * dot rides. */
function tracePointAt(tp, L) {
  var k = 1;
  while (k < tp.cum.length - 1 && tp.cum[k] < L) k++;
  var span = tp.cum[k] - tp.cum[k - 1];
  var f = span > 0 ? (L - tp.cum[k - 1]) / span : 0;
  return { x: tp.line[k - 1].x + (tp.line[k].x - tp.line[k - 1].x) * f,
    y: tp.line[k - 1].y + (tp.line[k].y - tp.line[k - 1].y) * f };
}

function drawTrace() {
  var token = ++traceToken;
  clearTrace();
  if (S.takeSkipTrace()) { revealDecodeChoices(); return; }
  var kb = S.$('keyboard');
  var zone = S.$('trio-zone');
  function measured() {
    var kr = kb.getBoundingClientRect();
    if (!kr.width || !kr.height) return null;
    var pts = [];
    for (var i = 0; i < S.cur().word.units.length; i++) {
      var key = kb.querySelector('[data-letter="' + S.cur().word.units[i].g + '"]');
      if (!key) return null;
      var r = key.getBoundingClientRect();
      var ink = key.querySelector('.wq-key-glyph');
      var gr = ink ? ink.getBoundingClientRect() : r;
      if (!gr.width && !gr.height) gr = r;
      pts.push({ x: r.left - kr.left + r.width / 2,
        y: r.top - kr.top + r.height / 2,
        l: gr.left - kr.left, t: gr.top - kr.top,
        r: gr.right - kr.left, b: gr.bottom - kr.top });
    }
    return { w: kr.width, h: kr.height, pts: pts };
  }
  function go() {
    if (token !== traceToken || !S.cur() || !S.cur().decoding) return;
    var m = measured();
    if (!m || m.pts.length < 2) { revealDecodeChoices(); return; }
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'wq-trace');
    svg.setAttribute('viewBox', '0 0 ' + m.w + ' ' + m.h);
    svg.setAttribute('aria-hidden', 'true');
    svg.id = 'trace-svg';
    var defs = document.createElementNS(NS, 'defs');
    defs.innerHTML = '<marker id="wq-arrowhead" viewBox="0 0 10 10" ' +
      'refX="8" refY="5" markerWidth="3.2" markerHeight="3.2" ' +
      'orient="auto-start-reverse"><path d="M1 1L9 5L1 9z" ' +
      'fill="#2F3E50" fill-opacity=".55"/></marker>';
    svg.appendChild(defs);
    // Edge anchors for every glyph, then the hops over them:
    // a bowed stroke from one glyph's edge to the next, with
    // a pen lift across each letter — ink is never stroked.
    // One path element PER HOP, so each hop carries its own
    // arrowhead: the head is set only when that hop's draw
    // completes, so a hop still drawing — or not yet begun —
    // shows no arrowhead, and the finished trace keeps them
    // all, one at the end of every hop.
    var anchors = traceAnchors(m.pts);
    var tp = tracePath(anchors.exits, anchors.entries);
    var hopEls = tp.hops.map(function (h) {
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('d', h.d);
      p.setAttribute('class', 'wq-trace-path');
      p.style.strokeDasharray = String(h.len);
      p.style.strokeDashoffset = String(h.len);
      svg.appendChild(p);
      return p;
    });
    var dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('r', '5');
    dot.setAttribute('class', 'wq-trace-dot');
    dot.setAttribute('cx', anchors.exits[0].x);
    dot.setAttribute('cy', anchors.exits[0].y);
    svg.appendChild(dot);
    zone.appendChild(svg);
    var art = { paths: hopEls, dot: dot, raf: 0, done: false };
    traceArt = art;
    var HOP_MS = 420; // ms per hop, at production durations
    /* Staggered starts (Matt, 2026-12-29): hop i+1 begins
     * STAGGER_MS after hop i began — half a hop in, so the
     * sequence of hops reads unmistakably (the first hop is
     * visibly under way before the second starts) without
     * the dead wait of a strictly sequential draw. */
    var STAGGER_MS = 210;
    var drawMs = HOP_MS + (tp.hops.length - 1) * STAGGER_MS;
    var t0 = null;
    function frame(ts) {
      if (traceArt !== art || art.done) return;
      if (t0 == null) t0 = ts;
      var t = ts - t0;
      var dotPt = null;
      tp.hops.forEach(function (h, hi) {
        var f = Math.min(1, Math.max(0,
          (t - hi * STAGGER_MS) / HOP_MS));
        var e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
        hopEls[hi].style.strokeDashoffset = String(h.len * (1 - e));
        if (f >= 1 && !hopEls[hi].hasAttribute('marker-end')) {
          hopEls[hi].setAttribute('marker-end', 'url(#wq-arrowhead)');
        }
        /* The dot leads the earliest hop still drawing: it
         * rides that hop home — its arrowhead lands under
         * the dot — then moves on to the next hop's head. */
        if (dotPt == null && f < 1) dotPt = tracePointAt(h, h.len * e);
      });
      if (art.dot && dotPt) {
        art.dot.setAttribute('cx', dotPt.x);
        art.dot.setAttribute('cy', dotPt.y);
      }
      if (t < drawMs) art.raf = requestAnimationFrame(frame);
    }
    art.raf = requestAnimationFrame(frame);
    schedule(svg, drawMs, token, art);
  }
  function schedule(svg, drawMs, token, art) {
    setTimeout(function () {
      if (token !== traceToken) return;
      revealDecodeChoices();
      svg.classList.add('wq-trace-hold');
      if (traceArt === art) dropTraceDot();
    }, drawMs + 60);
  }
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go);
  else go();
}

/* The dot was only the drawing cursor: once the stroke is
 * fully drawn it comes off, so the finished trace is the
 * arrows alone — nothing parked on the last letter. */
function dropTraceDot() {
  if (traceArt && traceArt.dot) {
    traceArt.dot.remove();
    traceArt.dot = null;
  }
}

function clearTrace() {
  if (traceArt && traceArt.raf &&
      typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(traceArt.raf);
  }
  traceArt = null;
  var old = S.$('trace-svg');
  if (old) old.remove();
}

/* Snap a still-drawing trace to its finished state — every
 * hop fully drawn, each with its arrowhead, the cursor dot
 * off — without removing the arrows: they stay up for the
 * rest of the encounter.
 * Used by the keyboard tap that hurries the draw and by
 * the completion moment itself. */
function finishTraceNow() {
  if (!traceArt) return;
  traceArt.done = true;
  if (traceArt.raf && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(traceArt.raf);
  }
  traceArt.paths.forEach(function (p) {
    p.style.strokeDashoffset = '0';
    p.setAttribute('marker-end', 'url(#wq-arrowhead)');
  });
  dropTraceDot();
  var svg = S.$('trace-svg');
  if (svg) svg.classList.add('wq-trace-hold');
}

function revealDecodeChoices() {
  if (!S.cur() || !S.cur().decoding || S.cur().stage === 4 || S.cur().done) return;
  var trio = S.W.decodeTrio(S.cur().word, S.cur().pos, Math.random);
  S.cur().trio = trio;
  var host = S.$('decode-choices');
  host.textContent = '';
  trio.items.forEach(function (item) {
    var b = S.el('button', 'wq-chip');
    b.type = 'button';
    b.dataset.word = item.id;
    b.dataset.role = item.role;
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'wq-chip-svg');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#' + item.pic);
    svg.appendChild(use);
    b.appendChild(svg);
    b.addEventListener('click', function () { onDecodePick(b, item); });
    host.appendChild(b);
  });
  S.$('decode-zone').hidden = false;
}

function onDecodePick(btn, item) {
  if (btn.disabled || S.cur().done) return;
  if (item.role === 'target') { finishDecode(); return; }
  if (item.role === 'rival') {
    /* The rival's moment is the tap itself (Matt, 2026-12-28):
     * the almost line in the rival word's own form — "Almost!
     * Kite — K says ka too." — then the rival word's own
     * chant, affirming the true fact she just used (K does
     * say kuh, in KITE). No praise sounds here: praise is
     * the correct answer's alone (Matt, 2026-12-29).
     * Otherwise the tap is exactly a wrong tap: no
     * completion, no lock, no grey, no state change; the
     * choice stays live. And the completion party never
     * mentions the rival again — its moment was here. */
    S.playRivalResponse(item.id, 'almost-' + item.id);
    return;
  }
  /* A plain-wrong picture is simply NOT ACCEPTED, the Power
   * of Ten rule: nothing is said, nothing is shown, nothing
   * greys or locks, and the encounter state is untouched;
   * the choice stays live and she chooses again. */
}

/* The reward, in place: the picture and the correct
 * answer's response arrive — the things the encounter
 * withheld — and the shared party celebrates on this same
 * screen. The order (Matt, 2026-12-29): the praise
 * ("Good job! You're right."), then the target word's
 * sequence (whole / the sound repeated / whole, from its
 * verified clips), and only when the sequence ends does
 * the party present, so the success jingle — the shared
 * celebration song, the same one mathematics sings —
 * follows the sequence, never under it. */
/* The correct pick, made obvious in the very frame it lands
 * (Matt, 2026-12-29): before this, the tap changed nothing
 * she could see — the reward picture appeared silently at
 * the top while the praise and the sequence played over a
 * static screen for seconds, which reads as "nothing
 * happened" to a four-year-old. Now the tap itself speaks:
 * the chosen picture takes the app's correct language (the
 * green ring Pattern rings a right pick with) and lifts
 * into its hero place, the pictures she did not choose
 * recede — the choice is made — the reward picture fades in
 * above, and the word pops at its lit letter. All of it is
 * state on the elements, set synchronously in the tap. */
function markCorrectPick() {
  S.$('pic-zone').classList.add('wq-scaffold');
  S.$('word-equation').classList.add('wq-eq-won');
  S.$('decode-choices').querySelectorAll('.wq-chip').forEach(function (chip) {
    if (chip.dataset.role === 'target') {
      chip.classList.add('wq-chip-correct', 'wq-chip-hero');
    } else {
      chip.classList.add('wq-chip-recede');
    }
  });
}

/* Sight bound to sound: each time the correct sequence
 * repeats the anchor sound, the anchor letter in the word
 * pops in sync. The pulses are driven by the sequence's own
 * step events — the voices module reports every clip as it
 * starts — never by a timer of this module's, so the sight
 * cannot drift from the sound. Only the sound-repeat steps
 * pulse; the praise and the whole-word steps are the word's
 * own moments (the tap already popped the letter for them). */
function pulseAnchorOnStep(part) {
  if (!part || part[2] !== 'phrase' ||
      String(part[1]).indexOf('letter-sound-') !== 0) return;
  var span = S.$('word-equation').children[S.cur().pos];
  if (!span) return;
  span.classList.remove('wq-lit-pulse');
  void span.offsetWidth; // restart the pop on every repeat
  span.classList.add('wq-lit-pulse');
}

function finishDecode() {
  if (S.cur().done) return;
  S.cur().done = true;
  finishTraceNow(); // the arrows stay up through the party
  S.$('pic-zone').hidden = false;
  markCorrectPick(); // the tap is obvious in its own frame
  // The reward sequence is recorded as data and spoken by
  // playCorrectFor, never displayed (no text surface).
  S.noteChant(S.W.chantDisplay(S.cur().word, S.cur().pos));
  var firstTap = S.cur().clean;
  var events = S.rotation.record(S.cur().id, { firstTap: firstTap, naked: false });
  S.stats.encounters++;
  if (firstTap) S.stats.firstTaps++;
  S.playCorrectFor(S.cur().word, S.cur().pos, function (interrupted) {
    S.showParty(S.cur().word, firstTap, events, false, interrupted);
  }, pulseAnchorOnStep);
}

  window.ReadingDecode = { start: start, drawTrace: drawTrace,
    clearTrace: clearTrace };
})();
