'use strict';
/* Storage-registry guard (Matt, 2026-12-24).
 *
 * Gameplay state is scattered across a dozen-plus storage keys in
 * two stores, written independently by the journey, the board and
 * attempt records, Explore, five song claims, Power's history and
 * more — and three boundaries are hand-maintained per key: the
 * durable mirror / restore after an iOS discard, clearing at the
 * landing gate, and once-per-exercise claim semantics. A new key
 * nobody registers silently escapes one of those boundaries (the
 * power-ten: observations, which follow no naming pattern, were
 * found only by a full-repo sweep). This suite makes the
 * enumeration a test, not a memory:
 *
 *   1. Every storage call in the non-test source is reduced to a
 *      call shape (literal chunks kept, dynamic chunks collapsed
 *      to §) or, when the key is built in a variable/accessor, an
 *      opaque site id 'file::function::firstArg'. Every shape must
 *      match a registry entry's shapes; every opaque site must be
 *      claimed by exactly one entry.
 *   2. Every registry entry must match something real: a shape, a
 *      claimed site that exists, or — for helper-mediated keys —
 *      its anchors plus a `via` carrier. Stale entries fail.
 *   3. Every key-shaped literal in the source (the net that catches
 *      key constructions no storage call site reveals, e.g. a
 *      prefix built in a helper) must be covered by some entry's
 *      anchors.
 *   4. Every whole-store construct — a storage.clear() call or a
 *      storage.key(...) iteration — must be claimed by exactly
 *      one entry's constructs, and every claimed construct must
 *      exist. A wholesale clear or a key-enumeration loop is a
 *      boundary mechanism in its own right (the gate's session
 *      clear and mirror loop, the quests' prune loops), so it
 *      cannot ship unregistered either.
 *   5. Negative controls prove the guard can fail: a fixture with
 *      an unregistered dummy writer must be rejected, the registry
 *      minus one entry must be rejected against the real source,
 *      and a fixture with an unclaimed dummy clear() must be
 *      rejected.
 *
 * The scan is purely static (this file only reads source text);
 * runtime behaviour is untouched. Source set: root *.js / *.html
 * minus test files, plus scripts/seasonal/*.js (the one scripts/
 * runtime with browser storage). scripts/*.cjs is Node build/test
 * tooling with no Web Storage — seasonal-clock.js is the exception
 * and it lives in scripts/seasonal/. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const REGISTRY = require('./storage-registry.cjs');

const ROOT = __dirname;
let checks = 0;
function ok(cond, msg) { assert.ok(cond, msg); checks++; }

/* ---------------- scanner ---------------- */

function sourceFiles(root) {
  const out = [];
  for (const name of fs.readdirSync(root).sort()) {
    if (name.endsWith('.test.cjs') || name === 'test.cjs' ||
        name === 'test-themes.cjs' || name === 'quest-test-harness.cjs' ||
        name === 'ui-contracts.cjs' || name === 'storage-registry.cjs') continue;
    if (name.endsWith('.js') || name.endsWith('.html')) out.push(name);
  }
  const seasonal = path.join(root, 'scripts', 'seasonal');
  if (fs.existsSync(seasonal)) {
    for (const name of fs.readdirSync(seasonal).sort()) {
      if (name.endsWith('.js')) out.push('scripts/seasonal/' + name);
    }
  }
  return out;
}

/* Split a call's argument list starting at the '(' index, string-
 * and template-aware; returns the argument texts. */
function callArgs(text, openIdx) {
  let depth = 0, i = openIdx, start = openIdx + 1;
  const args = [];
  let quote = null;
  for (; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') { i++; continue; }
      if (quote === '`' && c === '$' && text[i + 1] === '{') {
        let d = 1; i += 2;
        for (; i < text.length && d > 0; i++) {
          if (text[i] === '{') d++;
          else if (text[i] === '}') d--;
        }
        i--; continue;
      }
      if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      depth--;
      if (depth === 0) { args.push(text.slice(start, i)); return args; }
    } else if (c === ',' && depth === 1) {
      args.push(text.slice(start, i)); start = i + 1;
    }
  }
  return args;
}

/* Reduce a key expression to a shape: literal string contents are
 * kept, every dynamic chunk collapses to a single §. */
function shapeOf(expr) {
  let out = '', i = 0, dynamic = false;
  const flush = () => { if (dynamic) { out += '§'; dynamic = false; } };
  while (i < expr.length) {
    const c = expr[i];
    if (c === "'" || c === '"' || c === '`') {
      flush();
      const q = c; i++;
      let lit = '';
      while (i < expr.length && expr[i] !== q) {
        if (expr[i] === '\\') { lit += expr[i + 1] || ''; i += 2; continue; }
        if (q === '`' && expr[i] === '$' && expr[i + 1] === '{') {
          out += lit; lit = '';
          let d = 1; i += 2;
          while (i < expr.length && d > 0) {
            if (expr[i] === '{') d++;
            else if (expr[i] === '}') d--;
            i++;
          }
          out += '§';
          continue;
        }
        lit += expr[i]; i++;
      }
      i++;
      out += lit;
    } else if (/\s/.test(c) || c === '+') { i++; }
    else { dynamic = true; i++; }
  }
  flush();
  return out;
}

function enclosingFn(text, idx) {
  const re = /function\s+([A-Za-z_$][\w$]*)\s*\(/g;
  let m, last = '<top>';
  while ((m = re.exec(text)) && m.index < idx) last = m[1];
  return last;
}

/* Direct receivers (localStorage / sessionStorage, with any
 * root./window./w. style prefix) plus the two alias conventions
 * used in this codebase: profiles.js's `store` and
 * release-check.js's `storage`. A key built under a NEW alias
 * convention would still be caught by the literal sweep below,
 * because its key literal would be unregistered. */
const CALL_RE = /(?:\b\w+\.)*\b(?:localStorage|sessionStorage)\s*\.\s*(?:setItem|getItem|removeItem)\s*\(|\b(?:store|storage)\s*\.\s*(?:setItem|getItem|removeItem)\s*\(/g;

/* Whole-store constructs: clear() and key(...), under the same
 * receiver conventions as CALL_RE. Reported as
 * 'file::function::receiver.method(arg)' ('' arg for clear()). */
const CONSTRUCT_RE = /(?:\b\w+\.)*\b(localStorage|sessionStorage)\s*\.\s*(clear|key)\s*\(|\b(store|storage)\s*\.\s*(clear|key)\s*\(/g;

function scan(root) {
  const shapes = new Map(); // shape -> [file::fn]
  const sites = [];         // opaque site ids
  const constructs = [];    // whole-store construct ids
  const texts = {};
  for (const rel of sourceFiles(root)) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    texts[rel] = text;
    let m;
    CALL_RE.lastIndex = 0;
    while ((m = CALL_RE.exec(text))) {
      const openIdx = m.index + m[0].length - 1;
      const args = callArgs(text, openIdx);
      if (!args.length) continue;
      const shape = shapeOf(args[0]);
      const fn = enclosingFn(text, m.index);
      if (shape === '§' || shape === '') {
        sites.push(rel + '::' + fn + '::' +
          args[0].trim().replace(/\s+/g, ' '));
      } else {
        if (!shapes.has(shape)) shapes.set(shape, []);
        shapes.get(shape).push(rel + '::' + fn);
      }
    }
    CONSTRUCT_RE.lastIndex = 0;
    while ((m = CONSTRUCT_RE.exec(text))) {
      const receiver = m[1] || m[3];
      const method = m[2] || m[4];
      const openIdx = m.index + m[0].length - 1;
      const args = callArgs(text, openIdx);
      const argText = method === 'key' && args.length
        ? args[0].trim().replace(/\s+/g, ' ') : '';
      constructs.push(rel + '::' + enclosingFn(text, m.index) + '::' +
        receiver + '.' + method + '(' + argText + ')');
    }
  }
  return { shapes, sites, constructs, texts };
}

/* Key-shaped literals: no whitespace, not a URL, and either
 * colon-bearing with a storage-key marker or one of the known
 * bare keys. CSS class names and prose are excluded by shape. */
const KEY_MARKER = /(mathachoo|quest-|counting-worlds|power-ten|cq-|aq-|cp-)/;
const BARE_KEYS = new Set(['aq-', 'cq-', 'aq-sound', 'cq-sound',
  'cp-sound', 'aq-theme', 'cq-theme']);
function keyLiterals(texts) {
  const found = new Set();
  const re = /'([^'\\\n]{1,120})'|"([^"\\\n]{1,120})"/g;
  for (const rel of Object.keys(texts)) {
    let m;
    while ((m = re.exec(texts[rel]))) {
      const lit = m[1] !== undefined ? m[1] : m[2];
      if (/\s/.test(lit) || lit.includes('://') ||
          lit.startsWith('mailto:') || /[{};]/.test(lit)) continue;
      if ((lit.includes(':') && KEY_MARKER.test(lit)) ||
          BARE_KEYS.has(lit)) found.add(lit);
    }
  }
  return found;
}

/* ---------------- coverage ---------------- */

function coverageErrors(registry, scanResult) {
  const errors = [];
  const { shapes, sites, texts } = scanResult;
  const constructs = scanResult.constructs || [];

  // Registry sanity: unique ids, valid classes, boundary prose.
  const CLASSES = new Set(['gameplay', 'settings', 'consent',
    'deploy-bookkeeping', 'test-tooling', 'cosmetic']);
  const ids = new Set();
  for (const e of registry) {
    if (ids.has(e.id)) errors.push('duplicate registry id: ' + e.id);
    ids.add(e.id);
    if (!CLASSES.has(e.cls)) errors.push(e.id + ': invalid class ' + e.cls);
    if (!e.stores || !e.stores.length) errors.push(e.id + ': no stores');
    for (const b of ['mirror', 'gate', 'restore', 'claim']) {
      if (!e.boundary || !e.boundary[b]) {
        errors.push(e.id + ': boundary.' + b + ' not declared');
      }
    }
  }

  // 1. Every call shape matches at least one entry.
  const matchedEntries = new Set();
  for (const shape of shapes.keys()) {
    let hit = false;
    for (const e of registry) {
      if ((e.shapes || []).some((re) => re.test(shape))) {
        hit = true; matchedEntries.add(e.id);
      }
    }
    if (!hit) {
      errors.push('unregistered call shape: ' + JSON.stringify(shape) +
        ' at ' + shapes.get(shape).join(', '));
    }
  }

  // 2. Every opaque site is claimed by exactly one entry; every
  //    claimed site exists.
  const claimCount = new Map();
  for (const e of registry) {
    for (const s of e.sites || []) {
      claimCount.set(s, (claimCount.get(s) || 0) + 1);
    }
  }
  for (const site of sites) {
    const n = claimCount.get(site) || 0;
    if (n === 0) errors.push('unclaimed opaque storage site: ' + site);
    if (n > 1) errors.push('opaque site claimed ' + n + ' times: ' + site);
  }
  const siteSet = new Set(sites);
  for (const e of registry) {
    for (const s of e.sites || []) {
      if (!siteSet.has(s)) errors.push(e.id + ': stale claimed site: ' + s);
    }
  }

  // 2b. Every whole-store construct is claimed by exactly one
  //     entry; every claimed construct exists.
  const constructClaimCount = new Map();
  for (const e of registry) {
    for (const c of e.constructs || []) {
      constructClaimCount.set(c, (constructClaimCount.get(c) || 0) + 1);
    }
  }
  for (const c of constructs) {
    const n = constructClaimCount.get(c) || 0;
    if (n === 0) errors.push('unclaimed storage construct: ' + c);
    if (n > 1) errors.push('storage construct claimed ' + n + ' times: ' + c);
  }
  const constructSet = new Set(constructs);
  for (const e of registry) {
    for (const c of e.constructs || []) {
      if (!constructSet.has(c)) {
        errors.push(e.id + ': stale claimed construct: ' + c);
      }
    }
  }

  // 3. Every entry matches something real (no stale entries).
  for (const e of registry) {
    const hasSites = (e.sites || []).length > 0;
    const hasConstructs = (e.constructs || []).length > 0;
    if (matchedEntries.has(e.id) || hasSites || hasConstructs) continue;
    if (e.via && ids.has(e.via) && matchedEntries.has(e.via)) continue;
    errors.push('stale registry entry (matches no shape or site): ' + e.id);
  }

  // 4. Every anchor appears in the source (stale-anchor check),
  //    and every key-shaped literal is covered by some anchor.
  const allText = Object.values(texts).join('\n');
  for (const e of registry) {
    for (const a of e.anchors || []) {
      if (!allText.includes(a)) {
        errors.push(e.id + ': anchor not found in source: ' +
          JSON.stringify(a));
      }
    }
  }
  const anchors = registry.flatMap((e) => e.anchors || []);
  for (const lit of keyLiterals(texts)) {
    const covered = anchors.some((a) => lit.includes(a) || a.includes(lit));
    if (!covered) {
      errors.push('unregistered key literal in source: ' +
        JSON.stringify(lit));
    }
  }
  return errors;
}

/* ---------------- the guard on the real tree ---------------- */

const real = scan(ROOT);
const realErrors = coverageErrors(REGISTRY, real);
ok(realErrors.length === 0,
  'storage registry coverage failed:\n' + realErrors.join('\n'));
console.log('  real tree: ' + real.shapes.size + ' call shapes, ' +
  real.sites.length + ' opaque sites, ' + real.constructs.length +
  ' whole-store constructs, ' +
  keyLiterals(real.texts).size + ' key literals — all registered');

/* ---------------- negative control (a): dummy writer ---------------- */

{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'storage-registry-fixture-'));
  fs.writeFileSync(path.join(tmp, 'fixture.js'),
    "'use strict';\n" +
    'function sneaky(x) {\n' +
    "  try { localStorage.setItem('mathachoo:unregistered-dummy:' + x, '1'); } catch (e) {}\n" +
    "  try { sessionStorage.setItem('zz-new-game-state', '1'); } catch (e) {}\n" +
    '}\n');
  const fixtureScan = scan(tmp);
  const fixtureErrors = coverageErrors(REGISTRY, fixtureScan);
  ok(fixtureErrors.some((e) => e.includes('unregistered-dummy')),
    'negative control (a) failed: dummy writer was NOT rejected. ' +
    'Errors seen: ' + fixtureErrors.join(' | '));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('  negative control (a): unregistered dummy writer rejected');
}

/* ---------------- negative control (b): registry minus one ---------------- */

{
  const minus = REGISTRY.filter((e) => e.id !== 'board-records');
  const minusErrors = coverageErrors(minus, real);
  ok(minusErrors.some((e) => e.includes('mathachoo:board:') ||
      e.includes('persistBoardProgress') ||
      e.includes('clearBoardProgress')),
    'negative control (b) failed: removing board-records was NOT ' +
    'detected. Errors seen: ' + minusErrors.join(' | '));
  console.log('  negative control (b): registry minus board-records rejected');
}

/* ---------------- negative control (c): dummy clear() ---------------- */

{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'storage-registry-fixture-'));
  fs.writeFileSync(path.join(tmp, 'fixture.js'),
    "'use strict';\n" +
    'function wipe() {\n' +
    '  try { localStorage.clear(); } catch (e) {}\n' +
    '  try { sessionStorage.key(0); } catch (e) {}\n' +
    '}\n');
  const fixtureScan = scan(tmp);
  const fixtureErrors = coverageErrors(REGISTRY, fixtureScan);
  ok(fixtureErrors.some((e) => e.includes('unclaimed storage construct') &&
      e.includes('localStorage.clear()')),
    'negative control (c) failed: dummy clear() was NOT rejected. ' +
    'Errors seen: ' + fixtureErrors.join(' | '));
  ok(fixtureErrors.some((e) => e.includes('unclaimed storage construct') &&
      e.includes('sessionStorage.key(0)')),
    'negative control (c) failed: dummy key() iteration was NOT ' +
    'rejected. Errors seen: ' + fixtureErrors.join(' | '));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('  negative control (c): unclaimed dummy clear()/key() rejected');
}

console.log('Storage registry passed: ' + checks + ' checks — ' +
  REGISTRY.length + ' key patterns registered (' +
  REGISTRY.map((e) => e.id).join(', ') + '); every storage call ' +
  'shape, opaque site, key literal and whole-store construct in ' +
  'the source is claimed, and the guard provably rejects an ' +
  'unregistered writer, a missing entry and an unclaimed clear().');
