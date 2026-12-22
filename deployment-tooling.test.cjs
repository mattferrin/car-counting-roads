/* Trusted deployment tooling: artifact validation and main freshness.
 * Synthetic fixtures only; no network, credentials, or production data.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  validateArtifact,
} = require('./scripts/deployment/validate-artifact.cjs');
const {
  evaluateFreshness,
  fetchFreshness,
} = require('./scripts/deployment/freshness.cjs');

const PROD = 'a'.repeat(40);
const TEST = 'b'.repeat(40);
const AYAN = 'c'.repeat(40);
const ALIYA = 'd'.repeat(40);
const expected = { prod: PROD, test: TEST, ayan: AYAN, aliya: ALIYA };

let checks = 0;

function makeArtifact() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mathachoo-artifact-'));
  for (const [prefix, environment, sha] of [
    ['', 'production', PROD],
    ['test', 'test', TEST],
    ['ayan', 'ayan', AYAN],
    ['aliya', 'aliya', ALIYA],
  ]) {
    const dir = path.join(root, prefix);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'release.json'), JSON.stringify({
      environment,
      sha,
      test_sha: TEST,
      built_at: '2026-12-21T00:00:00.000Z',
    }));
    fs.writeFileSync(path.join(dir, 'index.html'), `<title>${environment}</title>`);
  }
  return root;
}

function withArtifact(fn) {
  const root = makeArtifact();
  try {
    fn(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

// A well-formed artifact validates and its tree hash is stable.
withArtifact((root) => {
  const first = validateArtifact(root, expected);
  const second = validateArtifact(root, expected, first.treeSha256);
  assert.equal(second.treeSha256, first.treeSha256);
  assert.equal(first.files, 8);
  checks++;
});

// Any byte change after prepare changes the tree hash.
withArtifact((root) => {
  const first = validateArtifact(root, expected);
  fs.appendFileSync(path.join(root, 'test', 'index.html'), 'tampered');
  assert.throws(
    () => validateArtifact(root, expected, first.treeSha256),
    /tree hash mismatch/,
  );
  checks++;
});

// A production slice cannot silently carry test or another pointer SHA.
withArtifact((root) => {
  const releasePath = path.join(root, 'release.json');
  const release = JSON.parse(fs.readFileSync(releasePath, 'utf8'));
  release.sha = TEST;
  fs.writeFileSync(releasePath, JSON.stringify(release));
  assert.throws(() => validateArtifact(root, expected), /release\.json sha/);
  checks++;
});

// Links, deployment controls, and credential-like files are rejected as
// data, never followed or published.
withArtifact((root) => {
  fs.symlinkSync('index.html', path.join(root, 'linked.html'));
  assert.throws(() => validateArtifact(root, expected), /symlink in artifact/);
  checks++;
});
withArtifact((root) => {
  fs.writeFileSync(path.join(root, 'wrangler.jsonc'), '{}');
  assert.throws(() => validateArtifact(root, expected), /forbidden artifact path/);
  checks++;
});
withArtifact((root) => {
  fs.writeFileSync(path.join(root, '.env'), 'synthetic');
  assert.throws(() => validateArtifact(root, expected), /sensitive artifact path/);
  checks++;
});

// Freshness requires HEAD and every pointer to match exactly.
assert.equal(evaluateFreshness(
  { head: TEST, prod: PROD, ayan: AYAN, aliya: ALIYA },
  { head: TEST, prod: PROD, ayan: AYAN, aliya: ALIYA },
), true);
assert.equal(evaluateFreshness(
  { head: TEST, prod: TEST, ayan: AYAN, aliya: ALIYA },
  { head: TEST, prod: PROD, ayan: AYAN, aliya: ALIYA },
), false);
checks++;

// The API reader treats pointer contents as data and sends the token only
// as an Authorization header to the configured GitHub API origin.
(async () => {
  const seen = [];
  const fetchImpl = async (url, options) => {
    seen.push([url, options.headers.Authorization]);
    let body;
    if (url.endsWith('/branches/main')) {
      body = { commit: { sha: TEST } };
    } else if (url.includes('/contents/PRODUCTION_SHA')) {
      body = { encoding: 'base64', content: Buffer.from(`${PROD}\n`).toString('base64') };
    } else if (url.includes('/contents/AYAN_SHA')) {
      body = { encoding: 'base64', content: Buffer.from(`${AYAN}\n`).toString('base64') };
    } else if (url.includes('/contents/ALIYA_SHA')) {
      body = { encoding: 'base64', content: Buffer.from(`${ALIYA}\n`).toString('base64') };
    } else {
      throw new Error(`unexpected URL ${url}`);
    }
    return { ok: true, status: 200, json: async () => body };
  };
  const result = await fetchFreshness(fetchImpl, {
    GITHUB_API_URL: 'https://api.github.test',
    GITHUB_REPOSITORY: 'example/mathachoo',
    GITHUB_SHA: TEST,
    EXPECTED_PROD_SHA: PROD,
    EXPECTED_AYAN_SHA: AYAN,
    EXPECTED_ALIYA_SHA: ALIYA,
    GH_TOKEN: 'synthetic-token',
  });
  assert.equal(result.deploy, true);
  assert.equal(seen.length, 4);
  assert(seen.every(([url, auth]) => url.startsWith('https://api.github.test/') && auth === 'Bearer synthetic-token'));
  checks++;
  console.log(`Deployment tooling passed: ${checks} cases — artifact identity/tree-hash/link/control/credential rejection and exact main freshness.`);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
