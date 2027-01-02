/* Count Solve — DECODING encounters (Number → the world's
 * objects), the exact inverse of the encoding encounter in
 * count-quest.js.
 * The two operations share one page, one rotation and one
 * streak engine: the controller (count-quest.js) owns the
 * shared machinery and hands this module a context object (S)
 * at the start of every decode encounter; everything that is
 * decoding's own lives here. Loaded before the controller.
 *
 * - The numeral is GIVEN, standing alone in the equation bar
 *   — no quantity and no counted chant before the answer;
 *   both arrive only as the reward. At stages 1–2 the
 *   numeral's NAME is spoken once (she may not read digits
 *   yet, and the name is the question, not the answer); from
 *   stage 3 she reads the numeral herself.
 * - The ANSWER is a quantity, carried by a group of the
 *   world's objects (cars, or mermaids under that theme):
 *   three groups — the target, its true rival (a real number
 *   she plausibly means: off by one, a digit swap, off by a
 *   ten), and one other. The groups sit in counting order at
 *   stages 1–2 and scattered from stage 3, the same stage
 *   ladder encoding climbs.
 * - THE MODEL is the separate-submit one (Matt, 2026-12-30,
 *   Word Solve's PR #312 model, adopted for numbers): a tap
 *   on a chip only HEARS and PREVIEWS — the picked quantity
 *   COUNTS ITSELF ALOUD, one, two, three, each of its
 *   objects lighting in turn, and the chip stands ringed
 *   as the preview; tapping another chip moves the preview.
 *   It never speaks its bare number name: the prompt
 *   already says the name ("Tap" + "three"), so a
 *   chip answering "three" would let her match echo to
 *   echo and never count at all (Matt, 2026-12-30, the
 *   answer-giveaway ruling: a tap may speak a label, never
 *   the unknown — and a group's count is not a label, it
 *   exists only by counting; the count is the scaffold,
 *   and she still has to track it and compare it against
 *   the given). Nothing is scored, nothing locks, no choice
 *   retires, and the target tap completes nothing. The ✓
 *   under the PREVIEWED choice is the answer (it moves
 *   with the preview — the co-location rule): it exists
 *   only while a preview stands (hidden, never disabled),
 *   armed green like encoding's check. Only a submit can be right or
 *   wrong, and scoring keys off the first submit: a wrong
 *   submit — the rival included — earns the picked
 *   quantity counted aloud and nothing else (Matt's near-miss
 *   correction, 2026-12-29: no "Almost!", no fact, no chant
 *   of its own, no lock — a quantity either is the count
 *   or it isn't), and only the first-try credit is spent.
 *   The submitted chip is then SPENT for the exercise
 *   (the universal submit rule, Matt, 2026-12-30 — the
 *   ledger, solve-submit-ledger.js): the preview clears
 *   off it, it stands muted, and it can never be
 *   previewed or submitted again in this exercise; the
 *   other chips stay live. (Before this rule the preview
 *   stood and the same chip could be submitted forever.)
 *   In BOTH outcomes the pick keeps its check, settled:
 *   the spent chip wears the flat check in its slot in
 *   its softened form, and the target keeps it through
 *   the party once the encounter is done (Matt's
 *   check-stays principle, 2027-01-01 — paintSettledMarks
 *   below derives both from the encounter state).
 *   Its HEARING is not revoked (Matt's correction,
 *   2026-12-30: submitting is once; hearing is never
 *   revoked by a submit) — and hearing never ends: a
 *   tap on the spent chip counts its quantity aloud
 *   on EVERY tap, and previews nothing. (The
 *   ledger's hear-once book briefly rationed this to
 *   one hearing; with this surface converted it had
 *   no consumers left and is retired.)
 */
(function () {
  'use strict';
  var S = null; // the controller's shared context, set by start()
  var submitBound = false; // the static check binds once; S is read live

  function start(shared, entry) {
    S = shared;
    if (!submitBound) {
      submitBound = true;
      S.$('cq-submit').addEventListener('click', onDecodeSubmit);
      /* The question bar's own Hear again seat (the shared
       * arrival-controls pattern's lower seat for this
       * operation, homed inside the bar under the numeral,
       * Matt, 2026-12-31): the arrival intercepts its press
       * while it owns the seats; after that, the press
       * repeats the spoken prompt — the scaffolded stages'
       * question — and nothing else. */
      S.$('decode-replay').addEventListener('click', function () {
        if (S.arrivalPress && S.arrivalPress()) return;
        var cur = S.cur();
        if (!cur || cur.done || cur.stage > 2 || S.resultLocked()) return;
        S.speakPromptName(cur.value);
      });
    }
    startDecodeEncounter(entry);
  }

  /* The ✓ submit: it stands in the PREVIEWED chip's own
   * submit slot, directly underneath that chip, and moves
   * with the preview (the co-location rule for
   * non-keyboard choice rows, Matt, 2026-12-30) — derived
   * from the encounter state at every sync, so no caller
   * can strand it shown, hidden, or under the wrong chip
   * (reading-submit.js's rule for Word Solve's button, the
   * same mechanism). While no preview stands on an
   * unfinished encounter, the button parks in its hidden
   * home (hide, don't disable). */
  function syncSubmit() {
    var cur = S.cur();
    var btn = S.$('cq-submit');
    var slot = (cur && !cur.done && cur.preview && cur.previewEl)
      ? cur.previewEl.parentNode.querySelector('.cq-submit-slot') : null;
    if (slot) {
      slot.appendChild(btn);
      S.$('cq-submit-home').hidden = true;
    } else {
      S.$('cq-submit-home').appendChild(btn);
      S.$('cq-submit-home').hidden = true;
    }
    paintSettledMarks();
  }

  /* The settled mark (Matt's check-stays principle,
   * 2027-01-01, applied to Count 2027-01-02 — Word
   * Solve's paintPreview is the pattern): a submitted
   * pick KEEPS its check. The ✓ button is this surface's
   * live mark — it stands in the previewed chip's slot
   * while the choice is standing — and when a submit
   * settles the pick, the button goes home but the check
   * does not vanish with it: the same check, in its flat
   * form, stands on in the picked chip's slot, softened
   * — under every chip the ledger has spent, and under
   * the target once the encounter is done — so the pick
   * that was made stays marked through the settled state
   * and the party, in both outcomes. It is pure paint:
   * aria-hidden, pointer-events none, never a control —
   * rendered as chosen, not clickable. One derivation,
   * run at every syncSubmit, so the marks are derived
   * from the same state that seats the ✓ and can never
   * disagree with it. A spent chip can never preview
   * again and a done encounter holds no preview, so a
   * settled mark and the live ✓ never share a slot. */
  function paintSettledMarks() {
    var cur = S.cur();
    if (!cur) return;
    var chips = S.$('decode-choices').querySelectorAll('.cq-chip');
    Array.prototype.forEach.call(chips, function (chip) {
      var slot = chip.parentNode ?
        chip.parentNode.querySelector('.cq-submit-slot') : null;
      if (!slot) return;
      var settled = S.ledger().excluded(Number(chip.dataset.value)) ||
        (cur.done && chip.dataset.role === 'target');
      var mark = slot.querySelector('.cq-chip-mark');
      if (settled && !mark) slot.appendChild(settledMarkEl());
      if (!settled && mark) slot.removeChild(mark);
    });
  }

  /* The flat check itself: the registry check's
   * silhouette as an SVG use of its flat twin
   * (#lt-controls-check-flat — Word's settled mark uses
   * the same glyph), never the ✓ button's dressed
   * version and never a text glyph. Same shape,
   * deliberately plainer dress: the shape carries "the
   * check belongs to the chosen one"; the flatness and
   * the softening carry "status, not a button". */
  function settledMarkEl() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'cq-chip-mark cq-chip-mark-settled');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#lt-controls-check-flat');
    svg.appendChild(use);
    return svg;
  }

  function startDecodeEncounter(entry) {
    var value = Number(entry.id);
    S.setCur({ id: entry.id, value: value, stage: entry.stage,
      clean: true, decoding: true, complete: false, done: false,
      preview: null, previewEl: null });
    S.show('encounter');
    S.hideCelebration();
    /* The top seat is the arrival controls' to render
     * (solve-framing.js) — no direct seat write here; the
     * render show() just ran already stands it correctly
     * for the phase (Start at arrival, gone after). */
    S.$('digit-zone').hidden = true;
    S.$('quantity-zone').hidden = true;
    S.$('question-box').hidden = true; // encoding's box; decoding's question is the numeral
    S.noteChant(''); // no chant exists before the answer
    /* The numeral is one group, not a left-reading problem:
     * it sits centred in the bar, asking and answered alike.
     * Its question line stands directly over it in the bar —
     * "Tap", the one word (Matt, 2026-12-31): the number
     * under it is the instruction — the parallel of
     * encoding's boxed "How many?": prompt line and
     * question content in one visual region, the content
     * where this operation keeps it. */
    S.$('eq-prompt').hidden = false;
    var host = S.$('count-equation');
    host.classList.add('cq-eq-centred');
    host.textContent = '';
    host.appendChild(S.el('span', null, String(value)));
    host.setAttribute('aria-label', 'Tap: ' + value);
    buildDecodeChoices();
    /* The spoken name, at the scaffolded stages only: the
     * question said aloud, never counted out. On the arrival
     * turn it is deferred: the arrival module runs it behind
     * the opening song, through the shared framing gate. A
     * completion-seeded arrival (the ribbon link) skips it:
     * the exercise completes at boot, and a question spoken
     * over a finished exercise would be noise. */
    if (entry.stage <= 2 && !S.questionDeferred() &&
        !(S.skipPrompt && S.skipPrompt())) S.speakPromptName(value);
  }

  function buildDecodeChoices() {
    var cur = S.cur();
    var trio = S.Bank.trioFor(cur.value, S.span(), Math.random);
    cur.trio = trio;
    /* Presentation order is a draw, never the build order. */
    var items = trio.slice();
    for (var i = items.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = items[i]; items[i] = items[j]; items[j] = t;
    }
    var host = S.$('decode-choices');
    host.textContent = '';
    items.forEach(function (item) {
      /* Each chip stands in its own column over an empty
       * submit slot: the ✓ seats itself in the previewed
       * chip's slot (syncSubmit), directly underneath it. */
      var col = S.el('div', 'cq-chip-col');
      var b = S.el('button', 'cq-chip');
      b.type = 'button';
      b.dataset.soundTap = '';
      b.dataset.value = String(item.value);
      b.dataset.role = item.role;
      b.setAttribute('aria-label', item.value + ' ' +
        window.ThemeVocab.forTheme(S.theme && S.theme()).things);
      var group = S.carGroup(item.value, cur.stage <= 2, 'mini');
      b.appendChild(group);
      /* The chip's own objects, held for the count-aloud's
       * light: every object carries its counting rank as
       * data-count, the index the encoding scene's counted
       * light-up consumes. */
      item.carEls = Array.prototype.slice.call(
        group.querySelectorAll('.cq-car'));
      b.addEventListener('click', function () { onDecodePick(b, item); });
      col.appendChild(b);
      col.appendChild(S.el('div', 'cq-submit-slot'));
      host.appendChild(col);
    });
    S.$('decode-zone').hidden = false;
    syncSubmit(); // the new encounter's preview is null: submit hidden
  }

  /* The count-aloud's light: the counted chip's own
   * objects, lit in turn as the count reaches them — the
   * encoding scene's counted light-up (lightCars there),
   * worn by the chip the count is about. A new count
   * clears every chip's light first, so no chip keeps a
   * previous count's glow; a submit clears it too, and a
   * new encounter rebuilds the chips outright. */
  function unlightChips() {
    var lit = S.$('decode-choices').querySelectorAll('.cq-car-lit');
    Array.prototype.forEach.call(lit, function (carEl) {
      carEl.classList.remove('cq-car-lit');
    });
  }
  function lightChip(item, upto) {
    if (!item.carEls) return;
    item.carEls.forEach(function (carEl) {
      if (Number(carEl.dataset.count) <= upto) {
        carEl.classList.add('cq-car-lit');
      }
    });
  }
  /* Count this chip's group aloud through the shared
   * door: the steps alone, each object lighting as its
   * step sounds — never the bare total (see the header).
   * The empty chip's count is the lone zero step: it
   * says "zero" and lights nothing, as zero counts do. */
  function countAloud(item) {
    unlightChips();
    S.countAloud(item.value, function (v) { lightChip(item, v); });
  }

  function onDecodePick(btn, item) {
    if (btn.disabled || S.cur().done || S.resultLocked()) return;
    /* A spent chip never previews again — but its
     * hearing survives the submit, and never ends
     * (Matt, 2026-12-30): in its non-choice role it
     * counts its group aloud on every tap, and nothing
     * else — no preview, no submit, ever. */
    if (S.ledger().excluded(item.value)) {
      countAloud(item);
      return;
    }
    /* Hear and preview: the picked quantity counts itself
     * aloud, unlocked — every choice stays live while it
     * counts, and the next tap cuts it at the speech
     * door — and the chip stands ringed as the preview
     * (the pad's result-ring treatment, worn here by the
     * not-yet-committed choice). Tapping another chip
     * moves the preview; re-tapping this one just counts
     * it again. No state changes beyond the preview
     * itself: scoring waits for the submit. */
    var cur = S.cur();
    cur.preview = item;
    cur.previewEl = btn;
    var chips = S.$('decode-choices').querySelectorAll('.cq-chip');
    Array.prototype.forEach.call(chips, function (chip) {
      chip.classList.toggle('cq-preview', chip === btn);
    });
    countAloud(item);
    syncSubmit();
  }

  /* The ✓ press — decoding's only answer. The target
   * completes the encounter (finishDecode, the reward
   * exactly as a correct tap used to bring it); anything
   * else is a wrong submit: the previewed quantity
   * counted aloud, the first-try credit spent — and the
   * chip is spent with it (the ledger): the preview
   * clears off it and it can never be previewed or
   * submitted again in this exercise, so no choice is
   * ever submitted twice. (Its hearing lives on in
   * onDecodePick — every tap counts it aloud, none
   * previews or submits.) */
  function onDecodeSubmit() {
    var cur = S.cur();
    if (!cur || cur.done || !cur.preview || S.resultLocked()) return;
    unlightChips(); // a submit ends the standing count's light
    if (cur.preview.role === 'target') { finishDecode(cur.previewEl); return; }
    cur.clean = false;
    S.ledger().recordWrong(cur.preview.value);
    var btn = cur.previewEl;
    var item = cur.preview;
    cur.preview = null;
    cur.previewEl = null;
    /* The spent face: muted, and never the preview's
     * ring again. It stays tappable — to hear on every
     * tap (onDecodePick), never a submit. */
    if (btn) {
      btn.classList.remove('cq-preview');
      btn.classList.add('cq-spent');
    }
    countAloud(item);
    syncSubmit(); // no preview stands: the check goes home, and the spent chip's settled mark stands in its slot
  }

  /* The reward, in place: the correct answer's response
   * arrives — "Good job! You're right.", then the number's
   * own counted sequence — and only when it ends does the
   * shared party present, so the celebration song follows
   * the sequence, never under it (the praise ladder, both
   * operations, one shape). The tap-result lock holds for
   * this sequence alone: the choices disable and the
   * target chip wears the emphasis until the sequence's
   * own done releases it, ahead of the party. */
  function finishDecode(btn) {
    if (S.cur().done) return;
    S.cur().done = true;
    /* The answered numeral wears the gold box, like every
     * other answer in the app (Matt's answered-boxes
     * audition, 2027-01-02): while asking it stood bare —
     * it is the question — and at the commit it takes the
     * revealed box, before the band paints beneath it
     * (the controller's playCorrectFor renders the band
     * first, anchored on this span). */
    var numeral = S.$('count-equation').querySelector('span');
    if (numeral) numeral.classList.add('q', 'revealed');
    syncSubmit(); // a finished encounter shows no live submit — the target's settled mark stands in its slot through the party
    S.beginResult({ chipEl: btn });
    S.noteChant(S.Bank.chantText(S.cur().value));
    var firstTap = S.cur().clean;
    var events = S.rotation.record(S.cur().id,
      { firstTap: firstTap, naked: false });
    S.stats.encounters++;
    if (firstTap) S.stats.firstTaps++;
    S.playCorrectFor(S.cur().value, function () {
      S.endResult();
      S.showParty(firstTap, events);
    });
  }

  window.CountingDecode = { start: start };
})();
