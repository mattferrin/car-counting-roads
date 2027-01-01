'use strict';
/* Contract-first REPORT — report-only, changes no selection.
 *
 *   node scripts/contract-report.cjs --files a.js,b.css
 *   node scripts/contract-report.cjs --files-from changed.txt
 *   node scripts/contract-report.cjs --base <sha> [--head <sha>]
 *   node scripts/contract-report.cjs --widths
 *
 * For a change set it prints, side by side:
 *   ACTUAL  the wired selector's result (resolveChangeSet from
 *           scripts/test-map.cjs — contract-first since Step 2);
 *   LEGACY  the selection the pre-Step-2 model WOULD have picked
 *           for the same files: area claims + directory rules +
 *           the page rule + the page-loads escalation, with the
 *           Step-1 full-suite class (the registries and
 *           ui-contracts.cjs full-class). The legacy model is
 *           frozen here, in the report tool only, so the Step-2
 *           before/after stays reproducible; it is never used by
 *           the selector.
 *
 * --widths regenerates the per-contract width table from the
 * declared scopes: for each contract, what a DATA change to it
 * selects under the wired model vs the legacy model.
 *
 * This script is never imported by the selector.
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const map = require('./test-map.cjs');

const root = path.resolve(__dirname, '..');

// The full inventory, discovered the way the map lock discovers it:
// root suites plus one-level silo suites, by bare name.
function inventorySuites() {
  const out = ['test.cjs', 'test-themes.cjs'];
  const skip = new Set(['.git', 'node_modules', 'scripts', 'audio', 'art', '.github']);
  for (const name of fs.readdirSync(root).sort()) {
    const p = path.join(root, name);
    if (name.endsWith('.test.cjs')) out.push(name);
    else if (!skip.has(name) && fs.statSync(p).isDirectory()) {
      for (const inner of fs.readdirSync(p).filter((f) => f.endsWith('.test.cjs')).sort()) out.push(inner);
    }
  }
  return [...new Set(out)];
}

// ---------------------------------------------------------------------
// The LEGACY (pre-Step-2) model, frozen for comparison.
// ---------------------------------------------------------------------
const LEGACY_FULL_FILES = [
  'PRODUCTION_SHA', 'quest-test-harness.cjs',
  'twin-parity-registry.cjs', 'stylesheet-parity-registry.cjs',
  'storage-registry.cjs', 'pressable-registry.cjs',
  'ui-contracts.cjs', 'holiday-pack-battery.cjs',
];

function legacyDirectory(rel, out) {
  for (const rule of map.DIRECTORY_RULES) {
    if (rel.startsWith(rule.prefix)) {
      out.matched.push(`dir:${rule.prefix}`);
      if (rule.full) out.full = true;
      if (rule.suites) for (const s of rule.suites) out.suites.add(s);
      return true;
    }
  }
  return false;
}

function legacyRoot(rel, out) {
  if (map.isSuiteFile(rel)) {
    out.suites.add(rel); out.matched.push('self (changed suite)');
    return;
  }
  let claimed = false;
  for (const [name, area] of Object.entries(map.AREAS)) {
    if (area.files.includes(rel) || area.prefixes.some((p) => rel.startsWith(p))) {
      claimed = true;
      out.matched.push(`area:${name}`);
      for (const s of area.suites) out.suites.add(s);
    }
  }
  if (!claimed) return;
  if (rel.endsWith('.html')) {
    out.matched.push('page-rule');
    for (const s of map.PAGE_SUITES) out.suites.add(s);
  }
  for (const [page, entry] of Object.entries(map.PAGE_LOADS)) {
    if (rel === page || entry.loads.includes(rel)) {
      out.matched.push(`page-loads:${page}`);
      for (const s of map.AREAS[entry.bootArea].suites) out.suites.add(s);
      for (const s of entry.bootSuites) out.suites.add(s);
    }
  }
}

function legacyResolveFile(rel) {
  const out = { suites: new Set(), full: false, docs: false, matched: [] };
  if (map.isDocsFile(rel)) { out.docs = true; out.matched.push('docs'); return out; }
  for (const ex of map.PER_FILE_EXCEPTIONS) {
    if (ex.file === rel) {
      out.matched.push(`exception:${ex.file}`);
      if (ex.full) out.full = true;
      if (ex.suites) for (const s of ex.suites) out.suites.add(s);
      return out;
    }
  }
  if (LEGACY_FULL_FILES.includes(rel)) {
    out.full = true; out.matched.push('full-suite-class');
    return out;
  }
  if (rel.includes('/')) legacyDirectory(rel, out);
  else legacyRoot(rel, out);
  return out;
}

function legacyResolveChangeSet(files) {
  const suites = new Set();
  let full = false;
  for (const rel of files) {
    const r = legacyResolveFile(rel);
    if (r.full || (!r.docs && !r.matched.length)) full = true;
    else for (const s of r.suites) suites.add(s);
  }
  if (full) return { mode: 'full', suites: [] };
  return { mode: 'subset', suites: [...suites].sort() };
}

// ---------------------------------------------------------------------
// Reporting.
// ---------------------------------------------------------------------
function selectionLine(label, result, total) {
  const count = result.mode === 'full' ? total : result.suites.length;
  return `${label}: mode=${result.mode} suites=${count}`;
}

function printReport(files) {
  const total = inventorySuites().length;
  const actual = map.resolveChangeSet(files);
  const legacy = legacyResolveChangeSet(files);
  console.log('# contract-first report (Step 2 — actual is the wired selection; legacy is the frozen pre-Step-2 model)');
  console.log(`# ${files.length} changed file(s); full inventory = ${total} suites`);
  console.log(selectionLine('ACTUAL', actual, total) + ` gates=${actual.gates.join(',')}`);
  console.log(selectionLine('LEGACY', legacy, total));
  for (const reason of actual.reasons) console.log(`# ${reason}`);
  if (actual.mode === 'subset') console.log(`# actual suites: ${actual.suites.join(',')}`);
}

function printWidths() {
  const total = inventorySuites().length;
  console.log('# contract widths (Step 2, from the wired scopes)');
  for (const c of map.CONTRACT_SCOPES) {
    const file = c.dataFiles.length ? c.dataFiles[0] : `scripts/map-data/contracts/${c.name}.cjs`;
    const actual = map.resolveChangeSet([file]);
    const legacy = legacyResolveChangeSet([file]);
    const aCount = actual.mode === 'full' ? total : actual.suites.length;
    const lCount = legacy.mode === 'full' ? total : legacy.suites.length;
    console.log(`# ${c.name}: consumerAreas=${c.consumerAreas.length} (${c.consumerAreas.join(',')}) members=${c.memberFiles.length}`);
    console.log(`#   data change to ${file}: wired=${actual.mode}/${aCount} legacy=${legacy.mode}/${lCount}`);
  }
  const coreFile = 'scripts/map-data/core.cjs';
  const actual = map.resolveChangeSet([coreFile]);
  console.log(`# core scope: files=${map.CORE_SCOPE.files.length} suites=${map.CORE_SCOPE.suites.length} uncovered=${map.CORE_SCOPE.uncovered.length}`);
  console.log(`#   data change to ${coreFile}: wired=${actual.mode}/${actual.mode === 'full' ? total : actual.suites.length}`);
}

function changedFilesBetween(base, head) {
  const out = execFileSync('git', ['diff', '--name-only', `${base}...${head}`],
    { cwd: root, encoding: 'utf8' });
  return out.split('\n').map((s) => s.trim()).filter(Boolean);
}

function filesFromArgs(argv) {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--files') return argv[i + 1].split(',').map((s) => s.trim()).filter(Boolean);
    if (argv[i] === '--files-from') return fs.readFileSync(argv[i + 1], 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
    if (argv[i] === '--base') {
      const headIdx = argv.indexOf('--head');
      return changedFilesBetween(argv[i + 1], headIdx >= 0 ? argv[headIdx + 1] : 'HEAD');
    }
    if (argv[i] !== '--head') throw new Error(`unknown argument: ${argv[i]}`);
    i++;
  }
  return null;
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--widths')) { printWidths(); return; }
  const files = filesFromArgs(argv);
  if (!files) throw new Error('one of --files, --files-from, --base, --widths is required');
  printReport(files);
}

main();
