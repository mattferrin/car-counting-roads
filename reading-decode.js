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
  /* The stage-4 pair pulse's seat (Matt, 2027-01-01): the
   * unit index whose letter + key are mid-pulse from the
   * guide's tap. The guide sets it in the tap's own frame,
   * BEFORE the renders below run, so the freshly rendered
   * slot and key are born wearing the pulse — the reaction
   * is the tap itself, never a beat after it. The next
   * issue/finish/begin clears it. -1 = no pulse standing. */
  var pairPulsePos = -1;
  var pairPulseAt = 0;
  /* The final letter's HOLD (Matt's device, 2027-01-01):
   * C and A keep their pair emphasis for their whole step
   * — the pop runs its full course during the letter's
   * sound, and no render interrupts it — but the final
   * letter's emphasis was torn down by the completion's
   * first render: its pop cut short, its ring gone with
   * the lit state, at the sequence's climax. When the
   * guide retires, the standing pulse converts to this
   * hold: the pulse keeps its seat while it is still
   * inside its own duration (the renders below test the
   * timestamp, so the completion's opening render lets
   * the pop finish instead of cutting it, and no later
   * render can restart it), and the final letter and its
   * key keep the pair ring through the completion's
   * opening, until the party takes the stage or the next
   * encounter begins. */
  var pairHoldPos = -1;
  function pairPulseLive() {
    return pairPulsePos >= 0 && Date.now() - pairPulseAt < 500;
  }
  function ensureGuide() {
    if (guide || !window.ReadingGuide) return;
    guide = window.ReadingGuide.create({
      $: function (id) { return S.$(id); }, cur: function () { return S.cur(); },
      displayCase: function (g) { return S.displayCase(g); },
      renderSlots: renderDecodeSlots, rebuildBoard: function () { buildDecodeKeyboard(); S.syncMods(); },
      pulsePair: function (pos) { pairPulsePos = pos; pairPulseAt = Date.now(); },
      clearPairPulse: function () { pairPulsePos = -1; pairHoldPos = -1; },
      retirePair: function () { pairHoldPos = pairPulsePos; },
      speakInstruction: function (l, v, d) { S.speakInstruction(l, v, d); }, speakGuidedTap: function (s, t, p, d) { S.speakGuidedTap(s, t, p, d); }, speakReplay: function (l, s, v, d) { S.speakReplay(l, s, v, d); }, complete: function () { completeStage4(); },
      renderSeats: function () { if (S.renderSeats) S.renderSeats(); }
    });
  }

  /* The spelling-path trace (reading-trace.js, split at
   * the size cap in the guide's shape): this module owns
   * the encounter; the factory owns the draw. */
  var trace = null;
  function ensureTrace() {
    if (trace || !window.ReadingTrace) return;
    trace = window.ReadingTrace.create({
      $: function (id) { return S.$(id); },
      cur: function () { return S.cur(); },
      takeSkipTrace: function () { return S.takeSkipTrace(); },
      revealChoices: function () { revealDecodeChoices(); }
    });
  }

  function start(shared, entry) {
    S = shared;
    ensureSubmitter();
    ensureGuide();
    ensureTrace();
    if (!listenerBound) {
      listenerBound = true;
      /* A keyboard tap while the trace is still drawing
       * finishes it at once — the prompt never holds her
       * hostage. The arrows stay up; only the draw hurries. */
      S.$('keyboard').addEventListener('pointerdown', function () {
        if (!S || S.mode !== 'decoding' || !S.cur() || !S.cur().decoding) return;
        if (S.cur().stage === 4 || S.cur().done) return;
        if (S.$('decode-zone').hidden) { if (trace) { trace.bump(); trace.finishNow(); } revealDecodeChoices(); }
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
 *   draws the spelling path across the keys (reading-trace.js);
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
  if (trace) trace.draw();
  /* The guide's first instruction lands with the encounter. */
  if (guide) guide.deal();
}

function decodeTargetPos() {
  /* Stage 4's lit letter is the GUIDE's current letter. */
  if (S.cur().stage === 4) return guide ? guide.pos() : S.cur().seq;
  return S.targetPos({ id: S.cur().id, stage: S.cur().stage });
}

/* Whether a slot stands lit: the guide's target — with
 * one correction (Matt, 2027-01-02): the seq>=length
 * clause drops the final letter's plate in its own tap
 * frame, while C and A keep theirs after their taps, so
 * T reacted plainer from the first frame. While a
 * letter's pulse stands it is lit, and the hold's slot
 * stays lit through the completion's opening. */
function decodeSlotLit(i, lit) {
  var base = i === lit &&
    !(S.cur().stage === 4 && S.cur().seq >= S.cur().word.units.length);
  if (base) return true;
  return S.cur().stage === 4 && (i === pairPulsePos ||
    (S.cur().done && i === pairHoldPos));}

function renderDecodeSlots() {
  var host = S.$('word-equation');
  host.textContent = '';
  var lit = decodeTargetPos();
  S.cur().word.units.forEach(function (u, i) {
    var done = S.cur().stage === 4 && i < S.cur().seq;
    var isLit = decodeSlotLit(i, lit);
    var slot = S.el('span',
      (isLit ? 'wq-lit' : '') + (done ? ' wq-done' : '') +
      /* Stage 4's pair treatment (Matt, 2027-01-01): the lit
       * letter wears the pair ring its key wears, so the two
       * read as one live pair; a just-tapped letter wears
       * the pulse in the tap's own frame. */
      ((isLit || (S.cur().done && i === pairHoldPos)) &&
        S.cur().stage === 4 ? ' wq-pair' : '') +
      (S.cur().stage === 4 && i === pairPulsePos && pairPulseLive()
        ? ' wq-pair-pulse' : ''));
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
 * ONE exception, stage 4 only (Matt, 2027-01-01): on the
 * guide's steps the current letter's key wears the pair
 * ring (wq-key-pair, an outline-and-glow treatment, never
 * a fill — the face stays the live white), because the
 * guided lesson IS the key↔letter association and a
 * fast-tapping child needs the pair to read as one thing.
 * Stages 1–3 keep the rule above: their taps are free
 * exploration (any key sounds), so a "current" key would
 * contradict the stage's own model.
 * Shift/Caps keep their real places, free
 * to press; case play changes only the labels, never a sound;
 * the ✓ keeps its Enter seat, hidden until a preview arms it. */
/* The pair's two letters for this board (extracted from
 * buildDecodeKeyboard, 2027-01-02, at the size cap): the
 * guide's current letter (the ring) and the just-tapped
 * letter (the pop) while the guide leads; at the
 * completion, the hold's letter keeps the ring — and,
 * while the pulse is still inside its own duration, its
 * pop, so both ends finish the pulse together. Other
 * stages pair nothing. */
function decodePairLetters() {
  var pairLetter = null, pulseLetter = null;
  if (S.cur().stage === 4 && !S.cur().done) {
    if (S.cur().seq < S.cur().word.units.length) {
      pairLetter = S.cur().word.units[decodeTargetPos()].g;
    }
    if (pairPulsePos >= 0 && S.cur().word.units[pairPulsePos]) {
      pulseLetter = S.cur().word.units[pairPulsePos].g;
    }
  } else if (S.cur().stage === 4 && pairHoldPos >= 0 &&
      S.cur().word.units[pairHoldPos]) {
    pairLetter = S.cur().word.units[pairHoldPos].g;
    if (pairPulseLive()) pulseLetter = pairLetter;
  }
  return { pairLetter: pairLetter, pulseLetter: pulseLetter };
}

/* One decoding key: a word letter wears the word face,
 * the pair's letter the ring, the pulsed letter the pop.
 * The letter rides in its own span so the trace can
 * measure the glyph's real box and anchor to its edges. */
function decodeKeyButton(g, rowStr, col, wordLetters, pairLetter, pulseLetter) {
  var cls = 'wq-key-small';
  if (wordLetters.indexOf(g) >= 0) cls += ' wq-key-word';
  if (g === pairLetter) cls += ' wq-key-pair';
  if (g === pulseLetter) cls += ' wq-pair-pulse';
  var b = S.el('button', cls);
  b.type = 'button';
  b.appendChild(S.el('span', 'wq-key-glyph', S.displayCase(g)));
  b.dataset.letter = g;
  b.dataset.row = rowStr;
  b.dataset.col = String(col);
  b.addEventListener('click', function () { onDecodeKey(g); });
  return b;
}

function buildDecodeKeyboard() {
  var kb = S.$('keyboard');
  ['caps-btn', 'shift-btn', 'wq-submit'].forEach(function (id) { kb.appendChild(S.$(id)); });
  kb.querySelectorAll('.wq-krow').forEach(function (r) { r.remove(); });
  var wordLetters = S.cur().word.units.map(function (u) { return u.g; });
  /* Stage 4's live pair (Matt, 2027-01-01): the guide's
   * current letter's key wears the pair ring, agreeing
   * with the lit letter in the word (decodeTargetPos is
   * the guide's letter at this stage) — the same match
   * the tap path itself uses, so the pair can never point
   * at a key a tap would not claim. The pulsed key is the
   * just-tapped unit's, in the tap's own frame. Other
   * stages mark nothing: their pointing stays the trace
   * and the lit letter alone (the audit in the header). */
  var pair = decodePairLetters();
  S.W.ROWS.forEach(function (rowStr, r) {
    var rowEl = S.el('div', 'wq-krow');
    rowEl.dataset.row = rowStr;
    if (r === 1) rowEl.appendChild(S.$('caps-btn'));
    if (r === 2) rowEl.appendChild(S.$('shift-btn'));
    rowStr.split('').forEach(function (g, col) {
      rowEl.appendChild(decodeKeyButton(g, rowStr, col,
        wordLetters, pair.pairLetter, pair.pulseLetter));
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
 * the guide's handover and the plain path's last letter.
 * It begins only after the final letter's pulse has run
 * its full course (Matt's device, 2027-01-02): C and A
 * react with the pop running uninterrupted on the tap
 * frame's own elements, no render touching them
 * mid-pulse — the final letter gets the same reaction,
 * so while its pulse is inside its window the completion
 * waits out the remainder, blend included, unrepainted.
 * The hold alone swapped the living pulse for a static
 * ring at the completion's first render. */
var completionDeferred = false;
function completeStage4() {
  if (pairPulseLive() && !completionDeferred) {
    completionDeferred = true;
    var enc = S.cur();
    setTimeout(function () {
      completionDeferred = false;
      if (S.cur() !== enc || !enc || enc.done) return;
      completeStage4();
    }, 500 - (Date.now() - pairPulseAt));
    return;
  }
  S.speakBlend(S.cur().word);
  /* The blend is SPOKEN, never written (Matt, 2027-01-02):
   * its phonetic transcription painted in the caption bar
   * as stray text under the keyboard; the word itself
   * stands revealed in the equation, in its seat. */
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
  /* The completion's opening frame is the decode module's
   * own render: repaint the slots and the board so the
   * final letter's hold (and its pulse's remainder) stand
   * in it — before this, the first completion render was
   * what tore the final letter's emphasis down. */
  renderDecodeSlots();
  buildDecodeKeyboard();
  if (trace) trace.finishNow(); // the arrows stay up through the party
  S.$('pic-zone').hidden = false;
  markCorrectPick(); // the submit is obvious in its own frame
  paintPreview(); // the pick's check settles, softened, in the same frame
  // The reward sequence is data, spoken by playCorrectFor.
  S.noteChant(S.W.chantDisplay(S.cur().word, S.cur().pos));
  var firstSubmit = S.cur().clean;
  var events = S.recordCompletion(S.cur().id, { firstSubmit: firstSubmit, naked: false });
  S.playCorrectFor(S.cur().word, S.cur().pos, function (interrupted) {
    /* The party takes the stage: the final letter's pair
     * hold retires with the completion's opening. */
    if (pairHoldPos >= 0) {
      pairHoldPos = -1;
      renderDecodeSlots();
      buildDecodeKeyboard();
    }
    S.showParty(S.cur().word, firstSubmit, events, false, interrupted);
  }, pulseAnchorOnStep);
}

  window.ReadingDecode = { start: start,
    drawTrace: function () { if (trace) trace.draw(); },
    clearTrace: function () { if (trace) trace.clear(); },
    replayGuide: function (done) {
      if (guide) guide.replay(done); else if (done) done();
    },
    submit: function () { if (submitter) submitter.submit(); } };
})();
