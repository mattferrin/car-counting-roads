/* Count Solve — the entry display, as a factory over the
 * page controller's live state (the CountPad pattern: the
 * display's construction lives here, the encounter state
 * that deals it stays in the controller). Extracted from
 * count-quest.js when the calculator-box change carried
 * that file over the size cap — the behaviour is the
 * controller's, factored, not moved in spirit.
 *
 * THE DISPLAY'S HOME IS THE STRIP, AND IT HAS ONE
 * STATE (Matt, 2026-12-31): the equation bar at the top
 * of the page used to render the same slots — a "?"-only
 * box that asked nothing, stacked over the real question
 * ("How many?" over the counted things) — so the bar now
 * receives the display ONLY at the reveal, when the
 * committed answer stands there solid with the number
 * ribbon behind it. While the question is open, the
 * entry strip at the top of the pad's box is the
 * display's only host: the child types at the pad, so
 * she sees what she is typing where she is typing it,
 * and the page carries exactly one "?". entrySlots
 * describes what she has entered from the encounter
 * state alone, and renderEquation renders that ONE
 * description into the strip on every pass and into the
 * bar at the reveal — one source of truth, never a
 * second state that could drift.
 *
 * What she has entered is a PREVIEW (the separate-submit
 * model, 2026-12-30): not yet the answer, so it stands
 * in the game's not-yet-real language — faint, in the
 * dashed question box (the cq-preview slot) — in both
 * hosts alike. Staged: the composed digits stand where
 * they were typed and the places still to come stay
 * question marks. Direct: the tapped digit stands alone
 * in the one slot, or the slot stays a question mark.
 * Revealed (a correct submit): the whole answer, solid. */
(function (root) {
  'use strict';

  function create(deps) {
    var $ = deps.$;
    var el = deps.el;
    var getCur = deps.getCur;

    function entrySlots(revealed) {
      var cur = getCur();
      if (revealed) return [{ cls: 'q revealed', text: String(cur.value) }];
      var slots = [];
      cur.digits.forEach(function (d, i) {
        if (cur.staged) {
          slots.push(i < cur.entry.length
            ? { cls: 'q cq-preview', text: cur.entry.charAt(i) }
            : { cls: 'q', text: '?' });
        } else {
          slots.push(cur.preview != null
            ? { cls: 'q cq-preview', text: cur.preview }
            : { cls: 'q', text: '?' });
        }
      });
      return slots;
    }

    function renderEquation(revealed) {
      var cur = getCur();
      var host = $('count-equation');
      host.classList.remove('cq-eq-centred');
      host.textContent = '';
      var strip = $('entry-slots');
      if (strip) strip.textContent = '';
      if (!cur) return;
      var slots = entrySlots(revealed);
      slots.forEach(function (s) {
        if (strip) strip.appendChild(el('span', s.cls, s.text));
      });
      /* The bar's copy stands only at the reveal — the
       * committed answer, with the ribbon behind it.
       * While the question is open the bar's equation
       * stays hidden and empty: no "?" box over the
       * question box, the strip's "?" the only one on
       * the page. (Decoding never renders through here:
       * its numeral is written to the bar by
       * counting-decode.js itself, and stands.) */
      host.hidden = !revealed;
      if (revealed) {
        slots.forEach(function (s) {
          host.appendChild(el('span', s.cls, s.text));
        });
      }
      host.setAttribute('aria-label', 'Number: ' + cur.value +
        (revealed ? '' : ' — find the missing digit'));
    }

    return { renderEquation: renderEquation };
  }

  root.CountEntryDisplay = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
