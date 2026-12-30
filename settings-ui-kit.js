/* Settings UI kit — the Parental Settings panel's shared
 * pieces, one source for every category card the panel
 * builds (word-quest-settings.js's category cards and Count
 * Solve's counting sections alike): the element builder, the
 * one switch control, the subject badge, the category card,
 * the operation row/section, the sync bridge, the sounds
 * range, and THE TOGGLE-GROUP CONTRACT (createToggleGroup):
 * every level of the panel — subjects, games, and the
 * operations inside each subject — is a group of declared
 * items rendered and enforced by this one mechanism, so an
 * item's off-state consequence line, its at-least-one guard
 * and its refusal note cannot drift or go missing per item
 * (Matt, 2026-12-29: settings must be hard to set up wrong).
 * A factory over the panel's document and the settings
 * store's read, the QuestDom pattern: the DOM grammar lives
 * here, the store and the per-category assembly stay with
 * their owners. */
(function (root) {
  'use strict';

  /* The one off-state consequence line, generated from the
   * item's label so no item can lack it: a declaration may
   * carry its own words (offText on the item), the mechanism
   * still renders them in this same form. */
  function offText(label) {
    return label + ' off — hidden in play. Progress kept.';
  }

  /* The one refusal-notice behaviour, shared by every guard
   * in the panel: show the note at the toggle that was
   * touched; it clears itself after a few seconds. The note's
   * colour is the one notice token (--mh-notice-ink, its
   * value scoped per theme in the harmony sheet) via the
   * .parent-group-note class — never a colour chosen at a
   * call site. */
  function showNotice(note) {
    if (!note) return;
    note.hidden = false;
    if (note._noticeTimer) clearTimeout(note._noticeTimer);
    note._noticeTimer = setTimeout(function () { note.hidden = true; }, 5000);
  }

  /* Drive a range handle by pointer events to an exact value
   * — the sync bridges' way of moving the OTHER slider
   * through its own component, so a synced move is the
   * slider's own arithmetic, never a side write. */
  function driveHandle(line, handle, value, max) {
    if (!line || !handle || !root.PointerEvent) return;
    var rect = line.getBoundingClientRect();
    if (!rect.width) return;
    var x = rect.left + (rect.width * value) / max;
    function mk(type, cx) {
      return new root.PointerEvent(type,
        { pointerId: 91, clientX: cx, bubbles: true });
    }
    handle.dispatchEvent(mk('pointerdown', x));
    handle.dispatchEvent(mk('pointermove', x));
    handle.dispatchEvent(mk('pointerup', x));
  }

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
      var lastNote = el('p', 'parent-cat-note parent-group-note', 'One subject stays on.');
      lastNote.setAttribute('data-cat-note', cat); lastNote.hidden = true;
      card.appendChild(lastNote);
      var off = el('p', 'parent-cat-off', offText(name));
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

    /* A refusal note element: the shared class carries the
     * one notice colour and type treatment everywhere. */
    function groupNote(text, attr, name) {
      var n = el('p', 'parent-group-note', text);
      n.setAttribute(attr, name); n.hidden = true;
      return n;
    }

    /* THE TOGGLE GROUP — one contract for every group of
     * practice items in the panel (Matt, 2026-12-29). A group
     * is declared data: items with a label and isOn/setOn
     * accessors over whatever store owns them, plus the
     * group's refusal note text. The mechanism gives every
     * item, with no per-item code:
     *   - its off-state consequence line (offText, generated);
     *   - the at-least-one rule, scoped to the group: turning
     *     off the group's last on item is refused, the switch
     *     reverts, and the group's note shows at that item —
     *     independence is structural: an item's toggleability
     *     depends only on the group's on-count, never on a
     *     named sibling;
     *   - render(), which re-syncs every switch and off line
     *     from the stores, so a write from anywhere (a sync
     *     bridge, another module) lands in the same paint.
     * Adding an item to a declaration gives it all of this. */
    function createToggleGroup(opts) {
      var items = [];
      function countOn() {
        return items.filter(function (i) { return i.isOn(); }).length;
      }
      function render() {
        items.forEach(function (i) {
          if (i.input) i.input.checked = !!i.isOn();
          if (i.off) i.off.hidden = !!i.isOn();
          if (i.isOn() && i.note) i.note.hidden = true;
        });
      }
      function addItem(def) {
        var item = { id: def.id, label: def.label,
          isOn: def.isOn, setOn: def.setOn,
          input: null, note: null, off: null };
        items.push(item);
        return item;
      }
      /* The item's note + off line, inserted into its section
       * directly under its row (afterEl), so both sit at the
       * toggle they belong to. */
      function chrome(item, section, afterEl) {
        item.note = groupNote(opts.noteText, 'data-group-note', item.id);
        item.off = el('p', 'parent-op-off', offText(item.label));
        item.off.setAttribute('data-op-off', item.id);
        item.off.hidden = !!item.isOn();
        var anchor = afterEl && afterEl.nextSibling;
        section.insertBefore(item.note, anchor);
        section.insertBefore(item.off, anchor);
        return item;
      }
      /* Re-label an item whose name follows something live
       * (the counting pair is named for the family's world):
       * the label and its generated off line move together,
       * so a rename can never leave the off line behind. */
      function setLabel(item, label) {
        item.label = label;
        if (item.off) item.off.textContent = offText(label);
      }
      function bind(input, item) {
        item.input = input;
        input.addEventListener('change', function () {
          if (!input.checked && item.isOn() && countOn() <= 1) {
            input.checked = true;
            showNotice(item.note);
            return;
          }
          item.setOn(!!input.checked);
          render();
          if (opts.onChange) opts.onChange(item);
        });
      }
      return { addItem: addItem, chrome: chrome, bind: bind,
        render: render, countOn: countOn, items: items,
        setLabel: setLabel };
    }

    /* A per-operation numbers range: the gate's range fieldset
     * cloned and re-keyed under a prefix — one builder for
     * Subtraction's range and both Counting ranges, which used
     * to clone it by hand in two modules.
     * The clone's explanatory copy is DECLARATION-driven, never
     * inherited: the template fieldset is Addition's, and its
     * explanation ("Problems start between these two numbers…")
     * is Arithmetic's range-contract language — it leaked into
     * Counting's selectors by cloning alone (Matt, 2026-12-29:
     * for counting, "Numbers they'll see" is sufficient — the
     * numbers are what you count). So a clone carries an
     * explanation only when the caller's declaration supplies
     * one (decl.explanation, a string); a declaration with no
     * explanation — or no declaration — clones clean. */
    function cloneRange(rangeFieldset, prefix, decl) {
      if (!rangeFieldset) return el('div');
      var clone = rangeFieldset.cloneNode(true);
      clone.removeAttribute('data-range-fieldset');
      var note = clone.querySelector('[data-range-explanation]');
      if (note) {
        if (decl && typeof decl.explanation === 'string') {
          note.textContent = decl.explanation;
        } else note.remove();
      }
      var line = clone.querySelector('[data-range-line]');
      line.setAttribute('data-' + prefix + '-range-line', '');
      line.removeAttribute('data-range-line');
      Array.prototype.slice.call(clone.querySelectorAll('[data-range-handle]'))
        .forEach(function (h) { h.setAttribute('data-' + prefix + '-handle', h.dataset.rangeHandle);
          h.removeAttribute('data-range-handle'); });
      Array.prototype.slice.call(clone.querySelectorAll('[data-range-output]'))
        .forEach(function (o) { o.setAttribute('data-' + prefix + '-output', o.dataset.rangeOutput);
          o.removeAttribute('data-range-output'); });
      var examples = clone.querySelector('.parent-range-examples');
      if (examples) examples.setAttribute('data-' + prefix + '-examples', '');
      return clone;
    }

    /* ----- a sounds range, in the numbers range's grammar ----- */
    function buildSoundsRange(prefix, span, min, max) {
      var wrap = el('div');
      wrap.appendChild(el('p', 'parent-wq-label', 'Sounds in a word'));
      var values = el('div', 'range-values');
      [['lower', 'From'], ['upper', 'To']].forEach(function (pair) {
        var s = el('span', null, pair[1] + ' ');
        var out = el('output');
        out.setAttribute('data-' + prefix + '-output', pair[0]);
        out.textContent = String(pair[0] === 'lower' ? span.minSounds : span.maxSounds);
        s.appendChild(out); values.appendChild(s);
      });
      wrap.appendChild(values);
      var line = el('div', 'range-line');
      line.setAttribute('data-' + prefix + '-range-line', '');
      ['range-track', 'range-fill'].forEach(function (cls) {
        var s = el('span', cls);
        s.setAttribute('aria-hidden', 'true'); line.appendChild(s);
      });
      [['lower', 'Fewest sounds in a word'], ['upper', 'Most sounds in a word']].forEach(function (pair) {
        var h = el('button', 'range-handle');
        h.type = 'button'; h.setAttribute('data-' + prefix + '-handle', pair[0]);
        h.setAttribute('role', 'slider'); h.setAttribute('aria-label', pair[1]);
        h.setAttribute('aria-valuemin', String(min));
        h.setAttribute('aria-valuemax', String(max)); line.appendChild(h);
      });
      [[min, 'range-tick-0'], [(min + max) / 2, 'range-tick-50'], [max, 'range-tick-100']]
        .forEach(function (pair) {
          var tick = el('span', 'range-tick ' + pair[1], String(pair[0]));
          tick.setAttribute('aria-hidden', 'true'); line.appendChild(tick);
        });
      wrap.appendChild(line);
      var ex = el('p', 'parent-range-examples');
      ex.setAttribute('data-' + prefix + '-examples', '');
      ex.setAttribute('aria-live', 'polite'); wrap.appendChild(ex);
      return wrap;
    }

    function soundsRange(rangeEl, prefix, getSpan, setSpan, min, max) {
      if (!root.DualRange) return null;
      var handles = {}, outputs = {};
      Array.prototype.slice.call(rangeEl.querySelectorAll('[data-' + prefix + '-handle]'))
        .forEach(function (h) { handles[h.dataset[prefix + 'Handle']] = h; });
      Array.prototype.slice.call(rangeEl.querySelectorAll('[data-' + prefix + '-output]'))
        .forEach(function (o) { outputs[o.dataset[prefix + 'Output']] = o; });
      function span() { var s = getSpan(); return { lower: s.minSounds, upper: s.maxSounds }; }
      var range = root.DualRange.create({
        line: rangeEl.querySelector('[data-' + prefix + '-range-line]'),
        fill: rangeEl.querySelector('.range-fill'),
        handles: handles, outputs: outputs
      }, {
        min: min, max: max, pageStep: 10,
        upperFloor: function () { return min; },
        get: span,
        onChange: function (which, value) {
          var s = getSpan();
          s[which === 'lower' ? 'minSounds' : 'maxSounds'] = value;
          setSpan(s);
          range.sync(span());
        }
      });
      if (range) range.sync(span());
      return range;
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
      opSection: opSection, syncBridge: syncBridge,
      createToggleGroup: createToggleGroup, cloneRange: cloneRange,
      buildSoundsRange: buildSoundsRange, soundsRange: soundsRange,
      offText: offText, showNotice: showNotice, driveHandle: driveHandle };
  }

  root.SettingsUIKit = { create: create,
    offText: offText, showNotice: showNotice, driveHandle: driveHandle };
})(typeof window === 'undefined' ? globalThis : window);
