'use strict';
/* Settings operation sections — the Arithmetic pair's and
 * the Words pair's section builders for Parental Settings,
 * as a factory over the panel's shared pieces
 * (settings-ui-kit.js) and the settings store, the
 * CountingSettingsUI pattern. Each pair's two switches are
 * items of the pair's own toggle group — the kit's one group
 * contract, which gives them their off-state lines and
 * their at-least-one guard ("One part stays on.").
 * Arithmetic's switches write the quest operations (the
 * panel's live config); Words' write the wordQuest record.
 * Extracted from word-quest-settings.js when the Shapes
 * card brought that file to its size cap: the builders are
 * one mechanism, declared once, here. */
(function (root) {
  function create(deps) {
    var read = deps.read, write = deps.write;

    var arithmeticGroup = deps.createToggleGroup({ noteText: 'One part stays on.' });
    function arithmeticSection(op, label, rangeEl) {
      var row = deps.numbersOpRow(op);
      var section = deps.opSection(row, rangeEl);
      var item = arithmeticGroup.addItem({ id: op, label: label,
        isOn: function () { return deps.questOperations()[op] !== false; },
        setOn: function (on) { deps.writeQuestOperation(op, on); } });
      arithmeticGroup.chrome(item, section, row);
      arithmeticGroup.bind(row.querySelector('[data-operation]'), item);
      return section;
    }

    var wordsGroup = deps.createToggleGroup({ noteText: 'One part stays on.' });
    function wordsOpSection(name, sub, op, rangeEl) {
      var row = deps.opRow(name, sub);
      var input = deps.switchInput('data-op-toggle', op, read().operations[op]);
      input.setAttribute('aria-label', name + ' on or off');
      var item = wordsGroup.addItem({ id: op, label: name,
        isOn: function () { return !!read().operations[op]; },
        setOn: function (on) {
          var r = read(); r.operations[op] = on; write(r);
        } });
      wordsGroup.bind(input, item);
      row.appendChild(input);
      var section = deps.opSection(row, rangeEl);
      wordsGroup.chrome(item, section, row);
      return section;
    }

    /* Re-sync both groups' switches and off lines from the
     * stores — the refresh an outside writer (the age
     * presets) needs, in the groups' own mechanism. */
    function renderGroups() {
      arithmeticGroup.render();
      wordsGroup.render();
    }

    return { arithmeticSection: arithmeticSection, wordsOpSection: wordsOpSection,
      renderGroups: renderGroups };
  }

  root.SettingsOpSections = { create: create };
})(typeof window === 'undefined' ? globalThis : window);
