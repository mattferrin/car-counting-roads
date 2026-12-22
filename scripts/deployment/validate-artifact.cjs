'use strict';
/**
 * Validate an assembled Mathachoo site artifact as untrusted data.
 *
 * This script is executed only from the workflow's trusted tooling
 * checkout. It proves the four release identities, rejects links and
 * non-regular files, enforces publication size/count bounds, rejects
 * deployment-control or credential-like paths, and computes a tree hash
 * that publication jobs compare with prepare's output.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_FILES = 20000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_BYTES = 100 * 1024 * 1024;
const SHA_RE = /^[0-9a-f]{40}$/;
const FORBIDDEN_TOP = new Set([
  '.git', '.github', 'scripts', 'PRODUCTION_SHA', 'AYAN_SHA', 'ALIYA_SHA',
  '_redirects', '_headers', 'wrangler.jsonc',
]);

function assertSha(name, value) {
  if (!SHA_RE.test(value || '')) throw new Error(`${name} is not a full commit SHA`);
}

function isSensitivePath(rel) {
  return rel.split('/').some((segment) => {
    const name = segment.toLowerCase();
    return name === '.env' || name.startsWith('.env.') ||
      name === '.dev.vars' || name.startsWith('.dev.vars.') ||
      name === '.npmrc' || name === '.netrc' || name === '.wrangler' ||
      name === 'node_modules' || name === '.aws' || name === '.ssh' ||
      name === 'credentials' || name === 'credentials.json' ||
      name.startsWith('id_rsa') || name.startsWith('id_ed25519') ||
      /\.(pem|key|p12|pfx)$/.test(name) ||
      /\.(sqlite3?|db)(-.+)?$/.test(name) ||
      /\.sql$/.test(name) ||
      /(report|export|telemetry).*\.json$/.test(name);
  });
}

function listFiles(root) {
  const files = [];
  function walk(dir, prefix) {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const abs = path.join(dir, entry.name);
      const stat = fs.lstatSync(abs);
      if (stat.isSymbolicLink()) throw new Error(`symlink in artifact: ${rel}`);
      if (stat.isDirectory()) walk(abs, rel);
      else if (stat.isFile()) files.push({ rel, abs, size: stat.size });
      else throw new Error(`non-regular file in artifact: ${rel}`);
    }
  }
  walk(root, '');
  return files.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
}

function validateArtifact(root, expected, expectedTreeSha256) {
  for (const [name, value] of Object.entries(expected)) assertSha(name, value);
  const rootStat = fs.lstatSync(root);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new Error('artifact root is not a real directory');
  }

  const slices = [
    ['', 'production', expected.prod],
    ['test', 'test', expected.test],
    ['ayan', 'ayan', expected.ayan],
    ['aliya', 'aliya', expected.aliya],
  ];
  for (const [prefix, environment, sha] of slices) {
    const releasePath = path.join(root, prefix, 'release.json');
    const release = JSON.parse(fs.readFileSync(releasePath, 'utf8'));
    if (release.environment !== environment) {
      throw new Error(`${prefix || '.'}/release.json environment is ${release.environment}`);
    }
    if (release.sha !== sha) {
      throw new Error(`${prefix || '.'}/release.json sha is ${release.sha}, expected ${sha}`);
    }
    if (release.test_sha !== expected.test) {
      throw new Error(`${prefix || '.'}/release.json test_sha is ${release.test_sha}, expected ${expected.test}`);
    }
  }

  const files = listFiles(root);
  if (files.length === 0 || files.length > MAX_FILES) {
    throw new Error(`artifact file count out of bounds: ${files.length}`);
  }
  let total = 0;
  let largest = 0;
  const digest = crypto.createHash('sha256');
  for (const file of files) {
    if (FORBIDDEN_TOP.has(file.rel.split('/')[0])) {
      throw new Error(`forbidden artifact path: ${file.rel}`);
    }
    if (isSensitivePath(file.rel)) {
      throw new Error(`sensitive artifact path: ${file.rel}`);
    }
    total += file.size;
    largest = Math.max(largest, file.size);
    digest.update(file.rel);
    digest.update('\0');
    digest.update(String(file.size));
    digest.update('\0');
    digest.update(fs.readFileSync(file.abs));
    digest.update('\0');
  }
  if (largest > MAX_FILE_BYTES) throw new Error(`artifact file too large: ${largest}`);
  if (total > MAX_TOTAL_BYTES) throw new Error(`artifact too large: ${total}`);

  const treeSha256 = digest.digest('hex');
  if (expectedTreeSha256 && treeSha256 !== expectedTreeSha256) {
    throw new Error(`artifact tree hash mismatch: ${treeSha256} != ${expectedTreeSha256}`);
  }
  return { files: files.length, totalBytes: total, largestBytes: largest, treeSha256 };
}

function main() {
  const root = process.argv[2] || 'site';
  const expected = {
    prod: process.env.EXPECTED_PROD_SHA,
    test: process.env.GITHUB_SHA,
    ayan: process.env.EXPECTED_AYAN_SHA,
    aliya: process.env.EXPECTED_ALIYA_SHA,
  };
  const result = validateArtifact(root, expected, process.env.EXPECTED_TREE_SHA256 || undefined);
  console.log(
    `validated artifact: ${result.files} files, ${result.totalBytes} bytes, tree ${result.treeSha256}`,
  );
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `tree_sha256=${result.treeSha256}\n`);
  }
}

if (require.main === module) main();

module.exports = {
  MAX_FILES,
  MAX_FILE_BYTES,
  MAX_TOTAL_BYTES,
  isSensitivePath,
  validateArtifact,
};
