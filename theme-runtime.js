/* Theme Runtime — the logic half of the theme bundles
 * (theme-consistency redesign, 2027-01-01). The bundles
 * (theme-bundle-cars.js, theme-bundle-mermaids.js,
 * theme-bundle-shared.js) are data only and hold every world
 * literal; this file holds none: it resolves which bundle is in
 * force and serves it by role.
 *
 * Which bundle is in force comes from the theme resolver (the
 * assembler's first-paint inline): window.__theme, mirrored on
 * <body data-theme>. There is no fallback world here — when no
 * world is resolved, bundle() is null and callers that need a
 * world must not invent one (quest pages have already forwarded
 * to the gate by then).
 *
 * Render helpers take ROLE KEYS only ('ones', 'tens', 'accent'),
 * never symbol ids: sym(role) returns the bundle's { id, viewBox }
 * for the role, so a surface can neither name nor paint another
 * world's object. */
(function (root) {
  'use strict';

  function bundles() { return root.ThemeBundles || {}; }

  function theme() {
    if (typeof root.__theme === 'string') return root.__theme;
    var doc = root.document;
    return doc && doc.body ? doc.body.getAttribute('data-theme') : null;
  }

  function bundleFor(name) {
    var all = bundles();
    return name && all[name] && all[name].nouns ? all[name] : null;
  }

  function bundle() { return bundleFor(theme()); }

  var ROLE_KEYS = { ones: 'symOnes', tens: 'symTens', accent: 'symAccent' };

  /* The symbol datum for a role in the current world:
   * { id, viewBox } or null when no world is resolved. */
  function sym(role) {
    var b = bundle();
    var key = ROLE_KEYS[role];
    return b && key ? b[key] : null;
  }

  function symFor(name, role) {
    var b = bundleFor(name);
    var key = ROLE_KEYS[role];
    return b && key ? b[key] : null;
  }

  /* The '#id' reference form of a role's symbol, for <use href>. */
  function symRef(role) {
    var s = sym(role);
    return s ? '#' + s.id : '';
  }

  function noun(key) {
    var b = bundle();
    return b ? b.nouns[key] : '';
  }

  function tagged(list, world) {
    return (list || []).map(function (a) {
      var out = {};
      for (var k in a) out[k] = a[k];
      out.theme = world;
      return out;
    });
  }

  /* The celebration actor set for a world: its own bundle actors
   * plus the shared treasures, each tagged with its world exactly
   * as the old ACTORS table declared it. */
  function actorsFor(name) {
    var b = bundleFor(name);
    if (!b) return [];
    return tagged(b.actors, b.id).concat(tagged(bundles().sharedActors, 'both'));
  }

  /* Every actor in every world (id lookups span worlds). */
  function allActors() {
    var all = bundles();
    var out = [];
    Object.keys(all).forEach(function (key) {
      if (all[key] && all[key].actors) out = out.concat(tagged(all[key].actors, all[key].id));
    });
    return out.concat(tagged(all.sharedActors, 'both'));
  }

  /* The nav/picker art datum for the current world:
   * { kind: 'use'|'img', ref, viewBox? } — the two worlds' art are
   * different element kinds, so consumers build from kind + ref
   * and never branch on the world themselves. */
  function art(role) {
    var b = bundle();
    return b ? (role === 'picker' ? b.pickerArt : b.navArt) : null;
  }

  var api = {
    theme: theme,
    bundle: bundle,
    bundleFor: bundleFor,
    sym: sym,
    symFor: symFor,
    symRef: symRef,
    noun: noun,
    actorsFor: actorsFor,
    allActors: allActors,
    art: art
  };
  root.ThemeRuntime = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
