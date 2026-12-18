/* Telemetry call-site convention checker.
 *
 *   NODE_PATH=scripts/telemetry/node_modules \
 *     node scripts/telemetry/validate.cjs <game-root>
 *
 * Rules: telemetry may only be emitted through a direct `track(...)`,
 * `window.track(...)`, or `globalThis.track(...)` call with exactly one
 * string-literal argument naming a registered event, and each event
 * has exactly one call site (centralize semantic emission instead of
 * scattering duplicates). Declaring, aliasing, assigning, or otherwise
 * referencing a `track` binding is rejected so the global cannot be
 * shadowed or smuggled past the checker. The browser registry at the
 * game root must be byte-identical to the Worker copy beside this file.
 *
 * This is a convention checker, not a security boundary: the Worker
 * allowlist is the boundary, and submitted data is untrusted regardless
 * of what this checker proves about our own call sites.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

let ts;
try {
  ts = require('typescript');
} catch (e) {
  console.error('validate.cjs needs the pinned TypeScript install: ' +
    'npm ci --prefix scripts/telemetry, then run with ' +
    'NODE_PATH=scripts/telemetry/node_modules');
  process.exit(2);
}

const root = process.argv[2];
if (!root) {
  console.error('usage: node validate.cjs GAME_ROOT');
  process.exit(2);
}

const names = new Set(require('./registry.js'));
const errors = [];
const seen = new Map();

/* One canonical registry: root browser copy == Worker copy, byte for byte. */
try {
  const browserCopy = fs.readFileSync(path.join(root, 'telemetry-registry.js'));
  const workerCopy = fs.readFileSync(path.join(__dirname, 'registry.js'));
  if (!browserCopy.equals(workerCopy)) {
    errors.push('telemetry-registry.js differs from scripts/telemetry/registry.js');
  }
} catch (e) {
  errors.push('cannot read both registry copies: ' + e.message);
}

function check(src, file) {
  const ast = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  for (const d of ast.parseDiagnostics || []) {
    errors.push(file + ': parse error ' + ts.flattenDiagnosticMessageText(d.messageText, ' '));
  }
  function where(node) {
    return file + ':' + (ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1);
  }
  function isDirectTrackCall(node) {
    if (!ts.isCallExpression(node)) return false;
    const e = node.expression;
    if (ts.isIdentifier(e)) return e.text === 'track';
    return ts.isPropertyAccessExpression(e) && e.name.text === 'track' &&
      ts.isIdentifier(e.expression) &&
      (e.expression.text === 'window' || e.expression.text === 'globalThis');
  }
  function visit(node, parent) {
    if (ts.isCallExpression(node) && isDirectTrackCall(node)) {
      const at = where(node);
      const args = node.arguments;
      if (args.length !== 1 || !ts.isStringLiteral(args[0]) || !names.has(args[0].text)) {
        errors.push(at + ': expected one registered literal event');
      } else if (seen.has(args[0].text)) {
        errors.push(at + ': duplicate ' + args[0].text +
          ' (first at ' + seen.get(args[0].text) + '); centralize semantic emission');
      } else {
        seen.set(args[0].text, at);
      }
    } else if (ts.isIdentifier(node) && node.text === 'track') {
      /* The callee identifier of a validated direct call is the only
       * permitted reference. Declarations, parameters, aliases,
       * assignments, and property names named `track` all land here. */
      const isCallee = parent && ts.isCallExpression(parent) && parent.expression === node;
      const isPropertyName = parent && ts.isPropertyAccessExpression(parent) &&
        parent.name === node &&
        ts.isIdentifier(parent.expression) &&
        (parent.expression.text === 'window' || parent.expression.text === 'globalThis') &&
        (grandparentIsDirectCall(parent) || grandparentIsTypeof(parent));
      if (!isCallee && !isPropertyName) {
        errors.push(where(node) + ': track may only be called directly, never declared, aliased, or assigned');
      }
    } else if (ts.isPropertyAccessExpression(node) && node.name.text === 'track' &&
               !(ts.isIdentifier(node.expression) &&
                 (node.expression.text === 'window' || node.expression.text === 'globalThis') &&
                 ((parent && ts.isCallExpression(parent) && parent.expression === node) ||
                  (parent && ts.isTypeOfExpression(parent))))) {
      errors.push(where(node) + ': only window.track/globalThis.track may be called or typeof-checked');
    } else if (ts.isElementAccessExpression(node) &&
               ts.isStringLiteral(node.argumentExpression) &&
               node.argumentExpression.text === 'track') {
      errors.push(where(node) + ': bracket access to track is not allowed');
    }
    node.forEachChild((child) => visit(child, node));
  }
  /* Property-access callee check needs the call node above the access;
   * track it with a WeakMap filled during the walk. */
  const callParents = new WeakMap();
  function grandparentIsDirectCall(access) {
    const call = callParents.get(access);
    return !!call && isDirectTrackCall(call);
  }
  const typeofParents = new WeakMap();
  function grandparentIsTypeof(access) {
    return typeofParents.has(access);
  }
  (function indexCalls(node) {
    if (ts.isCallExpression(node)) callParents.set(node.expression, node);
    if (ts.isTypeOfExpression(node)) typeofParents.set(node.expression, node);
    node.forEachChild(indexCalls);
  })(ast);
  visit(ast, null);
}

const SKIP_DIRS = new Set(['.git', '.github', 'node_modules', 'scripts', 'site', 'test', 'ayan', 'aliya', 'art', 'audio']);
const SKIP_FILES = new Set(['telemetry.js', 'telemetry-registry.js']);

function walk(dir, depth = 0) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      /* Skip names apply at the root only: a nested directory that
       * happens to be called test/art/audio is publishable source. */
      if (!(depth === 0 && SKIP_DIRS.has(entry.name))) walk(full, depth + 1);
    } else if (!SKIP_FILES.has(entry.name) && /\.(js|cjs|mjs|html)$/.test(entry.name) &&
               !entry.name.endsWith('.test.cjs')) {
      const src = fs.readFileSync(full, 'utf8');
      if (entry.name.endsWith('.html')) {
        for (const m of src.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
          if (/\bsrc\s*=/.test(m[1])) continue;
          if (/\btype\s*=\s*["'](?:application\/json|application\/ld\+json|importmap)["']/i.test(m[1])) continue;
          check(m[2], full + ':inline@' + m.index);
        }
      } else {
        check(src, full);
      }
    }
  }
}

walk(root);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(seen.size + ' telemetry call sites validated');
}
