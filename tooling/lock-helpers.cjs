'use strict';
/* Shared helpers for the map lock suites
 * (tooling/affected-tests.test.cjs and tooling/contract-map.test.cjs).
 * One source: the two locks must enumerate the tree identically.
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

// Every tracked file, repo-relative. Falls back to a tree walk
// when git is unavailable (a bare extracted tree).
function trackedFiles(root) {
  try {
    return execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
      .split('\n').map((s) => s.trim()).filter(Boolean);
  } catch {
    const out = [];
    const skip = new Set(['.git', 'node_modules']);
    (function walk(dir, rel) {
      for (const name of fs.readdirSync(dir)) {
        if (skip.has(name)) continue;
        const p = path.join(dir, name);
        const r = rel ? `${rel}/${name}` : name;
        if (fs.statSync(p).isDirectory()) walk(p, r);
        else out.push(r);
      }
    })(root, '');
    return out;
  }
}

module.exports = { trackedFiles };
