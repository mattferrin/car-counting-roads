/* Count Solve — the entry display, as a factory over the
 * page controller's live state (the CountPad pattern: the
 * display's construction lives here, the encounter state
 * that deals it stays in the controller). Extracted from
 * count-quest.js when the calculator-box change carried
 * that file over the size cap — the behaviour is the
 * controller's, factored, not moved in spirit.
 *
 * THE DISPLAY'S HOMES: THE STRIP WHILE ASKING, THE
 * QUESTION BOX AT THE REVEAL — AND THE BAR IN NEITHER
 * (Matt, 2026-12-31): the equation bar at the top of
 * the page used to render the same slots — first a
 * "?"-only box that asked nothing, stacked over the
 * real question ("How many?" over the counted things),
 * then, after that copy was deleted, the reveal itself,
 * in a bar that stood empty while the question was
 * open. One question surface per page (the arithmetic
 * equation box is both the question and the answer's
 * home): the committed answer now stands IN the
 * question box, UNDER the prompt — the question stays
 * standing, small above, and the number joins it big
 * beneath (Matt, 2026-12-31: the reveal COMPLETES the
 * question, never replaces it — the completion grammar
 * the rest of the app speaks: the equation keeps its
 * operands while the answer fills its slot, the gapped
 * word stays while it becomes whole) — with the number
 * ribbon behind the box's contents, and the bar's
 * equation stays hidden and empty in every state — its
 * last tenant was the
 * arrival Start seat beside it, retired with Start
 * (Arrival Phases), and in encoding the shell itself
 * now stands in no state at all (count-arrival.js
 * drives the shell's flag; the empty card over the
 * question is gone, not merely emptied). While the
 * question is open, the entry
 * strip at the top of the pad's box is the display's
 * only host: the child types at the pad, so she sees
 * what she is typing where she is typing it, and the
 * page carries exactly one "?". entrySlots describes
 * what she has entered from the encounter state alone,
 * and renderEquation renders that ONE description into
 * the strip on every pass and into the question box at
 * the reveal — one source of truth, never a second
 * state that could drift.
 *
 * What she has entered is a PREVIEW (the separate-submit
 * model, 2026-12-30): not yet the answer, so it stands
 * in the dashed question box (the cq-preview slot) — in
 * both hosts alike. The digits themselves stand at full
 * strength (Matt's ruling, 2027-01-01: entered digits
 * are live, never dimmed); the dashed box and the check
 * key's plain-until-armed state carry the
 * not-yet-submitted signal. Staged: the composed digits stand where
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
      /* The bar's equation is never this display's host:
       * cleared and hidden on every pass, in every state.
       * (Decoding never renders through here: its numeral
       * is written to the bar by counting-decode.js
       * itself, and stands.) */
      var bar = $('count-equation');
      bar.classList.remove('cq-eq-centred');
      bar.textContent = '';
      bar.hidden = true;
      var strip = $('entry-slots');
      if (strip) strip.textContent = '';
      /* The reveal's host, in the question box: it
       * carries the slots only at the reveal, standing
       * UNDER the prompt — the question stays, small
       * above, and the answer completes it beneath.
       * While the question is open the host stays
       * hidden and empty and the prompt stands at its
       * asking size: no "?" copy over the question
       * box, the strip's "?" the only one on the page. */
      var reveal = $('question-reveal');
      if (reveal) {
        reveal.textContent = '';
        reveal.hidden = !revealed;
        reveal.removeAttribute('aria-label');
      }
      /* The prompt NEVER gives way: it stands in both
       * states, and the box wears its answered state
       * for exactly the reveal's states — the question
       * small above, the number dominant beneath it
       * (count-quest.css carries the sizes). */
      var prompt = $('question-prompt');
      if (prompt) prompt.hidden = false;
      var box = $('question-box');
      if (box) box.classList.toggle('cq-answered', !!revealed);
      if (!cur) return;
      var slots = entrySlots(revealed);
      slots.forEach(function (s) {
        if (strip) strip.appendChild(el('span', s.cls, s.text));
      });
      if (revealed && reveal) {
        slots.forEach(function (s) {
          reveal.appendChild(el('span', s.cls, s.text));
        });
        reveal.setAttribute('aria-label', 'Number: ' + cur.value);
      }
    }

    return { renderEquation: renderEquation };
  }

  root.CountEntryDisplay = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
