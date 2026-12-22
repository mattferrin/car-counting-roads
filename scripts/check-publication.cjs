'use strict';
/**
 * Deterministic pre-publication scan for this public repository.
 *
 *   node scripts/check-publication.cjs --staged   # staged blobs
 *   node scripts/check-publication.cjs --all      # tracked + untracked (not ignored)
 *   node scripts/check-publication.cjs <file>...  # named files
 *   node scripts/check-publication.cjs --stdin    # draft text (PR body, comment, log)
 *
 * Findings are redacted: file, line, and pattern name only, never the
 * matched text. Exit 1 when anything matches, 0 when clean.
 *
 * This is a local, pre-publication aid for agents and humans. It is
 * not a universal enforcement boundary: it cannot see content sent
 * through a path that skips it, it only knows the high-confidence
 * patterns below, and it cannot judge private prose. GitHub secret
 * scanning and push protection are the backstop for supported secret
 * patterns on pushes; inspecting the exact content before publishing
 * remains the publisher's job (see AGENTS.md).
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

// High-confidence credential shapes only. Generic named assignments
// require a quoted value of at least 16 characters so ordinary code
// (secret names, environment lookups, placeholders) stays clean.
const PATTERNS = [
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/],
  ['github-token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b/],
  ['aws-access-key', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['google-api-key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['slack-token', /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/],
  ['jwt', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
  ['bearer-credential', /Authorization:\s*Bearer\s+[A-Za-z0-9._~+/-]{20,}/i],
  ['url-credential', /https?:\/\/[^/\s:@]+:[^/\s:@]+@/],
  ['named-secret-assignment',
    /\b(?:api[_-]?key|secret|password|passwd|access[_-]?token|auth[_-]?token)\b\s*[:=]\s*["'][^"']{16,}["']/i],
];

// Filenames that should never be published at all, whatever they
// contain. Deliberately narrower than the assembler's slice
// exclusions: a public schema or report fixture is a judgement call
// for the publisher, not a credential by name.
function isSensitiveFilename(rel) {
  return rel.split('/').some((segment) => {
    const name = segment.toLowerCase();
    return name === '.env' || name.startsWith('.env.') ||
      name === '.dev.vars' || name.startsWith('.dev.vars.') ||
      name === '.npmrc' || name === '.netrc' ||
      name === '.aws' || name === '.ssh' ||
      name === 'credentials' || name === 'credentials.json' ||
      name.startsWith('id_rsa') || name.startsWith('id_ed25519') ||
      /\.(pem|key|p12|pfx)$/.test(name);
  });
}

function scanText(text, label) {
  const findings = [];
  if (isSensitiveFilename(label)) {
    findings.push({ label, line: 0, pattern: 'sensitive-filename' });
  }
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    for (const [name, pattern] of PATTERNS) {
      if (pattern.test(lines[i])) findings.push({ label, line: i + 1, pattern: name });
    }
  }
  return findings;
}

function isProbablyBinary(buf) {
  return buf.subarray(0, 8192).includes(0);
}

const MAX_BYTES = 2 * 1024 * 1024;

function scanBuffer(buf, label) {
  if (buf.length > MAX_BYTES || isProbablyBinary(buf)) {
    // Still judge the name: a credential file is a finding even when
    // its contents are binary or too large to scan.
    return isSensitiveFilename(label)
      ? [{ label, line: 0, pattern: 'sensitive-filename' }]
      : [];
  }
  return scanText(buf.toString('utf8'), label);
}

function git(args, options = {}) {
  return execFileSync('git', args, { maxBuffer: 64 * 1024 * 1024, ...options });
}

function main(argv) {
  const findings = [];
  let scanned = 0;
  const scan = (buf, label) => { scanned++; findings.push(...scanBuffer(buf, label)); };

  if (argv.includes('--stdin')) {
    scan(fs.readFileSync(0), 'stdin');
  } else if (argv.includes('--staged')) {
    const names = git(['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR'])
      .toString('utf8').split('\0').filter(Boolean);
    for (const name of names) scan(git(['show', ':' + name]), name);
  } else if (argv.includes('--all')) {
    const names = git(['ls-files', '--cached', '--others', '--exclude-standard', '-z'])
      .toString('utf8').split('\0').filter(Boolean);
    for (const name of names) {
      const stat = fs.lstatSync(name);
      if (stat.isFile()) scan(fs.readFileSync(name), name);
    }
  } else if (argv.length > 0) {
    for (const name of argv) scan(fs.readFileSync(name), name);
  } else {
    console.error('usage: check-publication.cjs --staged | --all | --stdin | <file>...');
    return 2;
  }

  for (const f of findings) {
    console.error(`${f.label}${f.line ? ':' + f.line : ''}: ${f.pattern} (redacted)`);
  }
  if (findings.length > 0) {
    console.error(`publication scan: ${findings.length} finding(s) in ${scanned} input(s); do not publish until resolved`);
    return 1;
  }
  console.log(`publication scan: clean (${scanned} input(s), redacted patterns only)`);
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { PATTERNS, isSensitiveFilename, scanText, scanBuffer };
