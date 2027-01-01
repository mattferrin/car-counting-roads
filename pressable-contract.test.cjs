'use strict';
/* Pressable-contract guard (Matt, 2026-12-24).
 *
 * Button Whites A is the game's core teaching cue — white face +
 * raised ledge = tap, flat = not pressable — but it lives in ~30
 * hand-written one-off rules in mathachoo-harmony.css plus two
 * hand-enumerated state lists, scattered across 24 stylesheets
 * whose cascade interacts by specificity and document order. The
 * December ledger's presentation cluster (12 bugs) is this
 * mechanism repeating: the blue banner Next of PR #85 (a
 * higher-specificity holiday-gated rule quietly defeating the
 * Whites rule in the no-holiday state), Replay's missing ledge
 * (#73), the flat banner Super (#78), Back's double outline
 * (#16/#17), the overlay card's ledge (#36–#38). Each was fixed
 * per-button, with a per-button test, and the next button broke
 * the same way. banner-next-whites.test.cjs proved the cure for
 * one element: resolve the real cascade and compare. This suite
 * makes the enumeration a test, not a memory, for every
 * pressable:
 *
 *   1. RESOLUTION. For every pressable/surface entry in
 *      pressable-registry.cjs, on every page it appears on, the
 *      cascade is resolved the way a browser resolves it —
 *      specificity per spec (including :not()/:is()/:has()
 *      argument specificity), !important, then document order
 *      across ALL of the page's sheets in real order (inline
 *      <style> blocks included at their document position;
 *      holiday pack sheets appended last when a holiday is
 *      active, exactly as holiday-effects.js injects them) —
 *      and the resolved background / color / border /
 *      box-shadow must equal the registered face, in rest,
 *      disabled and active states, in holiday and no-holiday
 *      states, and under each entry's declared variants.
 *   2. SCAN. Every selector in the scanned sheets that declares
 *      a face property (background / background-color /
 *      box-shadow / border*) and is button-like — its final
 *      compound has type `button`, a registered pressable class,
 *      or a registered pressable id (a final :is(...) compound
 *      counts through its alternatives) — must be claimed by
 *      exactly one registry entry. Every claim must match a
 *      real face-declaring selector. An unregistered pressable
 *      cannot slip a face rule into any sheet.
 *   3. ANCHORS. Every entry's anchors must appear in the HTML/JS
 *      source, so an entry for an element that no longer exists
 *      fails instead of going stale (retired entries anchor to
 *      the CSS text that keeps their rules alive).
 *   4. NEGATIVE CONTROLS prove the guard can fail: a dummy
 *      unregistered pressable rule appended to a real sheet is
 *      rejected; the registry minus one entry is rejected; and
 *      the exact PR #85 mechanism — a higher-specificity
 *      holiday-gated gradient rule for banner Next — reintroduced
 *      in memory makes the resolution fail.
 *
 * The scan is purely static (this file only reads source text);
 * runtime behaviour is untouched. Model limits, stated plainly:
 * ancestor compounds are matched as an ordered subsequence of
 * the entry's declared chain (two classes required on the SAME
 * ancestor are not distinguished from classes on two ancestors);
 * positional pseudo-classes (:first-child and friends) are
 * treated as matching; :hover/:focus states are not resolved
 * (the contract governs rest/disabled/active); @media blocks are
 * flattened like the banner suite does. Device rendering —
 * whether a ledge is perceptible on a real iPad — remains a
 * device verdict, as before.
 *
 * Scanned sheets: every sheet linked by an in-scope page (see
 * pressable-registry.cjs) plus the two holiday pack sheets and
 * the pages' inline <style> blocks. Out of scope: the legacy
 * Play pages and cancellation-garage.css, the unlinked
 * themes.css, and the dev preview page (see the registry
 * header for why).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PAGES, ENTRIES } = require('./pressable-registry.cjs');

const ROOT = __dirname;
let checks = 0;
function ok(cond, msg) { assert.ok(cond, msg); checks++; }

/* ---------- CSS reader (from banner-next-whites, extended) ---- */
function splitSelectorList(prelude) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of prelude) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter(Boolean);
}

function parseRules(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  (function walk(text, sink) {
    let j = 0;
    while (j < text.length) {
      const brace = text.indexOf('{', j);
      if (brace === -1) return;
      const prelude = text.slice(j, brace).trim();
      let depth = 0, k = brace;
      for (; k < text.length; k++) {
        if (text[k] === '{') depth++;
        else if (text[k] === '}') { depth--; if (!depth) break; }
      }
      const inner = text.slice(brace + 1, k);
      if (/^@keyframes\b/.test(prelude)) { /* steps are not selectors */ }
      else if (/^@/.test(prelude)) walk(inner, sink);
      else if (prelude) {
        const decls = {};
        for (const d of inner.split(';')) {
          const c = d.indexOf(':');
          if (c > 0) {
            let v = d.slice(c + 1).trim().replace(/\s+/g, ' ');
            let important = false;
            if (/!important\s*$/.test(v)) { important = true; v = v.replace(/\s*!important\s*$/, ''); }
            decls[d.slice(0, c).trim()] = { value: v, important };
          }
        }
        for (const sel of splitSelectorList(prelude)) {
          sink.push({ selector: sel.replace(/\s+/g, ' ').trim(), decls });
        }
      }
      j = k + 1;
    }
  })(css, rules);
  return rules;
}

/* ---------- specificity (a,b,c), spec-faithful ----------------- */
function specificity(sel) {
  let a = 0, b = 0, c = 0;
  let s = sel;
  for (const fn of [':not(', ':is(', ':has(', ':where(']) {
    let idx;
    while ((idx = s.indexOf(fn)) !== -1) {
      let depth = 0, k = idx + fn.length - 1;
      for (; k < s.length; k++) {
        if (s[k] === '(') depth++;
        else if (s[k] === ')') { depth--; if (!depth) break; }
      }
      const inner = s.slice(idx + fn.length, k);
      if (fn !== ':where(') {
        const parts = splitSelectorList(inner).map(p => specificity(p.replace(/^\s*[>+~]\s*/, '')));
        const max = parts.reduce((m, p) => (cmp(p, m) > 0 ? p : m), [0, 0, 0]);
        a += max[0]; b += max[1]; c += max[2];
      }
      s = s.slice(0, idx) + ' ' + s.slice(k + 1);
    }
  }
  s = s.replace(/\[[^\]]*\]/g, () => { b++; return ' '; });
  s = s.replace(/#[\w-]+/g, () => { a++; return ' '; });
  s = s.replace(/\.[\w-]+/g, () => { b++; return ' '; });
  s = s.replace(/::[\w-]+/g, () => { c++; return ' '; });
  s = s.replace(/:[\w-]+/g, () => { b++; return ' '; });
  for (const tok of s.split(/[\s>+~]+/).filter(Boolean)) {
    if (/^[a-zA-Z][\w-]*$/.test(tok)) c++;
  }
  return [a, b, c];
}
function cmp(x, y) { return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; }

/* ---------- selector model ------------------------------------ */
/* Split a selector into compounds on combinators at paren /
 * bracket depth 0 (attribute values may contain spaces). */
function splitCompounds(sel) {
  const out = [];
  let depth = 0, br = 0, q = null, cur = '';
  for (const ch of sel) {
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === '[') br++;
    else if (ch === ']') br--;
    if (depth === 0 && br === 0 && (ch === ' ' || ch === '>' || ch === '+' || ch === '~')) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/* Parse one compound into a matchable structure. Functional
 * pseudo arguments are kept as raw selector strings. */
function parseCompound(str) {
  const comp = { type: null, id: null, classes: [], attrs: [], pseudos: [],
    nots: [], ises: [], hases: [], pseudoElement: false };
  let s = str.trim();
  // Extract functional pseudos first (arguments may nest once).
  // :has/:is are extracted before :not so a :not() nested inside
  // an :is() argument (e.g. .keypad-key:not(.confirm)) stays with
  // its alternative and is parsed when that alternative matches.
  for (const fn of [':has', ':is', ':where', ':matches', ':not']) {
    let idx;
    while ((idx = s.indexOf(fn + '(')) !== -1) {
      let depth = 0, k = idx + fn.length;
      for (; k < s.length; k++) {
        if (s[k] === '(') depth++;
        else if (s[k] === ')') { depth--; if (!depth) break; }
      }
      const inner = s.slice(idx + fn.length + 1, k);
      const bucket = fn === ':not' ? 'nots' : fn === ':has' ? 'hases' : 'ises';
      comp[bucket].push(...splitSelectorList(inner).map(x => x.replace(/^\s*[>+~]\s*/, '')));
      s = s.slice(0, idx) + ' ' + s.slice(k + 1);
    }
  }
  s = s.replace(/\[([^\]]*)\]/g, (_, body) => {
    const m = body.trim().match(/^([\w-]+)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?$/);
    if (m) comp.attrs.push({ name: m[1], op: m[2] || null, value: m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : (m[5] !== undefined ? m[5] : null)) });
    return ' ';
  });
  s = s.replace(/::([\w-]+)/g, () => { comp.pseudoElement = true; return ' '; });
  s = s.replace(/#([\w-]+)/g, (_, id) => { comp.id = id; return ' '; });
  s = s.replace(/\.([\w-]+)/g, (_, cl) => { comp.classes.push(cl); return ' '; });
  s = s.replace(/:([\w-]+)/g, (_, p) => { comp.pseudos.push(p); return ' '; });
  const t = s.trim();
  if (/^[a-zA-Z][\w-]*$/.test(t)) comp.type = t.toLowerCase();
  return comp;
}

function attrMatches(attrs, want, stateAttrs) {
  const all = { ...attrs, ...stateAttrs };
  const have = all[want.name];
  if (want.op === null) return have !== undefined;
  if (have === undefined) return false;
  const v = String(have), w = want.value || '';
  switch (want.op) {
    case '=': return v === w;
    case '^=': return v.startsWith(w);
    case '$=': return v.endsWith(w);
    case '*=': return v.includes(w);
    case '~=': return v.split(/\s+/).includes(w);
    case '|=': return v === w || v.startsWith(w + '-');
    default: return false;
  }
}

/* An :is()/:not() alternative may itself be a complex selector
 * (harmony's armed/pressed/disabled lists carry
 * `.power-ten-title button`): its last compound must match the
 * element, and any earlier compounds must match an ordered
 * subsequence of the element's ancestors. */
function alternativeMatchesElement(alt, target, interaction) {
  const comps = splitCompounds(alt).map(parseCompound);
  if (!comps.length) return false;
  if (!compoundMatchesElement(comps[comps.length - 1], target, interaction)) return false;
  const slots = target.ancestors || [];
  let si = 0;
  for (let ci = 0; ci < comps.length - 1; ci++) {
    let found = false;
    while (si < slots.length) {
      if (compoundMatchesAncestor(comps[ci], slots[si])) { found = true; si++; break; }
      si++;
    }
    if (!found) return false;
  }
  return true;
}

/* Does a parsed compound match an element-like target?
 * target: { tag, id, classes:Set, attrs, descendantChecked,
 *           descendantDisabled } ; state: { interaction } */
function compoundMatchesElement(comp, target, interaction) {
  if (comp.pseudoElement) return false;
  if (comp.type && comp.type !== '*' && comp.type !== target.tag) return false;
  if (comp.id && comp.id !== target.id) return false;
  for (const cl of comp.classes) if (!target.classes.has(cl)) return false;
  const stateAttrs = interaction === 'disabled' ? { disabled: '' } : {};
  for (const at of comp.attrs) if (!attrMatches(target.attrs || {}, at, stateAttrs)) return false;
  for (const p of comp.pseudos) {
    if (p === 'disabled') { if (interaction !== 'disabled') return false; }
    else if (p === 'enabled') { if (interaction === 'disabled') return false; }
    else if (p === 'active') { if (interaction !== 'active') return false; }
    else if (p === 'hover' || p === 'focus' || p === 'focus-visible' ||
             p === 'focus-within' || p === 'visited' || p === 'link') return false;
    else if (p === 'checked') { if (!target.attrs || target.attrs.checked === undefined) return false; }
    /* positional and other pseudos: treated as matching (model limit) */
  }
  for (const arg of comp.nots) {
    if (alternativeMatchesElement(arg, target, interaction)) return false;
  }
  // :is/:where alternatives were flattened into comp.ises; a
  // compound carrying them matches iff at least one alternative
  // matches (the rest of the compound must also match, handled
  // by the checks above having run on the non-functional parts).
  if (comp.ises.length) {
    const any = comp.ises.some(alt => alternativeMatchesElement(alt, target, interaction));
    if (!any) return false;
  }
  for (const arg of comp.hases) {
    if (arg === 'input:checked') { if (!target.descendantChecked) return false; }
    else if (arg === 'input:disabled') { if (!target.descendantDisabled) return false; }
    else return false; // element-level :has we do not model
  }
  return true;
}

/* Body compound matching against the page + state. */
function compoundMatchesBody(comp, page, state) {
  if (comp.pseudoElement) return false;
  if (comp.type && comp.type !== 'body' && comp.type !== 'html' && comp.type !== '*') return false;
  const bodyClasses = new Set(state.bodyClasses);
  for (const cl of comp.classes) if (!bodyClasses.has(cl)) return false;
  for (const at of comp.attrs) {
    if (at.name === 'data-holiday') {
      const present = state.holiday;
      if (at.op === null && !present) return false;
      if (at.op === '=' && !present) return false;
    } else if (at.name === 'data-theme') {
      if (at.op === null) { /* body always carries a theme in the model */ }
      else if (at.op === '=' && state.theme !== at.value) return false;
    } else if (at.name === 'data-install-state') {
      if (at.op === null && !state.installState) return false;
      if (at.op === '=' && state.installState !== at.value) return false;
    } else return false;
  }
  for (const p of comp.pseudos) {
    if (p === 'root') continue;
    if (p === 'hover' || p === 'focus' || p === 'focus-visible' || p === 'active') return false;
  }
  for (const arg of comp.nots) {
    // :not(.pattern-choices), :not([data-holiday]), :not([data-theme=..])
    const inner = parseCompound(arg);
    if (inner.classes.some(cl => bodyClasses.has(cl))) return false;
    for (const at of inner.attrs) {
      if (at.name === 'data-holiday' && state.holiday) return false;
      if (at.name === 'data-theme' && at.op === '=' && state.theme === at.value) return false;
      if (at.name === 'data-install-state' && at.op === '=' && state.installState === at.value) return false;
    }
    if (inner.type === 'body') return false;
  }
  if (comp.ises.length) {
    const any = comp.ises.some(alt => compoundMatchesBody(parseCompound(alt), page, state));
    if (!any) return false;
  }
  for (const arg of comp.hases) {
    if (!page.features.includes(arg)) return false;
  }
  return true;
}

function compoundMatchesAncestor(comp, slot) {
  if (comp.pseudoElement) return false;
  if (comp.type && comp.type !== '*' && comp.type !== slot.tag) return false;
  if (comp.id && comp.id !== slot.id) return false;
  const classes = new Set(slot.classes || []);
  for (const cl of comp.classes) if (!classes.has(cl)) return false;
  for (const at of comp.attrs) if (!attrMatches(slot.attrs || {}, at, {})) return false;
  for (const arg of comp.nots) {
    if (compoundMatchesAncestor(parseCompound(arg), slot)) return false;
  }
  if (comp.ises.length) {
    if (!comp.ises.some(alt => compoundMatchesAncestor(parseCompound(alt), slot))) return false;
  }
  if (comp.hases.length) return false;
  return true;
}

/* Full selector match for a resolution target in a state. */
function selectorMatches(selector, target, page, state, interaction) {
  return selectorMatchesComps(splitCompounds(selector).map(parseCompound), target, page, state, interaction);
}
function selectorMatchesComps(comps, target, page, state, interaction) {
  if (!comps.length) return false;
  const last = comps[comps.length - 1];
  if (!compoundMatchesElement(last, target, interaction)) return false;
  // Remaining compounds: the first may be body/html; the rest
  // must match an ordered subsequence of the ancestor chain.
  let rest = comps.slice(0, -1);
  const first = rest[0];
  const firstIsBody = first && (first.type === 'body' || first.type === 'html' ||
    first.hases.length > 0 || first.pseudos.includes('root') ||
    first.classes.includes('pattern-choices') ||
    first.attrs.some(a => ['data-holiday', 'data-theme', 'data-install-state'].includes(a.name)));
  if (firstIsBody) {
    if (!compoundMatchesBody(first, page, state)) return false;
    rest = rest.slice(1);
  }
  let si = 0;
  const slots = target.ancestors;
  for (const comp of rest) {
    let found = false;
    while (si < slots.length) {
      if (compoundMatchesAncestor(comp, slots[si])) { found = true; si++; break; }
      si++;
    }
    if (!found) return false;
  }
  return true;
}

/* ---------- value normalisation + face composition ------------- */
function normVal(v) {
  if (v === null || v === undefined) return v;
  let s = String(v).trim().replace(/\s+/g, ' ');
  s = s.replace(/#[0-9a-fA-F]{3,8}\b/g, m => {
    let h = m.toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(h)) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
    return h;
  });
  s = s.replace(/\bwhite\b/gi, '#ffffff');
  // lowercase outside var(...) (CSS keywords are case-insensitive;
  // custom property names are not)
  let out = '', i = 0;
  while (i < s.length) {
    const j = s.indexOf('var(', i);
    if (j === -1) { out += s.slice(i).toLowerCase(); break; }
    out += s.slice(i, j).toLowerCase();
    let depth = 0, k = j;
    for (; k < s.length; k++) {
      if (s[k] === '(') depth++;
      else if (s[k] === ')') { depth--; if (!depth) break; }
    }
    out += s.slice(j, k + 1);
    i = k + 1;
  }
  return out.replace(/,\s+/g, ',');
}

function splitTokens(v) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of v) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (ch === ' ' && depth === 0) { if (cur) out.push(cur); cur = ''; }
    else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
const BORDER_STYLES = new Set(['none', 'hidden', 'solid', 'dashed', 'dotted', 'double', 'groove', 'ridge', 'inset', 'outset']);
function parseBorderShorthand(v) {
  const res = { width: 'medium', style: 'none', color: 'currentcolor' };
  for (const tok of splitTokens(v)) {
    if (BORDER_STYLES.has(tok.toLowerCase())) res.style = tok;
    else if (/^\d*\.?\d+(px|em|rem|pt|%)?$/.test(tok) || ['thin', 'medium', 'thick'].includes(tok.toLowerCase())) res.width = tok;
    else res.color = tok;
  }
  return res;
}

/* Resolve the face for a target on a page in a state.
 * sheets: ordered [{ name, rules }] with parsed rules.
 * Returns { background, color, shadow, borderWidth, borderStyle, borderColor }. */
function resolveFace(sheets, target, page, state, interaction) {
  const winners = {}; // channel -> { value, important, spec, order }
  let order = 0;
  function offer(channel, decl, spec, ord) {
    const cur = winners[channel];
    if (!cur || (decl.important && !cur.important) ||
        (decl.important === cur.important &&
          (cmp(spec, cur.spec) > 0 || (cmp(spec, cur.spec) === 0 && ord > cur.order)))) {
      winners[channel] = { value: decl.value, important: decl.important, spec, order: ord };
    }
  }
  for (const sheet of sheets) {
    for (const rule of sheet.rules) {
      const ord = order++;
      if (!rule._comps) {
        rule._comps = splitCompounds(rule.selector).map(parseCompound);
        rule._spec = specificity(rule.selector);
      }
      if (!selectorMatchesComps(rule._comps, target, page, state, interaction)) continue;
      const spec = rule._spec;
      const d = rule.decls;
      if (d.background) offer('background', d.background, spec, ord);
      if (d['background-color']) offer('background', d['background-color'], spec, ord);
      if (d.color) offer('color', d.color, spec, ord);
      if (d['box-shadow']) offer('shadow', d['box-shadow'], spec, ord);
      if (d.border) {
        const parts = parseBorderShorthand(d.border.value);
        offer('borderWidth', { value: parts.width, important: d.border.important }, spec, ord);
        offer('borderStyle', { value: parts.style, important: d.border.important }, spec, ord);
        offer('borderColor', { value: parts.color, important: d.border.important }, spec, ord);
      }
      if (d['border-width']) offer('borderWidth', d['border-width'], spec, ord);
      if (d['border-style']) offer('borderStyle', d['border-style'], spec, ord);
      if (d['border-color']) offer('borderColor', d['border-color'], spec, ord);
    }
  }
  const get = ch => (winners[ch] ? normVal(winners[ch].value) : null);
  return {
    background: get('background'),
    color: get('color'),
    shadow: get('shadow') || 'none',
    borderWidth: get('borderWidth'),
    borderStyle: get('borderStyle'),
    borderColor: get('borderColor'),
  };
}

/* ---------- page sheet loading --------------------------------- */
// The pack sheets the holiday states resolve with: exactly the
// style sheets the runtime can inject (holiday-effects.js loads
// the active pack's style sheet, which imports holiday-shared.css;
// the assembler names the style file per pack in
// seasonal-packs.json — christmas keeps its legacy
// holiday-effects.css name). The map lock derives this same set
// from the pack manifest and fails on drift in either direction
// (contract-first Step 2 leak fix, 2026-12-31: the lunar-new-year
// sheet was missing here, so no registered face was ever resolved
// against the sheet a lunar-new-year visit actually appends).
const PACK_SHEETS = ['holiday-shared.css', 'holiday-effects.css', 'holiday-new-year.css', 'holiday-lunar-new-year.css'];
function readFile(name) { return fs.readFileSync(path.join(ROOT, name), 'utf8'); }

function pageSheets(page, overrides) {
  const html = readFile(page.html);
  const sheets = [];
  const tokenRe = /<link rel="stylesheet" href="([^"]+)"|<style>([\s\S]*?)<\/style>/g;
  let m, inlineN = 0;
  while ((m = tokenRe.exec(html))) {
    if (m[1]) {
      const name = m[1].split('?')[0];
      const text = overrides && overrides[name] !== undefined ? overrides[name] : readFile(name);
      sheets.push({ name, rules: parseRules(text) });
    } else {
      inlineN++;
      sheets.push({ name: page.html + ' <style ' + inlineN + '>', rules: parseRules(m[2]) });
    }
  }
  return sheets;
}
function packSheet(name, overrides) {
  const text = overrides && overrides[name] !== undefined ? overrides[name] : readFile(name);
  return { name, rules: parseRules(text) };
}

/* All scanned sheets (union), for the claim scan. */
function scannedSheets(overrides) {
  const byName = new Map();
  for (const page of PAGES) {
    for (const sh of pageSheets(page, overrides)) {
      if (!byName.has(sh.name)) byName.set(sh.name, sh);
    }
  }
  for (const name of PACK_SHEETS) {
    if (!byName.has(name)) byName.set(name, packSheet(name, overrides));
  }
  return [...byName.values()];
}

/* ---------- scanner: button-like face selectors ----------------- */
const FACE_PROPS = ['background', 'background-color', 'box-shadow', 'border', 'border-width', 'border-style', 'border-color'];

function vocabOf(entries) {
  const classes = new Set(), ids = new Set();
  for (const e of entries) {
    for (const c of (e.vocab || [])) classes.add(c);
    if (e.element) {
      for (const c of e.element.classes || []) classes.add(c);
      if (e.element.id) ids.add(e.element.id);
    }
    for (const v of e.variants || []) {
      for (const c of v.addClasses || []) classes.add(c);
    }
  }
  return { classes, ids };
}

function finalCompoundInfo(selector) {
  const comps = splitCompounds(selector);
  const last = parseCompound(comps[comps.length - 1]);
  if (last.pseudoElement) return null;
  const classSet = new Set(last.classes);
  const idSet = new Set(last.id ? [last.id] : []);
  let hasButtonType = last.type === 'button';
  // A final :is(...) compound counts through its alternatives.
  for (const alt of last.ises) {
    const a = parseCompound(alt);
    for (const c of a.classes) classSet.add(c);
    if (a.id) idSet.add(a.id);
    if (a.type === 'button') hasButtonType = true;
  }
  return { classSet, idSet, hasButtonType };
}

function scanFaceSelectors(sheets) {
  const all = new Map(); // selector -> [sheet names]
  for (const sh of sheets) {
    for (const rule of sh.rules) {
      if (!FACE_PROPS.some(p => p in rule.decls)) continue;
      if (!all.has(rule.selector)) all.set(rule.selector, []);
      all.get(rule.selector).push(sh.name);
    }
  }
  return all;
}

function coverageErrors(entries, sheets) {
  const errors = [];
  const all = scanFaceSelectors(sheets);
  const vocab = vocabOf(entries);
  // Button-like subset.
  const like = new Map();
  for (const [sel, files] of all) {
    const info = finalCompoundInfo(sel);
    if (!info) continue;
    const isLike = info.hasButtonType ||
      [...info.classSet].some(c => vocab.classes.has(c)) ||
      [...info.idSet].some(i => vocab.ids.has(i));
    if (isLike) like.set(sel, files);
  }
  // Claims.
  const claimCount = new Map();
  for (const e of entries) {
    for (const c of e.claims || []) {
      if (typeof c === 'string') {
        if (!all.has(c)) errors.push(e.id + ': stale claim (no such face selector): ' + JSON.stringify(c));
        claimCount.set(c, (claimCount.get(c) || 0) + 1);
      } else if (c instanceof RegExp) {
        let n = 0;
        for (const sel of all.keys()) if (c.test(sel)) { claimCount.set(sel, (claimCount.get(sel) || 0) + 1); n++; }
        if (!n) errors.push(e.id + ': stale claim pattern (matches nothing): ' + c);
      }
    }
  }
  for (const [sel, files] of like) {
    const n = claimCount.get(sel) || 0;
    if (n === 0) errors.push('unclaimed button-like face selector: ' + JSON.stringify(sel) + ' in ' + [...new Set(files)].join(', '));
    if (n > 1) errors.push('button-like face selector claimed ' + n + ' times: ' + JSON.stringify(sel));
  }
  // Anchors (HTML/JS source; retired entries anchor to CSS text).
  const htmlJs = PAGES.map(p => readFile(p.html)).join('\n') + '\n' +
    fs.readdirSync(ROOT).filter(f => f.endsWith('.js')).map(readFile).join('\n');
  const cssText = [...new Set([...all.values()].flat())].map(n => n).join('\n'); // names only; anchors checked below per kind
  void cssText;
  const allCss = fs.readdirSync(ROOT).filter(f => f.endsWith('.css')).map(readFile).join('\n');
  for (const e of entries) {
    const hay = e.kind === 'retired' ? allCss : htmlJs;
    for (const a of e.anchors || []) {
      if (!hay.includes(a)) errors.push(e.id + ': anchor not found in source: ' + JSON.stringify(a));
    }
  }
  return { errors, likeCount: like.size, allCount: all.size };
}

/* ---------- resolution driver ----------------------------------- */
function mergeExpect(base, over) {
  if (!over) return base;
  const out = { rest: { ...(base.rest || {}) }, disabled: base.disabled ? { ...base.disabled } : null, active: base.active ? { ...base.active } : null };
  for (const st of ['rest', 'disabled', 'active']) {
    if (over[st]) out[st] = { ...(out[st] || {}), ...over[st] };
  }
  return out;
}

function resolutionErrors(entries, overrides) {
  const errors = [];
  const pageById = new Map(PAGES.map(p => [p.id, p]));
  const sheetCache = new Map();
  const sheetsFor = page => {
    if (!sheetCache.has(page.id)) sheetCache.set(page.id, pageSheets(page, overrides));
    return sheetCache.get(page.id);
  };
  let resolutions = 0;
  for (const e of entries) {
    if (e.kind === 'retired') continue;
    const allThemes = e.themes ? ['cars', 'mermaids'] : ['cars'];
    const isPureTheme = v => v.theme && !(v.addClasses || []).length && !v.attrs &&
      !(v.bodyClasses || []).length && !v.descendantChecked && !v.descendantDisabled && !v.ancestors;
    const pureThemeExpect = {};
    for (const v of e.variants || []) if (isPureTheme(v)) pureThemeExpect[v.theme] = v.expect;
    const stateVariants = (e.variants || []).filter(v => !isPureTheme(v));
    const sig = v => JSON.stringify([v.addClasses || [], v.attrs || {}, v.bodyClasses || [], !!v.descendantChecked, !!v.descendantDisabled]);
    const targets = [{ name: 'base', entry: e, expect: e.expect, addClasses: [], attrs: {}, bodyClasses: [], ancestors: e.ancestors || [], themes: allThemes, themeMerge: pureThemeExpect }];
    for (const v of stateVariants) {
      const covered = stateVariants.filter(w => w !== v && sig(w) === sig(v) && w.theme).map(w => w.theme);
      targets.push({
        name: v.name, entry: e, expect: mergeExpect(e.expect, v.expect),
        addClasses: v.addClasses || [], attrs: v.attrs || {}, bodyClasses: v.bodyClasses || [],
        ancestors: v.ancestors || e.ancestors || [],
        descendantChecked: !!v.descendantChecked, descendantDisabled: !!v.descendantDisabled,
        themes: v.theme ? [v.theme] : allThemes.filter(th => !covered.includes(th)),
        themeMerge: {},
      });
    }
    const hasPatternVariant = targets.some(t => (t.bodyClasses || []).includes('pattern-choices'));
    for (const t of targets) {
      const target = {
        tag: e.element.tag, id: e.element.id || null,
        classes: new Set([...(e.element.classes || []), ...t.addClasses]),
        attrs: { ...(e.element.attrs || {}), ...t.attrs },
        ancestors: t.ancestors,
        descendantChecked: !!t.descendantChecked,
        descendantDisabled: !!t.descendantDisabled,
      };
      for (const pageId of e.pages) {
        const page = pageById.get(pageId);
        const base = sheetsFor(page);
        const themes = t.themes;
        const patternCombos = e.pattern ? [false, true] : [false];
        const installCombos = e.installStates ? [null, 'standalone', 'installed', 'accepted'] : [null];
        for (const theme of themes) {
          for (const patternOn of patternCombos) {
            const wantsPattern = t.bodyClasses.includes('pattern-choices');
            if (wantsPattern && !patternOn) continue;
            if (patternOn && !wantsPattern && hasPatternVariant) {
              // In the pattern state this element is asserted
              // through its pattern variant, not its base face.
              continue;
            }
            for (const installState of installCombos) {
              for (const holiday of [false, true]) {
                const packs = holiday ? PACK_SHEETS : [null];
                for (const pack of packs) {
                  const sheets = pack ? [...base, packSheet(pack, overrides)] : base;
                  const state = {
                    holiday, theme, installState,
                    bodyClasses: [...(e.bodyClasses || []), ...t.bodyClasses, ...(patternOn ? ['pattern-choices'] : [])],
                  };
                  for (const interaction of ['rest', 'disabled', 'active']) {
                    const themeExpect = t.themeMerge && t.themeMerge[theme]
                      ? mergeExpect(t.expect, t.themeMerge[theme]) : t.expect;
                    const exp = themeExpect[interaction];
                    if (!exp) continue;
                    resolutions++;
                    const got = resolveFace(sheets, target, page, state, interaction);
                    for (const [prop, wantRaw] of Object.entries(exp)) {
                      const want = normVal(wantRaw);
                      const have = got[prop];
                      if (have !== want) {
                        errors.push(
                          e.id + (t.name !== 'base' ? '/' + t.name : '') + ' on ' + pageId +
                          ' [' + interaction + ', holiday=' + (holiday ? pack : 'no') +
                          ', theme=' + theme + (patternOn ? ', pattern-choices' : '') +
                          (installState ? ', install=' + installState : '') + ']: ' +
                          prop + ' resolved to ' + JSON.stringify(have) +
                          ', registered ' + JSON.stringify(want));
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  return { errors, resolutions };
}

/* ---------- registry sanity -------------------------------------- */
{
  const ids = new Set();
  for (const e of ENTRIES) {
    ok(!ids.has(e.id), 'duplicate registry id: ' + e.id);
    ids.add(e.id);
    ok(['pressable', 'surface', 'retired'].includes(e.kind), e.id + ': invalid kind ' + e.kind);
    if (e.kind !== 'retired') {
      ok(e.pages && e.pages.length > 0, e.id + ': no pages');
      ok(e.expect && e.expect.rest, e.id + ': no rest expectation');
      for (const p of e.pages) ok(PAGES.some(pg => pg.id === p), e.id + ': unknown page ' + p);
    } else {
      ok(!!e.reason, e.id + ': retired entry without a reason');
    }
  }
  console.log('  registry sanity: ' + ENTRIES.length + ' entries (' +
    ENTRIES.filter(e => e.kind === 'pressable').length + ' pressables, ' +
    ENTRIES.filter(e => e.kind === 'surface').length + ' surfaces, ' +
    ENTRIES.filter(e => e.kind === 'retired').length + ' retired); ' +
    ENTRIES.reduce((n, e) => n + (e.variants || []).length, 0) + ' declared variants, ' +
    ENTRIES.filter(e => e.exception || (e.variants || []).some(v => v.exception)).length + ' entries with declared exceptions');
}

/* ---------- the guard on the real tree --------------------------- */
const realSheets = scannedSheets(null);
const cov = coverageErrors(ENTRIES, realSheets);
ok(cov.errors.length === 0, 'pressable coverage failed:\n' + cov.errors.join('\n'));
console.log('  scan: ' + cov.allCount + ' face-declaring selectors, ' + cov.likeCount + ' button-like — all claimed exactly once');

const res = resolutionErrors(ENTRIES, null);
ok(res.errors.length === 0, 'pressable resolution failed:\n' + res.errors.join('\n'));
console.log('  resolution: ' + res.resolutions + ' state resolutions match the registered faces');

/* ---------- negative control (a): dummy unregistered rule -------- */
{
  const text = readFile('mathachoo-harmony.css') +
    '\n.zz-fixture-wrap .keypad-key { background: #123456; }\n' +
    '.zz-fixture-wrap button { background: #123456; }\n';
  const sheets = scannedSheets({ 'mathachoo-harmony.css': text });
  const errs = coverageErrors(ENTRIES, sheets).errors;
  ok(errs.some(x => x.includes('unclaimed button-like') && x.includes('.zz-fixture-wrap .keypad-key')),
    'negative control (a) failed: dummy class rule was NOT rejected. Errors: ' + errs.join(' | '));
  ok(errs.some(x => x.includes('unclaimed button-like') && x.includes('.zz-fixture-wrap button')),
    'negative control (a) failed: dummy type rule was NOT rejected. Errors: ' + errs.join(' | '));
  console.log('  negative control (a): dummy unregistered pressable rules rejected');
}

/* ---------- negative control (b): registry minus one entry ------- */
{
  const minus = ENTRIES.filter(e => e.id !== 'keypad-key');
  const errs = coverageErrors(minus, realSheets).errors;
  ok(errs.some(x => x.includes('keypad-key')),
    'negative control (b) failed: removing keypad-key was NOT detected. Errors: ' + errs.join(' | '));
  console.log('  negative control (b): registry minus keypad-key rejected');
}

/* ---------- negative control (c): the PR #85 mechanism ----------- */
{
  const poisoned = readFile('mathachoo-harmony.css') +
    '\nbody:has(> .page .stacked-garages):not(.pattern-choices):not([data-holiday]) ' +
    '#celebrate-banner .new-mystery:not(.power-next,.transfer-next) ' +
    '{ background: linear-gradient(180deg, #315f88, #264d71); color: #ffffff; }\n';
  const errs = resolutionErrors(ENTRIES, { 'mathachoo-harmony.css': poisoned }).errors;
  ok(errs.some(x => x.includes('banner-next') && x.includes('background')),
    'negative control (c) failed: the #85-style gated gradient was NOT detected. Errors: ' + errs.join(' | '));
  console.log('  negative control (c): reintroduced #85 gated-gradient rule detected by resolution');
}

console.log('Pressable contract passed: ' + checks + ' checks — every registered pressable resolves to its declared face on every page, in holiday and no-holiday states, and the guard provably rejects an unregistered pressable rule, a missing registry entry, and the PR #85 specificity mechanism.');
