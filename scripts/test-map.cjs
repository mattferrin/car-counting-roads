'use strict';
/* Test-selection map — LOGIC (contract-first Step 2, 2026-12-31).
 *
 * Pipeline model (Matt, 2026-12-25; see scripts/TESTING.md
 * "Pipeline gating"): there is a single inventory of suites and
 * gates. Pre-merge CI runs the subset of that inventory whose
 * scope a PR touches; post-merge CI on main runs the complete
 * inventory, in the same commands, before anything deploys to
 * /test/. Production promotion requires main's full-inventory run
 * green on the exact tree.
 *
 * DATA / LOGIC SPLIT (Step 2): every registration table this file
 * used to carry inline — the areas, the page tables, the workflow
 * inventory, the core scope and the contract scopes — now lives as
 * pure DATA under scripts/map-data/ (one file per area, per page,
 * per contract, plus shared tables). This file is the only reader
 * and the only logic: resolveFile / resolveChangeSet, the silo
 * gate and the docs class. The map lock proves every map-data
 * module exports function-free data, so data and logic can never
 * blur: a change under scripts/map-data/ is a contract-DATA change
 * (it selects the scope DATA_FILE_SCOPES below declares for it),
 * and a change to this file — or to any other selector/contract
 * LOGIC file — selects the FULL inventory, forever.
 *
 * CONTRACT-FIRST SELECTION (Step 2; Step 1, PR #394, measured the
 * design report-only on real history first):
 *   - a CORE file (CORE_SCOPE) covered by a contract selects the
 *     core suites + the suites of the contracts it participates
 *     in — NOT the page-load consumer suites the old page-loads
 *     rule added;
 *   - a contract DATA file (a registry or registry piece) selects
 *     that contract's suites + the suites of the areas it
 *     registers;
 *   - an ordinary file selects its claiming areas' suites (the
 *     page rule still applies to pages themselves) + the suites
 *     of any contract it is a member of;
 *   - a map-DATA file selects its declared scope (an area file its
 *     area, a contract file its contract, the core file the core
 *     scope) + the map lock suite;
 *   - selector/contract LOGIC, a full-suite-class file, an
 *     UNCOVERED core file, or an unmapped file selects FULL;
 *   - at the SET level, any subset-mode change set touching a
 *     shipped root source also selects the floor engine-age scan
 *     (floor-engine-age.test.cjs): the scan is whole-tree by
 *     subject — it reads every shipped root *.js source — so no
 *     area claim can scope it, and leaving it full-inventory-only
 *     let PRs #410/#414 carry post-floor patterns to main uncaught
 *     (2026-12-31). See resolveChangeSet.
 * Step 3 (2026-12-31) split the quest area into per-subject
 * consumer areas (word / count / shapes) plus the shared Solve
 * core that keeps the name quest: a subject file now selects its
 * subject's suites plus the contracts it participates in, and a
 * file loaded by another subject's page is cross-claimed in that
 * subject's area, so cross-subject loads stay covered. The Shape
 * page gained its PAGE_LOADS entry (it had none), booting its
 * shapes area like the other subject pages boot theirs.
 * The page-loads table is retained as data (the lock still pins
 * it to the pages) but selection no longer escalates through it:
 * a page's consumers are pinned by the contracts and area scopes
 * above, and the post-merge full inventory remains the backstop.
 * Step 4 (2027-01-01) split the quest remnant Step 3 left — the
 * shared Solve core's 106 suites — into its machinery families
 * (preview, pattern, audio, celebration, geometry, road,
 * session, twins, records; see scripts/map-data/areas/), each
 * family its own area, and re-registered the contracts that
 * named the remnant onto the families they actually consume:
 * the storage pieces' registrations are re-derived from their
 * members' new claims by the contract lock, exactly as before.
 * The twin pages boot the twins area. No selection logic
 * changed: the families are data, resolved by the same rules.
 *
 * FAIL-SAFE, by construction (enforced by affected-tests.test.cjs):
 *   - a changed file that resolves to nothing here selects the
 *     FULL inventory;
 *   - every tracked file must resolve here (area, directory rule,
 *     per-file exception, docs class, contract scope, map-data
 *     scope, or full-suite class) — a new unmapped file fails the
 *     lock suite.
 */
// ---------------------------------------------------------------------
// Data assembly. Every data module is required by its literal
// path: the assembly is greppable, a new data file must be wired
// here in the same change that adds it, and the hygiene gate's
// dead-file scan sees each module named. AREA_ORDER fixes the
// area iteration order the map has always used (claim order
// matters for reason strings only).
// ---------------------------------------------------------------------
const AREA_ORDER = [
  'addition', 'cancellation', 'counting',
  'preview', 'pattern', 'audio', 'celebration', 'geometry',
  'road', 'session', 'twins', 'records', 'word',
  'count', 'shapes', 'explore',
  'inverse', 'power', 'seasonal', 'site', 'tooling',
];
const AREA_DATA = {
  addition: require('./map-data/areas/addition.cjs'),
  cancellation: require('./map-data/areas/cancellation.cjs'),
  counting: require('./map-data/areas/counting.cjs'),
  preview: require('./map-data/areas/preview.cjs'),
  pattern: require('./map-data/areas/pattern.cjs'),
  audio: require('./map-data/areas/audio.cjs'),
  celebration: require('./map-data/areas/celebration.cjs'),
  geometry: require('./map-data/areas/geometry.cjs'),
  road: require('./map-data/areas/road.cjs'),
  session: require('./map-data/areas/session.cjs'),
  twins: require('./map-data/areas/twins.cjs'),
  records: require('./map-data/areas/records.cjs'),
  word: require('./map-data/areas/word.cjs'),
  count: require('./map-data/areas/count.cjs'),
  shapes: require('./map-data/areas/shapes.cjs'),
  explore: require('./map-data/areas/explore.cjs'),
  inverse: require('./map-data/areas/inverse.cjs'),
  power: require('./map-data/areas/power.cjs'),
  seasonal: require('./map-data/areas/seasonal.cjs'),
  site: require('./map-data/areas/site.cjs'),
  tooling: require('./map-data/areas/tooling.cjs'),
};
const AREAS = {};
const TOP_LEVEL_ALLOWED = [];
for (const name of AREA_ORDER) {
  AREAS[name] = AREA_DATA[name].area;
  TOP_LEVEL_ALLOWED.push(...AREA_DATA[name].topLevelAllowed);
}
const shared = require('./map-data/shared.cjs');
TOP_LEVEL_ALLOWED.push(...shared.TOP_LEVEL_ALLOWED);
const {
  DIRECTORY_RULES, FULL_SUITE_FILES, PER_FILE_EXCEPTIONS,
  GATES, TYPE_GATE_FILES, WORKFLOW_STEPS, NON_WORKFLOW_CHECKS,
  CONTRACT_LOGIC_FILES,
} = shared;

const PAGE_SUITES = require('./map-data/pages/shared.cjs').PAGE_SUITES;
const PAGE_LOADS = {
  'addition-quest.html': require('./map-data/pages/addition-quest.cjs'),
  'cancellation-quest.html': require('./map-data/pages/cancellation-quest.cjs'),
  'free-play.html': require('./map-data/pages/free-play.cjs'),
  'word-quest.html': require('./map-data/pages/word-quest.cjs'),
  'count-quest.html': require('./map-data/pages/count-quest.cjs'),
  'shape-quest.html': require('./map-data/pages/shape-quest.cjs'),
};

const CORE_SCOPE = require('./map-data/core.cjs').CORE_SCOPE;

// Contract scopes, in name order. A new contract is a new module
// here plus its line in this list — the contract-map lock fails
// if a contracts/ module exists that this list does not wire.
const CONTRACT_SCOPES = [
  require('./map-data/contracts/pattern.cjs'),
  require('./map-data/contracts/pressable-explore.cjs'),
  require('./map-data/contracts/pressable-gate-site.cjs'),
  require('./map-data/contracts/pressable-quest-twins.cjs'),
  require('./map-data/contracts/pressable-shared.cjs'),
  require('./map-data/contracts/pressable-subject-pages.cjs'),
  require('./map-data/contracts/quest-audio.cjs'),
  require('./map-data/contracts/quest-celebration.cjs'),
  require('./map-data/contracts/quest-geometry.cjs'),
  require('./map-data/contracts/quest-preview.cjs'),
  require('./map-data/contracts/quest-range.cjs'),
  require('./map-data/contracts/quest-songs.cjs'),
  require('./map-data/contracts/road.cjs'),
  require('./map-data/contracts/solve-framing.cjs'),
  require('./map-data/contracts/solve-planner.cjs'),
  require('./map-data/contracts/solve-stage.cjs'),
  require('./map-data/contracts/solve-submit.cjs'),
  require('./map-data/contracts/storage-consent.cjs'),
  require('./map-data/contracts/storage-parent-config.cjs'),
  require('./map-data/contracts/storage-quest-session.cjs'),
  require('./map-data/contracts/storage-ungrouped.cjs'),
  require('./map-data/contracts/storage-voice-parity.cjs'),
  require('./map-data/contracts/stylesheet-parity.cjs'),
  require('./map-data/contracts/theme.cjs'),
  require('./map-data/contracts/twin-parity.cjs'),
  require('./map-data/contracts/ui-contracts.cjs'),
];

// The map lock suites: every map-data or contract-scope change
// selects them, because they are the suites that prove the data
// is honest (every file resolves, every named suite/area exists,
// derivations match the tree, negative controls hold).
const LOCK_SUITES = ['affected-tests.test.cjs', 'contract-map.test.cjs'];

// ---------------------------------------------------------------------
// The data-file table: what a change to each map-data file selects.
// Anything under scripts/map-data/ that is NOT listed here is
// unmapped data and fails safe to FULL.
// ---------------------------------------------------------------------
const DATA_FILE_SCOPES = new Map();
for (const name of AREA_ORDER) {
  DATA_FILE_SCOPES.set(`scripts/map-data/areas/${name}.cjs`, { kind: 'area', name });
}
DATA_FILE_SCOPES.set('scripts/map-data/pages/shared.cjs', { kind: 'pages-shared' });
for (const page of Object.keys(PAGE_LOADS)) {
  DATA_FILE_SCOPES.set(`scripts/map-data/pages/${page.replace(/\.html$/, '')}.cjs`, { kind: 'page', page });
}
DATA_FILE_SCOPES.set('scripts/map-data/core.cjs', { kind: 'core' });
for (const c of CONTRACT_SCOPES) {
  DATA_FILE_SCOPES.set(`scripts/map-data/contracts/${c.name}.cjs`, { kind: 'contract', name: c.name });
}
DATA_FILE_SCOPES.set('scripts/map-data/shared.cjs', { kind: 'shared' });

// Every map-data module on disk (for the lock's function-free
// proof), repo-relative.
const MAP_DATA_FILES = [...DATA_FILE_SCOPES.keys()];

// ---------------------------------------------------------------------
// Contract lookups.
// ---------------------------------------------------------------------
function contractByName(name) {
  return CONTRACT_SCOPES.find((c) => c.name === name) || null;
}
function contractForDataFile(rel) {
  return CONTRACT_SCOPES.find((c) => c.dataFiles.includes(rel)) || null;
}
function contractsCovering(rel) {
  return CONTRACT_SCOPES.filter((c) => c.memberFiles.includes(rel));
}
function isContractLogicFile(rel) {
  return CONTRACT_LOGIC_FILES.includes(rel) ||
    CONTRACT_SCOPES.some((c) => c.logicFiles.includes(rel));
}

// The areas a file belongs to, for contract derivation: the root
// areas claiming it, plus the seasonal area for the seasonal
// tooling directory (its directory rule's scope). Used by the lock
// to re-derive the storage pieces' registered areas from the
// registry's own declared sites.
function areasForFile(rel) {
  if (rel.startsWith('scripts/seasonal/')) return ['seasonal'];
  if (rel.includes('/')) return [];
  const out = [];
  for (const [name, area] of Object.entries(AREAS)) {
    if (area.files.includes(rel) || area.prefixes.some((p) => rel.startsWith(p))) out.push(name);
  }
  return out;
}

// ---------------------------------------------------------------------
// Docs class: prose and metadata only. The lock suite proves this
// class can only ever match these shapes — never code.
// ---------------------------------------------------------------------
const DOCS_PATTERNS = [/\.md$/, /\.txt$/, /^\.gitignore$/];

function isSuiteFile(rel) {
  return !rel.includes('/') &&
    (rel.endsWith('.test.cjs') || rel === 'test.cjs' || rel === 'test-themes.cjs');
}

// A shipped root source: exactly the set floor-engine-age.test.cjs
// scans — the root *.js files (test suites and .cjs tooling are
// not shipped). The predicate is the scan's own filter, restated
// here because the selector must know the scan's scope to select
// it; the map lock pins the two to the same shape.
function isShippedRootSource(rel) {
  return !rel.includes('/') &&
    rel.endsWith('.js') && !rel.endsWith('.test.js');
}

function isDocsFile(rel) {
  const base = rel.split('/').pop();
  return DOCS_PATTERNS.some((re) => re.test(base)) && !isSuiteFile(rel);
}

// ---------------------------------------------------------------------
// Top-level (flat root) silo gate — unchanged from the pre-split
// map; see the data files for the allowed list and its reasons.
// ---------------------------------------------------------------------
function siloAreaFor(rel) {
  for (const [name, area] of Object.entries(AREAS)) {
    if (area.files.includes(rel) || area.prefixes.some((p) => rel.startsWith(p))) return name;
  }
  for (const [name, area] of Object.entries(AREAS)) {
    if (area.suites.includes(rel)) return name;
  }
  return null;
}

// All unallowed top-level files among a file set, for ONE tree.
// `exists(rel)` tells whether the file sits at the top level in
// that tree (a deleted or moved-away file does not). This is the
// raw check; the gate's fail decision is the before/after diff
// the selector makes between two runs of it (see
// scripts/affected-tests.cjs).
function topLevelViolations(files, exists) {
  const allowed = new Set(TOP_LEVEL_ALLOWED.map((e) => e.file));
  const out = [];
  for (const rel of files) {
    if (rel.includes('/')) continue;
    if (isDocsFile(rel)) continue;
    if (allowed.has(rel)) continue;
    if (exists && !exists(rel)) continue;
    out.push({ file: rel, area: siloAreaFor(rel) });
  }
  return out;
}

// ---------------------------------------------------------------------
// Selection.
// ---------------------------------------------------------------------
function addAreaSuites(out, name, why) {
  const area = AREAS[name];
  if (!area) return;
  out.matched.push(why || `area:${name}`);
  for (const s of area.suites) out.suites.add(s);
}

function addContractSuites(out, contract, why) {
  out.matched.push(why || `contract:${contract.name}`);
  for (const s of contract.suites) out.suites.add(s);
}

function addLockSuites(out) {
  out.matched.push('map-lock');
  for (const s of LOCK_SUITES) out.suites.add(s);
}

// Gates are derived from the file's OWN claims, independently of
// the suite path: area gates ride the file's area claims and
// directory gates ride its directory rule. (A contract's
// registered areas do NOT contribute gates — the seasonal and
// telemetry gates verify their own scopes, not a contract's
// consumers; the gate a contract change needs is the hygiene
// gate, which resolveChangeSet adds to every non-docs set.)
function collectGates(rel, out) {
  const addAreaGates = (name) => {
    const area = AREAS[name];
    if (area && area.gates) for (const g of area.gates) out.gates.add(g);
  };
  if (!rel.includes('/')) {
    for (const name of areasForFile(rel)) addAreaGates(name);
  } else {
    const rule = DIRECTORY_RULES.find((r) => rel.startsWith(r.prefix));
    if (rule && rule.gates) for (const g of rule.gates) out.gates.add(g);
  }
  const md = DATA_FILE_SCOPES.get(rel);
  if (md) {
    if (md.kind === 'area') addAreaGates(md.name);
    if (md.kind === 'page') addAreaGates(PAGE_LOADS[md.page].bootArea);
  }
}

// A map-data file's own selection (contract-DATA change).
function resolveMapData(rel, scope, out) {
  if (scope.kind === 'shared') {
    // The cross-cutting tables (directory rules, the workflow
    // inventory, the full-suite class, the gate's allowed list):
    // structural by nature, so a change stays FULL.
    out.full = true; out.matched.push('map-data:shared (cross-cutting tables)');
    return out;
  }
  if (scope.kind === 'area') {
    addAreaSuites(out, scope.name, `map-data:area:${scope.name}`);
  } else if (scope.kind === 'page') {
    addAreaSuites(out, PAGE_LOADS[scope.page].bootArea, `map-data:page:${scope.page}`);
  } else if (scope.kind === 'pages-shared') {
    out.matched.push('map-data:pages-shared');
    for (const s of PAGE_SUITES) out.suites.add(s);
    for (const a of new Set(Object.values(PAGE_LOADS).map((p) => p.bootArea))) addAreaSuites(out, a);
  } else if (scope.kind === 'core') {
    out.matched.push('map-data:core');
    for (const s of CORE_SCOPE.suites) out.suites.add(s);
  } else if (scope.kind === 'contract') {
    const c = contractByName(scope.name);
    addContractSuites(out, c, `map-data:contract:${scope.name}`);
    for (const a of c.consumerAreas) addAreaSuites(out, a);
  }
  addLockSuites(out);
  return out;
}

// A contract DATA file's selection: the contract's suites + the
// suites of the areas it registers.
function resolveContractData(rel, contract, out) {
  addContractSuites(out, contract, `contract-data:${contract.name}`);
  for (const a of contract.consumerAreas) addAreaSuites(out, a);
  return out;
}

// Area claims for a root file: every area whose exact-file list or
// prefixes name it contributes its suites and gates.
function claimAreas(rel, out) {
  let claimed = false;
  for (const [name, area] of Object.entries(AREAS)) {
    const hit = area.files.includes(rel) ||
      area.prefixes.some((p) => rel.startsWith(p));
    if (hit) {
      claimed = true;
      out.matched.push(`area:${name}`);
      for (const s of area.suites) out.suites.add(s);
    }
  }
  return claimed;
}

// Resolve one changed file to { suites, gates, full, docs, matched }.
// `matched` is the list of scope names that claimed the file (for
// reporting); empty matched + not docs means UNMAPPED (fail-safe full).
function resolveFile(rel) {
  const out = { suites: new Set(), gates: new Set(), full: false, docs: false, matched: [] };
  if (isDocsFile(rel)) { out.docs = true; out.matched.push('docs'); return out; }
  collectGates(rel, out);

  // Map data first: it lives under scripts/, whose directory rule
  // is full-class — the data-file table is the more specific claim.
  const md = DATA_FILE_SCOPES.get(rel);
  if (md) return resolveMapData(rel, md, out);
  if (rel.startsWith('scripts/map-data/')) {
    out.full = true; out.matched.push('map-data:undeclared (fail-safe)');
    return out;
  }

  // Selector / contract logic: FULL, forever.
  if (isContractLogicFile(rel)) {
    out.full = true; out.matched.push('contract-logic (fail-safe)');
    return out;
  }

  // Per-file exceptions (the preview catalog/driver pair).
  for (const ex of PER_FILE_EXCEPTIONS) {
    if (ex.file === rel) {
      out.matched.push(`exception:${ex.file}`);
      if (ex.full) out.full = true;
      if (ex.suites) for (const s of ex.suites) out.suites.add(s);
      return out;
    }
  }

  // Contract data (registries and registry pieces).
  const dc = contractForDataFile(rel);
  if (dc) return resolveContractData(rel, dc, out);

  // Full-suite class (promotion pointer, shared harness, the
  // registry index files, the cross-pack battery).
  if (FULL_SUITE_FILES.includes(rel)) {
    out.full = true; out.matched.push('full-suite-class');
    return out;
  }

  if (rel.includes('/')) {
    for (const rule of DIRECTORY_RULES) {
      if (rel.startsWith(rule.prefix)) {
        out.matched.push(`dir:${rule.prefix}`);
        if (rule.full) out.full = true;
        if (rule.suites) for (const s of rule.suites) out.suites.add(s);
        // A directory file can still be a contract member (the
        // seasonal storage consumers are): its contracts' suites
        // ride along.
        for (const c of contractsCovering(rel)) addContractSuites(out, c);
        return out;
      }
    }
    return out; // unmapped non-root path -> caller fails safe
  }

  // Root files.
  if (isSuiteFile(rel)) {
    out.suites.add(rel); out.matched.push('self (changed suite)');
    return out;
  }

  // Core files: covered -> core + covering contracts; uncovered ->
  // FULL (named in CORE_SCOPE.uncovered, fail-safe).
  if (CORE_SCOPE.files.includes(rel)) {
    const covering = contractsCovering(rel);
    if (!covering.length) {
      out.full = true; out.matched.push('core:uncovered (fail-safe)');
      return out;
    }
    out.matched.push('core');
    for (const s of CORE_SCOPE.suites) out.suites.add(s);
    for (const c of covering) addContractSuites(out, c);
    return out;
  }

  // Ordinary root files: claiming areas (no page-loads escalation)
  // + the page rule for pages + member contracts' suites.
  const claimed = claimAreas(rel, out);
  if (claimed) {
    if (rel.endsWith('.html')) {
      out.matched.push('page-rule');
      for (const s of PAGE_SUITES) out.suites.add(s);
    }
    for (const c of contractsCovering(rel)) addContractSuites(out, c);
  }
  return out;
}

// Resolve a whole change set. Returns { mode, suites, gates, reasons }
// where mode is 'full' if any file forces it (logic, full-suite
// class, uncovered core, or unmapped), else 'subset'.
function resolveChangeSet(files) {
  const suites = new Set();
  const gates = new Set();
  const reasons = [];
  let full = false;
  let anyNonDocs = false;
  for (const rel of files) {
    const r = resolveFile(rel);
    if (!r.docs) anyNonDocs = true;
    if (r.full) { full = true; reasons.push(`${rel}: FULL (${r.matched.join(', ')})`); }
    else if (!r.matched.length) { full = true; reasons.push(`${rel}: FULL (unmapped — fail-safe)`); }
    else {
      reasons.push(`${rel}: ${r.matched.join(', ')}`);
      for (const s of r.suites) suites.add(s);
      for (const g of r.gates) gates.add(g);
    }
  }
  // The floor engine-age scan (floor-fire-hd8-v1) is whole-tree
  // by subject — it reads every shipped root source — so no area
  // claim can scope it: a change to ANY shipped root source can
  // introduce a post-floor API use. It sat full-inventory-only in
  // the tooling area, which shipped-source changes never select,
  // and twice in one evening (PR #410's stale-selector break's
  // tree, PR #414's `.at(` name collision) a post-floor pattern
  // reached main uncaught and was found only by main's full run.
  // So, at the set level like the hygiene gate below: a subset-
  // mode change set that touches a shipped root source also
  // selects the scan. The scan is a fast static text scan (its
  // own work is well under a second), and it stays unselected
  // for docs, tests-only, style, page-markup and tooling change
  // sets, none of which can add a post-floor use to a shipped
  // source the scan reads.
  if (!full) {
    const shipped = files.filter(isShippedRootSource);
    if (shipped.length) {
      suites.add('floor-engine-age.test.cjs');
      reasons.push('floor-engine-age: shipped-source scan ' +
        `(floor-fire-hd8-v1) — change touches shipped root source: ${shipped.join(', ')}`);
    }
  }
  // The hygiene gate's scope is the whole tree (a dead file or a
  // duplicate block can be created by any code/asset change), so
  // any non-docs change set selects it; docs-only sets skip it.
  if (anyNonDocs) gates.add('hygiene');
  // The types gate's scope is the two typed modules and their
  // checker machinery (TYPE_GATE_FILES): a change to any of them
  // selects it, whatever area the file otherwise belongs to.
  if (files.some((rel) => TYPE_GATE_FILES.includes(rel))) gates.add('types');
  if (full) return { mode: 'full', suites: [], gates: [...GATES], reasons };
  return { mode: 'subset', suites: [...suites].sort(), gates: [...gates].sort(), reasons };
}

module.exports = {
  AREAS, DIRECTORY_RULES, FULL_SUITE_FILES, PER_FILE_EXCEPTIONS,
  DOCS_PATTERNS, PAGE_SUITES, PAGE_LOADS, GATES, WORKFLOW_STEPS,
  NON_WORKFLOW_CHECKS, TOP_LEVEL_ALLOWED, siloAreaFor, topLevelViolations,
  isSuiteFile, isDocsFile, isShippedRootSource,
  resolveFile, resolveChangeSet,
  // Contract-first scopes (Step 1 data, wired into selection by
  // Step 2): exported for scripts/contract-report.cjs and the map
  // lock.
  CORE_SCOPE, CONTRACT_SCOPES, CONTRACT_LOGIC_FILES,
  DATA_FILE_SCOPES, MAP_DATA_FILES, LOCK_SUITES,
  contractByName, contractForDataFile, contractsCovering,
  isContractLogicFile, areasForFile,
};
