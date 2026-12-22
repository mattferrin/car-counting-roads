/* Pre-publication scan (scripts/check-publication.cjs): synthetic
 * credential shapes are caught with redacted findings, ordinary code
 * and this repository's tracked tree stay clean, and the CLI gates
 * staged/draft content before it reaches public GitHub. Synthetic
 * values are built by concatenation so this file itself contains no
 * credential-shaped string.
 */
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const P = require('./scripts/check-publication.cjs');

const root = __dirname;
let checks = 0;

// Every pattern catches its synthetic shape, and findings never carry
// the matched value.
const synthetic = [
  ['private-key', '-----BEGIN ' + 'PRIVATE KEY-----'],
  ['github-token', 'ghp_' + 'A'.repeat(36)],
  ['github-token', 'github_pat_' + 'B'.repeat(30)],
  ['aws-access-key', 'AKIA' + 'C'.repeat(16)],
  ['google-api-key', 'AIza' + 'D'.repeat(35)],
  ['slack-token', 'xoxb-' + '1'.repeat(12)],
  ['jwt', 'eyJ' + 'e'.repeat(12) + '.eyJ' + 'f'.repeat(12) + '.' + 'g'.repeat(12)],
  ['bearer-credential', 'Authorization: Bearer ' + 'h'.repeat(24)],
  ['url-credential', 'https://user:' + 'synthetic-pass' + '@example.test/'],
  ['named-secret-assignment', 'api_key = "' + 'i'.repeat(24) + '"'],
];
for (const [pattern, value] of synthetic) {
  const findings = P.scanText(`line one\nvalue: ${value}\n`, 'draft.md');
  assert.equal(findings.length, 1, `${pattern}: exactly one finding`);
  assert.equal(findings[0].pattern, pattern, `${pattern}: named correctly`);
  assert.equal(findings[0].line, 2, `${pattern}: line reported`);
  assert(!JSON.stringify(findings).includes(value), `${pattern}: finding is redacted`);
}
checks++;

// Sensitive filenames are findings whatever the contents; ordinary
// names (including a public schema) are not.
for (const name of ['.env', '.env.local', 'config/.dev.vars', 'id_rsa', 'cert.pem', 'credentials.json']) {
  assert(P.isSensitiveFilename(name), `${name}: sensitive filename`);
  assert.equal(P.scanBuffer(Buffer.from('x'), name)[0].pattern, 'sensitive-filename',
    `${name}: filename finding`);
}
for (const name of ['index.html', 'scripts/telemetry/schema.sql', 'environment.test.cjs', 'README.md']) {
  assert(!P.isSensitiveFilename(name), `${name}: ordinary filename`);
}
checks++;

// Ordinary code stays clean: secret names, environment lookups, and
// short placeholders are not credentials.
const clean = [
  'const token = process.env.CLOUDFLARE_API_TOKEN;',
  'secrets.OPERATOR_MAILING_ADDRESS',
  'password = "short"',
  'See the deployment trust boundary in AGENTS.md.',
].join('\n');
assert.deepEqual(P.scanText(clean, 'code.js'), [], 'ordinary code is clean');
checks++;

// The tracked tree of this public repository is clean. This runs in
// the unprivileged verify job on every PR and main push; it catches a
// committed credential before merge/deploy, but it is not a
// substitute for scanning before the first push (see AGENTS.md).
{
  const started = Date.now();
  const result = spawnSync(process.execPath,
    [path.join(root, 'scripts/check-publication.cjs'), '--all'],
    { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, `tracked tree clean: ${result.stderr}`);
  assert.match(result.stdout, /publication scan: clean/, 'clean summary printed');
  assert(Date.now() - started < 10000, 'scan stays fast enough for the verify job');
}
checks++;

// CLI gates draft text (PR body / comment / log) via stdin, redacted.
{
  const value = 'ghp_' + 'Z'.repeat(36);
  const dirty = spawnSync(process.execPath,
    [path.join(root, 'scripts/check-publication.cjs'), '--stdin'],
    { cwd: root, input: `draft mentioning ${value}\n`, encoding: 'utf8' });
  assert.equal(dirty.status, 1, 'dirty draft exits 1');
  assert.match(dirty.stderr, /stdin:1: github-token \(redacted\)/, 'redacted finding printed');
  assert(!dirty.stderr.includes(value) && !dirty.stdout.includes(value),
    'matched value never printed');
  const ok = spawnSync(process.execPath,
    [path.join(root, 'scripts/check-publication.cjs'), '--stdin'],
    { cwd: root, input: 'ordinary draft\n', encoding: 'utf8' });
  assert.equal(ok.status, 0, 'clean draft exits 0');
}
checks++;

console.log(`Publication safety passed: ${checks} cases — synthetic patterns redacted, sensitive filenames, clean code/tree, stdin gate.`);
