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
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { resolveChangeSet, GATES } = require('./test-map.cjs');

function changedFilesBetween(base, head, root) {
  const out = execFileSync(
    'git', ['diff', '--name-only', `${base}...${head}`],
    { cwd: root, encoding: 'utf8' });
  return out.split('\n').map((s) => s.trim()).filter(Boolean);
}

function main() {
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
  if (opts.files) files = opts.files.split(',').map((s) => s.trim()).filter(Boolean);
  else if (opts.filesFrom) files = fs.readFileSync(opts.filesFrom, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
  else if (opts.base) files = changedFilesBetween(opts.base, opts.head || 'HEAD', root);
  else throw new Error('one of --base, --files, --files-from is required');

  const result = resolveChangeSet(files);
  console.log(`mode=${result.mode}`);
  console.log(`suites=${result.mode === 'subset' ? result.suites.join(',') : ''}`);
  console.log(`gates=${result.gates.join(',')}`);
  console.log(`# ${files.length} changed file(s)`);
  for (const reason of result.reasons) console.log(`# ${reason}`);
  if (result.mode === 'full') {
    console.log('# full inventory: all suites + gates ' + GATES.join(','));
  }
}

try {
  main();
} catch (err) {
  // Fail safe: a selector error selects everything.
  console.log('mode=full');
  console.log('suites=');
  console.log(`gates=${GATES.join(',')}`);
  console.log(`# selector error, failing safe to full: ${err && err.message}`);
}
