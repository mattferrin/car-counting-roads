'use strict';
/* Affected-test map lock (Phase B pipeline restructure, 2026-12-25).
 *
 * The pre-merge subset selection (scripts/affected-tests.cjs +
 * scripts/test-map.cjs) is only safe if the map can never silently
 * miss a file or a suite. This suite is the lock:
 *   - every tracked file resolves in the map (area, directory rule,
 *     per-file exception, docs class, or full-suite class);
 *   - the docs class can never claim a code file;
 *   - every discovered suite is assigned to at least one scope, and
 *     every suite the map names exists;
 *   - every area/directory rule still matches real files (no dead
 *     rules), and every exception/full-class entry names a real file
 *     and carries its reason;
 *   - the map, selector, runner and workflow themselves are
 *     full-suite class;
 *   - selector spot-checks: a one-file change selects its area only,
 *     an unmapped file selects full, a deleted page's suites are
 *     selected by the page rule (PR #115 seed);
 *   - contract-first (Step 2, 2026-12-31): the map's registration
 *     DATA (scripts/map-data/) is function-free and mechanically
 *     distinct from the selector LOGIC; the declared core/contract
 *     scopes match the tree (storage and pressable pieces are
 *     re-derived from the registries themselves; the three Step-1
 *     leaks are pinned shut); and the negative controls hold — a
 *     contract-data change selects exactly its registered areas, a
 *     covered core change does NOT select consumer areas, an
 *     uncovered core file and a logic change select full.
 */
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const map = require('../scripts/test-map.cjs');

let checks = 0;
function check(cond, label) {
  checks++;
  if (!cond) throw new Error(`map lock: ${label}`);
}

const { trackedFiles: trackedFilesFor } = require('./lock-helpers.cjs');
function trackedFiles() { return trackedFilesFor(root); }

function discoveredSuites() {
  // Bare suite names, wherever the suite lives: the root, or one
  // level down in a silo folder (mirrors scripts/run-tests.cjs
  // discovery, which returns silo suites by relative path).
  const entries = fs.readdirSync(root);
  const files = ['test.cjs', 'test-themes.cjs'];
  for (const name of entries.filter((f) => f.endsWith('.test.cjs')).sort()) files.push(name);
  const SKIP_DIRS = new Set(['.git', 'node_modules', 'scripts', 'audio', 'art', '.github']);
  for (const name of entries.sort()) {
    if (SKIP_DIRS.has(name)) continue;
    const dir = path.join(root, name);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const inner of fs.readdirSync(dir).filter((f) => f.endsWith('.test.cjs')).sort()) files.push(inner);
  }
  return files;
}

const tracked = trackedFiles();
const trackedSet = new Set(tracked);
const suites = discoveredSuites();

// 1. Every tracked file resolves.
for (const rel of tracked) {
  const r = map.resolveFile(rel);
  check(r.matched.length > 0, `unmapped tracked file: ${rel}`);
}

// 2. Docs class never claims code.
const CODE_EXT = /\.(js|cjs|mjs|css|html|json|jsonc|py|sql|webmanifest)$/;
for (const rel of tracked) {
  if (CODE_EXT.test(rel)) check(!map.isDocsFile(rel), `docs class claimed code file: ${rel}`);
}

// 3. Every suite is assigned somewhere; every named suite exists.
const assigned = new Set();
for (const area of Object.values(map.AREAS)) for (const s of area.suites) assigned.add(s);
for (const rule of map.DIRECTORY_RULES) if (rule.suites) for (const s of rule.suites) assigned.add(s);
for (const s of map.PAGE_SUITES) assigned.add(s);
for (const s of map.CORE_SCOPE.suites) assigned.add(s);
for (const c of map.CONTRACT_SCOPES) for (const s of c.suites) assigned.add(s);
for (const s of map.LOCK_SUITES) assigned.add(s);
for (const s of suites) check(assigned.has(s), `suite assigned to no scope: ${s}`);
for (const s of assigned) check(suites.includes(s), `map names a suite that does not exist: ${s}`);

// 4. No dead rules; exceptions and full-class entries are real + reasoned.
for (const [name, area] of Object.entries(map.AREAS)) {
  check(area.suites.length > 0, `area ${name} has no suites`);
  for (const p of area.prefixes) {
    check(tracked.some((f) => !f.includes('/') && f.startsWith(p)),
      `area ${name} prefix matches nothing: ${p}`);
  }
  for (const f of area.files) check(trackedSet.has(f), `area ${name} names untracked file: ${f}`);
}
for (const rule of map.DIRECTORY_RULES) {
  check(tracked.some((f) => f.startsWith(rule.prefix)), `directory rule matches nothing: ${rule.prefix}`);
  check(typeof rule.reason === 'string' && rule.reason.length > 0, `directory rule lacks a reason: ${rule.prefix}`);
}
for (const f of map.FULL_SUITE_FILES) check(trackedSet.has(f), `full-suite-class file untracked: ${f}`);
for (const ex of map.PER_FILE_EXCEPTIONS) {
  check(trackedSet.has(ex.file), `exception names untracked file: ${ex.file}`);
  check(typeof ex.reason === 'string' && ex.reason.length > 0, `exception lacks a reason: ${ex.file}`);
}

// 5. The selection machinery itself is full-suite class. (The
// registry DATA files left this list in Step 2 — they are
// contract data now and select their contract's scope, §13/§14;
// the registry INDEX files that assemble the split pieces stay
// full-class, as does the map's shared cross-cutting data table.)
for (const rel of ['scripts/test-map.cjs', 'scripts/affected-tests.cjs',
  'scripts/run-tests.cjs', '.github/workflows/deploy-pages.yml',
  'PRODUCTION_SHA', 'quest-test-harness.cjs',
  'storage-registry.cjs', 'pressable-registry.cjs',
  'scripts/map-data/shared.cjs']) {
  check(map.resolveFile(rel).full === true, `expected full-suite class: ${rel}`);
}

// 6. Selector spot-checks.
const one = map.resolveChangeSet(['addition-engine.js']);
check(one.mode === 'subset', 'one-file addition change is a subset');
check(one.suites.includes('addition-quest.test.cjs'), 'addition change selects addition suites');
check(!one.suites.includes('free-play.test.cjs'), 'addition change does not select explore suites');
check(!one.suites.includes('cancellation-board.test.cjs'), 'addition change does not select pure cancellation unit suites');
check(!one.suites.includes('power-final-box.test.cjs'), 'addition change does not select pure power unit suites');
check(map.resolveChangeSet(['twin-parity-registry.cjs']).mode === 'subset',
  'registry DATA change is a contract subset since Step 2 (exact scope pinned in §14)');
check(map.resolveChangeSet(['some-brand-new-module.js']).mode === 'full', 'unmapped file is full (fail-safe)');
const docs = map.resolveChangeSet(['README.md']);
check(docs.mode === 'subset' && docs.suites.length === 0, 'docs-only change selects no suites');
const page = map.resolveChangeSet(['addition-play.html']);
check(page.mode === 'subset', 'page change is a subset');
for (const s of ['play-capacity.test.cjs', 'environment.test.cjs', 'holiday-effects.test.cjs']) {
  check(page.suites.includes(s), `page rule selects ${s} (PR #115 seed)`);
}
const self = map.resolveChangeSet(['power-range.test.cjs']);
check(self.suites.includes('power-range.test.cjs'), 'a changed suite selects itself');
const seasonal = map.resolveChangeSet(['holiday-effects.js']);
check(seasonal.gates.includes('seasonal'), 'seasonal change selects the seasonal gate');
// Step 2 retired the page-loads escalation for covered files:
// quest-dom.js is covered core, so its change selects the core
// suites plus the suites of the contracts it participates in
// (twin-parity) — NOT the quest pages' boot suites.
const sharedModule = map.resolveChangeSet(['quest-dom.js']);
check(sharedModule.mode === 'subset', 'covered core module change is a subset, not full');
for (const s of ['quest-geometry.test.cjs', 'twin-parity.test.cjs']) {
  check(sharedModule.suites.includes(s), `covered core change selects ${s} for quest-dom.js`);
}
for (const s of ['addition-rendered.test.cjs', 'cancellation-ui.test.cjs', 'unified-quest.test.cjs']) {
  check(!sharedModule.suites.includes(s), `covered core change does NOT select page-boot suite ${s} (page-loads retired)`);
}
const powerShared = map.resolveChangeSet(['power-of-ten.js']);
check(powerShared.suites.includes('power-range.test.cjs'), 'power-of-ten.js selects its power area suites');
check(powerShared.suites.includes('storage-registry.test.cjs'),
  'power-of-ten.js participates in the storage contract and selects its pinning suite');
check(!powerShared.suites.includes('addition-rendered.test.cjs'),
  'power-of-ten.js does NOT select quest page-boot suites (page-loads retired)');
const model = map.resolveChangeSet(['game.js']);
check(model.mode === 'subset' && model.suites.includes('test.cjs'),
  'game.js is the counting model and selects test.cjs');
// Floor engine-age set-level rule (2026-12-31): the scan reads
// every shipped root *.js source, so any subset-mode change set
// touching one selects it — the hole that let PR #410's tree and
// PR #414's `.at(` name collision reach main uncaught when the
// scan sat full-inventory-only in the tooling area. Change sets
// that cannot add a post-floor use to a shipped source (docs,
// tests-only, styles, page markup, nested tooling) do not.
check(map.isShippedRootSource('arrow-render.js'), 'floor rule: a root .js is a shipped root source');
check(!map.isShippedRootSource('floor-engine-age.test.cjs'), 'floor rule: a root .cjs suite is not a shipped root source');
check(!map.isShippedRootSource('some.test.js'), 'floor rule: a root .test.js is not a shipped root source');
check(!map.isShippedRootSource('scripts/floor-profile.cjs'), 'floor rule: a nested tooling file is not a shipped root source');
for (const files of [['arrow-render.js'], ['addition-engine.js'],
  ['arrow-render.js', 'power-big-ten.test.cjs', 'power-of-ten.css', 'power-of-ten.js']]) {
  const r = map.resolveChangeSet(files);
  check(r.mode === 'subset' && r.suites.includes('floor-engine-age.test.cjs'),
    `floor rule: shipped-source change selects the scan: ${files.join(', ')}`);
}
for (const files of [['power-range.test.cjs'],
  ['floor-absence.test.cjs', 'scripts/map-data/areas/shapes.cjs'],
  ['quest-shared.css'], ['shape-quest.html'],
  ['scripts/seasonal/seasonal-clock.js']]) {
  const r = map.resolveChangeSet(files);
  check(r.mode === 'subset' && !r.suites.includes('floor-engine-age.test.cjs'),
    `floor rule: non-shipped-source change does not select the scan: ${files.join(', ')}`);
}

// 7. Page-loads tables are pinned to the pages themselves: re-derive
// each page's local .js/.css reference set and compare.
for (const [page, entry] of Object.entries(map.PAGE_LOADS)) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  const derived = new Set();
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const u = m[1].split('?')[0].replace(/^\.\//, '');
    if (/\.(js|css)$/.test(u) && !u.includes('/')) derived.add(u);
  }
  const declared = new Set(entry.loads);
  check(derived.size === declared.size && [...derived].every((f) => declared.has(f)),
    `PAGE_LOADS loads drifted from ${page} — update scripts/map-data/pages/`);
  check(map.AREAS[entry.bootArea], `PAGE_LOADS bootArea exists for ${page}`);
  for (const s of entry.bootSuites) check(suites.includes(s), `PAGE_LOADS names a missing suite: ${s}`);
}

// 8. Delta-subset re-verify (2026-12-25): in a scratch git history,
// the selector's changed set must union the PR's own files with the
// files main brought in since the branch's previously synced base —
// exact for merge-based branch updates, never under-selecting in
// the other shapes. Fixture files are real map names so selection
// resolves through the real map.
{
  const os = require('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'affected-delta-'));
  try {
    fs.mkdirSync(path.join(tmp, 'scripts'));
    for (const f of ['affected-tests.cjs', 'test-map.cjs', 'size-caps.cjs', 'selector-measure.cjs']) {
      fs.copyFileSync(path.join(root, 'scripts', f), path.join(tmp, 'scripts', f));
    }
    // Step 2: the map's registration DATA lives under
    // scripts/map-data/ and the copied map requires it.
    fs.cpSync(path.join(root, 'scripts', 'map-data'), path.join(tmp, 'scripts', 'map-data'), { recursive: true });
    const g = (...args) => execFileSync('git', args, { cwd: tmp, encoding: 'utf8' }).trim();
    g('init', '-q', '-b', 'main');
    g('config', 'user.email', 'lock@test');
    g('config', 'user.name', 'lock');
    const put = (name, text) => fs.writeFileSync(path.join(tmp, name), text);
    const select = (base, head) => execFileSync('node',
      [path.join(tmp, 'scripts', 'affected-tests.cjs'), '--base', base, '--head', head],
      { cwd: tmp, encoding: 'utf8' });
    put('addition-engine.js', 'a'); put('counting-voice.js', 'c'); put('quest-test-harness.cjs', 'r');
    g('add', '-A'); g('commit', '-qm', 'base');
    const b0 = g('rev-parse', 'HEAD');
    g('checkout', '-qb', 'feat');
    put('addition-engine.js', 'a2'); g('commit', '-qam', 'feat');
    const h1 = g('rev-parse', 'HEAD');
    let out = select(b0, h1);
    check(out.includes('mode=subset'), 'delta fixture: fresh PR is a subset');
    check(out.includes('# delta re-verify: 0 file(s)'), 'delta fixture: fresh PR has empty delta');
    g('checkout', '-q', 'main');
    put('counting-voice.js', 'c2'); g('commit', '-qam', 'main counting');
    const b1 = g('rev-parse', 'HEAD');
    // Branch not yet updated: the delta must still cover what main
    // brought in since the branch point.
    out = select(b1, h1);
    check(out.includes('# delta re-verify: 1 file(s)'), 'delta fixture: un-updated branch delta covers main-side file');
    check(out.split('\n')[1].includes('counting-voice.test.cjs'), 'delta fixture: delta selects the counting suites');
    // Merge-based update (the ruleset's update path): re-verify must
    // keep covering the main-side file via the delta.
    g('checkout', '-q', 'feat'); g('merge', '-q', '--no-edit', b1);
    const h2 = g('rev-parse', 'HEAD');
    out = select(b1, h2);
    check(out.includes('mode=subset'), 'delta fixture: updated branch stays a subset');
    check(out.split('\n')[1].includes('counting-voice.test.cjs'), 'delta fixture: updated branch delta still selects counting suites');
    // Second update bringing in a fallback-class file: full.
    g('checkout', '-q', 'main');
    put('quest-test-harness.cjs', 'r2'); g('commit', '-qam', 'main harness');
    const b2 = g('rev-parse', 'HEAD');
    g('checkout', '-q', 'feat'); g('merge', '-q', '--no-edit', b2);
    const h3 = g('rev-parse', 'HEAD');
    out = select(b2, h3);
    check(out.includes('mode=full'), 'delta fixture: fallback-class file in the delta selects full');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// 9. Workflow-step inventory (pipeline-principles enforcement,
// 2026-12-25): every step of the deploy workflow is declared in the
// map exactly once — as an inventory run (suites/gates, two scopes),
// as the selection machinery, or as a named exception carrying its
// scope and reason. A new workflow step, gate, or check therefore
// cannot land without either a subset path or a reviewed exception.
{
  const yaml = fs.readFileSync(
    path.join(root, '.github', 'workflows', 'deploy-pages.yml'), 'utf8');
  // Job blocks and step names, parsed as text (no YAML parser is
  // vendored; same approach as workflow.test.cjs).
  const jobs = {};
  {
    let current = null;
    let inJobs = false;
    for (const line of yaml.split('\n')) {
      if (line === 'jobs:') { inJobs = true; continue; }
      const m = inJobs && line.match(/^  ([a-z][a-z0-9-]*):$/);
      if (m) { current = m[1]; jobs[current] = []; }
      else if (current) {
        const s = line.match(/^      - name: (.+)$/);
        if (s) jobs[current].push(s[1]);
      }
    }
  }
  check(Object.keys(jobs).length > 0, 'workflow inventory: parsed at least one job');
  for (const [jobId, stepNames] of Object.entries(jobs)) {
    const declared = map.WORKFLOW_STEPS[jobId];
    check(Array.isArray(declared), `workflow inventory: job declared in map: ${jobId}`);
    if (!Array.isArray(declared)) continue;
    const declaredNames = declared.map((d) => d.step);
    check(new Set(declaredNames).size === declaredNames.length,
      `workflow inventory: no step declared twice in job ${jobId}`);
    for (const name of stepNames) {
      check(declaredNames.includes(name),
        `workflow inventory: undeclared step in ${jobId}: "${name}" — declare it in scripts/test-map.cjs WORKFLOW_STEPS (inventory run, machinery, or named exception)`);
    }
    for (const name of declaredNames) {
      check(stepNames.includes(name),
        `workflow inventory: declared step no longer exists in ${jobId}: "${name}"`);
    }
    for (const d of declared) {
      check(['inventory-suites', 'inventory-gate', 'inventory-machinery', 'exception'].includes(d.kind),
        `workflow inventory: known class for ${jobId} step "${d.step}"`);
      check(typeof d.scope === 'string' && d.scope.length > 0,
        `workflow inventory: scope recorded for ${jobId} step "${d.step}"`);
      if (d.kind === 'exception') {
        check(typeof d.reason === 'string' && d.reason.length > 0,
          `workflow inventory: exception carries its reason: ${jobId} step "${d.step}"`);
      }
      if (d.kind === 'inventory-gate') {
        check(map.GATES.includes(d.gate),
          `workflow inventory: gate step names a real gate: "${d.step}"`);
      }
    }
  }
  for (const jobId of Object.keys(map.WORKFLOW_STEPS)) {
    check(Object.prototype.hasOwnProperty.call(jobs, jobId),
      `workflow inventory: declared job exists in workflow: ${jobId}`);
  }
  // The two scopes of the suite inventory are both present, and both
  // gates appear as gate steps.
  const allDeclared = Object.values(map.WORKFLOW_STEPS).flat();
  const suiteScopes = allDeclared.filter((d) => d.kind === 'inventory-suites').map((d) => d.scope);
  check(suiteScopes.some((s) => s.startsWith('subset')), 'workflow inventory: a subset-scope suite step is declared');
  check(suiteScopes.some((s) => s.startsWith('full')), 'workflow inventory: a full-scope suite step is declared');
  for (const g of map.GATES) {
    check(allDeclared.some((d) => d.kind === 'inventory-gate' && d.gate === g),
      `workflow inventory: gate declared as a workflow step: ${g}`);
  }
  // Non-workflow checks are declared too, name real files, and carry
  // scope + reason.
  for (const c of map.NON_WORKFLOW_CHECKS) {
    check(trackedSet.has(c.name), `workflow inventory: non-workflow check exists: ${c.name}`);
    check(typeof c.scope === 'string' && c.scope.length > 0,
      `workflow inventory: non-workflow check scope recorded: ${c.name}`);
    check(typeof c.reason === 'string' && c.reason.length > 0,
      `workflow inventory: non-workflow check reason recorded: ${c.name}`);
  }
}

// 10. Top-level silo gate (2026-12-25): gradual, DECOUPLED from
// ordinary fixes, before/after comparison. The raw check flags
// every unallowed top-level file in ONE tree; the gate's fail
// decision is the selector's diff between the base tree and the
// head tree, so only a genuinely new top-level file can fail a
// change. The allowed list is short, real, and reasoned; every
// other root file is claimed by exactly the silo the gate would
// name for a new file.
{
  const allowed = new Set(map.TOP_LEVEL_ALLOWED.map((e) => e.file));
  check(allowed.size === map.TOP_LEVEL_ALLOWED.length, 'top-level gate: allowed list has no duplicates');
  for (const e of map.TOP_LEVEL_ALLOWED) {
    check(trackedSet.has(e.file), `top-level gate: allowed file exists: ${e.file}`);
    check(typeof e.reason === 'string' && e.reason.length > 0, `top-level gate: allowed file carries a reason: ${e.file}`);
    if (e.reason.startsWith('pin-blocked')) {
      check(/TRUSTED_TOOLING_SHA|pinned/i.test(e.reason), `top-level gate: pin-blocked reason names the pin: ${e.file}`);
    }
  }
  // Every tracked root file is exactly one of: allowed, docs class,
  // or silo-claimed (so the gate can always name a folder).
  for (const rel of tracked) {
    if (rel.includes('/')) continue;
    if (allowed.has(rel) || map.isDocsFile(rel)) continue;
    check(map.siloAreaFor(rel) !== null, `top-level gate: root file claimed by no silo and not allowed: ${rel}`);
  }
  const exists = () => true;
  const gone = () => false;
  // Raw single-tree scan: an empty set, nested files, allowed
  // files, and docs never appear.
  check(map.topLevelViolations([], exists).length === 0, 'top-level gate: empty set has no violations');
  check(map.topLevelViolations(['scripts/test-map.cjs'], exists).length === 0, 'top-level gate: nested files never violate');
  check(map.topLevelViolations(['index.html'], exists).length === 0, 'top-level gate: allowed page never violates');
  check(map.topLevelViolations(['README.md'], exists).length === 0, 'top-level gate: docs never violate');
  // The raw scan flags an unallowed root file and names its silo —
  // whether it FAILS a change is the selector's before/after diff
  // (§12), not this scan.
  const v = map.topLevelViolations(['addition-engine.js'], exists);
  check(v.length === 1 && v[0].area === 'addition', 'top-level gate: raw scan flags a top-level subject, naming addition/');
  const vs = map.topLevelViolations(['power-range.test.cjs'], exists);
  check(vs.length === 1 && vs[0].area === 'power', 'top-level gate: raw scan flags a top-level suite, naming its silo');
  // A file absent from the tree (deleted / moved away) is not at
  // the top level in that tree and is not flagged.
  check(map.topLevelViolations(['addition-engine.js'], gone).length === 0, 'top-level gate: absent file never violates');
  // Selector integration (--files mode compares against HEAD):
  // an existing top-level file is in both trees, so the diff is
  // empty — decoupled, it passes edited or not.
  const sel = (filesArg) => execFileSync('node',
    [path.join(root, 'scripts', 'affected-tests.cjs'), '--files', filesArg],
    { cwd: root, encoding: 'utf8' });
  // Step 3 trim (runtime only — no assertion removed or weakened):
  // these facts used to cost three selector spawns, the first of
  // them spawned twice by a repeated call. The violations line is
  // a per-file union, empty for a combined set only if it is
  // empty for every file in it, so one combined run proves the
  // same facts; the per-file labels stay, so a failure still
  // names the fact that failed (bisect by re-running the selector
  // on the single file). The one-file --files shape stays covered
  // by §11's spawn.
  const selCombined = sel('addition-engine.js,index.html,tooling/affected-tests.test.cjs');
  const noViolations = selCombined.includes('top_level_violations=\n') || selCombined.includes('top_level_violations=\r');
  check(noViolations,
    'top-level gate: selector diff passes an existing top-level file');
  check(noViolations,
    'top-level gate: selector reports no violation for an allowed page');
  check(selCombined.includes('top_level_violations='),
    'top-level gate: selector runs on a silo-folder file');
}

// 11. Size caps (2026-12-25): gradual, DECOUPLED from ordinary
// fixes, same before/after model as §10. Caps are the recorded
// constants; the raw scan flags every over-cap entry in ONE
// tree; the gate's fail decision is the selector's before/after
// diff (§12). There is no baseline file: the before tree is the
// baseline.
{
  const caps = require('../scripts/size-caps.cjs');
  check(caps.FILE_LINES_CAP === 600, 'size caps: file cap is the recorded 600');
  check(caps.FUNCTION_LINES_CAP === 60, 'size caps: function lines cap is the recorded 60');
  check(caps.FUNCTION_COMPLEXITY_CAP === 15, 'size caps: function complexity cap is the recorded 15');
  check(!fs.existsSync(path.join(root, 'scripts', 'size-baseline.json')),
    'size caps: no hand-maintained baseline file (the before tree is the baseline)');
  const read = (rel) => { try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch { return null; } };
  check(caps.sizeViolations(['index.html'], read).length === 0,
    'size caps: a set without code files has no violations');
  check(caps.sizeViolations(['scripts/test-map.cjs'], read)
    .every((v) => v.file === 'scripts/test-map.cjs'),
    'size caps: raw scan only ever names files in the set it is given');
  // The raw scan flags the real over-cap entries of a legacy file —
  // whether they fail a change is the before/after diff (§12).
  const raw = caps.sizeViolations(['addition-quest.js'], read);
  check(raw.some((v) => v.name === '(file)'), 'size caps: raw scan flags an over-cap legacy file');
  check(raw.some((v) => v.name === 'initQuest'), 'size caps: raw scan flags an over-cap legacy function');
  // A synthetic over-cap function is flagged by the raw scan; a
  // small one is not.
  const big = 'function huge() {\n' + '  let x = 0;\n'.repeat(150) + '  return x;\n}\n';
  const synth = caps.sizeViolations(['new-module.js'], () => big);
  check(synth.some((v) => v.name === 'huge'), 'size caps: raw scan flags a synthetic over-cap function');
  const small = caps.sizeViolations(['new-module.js'], () => 'function tiny() { return 1; }\n');
  check(small.length === 0, 'size caps: small new function passes the raw scan');
  // Selector integration (--files mode compares against HEAD):
  // a legacy over-cap file is over cap in both trees, so the
  // diff is empty — decoupled, it passes edited or not.
  const selOut = execFileSync('node',
    [path.join(root, 'scripts', 'affected-tests.cjs'), '--files', 'addition-quest.js'],
    { cwd: root, encoding: 'utf8' });
  check(selOut.includes('size_violations=\n') || selOut.includes('size_violations=\r'),
    'size caps: selector diff passes a legacy over-cap file (decoupled)');
}

// 12. Decoupled gates end-to-end (2026-12-25): in a scratch git
// history, the selector's before/after diff must pass edits to
// existing top-level and over-cap code, and fail only genuinely
// new violations. Fixture scripts are the real selector + map +
// scanner, copied in (same style as §8).
{
  const os = require('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'affected-gates-'));
  try {
    fs.mkdirSync(path.join(tmp, 'scripts'));
    for (const f of ['affected-tests.cjs', 'test-map.cjs', 'size-caps.cjs', 'selector-measure.cjs']) {
      fs.copyFileSync(path.join(root, 'scripts', f), path.join(tmp, 'scripts', f));
    }
    // Step 2: the map's registration DATA lives under
    // scripts/map-data/ and the copied map requires it.
    fs.cpSync(path.join(root, 'scripts', 'map-data'), path.join(tmp, 'scripts', 'map-data'), { recursive: true });
    const g = (...args) => execFileSync('git', args, { cwd: tmp, encoding: 'utf8' }).trim();
    g('init', '-q', '-b', 'main');
    g('config', 'user.email', 'lock@test');
    g('config', 'user.name', 'lock');
    const put = (name, text) => fs.writeFileSync(path.join(tmp, name), text);
    const select = (base, head) => execFileSync('node',
      [path.join(tmp, 'scripts', 'affected-tests.cjs'), '--base', base, '--head', head],
      { cwd: tmp, encoding: 'utf8' });
    const bigFn = (name, n) => `function ${name}() {\n` + '  let x = 0;\n'.repeat(n) + '  return x;\n}\n';
    // Base tree: a small top-level file, and an over-cap function
    // in a nested file (over the 60-line function cap).
    put('addition-engine.js', 'a');
    put('scripts/big.js', bigFn('bigFn', 70));
    g('add', '-A'); g('commit', '-qm', 'base');
    const b0 = g('rev-parse', 'HEAD');
    g('checkout', '-qb', 'feat');
    // (a) Edit BOTH legacy offenders: still top-level, still over
    // cap — present in both trees, so the diff is empty.
    put('addition-engine.js', 'a2');
    put('scripts/big.js', bigFn('bigFn', 72));
    g('commit', '-qam', 'edit legacy');
    let out = select(b0, g('rev-parse', 'HEAD'));
    check(out.includes('top_level_violations=\n') || out.includes('top_level_violations=\r'),
      'gate diff: editing an existing top-level file passes');
    check(out.includes('size_violations=\n') || out.includes('size_violations=\r'),
      'gate diff: editing an existing over-cap function passes');
    // (b) Add a genuinely NEW top-level file: fails, naming its silo.
    put('addition-newfile.js', 'n');
    g('add', '-A'); g('commit', '-qm', 'new top-level file');
    out = select(b0, g('rev-parse', 'HEAD'));
    check(out.includes('top_level_violations=addition-newfile.js@addition'),
      'gate diff: a new top-level file fails, naming its silo');
    check(out.includes('size_violations=\n') || out.includes('size_violations=\r'),
      'gate diff: the new small file adds no size violation');
    // (c) Add a genuinely NEW over-cap function to an existing
    // file: fails on size only.
    put('scripts/big.js', bigFn('bigFn', 72) + bigFn('hugeFn', 70));
    g('commit', '-qam', 'new over-cap function');
    out = select(b0, g('rev-parse', 'HEAD'));
    check(out.includes('size_violations=scripts/big.js:hugeFn:'),
      'gate diff: a new over-cap function in an existing file fails');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// 13. Contract-first scopes (Step 1 declared them report-only;
// Step 2 wired them into selection): the declarations must name
// real files/suites/areas. The deep Step-2 pins — data/logic
// separation, registry derivations, the leak closures, and the
// negative controls — live in tooling/contract-map.test.cjs.
{
  for (const f of map.CORE_SCOPE.files) {
    check(trackedSet.has(f), `core scope: file exists: ${f}`);
    check(map.resolveFile(f).matched.length > 0, `core scope: file resolves in the map: ${f}`);
  }
  for (const s of map.CORE_SCOPE.suites) check(suites.includes(s), `core scope: suite exists: ${s}`);
  const contractNames = new Set();
  for (const c of map.CONTRACT_SCOPES) {
    check(!contractNames.has(c.name), `contract scope: name declared once: ${c.name}`);
    contractNames.add(c.name);
    for (const f of [...c.dataFiles, ...c.logicFiles, ...c.memberFiles]) {
      check(trackedSet.has(f), `contract scope ${c.name}: file exists: ${f}`);
    }
    for (const s of c.suites) check(suites.includes(s), `contract scope ${c.name}: suite exists: ${s}`);
    for (const a of c.consumerAreas) check(map.AREAS[a], `contract scope ${c.name}: consumer area exists: ${a}`);
  }
  for (const f of map.CONTRACT_LOGIC_FILES) check(trackedSet.has(f), `contract logic file exists: ${f}`);
}

console.log(`Affected-tests map lock passed: ${checks} checks over ${tracked.length} tracked files, ${suites.length} suites`);
