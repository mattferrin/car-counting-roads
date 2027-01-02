'use strict';
/* Theme confinement exception registry (theme-consistency
 * redesign, 2027-01-01). The rule: world literals — the four
 * object symbol ids (#car-blue, #car-gold, #mermaid-teal,
 * #mermaid-pink, bare or as <use> refs), constructed symbol
 * names ('car-' + …, 'mermaid-' + …), the world labels
 * ("Ayan's Car World" / "Aliya's Mermaid World"), the mermaid
 * artwork path (art/classic-e-mermaid.png), and worlds/*
 * icon-namespace keys — live ONLY in the theme bundle files
 * and the theme resolver. World nouns inside static HTML
 * attribute values (aria-label / alt / title / meta content)
 * are confined by the same rule — that class hid the twins'
 * static "Peek at the cars" placeholder until the 2027-01-02
 * follow-up closed it. Every other hit in shipped code,
 * markup, styles or data registries must be claimed by one of
 * the entries below, and every entry must claim at least one
 * live hit (shrink-not-grow in both directions, the
 * storage-registry rule): theme-leak-guard.test.cjs §5 fails
 * on an unclaimed hit AND on a stale entry.
 *
 * Entry shape: { id, surface, owner, classes, files, reason }.
 * classes names the literal classes the entry claims (see the
 * guard's PATTERNS); files are repo-root-relative paths whose
 * hits of those classes the entry claims. */
const ENTRIES = [
  {
    id: 'E1', surface: 'game-list picker artwork', owner: 'games/picker',
    classes: ['use-ref', 'mermaid-png'], files: ['games.html'],
    reason: 'Choosing between worlds necessarily shows both: the picker card art carries the gold car <use> and the Classic E mermaid image side by side. The configured world\'s Play link is the only one rendered (games.js hides the other; counting-worlds.css hides it from first paint under the resolver\'s body stamp). The links themselves carry no theme parameter — the destination resolver reads Parental Settings.'
  },
  {
    id: 'E2', surface: 'gate world art + Parental Settings toggle', owner: 'Parental Settings',
    classes: ['use-ref', 'mermaid-png'], files: ['index.html'],
    reason: 'The gate IS the source of truth\'s home: its splash/gate art shows both worlds and the Parental Settings world toggle offers both. Visibility follows the configured world (parent-settings.js applyTheme); with no world configured, neither art shows and Play stays disabled until a parent chooses.'
  },
  {
    id: 'E3', surface: 'hidden <symbol> defs of both worlds', owner: 'page HTML',
    classes: ['quoted-sym', 'mermaid-png'],
    files: ['addition-quest.html', 'cancellation-quest.html', 'count-quest.html',
      'word-quest.html', 'shape-quest.html', 'free-play.html', 'games.html', 'index.html'],
    reason: 'Nothing renders until a <use> references a def; pages must carry both worlds\' defs because the resolver\'s verdict is only known at runtime. The guard pins the USES (rendered absence), never the defs. The mermaid defs embed the Classic E image, hence the artwork path inside them.'
  },
  {
    id: 'E4', surface: 'pattern palette worlds/* units', owner: 'pattern system',
    classes: ['worlds-key'], files: ['pattern-units.js'],
    reason: 'The Little Treasures pattern palette (shell/rocket/dolphin/car/…) is a fixed palette decoupled from the exercise theme by design (Matt, 2026-12-25); changing its keys breaks saved pattern cores. P7 by design: the tray always contains its car icon among the ten, in both worlds.'
  },
  {
    id: 'E5', surface: 'install page brand hero', owner: 'install page',
    classes: ['quoted-sym', 'use-ref', 'mermaid-png'], files: ['install.html'],
    reason: 'A deliberate whole-app brand surface for grown-ups installing the app: van and mermaid side by side, neutral brand colours. Adult surface, never a child play surface.'
  },
  {
    id: 'E6', surface: 'worlds/* icon-namespace keys in data registries', owner: 'icon registry',
    classes: ['worlds-key'],
    files: ['little-treasures.js', 'little-treasures-quest.js', 'power-of-ten.js',
      'art/little-treasures/manifest.json'],
    reason: 'Icon NAMES in the shared Little Treasures namespace (lt-worlds-*), not theme selection; the namespace is mostly world-neutral and shared with non-theme art. The actor→world mapping that uses these names lives in the theme bundles.'
  },
  {
    id: 'E7', surface: 'privacy page car-gold def', owner: 'adult surfaces',
    classes: ['quoted-sym'], files: ['privacy.html'],
    reason: 'Adult-only standalone page: it carries the gold car def so adult-nav\'s overlay Back can render the bundle navArt role there. The artwork itself is chosen from the bundle at runtime (adult-nav.js names no symbol); the def is registered until the defs treatment (E3) covers standalone pages.'
  },
  {
    id: 'E8', surface: 'celebration preview page', owner: 'dev preview',
    classes: ['quoted-sym', 'mermaid-png', 'use-ref'], files: ['quest-celebration-preview.html'],
    reason: '/test/ dev surface that exists to show both worlds\' celebrations side by side; never a child surface. The use-ref claim (added 2027-01-02, the answered-boxes audition rounds): the page\'s showcased answered cells RENDER the worlds\' artwork — the Count cells stand their counted gold cars — which is the page\'s declared purpose, not a leak into a child surface.'
  },
  {
    id: 'E9', surface: 'startup-recovery Back', owner: 'startup guard',
    classes: [], files: [],
    reason: 'Standing entry with NO literal hits, by design: the startup-recovery Back is a plain text link by contract (startup-resilience.test.cjs pins its exact markup) and carries no artwork of either world. Registered so a future artwork addition to that surface is a deliberate registry change, not a silent scan hit. The guard asserts this entry claims zero hits.'
  },
  {
    id: 'E10', surface: 'the theme resolver\'s first-paint symbol table', owner: 'theme resolver',
    classes: ['use-ref'], files: ['theme-resolver.js'],
    reason: 'window.__themeSyms: the resolved world\'s symbol refs for startup surfaces that paint before the deferred bundle scripts load. Part of the resolver\'s declared vocabulary — the resolver is a source-of-truth file (it reads only the parent configuration); every later surface consumes the bundles by role instead.'
  },
  {
    id: 'E11', surface: 'the theme bundles themselves', owner: 'theme bundles',
    classes: ['use-ref', 'quoted-sym', 'world-label', 'mermaid-png', 'worlds-key'],
    files: ['theme-bundle-cars.js', 'theme-bundle-mermaids.js'],
    reason: 'The two bundle files are where world literals BELONG: symbol ids by role (ones/tens/accent), the world labels, nouns, scenes, nav/picker art (kind + ref) and the celebration actor sets. Confinement exists to keep every other file free of what these two declare.'
  },
  {
    id: 'E12', surface: 'both-worlds meta and brand-image copy in page attributes', owner: 'page <head> copy',
    classes: ['html-noun-attr'], files: ['count-quest.html', 'index.html'],
    reason: 'Meta descriptions and the social-image alt text name BOTH worlds neutrally ("count the cars or mermaids"; the brand image shows a car and a mermaid meeting at an equation): adult-facing search/social copy that asserts no world and is never rendered as a child\'s world. A single-world noun in a page attribute is NOT covered by this entry — it is an unclaimed hit and fails the guard.'
  }
];

module.exports = { ENTRIES };
