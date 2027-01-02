'use strict';
/* Contract scope — theme (theme-consistency redesign, 2027-01-01).
 *
 * MAP DATA: pure data, no functions — the map lock proves every
 * map-data module exports function-free data, and
 * scripts/test-map.cjs (LOGIC) is the only reader. A change to
 * this file is a contract-DATA change for this contract: it
 * selects this contract's suites, its registered areas and the
 * map lock — never the full inventory. A change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 *
 * The theme contract: Parental Settings is the only source of
 * truth for the world. The one resolver reads config.theme and
 * nothing else (?theme= and the twins' stored session theme are
 * dead inputs; no answer serves no world and forwards to the
 * gate). Surfaces consume the world as a bundle by role —
 * symbols (ones/tens/accent), nouns, panel scene, celebration
 * actors, palette hooks, navArt — through theme-runtime.js;
 * render helpers take role keys, never symbol ids; world
 * literals are confined to the two bundle files, the resolver,
 * and theme-exception-registry.cjs.
 *
 * Contract-first treatment, per the redesign: the bundle files
 * and the exception registry are DATA (below) — a change to one
 * selects this contract's suites plus the registered consumer
 * areas only. The resolver is LOGIC (below): it is inlined into
 * every page's first paint, so a change to it stays FULL,
 * fail-safe, forever — the wide treatment the design assigns
 * it. theme-runtime.js and theme-vocab.js are members: a change
 * selects their own scope plus this contract's suites.
 *
 * Fields: `dataFiles` are this contract's registry/data files in
 * the tree (a change to one selects `suites` + the suites of
 * `consumerAreas`); `logicFiles` carry the contract's checking
 * LOGIC (a change stays FULL, fail-safe); `suites` pin the
 * contract; `consumerAreas` are the map areas the contract
 * registers; `memberFiles` are the files whose behaviour the
 * contract pins (its registered surface) — a change to a member
 * selects the member's own scope plus this contract's `suites`.
 */

module.exports = {
  name: 'theme',
  dataFiles: [
    'theme-bundle-cars.js', 'theme-bundle-mermaids.js',
    'theme-bundle-shared.js', 'theme-exception-registry.cjs',
  ],
  logicFiles: ['theme-resolver.js'],
  suites: [
    'theme-leak-guard.test.cjs', 'theme-nouns.test.cjs',
    'test-themes.cjs',
  ],
  consumerAreas: ['site', 'twins'],
  memberFiles: [
    'theme-runtime.js', 'theme-vocab.js',
    'counting-presentation.js', 'counting-cars.js',
    'quest-celebration.js', 'celebration-fallback.js',
    'adult-nav.js', 'solve-party.js',
  ],
};
