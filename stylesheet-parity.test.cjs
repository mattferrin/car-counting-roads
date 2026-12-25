/* Twin-stylesheet parity guard (Matt, 2026-12-24).
 *
 * addition-quest.css and cancellation-quest.css are hand-mirrored
 * twins — 245 selector keys at the base this guard landed on:
 * 186 shared (172 with exactly equal declaration blocks, 14
 * declared differences), 17 addition-only, 42 cancellation-only.
 * The JS controllers got twin-parity (PR #93), button faces got
 * the pressable registry (PR #89) and storage got its registry
 * (PR #87), but the board / lane / equation / keypad-layout /
 * voice-wave geometry in these two sheets sat outside every
 * guard — the pressable suite claims face declarations only,
 * visual-harmony pins harmony tokens and link order only, and
 * no suite named either sheet. The class has already bitten in
 * this shape: the keypad-layering fix's root cause was
 * duplicated bottom-aligned rules in both quests. A one-sided
 * geometry patch to a shared selector here is the Dec 5 / Dec 20
 * controller mirror-miss in CSS, detectable only on a device.
 *
 * The 2026-12-24 twin-stylesheet dedup then removed the copies:
 * the 172 identical keys (160 rules) now live single-source in
 * quest-shared.css, linked by both quest pages immediately after
 * the quest sheet, and are registered `shared` — the registry is
 * now the lock that keeps a copy from creeping back, in the
 * win-sequence precedent. The 14 declared differences and the
 * quest-only keys stay in the quest sheets.
 *
 * This suite makes the enumeration a test, not a memory:
 *
 *   1. COVERAGE. Every selector key parsed from either quest
 *      sheet or from quest-shared.css must be registered exactly
 *      once in stylesheet-parity-registry.cjs, and every registry
 *      entry must match a real key on the side(s) its kind
 *      claims — an entry matching nothing fails instead of
 *      going stale.
 *   2. SHARED. A key registered `shared` must exist only in
 *      quest-shared.css — never in either quest sheet — and its
 *      block list there must hash to the pinned sharedHash, so
 *      a private copy reappearing, or a change to the shared
 *      blocks without re-declaring, fails.
 *   3. IDENTICAL. A key registered `identical` must have exactly
 *      equal ordered block lists in both sheets. (No key is
 *      registered identical today; the class is exercised by a
 *      synthetic negative control.)
 *   4. DECLARED DIFFERENCES. A key registered
 *      `declared-difference` must still differ, and both sides'
 *      block lists must hash to the pinned addHash / canHash —
 *      any change to either side, including the two sides
 *      becoming identical, fails until the entry is re-declared
 *      in the same change.
 *   5. NEGATIVE CONTROLS prove the guard can fail: one mutated
 *      declaration in the shared sheet is rejected; the registry
 *      minus one real shared entry is rejected; a dummy shared
 *      selector with differing declarations and no registry
 *      entry is rejected; a private copy of a shared key in a
 *      quest sheet is rejected; a one-sided mutation of a
 *      synthetic identical pair is rejected.
 *
 * The parsing model (the registry header documents the same
 * model): comments stripped, whitespace collapsed; comma
 * selector lists split into per-selector keys; @media/@supports
 * blocks recursed into with the context prefixed to the key as
 * '<context> :: <selector>'; @keyframes and other at-rules keyed
 * by prelude with their whole normalized body as one block; a
 * key's value is the ORDERED list of its normalized declaration
 * blocks in the sheet, so a selector that legitimately appears
 * more than once contributes its whole in-sheet cascade.
 * Declaration order inside a block is significant. The same
 * parser reads quest-shared.css for the `shared` keys.
 *
 * The scan is purely static; no CSS, runtime or HTML behaviour
 * is touched by this guard. Run: node stylesheet-parity.test.cjs
 */
'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ENTRIES } = require('./stylesheet-parity-registry.cjs');

const ROOT = __dirname;
let checks = 0;
function ok(cond, msg) { assert.ok(cond, msg); checks++; }

/* --- the parser (single model, shared with the registry) --- */
function stripComments(css) { return css.replace(/\/\*[\s\S]*?\*\//g, ''); }
function normWs(s) { return s.replace(/\s+/g, ' ').trim(); }
function splitTopLevel(s, ch) {
  const out = []; let d = 0, cur = '';
  for (const c of s) {
    if (c === '(' || c === '[') d++;
    if (c === ')' || c === ']') d--;
    if (c === ch && d === 0) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
}
function parseSheet(css) {
  const text = stripComments(css);
  const map = new Map();
  const add = (k, v) => { if (!map.has(k)) map.set(k, []); map.get(k).push(v); };
  (function walk(str, context) {
    let i = 0;
    while (i < str.length) {
      const open = str.indexOf('{', i); if (open === -1) break;
      const prelude = normWs(str.slice(i, open));
      let depth = 1, j = open + 1;
      while (j < str.length && depth > 0) { if (str[j] === '{') depth++; else if (str[j] === '}') depth--; j++; }
      const body = str.slice(open + 1, j - 1); i = j;
      if (!prelude) continue;
      if (/^@(media|supports)\b/.test(prelude)) walk(body, context ? context + ' >> ' + prelude : prelude);
      else if (prelude.startsWith('@')) add((context ? context + ' :: ' : '') + prelude, normWs(body));
      else {
        const decls = normWs(body);
        for (const sel of splitTopLevel(prelude, ',')) {
          const s = normWs(sel);
          if (s) add((context ? context + ' :: ' : '') + s, decls);
        }
      }
    }
  })(text, '');
  return map;
}
const hashBlocks = (blocks) =>
  crypto.createHash('sha256').update(JSON.stringify(blocks)).digest('hex').slice(0, 16);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* --- the core check: returns a list of failure strings --- */
function checkParity(addMap, canMap, sharedMap, entries) {
  const failures = [];
  const bySelector = new Map();
  for (const e of entries) {
    if (bySelector.has(e.selector)) failures.push(`registry: duplicate entry for '${e.selector}'`);
    bySelector.set(e.selector, e);
  }
  for (const e of entries) {
    const inA = addMap.has(e.selector), inC = canMap.has(e.selector), inS = sharedMap.has(e.selector);
    if (e.kind === 'shared') {
      if (inA || inC) failures.push(`registry: '${e.selector}' is shared (single-source in quest-shared.css) but a copy also exists in ${inA ? 'addition' : 'cancellation'}-quest.css — the dedup lock forbids a private copy`);
      if (!inS) { failures.push(`registry: '${e.selector}' is shared but is missing from quest-shared.css`); continue; }
      if (hashBlocks(sharedMap.get(e.selector)) !== e.sharedHash) failures.push(`parity: '${e.selector}' shared blocks changed in quest-shared.css without re-declaring (hash ${hashBlocks(sharedMap.get(e.selector))} != ${e.sharedHash})`);
      continue;
    }
    if (inS) failures.push(`registry: '${e.selector}' is ${e.kind} but also exists in quest-shared.css — a key lives in exactly one place`);
    if (e.kind === 'identical' || e.kind === 'declared-difference') {
      if (!inA || !inC) { failures.push(`registry: '${e.selector}' is ${e.kind} but is missing from ${!inA ? 'addition' : 'cancellation'}-quest.css`); continue; }
      const a = addMap.get(e.selector), c = canMap.get(e.selector);
      if (e.kind === 'identical') {
        if (!eq(a, c)) failures.push(`parity: '${e.selector}' is registered identical but its blocks differ between the sheets`);
      } else {
        if (eq(a, c)) failures.push(`parity: '${e.selector}' is a declared difference but the sheets now agree — re-declare it identical`);
        if (hashBlocks(a) !== e.addHash) failures.push(`parity: '${e.selector}' declared difference changed on the addition side without re-declaring (hash ${hashBlocks(a)} != ${e.addHash})`);
        if (hashBlocks(c) !== e.canHash) failures.push(`parity: '${e.selector}' declared difference changed on the cancellation side without re-declaring (hash ${hashBlocks(c)} != ${e.canHash})`);
      }
    } else if (e.kind === 'addition-only') {
      if (!inA || inC) failures.push(`registry: '${e.selector}' is addition-only but ${!inA ? 'is missing from addition-quest.css' : 'also exists in cancellation-quest.css'}`);
    } else if (e.kind === 'cancellation-only') {
      if (!inC || inA) failures.push(`registry: '${e.selector}' is cancellation-only but ${!inC ? 'is missing from cancellation-quest.css' : 'also exists in addition-quest.css'}`);
    } else {
      failures.push(`registry: '${e.selector}' has unknown kind '${e.kind}'`);
    }
  }
  for (const k of addMap.keys()) if (!bySelector.has(k)) failures.push(`coverage: '${k}' exists in addition-quest.css but is not registered`);
  for (const k of canMap.keys()) if (!bySelector.has(k)) failures.push(`coverage: '${k}' exists in cancellation-quest.css but is not registered`);
  for (const k of sharedMap.keys()) if (!bySelector.has(k)) failures.push(`coverage: '${k}' exists in quest-shared.css but is not registered`);
  return failures;
}

/* --- registry sanity --- */
const KINDS = new Set(['shared', 'identical', 'declared-difference', 'addition-only', 'cancellation-only']);
for (const e of ENTRIES) {
  ok(KINDS.has(e.kind), `registry: '${e.selector}' kind '${e.kind}' is valid`);
  if (e.kind !== 'identical') ok(typeof e.reason === 'string' && e.reason.length > 0, `registry: '${e.selector}' (${e.kind}) carries a reason`);
  if (e.kind === 'declared-difference') ok(/^[0-9a-f]{16}$/.test(e.addHash || '') && /^[0-9a-f]{16}$/.test(e.canHash || ''), `registry: '${e.selector}' carries both hash pins`);
  if (e.kind === 'shared') ok(e.sharedIn === 'quest-shared.css' && /^[0-9a-f]{16}$/.test(e.sharedHash || ''), `registry: '${e.selector}' carries its sharedIn and sharedHash pin`);
}
ok(new Set(ENTRIES.map(e => e.selector)).size === ENTRIES.length, 'registry: no duplicate selectors');

/* --- the real sheets --- */
const addMap = parseSheet(fs.readFileSync(path.join(ROOT, 'addition-quest.css'), 'utf8'));
const canMap = parseSheet(fs.readFileSync(path.join(ROOT, 'cancellation-quest.css'), 'utf8'));
const sharedPath = path.join(ROOT, 'quest-shared.css');
ok(fs.existsSync(sharedPath), 'quest-shared.css exists (the shared keys live there, single-source)');
const sharedMap = parseSheet(fs.existsSync(sharedPath) ? fs.readFileSync(sharedPath, 'utf8') : '');
const failures = checkParity(addMap, canMap, sharedMap, ENTRIES);
ok(failures.length === 0, 'stylesheet parity holds on the real sheets:\n' + failures.join('\n'));

/* --- negative controls (in memory; the sheets on disk never change) --- */
function cloneMap(m) { return new Map([...m].map(([k, v]) => [k, v.slice()])); }
const someShared = ENTRIES.find(e => e.kind === 'shared').selector;

// (a) one mutated declaration in the shared sheet, on a shared key
{
  const S = cloneMap(sharedMap);
  S.get(someShared)[0] = S.get(someShared)[0] + ' x-parity-probe: 1;';
  const f = checkParity(addMap, canMap, S, ENTRIES);
  ok(f.some(x => x.includes(someShared)), `(a) a declaration mutation in quest-shared.css on '${someShared}' is rejected`);
}
// (b) the registry minus one real shared entry
{
  const minus = ENTRIES.filter(e => e.selector !== someShared);
  const f = checkParity(addMap, canMap, sharedMap, minus);
  ok(f.some(x => x.includes(someShared)), `(b) dropping the registry entry for '${someShared}' is rejected`);
}
// (c) a dummy shared selector, differing declarations, no registry entry
{
  const A = cloneMap(addMap), C = cloneMap(canMap);
  A.set('.parity-probe-dummy', ['color: red;']);
  C.set('.parity-probe-dummy', ['color: blue;']);
  const f = checkParity(A, C, sharedMap, ENTRIES);
  ok(f.some(x => x.includes('.parity-probe-dummy')), '(c) an unregistered shared selector is rejected');
}
// (d) a declared difference silently becoming identical
{
  const diff = ENTRIES.find(e => e.kind === 'declared-difference');
  const C = cloneMap(canMap);
  C.set(diff.selector, addMap.get(diff.selector).slice());
  const f = checkParity(addMap, C, sharedMap, ENTRIES);
  ok(f.some(x => x.includes(diff.selector)), `(d) declared difference '${diff.selector}' becoming identical is rejected`);
}
// (e) a private copy of a shared key reappearing in a quest sheet —
// the post-dedup lock: the copy is rejected even if it is
// byte-identical to the shared blocks.
{
  const A = cloneMap(addMap);
  A.set(someShared, sharedMap.get(someShared).slice());
  const f = checkParity(A, canMap, sharedMap, ENTRIES);
  ok(f.some(x => x.includes(someShared)), `(e) a private copy of shared key '${someShared}' in addition-quest.css is rejected`);
}
// (f) the retained `identical` class still bites: a synthetic
// identical pair passes, and a one-sided mutation of it fails.
{
  const probe = [{ selector: '.parity-probe-identical', kind: 'identical' }];
  const A = new Map([['.parity-probe-identical', ['color: red;']]]);
  const C = new Map([['.parity-probe-identical', ['color: red;']]]);
  const S = new Map();
  ok(checkParity(A, C, S, probe).length === 0, '(f) a synthetic identical pair passes');
  C.set('.parity-probe-identical', ['color: blue;']);
  const f = checkParity(A, C, S, probe);
  ok(f.some(x => x.includes('.parity-probe-identical')), '(f) a one-sided mutation of a synthetic identical pair is rejected');
}

const counts = {};
for (const e of ENTRIES) counts[e.kind] = (counts[e.kind] || 0) + 1;
console.log(`stylesheet-parity: ${checks} checks passed — ${ENTRIES.length} keys registered (${counts.shared || 0} shared single-source in quest-shared.css, ${counts.identical || 0} identical, ${counts['declared-difference']} declared differences, ${counts['addition-only']} addition-only, ${counts['cancellation-only']} cancellation-only); in both quests ${(counts.shared || 0) + (counts.identical || 0) + counts['declared-difference']}.`);
