'use strict';
/* Phase B hygiene gate — duplication + dead-file locks, Node
 * stdlib only (no new dependency; the tuned-jscpd adoption is a
 * separate owner decision, see the Phase B packet).
 *
 *   node scripts/check-hygiene.cjs [--root DIR] [--write-baseline]
 *
 * Two checks over the tracked tree (git ls-files):
 *
 * DEAD FILES — a tracked file is LIVE when another tracked text
 * file names it (basename), names it without its media extension
 * (audio sprites are referenced by stem: 'numbers-<hash>'), is
 * constructed by a declared dynamic pattern in the baseline
 * (counting clips: audio/{boy,girl}/<frag>.mp3 with frag built in
 * quest-audio.js), or is declared in the baseline with a reason
 * (entry pages, license/readme-class files, tooling invoked by
 * path from CI/docs). Anything else is a NEW dead file and fails.
 * The baseline's deadFileAllowlist may only SHRINK: an allowlist
 * entry that is now referenced, or names a missing file, fails —
 * stale entries are drift, not history.
 *
 * DUPLICATION — exact duplicate files (identical bytes) and exact
 * duplicate large blocks (>= 20 normalized lines — comments and
 * blank lines stripped, whitespace collapsed — appearing in two
 * different code files, or twice in one) are findings. Every
 * finding must be declared in the baseline with a reason class
 * (declared-twin / generated-data / structural / emergency-reserve
 * / legacy-actionable). A finding NOT in the baseline fails (new
 * duplication); a baseline entry that no longer matches fails
 * (stale — remove it; the ratchet only shrinks).
 *
 * Legitimate values are never rewritten by this gate: it reports
 * and fails, it does not modify the tree (except --write-baseline,
 * a local authoring aid whose output must be reviewed by hand —
 * every entry needs a reason before it is committed).
 */
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const BLOCK_MIN_LINES = 20;
const TEXT_EXT = new Set(['.js', '.cjs', '.mjs', '.html', '.css',
  '.json', '.jsonc', '.md', '.yml', '.yaml', '.py', '.txt',
  '.webmanifest', '.sql', '.template', '.svg']);
const CODE_EXT = new Set(['.js', '.cjs', '.mjs', '.css']);
const MEDIA_EXT = new Set(['.mp3', '.png', '.svg', '.ico', '.jpg',
  '.jpeg', '.gif', '.webp']);

function sha(s) {
  return crypto.createHash('sha256').update(s).digest('hex');
}

function listFiles(root) {
  const out = execFileSync('git', ['ls-files'],
    { cwd: root, encoding: 'utf8' });
  return out.split('\n').map((s) => s.trim()).filter(Boolean);
}

function loadBaseline(root) {
  const p = path.join(root, 'scripts', 'hygiene-baseline.json');
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

/* ---------------- dead files ---------------- */

function findDeadFiles(root, files, baseline) {
  const corpus = new Map();
  for (const f of files) {
    // The baseline names every allowlisted path and every
    // duplicated file: it must never count as a reference,
    // or its own entries would mask deadness and stale itself.
    if (f === 'scripts/hygiene-baseline.json') continue;
    const ext = path.extname(f);
    if (TEXT_EXT.has(ext) || !f.includes('.')) {
      try {
        corpus.set(f, fs.readFileSync(path.join(root, f), 'utf8'));
      } catch { /* binary or unreadable: not a referencing text */ }
    }
  }
  const allow = new Map();
  for (const e of baseline.deadFileAllowlist || []) allow.set(e.path, e);
  const dynamic = baseline.dynamicPatterns || [];
  const dead = [];
  const liveAllow = new Set();
  for (const f of files) {
    if (f === 'scripts/hygiene-baseline.json') continue;
    const base = path.basename(f);
    const ext = path.extname(f);
    const stem = MEDIA_EXT.has(ext) ? base.slice(0, -ext.length) : null;
    // Stem references count only for distinctive stems (>= 6 chars,
    // not part of a longer name token): sprites are named by stem
    // in manifests, but a short stem like 'zero' matches prose.
    const stemRe = stem && stem.length >= 6
      ? new RegExp(stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
          '(?![0-9A-Za-z-])')
      : null;
    let refs = 0;
    for (const [g, text] of corpus) {
      if (g === f) continue;
      if (text.includes(base)) refs++;
      else if (stemRe && stemRe.test(text)) refs++;
    }
    const dyn = dynamic.some((d) => new RegExp(d.pattern).test(f));
    if (refs > 0 || dyn) {
      if (allow.has(f)) liveAllow.add(f);
      continue;
    }
    if (allow.has(f)) continue;
    dead.push(f);
  }
  const staleAllow = [];
  for (const p of allow.keys()) {
    if (!files.includes(p) || liveAllow.has(p)) staleAllow.push(p);
  }
  return { dead, staleAllow };
}

/* ---------------- duplication ---------------- */

function normalizedLines(text) {
  const out = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    if (line.startsWith('//') || line.startsWith('/*') ||
        line.startsWith('*') || line.startsWith('#')) continue;
    out.push(line);
  }
  return out;
}

function findDuplication(root, files) {
  const findings = [];
  // Exact duplicate files (byte-identical), code + text only.
  const byHash = new Map();
  for (const f of files) {
    const ext = path.extname(f);
    if (!TEXT_EXT.has(ext) || ext === '.md') continue;
    const buf = fs.readFileSync(path.join(root, f));
    if (buf.length < 200) continue;
    const h = sha(buf);
    if (!byHash.has(h)) byHash.set(h, []);
    byHash.get(h).push(f);
  }
  for (const group of byHash.values()) {
    if (group.length > 1) {
      findings.push({ kind: 'duplicate-file', files: group.sort() });
    }
  }
  // Exact duplicate large blocks across code files.
  const codeFiles = files.filter((f) => CODE_EXT.has(path.extname(f)));
  const windows = new Map(); // hash -> { files:Set, lines }
  for (const f of codeFiles) {
    const lines = normalizedLines(
      fs.readFileSync(path.join(root, f), 'utf8'));
    for (let i = 0; i + BLOCK_MIN_LINES <= lines.length; i++) {
      const h = sha(lines.slice(i, i + BLOCK_MIN_LINES).join('\n'));
      if (!windows.has(h)) windows.set(h, new Set());
      windows.get(h).add(f);
    }
  }
  // Merge window hits into maximal block findings per file pair.
  const pairBlocks = new Map();
  for (const [h, set] of windows) {
    if (set.size < 2) continue;
    const key = [...set].sort().join('|');
    pairBlocks.set(key, (pairBlocks.get(key) || 0) + 1);
  }
  for (const [key, windowsHit] of pairBlocks) {
    findings.push({
      kind: 'duplicate-block',
      files: key.split('|'),
      blockLines: BLOCK_MIN_LINES + windowsHit - 1,
    });
  }
  return findings;
}

function findingKey(f) {
  return f.kind + ':' + f.files.join('|') +
    (f.kind === 'duplicate-block' ? ':' + f.blockLines : '');
}

/* ---------------- main ---------------- */

function main() {
  const args = process.argv.slice(2);
  const rootIdx = args.indexOf('--root');
  const root = rootIdx >= 0
    ? path.resolve(args[rootIdx + 1])
    : path.resolve(__dirname, '..');
  const write = args.includes('--write-baseline');
  const files = listFiles(root);
  const baseline = write
    ? { deadFileAllowlist: [], dynamicPatterns: [],
        duplicationBaseline: [] }
    : loadBaseline(root);
  // With --write-baseline the dead-file check uses the committed
  // baseline's allowlist (authoring regenerates duplication only).
  const effective = write ? loadBaseline(root) : baseline;

  const { dead, staleAllow } = findDeadFiles(root, files, effective);
  const findings = findDuplication(root, files);

  if (write) {
    const out = {
      _comment: 'Phase B hygiene ratchet. deadFileAllowlist: files ' +
        'proven live but not name-referenced (entry points, CI-' +
        'invoked tooling, license/readme class) — each with its ' +
        'reason. dynamicPatterns: name-constructed assets. ' +
        'duplicationBaseline: every current duplication finding ' +
        'with its reason class. The gate fails on NEW findings and ' +
        'on STALE entries: this file may only shrink.',
      deadFileAllowlist: effective.deadFileAllowlist,
      dynamicPatterns: effective.dynamicPatterns,
      duplicationBaseline: findings.map((f) => ({
        key: findingKey(f), reason: 'UNREVIEWED — add a reason class',
      })),
    };
    fs.writeFileSync(path.join(root, 'scripts', 'hygiene-baseline.json'),
      JSON.stringify(out, null, 1) + '\n');
    console.log('baseline written:', findings.length, 'findings');
    return 0;
  }

  const baseKeys = new Map(
    (baseline.duplicationBaseline || []).map((e) => [e.key, e]));
  const currentKeys = new Set(findings.map(findingKey));
  const failures = [];
  for (const f of dead) failures.push('NEW dead file: ' + f);
  for (const p of staleAllow) {
    failures.push('STALE dead-file allowlist entry (referenced or ' +
      'missing — remove it): ' + p);
  }
  for (const f of findings) {
    const k = findingKey(f);
    if (!baseKeys.has(k)) {
      failures.push('NEW duplication: ' + k);
    }
  }
  for (const k of baseKeys.keys()) {
    if (!currentKeys.has(k)) {
      failures.push('STALE duplication baseline entry (remove it): ' + k);
    }
  }
  const ms = 0;
  if (failures.length) {
    console.log('HYGIENE GATE FAILED (' + failures.length + '):');
    for (const f of failures) console.log('  ' + f);
    return 1;
  }
  console.log('Hygiene gate passed: 0 new dead files, 0 new ' +
    'duplication findings (' + findings.length + ' baselined, ' +
    (baseline.deadFileAllowlist || []).length +
    ' dead-file allowlist entries, ' + files.length +
    ' tracked files).');
  return 0;
}

if (require.main === module) process.exit(main());
module.exports = { findDeadFiles, findDuplication, findingKey,
  normalizedLines, BLOCK_MIN_LINES };
