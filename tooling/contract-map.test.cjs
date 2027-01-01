'use strict';
/*
 * Contract-map lock (contract-first Step 2, 2026-12-31).
 *
 * Companion to tooling/affected-tests.test.cjs (the map lock):
 * that suite proves the map is internally consistent; this one
 * proves the Step-2 wiring is honest:
 *
 *   A. data/logic separation — every module under
 *      scripts/map-data/ is declared in the map's DATA_FILE_SCOPES
 *      and exports pure data (no functions anywhere in its
 *      exports), so a data change is mechanically distinguishable
 *      from a logic change;
 *   B. coverage — every core-scope file is a member of some
 *      contract or is named in CORE_SCOPE.uncovered, and an
 *      uncovered file resolves FULL (fail-safe);
 *   C. the storage pieces' members and consumer areas are
 *      re-derived from the storage registry itself (entries'
 *      sites, constructs and validators) and must equal the
 *      declared contract data;
 *   D. the pressable pieces' consumer areas are re-derived from
 *      the pressable registry's pages field; the holiday pack
 *      sheets the pressable suite resolves (Step-1 leak 1) are
 *      derived from seasonal-packs.json by the assembler's rule
 *      and must be registered members of every pressable piece,
 *      and the suite's PACK_SHEETS must equal that derived set;
 *   E. leak closures — the storage contract's seasonal consumers
 *      (Step-1 leak 2) resolve to a subset carrying the storage
 *      suite, and every suite that consumes ui-contracts plus
 *      every navigation page's area is registered in the
 *      ui-contracts scope (Step-1 leak 3);
 *   F. negative controls (all synthetic, on the real resolver) —
 *      a contract-data change selects EXACTLY its contract's
 *      suites + registered areas; a covered core change does NOT
 *      select consumer-area suites; removing a core file from its
 *      contract (in memory) makes it select FULL; a map-data file
 *      selects its declared scope while selector logic, the
 *      shared map-data table, an undeclared map-data path and a
 *      registry pinning suite all select FULL.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const map = require('../scripts/test-map.cjs');

let checks = 0;
function check(cond, label) {
  checks++;
  if (!cond) throw new Error(`contract-map lock: ${label}`);
}
function sameSet(a, b) {
  const sa = [...new Set(a)].sort();
  const sb = [...new Set(b)].sort();
  return sa.length === sb.length && sa.every((v, i) => v === sb[i]);
}
function checkSet(actual, expected, label) {
  check(sameSet(actual, expected),
    `${label}\n  actual:   ${[...new Set(actual)].sort().join(',')}\n  expected: ${[...new Set(expected)].sort().join(',')}`);
}

const { trackedFiles } = require('./lock-helpers.cjs');
const tracked = trackedFiles(root);
const trackedSet = new Set(tracked);

// A. Data/logic separation.
{
  const onDisk = tracked.filter((f) => f.startsWith('scripts/map-data/') && f.endsWith('.cjs'));
  checkSet(onDisk, map.MAP_DATA_FILES, 'map-data files on disk == declared DATA_FILE_SCOPES');
  const functionFree = (value, seen) => {
    if (typeof value === 'function') return false;
    if (value && typeof value === 'object') {
      if (seen.has(value)) return true;
      seen.add(value);
      return Object.values(value).every((v) => functionFree(v, seen));
    }
    return true;
  };
  for (const rel of map.MAP_DATA_FILES) {
    const mod = require(path.join(root, rel));
    check(functionFree(mod, new Set()), `map-data module is pure data (no functions): ${rel}`);
  }
  for (const rel of onDisk.filter((f) => f.startsWith('scripts/map-data/contracts/'))) {
    const mod = require(path.join(root, rel));
    check(mod.name === path.basename(rel, '.cjs'), `contract file name matches its scope name: ${rel}`);
  }
}

// B. Coverage: covered or named-uncovered; uncovered is FULL.
{
  const covered = new Set();
  for (const c of map.CONTRACT_SCOPES) for (const f of c.memberFiles) covered.add(f);
  for (const f of map.CORE_SCOPE.files) {
    check(covered.has(f) || map.CORE_SCOPE.uncovered.includes(f),
      `core file is contract-covered or named uncovered: ${f}`);
  }
  for (const f of map.CORE_SCOPE.uncovered) {
    check(map.CORE_SCOPE.files.includes(f), `uncovered entry is a core file: ${f}`);
    check(map.resolveChangeSet([f]).mode === 'full', `uncovered core file selects FULL: ${f}`);
  }
}

// C. Storage pieces re-derived from the registry.
{
  const fileOf = (ref) => String(ref).split('::')[0];
  for (const c of map.CONTRACT_SCOPES.filter((x) => x.name.startsWith('storage-'))) {
    const piece = c.name.slice('storage-'.length);
    const entries = require(path.join(root, 'storage-registry', `${piece}.cjs`));
    const members = new Set();
    for (const e of entries) {
      for (const s of e.sites || []) members.add(fileOf(s));
      for (const s of e.constructs || []) members.add(fileOf(s));
      for (const v of e.validators || []) {
        if (v.file) members.add(v.file);
        if (v.callFile) members.add(v.callFile);
      }
    }
    checkSet(c.memberFiles, [...members], `storage piece ${piece}: members re-derived from the registry`);
    const areas = new Set();
    for (const f of members) for (const a of map.areasForFile(f)) areas.add(a);
    checkSet(c.consumerAreas, [...areas], `storage piece ${piece}: consumer areas re-derived from member files`);
  }
}

// D. Pressable pieces re-derived from the registry + leak 1.
{
  const { PAGES } = require(path.join(root, 'pressable-registry', 'pages.cjs'));
  const htmlOf = (id) => (PAGES.find((x) => x.id === id) || {}).html;
  for (const c of map.CONTRACT_SCOPES.filter((x) => x.name.startsWith('pressable-'))) {
    const piece = c.name.slice('pressable-'.length);
    const entries = require(path.join(root, 'pressable-registry', `${piece}.cjs`));
    const areas = new Set();
    for (const e of entries) {
      for (const p of e.pages || []) {
        const area = map.siloAreaFor(htmlOf(p));
        if (area) areas.add(area);
      }
    }
    checkSet(c.consumerAreas, [...areas], `pressable piece ${piece}: consumer areas re-derived from entry pages`);
  }
  // The pack sheets a holiday visit appends, by the assembler's
  // rule (scripts/assemble-pages.cjs) over seasonal-packs.json,
  // plus the shared sheet every pack imports.
  const packIds = JSON.parse(fs.readFileSync(path.join(root, 'seasonal-packs.json'), 'utf8'));
  const packSheets = ['holiday-shared.css',
    ...packIds.map((id) => (id === 'christmas' ? 'holiday-effects.css' : `holiday-${id}.css`))];
  const suiteSrc = fs.readFileSync(path.join(root, 'pressable-contract.test.cjs'), 'utf8');
  const declared = suiteSrc.match(/const PACK_SHEETS = \[([^\]]*)\]/);
  check(declared, 'pressable suite declares PACK_SHEETS');
  const suiteSheets = [...declared[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  checkSet(suiteSheets, packSheets, 'pressable suite PACK_SHEETS == assembler-derived pack sheets (leak 1)');
  for (const c of map.CONTRACT_SCOPES.filter((x) => x.name.startsWith('pressable-'))) {
    for (const s of packSheets) check(c.memberFiles.includes(s), `${c.name} registers pack sheet ${s} (leak 1)`);
  }
}

// E. Leak closures 2 and 3.
{
  for (const f of ['scripts/seasonal/error-trap.js', 'scripts/seasonal/seasonal-clock.js']) {
    const r = map.resolveChangeSet([f]);
    check(r.mode === 'subset' && r.suites.includes('storage-registry.test.cjs'),
      `storage seasonal consumer resolves with the storage suite (leak 2): ${f}`);
  }
  const ui = map.CONTRACT_SCOPES.find((c) => c.name === 'ui-contracts');
  const suiteFiles = tracked.filter((f) => f.endsWith('.test.cjs') || f === 'test.cjs' || f === 'test-themes.cjs');
  for (const f of suiteFiles) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    if (/require\([^)]*ui-contracts\.cjs/.test(src)) {
      check(ui.suites.includes(path.basename(f)), `ui-contracts consumer suite is registered: ${f}`);
    }
  }
  check(ui.suites.includes('adult-nav.test.cjs'), 'ui-contracts registers the adult-nav suite (leak 3)');
  const { PAGES, NAV_PAGES } = require(path.join(root, 'pressable-registry', 'pages.cjs'));
  for (const p of NAV_PAGES) {
    const page = PAGES.find((x) => x.id === p);
    const area = page && map.siloAreaFor(page.html);
    check(area && ui.consumerAreas.includes(area), `ui-contracts registers nav page area: ${p} (leak 3)`);
  }
}

// F. Negative controls on the real resolver.
{
  const twin = map.CONTRACT_SCOPES.find((c) => c.name === 'twin-parity');
  const twinPick = map.resolveChangeSet(['twin-parity-registry.cjs']);
  check(twinPick.mode === 'subset', 'control: twin-parity data change is a subset');
  checkSet(twinPick.suites,
    [...twin.suites, ...map.AREAS.addition.suites, ...map.AREAS.cancellation.suites],
    'control: contract-data change selects exactly its suites + registered areas');

  const consentPick = map.resolveChangeSet(['storage-registry/consent.cjs']);
  check(consentPick.mode === 'subset', 'control: storage piece data change is a subset');
  checkSet(consentPick.suites, ['storage-registry.test.cjs', ...map.AREAS.site.suites],
    'control: smallest storage piece selects exactly its suite + the site area');

  const core = map.resolveChangeSet(['quest-storage.js']);
  check(core.mode === 'subset', 'control: covered core change is a subset');
  for (const s of ['quest-geometry.test.cjs', 'twin-parity.test.cjs', 'storage-registry.test.cjs']) {
    check(core.suites.includes(s), `control: covered core change selects ${s}`);
  }
  for (const s of ['addition-quest.test.cjs', 'word-quest.test.cjs', 'free-play.test.cjs', 'addition-rendered.test.cjs']) {
    check(!core.suites.includes(s), `control: covered core change does NOT select consumer suite ${s}`);
  }
  check(core.suites.length <= 60, `control: covered core change stays small (${core.suites.length} suites)`);

  const planner = map.CONTRACT_SCOPES.find((c) => c.name === 'solve-planner');
  const at = planner.memberFiles.indexOf('solve-planner.js');
  check(at >= 0, 'control setup: solve-planner.js is a solve-planner member');
  planner.memberFiles.splice(at, 1);
  try {
    check(map.resolveChangeSet(['solve-planner.js']).mode === 'full',
      'control: a core file dropped from its contract selects FULL (fail-safe)');
  } finally {
    planner.memberFiles.splice(at, 0, 'solve-planner.js');
  }

  const areaPick = map.resolveChangeSet(['scripts/map-data/areas/inverse.cjs']);
  checkSet(areaPick.suites, [...map.AREAS.inverse.suites, ...map.LOCK_SUITES],
    'control: area registration data selects exactly its area + the lock');
  const scopePick = map.resolveChangeSet(['scripts/map-data/contracts/solve-submit.cjs']);
  const submit = map.CONTRACT_SCOPES.find((c) => c.name === 'solve-submit');
  // Step 3: the submit ledger's registered areas are the three
  // subject areas (the ledger is loaded by the Word and Count
  // pages and consumed by Shape Solve; the twin quests do not
  // load it) — pinned here by name, not read back off the scope.
  checkSet(scopePick.suites, [...submit.suites, ...map.AREAS.word.suites,
    ...map.AREAS.count.suites, ...map.AREAS.shapes.suites, ...map.LOCK_SUITES],
    'control: contract scope data selects exactly its suites + registered areas + the lock');
  for (const rel of ['scripts/test-map.cjs', 'scripts/affected-tests.cjs',
    'scripts/contract-report.cjs', 'scripts/selector-measure.cjs',
    'scripts/map-data/shared.cjs', 'scripts/map-data/areas/nope.cjs',
    'twin-parity.test.cjs', 'storage-registry.cjs', 'pressable-registry.cjs']) {
    check(map.resolveChangeSet([rel]).mode === 'full', `control: logic/full-class selects FULL: ${rel}`);
  }
}

console.log(`Contract-map lock passed: ${checks} checks`);
