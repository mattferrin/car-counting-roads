'use strict';
/* Shapes settings UI — the Shapes category's pair in
 * Parental Settings, as a factory over the panel's shared
 * pieces (settings-ui-kit.js) and the settings store, the
 * CountingSettingsUI pattern: find the shape (Name → Shape)
 * and find the name (Shape → Name), each a switch in the
 * Shapes toggle group — the kit's one group contract, which
 * gives them their off-state lines and their at-least-one
 * guard ("One part stays on."). The store record
 * (word-quest-settings.js) owns the shapesOperations field;
 * this module owns only its presentation and wiring. Shapes
 * has no range: its span is the nine shapes themselves. */
(function (root) {
  function create(deps) {
    var el = deps.el, read = deps.read, write = deps.write;
    var group = deps.createToggleGroup({ noteText: 'One part stays on.' });

    function opSection(name, sub, op) {
      var row = deps.opRow(name, sub);
      var input = deps.switchInput('data-shape-op-toggle', op,
        read().shapesOperations[op]);
      input.setAttribute('aria-label', name + ' on or off');
      var item = group.addItem({ id: op, label: name,
        isOn: function () { return !!read().shapesOperations[op]; },
        setOn: function (on) {
          var r = read(); r.shapesOperations[op] = on; write(r);
        } });
      group.bind(input, item);
      row.appendChild(input);
      var section = deps.opSection(row, null);
      group.chrome(item, section, row);
      return section;
    }

    return { nodes: [
      opSection('Name → Shape', '(find the shape)', 'find-shape'),
      opSection('Shape → Name', '(find the name)', 'find-name'),
      el('p', 'parent-wq-note',
        'Nine shapes take turns, in order. The game counts their sides.')
    ], render: group.render };
  }

  /* The Shapes category card itself, sections included. */
  var live = null;
  function createCard(deps) {
    var card = deps.categoryCard('shapes', null, 'Shapes');
    live = create(deps);
    live.nodes.forEach(function (n) { card.body.appendChild(n); });
    return card.card;
  }

  /* Re-sync the Shapes switches from the store — the
   * refresh an outside writer (the age presets) needs. */
  function refresh() { if (live) live.render(); }

  root.ShapesSettingsUI = { create: create, createCard: createCard,
    refresh: refresh };
})(typeof window === 'undefined' ? globalThis : window);
