/* Settings UI kit — the Parental Settings panel's shared
 * pieces, one source for every category card the panel
 * builds (word-quest-settings.js's Numbers and Words cards
 * and Count Solve's counting sections alike): the element
 * builder, the one switch control, the subject badge, the
 * category card, the operation row/section and the sync
 * bridge. A factory over the panel's document and the
 * settings store's read, the QuestDom pattern: the DOM
 * grammar lives here, the store and the per-category
 * assembly stay with their owners. */
(function (root) {
  'use strict';

  function create(deps) {
    var doc = deps.document;
    var read = deps.read;
    function el(tag, cls, text) {
      var n = doc.createElement(tag);
      if (cls) n.className = cls; if (text != null) n.textContent = text;
      return n;
    }

    /* Every switch is one control (.parent-switch-input) at three sizes: master enlarged, sync .parent-switch-sm, operations base. */
    function switchInput(attr, name, checked) {
      var input = el('input', 'parent-switch-input');
      input.type = 'checkbox';
      input.setAttribute(attr, name);
      input.checked = checked;
      input.setAttribute('aria-label', name);
      return input;
    }

    /* A subject badge (subject-badges.js) as a quiet inline cue. */
    function badgeEl(kind, onBand) {
      var s = el('span', 'wq-badge');
      s.setAttribute('aria-hidden', 'true');
      if (root.SubjectBadges) s.innerHTML = root.SubjectBadges.svg(kind, onBand);
      return s;
    }

    function categoryCard(cat, glyphs, name) {
      var card = el('section', 'parent-cat-card');
      card.setAttribute('data-cat-card', cat);
      var head = el('div', 'parent-cat-head');
      var medallion = el('span', 'parent-choice-medallion parent-cat-medallion', glyphs);
      medallion.setAttribute('aria-hidden', 'true');
      head.appendChild(medallion);
      /* One glyph per header (Matt, 2026-12-29): the pair
       * medallion alone — a second single-glyph badge beside
       * it was redundant and is not rendered. */
      if (cat === 'words') {
        /* The tag rides under the name: the header row is at capacity. */
        var nameWrap = el('span', 'parent-cat-name-wrap');
        nameWrap.appendChild(el('span', 'parent-cat-name', name));
        var expTag = el('span', 'wq-exp-tag', 'Experimental');
        expTag.setAttribute('data-exp-tag', 'words');
        nameWrap.appendChild(expTag);
        head.appendChild(nameWrap);
      } else {
        head.appendChild(el('span', 'parent-cat-name', name));
      }
      var state = el('span', 'parent-cat-state', 'On');
      state.setAttribute('data-cat-state', cat); head.appendChild(state);
      var toggle = switchInput('data-cat-toggle', cat, read().categories[cat]);
      toggle.setAttribute('aria-label', name + ' on or off'); head.appendChild(toggle);
      card.appendChild(head);
      /* The last-subject refusal lands at this card's toggle:
       * a note under the header, shown only on a refusal
       * (word-quest-settings.js owns the showing). */
      var lastNote = el('p', 'parent-cat-note', 'One subject stays on.');
      lastNote.setAttribute('data-cat-note', cat); lastNote.hidden = true;
      card.appendChild(lastNote);
      var off = el('p', 'parent-cat-off', name + ' off — hidden in play. Progress kept.');
      off.setAttribute('data-cat-off', cat); off.hidden = true; card.appendChild(off);
      var body = el('div', 'parent-cat-body');
      body.setAttribute('data-cat-body', cat); card.appendChild(body);
      return { card: card, body: body };
    }

    function opRow(name, sub) {
      var row = el('div', 'parent-op-row');
      var label = el('span', 'parent-op-name', name + ' ');
      if (sub) label.appendChild(el('span', 'parent-wq-sub', sub));
      row.appendChild(label); return row;
    }

    function opSection(row, rangeEl) {
      var s = el('section', 'parent-op-section');
      s.appendChild(row); if (rangeEl) s.appendChild(rangeEl);
      return s;
    }

    /* The sync bridge: a centred pill on the seam — switch, icon, label. */
    var LINK_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
    function syncBridge(cat) {
      var row = el('label', 'parent-sync-bridge');
      var input = switchInput('data-sync-for', cat, read().sync[cat]);
      input.classList.add('parent-switch-sm');
      input.setAttribute('aria-label', 'Use the same range for both');
      row.appendChild(input);
      var icon = el('span', 'parent-sync-icon'); icon.innerHTML = LINK_SVG;
      row.appendChild(icon);
      row.appendChild(el('span', 'parent-sync-label', 'Use the same range for both'));
      return row;
    }
    return { el: el, switchInput: switchInput, badgeEl: badgeEl,
      categoryCard: categoryCard, opRow: opRow,
      opSection: opSection, syncBridge: syncBridge };
  }

  root.SettingsUIKit = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
