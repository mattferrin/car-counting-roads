/* Word Solve — DECODING encounters (Letters → Sounds), the
 * exact inverse of the encoding encounter in word-quest.js.
 * The two operations share one page, one keyboard, one rotation
 * and one streak engine: the controller (word-quest.js) owns
 * the shared machinery and hands this module its context (S). */
(function () {
  'use strict';
  var S = null; // the controller's shared context, set by start()

  var listenerBound = false;
  var submitter = null;
  function ensureSubmitter() {
    if (submitter || !window.ReadingSubmit) return;
    submitter = window.ReadingSubmit.createDecodeSubmit({
      cur: function () { return S.cur(); },
      previewItem: function () {
        var c = S.cur();
        if (!c || !c.trio || !c.preview) return null;
        return c.trio.items.find(function (it) {
          return it.id === c.preview.id;
        }) || null;
      },
      clearPreview: clearDecodePreview,
      ledger: function () { return S.ledger(); },
      paintExcluded: paintExcludedChips,
      finishDecode: finishDecode,
      playRivalResponse: function (id, line) {
        S.playRivalResponse(id, line);
      },
      syncSubmit: function () { S.syncSubmit(); }
    });
  }

  var guide = null;
  function ensureGuide() {
    if (guide || !window.ReadingGuide) return;
    guide = window.ReadingGuide.create({
      $: function (id) { return S.$(id); }, cur: function () { return S.cur(); },
      displayCase: function (g) { return S.displayCase(g); },
      renderSlots: renderDecodeSlots, rebuildBoard: function () { buildDecodeKeyboard(); S.syncMods(); },
      speakInstruction: function (l, v, d) { S.speakInstruction(l, v, d); }, speakGuidedTap: function (s, t, p, d) { S.speakGuidedTap(s, t, p, d); }, speakReplay: function (l, s, v, d) { S.speakReplay(l, s, v, d); }, complete: function () { completeStage4(); },
      renderSeats: function () { if (S.renderSeats) S.renderSeats(); }
    });
  }

  function start(shared, entry) {
    S = shared;
    ensureSubmitter();
    ensureGuide();
    if (!listenerBound) {
      listenerBound = true;
      /* A keyboard tap while the trace is still drawing
       * finishes it at once — the prompt never holds her
       * hostage. The arrows stay up; only the draw hurries. */
      S.$('keyboard').addEventListener('pointerdown', function () {
        if (!S || S.mode !== 'decoding' || !S.cur() || !S.cur().decoding) return;
        if (S.cur().stage === 4 || S.cur().done) return;
        if (S.$('decode-zone').hidden) { traceToken++; finishTraceNow(); revealDecodeChoices(); }
      });
    }
    startDecodeEncounter(entry);
  }

/* ---------- decoding encounter (Letters → Sounds) ----------
 * The exact inverse of the encoding encounter, on the same
 * screen, keyboard, rotation and streak engines:
 * - The whole word is GIVEN, fully spelled — no picture and
 *   no chant before the answer; both arrive as the reward.
 * - The keyboard is the PROMPT, not the choices: the word's
 *   keys are enlarged in their true places and wear the
 *   same live white raised face as every other key (never
 *   grey — grey reads as disabled — since they are tapped
 *   to hear), the
 *   stage's letter is lit in the word, and a glowing dot
 *   draws the spelling path across the keys (see drawTrace);
 *   the arrows stay up for the whole encounter. Tapping any
 *   key plays that letter's SOUND — free exploration, never
 *   an answer, never counted, never locked.
 * - The ANSWER is a sound, carried by a picture (stages 1–3),
 *   or the key-by-key blend itself (stage 4). A picture tap
 *   only hears its word and previews it; the ✓ submit is the
 *   choosing (the separate-submit model, reading-submit.js).
 *   The question is always the whole word — the rival picture
 *   (KITE for CAT) answers the single-sound question too, and
 *   only the whole word breaks the tie.
 * Stages ("the light grows"): 1 first, 2 last, 3 middle,
 * 4 the whole word blended, 5 naked. */
var traceToken = 0;

function startDecodeEncounter(entry) {
  var word = S.W.wordById(entry.id);
  S.setCur(window.ReadingSession.encounterState(entry.id, entry.stage, word, {
    pos: entry.stage === 4 ? 0 : S.targetPos(entry),
    seq: 0, decoding: true }));
  if (guide) guide.begin(S.cur(), entry.stage === 4);
  S.syncSubmit(); // the new encounter's preview is null: submit hidden
  S.show('encounter');
  /* No seat write here: the shared arrival controls render it. */
  S.hideCelebration();
  S.$('pic-zone').hidden = true;   // the picture is the reward
  S.$('pic-zone').classList.remove('wq-scaffold');
  S.$('word-equation').classList.remove('wq-eq-won');
  S.noteChant(''); // no chant exists before the answer
  S.$('pic-use').setAttribute('href', '#' + word.pic);
  S.$('captions').textContent = '';
  /* Decoding asks for the whole word: the word group sits
   * centred in the equation bar, asking and answered. */
  S.$('word-equation').classList.add('wq-eq-centred');
  renderDecodeSlots();
  buildDecodeKeyboard();
  S.syncMods();
  S.$('trio-zone').hidden = false;
  if (S.cur().stage === 4) {
    S.$('decode-zone').hidden = true;
  }
  drawTrace();
  /* The guide's first instruction lands with the encounter. */
  if (guide) guide.deal();
}

function decodeTargetPos() {
  /* Stage 4's lit letter is the GUIDE's current letter. */
  if (S.cur().stage === 4) return guide ? guide.pos() : S.cur().seq;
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
 * key is a choice — the word's keys are enlarged in place
 * and wear the same live white raised face as every other
 * key (Matt, 2026-12-31: they can't be grey, and they must
 * be raised — a tap on any key hears its sound). Their size
 * keeps them the prompt, never a choice; no key wears a
 * filled "current" treatment either — the pointing is
 * carried by the trace and the lit letter in the word.
 * Shift/Caps keep their real places, free
 * to press; case play changes only the labels, never a sound;
 * the ✓ keeps its Enter seat, hidden until a preview arms it. */
function buildDecodeKeyboard() {
  var kb = S.$('keyboard');
  ['caps-btn', 'shift-btn', 'wq-submit'].forEach(function (id) { kb.appendChild(S.$(id)); });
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
    if (r === 1) rowEl.appendChild(S.$('wq-submit'));
    kb.appendChild(rowEl);
  });
  // The board's rendered state is the encounter's (the
  // keyboard module derives it): a rebuild resurrects
  // nothing the encounter has settled.
  S.syncKeyboardState();
}

/* The stage-4 completion, one source for both entries:
 * the guide's handover and the plain path's last letter. */
function completeStage4() {
  S.speakBlend(S.cur().word);
  S.$('captions').textContent = S.W.blendText(S.cur().word);
  finishDecode();
}

/* A key tap in decoding: hear the letter's sound — the sound
 * it makes IN THIS WORD when it is one of the word's letters,
 * its default sound otherwise. Free, never counted, never
 * locked. Only in stage 4 does the tap also advance the
 * blend: the right key in order lights the next letter; a
 * key out of order just sounds, and the streak is no longer
 * clean. */
function onDecodeKey(letter) {
  var unit = null;
  S.cur().word.units.forEach(function (u) { if (u.g === letter && !unit) unit = u; });
  /* The guide claims its in-order tap (reading-guide.js);
   * every other tap is the plain sound below. */
  if (guide && guide.tapped(letter)) return;
  /* The key's sound, from the canonical letter clips — or
   * silence when the gate did not vouch for it. */
  S.speakSound(unit ? unit.sound : S.W.letterSound(letter));
  if (S.cur().stage !== 4 || S.cur().done || S.cur().seq >= S.cur().word.units.length) return;
  if (letter === S.cur().word.units[S.cur().seq].g) {
    S.cur().seq++;
    renderDecodeSlots();
    buildDecodeKeyboard();
    S.syncMods();
    if (S.cur().seq >= S.cur().word.units.length) completeStage4();
  } else {
    S.cur().clean = false;
  }
}

/* The arrow trace: a glowing dot draws little hop arrows across
 * the keyboard in spelling order (c→a→t), hand-drawn in the
 * inverse arrows' spirit — but as a SEMI-TRANSPARENT overlay,
 * so every key stays visible through it. Once drawn, the arrows
 * STAY for the rest of the encounter — through the answer and
 * the completion moment; the next encounter's draw replaces them.
 * Every hop carries its OWN arrowhead (Matt, 2026-12-29): a
 * single arrowhead at the very end left each hop's direction to
 * guesswork wherever the path doubles back on itself (c→a runs
 * left, a→t runs right again), so each hop is its own path
 * element and its arrowhead lands the moment that hop's draw
 * completes. The hops draw with staggered starts — the next hop
 * begins half a hop after the previous one started: sequential
 * enough that the order reads at a glance, never a dead wait.
 * Geometry never covers a letter (Matt, 2026-12-28): each key's
 * glyph is measured in its own span, and every hop runs from
 * the EDGE of one glyph's box to the EDGE of the next — the pen
 * lifts across each letter's ink (a moveto, not a stroke). The
 * dot is only the drawing cursor: it rides the head of the hop
 * currently drawing and is removed the moment the draw finishes,
 * so nothing sits on the last letter hiding it or its
 * arrowhead — each arrowhead ends a few px short of its glyph.
 * Geometry is measured from the real keys (never a guessed
 * grid); where measurement is impossible the trace is skipped
 * and the choices simply appear. The choices wait for the
 * trace; a keyboard tap finishes the draw early (the arrows
 * themselves remain). */
var traceArt = null; // { paths, dot, raf, done } of the live trace

/* The trace's pure geometry — the glyphs' edge anchors, the
 * bowed hop paths over them, the point at a drawn length —
 * lives in reading-trace-geometry.js (split at the size cap,
 * 2026-12-31, the reading-glyph-centre.js shape); the draw
 * below consumes it under the same local names. */
var traceAnchors = window.ReadingTraceGeometry.traceAnchors;
var tracePath = window.ReadingTraceGeometry.tracePath;
var tracePointAt = window.ReadingTraceGeometry.tracePointAt;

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
    // Edge anchors for every glyph, then the hops over them:
    // a bowed stroke from one glyph's edge to the next, with
    // a pen lift across each letter — ink is never stroked.
    // One path element PER HOP: each hop's own path carries
    // its ArrowRender head in the same stroke (see
    // tracePath), drawing in as that hop's dash completes.
    var anchors = traceAnchors(m.pts);
    var tp = tracePath(anchors.exits, anchors.entries);
    var hopEls = tp.hops.map(function (h) {
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('d', h.d);
      p.setAttribute('class', 'wq-trace-path');
      p.style.strokeDasharray = String(h.len + h.headLen);
      p.style.strokeDashoffset = String(h.len + h.headLen);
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
     * order reads unmistakably without a sequential wait. */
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
        hopEls[hi].style.strokeDashoffset =
          String((h.len + h.headLen) * (1 - e));
        /* The dot leads the earliest hop still drawing,
         * riding the shaft's own length (the head's share
         * of the dash draws in at the tip, past the dot's
         * ride — the dot parks on the tip for that beat). */
        if (dotPt == null && f < 1) {
          dotPt = tracePointAt(h, Math.min(h.len, (h.len + h.headLen) * e));
        }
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

/* The dot was only the drawing cursor: it comes off once
 * the stroke is fully drawn — nothing parked on a letter. */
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
 * rest of the encounter (the keyboard tap that hurries the
 * draw and the completion moment both use it). */
function finishTraceNow() {
  if (!traceArt) return;
  traceArt.done = true;
  if (traceArt.raf && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(traceArt.raf);
  }
  traceArt.paths.forEach(function (p) {
    p.style.strokeDashoffset = '0';
  });
  dropTraceDot();
  var svg = S.$('trace-svg');
  if (svg) svg.classList.add('wq-trace-hold');
}

function revealDecodeChoices() {
  if (!S.cur() || !S.cur().decoding || S.cur().stage === 4 || S.cur().done) return;
  var trio = S.W.decodeTrio(S.cur().word, S.cur().pos, Math.random,
    S.eligibleIds ? S.eligibleIds() : null);
  S.cur().trio = trio;
  var host = S.$('decode-choices');
  host.textContent = '';
  trio.items.forEach(function (item) {
    /* Shown is a debt: a visible picture is owed as a target. */
    if (item.role !== 'target' && S.noteShown) S.noteShown(item.id);
    var b = S.el('button', 'wq-chip');
    b.type = 'button';
    b.dataset.soundTap = '';
    b.dataset.word = item.id;
    b.dataset.role = item.role;
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'wq-chip-svg');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#' + item.pic);
    svg.appendChild(use);
    b.appendChild(svg);
    b.addEventListener('click', function () { onDecodePreview(b, item); });
    /* Every chip stands in its own cell over a shallow slot
     * — the seat of the selected-picture check (see
     * paintPreview). The slot is reserved in every state
     * (Count's per-chip slot is the precedent), so the mark
     * painting under the chosen one moves nothing. */
    var cell = S.el('div', 'wq-chip-cell');
    cell.appendChild(b);
    var slot = S.el('span', 'wq-chip-mark-slot');
    slot.setAttribute('aria-hidden', 'true');
    cell.appendChild(slot);
    host.appendChild(cell);
  });
  paintExcludedChips();
  paintPreview();
  S.$('decode-zone').hidden = false;
}

/* The standing preview's two paints, derived from the
 * encounter state alone — the ✓'s discipline (reading-
 * submit.js): the dashed outline on the previewed chip and
 * the flat check standing in that chip's slot. One
 * derivation, run at every render of the choice row, so the
 * two paints can never disagree, and a state change from
 * any door — a tap, the submit's consumption, a fresh deal
 * — repaints both together.
 * The check is a STATUS mark (Matt, 2026-12-31): the
 * registry check's flat twin, in the board's neutral
 * control line — the dashed outline's own colour, claiming
 * only "standing, not yet real". Never the confirm green:
 * green's claims are "press me to go" (the armed ✓'s ring
 * and glow) and "that was right" (the correct ring), and a
 * preview has earned neither. No plate, no border, no
 * shadow, no animation — the pulse is the armed button's
 * invitation, and this mark invites nothing. It is pure
 * paint: aria-hidden, pointer-events none, never a control;
 * the chip remains the only thing a tap can land on. The
 * LIVE mark can never land on a spent picture (a spent
 * picture can never hold a preview), and hearing a spent
 * word — which sets no preview — never moves it.
 * The SETTLED mark (Matt's check-stays principle,
 * 2027-01-01): a submitted pick KEEPS its check. The
 * submit no longer consumes it — the derivation paints
 * the same mark in its softened, greyed form under every
 * chip the ledger has spent, and under the target once
 * the encounter is done, so the pick that was made stays
 * marked through the settled state in both outcomes —
 * the spent choice that still speaks on a re-tap is
 * still wearing its mark. The settled form is a dress,
 * not a second signal: quieter, never the live statement
 * and never the correct ring. */
function paintPreview() {
  var c = S.cur();
  var id = c && !c.done && c.preview ? c.preview.id : null;
  S.$('decode-choices').querySelectorAll('.wq-chip').forEach(function (chip) {
    var chosen = chip.dataset.word === id;
    chip.classList.toggle('wq-chip-preview', chosen);
    var slot = chip.parentElement ?
      chip.parentElement.querySelector('.wq-chip-mark-slot') : null;
    if (!slot) return;
    var settled = !chosen && !!c &&
      (S.ledger().excluded(chip.dataset.word) ||
        (c.done && chip.dataset.role === 'target'));
    var want = chosen ? 'live' : (settled ? 'settled' : null);
    var mark = slot.querySelector('.wq-chip-mark');
    var has = mark ?
      (mark.classList.contains('wq-chip-mark-settled') ? 'settled' : 'live') : null;
    if (want === has) return;
    slot.textContent = '';
    if (want) slot.appendChild(decodeMark(want === 'settled'));
  });
}

/* The flat check itself: the registry check's silhouette as
 * an SVG use of its flat twin (#lt-controls-check-flat — a
 * plain currentColor path in the controls sprite, the way
 * the registry's cross already works), never the ✓ button's
 * teal-dressed version and never a text glyph (the
 * Android/SVG rule). Same shape, deliberately plainer dress:
 * the shape carries "the check belongs to the chosen one";
 * the flatness carries "status, not a button". */
function decodeMark(settled) {
  var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class',
    settled ? 'wq-chip-mark wq-chip-mark-settled' : 'wq-chip-mark');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#lt-controls-check-flat');
  svg.appendChild(use);
  return svg;
}

/* A picture's tap (Matt, 2026-12-30 — the separate-submit
 * model): the tap only HEARS. The picture's word sounds (its
 * whole-word clip, or silence) and the picture stands as the
 * preview — the dashed outline, the not-yet-real language —
 * while the ✓ arms below. Nothing is recorded; tapping another
 * picture swaps the preview, re-tapping this one hears it
 * again. The submit is the answer. A SPENT picture (a wrong
 * submit spent it, the ledger) hears the same way and that is
 * all — and at the completion every picture is spent the same
 * way: its word sounds, nothing previews, nothing submits. */
function onDecodePreview(btn, item) {
  if (btn.disabled) return;
  if (S.cur().done || S.ledger().excluded(item.id)) { S.speakWord(item.id); return; }
  if (S.noteInterest) S.noteInterest(item.id); /* a tap is interest, not an attempt */
  S.speakWord(item.id);
  S.cur().preview = { id: item.id };
  paintPreview();
  S.syncSubmit();
}

/* The preview's removal: state and paints clear together. */
function clearDecodePreview() {
  if (S.cur()) S.cur().preview = null;
  paintPreview();
}

/* The spent face, from the ledger at every render: a
 * wrong-submitted picture wears the locked face, never disabled.
 * The mark derivation re-runs here too (pin 10's rule: every
 * render of the choice row) — the submit door records the
 * wrong before it calls this, so the pick's settled check
 * lands in the submit's own frame, never a frame later. */
function paintExcludedChips() {
  S.$('decode-choices').querySelectorAll('.wq-chip').forEach(function (chip) {
    chip.classList.toggle('wq-chip-locked', S.ledger().excluded(chip.dataset.word));
  });
  paintPreview();
}

/* The reward, in place: the picture and the correct
 * answer's response arrive — the things the encounter
 * withheld — and the shared party celebrates on this same
 * screen. The order (Matt, 2026-12-29): the praise, then
 * the target word's sequence (whole / the sound repeated /
 * whole, from its verified clips), and only when the
 * sequence ends does the party present, so the jingle
 * follows it, never under it. The correct pick is obvious
 * in the very frame it lands: the chosen picture takes the
 * app's correct language (Pattern's green ring) and lifts
 * into its hero place, the others recede, the reward
 * picture fades in above, the word pops at its lit letter. */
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
 * repeats the anchor sound, the anchor letter pops in sync
 * — driven by the sequence's own step events (the voices
 * module reports every clip as it starts), never by a
 * timer of this module's. Only the sound repeats pulse. */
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
  if (guide) guide.finish(); // the guide retires with the completion
  finishTraceNow(); // the arrows stay up through the party
  S.$('pic-zone').hidden = false;
  markCorrectPick(); // the submit is obvious in its own frame
  paintPreview(); // the pick's check settles, softened, in the same frame
  // The reward sequence is data, spoken by playCorrectFor.
  S.noteChant(S.W.chantDisplay(S.cur().word, S.cur().pos));
  var firstSubmit = S.cur().clean;
  var events = S.recordCompletion(S.cur().id, { firstSubmit: firstSubmit, naked: false });
  S.playCorrectFor(S.cur().word, S.cur().pos, function (interrupted) {
    S.showParty(S.cur().word, firstSubmit, events, false, interrupted);
  }, pulseAnchorOnStep);
}

  window.ReadingDecode = { start: start, drawTrace: drawTrace,
    clearTrace: clearTrace,
    replayGuide: function (done) {
      if (guide) guide.replay(done); else if (done) done();
    },
    submit: function () { if (submitter) submitter.submit(); } };
})();
