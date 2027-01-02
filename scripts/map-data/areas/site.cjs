'use strict';
/* Test-map registration data — the site area.
 *
 * MAP DATA (contract-first Step 2, 2026-12-31): pure data, no
 * functions — the map lock proves every map-data module exports
 * function-free data, and scripts/test-map.cjs (LOGIC) is the only
 * reader. A change to this file is a contract-DATA change: it
 * selects the scope the selector's data-file table declares
 * for it — never the full inventory; a change to the selector
 * logic itself (scripts/test-map.cjs) selects FULL, forever.
 */

const AREA = {
    prefixes: [],
    files: [
      'index.html', 'games.html', 'games.js', 'profiles.js',
      'word-quest-settings.js',
      'settings-ui-kit.js', 'counting-settings-ui.js', 'settings-op-sections.js',
      'shapes-settings-ui.js',
      'solve-session.js', 'parent-games.js',
      'subject-badges.js',
      'parent-settings.js', 'dual-range.js', 'age-presets.js', 'parent-age.js',
      'adult-nav.css', 'adult-nav.js',
      'brand-footer.css', 'brand-footer.js', 'resize-observers.js', 'install.css',
      'install.html', 'install.js', 'privacy.html', 'no-zoom.js',
      'theme-switch.js', 'theme-vocab.js', 'play-controls.js', 'counting-worlds.css',
      'theme-resolver.js', 'theme-bundle-cars.js', 'theme-bundle-mermaids.js',
      'theme-bundle-shared.js', 'theme-runtime.js', 'theme-exception-registry.cjs',
      'mathachoo-harmony.css', 'storybook.css', 'telemetry.js',
      'telemetry-ui.js', 'telemetry-registry.js', 'release-check.js',
      'app-icon-192.png', 'app-icon-512.png',
      'app-icon-maskable-512.png', 'apple-touch-icon.png',
      'favicon.ico', 'mathachoo-brand.svg', 'site.webmanifest',
      'screenshot-wide.png', 'screenshot-narrow.png',
      'og-image.png',
    ],
    suites: [
      'adult-nav.test.cjs', 'brand-footer.test.cjs',
      'resize-observers.test.cjs',
      'floor-absence.test.cjs',
      'branding.test.cjs', 'install.test.cjs',
      'level-picker.test.cjs', 'parent-config.test.cjs',
      'parent-settings-first-visit.test.cjs',
      'profiles.test.cjs', 'profiles-quest.test.cjs',
      'profiles-junk.test.cjs',
      'theme-switch.test.cjs', 'test-themes.cjs', 'no-zoom.test.cjs',
      'play-capacity.test.cjs',
      'navigation-terminology.test.cjs', 'visual-harmony.test.cjs',
      'interaction-grammar.test.cjs', 'environment.test.cjs',
      'release-check.test.cjs', 'telemetry.test.cjs',
      'telemetry-allowlist.test.cjs', 'banner-next-whites.test.cjs',
      'porcelain-controls.test.cjs', 'road-scene.test.cjs',
      'startup-resilience.test.cjs', 'waiting-room.test.cjs',
      'pressable-contract.test.cjs',
      'selector-geometry.test.cjs', 'storage-registry.test.cjs',
      'gate-clear.test.cjs', 'song-list.test.cjs',
      'quest-clip-preload.test.cjs', 'audio-preload.test.cjs',
      'durable-restore.test.cjs', 'stuck-next-recovery.test.cjs',
      'little-treasures.test.cjs', 'unified-solve.test.cjs',
      'solve-subtitle.test.cjs', 'solve-handoff.test.cjs',
      'word-quest-settings.test.cjs', 'word-quest-settings-harmony.test.cjs',
      'word-quest-settings-games.test.cjs', 'settings-groups.test.cjs',
      'age-presets.test.cjs', 'age-band-scheduler.test.cjs',
      'word-quest-integration.test.cjs', 'counting-settings.test.cjs',
      'theme-nouns.test.cjs', 'dual-range.test.cjs',
    ],
    gates: ['telemetry'],
    // integration suites: navigation-terminology, visual-harmony,
    // environment (they enumerate/boot the whole page set).
  };

// Top-level-allowed entries whose silo this is (the gate's
// allowed list is assembled from every area file + shared.cjs).
const TOP_LEVEL_ALLOWED = [
// (a) Pin-blocked pages: public URLs, pinned verifier + assembler
  // name them at the slice root.
  { file: 'index.html', reason: 'pin-blocked: the home page — public URL; pinned verifier enumerates root pages and pinned assembler sitemap names it at root' },
{ file: 'games.html', reason: 'pin-blocked: public page URL; pinned verifier requires it at the slice root' },
{ file: 'install.html', reason: 'pin-blocked: the shareable public install URL; pinned assembler sitemap names it at root' },
{ file: 'privacy.html', reason: 'pin-blocked: public page URL; pinned assembler sitemap names it at root' },
// (a) Pin-blocked root contract assets.
  { file: 'site.webmanifest', reason: 'pin-blocked: manifest at the root URL; pinned verifier checks it at the slice root' },
{ file: 'app-icon-192.png', reason: 'pin-blocked: manifest icon at a root URL; pinned verifier checks it at the slice root' },
{ file: 'app-icon-512.png', reason: 'pin-blocked: manifest icon at a root URL, part of the pinned root contract' },
{ file: 'app-icon-maskable-512.png', reason: 'pin-blocked: manifest icon at a root URL, part of the pinned root contract' },
{ file: 'apple-touch-icon.png', reason: 'pin-blocked: icon served from the root URL by platform convention; the pinned verifier enumerates root assets' },
{ file: 'favicon.ico', reason: 'pin-blocked: icon served from the root URL by platform convention; the pinned verifier enumerates root assets' },
{ file: 'og-image.png', reason: 'pin-blocked: referenced by absolute public URL (og:image); moving it is part of the pinned root contract' },
{ file: 'screenshot-wide.png', reason: 'pin-blocked: manifest screenshot at a root URL; pinned verifier checks it at the slice root' },
{ file: 'screenshot-narrow.png', reason: 'pin-blocked: manifest screenshot at a root URL; pinned verifier checks it at the slice root' },
{ file: 'release-check.js', reason: 'pin-blocked: pinned verifier checks it at the slice root; every page loads it at that path' },
{ file: 'resize-observers.test.cjs', reason: 'site silo suite: root with every other site suite, co-located with its subject (the named ResizeObserver registry and its no-raw-observer guard)' },
{ file: 'parent-settings-first-visit.test.cjs', reason: 'site silo suite (Parental settings restructure + first-visit direction, 2026-12-27): root until the dedicated site silo move, with every other gate suite' },
{ file: 'profiles-junk.test.cjs', reason: 'site silo suite (the normalizeConfig junk-input contract attack — generated and legacy-fixture inputs, output contract, idempotence, save/load round-trip): root until the dedicated site silo move, with every other site suite' },
{ file: 'settings-ui-kit.js', reason: 'site silo subject at the root: the Parental Settings panel\u2019s shared UI pieces (element builder, switch, badge, category card, operation row/section, sync bridge) as one factory, loaded by index.html and games.html at the slice root path' },
{ file: 'settings-op-sections.js', reason: 'site silo subject at the root: the Arithmetic and Words operation-section builders for Parental Settings as one factory over the settings UI kit, loaded by index.html at the slice root path' },
{ file: 'shapes-settings-ui.js', reason: 'site silo subject at the root: Shape Solve\u2019s Parental Settings sections (the Shapes pair: find the shape, find the name) as one factory over the settings UI kit, loaded by index.html at the slice root path' },
{ file: 'theme-vocab.js', reason: 'site silo subject at the root: the themes\u2019 own vocabulary (each world\u2019s countable-object nouns — thing/things/thingsTitle) as one declaration, read by the Parental Settings copy that names the world\u2019s objects, loaded by index.html and games.html at the slice root path' },
{ file: 'theme-resolver.js', reason: 'site silo subject at the root: the ONE first-paint theme resolver (theme-consistency redesign, 2027-01-01) — dependency-free, reads only the parent configuration\u2019s theme; the assembler inlines its bytes verbatim at every page\u2019s <!--theme-resolver--> token, so it is never loaded by URL; a logic file of the theme contract (a change stays FULL)' },
{ file: 'theme-bundle-cars.js', reason: 'site silo subject at the root: the Cars theme bundle (theme-consistency redesign) — the world\u2019s symbols by role, nouns, scene, nav/picker art and celebration actors as one data declaration, loaded by every page that can paint the world; data file of the theme contract' },
{ file: 'theme-bundle-mermaids.js', reason: 'site silo subject at the root: the Mermaids theme bundle (theme-consistency redesign) — the world\u2019s symbols by role, nouns, scene, nav/picker art and celebration actors as one data declaration, loaded by every page that can paint the world; data file of the theme contract' },
{ file: 'theme-bundle-shared.js', reason: 'site silo subject at the root: the shared theme bundle (theme-consistency redesign) — the celebration actors at home in both worlds, as one data declaration; data file of the theme contract' },
{ file: 'theme-runtime.js', reason: 'site silo subject at the root: the theme runtime (theme-consistency redesign) — resolves bundle data BY ROLE (sym/noun/scene/navArt/actors) for the resolver\u2019s world, so consumers name roles, never symbol ids; member of the theme contract' },
{ file: 'theme-exception-registry.cjs', reason: 'site silo subject at the root: the theme confinement exception registry (theme-consistency redesign) — every world literal outside the bundles/resolver is claimed here or fails theme-leak-guard \u00a75; data file of the theme contract' },
{ file: 'theme-nouns.test.cjs', reason: 'site silo suite (the theme-noun guard: settings copy reads the world\u2019s nouns from theme-vocab.js and follows the world toggle live): root until the dedicated site silo move, with every other site suite' },
{ file: 'solve-session.js', reason: 'site silo subject (the picker capability registry and the unified Solve session plan, loaded by the game list, the gate, and the Solve pages at the slice root): root until the dedicated site silo move' },
{ file: 'parent-games.js', reason: 'site silo subject (the Parental Settings Games list (per-game toggles over derived eligibility), Subjects row chips and Solve description — gate only, driven by word-quest-settings.js at the slice root beside it): root until the dedicated site silo move' },
{ file: 'unified-solve.test.cjs', reason: 'site silo suite (the unified Solve picker: the capability-registry truth table, the one Solve card and its art, and the session plan dealing): root until the dedicated site silo move, with every other site suite' },
{ file: 'solve-subtitle.test.cjs', reason: 'site silo suite (the Solve card subtitle composition from the capability registry — split from unified-solve.test.cjs at the size cap): root until the dedicated site silo move, with every other site suite' },
{ file: 'word-quest-settings.js', reason: 'site silo subject (the Word Solve settings store — the parent config\u2019s wordQuest section — + its Parental Settings Words block, loaded by the gate, the game list and the Word Solve page at the slice root): root until the dedicated site silo move' },
{ file: 'subject-badges.js', reason: 'site silo subject (the Parental Settings subject badges — pure SVG glyph-circle builders consumed only by word-quest-settings.js, loaded by the gate at the slice root beside it): root until the dedicated site silo move' },
{ file: 'word-quest-settings.test.cjs', reason: 'site silo suite (the Words category in Parental Settings + the persisted settings store): root until the dedicated site silo move, with every other site suite' },
{ file: 'word-quest-integration.test.cjs', reason: 'site silo suite (Word Solve integrated: config migration, settings persistence across pages, and the words-only acceptance flow): root until the dedicated site silo move, with every other site suite' },
{ file: 'word-quest-settings-harmony.test.cjs', reason: 'site silo suite (the Parental Settings harmonization pins — harmony tokens, bridge form, Words default-off, EXPERIMENTAL tag — split from word-quest-settings.test.cjs at the size cap): root until the dedicated site silo move' },
{ file: 'word-quest-settings-games.test.cjs', reason: 'site silo suite (the Subjects row, the derived Games list, and the last-subject guard — split from word-quest-settings.test.cjs at the size cap): root until the dedicated site silo move' },
{ file: 'settings-groups.test.cjs', reason: 'site silo suite (the unified toggle-group contract — fixture-item property, the one notice colour token, the Numbers→Arithmetic+Counting legacy migration): root until the dedicated site silo move' },
{ file: 'dual-range.js', reason: 'site silo subject (the shared two-ended range slider every Parental Settings range runs on, loaded by the gate at the slice root beside parent-settings.js): root until the dedicated site silo move' },
{ file: 'dual-range.test.cjs', reason: 'site silo suite (the shared range slider mechanism — integer latching, clamping, keyboard): root until the dedicated site silo move, with every other site suite' },
{ file: 'age-presets.js', reason: 'site silo subject at the root: the Parental Settings age presets — the one age-to-settings table, its span merge and the derived lit-state derivation, as a pure module loaded by index.html at the slice root path' },
{ file: 'parent-age.js', reason: 'site silo subject at the root: the Parental Settings age section wiring (the age chips, the one-write preset application, the derived re-render and the /test/ age state links), loaded by index.html at the slice root path' },
{ file: 'age-presets.test.cjs', reason: 'site silo suite (the age presets: the table against both stores\u2019 validators, the span merge, the derived lit state, and the panel drive — tap an age, the settings below move; change one, Custom): root until the dedicated site silo move, with every other site suite' },
];

module.exports = { area: AREA, topLevelAllowed: TOP_LEVEL_ALLOWED };
