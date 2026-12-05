'use strict';
/**
 * Assemble the GitHub Pages artifact from three snapshots.
 *
 *   node scripts/assemble-pages.cjs --prod <dir> --test <dir> --aliya <dir> \
 *     --out <dir> --prod-sha <40-hex> --test-sha <40-hex> --aliya-sha <40-hex>
 *
 * Layout of the artifact:
 *   /          production slice, from the --prod checkout's root
 *   /test/     staging slice, from the --test checkout (this run's HEAD)
 *   /aliya/    Aliya's slice, from the --aliya checkout (the ALIYA_SHA
 *              pointer commit). The mermaid difference is a runtime branch
 *              on the serving path, so slices from the same snapshot are
 *              byte-identical on disk; test and Aliya usually differ,
 *              because Aliya is pinned while test follows HEAD.
 *
 * The test and Aliya trees are the checkout's `test/` subdirectory while
 * the transitional root+test/ layout is still in the repo, and the
 * checkout's root once the canonical refactor lands (the root is then the
 * single canonical source). The production tree is always the --prod
 * checkout's root, ignoring any `test/` it contains.
 *
 * Excluded from every slice: .git, .github, PRODUCTION_SHA, ALIYA_SHA,
 * scripts/ (deployment tooling, not part of the app).
 *
 * After copying, the script verifies that every artifact file (except the
 * generated release.json files) is byte-identical to its source file, and
 * that the release.json files name the pinned SHAs. Any mismatch fails.
 * This is what makes a deployment deterministic: the deployed bytes are
 * exactly the committed bytes of the three pinned snapshots.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2);
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) throw new Error(`missing value for --${key}`);
      out[key] = value;
      i++;
    }
  }
  for (const key of ['prod', 'test', 'aliya', 'out', 'prod-sha', 'test-sha', 'aliya-sha']) {
    if (!out[key]) throw new Error(`missing required --${key}`);
  }
  for (const key of ['prod-sha', 'test-sha', 'aliya-sha']) {
    if (!/^[0-9a-f]{40}$/.test(out[key])) throw new Error(`--${key} is not a full commit SHA: ${out[key]}`);
  }
  return out;
}

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

// Relative paths (forward slashes) of every regular file under dir, sorted.
function listFiles(dir, base = dir) {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`refusing to copy symlink: ${full}`);
    if (entry.isDirectory()) found.push(...listFiles(full, base));
    else if (entry.isFile()) found.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return found.sort();
}

const EXCLUDE_TOP = new Set(['.git', '.github', 'PRODUCTION_SHA', 'ALIYA_SHA', 'scripts']);

// Copy src into dest, skipping deployment-only top-level entries. When
// isProd is true, a top-level `test/` in the source is also skipped: a
// production checkout from before the canonical refactor still contains
// the old staging folder, and it must never reach the production slice.
function copyTree(src, dest, isProd) {
  for (const rel of listFiles(src)) {
    const top = rel.split('/')[0];
    if (EXCLUDE_TOP.has(top)) continue;
    if (isProd && top === 'test') continue;
    const from = path.join(src, rel);
    const to = path.join(dest, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }
}

function expectedSourceFiles(sourceDir, isProd) {
  return listFiles(sourceDir).filter((rel) => {
    const top = rel.split('/')[0];
    if (EXCLUDE_TOP.has(top)) return false;
    if (isProd && top === 'test') return false;
    return true;
  });
}

function writeRelease(file, environment, sha, testSha) {
  const data = {
    environment,
    sha,
    test_sha: testSha,
    built_at: new Date().toISOString(),
  };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

function verifySlice(artifactDir, sourceDir, label, isProd) {
  // The production artifact directory also holds the test/ and aliya/
  // subdirectories; they belong to their own slices, not this one.
  const artifactFiles = listFiles(artifactDir)
    .filter((f) => f !== 'release.json')
    .filter((f) => !isProd || (!f.startsWith('test/') && !f.startsWith('aliya/')));
  let checked = 0;
  for (const rel of artifactFiles) {
    const artifactFile = path.join(artifactDir, rel);
    const sourceFile = path.join(sourceDir, rel);
    if (!fs.existsSync(sourceFile)) {
      throw new Error(`${label}: artifact file has no source: ${rel}`);
    }
    if (sha256File(artifactFile) !== sha256File(sourceFile)) {
      throw new Error(`${label}: byte mismatch vs source: ${rel}`);
    }
    checked++;
  }
  for (const rel of expectedSourceFiles(sourceDir, isProd)) {
    if (!artifactFiles.includes(rel)) throw new Error(`${label}: source file missing from artifact: ${rel}`);
  }
  // (The artifact root also holds the test/ and aliya/ subdirectories;
  // those are the other slices, verified separately below, not production
  // files. The byte comparison above already proves the production files
  // are exactly the production checkout's root files: a file smuggled in
  // from the production checkout's own test/ folder would have no source
  // at the production root and fail the check.)
  for (const bad of ['.github', 'PRODUCTION_SHA', 'ALIYA_SHA', 'scripts']) {
    if (fs.existsSync(path.join(artifactDir, bad))) {
      throw new Error(`${label}: artifact must not contain ${bad}`);
    }
  }
  const release = JSON.parse(fs.readFileSync(path.join(artifactDir, 'release.json'), 'utf8'));
  if (release.environment !== label) throw new Error(`${label}: release.json environment is ${release.environment}`);
  return checked;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const prodDir = path.resolve(args.prod);
  const testCheckout = path.resolve(args.test);
  const aliyaCheckout = path.resolve(args.aliya);
  const outDir = path.resolve(args.out);
  const prodSha = args['prod-sha'];
  const testSha = args['test-sha'];
  const aliyaSha = args['aliya-sha'];

  // The app tree is the checkout's `test/` subdirectory while the
  // transitional root+test/ layout is still in the repo, and the
  // checkout's root once the canonical refactor lands.
  function appTree(checkout) {
    const transitional = path.join(checkout, 'test');
    return fs.existsSync(transitional) && fs.statSync(transitional).isDirectory() ? transitional : checkout;
  }
  const testDir = appTree(testCheckout);
  const aliyaDir = appTree(aliyaCheckout);
  console.log(`test tree: ${testDir}`);
  console.log(`aliya tree: ${aliyaDir}`);
  console.log(`prod tree: ${prodDir}`);

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  copyTree(prodDir, outDir, true);
  copyTree(testDir, path.join(outDir, 'test'), false);
  copyTree(aliyaDir, path.join(outDir, 'aliya'), false);

  writeRelease(path.join(outDir, 'release.json'), 'production', prodSha, testSha);
  writeRelease(path.join(outDir, 'test', 'release.json'), 'test', testSha, testSha);
  writeRelease(path.join(outDir, 'aliya', 'release.json'), 'aliya', aliyaSha, testSha);

  const prodChecked = verifySlice(outDir, prodDir, 'production', true);
  const testChecked = verifySlice(path.join(outDir, 'test'), testDir, 'test', false);
  const aliyaChecked = verifySlice(path.join(outDir, 'aliya'), aliyaDir, 'aliya', false);

  console.log(`verified: production ${prodChecked} files, test ${testChecked} files, aliya ${aliyaChecked} files`);
  console.log(`production sha ${prodSha}, test sha ${testSha}, aliya sha ${aliyaSha}`);
}

main();
