/* Count Solve — the encoding digit pad, as a factory over
 * the page controller's live state (the QuestDom pattern:
 * the pad's construction and tap handling live here, the
 * encounter state that deals it stays in the controller).
 *
 * One layout (the shared keypad language, number-pad.css):
 * the numpad grid in calculator order, wide zero at the
 * bottom-left. What the answer's own shape declares is
 * only the entry MODE:
 *
 *   direct (one-digit answers) — a tap commits the digit
 *     at once, exactly as a letter tap commits in Word
 *     Solve. The live choices blow up in place — the
 *     target digit at this position, the rival's digit
 *     there while the rival path is still open, and one
 *     near digit — and every other digit stays small and
 *     tappable for exploration. A wrong tap retires that
 *     key for the exercise and speaks the digit's name.
 *
 *   staged (multi-digit answers) — the digits compose in
 *     the equation, a backspace edits, a check submits
 *     (Matt, 2026-12-29, after the 60 bug: per-digit commit
 *     judged each digit the moment it landed and retired
 *     a "wrong" digit for the whole exercise, so a digit
 *     the answer still needed at a later position — the 0
 *     of 60, after any earlier tap on 0 — was permanently
 *     refused and the exercise could not be completed).
 *     Every digit stands full-size (any may be composed);
 *     a wrong submission speaks the composed number's name
 *     once, locks nothing, and the composition stands for
 *     editing. In direct mode the action keys are not
 *     rendered at all — hidden, never disabled.
 *
 * Live state (the encounter, the tap-result lock) arrives
 * through get deps accessors over the controller's own var
 * slots; the controller's response functions (the wrong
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
     * far. */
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
      if (cur.staged) { buildStagedPad(pad); return; }
      var live = liveSet();
      ['789', '456', '123'].forEach(function (rowStr) {
        var rowEl = el('div', 'cq-drow');
        rowStr.split('').forEach(function (d) {
          var b = digitKey(d, !!live[d]);
          if (resultLock && resultLock.digit === d) {
            b.classList.add('cq-result');
          }
          if (cur.locked[d] || cur.complete || resultLock) {
            b.disabled = true;
            if (cur.locked[d]) b.classList.add('locked');
          }
          b.addEventListener('click', function () { onDigit(b, d); });
          rowEl.appendChild(b);
        });
        pad.appendChild(rowEl);
      });
      var bottom = el('div', 'cq-drow cq-drow-bottom');
      var zero = digitKey('0', !!live['0']);
      if (resultLock && resultLock.digit === '0') {
        zero.classList.add('cq-result');
      }
      if (cur.locked['0'] || cur.complete || resultLock) {
        zero.disabled = true;
        if (cur.locked['0']) zero.classList.add('locked');
      }
      zero.addEventListener('click', function () { onDigit(zero, '0'); });
      bottom.appendChild(zero);
      pad.appendChild(bottom);
    }

    /* Staged entry's pad: the same grid, the same zero in
     * the same corner — and the bottom row completed by
     * the two action keys in the keypad language's seats:
     * backspace, then the check. */
    function buildStagedPad(pad) {
      ['789', '456', '123'].forEach(function (rowStr) {
        var rowEl = el('div', 'cq-drow');
        rowStr.split('').forEach(function (d) {
          var b = digitKey(d, true);
          wireStagedDigit(b, d);
          rowEl.appendChild(b);
        });
        pad.appendChild(rowEl);
      });
      var bottom = el('div', 'cq-drow cq-drow-bottom');
      var zero = digitKey('0', true);
      wireStagedDigit(zero, '0');
      bottom.appendChild(zero);
      bottom.appendChild(actionKey('back', '#lt-controls-delete',
        'Delete last digit', onStagedBack));
      bottom.appendChild(actionKey('ok', '#lt-controls-check',
        'Guess this answer', onStagedOk));
      pad.appendChild(bottom);
    }
    function wireStagedDigit(b, d) {
      var cur = getCur();
      if (cur.complete || getResultLock()) b.disabled = true;
      b.addEventListener('click', function () { onStagedDigit(d); });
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
      if (action === 'ok') {
        /* The check lights only once there is a number to
         * check — the answer keypad's own rule (its check
         * is disabled while its entry is empty). */
        if (!cur.entry) b.disabled = true;
        if (resultLock && resultLock.ok) b.classList.add('cq-result');
      }
      b.addEventListener('click', handler);
      return b;
    }

    function onStagedDigit(d) {
      var cur = getCur();
      if (cur.complete || getResultLock()) return;
      cutFeedback();
      /* A full composition ignores further digits, as a
       * calculator's display does — nothing is judged yet. */
      if (cur.entry.length >= cur.digits.length) return;
      /* A leading zero is replaced, not kept — the answer
       * keypad's rule ("0" then "5" is 5). */
      cur.entry = cur.entry === '0' ? d : cur.entry + d;
      renderEquation(false);
      buildPad();
    }
    function onStagedBack() {
      var cur = getCur();
      if (cur.complete || getResultLock() || !cur.entry) return;
      cur.entry = cur.entry.slice(0, -1);
      renderEquation(false);
      buildPad();
    }
    function onStagedOk() {
      var cur = getCur();
      if (cur.complete || getResultLock() || !cur.entry) return;
      cutFeedback();
      if (Number(cur.entry) === cur.value) {
        renderEquation(true);
        completeEncounter();
        return;
      }
      /* A wrong staged submission earns exactly what a
       * wrong tap earns (Matt's near-miss correction,
       * 2026-12-29): the composed number speaks its own
       * name once, nothing locks, and the composition
       * STANDS — the child backspaces, edits or clears and
       * tries again. Only the first-try credit is spent. */
      cur.clean = false;
      speakWrongName(Number(cur.entry));
      buildPad();
    }

    function onDigit(btn, d) {
      var cur = getCur();
      if (btn.disabled || cur.complete || getResultLock()) return;
      /* A tap that starts no utterance of its own still
       * cuts a wrong pick's sounding name at the door;
       * speaking taps supersede it there by construction. */
      cutFeedback();
      if (d === cur.digits[cur.pos]) {
        cur.filled += d;
        cur.pos++;
        if (cur.pos >= cur.digits.length) {
          renderEquation(true);
          completeEncounter();
        } else {
          renderEquation(false);
          buildPad();
        }
      } else {
        /* A wrong pick — the rival's digit included — earns
         * NO ceremony (Matt's near-miss correction,
         * 2026-12-29): no "Almost!", no fact, no chant of
         * its own, and no lock. The picked digit speaks its
         * own name once, unlocked, and the key alone retires
         * (the ordinary wrong-tap rule). Word Solve's rival
         * letter really makes its sound — true partial
         * knowledge; a digit either is the count or isn't. */
        cur.clean = false;
        cur.locked[d] = true;
        buildPad();
        speakWrongName(Number(d));
      }
    }

    return { buildPad: buildPad };
  }

  root.CountPad = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
