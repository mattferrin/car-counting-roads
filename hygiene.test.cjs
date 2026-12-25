'use strict';
/* Phase B hygiene gate suite: the checker itself (fixture trees)
 * plus the live-tree ratchet (the current tree must pass against
 * the committed baseline — a new dead file or a new duplication
 * finding fails here and in the verify job's hygiene gate). */
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = __dirname;
const checker = require(path.join(root, 'scripts', 'check-hygiene.cjs'));

function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hygiene-'));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  for (const [name, content] of Object.entries(files)) {
    const p = path.join(dir, name);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
  }
  execFileSync('git', ['add', '-A'], { cwd: dir });
  return dir;
}
const emptyBaseline = { deadFileAllowlist: [], dynamicPatterns: [],
  duplicationBaseline: [] };

/* Dead files: unreferenced code is found; referenced is live. */
{
  const dir = fixture({
    'index.html': '<script src="used.js"></script>',
    'used.js': "var a = 'index.html';\n",
    'orphan.js': 'var b = 2;\n',
  });
  const files = ['index.html', 'used.js', 'orphan.js'];
  const { dead } = checker.findDeadFiles(dir, files, emptyBaseline);
  assert.deepEqual(dead, ['orphan.js'], 'unreferenced file is dead');
  const allowed = { ...emptyBaseline, deadFileAllowlist:
    [{ path: 'orphan.js', reason: 'test entry' }] };
  const again = checker.findDeadFiles(dir, files, allowed);
  assert.deepEqual(again.dead, [], 'allowlisted file is not dead');
  assert.deepEqual(again.staleAllow, [],
    'allowlist entry for a dead file is not stale');
  const stale = checker.findDeadFiles(dir, files,
    { ...emptyBaseline, deadFileAllowlist:
      [{ path: 'used.js', reason: 'no longer dead' }] });
  assert.deepEqual(stale.staleAllow, ['used.js'],
    'allowlist entry for a referenced file is stale');
  fs.rmSync(dir, { recursive: true, force: true });
}

/* The baseline file itself never counts as a reference. */
{
  const dir = fixture({
    'index.html': '<script src="used.js"></script>',
    'used.js': "var a = 'index.html';\n",
    'orphan.js': 'var b = 2;\n',
    'scripts/hygiene-baseline.json':
      '{ "deadFileAllowlist": [{ "path": "orphan.js" }] }\n',
  });
  const files = ['index.html', 'used.js', 'orphan.js',
    'scripts/hygiene-baseline.json'];
  const allowed = { ...emptyBaseline, deadFileAllowlist:
    [{ path: 'orphan.js', reason: 'test entry' }] };
  const res = checker.findDeadFiles(dir, files, allowed);
  assert.deepEqual(res.dead, [],
    'baseline naming an allowlisted file does not resurrect it');
  assert.deepEqual(res.staleAllow, [],
    'baseline naming an allowlisted file does not stale it');
  fs.rmSync(dir, { recursive: true, force: true });
}

/* Media stems: a sprite named by stem (no extension) is live. */
{
  const dir = fixture({
    'clips.js': "var files = { boy: 'numbers-abc123' };\n",
    'audio/boy/numbers-abc123.mp3': 'x',
    'audio/boy/numbers-old999.mp3': 'x',
  });
  const files = ['clips.js', 'audio/boy/numbers-abc123.mp3',
    'audio/boy/numbers-old999.mp3'];
  const entry = { ...emptyBaseline, deadFileAllowlist:
    [{ path: 'clips.js', reason: 'fixture entry point' }] };
  const { dead } = checker.findDeadFiles(dir, files, entry);
  assert.deepEqual(dead, ['audio/boy/numbers-old999.mp3'],
    'stem-referenced sprite lives, superseded sprite is dead');
  fs.rmSync(dir, { recursive: true, force: true });
}

/* Duplication: identical files and large identical blocks. */
{
  const block = Array.from({ length: 30 },
    (_, i) => '  doThing' + i + '(value);').join('\n');
  const dir = fixture({
    'a.js': 'function a() {\n' + block + '\n}\n',
    'b.js': 'function b() {\n' + block + '\n}\n',
    'same1.js': 'var shared = "' + 'x'.repeat(300) + '";\n',
    'same2.js': 'var shared = "' + 'x'.repeat(300) + '";\n',
  });
  const files = ['a.js', 'b.js', 'same1.js', 'same2.js'];
  const findings = checker.findDuplication(dir, files);
  const kinds = findings.map((f) => f.kind).sort();
  assert(kinds.includes('duplicate-file'), 'identical files found');
  assert(kinds.includes('duplicate-block'), 'identical blocks found');
  fs.rmSync(dir, { recursive: true, force: true });
}

/* Live tree: the gate passes on this repo against its baseline. */
{
  const out = execFileSync('node',
    [path.join(root, 'scripts', 'check-hygiene.cjs')],
    { cwd: root, encoding: 'utf8' });
  assert(/Hygiene gate passed/.test(out),
    'live tree passes the hygiene gate: ' + out.trim());
}

console.log('Hygiene gate passed: checker fixtures (dead files, ' +
  'stems, stale entries, duplication) and the live-tree ratchet.');
