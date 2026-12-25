'use strict';
/* Size caps — gradual, decoupled from ordinary fixes (2026-12-25).
 *
 * The standard (delegated to Muse's judgment, 2026-12-25): a cap is
 * right when a whole file (or function) fits comfortably in one read
 * and can be reasoned about as one unit, without scrolling back and
 * forth or holding unrelated parts in mind at once.
 *
 * The first caps (file 1,200 / function 100 / complexity 25, PR
 * #131) were set at the measured p95 — a loose outlier ceiling,
 * not a good size: a 1,200-line file does not fit one read. Matt
 * questioned the 1,200 directly and the caps were tightened the
 * same day to the sizes that genuinely fit one read / one unit of
 * reasoning. Checked against the distribution re-measured at the
 * tightening (245 code files, 2,998 functions scanned by the
 * scanner below; file p95 1,030 lines, function p95 52 own lines
 * / 17 complexity):
 *
 *   FILE_LINES_CAP = 600   40 files over at the last census.
 *   FUNCTION_LINES_CAP = 60  "own" lines (a function's lines
 *     excluding nested function bodies); sits just above p95 (52).
 *   FUNCTION_COMPLEXITY_CAP = 15  own decision points + 1 (if/for/
 *     while/case/catch/&&/||, nested bodies excluded); sits just
 *     below p95 (17), deliberately — branching is the first thing
 *     that stops a function being one unit of reasoning.
 *
 * 194 functions are over a function cap at the last census (was
 * 79 under the old caps) — a minority of the tree (40 of 245
 * files, 194 of 2,998 functions), all of it grandfathered by the
 * before/after comparison below.
 * Stated preference, recorded with the caps: ONE CLEAR PURPOSE per
 * file, related functions together, size capped. One-function-per-
 * file was considered and rejected: it multiplies file count and
 * path/reference overhead and scatters functions that belong
 * together, which makes the codebase harder, not easier, to process.
 *
 * Enforcement is the same decoupled model as the top-level silo
 * gate (scripts/test-map.cjs), decoupled 2026-12-25 so fixes land
 * first, and implemented as a BEFORE/AFTER COMPARISON: the
 * selector runs this check over a change's own touched files on
 * BOTH the merge-base tree (before) and the PR head tree (after),
 * in parallel, and the change fails only on a violation present
 * after that was not present before, identity-matched by file
 * (and function name). A file/function over cap in both trees
 * passes, edited or not — no forced shrink; a file/function that
 * crosses a cap because of this change fails. The before tree IS
 * the baseline, computed fresh on every PR, so it cannot go
 * stale; there is no hand-maintained baseline list (the old
 * scripts/size-baseline.json was retired with this model — its
 * last measurement, 40 files / 194 functions over cap, is
 * recorded in scripts/silo-restructure-plan.md). Backstop: main
 * runs the full inventory after merge and production promotion
 * requires that full verify green, so anything the comparison
 * misses is caught on main before production.
 *
 * The scanner is deliberately approximate (regex + brace balance,
 * no parser): it finds named functions — declarations, assigned
 * function/arrow expressions, and method shorthand — and measures
 * each one's own lines/complexity with nested function bodies
 * excluded. Approximation is safe here: the gate compares this
 * scanner's output on the before tree against its output on the
 * after tree, so a measurement quirk applies identically to both
 * sides of the comparison and can never create a violation.
 */
const fs = require('node:fs');
const path = require('node:path');

const FILE_LINES_CAP = 600;
const FUNCTION_LINES_CAP = 60;
const FUNCTION_COMPLEXITY_CAP = 15;
const CODE_FILES = /\.(js|cjs|mjs)$/;

const START_RE = /(?:function\s+([A-Za-z_$][\w$]*)\s*\()|(?:(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?(?:function\s*\([^)]*\)|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)\s*\{)|(?:^|\s)(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^()]*\)\s*\{/g;
const NOT_FUNCTIONS = new Set(['if', 'for', 'while', 'switch', 'catch', 'return', 'function']);
const DECISIONS = /\bif\b|\bfor\b|\bwhile\b|\bcase\b|\bcatch\b|&&|\|\|/g;

function spanEnd(lines, start, startDepth) {
  let dd = startDepth;
  for (let i = start; i < lines.length; i++) {
    for (const ch of lines[i]) { if (ch === '{') dd++; else if (ch === '}') dd--; }
    if (dd <= startDepth && (i > start || lines[i].includes('}'))) return i;
  }
  return lines.length - 1;
}

function collectStarts(lines) {
  const starts = [];
  lines.forEach((line, i) => {
    let m; START_RE.lastIndex = 0;
    while ((m = START_RE.exec(line))) {
      const name = m[1] || m[2] || m[3];
      if (name && !NOT_FUNCTIONS.has(name)) starts.push({ name, line: i });
    }
  });
  return starts;
}

function scanFunctions(text) {
  const lines = text.split('\n');
  const starts = collectStarts(lines);
  const depthAt = [];
  let d = 0;
  for (const line of lines) {
    depthAt.push(d);
    for (const ch of line) { if (ch === '{') d++; else if (ch === '}') d--; }
  }
  const spans = starts.map((s) => ({ name: s.name, start: s.line, end: spanEnd(lines, s.line, depthAt[s.line]) }));
  return spans.map((fn) => {
    const childLines = new Set();
    for (const c of spans) {
      if (c.start > fn.start && c.end <= fn.end) {
        for (let i = c.start; i <= c.end; i++) childLines.add(i);
      }
    }
    let ownLines = 0;
    let complexity = 1;
    for (let i = fn.start; i <= fn.end; i++) {
      if (childLines.has(i)) continue;
      ownLines++;
      complexity += (lines[i].match(DECISIONS) || []).length;
    }
    return { name: fn.name, lines: ownLines, complexity };
  });
}

// All over-cap entries among a file set, for ONE tree. `read(rel)`
// returns the file's text in that tree, or null when it does not
// exist there (deleted files never violate). This is the raw
// check; the gate's fail decision is the before/after diff the
// selector makes between two runs of it (see
// scripts/affected-tests.cjs).
function sizeViolations(files, read) {
  const out = [];
  for (const rel of files) {
    if (!CODE_FILES.test(rel)) continue;
    const text = read(rel);
    if (text == null) continue;
    const lineCount = text.split('\n').length;
    if (lineCount > FILE_LINES_CAP) {
      out.push({ file: rel, name: '(file)', lines: lineCount, complexity: 0,
        cap: `file lines ${lineCount} > ${FILE_LINES_CAP}` });
    }
    for (const fn of scanFunctions(text)) {
      if (fn.lines > FUNCTION_LINES_CAP || fn.complexity > FUNCTION_COMPLEXITY_CAP) {
        out.push({ file: rel, name: fn.name, lines: fn.lines, complexity: fn.complexity,
          cap: `function ${fn.lines} lines / complexity ${fn.complexity} > ${FUNCTION_LINES_CAP}/${FUNCTION_COMPLEXITY_CAP}` });
      }
    }
  }
  return out;
}

// Measurement helper (not part of the gate): the over-cap census
// of a tree, in the shape the retired baseline file used — kept
// so the recorded counts in the plan doc can be re-measured.
function buildBaseline(root, files) {
  const read = (rel) => {
    try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch { return null; }
  };
  const probe = sizeViolations(files, read);
  const baseline = { files: {}, functions: [] };
  for (const v of probe) {
    if (v.name === '(file)') baseline.files[v.file] = v.lines;
    else baseline.functions.push({ file: v.file, name: v.name, lines: v.lines, complexity: v.complexity });
  }
  baseline.functions.sort((a, b) => (a.file + a.name).localeCompare(b.file + b.name));
  return baseline;
}

module.exports = {
  FILE_LINES_CAP, FUNCTION_LINES_CAP, FUNCTION_COMPLEXITY_CAP, CODE_FILES,
  scanFunctions, sizeViolations, buildBaseline,
};
