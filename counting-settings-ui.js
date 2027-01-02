/* Counting settings UI — the Counting category's pair in
 * Parental Settings, as a factory over the panel's shared
 * pieces (settings-ui-kit.js) and the settings store, the
 * QuestDom pattern: the world's objects -> Number (encoding)
 * and Number -> the world's objects (decoding), each with
 * the Numbers range grammar and a
 * sync bridge between them. Counting is a subject of its own
 * (Matt, 2026-12-29, the early-education call: quantity
 * recognition is a distinct developmental strand from
 * Arithmetic), so these sections fill the Counting category
 * card, and their two switches are items of the Counting
 * toggle group — the kit's one group contract, which gives
 * them their off-state lines and their at-least-one guard.
 * The store record (word-quest-settings.js) owns the
 * counting fields; this module owns only their presentation
 * and wiring. Its placement link carries its own fragment (Theme alignment: the family's chosen world reaches every page (Aliya's report))
 * (#countQuest=session), opening the panel exactly as the
 * Words one does. */
(function (root) {
  'use strict';

  /* Counting's range declaration: the "Numbers they'll see"
   * legend is the whole copy — NO explanatory text (Matt,
   * 2026-12-29: for counting the numbers are what you count;
   * the between-two-numbers / answers-below-the-higher text
   * is Arithmetic's range contract, accidentally copied here
   * by cloning). Declared so the kit's clone builder strips
   * the template's explanation for Counting's ranges instead
   * of inheriting another subject's. */
  var COUNT_RANGE = { explanation: null };

  /* The family's world, from the parent configuration — the
   * source of truth — with the page's painted theme (the body
   * dataset the gate/list set from that same config) as the
   * fallback. The counting pair is named for this world. */
  function familyWorld() {
    /* The family's world is Parental Settings' configuration —
     * the resolver's verdict when this page carries one
     * (theme-consistency redesign). No configured world yields
     * no world here, never a silent cars. */
    if (root.__theme === 'mermaids' || root.__theme === 'cars') {
      return root.__theme;
    }
    try {
      var QP = root.QuestProfiles;
      var loaded = QP && QP.loadConfig
        ? QP.loadConfig(root.location.pathname) : null;
      if (loaded && loaded.config &&
          (loaded.config.theme === 'mermaids' ||
           loaded.config.theme === 'cars')) {
        return loaded.config.theme;
      }
    } catch (e) {}
    var t = root.document && root.document.body &&
      root.document.body.dataset.theme;
    return (t === 'mermaids' || t === 'cars') ? t : null;
  }

  /* The pair's names, from the theme vocabulary: the
   * encoding name is the world's objects → Number, the
   * decoding name its inverse, and the section note counts
   * the world's objects. Pure in the theme — the live
   * repaints inside create() are built from these. */
  function nameFor(op, theme) {
    var v = root.ThemeVocab.forTheme(theme);
    return op === 'encoding'
      ? v.thingsTitle + ' → Number'
      : 'Number → ' + v.thingsTitle;
  }
  function noteFor(theme) {
    return 'Numbers in this range take turns. The game counts the ' +
      root.ThemeVocab.forTheme(theme).things + '.';
  }

  function create(deps) {
    var el = deps.el, opRow = deps.opRow, opSection = deps.opSection,
      switchInput = deps.switchInput, syncBridge = deps.syncBridge,
      rangeFieldset = deps.rangeFieldset, read = deps.read,
      write = deps.write;

    /* The pair's names follow the family's world, in the
     * world's own words: the nouns come from the theme
     * vocabulary (theme-vocab.js), the one declaration —
     * never a string of this module's. A settings panel that
     * names one world's objects to a family in the other was
     * part of the 2026-12-29 theme leak; applyWorld() below
     * re-reads the vocabulary when the family toggles the
     * world in this same panel, so the names can never go
     * stale behind the toggle. */
    var worldNow = familyWorld();
    var themedRows = {};
    var noteEl = null;
    function applyWorld(theme) {
      worldNow = (theme === 'mermaids' || theme === 'cars')
        ? theme : worldNow;
      ['encoding', 'decoding'].forEach(function (op) {
        var rec = themedRows[op];
        if (!rec) return;
        var name = nameFor(op, worldNow);
        rec.nameNode.textContent = name + ' ';
        rec.input.setAttribute('aria-label', name + ' on or off');
        group.setLabel(rec.item, name);
      });
      if (noteEl) noteEl.textContent = noteFor(worldNow);
    }

    function sessionOverride() {
      if (!/^\/test\//.test(root.location.pathname || '')) return false;
      var hash = root.location.hash || '';
      if (hash.charAt(0) !== '#') return false;
      try { return new URLSearchParams(hash.slice(1)).get('countQuest') === 'session'; }
      catch (e) { return false; }
    }
    /* ----- Counting: the pair inside Numbers -----
     * The world's objects → Number (encoding) and Number →
     * the world's objects (decoding), named from the theme
     * vocabulary for the family's world,
     * each with the Numbers range grammar (the Addition
     * fieldset cloned and re-keyed, exactly like Subtraction's)
     * and a sync bridge between them, the category's own
     * conventions carried to the pair. Defaults 0–10 live in
     * the store; the game counts the numbers in the span. */

    /* The pair's ranges: the kit's one clone builder, re-keyed
     * per operation (the same builder Subtraction uses), with
     * Counting's range declaration (module scope, above). */
    function buildCountRange(prefix) {
      return deps.cloneRange(rangeFieldset, prefix, COUNT_RANGE);
    }

    var countRanges = {};
    var countExamples = {};
    function renderCountExamples() {
      var CB = root.CountingBank;
      if (!CB || !CB.examplesLine) return;
      var r = read();
      ['encoding', 'decoding'].forEach(function (op) {
        var node = countExamples[op];
        if (node) node.textContent = CB.examplesLine(r.counting[op]);
      });
    }

    function wireCountRange(prefix, clone, op) {
      if (!root.DualRange) return;
      var handles = {}, outputs = {};
      Array.prototype.slice.call(clone.querySelectorAll('[data-' + prefix + '-handle]'))
        .forEach(function (h) { handles[h.dataset[prefix + 'Handle']] = h; });
      Array.prototype.slice.call(clone.querySelectorAll('[data-' + prefix + '-output]'))
        .forEach(function (o) { outputs[o.dataset[prefix + 'Output']] = o; });
      countExamples[op] = clone.querySelector('[data-' + prefix + '-examples]');
      var range = root.DualRange.create({
        line: clone.querySelector('[data-' + prefix + '-range-line]'),
        fill: clone.querySelector('.range-fill'),
        handles: handles, outputs: outputs
      }, {
        min: 0, max: 100, pageStep: 10,
        upperFloor: function () { return 0; },
        get: function () { return read().counting[op]; },
        onChange: function (which, value) {
          var r = read();
          r.counting[op][which] = value;
          write(r);
          if (countRanges[op]) countRanges[op].sync(r.counting[op]);
          if (read().sync.counting) {
            var other = op === 'encoding' ? 'decoding' : 'encoding';
            var r2 = read();
            r2.counting[other] = { lower: r.counting[op].lower, upper: r.counting[op].upper };
            write(r2);
            if (countRanges[other]) countRanges[other].sync(r2.counting[other]);
          }
          renderCountExamples();
        }
      });
      if (range) range.sync(read().counting[op]);
      countRanges[op] = range;
    }

    /* The Counting operations group: the pair, declared as
     * items of the kit's one toggle-group contract — the
     * guard, the off lines and the refusal note are the
     * mechanism's, not this module's. */
    var group = deps.createToggleGroup({ noteText: 'One part stays on.' });
    function countOpRow(name, sub, op) {
      var row = opRow(name, sub);
      var input = switchInput('data-count-op-toggle', op, read().countOperations[op]);
      input.setAttribute('aria-label', name + ' on or off');
      var item = group.addItem({ id: 'count-' + op, label: name,
        isOn: function () { return !!read().countOperations[op]; },
        setOn: function (on) {
          var r = read(); r.countOperations[op] = on; write(r);
        } });
      group.bind(input, item);
      row.appendChild(input);
      /* The themed surfaces of this row, for applyWorld():
       * the name's text node (the sub-label span rides
       * after it, untouched), the switch's aria-label and
       * the group item's label (its off line follows). */
      var nameSpan = row.querySelector('.parent-op-name');
      themedRows[op] = { nameNode: nameSpan && nameSpan.firstChild,
        input: input, item: item };
      return { row: row, item: item };
    }
    function countSection(name, sub, op, clone) {
      var part = countOpRow(name, sub, op);
      var section = opSection(part.row, clone);
      group.chrome(part.item, section, part.row);
      return section;
    }

    function syncNow() {
      var cr = read();
      cr.counting.decoding = { lower: cr.counting.encoding.lower,
        upper: cr.counting.encoding.upper };
      write(cr);
      if (countRanges.decoding) countRanges.decoding.sync(cr.counting.decoding);
      renderCountExamples();
    }

    var countEncClone = buildCountRange('countenc');
    var countDecClone = buildCountRange('countdec');
    wireCountRange('countenc', countEncClone, 'encoding');
    wireCountRange('countdec', countDecClone, 'decoding');
    noteEl = el('p', 'parent-wq-note', noteFor(worldNow));
    var nodes = [
      countSection(nameFor('encoding', worldNow), '(encoding)', 'encoding', countEncClone),
      syncBridge('counting'),
      countSection(nameFor('decoding', worldNow), '(decoding)', 'decoding', countDecClone),
      noteEl
    ];
    function syncRanges() {
      ['encoding', 'decoding'].forEach(function (op) { if (countRanges[op]) countRanges[op].sync(read().counting[op]); });
    }

    return { nodes: nodes, sessionOverride: sessionOverride(),
      syncNow: syncNow, renderExamples: renderCountExamples,
      renderOps: group.render, applyWorld: applyWorld, syncRanges: syncRanges };
  }

  root.CountingSettingsUI = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
