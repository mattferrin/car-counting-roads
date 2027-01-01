'use strict';
/* Affected-test selection for the verify job (see scripts/TESTING.md,
 * "Pipeline gating", and scripts/test-map.cjs for the map itself).
 *
 *   node scripts/affected-tests.cjs --base <sha> [--head <sha>]
 *   node scripts/affected-tests.cjs --files a.js,b.css
 *   node scripts/affected-tests.cjs --files-from changed.txt
 *
 * Computes the changed-file set (merge-base diff, so deletions and
 * renames count — a deleted page selects its area exactly like an
 * edited one), resolves it through the map, and prints:
 *   mode=full|subset
 *   suites=<comma-separated suite file names>   (subset mode only)
 *   gates=<comma-separated gate names>
 * plus a human-readable per-file reason list on stderr... no: reasons
 * go to stdout after a `#` marker line so CI logs keep them; the
 * key=value lines come first for $GITHUB_OUTPUT-style parsing.
 *
 * FAIL-SAFE: any file the map does not claim, and any shared-
 * infrastructure file, yields mode=full. An error anywhere in this
 * script also yields mode=full (exit 0 with mode=full) — selection
 * must never be able to fail a build green by crashing; the workflow
 * treats a missing/garbled selection as full as well.
 *
 * DELTA-SUBSET RE-VERIFY (2026-12-25): branches must be up to date
 * with main before merging (combination risk: two branches can each
 * pass their own subset yet combine badly). Updating must stay
 * cheap, so in --base mode the changed set is the union of
 *   (a) the PR's own files (merge-base diff base...head), and
 *   (b) the DELTA: files main brought in since the branch's
 *       previously synced base, derived from git bookkeeping only —
 *       the most recent main-sync merge in the branch's own
 *       first-parent history gives the previously verified head,
 *       whose merge-base with the new base is the old base; with no
 *       sync merge, the branch point itself is the old base.
 * Both sets resolve through the same map, so a fallback-class file
 * in either selects the full inventory. If the old base cannot be
 * established at all, this script errors and the fail-safe above
 * selects full — never a smaller set on a guess.
 */
const { execFileSync, execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { resolveChangeSet, GATES, topLevelViolations } = require('./test-map.cjs');
const { sizeViolations } = require('./size-caps.cjs');
const { appendRun } = require('./selector-measure.cjs');

function changedFilesBetween(base, head, root) {
  const out = execFileSync(
    'git', ['diff', '--name-only', `${base}...${head}`],
    { cwd: root, encoding: 'utf8' });
  return out.split('\n').map((s) => s.trim()).filter(Boolean);
}

// ---------------------------------------------------------------------
// Decoupled gates — BEFORE/AFTER COMPARISON (2026-12-25). The silo
// (top-level) check and the size-cap check each run over the
// change's own touched files on BOTH trees, in parallel child
// processes: the merge-base tree (before) and the PR head tree
// (after, the working tree). The fail decision is the DIFF of the
// two results, identity-matched (same file; same file + function
// for size): a violation present after that was not present
// before fails; a violation present in both passes, edited or
// not. The before tree is the baseline — computed fresh on every
// PR, it cannot go stale, and no hand-maintained list is kept.
// ---------------------------------------------------------------------

// Both raw checks over one tree. For 'before', file contents and
// existence come from git objects at scanBase; for 'after', from
// the working tree.
function gateScan(source, scanBase, files, root) {
  let read; let exists;
  if (source === 'after') {
    read = (rel) => { try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch { return null; } };
    exists = (rel) => fs.existsSync(path.join(root, rel));
  } else {
    read = (rel) => {
      try { return execFileSync('git', ['show', `${scanBase}:${rel}`], { cwd: root, encoding: 'utf8' }); }
      catch { return null; }
    };
    exists = (rel) => {
      try { execFileSync('git', ['cat-file', '-e', `${scanBase}:${rel}`], { cwd: root, stdio: 'pipe' }); return true; }
      catch { return false; }
    };
  }
  return { top: topLevelViolations(files, exists), size: sizeViolations(files, read) };
}

function gateDiff(after, before) {
  const beforeTop = new Set(before.top.map((v) => v.file));
  const beforeSize = new Set(before.size.map((v) => `${v.file}:${v.name}`));
  return {
    top: after.top.filter((v) => !beforeTop.has(v.file)),
    size: after.size.filter((v) => !beforeSize.has(`${v.file}:${v.name}`)),
  };
}

// One gate scan in a child process (so before and after run in
// parallel). Resolves with the parsed {top, size} JSON.
function runGateScan(source, scanBase, files, root) {
  return new Promise((resolve, reject) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-scan-'));
    const listFile = path.join(dir, 'files.txt');
    fs.writeFileSync(listFile, files.join('\n'));
    execFile('node', [__filename, '--gate-scan', source, '--scan-base', scanBase, '--files-from', listFile],
      { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
      (err, stdout) => {
        fs.rmSync(dir, { recursive: true, force: true });
        if (err) { reject(err); return; }
        try { resolve(JSON.parse(stdout.trim().split('\n').pop())); } catch (e) { reject(e); }
      });
  });
}

// Internal mode: print one tree's raw gate scan as JSON. Errors
// exit non-zero so the parent selector treats them as a selector
// error (fail-safe full), never as a pass.
function gateMain() {
  const argv = process.argv.slice(2);
  const source = argv[argv.indexOf('--gate-scan') + 1];
  const scanBase = argv[argv.indexOf('--scan-base') + 1];
  const listFile = argv[argv.indexOf('--files-from') + 1];
  const root = path.resolve(__dirname, '..');
  const files = fs.readFileSync(listFile, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
  console.log(JSON.stringify(gateScan(source, scanBase, files, root)));
}

function git(root, args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

function isAncestor(root, anc, desc) {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', anc, desc],
      { cwd: root, stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

function parentsOf(root, sha) {
  const line = git(root, ['rev-list', '--parents', '-n', '1', sha]);
  return line.split(/\s+/).filter(Boolean).slice(1);
}

// The branch head behind a (possible) merge-commit head: for a
// pull_request run, --head is the refs/pull/N/merge commit whose
// first parent is the branch head and whose second parent is the
// base tip the branch was merged against.
function branchHead(root, base, head) {
  const parents = parentsOf(root, head);
  if (parents.length >= 2 && isAncestor(root, parents[1], base)) return parents[0];
  return head;
}

// Old base for the delta: the main tip the branch had synced as of
// its previously verified head, recovered from the branch's own
// history. The previously verified head is the first parent of the
// most recent main-sync merge in the branch's own first-parent
// history (GitHub's "update branch" and the ruleset's update path
// both produce such merge commits); with no sync merge, the branch
// head itself is the previous head and its merge-base with the new
// base is the branch point. The result is exact for merge-based
// updates and a superset of the true delta in every other shape
// reachable here; it never under-selects. Throws when nothing can
// be established; the caller fails safe to full.
function previouslySyncedBase(root, base, head) {
  const chain = git(root, ['rev-list', '--first-parent', head])
    .split('\n').map((s) => s.trim()).filter(Boolean);
  // The branch's own commits: the first-parent chain down to (but
  // excluding) the first commit that is already in the base's
  // history — main's own merges below that point are not this
  // branch's sync events.
  const own = [];
  for (const commit of chain) {
    if (commit !== head && isAncestor(root, commit, base)) break;
    own.push(commit);
  }
  let prevHead = head;
  for (const commit of own) {
    const parents = parentsOf(root, commit);
    if (parents.length >= 2 && isAncestor(root, parents[1], base)) {
      prevHead = parents[0];
      break;
    }
  }
  return git(root, ['merge-base', prevHead, base]);
}

function deltaFilesSince(root, base, head) {
  const oldBase = previouslySyncedBase(root, base, branchHead(root, base, head));
  if (oldBase === base) return { oldBase, files: [] };
  const out = execFileSync(
    'git', ['diff', '--name-only', `${oldBase}..${base}`],
    { cwd: root, encoding: 'utf8' });
  return { oldBase, files: out.split('\n').map((s) => s.trim()).filter(Boolean) };
}

// Standing measurement (Step 2): one private JSONL row per
// selection, appended after the result is computed — see
// scripts/selector-measure.cjs for the record and its rules.
// Escalations are the reasons that widened the pick: every
// FULL-forcing reason, plus contract-data and map-data picks.
function measureSelection(root, opts, files, result, started) {
  let sha = null;
  try {
    sha = git(root, ['rev-parse', opts.head || 'HEAD']);
  } catch { /* a scratch tree may have no commits yet */ }
  const escalations = result.reasons.filter((r) =>
    r.includes('FULL') || r.includes('contract-data:') || r.includes('map-data:'));
  appendRun({
    kind: 'select',
    date: new Date().toISOString(),
    sha,
    mode: result.mode,
    suites: result.mode === 'subset' ? result.suites.length : null,
    wall_ms: Date.now() - started,
    escalations,
    files: files.length,
  }, root);
}

async function main() {
  const measureStarted = Date.now();
  const argv = process.argv.slice(2);
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--base') opts.base = argv[++i];
    else if (argv[i] === '--head') opts.head = argv[++i];
    else if (argv[i] === '--files') opts.files = argv[++i];
    else if (argv[i] === '--files-from') opts.filesFrom = argv[++i];
    else throw new Error(`unknown argument: ${argv[i]}`);
  }
  const root = path.resolve(__dirname, '..');
  let files;
  let delta = null;
  let ownFiles = null;
  let scanBase = 'HEAD';
  if (opts.files) { files = opts.files.split(',').map((s) => s.trim()).filter(Boolean); ownFiles = files.slice(); }
  else if (opts.filesFrom) { files = fs.readFileSync(opts.filesFrom, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean); ownFiles = files.slice(); }
  else if (opts.base) {
    files = changedFilesBetween(opts.base, opts.head || 'HEAD', root);
    ownFiles = files.slice();
    // The before tree for the gate comparison is the merge-base:
    // what this branch actually diverged from.
    try { scanBase = git(root, ['merge-base', opts.base, opts.head || 'HEAD']); } catch { scanBase = opts.base; }
    // Delta-subset re-verify: union in the files main brought in
    // since the branch's previously synced base, so re-verifying an
    // updated branch re-tests exactly what the combination changed.
    delta = deltaFilesSince(root, opts.base, opts.head || 'HEAD');
    const seen = new Set(files);
    for (const f of delta.files) if (!seen.has(f)) { seen.add(f); files.push(f); }
  } else throw new Error('one of --base, --files, --files-from is required');

  // Gradual gates, DECOUPLED from ordinary fixes (2026-12-25),
  // before/after comparison: both raw checks run over the PR's
  // own changed files (ownFiles — captured above, before the
  // delta union added main's files for selection; files main
  // brought in are not this PR's touches and are never evaluated)
  // on the before tree (scanBase) and the after tree (working
  // tree), IN PARALLEL, and only the diff — violations present
  // after that were not present before — is printed as machine
  // lines the workflow's select step fails on.
  const scanAfterP = runGateScan('after', scanBase, ownFiles, root);
  const scanBeforeP = runGateScan('before', scanBase, ownFiles, root);
  const [scanAfter, scanBefore] = await Promise.all([scanAfterP, scanBeforeP]);
  const gate = gateDiff(scanAfter, scanBefore);
  const topViolations = gate.top;
  const sizeViol = gate.size;

  const result = resolveChangeSet(files);
  console.log(`mode=${result.mode}`);
  console.log(`suites=${result.mode === 'subset' ? result.suites.join(',') : ''}`);
  console.log(`gates=${result.gates.join(',')}`);
  console.log(`top_level_violations=${topViolations.map((v) => `${v.file}@${v.area || 'undeclared'}`).join(',')}`);
  console.log(`size_violations=${sizeViol.map((v) => `${v.file}:${v.name}:${v.lines}:${v.complexity}`).join(',')}`);
  for (const v of topViolations) {
    console.log(`# TOP-LEVEL: ${v.file} is at the top level in this change but was not in the base tree — file it into its silo folder (${v.area ? `${v.area}/` : 'declare its silo in scripts/test-map.cjs'}) as part of this change, or add it to TOP_LEVEL_ALLOWED in scripts/test-map.cjs with a one-line reason`);
  }
  for (const v of sizeViol) {
    console.log(`# SIZE: ${v.file} ${v.name} — ${v.cap}, and it did not cross that cap in the base tree (before/after comparison: code already over cap in the base tree never fails and is shrunk only in dedicated shrink PRs)`);
  }
  console.log(`# ${files.length} changed file(s)`);
  if (delta) {
    console.log(`# delta re-verify: ${delta.files.length} file(s) brought in by main since previously synced base ${delta.oldBase.slice(0, 12)}`);
  }
  for (const reason of result.reasons) console.log(`# ${reason}`);
  if (result.mode === 'full') {
    console.log('# full inventory: all suites + gates ' + GATES.join(','));
  }
  measureSelection(root, opts, files, result, measureStarted);
}

if (process.argv.includes('--gate-scan')) {
  // Internal gate-scan mode: errors exit non-zero (see gateMain).
  try { gateMain(); } catch (err) {
    console.error(`gate scan error: ${err && err.message}`);
    process.exit(1);
  }
} else {
  main().catch((err) => {
    // Fail safe: a selector error selects everything.
    console.log('mode=full');
    console.log('suites=');
    console.log(`gates=${GATES.join(',')}`);
    console.log(`# selector error, failing safe to full: ${err && err.message}`);
  });
}
