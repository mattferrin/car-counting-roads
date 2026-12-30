/* Count Solve — the entry display, as a factory over the
 * page controller's live state (the CountPad pattern: the
 * display's construction lives here, the encounter state
 * that deals it stays in the controller). Extracted from
 * count-quest.js when the calculator-box change carried
 * that file over the size cap — the behaviour is the
 * controller's, factored, not moved in spirit.
 *
 * THE DISPLAY HAS TWO HOSTS AND ONE STATE (Matt,
 * 2026-12-30): the equation at the top of the page and,
 * since the calculator box, the entry strip at the top
 * of the pad's box — the child types at the pad, so the
 * entry display repeats where she is typing. entrySlots
 * describes what she has entered from the encounter
 * state alone (staged: the composed digits stand where
 * they were typed and the places still to come stay
 * question marks; direct: the positions filled so far
 * stand, the rest stay question marks; revealed: the
 * whole answer), and renderEquation renders that ONE
 * description into both hosts in the same pass — one
 * source of truth, two renderings, never a second state
 * that could drift. */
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
        var filled = cur.staged ? i < cur.entry.length : i < cur.pos;
        slots.push(filled
          ? { cls: null, text: cur.staged ? cur.entry.charAt(i) : d }
          : { cls: 'q', text: '?' });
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
      entrySlots(revealed).forEach(function (s) {
        host.appendChild(el('span', s.cls, s.text));
        if (strip) strip.appendChild(el('span', s.cls, s.text));
      });
      host.setAttribute('aria-label', 'Number: ' + cur.value +
        (revealed ? '' : ' — find the missing digit'));
    }

    return { renderEquation: renderEquation };
  }

  root.CountEntryDisplay = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
