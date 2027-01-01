'use strict';
/* Contract-first Step 1 REPORT — report-only, changes no selection.
 *
 *   node scripts/contract-report.cjs --files a.js,b.css
 *   node scripts/contract-report.cjs --files-from changed.txt
 *   node scripts/contract-report.cjs --base <sha> [--head <sha>]
 *   node scripts/contract-report.cjs --widths
 *
 * For a change set it prints, side by side:
 *   ACTUAL         the existing selector's result (resolveChangeSet
 *                  from scripts/test-map.cjs, untouched by this tool);
 *   CONTRACT-FIRST the selection the Step 1 data declarations in
 *                  scripts/test-map.cjs (CORE_SCOPE /
 *                  CONTRACT_SCOPES) WOULD pick, under these rules:
 *   - a core file whose contract data is unchanged selects the core
 *     suites + the contract suites of the contracts it participates
 *     in — NOT the page-load consumer suites the page-loads rule
 *     adds today;
 *   - a change to contract DATA (a registry file) selects that
 *     contract's suites + the suites of the areas it registers;
 *   - a change to a consumer-area file selects that area's suites
 *     (no page-loads escalation), plus contract suites when the
 *     file participates in a contract;
 *   - a change to selector/contract LOGIC, an unmapped file, a
 *     full-suite-class file that is not contract data, or a core
 *     file with NO contract coverage selects FULL (fail-safe).
 *
 * This script is never imported by the selector. It exists to
 * measure the design on real history before any step-2 proposal.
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

function areaSuites(areaName) {
  return map.AREAS[areaName] ? map.AREAS[areaName].suites : [];
}

function areasClaiming(rel) {
  const names = [];
  for (const [name, area] of Object.entries(map.AREAS)) {
    if (area.files.includes(rel) || area.prefixes.some((p) => rel.startsWith(p))) names.push(name);
  }
  return names;
}

function contractBy(field, rel) {
  return map.CONTRACT_SCOPES.find((c) => c[field].includes(rel)) || null;
}

function contractsCovering(rel) {
  return map.CONTRACT_SCOPES.filter((c) => c.memberFiles.includes(rel));
}

function isLogicFile(rel) {
  return map.CONTRACT_LOGIC_FILES.includes(rel) ||
    map.CONTRACT_SCOPES.some((c) => c.logicFiles.includes(rel));
}

function addContractSuites(add, contract, why) {
  for (const s of contract.suites) add(s, why || `contract:${contract.name}`);
}

// The non-page-loads base for one file: area claims, directory
// rules and per-file exceptions only. Returns 'full' when a rule
// forces FULL, 'none' when nothing claims the file, else 'ok'.
function baseSelection(rel, add) {
  const ex = map.PER_FILE_EXCEPTIONS.find((e) => e.file === rel);
  if (ex) {
    if (ex.full) return 'full';
    for (const s of ex.suites || []) add(s, `exception:${ex.file}`);
    return 'ok';
  }
  if (map.FULL_SUITE_FILES.includes(rel)) return 'full';
  if (rel.includes('/')) return directorySelection(rel, add);
  return rootSelection(rel, add);
}

function directorySelection(rel, add) {
  const rule = map.DIRECTORY_RULES.find((r) => rel.startsWith(r.prefix));
  if (!rule) return 'none';
  if (rule.full) return 'full';
  for (const s of rule.suites || []) add(s, `dir:${rule.prefix}`);
  return 'ok';
}

function rootSelection(rel, add) {
  let claimed = false;
  for (const name of areasClaiming(rel)) {
    claimed = true;
    for (const s of areaSuites(name)) add(s, `area:${name}`);
  }
  if (rel.endsWith('.html')) {
    claimed = true;
    for (const s of map.PAGE_SUITES) add(s, 'page-rule');
  }
  return claimed ? 'ok' : 'none';
}

function pickDataContract(rel, add) {
  const contract = contractBy('dataFiles', rel);
  if (!contract) return false;
  addContractSuites(add, contract);
  for (const area of contract.consumerAreas) {
    for (const s of areaSuites(area)) add(s, `contract:${contract.name} area:${area}`);
  }
  return true;
}

function pickCore(rel, add, full) {
  const covering = contractsCovering(rel);
  if (!covering.length) {
    full.push(`${rel}: core file with no contract coverage (fail-safe)`);
    return;
  }
  for (const s of map.CORE_SCOPE.suites) add(s, 'core');
  for (const c of covering) addContractSuites(add, c);
}

function pickConsumer(rel, add, full) {
  const base = baseSelection(rel, add);
  if (base === 'full') { full.push(`${rel}: full-suite class (fail-safe)`); return; }
  if (base === 'none') { full.push(`${rel}: no area/directory claim (fail-safe)`); return; }
  for (const c of contractsCovering(rel)) addContractSuites(add, c);
}

function pickFile(rel, add, full) {
  if (map.isDocsFile(rel)) return;
  if (isLogicFile(rel)) { full.push(`${rel}: selector/contract logic (fail-safe)`); return; }
  if (pickDataContract(rel, add)) return;
  if (!map.resolveFile(rel).matched.length) { full.push(`${rel}: unmapped (fail-safe)`); return; }
  if (!rel.includes('/') && map.isSuiteFile(rel)) { add(rel, 'self (changed suite)'); return; }
  if (map.CORE_SCOPE.files.includes(rel)) { pickCore(rel, add, full); return; }
  pickConsumer(rel, add, full);
}

function contractFirst(files) {
  const reasons = new Map();
  const full = [];
  const add = (suite, why) => {
    if (!reasons.has(suite)) reasons.set(suite, new Set());
    reasons.get(suite).add(why);
  };
  for (const rel of files) pickFile(rel, add, full);
  if (full.length) return { mode: 'full', suites: [], reasons, full };
  return { mode: 'subset', suites: [...reasons.keys()].sort(), reasons, full };
}

function selectionLine(label, result, total) {
  const count = result.mode === 'full' ? total : result.suites.length;
  return `${label}: mode=${result.mode} suites=${count}`;
}

function printReport(files) {
  const total = inventorySuites().length;
  const actual = map.resolveChangeSet(files);
  const cf = contractFirst(files);
  console.log('# contract-first report (Step 1, report-only — no selection changed)');
  console.log(`# ${files.length} changed file(s); full inventory = ${total} suites`);
  console.log(selectionLine('ACTUAL', actual, total) + ` gates=${actual.gates.join(',')}`);
  console.log(selectionLine('CONTRACT-FIRST', cf, total));
  if (actual.mode === 'subset') console.log(`# actual suites: ${actual.suites.join(',')}`);
  for (const why of cf.full) console.log(`# CONTRACT-FIRST FULL: ${why}`);
  if (cf.mode === 'subset') {
    console.log('# contract-first suites, with per-suite reasons:');
    for (const s of cf.suites) console.log(`#   ${s} — ${[...cf.reasons.get(s)].join('; ')}`);
  }
}

function printWidths() {
  const total = inventorySuites().length;
  console.log('# contract widths (Step 1, report-only)');
  for (const c of map.CONTRACT_SCOPES) {
    const file = c.dataFiles[0];
    const actual = map.resolveChangeSet([file]);
    const cf = contractFirst([file]);
    const aCount = actual.mode === 'full' ? total : actual.suites.length;
    const cfCount = cf.mode === 'full' ? total : cf.suites.length;
    console.log(`# ${c.name}: consumerAreas=${c.consumerAreas.length} (${c.consumerAreas.join(',')})`);
    console.log(`#   data change to ${file}: actual=${actual.mode}/${aCount} contract-first=${cf.mode}/${cfCount}`);
  }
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
