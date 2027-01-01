'use strict';
/* Parallel test runner: independent Node processes, complete discovery.
 *
 *   NODE_PATH=/tmp/jsdom-deps/node_modules node scripts/run-tests.cjs [options] [filter...]
 *
 * Options:
 *   --concurrency N   max simultaneous test processes
 *                     (default: min(4, os.cpus().length); 1 = sequential)
 *   --timeout MS      per-file diagnostic timeout (default 180000);
 *                     a file exceeding it is killed and reported as failed
 *   --json PATH       also write machine-readable results to PATH
 *   --shuffle SEED    deterministic shuffle of start order (determinism checks)
 *   --budget-file MS  warn (not fail) when a file exceeds MS (default 20000)
 *   --budget-total MS warn (not fail) when aggregate wall time exceeds MS
 *                     (default 60000)
 *   --list            print discovered entry points and exit
 *   --only a,b,c      run exactly these entry points (comma-separated
 *                     file names; an unknown name is an error). Used by
 *                     CI's affected-subset selection — see
 *                     scripts/affected-tests.cjs and TESTING.md.
 *   --root DIR        test root (default: repo root containing scripts/)
 *
 * Discovery is exhaustive and fail-closed: test.cjs, test-themes.cjs and
 * every *.test.cjs in the repo root. A filter argument restricts the run
 * to files whose name contains it (for local iteration); CI runs with no
 * filter, so every entry point is always accounted for. Each suite runs
 * in its own process (isolation: no shared globals, timers or DOM), its
 * output is captured and shown in full on failure, and the runner exits
 * nonzero if any suite fails or times out.
 *
 * Runtime-error capture (error-capture strategy part 1, 2026-12-27):
 * every suite process is started with
 * `--require scripts/error-capture-preload.cjs`, which records
 * runtime errors occurring during the suite (window errors, jsdom
 * errors, unhandled rejections, console.error) and forces that
 * suite's exit code to 1 if any survive the one allowlist
 * (scripts/error-capture-allowlist.cjs). A runtime error in
 * development therefore fails the run in the same run instead of
 * evaporating. Set MATHACHOO_ERROR_CAPTURE=0 to disable injection
 * (triage/comparison runs only; CI never sets it). Per-file durations and the
 * aggregate wall time are always printed so performance regressions are
 * visible; budgets warn rather than fail until runner variability is
 * characterized (see scripts/TESTING.md). Suites must not share temp
 * files or ports; use fs.mkdtempSync for scratch space.
 */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let root = path.resolve(__dirname, '..');

function discover() {
  const entries = fs.readdirSync(root);
  const files = [];
  for (const name of ['test.cjs', 'test-themes.cjs']) {
    if (!entries.includes(name)) throw new Error(`required test entry point missing: ${name}`);
    files.push(name);
  }
  for (const name of entries.filter((f) => f.endsWith('.test.cjs')).sort()) files.push(name);
  // Silo folders (2026-12-25): suites that have moved into a silo
  // folder sit one level down and are discovered by relative path;
  // the map still names suites by bare file name, and --only below
  // matches either form. Tooling directories whose suites are not
  // part of this inventory are not silos.
  const SKIP_DIRS = new Set(['.git', 'node_modules', 'scripts', 'audio', 'art', '.github']);
  for (const name of entries.sort()) {
    if (SKIP_DIRS.has(name)) continue;
    const dir = path.join(root, name);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const inner of fs.readdirSync(dir).filter((f) => f.endsWith('.test.cjs')).sort()) {
      files.push(`${name}/${inner}`);
    }
  }
  return files;
}

function parseArgs(argv) {
  const opts = {
    concurrency: Math.min(4, os.cpus().length || 1),
    timeout: 180000,
    json: null,
    shuffle: null,
    budgetFile: 20000,
    budgetTotal: 60000,
    list: false,
    only: null,
    root: null,
    filters: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`${arg} needs a value`);
      return argv[++i];
    };
    if (arg === '--concurrency') opts.concurrency = Math.max(1, parseInt(next(), 10) || 1);
    else if (arg === '--timeout') opts.timeout = Math.max(1000, parseInt(next(), 10) || 180000);
    else if (arg === '--json') opts.json = next();
    else if (arg === '--shuffle') opts.shuffle = parseInt(next(), 10) || 1;
    else if (arg === '--budget-file') opts.budgetFile = parseInt(next(), 10) || 0;
    else if (arg === '--budget-total') opts.budgetTotal = parseInt(next(), 10) || 0;
    else if (arg === '--list') opts.list = true;
    else if (arg === '--only') opts.only = next().split(',').map((s) => s.trim()).filter(Boolean);
    else if (arg === '--root') opts.root = next();
    else if (arg.startsWith('--')) throw new Error(`unknown option: ${arg}`);
    else opts.filters.push(arg);
  }
  return opts;
}

function shuffled(files, seed) {
  const out = files.slice();
  let s = seed >>> 0 || 1;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const ERROR_CAPTURE_PRELOAD = path.join(__dirname, 'error-capture-preload.cjs');
const ERROR_CAPTURE_ON = process.env.MATHACHOO_ERROR_CAPTURE !== '0' &&
  fs.existsSync(ERROR_CAPTURE_PRELOAD);

function runOne(file, timeoutMs) {
  return new Promise((resolve) => {
    const started = Date.now();
    const args = ERROR_CAPTURE_ON ? ['--require', ERROR_CAPTURE_PRELOAD, file] : [file];
    const child = spawn(process.execPath, args, {
      cwd: root,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ file, ms: Date.now() - started, exit: -1, timedOut, output: out + String(err) });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ file, ms: Date.now() - started, exit: timedOut ? -2 : code, timedOut, output: out });
    });
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.root) root = path.resolve(opts.root);
  let files = discover();
  if (opts.list) {
    console.log(files.join('\n'));
    console.log(`${files.length} test entry points`);
    return;
  }
  if (opts.only) {
    const wanted = new Set(opts.only);
    const unknown = opts.only.filter((f) =>
      !files.includes(f) && !files.some((d) => d.split('/').pop() === f));
    if (unknown.length) throw new Error(`--only names undiscovered entry points: ${unknown.join(', ')}`);
    files = files.filter((f) => wanted.has(f) || wanted.has(f.split('/').pop()));
    if (!files.length) throw new Error('--only selected no entry points');
  }
  if (opts.filters.length) {
    files = files.filter((f) => opts.filters.some((needle) => f.includes(needle)));
    if (!files.length) throw new Error(`no test entry points match: ${opts.filters.join(', ')}`);
  }
  // Longest-first start order (file size is a rough proxy for suite cost)
  // keeps the tail short; --shuffle overrides for determinism checks.
  let queue = files.slice().sort((a, b) =>
    fs.statSync(path.join(root, b)).size - fs.statSync(path.join(root, a)).size);
  if (opts.shuffle !== null) queue = shuffled(queue, opts.shuffle);

  console.log(`Running ${files.length} test files, concurrency ${opts.concurrency}, per-file timeout ${opts.timeout}ms`);
  const wallStart = Date.now();
  const results = [];
  let index = 0;
  async function worker() {
    while (index < queue.length) {
      const file = queue[index++];
      const result = await runOne(file, opts.timeout);
      results.push(result);
      const status = result.timedOut ? 'TIMEOUT' : result.exit === 0 ? 'ok' : `FAIL(${result.exit})`;
      // Show each suite's final line: an async suite that silently
      // exits before its completion log is visible here, not hidden.
      const lastLine = result.output.trim().split('\n').pop() || '(no output)';
      console.log(`  ${status.padEnd(9)} ${String(result.ms).padStart(7)}ms  ${file}  ${lastLine.slice(0, 110)}`);
    }
  }
  await Promise.all(Array.from({ length: Math.min(opts.concurrency, queue.length) }, worker));
  const wallMs = Date.now() - wallStart;

  const failures = results.filter((r) => r.exit !== 0);
  for (const failure of failures) {
    console.log(`\n===== ${failure.file} ${failure.timedOut ? `timed out after ${opts.timeout}ms` : `exited ${failure.exit}`} =====`);
    console.log(failure.output.trim() || '(no output)');
  }

  const sorted = results.slice().sort((a, b) => b.ms - a.ms);
  const durations = results.map((r) => r.ms).sort((a, b) => a - b);
  const median = durations[Math.floor(durations.length / 2)] || 0;
  const sum = durations.reduce((a, b) => a + b, 0);
  console.log('\nSlowest files:');
  for (const r of sorted.slice(0, 10)) console.log(`  ${String(r.ms).padStart(7)}ms  ${r.file}`);
  console.log(`\n${results.length - failures.length}/${results.length} files passed; ` +
    `wall ${wallMs}ms, sum of file times ${sum}ms, median file ${median}ms, worst file ${sorted[0] ? sorted[0].ms : 0}ms (${sorted[0] ? sorted[0].file : '-'})`);

  const warnings = [];
  if (opts.budgetFile > 0) {
    for (const r of sorted.filter((r) => r.ms > opts.budgetFile)) {
      warnings.push(`${r.file} took ${r.ms}ms (per-file budget ${opts.budgetFile}ms)`);
    }
  }
  if (opts.budgetTotal > 0 && wallMs > opts.budgetTotal && !opts.filters.length) {
    warnings.push(`aggregate wall ${wallMs}ms exceeds budget ${opts.budgetTotal}ms`);
  }
  for (const warning of warnings) console.log(`::warning::performance budget: ${warning}`);

  if (opts.json) {
    fs.writeFileSync(opts.json, JSON.stringify({
      date: new Date().toISOString(),
      node: process.version,
      cpus: os.cpus().length,
      concurrency: opts.concurrency,
      wallMs,
      sumMs: sum,
      medianMs: median,
      failures: failures.map((f) => f.file),
      results: sorted.map(({ file, ms, exit, timedOut }) => ({ file, ms, exit, timedOut })),
    }, null, 2));
  }
  // Standing measurement (Step 2): one private JSONL row per run —
  // see scripts/selector-measure.cjs. Fail-soft by construction.
  try {
    const { appendRun } = require('./selector-measure.cjs');
    let sha = null;
    try {
      sha = require('node:child_process')
        .execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    } catch { /* not a git tree (scratch roots) */ }
    appendRun({
      kind: 'run',
      date: new Date().toISOString(),
      sha,
      mode: opts.only ? 'subset' : 'full',
      suites: results.length,
      wall_ms: wallMs,
      escalations: [],
    }, root);
  } catch { /* measurement never fails a run */ }
  if (failures.length) {
    console.error(`\nFAILED: ${failures.map((f) => f.file).join(', ')}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err && err.stack || err);
  process.exit(1);
});
