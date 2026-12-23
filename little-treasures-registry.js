/* Little Treasures shared icon registry.
 *
 * The canonical artwork in art/little-treasures/ is generated into
 * disjoint consumer subsets (holiday, controls, quest). Each subset
 * registers its sprite here, into this one object, so a page pays
 * only for the symbols it can actually show while every consumer
 * keeps the same LittleTreasures.html/icon/has contract.
 *
 * Registration is idempotent per subset and merges names in place:
 * code that captured window.LittleTreasures before a later subset
 * arrived still sees the later names through has(). Each subset gets
 * its own holder element, so subsets can arrive in any order without
 * one subset's injection suppressing another's.
 */
(function (root) {
  'use strict';
  if (root.LittleTreasures && root.LittleTreasures.register) return;

  var names = [];
  var known = Object.create(null);
  var subsets = Object.create(null);

  function symbolId(name) {
    return 'lt-' + String(name).replace(/\//g, '-');
  }
  function has(name) { return !!known[name]; }
  /* Actual availability, as opposed to registry membership: a
   * subset can be registered while its sprite holder never
   * injected (or was removed), and then has() is true while
   * every <use> of the name renders blank. available() counts a
   * name only when its symbol is really in the document. */
  function available(name) {
    if (!known[name] || !root.document || !root.document.getElementById) {
      return false;
    }
    return !!root.document.getElementById(symbolId(name));
  }
  function html(name, className) {
    return '<svg class="lt-icon' + (className ? ' ' + className : '') +
      '" aria-hidden="true" focusable="false"><use href="#' +
      symbolId(name) + '"></use></svg>';
  }
  function icon(name, className) {
    var wrap = root.document.createElement('span');
    wrap.innerHTML = html(name, className);
    return wrap.firstElementChild;
  }
  function injectSubset(id) {
    var subset = subsets[id];
    if (!subset || !root.document || !root.document.body) return;
    var holderId = 'lt-sprite-' + id;
    if (root.document.getElementById(holderId)) return;
    var holder = root.document.createElement('div');
    holder.id = holderId;
    holder.setAttribute('aria-hidden', 'true');
    holder.innerHTML = subset.sprite;
    root.document.body.insertBefore(holder, root.document.body.firstChild);
  }
  function inject() {
    for (var id in subsets) injectSubset(id);
  }
  function register(id, sprite, subsetNames) {
    if (!id || subsets[id]) return;
    subsets[id] = { sprite: sprite, names: subsetNames.slice() };
    subsetNames.forEach(function (name) {
      if (!known[name]) {
        known[name] = true;
        names.push(name);
      }
    });
    injectSubset(id);
  }

  function unregister(id) {
    const subset = subsets[id];
    if (!subset) return;
    delete subsets[id];
    root.document.getElementById('lt-sprite-' + id)?.remove();
    // Subsets form a disjoint partition. Preserve the public array identity.
    for (const name of subset.names) {
      delete known[name];
      names.splice(names.indexOf(name), 1);
    }
  }

  root.LittleTreasures = {
    unregister: unregister,
    html: html,
    icon: icon,
    has: has,
    available: available,
    names: names,
    inject: inject,
    register: register
  };

  if (root.document && !root.document.body) {
    root.document.addEventListener('DOMContentLoaded', inject);
  }
})(typeof self !== 'undefined' ? self : this);
