/* Counting settings UI — the Counting category's pair in
 * Parental Settings, as a factory over the panel's shared
 * pieces (settings-ui-kit.js) and the settings store, the
 * QuestDom pattern: Cars -> Number (encoding) and Number ->
 * Cars (decoding), each with the Numbers range grammar and a
 * sync bridge between them. Counting is a subject of its own
 * (Matt, 2026-12-29, the early-education call: quantity
 * recognition is a distinct developmental strand from
 * Arithmetic), so these sections fill the Counting category
 * card, and their two switches are items of the Counting
 * toggle group — the kit's one group contract, which gives
 * them their off-state lines and their at-least-one guard.
 * The store record (word-quest-settings.js) owns the
 * counting fields; this module owns only their presentation
 * and wiring. Its placement link carries its own fragment
 * (#countQuest=session), opening the panel exactly as the
 * Words one does. */
(function (root) {
  'use strict';

  function create(deps) {
    var el = deps.el;
    var opRow = deps.opRow;
    var opSection = deps.opSection;
    var switchInput = deps.switchInput;
    var syncBridge = deps.syncBridge;
    var rangeFieldset = deps.rangeFieldset;
    var read = deps.read;
    var write = deps.write;

    function sessionOverride() {
      if (!/^\/test\//.test(root.location.pathname || '')) return false;
      var hash = root.location.hash || '';
      if (hash.charAt(0) !== '#') return false;
      try { return new URLSearchParams(hash.slice(1)).get('countQuest') === 'session'; }
      catch (e) { return false; }
    }
    /* ----- Counting: the pair inside Numbers -----
     * Cars → Number (encoding) and Number → Cars (decoding),
     * each with the Numbers range grammar (the Addition
     * fieldset cloned and re-keyed, exactly like Subtraction's)
     * and a sync bridge between them, the category's own
     * conventions carried to the pair. Defaults 0–10 live in
     * the store; the game counts the numbers in the span. */

    /* Counting's range declaration: the "Numbers they'll see"
     * legend is the whole copy — NO explanatory text (Matt,
     * 2026-12-29: for counting the numbers are what you count;
     * the between-two-numbers / answers-below-the-higher text
     * is Arithmetic's range contract, accidentally copied here
     * by cloning). Declared explicitly so the clone builder
     * strips the template's explanation rather than inheriting
     * another subject's. */
    var COUNT_RANGE = { explanation: null };

    /* The pair's ranges: the kit's one clone builder, re-keyed
     * per operation (the same builder Subtraction uses). */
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
    var nodes = [
      countSection('Cars → Number', '(encoding)', 'encoding', countEncClone),
      syncBridge('counting'),
      countSection('Number → Cars', '(decoding)', 'decoding', countDecClone),
      el('p', 'parent-wq-note',
        'Numbers in this range take turns. The game counts the cars.')
    ];
    return { nodes: nodes, sessionOverride: sessionOverride(),
      syncNow: syncNow, renderExamples: renderCountExamples,
      renderOps: group.render };
  }

  root.CountingSettingsUI = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
