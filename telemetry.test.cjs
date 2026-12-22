'use strict';
/* Telemetry integration guards that run in the ordinary suite.
 * The deep adversarial Worker/client/validator tests live in
 * scripts/telemetry/test.mjs (excluded from published slices); this
 * file proves the shipped server defaults stay off, the quest hooks emit only
 * on committed transitions, and no credential/report/database file is
 * tracked or publishable. All fixtures are synthetic.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = __dirname;
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('browser collection is policy-gated and pages load it in order', () => {
  const client = read('telemetry.js');
  assert.match(client, /analytics-release/);
  assert.doesNotMatch(client, /sessionStorage|randomUUID/);
  for (const page of ['addition-quest.html', 'cancellation-quest.html']) {
    const html = read(page);
    const registry = html.indexOf('telemetry-registry.js');
    const clientAt = html.indexOf('telemetry.js');
    const progression = html.indexOf('quest-progression.js');
    assert.ok(registry !== -1 && clientAt > registry && progression > clientAt, page);
  }
  for (const page of ['index.html', 'games.html', 'addition-play.html',
    'cancellation-garage.html', 'free-play.html', 'privacy.html']) {
    assert.ok(read(page).includes('telemetry.js'), page);
  }
  assert.match(read('index.html'), /data-analytics-sharing/);
  assert.match(read('index.html'), /Share limited game statistics/);
  assert.match(read('privacy.html'), /data-analytics-sharing/);
  /* The install page stays tracking-free: no collection runs there,
   * so the privacy-signal notice gates the first collecting page. */
  assert.doesNotMatch(read('install.html'), /telemetry\.js/);
  /* Registry copies must stay byte-identical (validator also checks). */
  assert.ok(fs.readFileSync(path.join(root, 'telemetry-registry.js'))
    .equals(fs.readFileSync(path.join(root, 'scripts/telemetry/registry.js'))));
  const config = JSON.parse(read('scripts/telemetry/wrangler.jsonc')
    .replace(/^\s*\/\/.*$/gm, ''));
  assert.equal(config.vars.STATISTICS_ENABLED, 'false');
  assert.equal(config.vars.ALLOWED_RELEASES, '');
  /* Transition instant is configured only after notice verification;
   * shipped config leaves it unset so a signal fails closed. */
  assert.equal(config.vars.GPC_STATISTICS_EFFECTIVE_AT, '');
  assert.match(client, /mathachoo:gpc-notice-ack/);
  for (const rel of ['telemetry.js', 'telemetry-ui.js', 'privacy.html',
    'scripts/telemetry/worker.mjs']) {
    assert.doesNotMatch(read(rel), /2027-01-20|January 20, 2027/, rel);
  }
  /* Personalized-slice SHAs never label statistics. */
  const A = require('./scripts/assemble-pages.cjs');
  const shas = { prod: 'a'.repeat(40), test: 'b'.repeat(40) };
  assert.equal(A.analyticsReleaseFor('a'.repeat(40), shas), 'a'.repeat(40));
  assert.equal(A.analyticsReleaseFor('b'.repeat(40), shas), 'b'.repeat(40));
  assert.equal(A.analyticsReleaseFor('c'.repeat(40), shas), 'unattributed');
});

test('assembler refuses credential, database, export, and report files', () => {
  const A = require('./scripts/assemble-pages.cjs');
  for (const rel of ['.env', '.env.local', 'a/.dev.vars', 'x.sqlite', 'x.db',
    'dump.export.sql', 'telemetry-report-2026.json', 'sub/telemetry-report.json',
    'backup.sql', 'dump.sql', 'report.json', 'raw-telemetry.json',
    'telemetry-export.json', 'x.sqlite-wal', 'x.db-journal', '.npmrc',
    '.netrc', '.aws/credentials', '.ssh/id_rsa', 'a.pem', 'a.key',
    'credentials.json', '.wrangler/state/x', 'node_modules/x.js',
    '.ENV', '.Dev.Vars']) {
    assert.equal(A.isSensitiveFile(rel), true, rel);
  }
  for (const rel of ['telemetry.js', 'telemetry-registry.js', 'index.html',
    'addition-quest.js', 'release.json']) {
    assert.equal(A.isSensitiveFile(rel), false, rel);
  }
});

test('no tracked file is a credential, database, export, or private report', () => {
  let tracked;
  try {
    tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
      .split('\n').filter(Boolean);
  } catch (e) {
    if (fs.existsSync(path.join(root, '.git'))) throw e;
    return; /* not a git checkout (assembled slice): nothing to prove */
  }
  const A = require('./scripts/assemble-pages.cjs');
  for (const rel of tracked) {
    if (rel === 'scripts/telemetry/schema.sql') continue; /* schema, no data */
    assert.equal(A.isSensitiveFile(rel), false, 'tracked sensitive file: ' + rel);
    assert.ok(!/(^|\/)\.dev\.vars/.test(rel), rel);
  }
  /* Scan tracked text for credential-shaped assignments. Names and
   * documentation are fine; values are not. */
  const secretValue = /(REPORT_TOKEN|CLOUDFLARE_API_TOKEN|api[_-]?key|password)\s*[:=]\s*["']?[^\s"']{16,}["']?/i;
  const bearerValue = /Bearer\s+[A-Za-z0-9._~+/=-]{32,}/;
  const privateKey = /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/;
  for (const rel of tracked) {
    if (!/\.(js|cjs|mjs|json|jsonc|md|yml|yaml|html|txt|sql|toml|ini|cfg)$/.test(rel) && !/(^|\/)\.gitignore$/.test(rel)) continue;
    const text = read(rel);
    assert.doesNotMatch(text, secretValue, rel);
    assert.doesNotMatch(text, bearerValue, rel);
    assert.doesNotMatch(text, privateKey, rel);
  }
});

/* Quest hook behaviour, using the real progression + pattern ledger. */
const ledger = require('./pattern-victories.js');
const { create } = require('./quest-progression.js');

function fixture(operation, initial) {
  let saved = initial || null;
  const stampFor = (problem, kind) => {
    if (kind === 'power' || kind === 'transfer') return kind;
    if (kind === 'super') return 'chest';
    return (problem.operation === 'addition'
      ? problem.a % 10 + problem.b % 10 >= 10
      : problem.a % 10 < problem.b % 10) ? 'regroup' : 'star';
  };
  const reload = () => create({
    ledger,
    initial: saved || { dueIn: 99 },
    operation,
    stampFor,
    gentle: false,
    enabledOperations: () => [operation],
    planPower: () => ({ a: 7, b: 5 }),
    planTransfer: () => ({ a: 17, b: 4 }),
    patternOptions: () => ({ alphabet: ['star', 'regroup', 'chest'], rand: () => 0.25 }),
    load: () => saved,
    save: (state) => { saved = structuredClone(state); },
    storageAvailable: true,
  });
  const outcome = (problem, mental = false) => ({
    ...problem, remaining: 0, mental,
    answer: problem.operation === 'addition' ? problem.a + problem.b : problem.a - problem.b,
  });
  return { reload, outcome };
}

function withTrack(fn) {
  const events = [];
  const previous = globalThis.track;
  globalThis.track = (name) => events.push(name);
  try { return fn(events); } finally {
    if (previous === undefined) delete globalThis.track;
    else globalThis.track = previous;
  }
}

test('quest hooks emit only on committed start/resume/assist/complete', () => {
  withTrack((events) => {
    const f = fixture('addition');
    const model = f.reload();
    assert.equal(model.start({ kind: 'ordinary', operation: 'addition', a: -1, b: 0 }), null);
    assert.deepEqual(events, []);
    const first = model.start({ kind: 'ordinary', operation: 'addition', a: 7, b: 0 });
    assert.deepEqual(events, ['addition.quest.started']);
    /* Resume in the same document emits once, not per call. */
    model.start({ ...first, resume: true });
    model.start({ ...first, resume: true });
    assert.deepEqual(events, ['addition.quest.started', 'addition.quest.resumed']);
    assert.equal(model.complete(first.id, { ...f.outcome(first), remaining: 1 }), null);
    assert.equal(events.length, 2, 'rejected completion emits nothing');
    model.complete(first.id, f.outcome(first));
    assert.equal(model.complete(first.id, f.outcome(first)), null);
    assert.deepEqual(events, [
      'addition.quest.started', 'addition.quest.resumed', 'addition.quest.completed',
    ]);
  });
});

test('replacement and assist emit their own events exactly once', () => {
  withTrack((events) => {
    const f = fixture('cancellation');
    const model = f.reload();
    const first = model.start({ kind: 'ordinary', operation: 'cancellation', a: 12, b: 5 });
    const second = model.start({
      kind: 'ordinary', operation: 'cancellation', a: 14, b: 6, replace: true,
    });
    assert.ok(second && second.id !== first.id);
    assert.deepEqual(events, [
      'subtraction.quest.started',
      'subtraction.quest.replaced',
      'subtraction.quest.started',
    ]);
    const chest = {
      kind: 'ordinary', operation: 'addition', a: 9, b: 2,
      choice: { operation: 'addition', a: 9, b: 2, stamp: 'chest', mode: 'super' },
    };
    const g = fixture('addition');
    const m2 = g.reload();
    const exercise = m2.start(chest);
    m2.assist(exercise.id);
    m2.assist(exercise.id);
    assert.deepEqual(events.slice(3), [
      'addition.quest.started', 'addition.quest.assisted',
    ]);
  });
});

test('pattern completion emits only when newly committed', () => {
  withTrack((events) => {
    const pattern = ledger.createState();
    for (const stamp of ['star', 'regroup', 'star', 'regroup', 'star']) {
      ledger.recordWin(pattern, { stamp, eligible: true }, {});
    }
    const f = fixture('addition', {
      wins: 5, powerCount: 0, pending: false, collection: [], dueIn: 99, pattern,
    });
    const model = f.reload();
    const problem = { operation: 'addition', a: 9, b: 2 };
    const exercise = model.start({
      ...problem, kind: 'ordinary',
      choice: { ...problem, stamp: 'regroup', mode: 'normal' },
    });
    model.complete(exercise.id, f.outcome(exercise));
    model.complete(exercise.id, f.outcome(exercise));
    assert.deepEqual(events, [
      'addition.quest.started', 'addition.quest.completed', 'pattern.completed',
    ]);
  });
});

test('a throwing or missing track global never breaks gameplay', () => {
  const previous = globalThis.track;
  globalThis.track = () => { throw new Error('telemetry exploded'); };
  try {
    const f = fixture('addition');
    const model = f.reload();
    const exercise = model.start({ kind: 'ordinary', operation: 'addition', a: 7, b: 0 });
    assert.ok(model.complete(exercise.id, f.outcome(exercise)));
  } finally {
    if (previous === undefined) delete globalThis.track;
    else globalThis.track = previous;
  }
  delete globalThis.track;
  const f = fixture('addition');
  const model = f.reload();
  const exercise = model.start({ kind: 'ordinary', operation: 'addition', a: 7, b: 0 });
  assert.ok(model.complete(exercise.id, f.outcome(exercise)));
});

console.log('telemetry integration guards passed');
