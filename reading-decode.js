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
       * finishes it at once — the prompt never holds her hostage. */
      S.$('keyboard').addEventListener('pointerdown', function () {
        if (!S || S.mode !== 'decoding' || !S.cur() || !S.cur().decoding) return;
        if (S.cur().stage === 4) return;
        if (S.$('decode-zone').hidden) { traceToken++; clearTrace(); revealDecodeChoices(); }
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
 *   keys are highlighted in their true places, the stage's
 *   letter is lit, and a glowing dot draws the spelling path
 *   across the keys (see drawTrace). Tapping any key plays
 *   that letter's SOUND — free exploration, never an answer,
 *   never counted, never locked.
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
    seq: 0, clean: true, wrong: {}, decoding: true });
  S.show('encounter');
  S.$('chant-replay').hidden = true; // no chant exists to replay yet
  S.hideCelebration();
  S.$('pic-zone').hidden = true;   // the picture is the reward
  S.$('chant-line').textContent = '';
  S.$('chant-line').hidden = true;
  S.$('route-step').hidden = true; // no chant exists before the answer
  S.$('pic-use').setAttribute('href', '#' + word.pic);
  S.$('captions').textContent = '';
  renderDecodeSlots();
  buildDecodeKeyboard();
  S.syncMods();
  S.$('trio-zone').hidden = false;
  if (S.cur().stage === 4) {
    S.$('decode-zone').hidden = true;
  }
  drawTrace();
  S.renderGrownup();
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
    var slot = S.el('span',
      (i === lit && !(S.cur().stage === 4 && S.cur().seq >= S.cur().word.units.length)
        ? 'wq-lit' : '') + (done ? ' wq-done' : ''));
    slot.textContent = u.g;
    host.appendChild(slot);
  });
}

/* The decoding keyboard: the same one QWERTY surface, but no
 * key is blown up and no key is a choice — the word's keys are
 * highlighted where they live and the stage's key is lit.
 * Shift/Caps keep their real places, free to press; case
 * play changes only how the labels look, never a sound. */
function buildDecodeKeyboard() {
  var kb = S.$('keyboard');
  kb.appendChild(S.$('caps-btn'));
  kb.appendChild(S.$('shift-btn'));
  kb.querySelectorAll('.wq-krow').forEach(function (r) { r.remove(); });
  var wordLetters = S.cur().word.units.map(function (u) { return u.g; });
  var litLetter = S.cur().stage === 4
    ? (S.cur().seq < S.cur().word.units.length ? S.cur().word.units[S.cur().seq].g : null)
    : S.cur().word.units[decodeTargetPos()].g;
  S.W.ROWS.forEach(function (rowStr, r) {
    var rowEl = S.el('div', 'wq-krow');
    rowEl.dataset.row = rowStr;
    if (r === 1) rowEl.appendChild(S.$('caps-btn'));
    if (r === 2) rowEl.appendChild(S.$('shift-btn'));
    rowStr.split('').forEach(function (g, col) {
      var cls = 'wq-key-small';
      if (wordLetters.indexOf(g) >= 0) cls += ' wq-key-word';
      if (g === litLetter) cls += ' wq-key-lit';
      var b = S.el('button', cls, S.displayCase(g));
      b.type = 'button';
      b.dataset.letter = g;
      b.dataset.row = rowStr;
      b.dataset.col = String(col);
      b.addEventListener('click', function () { onDecodeKey(g); });
      rowEl.appendChild(b);
    });
    kb.appendChild(rowEl);
  });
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
  S.speak(unit ? unit.sound : S.W.letterSound(letter), null);
  if (S.cur().stage !== 4 || S.cur().seq >= S.cur().word.units.length) return;
  if (letter === S.cur().word.units[S.cur().seq].g) {
    S.cur().seq++;
    renderDecodeSlots();
    buildDecodeKeyboard();
    S.syncMods();
    if (S.cur().seq >= S.cur().word.units.length) {
      // The blend: her taps, joined — then the whole word.
      S.speak(S.W.blendSpoken(S.cur().word), null);
      S.$('captions').textContent = S.W.blendText(S.cur().word);
      finishDecode();
    }
  } else {
    S.cur().clean = false;
  }
}

/* The arrow trace: a glowing dot draws little hop arrows
 * across the keyboard in spelling order (c→a→t), chaining
 * into one path, hand-drawn in the inverse arrows' spirit —
 * but as a SEMI-TRANSPARENT overlay, so every key stays
 * visible and readable through it. The finished trace holds
 * briefly, then fades away entirely; the key highlights stay
 * until she answers. Geometry is measured from the real keys
 * (the inverse-arrow rule: anchor to the live layout, never
 * to a guessed grid). Where measurement is impossible the
 * trace is skipped and the choices simply appear. The
 * choices wait for the trace; a tap on the keyboard finishes
 * it early. */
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
      pts.push({ x: r.left - kr.left + r.width / 2,
        y: r.top - kr.top + r.height / 2 });
    }
    return { w: kr.width, h: kr.height, pts: pts };
  }
  function go() {
    if (token !== traceToken || !S.cur() || !S.cur().decoding) return;
    var m = measured();
    if (!m) { revealDecodeChoices(); return; }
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
    // One smooth path through the hop landings, bowed at the
    // midpoints like a hand-drawn stroke.
    var d = 'M ' + m.pts[0].x + ' ' + m.pts[0].y;
    for (var i = 1; i < m.pts.length; i++) {
      var p = m.pts[i], q = m.pts[i - 1];
      var mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2 - 14;
      d += ' Q ' + mx + ' ' + my + ' ' + p.x + ' ' + p.y;
    }
    var path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', 'wq-trace-path');
    path.setAttribute('marker-end', 'url(#wq-arrowhead)');
    svg.appendChild(path);
    var dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('r', '7');
    dot.setAttribute('class', 'wq-trace-dot');
    dot.setAttribute('cx', m.pts[0].x); dot.setAttribute('cy', m.pts[0].y);
    svg.appendChild(dot);
    zone.appendChild(svg);
    var len = 600;
    try { len = path.getTotalLength(); } catch (e) { /* keep default */ }
    path.style.strokeDasharray = String(len);
    path.style.strokeDashoffset = String(len);
    var per = 420; // ms per hop, at production durations
    var drawMs = per * (m.pts.length - 1);
    requestAnimationFrame(function () {
      if (token !== traceToken) return;
      path.style.transition = 'stroke-dashoffset ' + drawMs + 'ms ease-in-out';
      path.style.strokeDashoffset = '0';
      dot.style.transition = 'cx ' + drawMs + 'ms ease-in-out, cy ' +
        drawMs + 'ms ease-in-out';
      var last = m.pts[m.pts.length - 1];
      dot.setAttribute('cx', last.x); dot.setAttribute('cy', last.y);
    });
    schedule(svg, drawMs, token);
  }
  function schedule(svg, drawMs, token) {
    setTimeout(function () {
      if (token !== traceToken) return;
      revealDecodeChoices();
      svg.classList.add('wq-trace-hold');
    }, drawMs + 60);
    setTimeout(function () {
      if (token !== traceToken) return;
      svg.classList.add('wq-trace-fade');
      setTimeout(function () { if (svg.parentNode) svg.remove(); }, 700);
    }, drawMs + 1100);
  }
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go);
  else go();
}

function clearTrace() {
  var old = S.$('trace-svg');
  if (old) old.remove();
}


function revealDecodeChoices() {
  if (!S.cur() || !S.cur().decoding || S.cur().stage === 4) return;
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
  if (btn.disabled) return;
  if (item.role === 'target') { finishDecode(); return; }
  S.cur().clean = false;
  btn.disabled = true;
  btn.classList.add('locked');
  if (item.role === 'rival') {
    // The rival is honoured, not wrong: its sound is TRUE.
    // It gets its celebration and its line, then locks —
    // tapping it again gets nothing, and the target word is
    // the clear winner.
    btn.classList.add('rival-party');
    S.$('captions').textContent = item.line;
    S.speak(item.line, null);
  } else {
    var line = S.W.soundLine(item.letter, item.sound, item.word.toUpperCase());
    S.$('captions').textContent = line;
    S.speak(line, null);
  }
}

/* The reward, in place: the picture and the chant arrive —
 * the two things the encounter withheld — and the shared
 * party celebrates on this same screen. */
function finishDecode() {
  traceToken++; clearTrace();
  S.$('pic-zone').hidden = false;
  S.$('chant-line').textContent = S.W.chantDisplay(S.cur().word, S.cur().pos);
  var firstTap = S.cur().clean;
  var events = S.rotation.record(S.cur().id, { firstTap: firstTap, naked: false });
  S.stats.encounters++;
  if (firstTap) S.stats.firstTaps++;
  S.showParty(S.cur().word, firstTap, events, false);
}

  window.ReadingDecode = { start: start, drawTrace: drawTrace,
    clearTrace: clearTrace };
})();
