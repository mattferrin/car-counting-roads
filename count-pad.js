/* Count Solve — the encoding digit pad, as a factory over
 * the page controller's live state (the QuestDom pattern:
 * the pad's construction and tap handling live here, the
 * encounter state that deals it stays in the controller).
 *
 * One layout (the shared keypad language, number-pad.css):
 * the numpad grid in calculator order, wide zero at the
 * bottom-left, the bottom row completed by the backspace
 * and the check in that order — the same bottom row in
 * both entry modes.
 *
 * THE MODEL (Matt, 2026-12-30 — Word Solve's separate-
 * submit model, PR #312, adopted for numbers because the
 * premise is identical: Aliya taps everything repeatedly
 * just to HEAR it, so no tap can be an answer):
 *
 *   a tap only HEARS and PREVIEWS. A digit tap speaks the
 *   digit's name and stands the number in the answer place
 *   as a preview — faint/dashed in the equation and in the
 *   calculator box's entry strip (count-entry-display.js),
 *   the game's not-yet-real language. Taps change the
 *   preview freely, any number of times; nothing is
 *   scored, nothing locks, nothing retires.
 *
 *   the ✓ check IS the answer. It exists only while a
 *   preview stands (hidden, never a disabled dead control),
 *   and while it stands it is armed — the shared submit
 *   face: white, ringed in the confirm green, pulsing
 *   its invitation glow.
 *   Only a submit can be right or wrong, and scoring keys
 *   off the FIRST SUBMIT, never a tap.
 *
 * What the answer's own shape still declares is only how
 * the preview composes:
 *
 *   direct (one-digit answers) — the preview is the last
 *     digit tapped; tapping another digit swaps it. The
 *     live choices blow up in place — the target digit,
 *     the rival's digit while the rival path is open, and
 *     one near digit — and every other digit stays small
 *     and tappable for exploration (it previews too).
 *
 *   staged (multi-digit answers) — the digits compose in
 *     the equation (the composition IS the preview), a
 *     backspace edits, the check submits the composed
 *     number. Every digit stands full-size (any may be
 *     composed). Per-digit commit stays retired (Matt,
 *     2026-12-29, the 60 bug: judging each digit as it
 *     landed retired a "wrong" digit the answer still
 *     needed at a later position, and the exercise could
 *     not be completed).
 *
 * A wrong submit — either mode — earns exactly the old
 * wrong-pick feedback (Matt's near-miss correction,
 * 2026-12-29): the submitted number speaks its own name
 * once, no "Almost!", no lock, and the preview STANDS for
 * editing. Only the first-try credit is spent. A correct
 * submit reveals the number and completes the encounter
 * through the controller.
 *
 * Live state (the encounter, the tap-result lock) arrives
 * through get deps accessors over the controller's own var
 * slots; the controller's response functions (the spoken
 * name, the feedback cut, the equation render, the
 * completion) are passed as stable values / apply-wrapped,
 * so no call timing changes.
 */
(function (root) {
  'use strict';

  function create(deps) {
    var $ = deps.$;
    var el = deps.el;
    var Bank = deps.Bank;
    var getCur = deps.getCur;
    var getResultLock = deps.getResultLock;
    var cutFeedback = deps.cutFeedback;
    var speakWrongName = deps.speakWrongName;
    var renderEquation = deps.renderEquation;
    var completeEncounter = deps.completeEncounter;

    /* The rival's digit at this position, when the entered
     * prefix still matches the rival's own: the rival path
     * is open only while both numbers share the digits so
     * far. (Direct mode never advances the position now —
     * the preview is a whole one-digit answer, judged only
     * at the submit — so the position is the first digit's,
     * and the prefix is empty.) */
    function rivalDigit() {
      var cur = getCur();
      if (cur.rival == null) return null;
      var rd = Bank.digitsOf(cur.rival);
      if (rd.length !== cur.digits.length) return null;
      if (rd.slice(0, cur.pos).join('') !== cur.filled) return null;
      if (rd[cur.pos] === cur.digits[cur.pos]) return null;
      return rd[cur.pos];
    }
    function liveSet() {
      var cur = getCur();
      if (cur.complete || cur.pos >= cur.digits.length) return {};
      var target = cur.digits[cur.pos];
      var set = {};
      set[target] = true;
      if (rivalDigit() != null) set[rivalDigit()] = true;
      var td = Number(target);
      var others = [(td + 2) % 10, (td + 8) % 10, (td + 1) % 10, (td + 9) % 10];
      for (var i = 0; i < others.length; i++) {
        if (!set[String(others[i])]) { set[String(others[i])] = true; break; }
      }
      return set;
    }

    /* A preview stands: the composed entry in staged mode,
     * the tapped digit in direct mode. The check exists
     * exactly while this is true. */
    function hasPreview(cur) {
      return cur.staged ? cur.entry.length > 0 : cur.preview != null;
    }

    function digitKey(d, isLive) {
      var b = el('button', isLive ? 'cq-key-live' : 'cq-key-small');
      if (d === '0') b.classList.add('cq-key-wide');
      b.type = 'button';
      b.dataset.digit = d;
      b.textContent = d;
      return b;
    }

    function buildPad() {
      var cur = getCur();
      var resultLock = getResultLock();
      var pad = $('digit-pad');
      pad.textContent = '';
      pad.classList.toggle('cq-board-done', !!cur.complete);
      var live = cur.staged ? null : liveSet();
      ['789', '456', '123'].forEach(function (rowStr) {
        var rowEl = el('div', 'cq-drow');
        rowStr.split('').forEach(function (d) {
          var b = digitKey(d, cur.staged ? true : !!live[d]);
          if (resultLock && resultLock.digit === d) {
            b.classList.add('cq-result');
          }
          if (cur.complete || resultLock) b.disabled = true;
          b.addEventListener('click', function () { onDigit(d); });
          rowEl.appendChild(b);
        });
        pad.appendChild(rowEl);
      });
      var bottom = el('div', 'cq-drow cq-drow-bottom');
      var zero = digitKey('0', cur.staged ? true : !!live['0']);
      if (resultLock && resultLock.digit === '0') {
        zero.classList.add('cq-result');
      }
      if (cur.complete || resultLock) zero.disabled = true;
      zero.addEventListener('click', function () { onDigit('0'); });
      bottom.appendChild(zero);
      bottom.appendChild(actionKey('back', '#lt-controls-delete',
        'Delete last digit', onBack));
      /* The check is rendered only while a preview stands:
       * with nothing to submit it does not exist — hidden,
       * never a disabled dead control (Word Solve's submit
       * rule, and the answer keypad's check before it). */
      if (hasPreview(cur)) bottom.appendChild(checkKey());
      pad.appendChild(bottom);
    }

    function actionKey(action, icon, label, handler) {
      var cur = getCur();
      var resultLock = getResultLock();
      var b = el('button', 'cq-key-live cq-key-act');
      b.type = 'button';
      b.dataset.action = action;
      b.setAttribute('aria-label', label);
      b.innerHTML = '<svg class="lt-icon" aria-hidden="true" ' +
        'focusable="false"><use href="' + icon + '"></use></svg>';
      if (cur.complete || resultLock) b.disabled = true;
      b.addEventListener('click', handler);
      return b;
    }

    /* The check, armed: while a preview stands it wears
     * the shared submit face — white, confirm-green ring,
     * invitation glow (mathachoo-harmony.css); during the
     * correct submit's own sequence it wears the result
     * emphasis, like every committing control before it. */
    function checkKey() {
      var cur = getCur();
      var resultLock = getResultLock();
      var b = el('button', 'cq-key-live cq-key-act cq-armed');
      b.type = 'button';
      b.dataset.action = 'ok';
      b.setAttribute('aria-label', 'Guess this answer');
      b.innerHTML = '<svg class="lt-icon" aria-hidden="true" ' +
        'focusable="false"><use href="#lt-controls-check"></use></svg>';
      if (cur.complete || resultLock) b.disabled = true;
      if (resultLock && resultLock.ok) b.classList.add('cq-result');
      b.addEventListener('click', function () { submitPreview(); });
      return b;
    }

    function onDigit(d) {
      var cur = getCur();
      if (cur.complete || getResultLock()) return;
      /* A tap that starts no utterance of its own still
       * cuts a sounding name at the door; speaking taps
       * supersede it there by construction. */
      cutFeedback();
      if (cur.staged) {
        /* A full composition ignores further digits, as a
         * calculator's display does — nothing is judged
         * yet. A leading zero is replaced, not kept — the
         * answer keypad's rule ("0" then "5" is 5). Staged
         * taps stay silent, as they always were: the
         * composition is seen, and the submitted number is
         * what speaks. */
        if (cur.entry.length >= cur.digits.length) return;
        cur.entry = cur.entry === '0' ? d : cur.entry + d;
        renderEquation(false);
        buildPad();
        return;
      }
      /* Direct: hear and preview. The digit's name speaks
       * (the same spoken-name door a wrong pick used), and
       * the digit stands as the preview; nothing else
       * happens — no score, no lock, no retirement. */
      cur.preview = d;
      renderEquation(false);
      buildPad();
      speakWrongName(Number(d));
    }

    function onBack() {
      var cur = getCur();
      if (cur.complete || getResultLock()) return;
      if (cur.staged) {
        if (!cur.entry) return;
        cur.entry = cur.entry.slice(0, -1);
      } else {
        if (cur.preview == null) return;
        cur.preview = null;
      }
      renderEquation(false);
      buildPad();
    }

    /* The ✓ press — the encounter's only answer. The seed
     * (count-seed.js) commits through this same door. */
    function submitPreview() {
      var cur = getCur();
      if (cur.complete || getResultLock() || !hasPreview(cur)) return;
      cutFeedback();
      var submitted = cur.staged ? Number(cur.entry) : Number(cur.preview);
      if (submitted === cur.value) {
        renderEquation(true);
        completeEncounter();
        return;
      }
      /* A wrong submission: the submitted number speaks
       * its own name once, nothing locks, and the preview
       * STANDS — she edits it or swaps it and submits
       * again. Only the first-try credit is spent. */
      cur.clean = false;
      speakWrongName(submitted);
      buildPad();
    }

    return { buildPad: buildPad, submitPreview: submitPreview };
  }

  root.CountPad = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
