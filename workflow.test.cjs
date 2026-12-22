/* NODE_PATH=/home/hatch/workspace/cancellation-quest/node_modules node workflow.test.cjs
 * Deploy workflow (.github/workflows/deploy-pages.yml): the retry,
 * freshness and dual-provider publication guards. No YAML parser is
 * vendored, so this reads the file as text the way
 * release-check.test.cjs reads pages as text. Covers: the Pages
 * upload/deploy steps name the same attempt-scoped artifact
 * (github-pages-<run_attempt>); the early freshness check gates the
 * suite; verify+prepare are cancellable while both publication jobs
 * are serialized per destination (pages / cloudflare,
 * cancel-in-progress: false) and independent of each other; prepare
 * assembles once and uploads one shared artifact both providers
 * download; each publication job re-checks freshness after acquiring
 * its lock, immediately before publishing, and gates publish+verify
 * on it; Cloudflare is disabled by default, fails visibly when
 * enabled without credentials, and its token is scoped to its own
 * job's config-check/deploy steps; Pages permissions live only on
 * the Pages job; exact-SHA provenance, trusted-tooling isolation, no Actions caches,
 * pinned Wrangler, and the Cloudflare adapter templates;
 * every external action pinned to a full commit SHA (no mutable
 * tags); manual dispatch restricted to main in every job; and no
 * telemetry-allowlist registration step (pending/manual, reported
 * in the workflow summary, no telemetry token in CI).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const yaml = fs.readFileSync(path.join(root, '.github', 'workflows', 'deploy-pages.yml'), 'utf8');
const lines = yaml.split('\n');

// Split into job blocks ("  <job-id>:" under jobs:).
const jobs = {};
{
  let current = null;
  let inJobs = false;
  for (const line of lines) {
    if (line === 'jobs:') { inJobs = true; continue; }
    const jobMatch = inJobs && line.match(/^  ([a-z][a-z0-9-]*):$/);
    if (jobMatch) {
      current = jobMatch[1];
      jobs[current] = '';
    } else if (current) {
      jobs[current] += line + '\n';
    }
  }
}
for (const id of ['verify', 'prepare', 'deploy-pages', 'deploy-cloudflare']) {
  assert(jobs[id], `workflow has a ${id} job`);
}

// Steps within one job block, keyed by step name ("- name: ...").
function stepsIn(jobText) {
  const steps = [];
  let current = null;
  for (const line of jobText.split('\n')) {
    const stepMatch = line.match(/^      - name: (.+)$/);
    if (stepMatch) {
      current = { name: stepMatch[1], body: '' };
      steps.push(current);
    } else if (current) {
      current.body += line + '\n';
    }
  }
  return steps;
}
function step(jobId, name) {
  const found = stepsIn(jobs[jobId]).find((s) => s.name === name);
  assert(found, `${jobId} job has a step named "${name}"`);
  return found;
}
function stepIndex(jobId, name) {
  const idx = stepsIn(jobs[jobId]).findIndex((s) => s.name === name);
  assert(idx !== -1, `${jobId} job has a step named "${name}"`);
  return idx;
}

let checks = 0;

// (1) Pages upload and deploy name the same attempt-scoped artifact.
const upload = step('deploy-pages', 'Upload Pages artifact');
const deploy = step('deploy-pages', 'Deploy to GitHub Pages');
const uploadName = upload.body.match(/^\s+name: (.+)$/m);
assert(uploadName, 'upload step sets an artifact name');
const deployName = deploy.body.match(/^\s+artifact_name: (.+)$/m);
assert(deployName, 'deploy step sets artifact_name');
assert.equal(uploadName[1].trim(), 'github-pages-${{ github.run_attempt }}',
  'upload names the attempt-scoped artifact');
assert.equal(deployName[1].trim(), uploadName[1].trim(),
  'deploy names the same artifact as upload');
assert(!/^github-pages$/.test(uploadName[1].trim()),
  'upload does not rely on the bare default name');
checks++;

// (2) The early freshness check still exists and gates the suite.
const early = step('verify', 'Skip if a newer run supersedes this one');
assert(early.body.includes('id: fresh'), 'early check outputs deploy decision');
assert(early.body.includes('trusted-src/scripts/deployment/freshness.cjs'), 'early check uses trusted freshness tooling');
const suite = step('verify', 'Run the full test suite (HEAD source)');
assert(suite.body.includes("steps.fresh.outputs.deploy == 'true'"),
  'test suite is gated on the early check');
checks++;

// (3) Job graph: verify -> prepare -> two independent publication
// jobs. Neither provider needs the other; both need verify+prepare
// and are gated on the early freshness output. Verify and prepare
// are cancellable per ref; publication is serialized per destination
// with cancel-in-progress: false under stable group names.
assert(jobs.prepare.includes('needs: verify'), 'prepare needs verify');
for (const id of ['prepare', 'deploy-pages', 'deploy-cloudflare']) {
  assert(jobs[id].includes("needs.verify.outputs.deploy == 'true'"),
    `${id} is gated on the early freshness check`);
}
for (const id of ['deploy-pages', 'deploy-cloudflare']) {
  assert(jobs[id].includes('needs: [verify, prepare]'), `${id} needs verify and prepare`);
}
assert(!/needs:.*deploy-cloudflare/.test(jobs['deploy-pages']),
  'Pages publication does not depend on Cloudflare');
assert(!/needs:.*deploy-pages/.test(jobs['deploy-cloudflare']),
  'Cloudflare publication does not depend on Pages');
assert(jobs.verify.includes('group: verify-${{ github.event.pull_request.number || github.ref }}'), 'verify concurrency is per-PR/ref');
assert(jobs.prepare.includes('group: prepare-${{ github.ref }}'), 'prepare concurrency is per-ref');
assert(jobs.verify.includes('cancel-in-progress: true'), 'superseded verification is cancelled');
assert(jobs.prepare.includes('cancel-in-progress: true'), 'superseded preparation is cancelled');
assert(jobs['deploy-pages'].includes('group: pages'), 'Pages concurrency group is pages');
assert(jobs['deploy-cloudflare'].includes('group: cloudflare'), 'Cloudflare concurrency group is cloudflare');
for (const id of ['deploy-pages', 'deploy-cloudflare']) {
  assert(jobs[id].includes('cancel-in-progress: false'), `${id} publication is never cancelled`);
  assert(!jobs[id].includes('cancel-in-progress: true'), `${id} has no cancellable concurrency`);
}
assert(!jobs.verify.includes('pages: write'), 'verify job cannot publish');
assert(!jobs.prepare.includes('pages: write'), 'prepare job cannot publish');
assert(jobs['deploy-pages'].includes('pages: write'), 'Pages job holds pages permission');
assert(jobs['deploy-pages'].includes('id-token: write'), 'Pages job holds id-token permission');
assert(!jobs['deploy-cloudflare'].includes('pages: write'), 'Cloudflare job has no Pages permission');
assert(!jobs['deploy-cloudflare'].includes('id-token: write'), 'Cloudflare job has no id-token permission');
checks++;

// (4) Prepare assembles once from exact provenance and uploads one
// shared artifact; both providers download that same artifact.
// The shared name is run-id-scoped (stable across attempts, with
// overwrite) so re-running only a failed publish job still finds it;
// include-hidden-files keeps it byte-complete.
const verifiedCheckout = step('prepare', 'Check out the verified commit (test source)');
assert(verifiedCheckout.body.includes('ref: ${{ github.sha }}'), 'prepare checks out the verified SHA');
for (const ref of ['prod_sha', 'ayan_sha', 'aliya_sha']) {
  assert(jobs.prepare.includes(`ref: \${{ needs.verify.outputs.${ref} }}`),
    `prepare checks out the ${ref} snapshot verify read`);
}
const assemble = step('prepare', 'Assemble the four slices and verify bytes');
assert(assemble.body.includes('node trusted-src/scripts/assemble-pages.cjs'), 'assemble uses trusted tooling');
assert(assemble.body.includes('--ayan ayan-src'), 'assemble passes the Ayan checkout');
assert(assemble.body.includes('--ayan-sha'), 'assemble passes the Ayan SHA');
assert(assemble.body.includes('--prod prod-src'), 'assemble still passes the production checkout');
assert(assemble.body.includes('--aliya aliya-src'), 'assemble still passes the Aliya checkout');
const sharedUpload = step('prepare', 'Upload shared site artifact');
assert(/actions\/upload-artifact@[0-9a-f]{40} # v4/.test(sharedUpload.body), 'shared artifact uses SHA-pinned upload-artifact');
assert(sharedUpload.body.includes('name: site-${{ github.run_id }}'),
  'shared artifact is named by run id (stable across attempts)');
assert(sharedUpload.body.includes('include-hidden-files: true'),
  'shared artifact includes dotfiles (byte-complete)');
assert(sharedUpload.body.includes('overwrite: true'), 'shared artifact can be re-uploaded on re-run');
assert(sharedUpload.body.includes('if-no-files-found: error'), 'empty shared artifact fails loudly');
for (const id of ['deploy-pages', 'deploy-cloudflare']) {
  const download = step(id, 'Download shared site artifact');
  assert(/actions\/download-artifact@[0-9a-f]{40} # v4/.test(download.body), `${id} downloads the shared artifact via SHA-pinned download-artifact`);
  assert(download.body.includes('artifact-ids: ${{ needs.prepare.outputs.artifact_id }}'),
    `${id} downloads prepare artifact by immutable ID`);
  assert(download.body.includes('merge-multiple: true'),
    `${id} extracts the ID-selected artifact directly into site/`);
  assert(!jobs[id].includes('assemble-pages.cjs'), `${id} does not re-assemble per provider`);
}
assert(!yaml.includes('actions/cache@'), 'workflow has no Actions cache');
assert(jobs.verify.includes('jsdom@31.0.0 @sinonjs/fake-timers@15.2.1'), 'test dependencies are pinned');
assert(!yaml.includes('cache: npm'), 'workflow has no npm cache');
assert(suite.body.includes('scripts/run-tests.cjs'), 'suite runs through the parallel runner');
checks++;

// (5) Late freshness in each publication job: after the artifact is
// in hand (and, for Cloudflare, staged), immediately before the
// publish step, re-reading origin/main HEAD + all three pointers and
// gating publish + live verification. This runs under the job's
// destination lock, so a stale run can never publish.
function assertLateFreshness(jobId, stepName, beforeStep, publishSteps) {
  const late = step(jobId, stepName);
  assert(late.body.includes('trusted-src/scripts/deployment/freshness.cjs'), `${jobId} late check uses trusted freshness tooling`);
  for (const fragment of ['EXPECTED_PROD_SHA', 'EXPECTED_AYAN_SHA', 'EXPECTED_ALIYA_SHA']) {
    assert(late.body.includes(fragment), `${jobId} late check compares ${fragment}`);
  }
  assert.equal(stepIndex(jobId, beforeStep), stepIndex(jobId, stepName) + 1,
    `${jobId} publish step runs immediately after the late check`);
  for (const name of publishSteps) {
    assert(step(jobId, name).body.includes("steps.fresh-late.outputs.deploy == 'true'"),
      `${jobId} step "${name}" is gated on the late freshness check`);
  }
}
assert(stepIndex('deploy-pages', 'Download shared site artifact')
  < stepIndex('deploy-pages', 'Re-check freshness immediately before upload'),
  'Pages downloads the artifact before the late check');
assertLateFreshness('deploy-pages', 'Re-check freshness immediately before upload',
  'Package Pages artifact',
  ['Package Pages artifact', 'Upload Pages artifact', 'Deploy to GitHub Pages', 'Verify GitHub Pages deployment']);
assert(stepIndex('deploy-cloudflare', 'Validate staged Cloudflare configuration')
  < stepIndex('deploy-cloudflare', 'Re-check freshness immediately before Cloudflare deploy'),
  'Cloudflare stages before the late check');
assertLateFreshness('deploy-cloudflare', 'Re-check freshness immediately before Cloudflare deploy',
  'Deploy to Cloudflare Workers Static Assets',
  ['Deploy to Cloudflare Workers Static Assets', 'Verify Cloudflare deployment']);
checks++;

// (6) Cloudflare gating and credential scoping: disabled by default,
// enabled-but-unconfigured fails visibly, token only inside the
// Cloudflare job's config-check and deploy steps. There is no
// telemetry-allowlist registration step: registration is
// pending/manual, reported in the workflow summary, and no
// telemetry token is added to CI.
assert(jobs['deploy-cloudflare'].includes("vars.CLOUDFLARE_DEPLOY_ENABLED == 'true'"),
  'Cloudflare deployment is disabled unless explicitly enabled');
const requireConfig = step('deploy-cloudflare', 'Require Cloudflare configuration');
for (const name of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_SITE_URL']) {
  assert(requireConfig.body.includes(name), `config check requires ${name}`);
}
assert(requireConfig.body.includes('exit 1'), 'missing Cloudflare configuration fails visibly');
assert.equal((yaml.match(/secrets\.CLOUDFLARE_API_TOKEN/g) || []).length, 2,
  'Cloudflare token is referenced only by the config check and deploy steps');
assert(!yaml.includes('Register release with telemetry allowlist'),
  'no telemetry-allowlist registration step in the deploy workflow');
assert(!yaml.includes('update-telemetry-allowlist.cjs'),
  'deploy workflow never runs the manual allowlist script');
assert(!yaml.includes('RELEASE_SHAS'),
  'deploy workflow carries no allowlist registration inputs');
assert(!yaml.includes('continue-on-error'),
  'no failure is hidden behind continue-on-error');
const telemetrySummary = step('deploy-cloudflare',
  'Report telemetry allowlist registration pending (manual)');
assert(telemetrySummary.body.includes('GITHUB_STEP_SUMMARY'),
  'pending telemetry registration is reported in the workflow summary');
assert(telemetrySummary.body.includes('pending / manual'),
  'summary states registration is pending/manual');
assert(telemetrySummary.body.includes('fail closed'),
  'summary states statistics for new SHAs fail closed');
assert(telemetrySummary.body.includes('no telemetry token was added'),
  'summary states no telemetry token was added');
assert(!telemetrySummary.body.includes('secrets.'),
  'summary step holds no credentials');
assert(telemetrySummary.body.includes("steps.fresh-late.outputs.deploy == 'true'"),
  'summary step is gated on the late freshness check');
assert.equal(stepIndex('deploy-cloudflare', 'Report telemetry allowlist registration pending (manual)'),
  stepIndex('deploy-cloudflare', 'Verify Cloudflare deployment') + 1,
  'summary runs after live verification, so it cannot mask its failure');
for (const id of ['verify', 'prepare', 'deploy-pages']) {
  assert(!jobs[id].includes('CLOUDFLARE'), `${id} job never sees Cloudflare configuration`);
}
const cfDeploy = step('deploy-cloudflare', 'Deploy to Cloudflare Workers Static Assets');
assert(cfDeploy.body.includes('secrets.CLOUDFLARE_API_TOKEN'), 'deploy step holds the token');
assert(cfDeploy.body.includes('vars.CLOUDFLARE_ACCOUNT_ID'), 'deploy step holds the account id');
assert(cfDeploy.body.includes('wrangler deploy --config "$GITHUB_WORKSPACE/cloudflare-staging/wrangler.jsonc"'),
  'deploy invokes pinned Wrangler with the staged config by absolute path');
const cfVerify = step('deploy-cloudflare', 'Verify Cloudflare deployment');
assert(cfVerify.body.includes('verify-deployment.cjs'), 'Cloudflare live verification runs');
assert(cfVerify.body.includes('--cloudflare'), 'Cloudflare verification asserts adapter behavior');
assert(!cfVerify.body.includes('secrets.'), 'verification step holds no credentials');
const pagesVerify = step('deploy-pages', 'Verify GitHub Pages deployment');
assert(pagesVerify.body.includes('verify-deployment.cjs'), 'Pages live verification runs');
assert(!pagesVerify.body.includes('--cloudflare'), 'Pages verification omits Cloudflare-only assertions');
checks++;

// (7) Pinned Wrangler tooling under scripts/cloudflare/ (excluded
// from every slice by the assembler): exact version, lockfile,
// npm ci, pinned Node, staging limits.
const cfDir = path.join(root, 'scripts', 'cloudflare');
const pkg = JSON.parse(fs.readFileSync(path.join(cfDir, 'package.json'), 'utf8'));
assert.match(pkg.devDependencies.wrangler, /^\d+\.\d+\.\d+$/, 'Wrangler is pinned to an exact version');
const lock = fs.readFileSync(path.join(cfDir, 'package-lock.json'), 'utf8');
assert(lock.includes(`"version": "${pkg.devDependencies.wrangler}"`),
  'lockfile carries the pinned Wrangler version');
const install = step('deploy-cloudflare', 'Install pinned Wrangler');
assert(install.body.includes('npm ci'), 'Wrangler installs with npm ci');
assert(install.body.includes('working-directory: trusted-src/scripts/cloudflare'),
  'Wrangler installs from the excluded tooling directory');
const setupNode = step('deploy-cloudflare', 'Set up Node for Wrangler');
assert(setupNode.body.includes("node-version: '24'"), 'Node is pinned for Wrangler (>= 22.19.0)');
assert(!setupNode.body.includes('cache:'), 'Wrangler setup uses no npm cache');
const stage = fs.readFileSync(path.join(cfDir, 'stage.cjs'), 'utf8');
assert(stage.includes('MAX_FILES = 20000'), 'staging enforces the 20,000-file limit');
assert(stage.includes('25 * 1024 * 1024'), 'staging enforces the 25 MiB per-file limit');
assert(stage.includes('already contains'), 'staging aborts if control files already exist');
const wranglerConfig = fs.readFileSync(path.join(cfDir, 'wrangler.jsonc'), 'utf8');
assert(wranglerConfig.includes('"name": "mathachoo"'), 'Worker name is mathachoo');
assert(wranglerConfig.includes('"html_handling": "none"'), 'html_handling is none (explicit rewrites)');
assert(wranglerConfig.includes('"not_found_handling": "none"'), 'missing assets stay 404');
assert(!/"main"\s*:/.test(wranglerConfig), 'no Worker code entry point');
assert(!wranglerConfig.includes('run_worker_first'), 'no run_worker_first');
assert(!wranglerConfig.includes('binding'), 'no bindings');
const redirects = fs.readFileSync(path.join(cfDir, '_redirects'), 'utf8');
for (const rule of ['/ /index.html 200', '/test /test/ 302', '/test/ /test/index.html 200',
  '/ayan /ayan/ 302', '/ayan/ /ayan/index.html 200', '/aliya /aliya/ 302', '/aliya/ /aliya/index.html 200']) {
  assert(redirects.includes(rule), `_redirects has: ${rule}`);
}
const headers = fs.readFileSync(path.join(cfDir, '_headers'), 'utf8');
for (const rule of ['/release.json', '/test/release.json', '/ayan/release.json', '/aliya/release.json',
  'Cache-Control: no-store', '/test/*', '/ayan/*', '/aliya/*', 'X-Robots-Tag: noindex']) {
  assert(headers.includes(rule), `_headers has: ${rule}`);
}
checks++;

// (8) Pointers untouched by this change: the workflow still reads
// PRODUCTION_SHA / AYAN_SHA / ALIYA_SHA from the checked-out tree.
assert(yaml.includes('test-src/PRODUCTION_SHA'), 'workflow still reads PRODUCTION_SHA');
assert(yaml.includes('test-src/AYAN_SHA'), 'workflow still reads AYAN_SHA');
assert(yaml.includes('test-src/ALIYA_SHA'), 'workflow still reads ALIYA_SHA');
checks++;

// (9) Supply-chain pins and manual-dispatch ref restriction: every
// external action reference is a verified full commit SHA with a
// version comment (mutable tags rejected), and every job requires
// main, so workflow_dispatch from any other ref publishes nothing
// while push-to-main is unchanged.
{
  const expectedPins = {
    'actions/checkout': ['11d5960a326750d5838078e36cf38b85af677262', 'v4'],
    'actions/setup-node': ['49933ea5288caeca8642d1e84afbd3f7d6820020', 'v4'],
    'actions/upload-artifact': ['ea165f8d65b6e75b540449e92b4886f43607fa02', 'v4'],
    'actions/download-artifact': ['d3f86a106a0bac45b974a628896c90dbdf5c8093', 'v4'],
    'actions/deploy-pages': ['d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e', 'v4'],
  };
  const usesLines = lines.filter((line) => /^\s+(?:- )?uses:/.test(line));
  assert.equal(usesLines.length, 16, 'workflow has 16 external action references');
  const seen = new Set();
  for (const line of usesLines) {
    const m = line.match(/^\s+(?:- )?uses: ([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)@([0-9a-f]{40}) # (v\d+)$/);
    assert(m, `action reference is a full-SHA pin with version comment: ${line.trim()}`);
    const [, action, sha, version] = m;
    assert(expectedPins[action], `unexpected external action: ${action}`);
    assert.equal(sha, expectedPins[action][0], `${action} is pinned to the verified commit`);
    assert.equal(version, expectedPins[action][1], `${action} version comment matches the pin`);
    seen.add(action);
  }
  assert.equal(seen.size, Object.keys(expectedPins).length,
    'all five external actions are pinned');
  assert(!/uses: [^\s]+@v\d/.test(yaml), 'no mutable action tag remains');
  assert(!/uses: [^\s]+@(main|master|HEAD)\b/.test(yaml),
    'no branch-pinned action reference remains');
}
assert(yaml.includes('branches: [main]'), 'push trigger is still main-only');
assert(yaml.includes('workflow_dispatch:'), 'manual dispatch trigger is retained');
assert(jobs.verify.includes("github.event_name == 'pull_request' || github.ref == 'refs/heads/main'"), 'verify runs for PRs and main only');
for (const id of ['prepare', 'deploy-pages', 'deploy-cloudflare']) {
  assert(jobs[id].includes("if: github.ref == 'refs/heads/main'"),
    `${id} job is restricted to main (manual dispatch from another ref publishes nothing)`);
}
checks++;


// (10) Privileged-boundary isolation: HEAD code runs only in verify;
// prepare/publication execute trusted-SHA tooling, use main-only
// environments, persist no checkout credentials, and validate the
// artifact by tree hash before publishing.
assert(yaml.includes('pull_request:'), 'pull requests run the verify job');
assert(jobs.verify.includes('name: verify'), 'required check name is verify');
assert(!jobs.verify.includes('environment:'), 'verify has no environment');
assert(!jobs.verify.includes('secrets.'), 'verify has no secrets');
assert(jobs.prepare.includes('name: site-assembly'), 'prepare uses site-assembly environment');
assert(jobs['deploy-pages'].includes('name: github-pages'), 'Pages uses github-pages environment');
assert(jobs['deploy-cloudflare'].includes('name: cloudflare-production'), 'Cloudflare uses cloudflare-production environment');
assert(/TRUSTED_TOOLING_SHA: [0-9a-f]{40}/.test(yaml), 'trusted tooling SHA is immutable');
for (const id of ['prepare', 'deploy-pages', 'deploy-cloudflare']) {
  assert(jobs[id].includes('ref: ${{ env.TRUSTED_TOOLING_SHA }}'), `${id} checks out trusted tooling`);
  assert(!jobs[id].includes('test-src/scripts/'), `${id} executes no HEAD scripts`);
  assert(jobs[id].includes('validate-artifact.cjs'), `${id} validates artifact as data`);
}
assert.equal((yaml.match(/persist-credentials: false/g) || []).length, 9,
  'every checkout leaves credentials unpersisted');
assert(!yaml.includes('actions/upload-pages-artifact@'), 'no mutable transitive Pages upload action');
assert(jobs['deploy-pages'].includes('tar --sort=name'), 'Pages tar packaging is inline and deterministic');
assert(jobs.prepare.includes('artifact_id: ${{ steps.upload.outputs.artifact-id }}'),
  'prepare outputs immutable artifact ID');
assert(jobs.prepare.includes('tree_sha256: ${{ steps.validate.outputs.tree_sha256 }}'),
  'prepare outputs artifact tree hash');
checks++;

console.log(`Deploy workflow passed: ${checks} cases — attempt-scoped Pages artifact, early check, cancellable verify+prepare, independent serialized Pages/Cloudflare publication with late freshness gates, shared artifact provenance, Cloudflare disabled-by-default with scoped credentials, pinned Wrangler and adapter templates, pointers, four-slice assemble, full-SHA action pins, trusted-tooling isolation, main-only environments/manual dispatch, telemetry registration pending/manual with no CI token.`);
