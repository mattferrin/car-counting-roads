/* Quest DOM — the shared leaf DOM/utilities of the two Solve
 * quests, extracted from the twin controllers
 * (addition-quest.js / cancellation-quest.js) on 2026-12-24
 * (twin-controller unification slice 1).
 *
 * What lives here, single-source: the tiny DOM helpers ($, $all,
 * el), the motion/scroll probes (reducedMotion,
 * userScrolledRecently), sleep, vibrate, the Little Treasures
 * icon helpers, the choice-badge builders, the caption writers
 * and the entered-number fragment splitter. These were
 * byte-identical in both controllers. The retained-scene write
 * door (setStyle / setData / retainOrder, Stage 2, 2026-12-31)
 * lives here too: it is the same leaf-DOM kind, it serves both
 * controllers' board layouts, and a private copy in either
 * controller would re-fork the write discipline it exists to
 * keep single. The discipline itself: on the ~1,700-node Solve
 * scene, a style or dataset write whose value is already in
 * place still dirties the element's style, and the dirt is
 * repaid as a whole-scene style recalculation at the next
 * geometry read — Stage 0's floor pin traced the per-move
 * pause to exactly that churn. The door writes only on change
 * (and re-orders children only when their order differs), so
 * a layout pass leaves stationary pieces untouched; what is
 * drawn is unchanged — the same values land in the same
 * order — only the redundant writes are skipped.
 *
 * Dependency-free by design: this module imports nothing and
 * reads no other shared module — only DOM/window globals and,
 * for the four functions that touched live controller state,
 * deps accessors in the QuestAudio/WinSequence pattern
 * (themeLeftSymDatum for badgeIconHtml, groupRows for badgeHtml,
 * captionBar for setCaption, lastUserScrollAt for
 * userScrolledRecently). That is the answer to the load-order
 * risk of a shared leaf module: a failure here could break both
 * quests at once, so the module must be loadable with nothing
 * but the DOM, it is loaded by both quest pages (defer order)
 * immediately before win-sequence.js and the controller, and
 * the twin-parity registry hash-pins every body below so any
 * change is re-declared in the same change.
 *
 * Behaviour is the verbatim pre-extraction behaviour: no
 * wording, timing or rendering change. A change here lands in
 * both quests at once; the twin-parity registry declares these
 * functions shared (hash-pinned in quest-dom.js) and its suite
 * fails if a controller re-introduces a private copy of any of
 * them.
 */
(function (root) {
  'use strict';

  function createQuestDom(deps) {
    function $(s, r) { return (r || document).querySelector(s); }
    function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    }
    function sleep(ms) {
      return new Promise(function (res) { setTimeout(res, ms); });
    }
    /* A tiny buzz when objects arrive — phones only, harmless elsewhere. */
    function vibrate(amount) {
      try { if (navigator.vibrate) navigator.vibrate(amount >= 10 ? 30 : 12); } catch (e) {}
    }
    function reducedMotion() {
      return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    function userScrolledRecently() { return Date.now() - deps.lastUserScrollAt() < 2500; }

    /* Retained-scene writes: see the header note. */
    function setStyle(node, prop, value) {
      if (node.style[prop] !== value) node.style[prop] = value;
    }
    function setData(node, key, value) {
      var text = String(value);
      if (node.dataset[key] !== text) node.dataset[key] = text;
    }
    function retainOrder(parent, nodes) {
      var present = [];
      var children = parent.childNodes;
      for (var i = 0; i < children.length; i++) {
        if (nodes.indexOf(children[i]) !== -1) present.push(children[i]);
      }
      var inOrder = present.length === nodes.length;
      for (var j = 0; inOrder && j < nodes.length; j++) {
        if (present[j] !== nodes[j]) inOrder = false;
      }
      if (inOrder) return;
      nodes.forEach(function (n) { parent.appendChild(n); });
    }

    /* Little Treasures artwork: local SVG icons replace native
     * decorative emoji everywhere the collection covers the use.
     * Icons are aria-hidden; surrounding text carries the meaning. */
    function iconHtml(name, className) {
      var LT = window.LittleTreasures;
      return LT && LT.has(name) ? LT.html(name, className) : '';
    }
    function iconSpan(name, cls) {
      var span = el('span', cls);
      span.innerHTML = iconHtml(name);
      span.setAttribute('aria-hidden', 'true');
      return span;
    }

    /* One icon of the theme's primary (left-side) object — the blue car /
     * teal mermaid — reusing the existing SVG symbols, never emoji. */
    function badgeIconHtml(sizePx) {
      /* The symbol datum (id + viewBox) for the ones role comes
       * from the theme bundle through the dep; the aspect is the
       * datum's own, never inferred from a symbol's name
       * (theme-consistency redesign). */
      var datum = deps.themeLeftSymDatum ? deps.themeLeftSymDatum() : null;
      if (!datum) return '';
      var parts = String(datum.viewBox || '').split(/\s+/).map(Number);
      var ratio = parts.length === 4 && parts[2] > 0 ? parts[3] / parts[2] : 1;
      var h = Math.max(2, Math.round(sizePx * ratio));
      return '<svg viewBox="' + datum.viewBox + '" width="' + sizePx + '" height="' + h + '" aria-hidden="true"><use href="#' + datum.id + '"></use></svg>';
    }

    /* Icon size for one badge row of n icons: the row budget is 62px
     * inside the 84px button (78px shrunk), gap 3px, or 2px when the
     * row has >= 8 icons; px is clamped to [4, cap]. */
    function badgeIconPx(n, cap) {
      var gap = n >= 8 ? 2 : 3;
      return Math.max(4, Math.min(cap, Math.floor((62 - gap * (n - 1)) / n)));
    }
    /* The badge on a choice button: a big numeral plus the same amount
     * as grouped icons (groupRows). Icon size shrinks with row length so
     * a row never exceeds the button width. Ten-blocks show a mini
     * ten-grid (5x2) while the minis stay >= 3px; past that they render
     * as solid ten-chips — still countable as tens, with the numeral
     * carrying the exact count. */
    function badgeHtml(k) {
      var g = deps.groupRows(k);
      var html = '<span class="choice-badge">';
      html += '<span class="choice-num">' + k + '</span>';
      if (!g.tens) {
        var maxRow = Math.max.apply(null, g.rows);
        var px = badgeIconPx(maxRow, 20);
        g.rows.forEach(function (n) {
          html += '<span class="badge-row"' + (n >= 8 ? ' style="gap:2px"' : '') + '>';
          for (var i = 0; i < n; i++) html += badgeIconHtml(px);
          html += '</span>';
        });
      } else {
        var maxBlocks = Math.max.apply(null, g.rows);
        var blockPx = Math.floor((62 - (maxBlocks - 1) * 3) / maxBlocks);
        var miniPx = Math.floor((blockPx - 4) / 5);
        var solid = miniPx < 3;
        g.rows.forEach(function (n) {
          html += '<span class="badge-row">';
          for (var b = 0; b < n; b++) {
            if (solid) {
              html += '<span class="ten-block solid" style="width:' + blockPx + 'px;height:' + Math.max(8, Math.round(blockPx * 0.58)) + 'px"></span>';
            } else {
              html += '<span class="ten-block" style="width:' + blockPx + 'px">';
              for (var m = 0; m < 10; m++) html += badgeIconHtml(miniPx);
              html += '</span>';
            }
          }
          html += '</span>';
        });
        if (g.onesRow > 0) {
          var opx = badgeIconPx(g.onesRow, 12);
          html += '<span class="badge-row"' + (g.onesRow >= 8 ? ' style="gap:2px"' : '') + '>';
          for (var j = 0; j < g.onesRow; j++) html += badgeIconHtml(opx);
          html += '</span>';
        }
      }
      html += '</span>';
      return html;
    }

    function setCaption(lines) {
      // lines: [{cls, tag, text}] — the exact words the voices say.
      deps.captionBar().innerHTML = '';
      lines.forEach(function (l) {
        var p = el('p', 'line ' + l.cls + (l.spokenOnly ? ' spoken-only' : ''));
        if (l.tag) { var tag = el('span', 'who-tag', l.tag); p.appendChild(tag); }
        p.appendChild(document.createTextNode(l.text));
        deps.captionBar().appendChild(p);
      });
    }

    /* No persistent instruction caption: the numbers, objects and
     * controls carry the problem. Clearing here also removes the
     * transient loading caption once the voices are ready. */
    function setIntroCaption() {
      setCaption([]);
    }

    /* The recorded whole-number sprites cover 0..200 — every number
     * a Solve problem can ask for — but the keypad accepts any value
     * to 999 for free exploration, and those taps used to request a
     * num-<value> clip that does not exist, so the speaker silently
     * did nothing (Matt's 666, 2026-12-23). Above 200 the number is
     * spoken as its recorded parts in the same voice: hundred-<digit>
     * ("six hundred") followed by the sprite clip for the remainder
     * ("sixty-six"). The parts are preflighted all-or-none like the
     * victory sentence, so a tap never plays half a number. */
    function enteredNumberFrags(value) {
      if (value <= 200) return ['num-' + value];
      var frags = ['hundred-' + Math.floor(value / 100)];
      if (value % 100) frags.push('num-' + (value % 100));
      return frags;
    }

    return {
      $: $,
      $all: $all,
      el: el,
      sleep: sleep,
      vibrate: vibrate,
      reducedMotion: reducedMotion,
      userScrolledRecently: userScrolledRecently,
      setStyle: setStyle,
      setData: setData,
      retainOrder: retainOrder,
      iconHtml: iconHtml,
      iconSpan: iconSpan,
      badgeIconHtml: badgeIconHtml,
      badgeIconPx: badgeIconPx,
      badgeHtml: badgeHtml,
      setCaption: setCaption,
      setIntroCaption: setIntroCaption,
      enteredNumberFrags: enteredNumberFrags
    };
  }

  var api = { create: createQuestDom };
  root.QuestDom = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
