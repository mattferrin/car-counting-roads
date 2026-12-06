/* NODE_PATH=/home/hatch/workspace/cancellation-quest/node_modules node workflow.test.cjs
 * Deploy workflow (.github/workflows/deploy-pages.yml): the retry and
 * freshness guards. No YAML parser is vendored, so this reads the file
 * as text the way release-check.test.cjs reads pages as text. Covers:
 * the upload and deploy steps name the same attempt-scoped artifact
 * (github-pages-<run_attempt>); the early freshness check still
 * exists; a late freshness check runs immediately before the upload
 * and gates upload+deploy, so a push landing mid-run cannot publish;
 * the concurrency group is unchanged.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const yaml = fs.readFileSync(path.join(root, '.github', 'workflows', 'deploy-pages.yml'), 'utf8');
const lines = yaml.split('\n');

// Split the steps into blocks keyed by step name ("- name: ...").
const steps = [];
let current = null;
for (const line of lines) {
  const stepMatch = line.match(/^      - name: (.+)$/);
  if (stepMatch) {
    current = { name: stepMatch[1], body: '' };
    steps.push(current);
  } else if (current) {
    current.body += line + '\n';
  }
}
function step(name) {
  const found = steps.find((s) => s.name === name);
  assert(found, `workflow has a step named "${name}"`);
  return found;
}

let checks = 0;

// (1) Upload and deploy name the same attempt-scoped artifact.
const upload = step('Upload Pages artifact');
const deploy = step('Deploy to GitHub Pages');
const uploadName = upload.body.match(/^\s+name: (.+)$/m);
assert(uploadName, 'upload step sets an artifact name');
const deployName = deploy.body.match(/^\s+artifact_name: (.+)$/m);
assert(deployName, 'deploy step sets artifact_name');
assert.equal(uploadName[1].trim(), 'github-pages-${{ github.run_attempt }}',
  'upload names the attempt-scoped artifact');
assert.equal(deployName[1].trim(), uploadName[1].trim(),
  'deploy names the same artifact as upload');
assert(uploadName[1].includes('github.run_attempt'),
  'artifact name contains github.run_attempt (1 on first attempt, +1 per re-run)');
assert(!/^github-pages$/.test(uploadName[1].trim()),
  'upload does not rely on the bare default name');
checks++;

// (2) The early freshness check still exists and gates the suite.
const early = step('Skip if a newer run supersedes this one');
assert(early.body.includes("echo \"deploy=false\" >> \"$GITHUB_OUTPUT\""),
  'early check can veto the deploy');
assert(early.body.includes('origin/main'), 'early check re-reads origin/main');
const suite = step('Run the full test suite (HEAD source)');
assert(suite.body.includes("steps.fresh.outputs.deploy == 'true'"),
  'test suite is gated on the early check');
checks++;

// (3) The late freshness check exists, sits between assemble and
// upload, re-reads origin/main HEAD + all three pointers, and gates
// upload+deploy.
const late = step('Re-check freshness immediately before upload');
assert(late.body.includes('origin/main'), 'late check re-reads origin/main');
for (const fragment of ['CURRENT_HEAD', 'CURRENT_PROD', 'CURRENT_AYAN', 'CURRENT_ALIYA', 'GITHUB_SHA']) {
  assert(late.body.includes(fragment), `late check compares ${fragment}`);
}
assert(late.body.includes("echo \"deploy=false\" >> \"$GITHUB_OUTPUT\""),
  'late check can veto the deploy');
const assembleIdx = steps.findIndex((s) => s.name === 'Assemble the four slices and verify bytes');
const lateIdx = steps.findIndex((s) => s.name === 'Re-check freshness immediately before upload');
const uploadIdx = steps.findIndex((s) => s.name === 'Upload Pages artifact');
assert(assembleIdx !== -1 && lateIdx !== -1 && uploadIdx !== -1, 'assemble / late / upload steps all present');
assert(lateIdx === assembleIdx + 1, 'late check runs immediately after assemble');
assert(uploadIdx === lateIdx + 1, 'upload runs immediately after the late check');
for (const [label, s] of [['upload', upload], ['deploy', deploy]]) {
  assert(s.body.includes("steps.fresh-late.outputs.deploy == 'true'"),
    `${label} is gated on the late freshness check`);
  assert(s.body.includes("steps.fresh.outputs.deploy == 'true'"),
    `${label} is still gated on the early freshness check`);
}
checks++;

// (4) Concurrency group untouched: one run at a time, no cancelling.
assert(yaml.includes('group: pages'), 'concurrency group is still pages');
assert(yaml.includes('cancel-in-progress: false'), 'cancel-in-progress is still false');
checks++;

// (5) Pointers untouched by this change: the workflow still reads
// PRODUCTION_SHA / AYAN_SHA / ALIYA_SHA from the checked-out tree.
assert(yaml.includes('test-src/PRODUCTION_SHA'), 'workflow still reads PRODUCTION_SHA');
assert(yaml.includes('test-src/AYAN_SHA'), 'workflow still reads AYAN_SHA');
assert(yaml.includes('test-src/ALIYA_SHA'), 'workflow still reads ALIYA_SHA');
checks++;

// (6) The assemble step builds four slices: it passes an Ayan checkout
// and the AYAN_SHA pointer, alongside prod, test and Aliya.
const assemble = step('Assemble the four slices and verify bytes');
assert(assemble.body.includes('--ayan ayan-src'), 'assemble passes the Ayan checkout');
assert(assemble.body.includes('--ayan-sha'), 'assemble passes the Ayan SHA');
assert(assemble.body.includes('--prod prod-src'), 'assemble still passes the production checkout');
assert(assemble.body.includes('--aliya aliya-src'), 'assemble still passes the Aliya checkout');
checks++;

console.log(`Deploy workflow passed: ${checks} cases — attempt-scoped artifact on upload+deploy, early check, late check gating upload+deploy, concurrency, pointers, four-slice assemble.`);
