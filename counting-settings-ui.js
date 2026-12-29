/* Counting settings UI — Count Solve's pair inside the
 * Numbers category of Parental Settings, as a factory over
 * the panel's shared pieces (settings-ui-kit.js) and the
 * settings store, the QuestDom pattern: Cars -> Number
 * (encoding) and Number -> Cars (decoding), each with the
 * Numbers range grammar and a sync bridge between them,
 * the category's own conventions carried to the pair. The
 * store record (word-quest-settings.js) owns the counting
 * fields; this module owns only their presentation and
 * wiring. Its placement link carries its own fragment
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

    function buildCountRange(prefix) {
      if (!rangeFieldset) return el('div');
      var clone = rangeFieldset.cloneNode(true);
      clone.removeAttribute('data-range-fieldset');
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

    function countOpRow(name, sub, op) {
      var row = opRow(name, sub);
      var input = switchInput('data-count-op-toggle', op, read().countOperations[op]);
      input.setAttribute('aria-label', name + ' on or off');
      input.addEventListener('change', function () {
        var r = read();
        r.countOperations[op] = input.checked;
        write(r);
      });
      row.appendChild(input);
      return row;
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
      el('p', 'parent-wq-label', 'Counting'),
      opSection(countOpRow('Cars → Number', '(encoding)', 'encoding'), countEncClone),
      syncBridge('counting'),
      opSection(countOpRow('Number → Cars', '(decoding)', 'decoding'), countDecClone),
      el('p', 'parent-wq-note',
        'Numbers in this range take turns. The game counts the cars.')
    ];
    return { nodes: nodes, sessionOverride: sessionOverride(),
      syncNow: syncNow, renderExamples: renderCountExamples };
  }

  root.CountingSettingsUI = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
