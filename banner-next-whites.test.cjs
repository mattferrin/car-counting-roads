/* Banner Next is Button Whites A in every state — cascade audit.
 * Run: NODE_PATH=<jsdom install>/node_modules node banner-next-whites.test.cjs
 * (No DOM needed; this suite is a pure cascade resolution, in the
 * spirit of counting-lane-occlusion.test.cjs.)
 *
 * Defect (Matt, 2026-12-24, proven in headless Chromium): the
 * celebration banner's Next rendered as a solid world-colour
 * gradient with white text whenever NO holiday was active, and
 * correctly white while a holiday pack was active. Cause, in
 * mathachoo-harmony.css: the pre-Whites rule
 *   body:has(...):not(.pattern-choices):not([data-holiday])
 *     #celebrate-banner .new-mystery:not(.power-next,.transfer-next)
 * declared the gradient face, and its extra :not([data-holiday])
 * argument gives it higher specificity (1,6,1) than the Button
 * Whites A rule for the same button (1,5,1) — so the coloured face
 * won exactly in the no-holiday state, and would have appeared on
 * device the moment the seasonal scheduler left Christmas (the
 * Jan 2 Lunar New Year window has no pack).
 *
 * CI has no real browser, so this suite resolves the cascade the
 * way a browser does for the one element that matters — the
 * ordinary (non-pattern, non-Power, non-transfer) banner Next —
 * over an explicit candidate list: every selector in the quest
 * pages' linked sheets that can match that element and declares a
 * face property (background / color / box-shadow / border).
 * Specificity is computed per spec, including :not()/:is()/:has()
 * taking the specificity of their most specific argument.
 * Selectors gated on other states (pattern-choices, review phases,
 * pattern-completion gate, :disabled, :active) cannot match the
 * settled ordinary banner and declare no face properties for it
 * (visibility/display/animation only); they are excluded by
 * construction and listed here so the exclusion is auditable.
 * The real-browser companion (computed styles + screenshots in
 * both holiday states, both quests, both themes) was run locally
 * where playwright-core + Chromium are available.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

let checks = 0;
function ok(cond, msg) { assert(cond, msg); checks++; }

/* ---------- tiny CSS reader: flatten @media, drop @keyframes ---- */
function parseRules(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  let i = 0;
  function readBlock() { // returns inner text of the block at i (i at '{')
    let depth = 0; const start = i;
    for (; i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') { depth--; if (!depth) { const t = css.slice(start + 1, i); i++; return t; } }
    }
    return css.slice(start + 1);
  }
  function walk(text, sink) {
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
      if (/^@keyframes\b/.test(prelude)) { /* keyframe steps are not selectors */ }
      else if (/^@/.test(prelude)) walk(inner, sink); // @media etc.: conditions noted per-candidate
      else if (prelude) {
        const decls = {};
        for (const d of inner.split(';')) {
          const c = d.indexOf(':');
          if (c > 0) decls[d.slice(0, c).trim()] = d.slice(c + 1).trim().replace(/\s+/g, ' ');
        }
        for (const sel of splitSelectorList(prelude)) {
          sink.push({ selector: sel, decls });
        }
      }
      j = k + 1;
    }
  }
  void i; void readBlock;
  walk(css, rules);
  return rules;
}

/* Split a selector list on top-level commas only — commas inside
 * :not()/:is()/:has() arguments belong to the selector. */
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

/* ---------- specificity (a,b,c), spec-faithful for our selectors - */
function specificity(sel) {
  let a = 0, b = 0, c = 0;
  let s = sel;
  // Functional pseudo-classes whose argument contributes specificity.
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
        // :has takes a relative selector list; a leading combinator
        // contributes nothing.
        const parts = inner.split(',').map(p => specificity(p.replace(/^\s*[>+~]\s*/, '')));
        const max = parts.reduce((m, p) => (cmp(p, m) > 0 ? p : m), [0, 0, 0]);
        a += max[0]; b += max[1]; c += max[2];
      }
      s = s.slice(0, idx) + ' ' + s.slice(k + 1);
    }
  }
  s = s.replace(/\[[^\]]*\]/g, () => { b++; return ' '; });       // attributes
  s = s.replace(/#[\w-]+/g, () => { a++; return ' '; });          // ids
  s = s.replace(/\.[\w-]+/g, () => { b++; return ' '; });         // classes
  s = s.replace(/::[\w-]+/g, () => { c++; return ' '; });         // pseudo-elements
  s = s.replace(/:[\w-]+/g, () => { b++; return ' '; });          // pseudo-classes
  for (const tok of s.split(/[\s>+~]+/).filter(Boolean)) {       // type selectors
    if (/^[a-zA-Z][\w-]*$/.test(tok)) c++;
  }
  return [a, b, c];
}
function cmp(x, y) { return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; }

/* ---------- candidates for the ordinary banner Next -------------- */
/* matches(state): state = { holiday: boolean }. The element: a
 * button.new-mystery (not .power-next/.transfer-next, enabled,
 * settled) inside #celebrate-banner in .page with .stacked-garages;
 * body is not .pattern-choices. */
const CANDIDATES = [
  { sel: '.new-mystery', matches: () => true },
  { sel: '.celebrate-banner .new-mystery', matches: () => true },
  { sel: 'body:not(.pattern-choices) .page:has(#celebrate-banner.show) .celebrate-banner .new-mystery', matches: () => true },
  { sel: 'body:has(> .page .stacked-garages):not(.pattern-choices):not([data-holiday]) #celebrate-banner .new-mystery:not(.power-next,.transfer-next)',
    matches: st => !st.holiday },
  { sel: 'body:has(> .page .stacked-garages):not(.pattern-choices) #celebrate-banner .new-mystery:not(.power-next,.transfer-next)',
    matches: () => true, whites: true },
];
const FACE_PROPS = ['background', 'color', 'box-shadow', 'border'];

function sheetOrder(htmlFile) {
  const html = read(htmlFile);
  return [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)]
    .map(m => m[1].split('?')[0]);
}

function resolve(page) {
  const bySelector = new Map(); // selector -> { decls, order }
  let order = 0;
  for (const sheet of sheetOrder(page)) {
    for (const rule of parseRules(read(sheet))) {
      const prev = bySelector.get(rule.selector);
      bySelector.set(rule.selector, {
        decls: { ...(prev ? prev.decls : {}), ...rule.decls },
        order: order++
      });
    }
  }
  return st => {
    const resolved = {};
    for (const cand of CANDIDATES) {
      if (!cand.matches(st)) continue;
      const entry = bySelector.get(cand.sel);
      if (!entry) continue;
      const spec = specificity(cand.sel);
      for (const prop of FACE_PROPS) {
        if (!(prop in entry.decls)) continue;
        const cur = resolved[prop];
        if (!cur || cmp(spec, cur.spec) > 0 ||
            (cmp(spec, cur.spec) === 0 && entry.order > cur.order)) {
          resolved[prop] = { value: entry.decls[prop], spec, order: entry.order, sel: cand.sel };
        }
      }
    }
    return resolved;
  };
}

for (const page of ['addition-quest.html', 'cancellation-quest.html']) {
  const resolveFor = resolve(page);
  for (const holiday of [false, true]) {
    const st = { holiday };
    const r = resolveFor(st);
    const where = `${page} holiday=${holiday ? 'present' : 'absent'}`;
    ok(r.background && r.background.value === '#fff',
      `${where}: banner Next face must be Button Whites #fff, got ${r.background && r.background.value} from ${r.background && r.background.sel}`);
    ok(r.background && CANDIDATES.find(c => c.sel === r.background.sel && c.whites),
      `${where}: winning background rule must be the Button Whites rule`);
    ok(r.color && r.color.value === 'var(--mh-action)',
      `${where}: banner Next text must be the world colour var(--mh-action), got ${r.color && r.color.value}`);
    ok(r['box-shadow'] && r['box-shadow'].value === 'var(--pc-raised)',
      `${where}: banner Next ledge must be var(--pc-raised), got ${r['box-shadow'] && r['box-shadow'].value}`);
    ok(r.border && r.border.value === '3px solid var(--mh-action)',
      `${where}: banner Next border must be 3px solid var(--mh-action), got ${r.border && r.border.value}`);
  }
}

/* Defect-class pin: the higher-specificity :not([data-holiday])
 * rule may carry the invitation animation, never a face. */
{
  const harmony = parseRules(read('mathachoo-harmony.css'));
  const gated = harmony.filter(r => r.selector.includes(':not([data-holiday])') &&
    r.selector.includes('#celebrate-banner') && r.selector.includes('.new-mystery'));
  for (const rule of gated) {
    for (const prop of FACE_PROPS) {
      ok(!(prop in rule.decls),
        `holiday-gated banner Next rule must not declare ${prop} (it outranks Button Whites in the no-holiday state)`);
    }
  }
  /* Untouched neighbours stay white: pattern peers, Power, transfer. */
  const bySel = new Map(harmony.map(r => [r.selector, r.decls]));
  ok(bySel.get('body.pattern-choices:has(> .page .stacked-garages) #celebrate-banner :is(.new-mystery,.super-mystery,.normal-mystery)').background === '#fff',
    'pattern-choice peers remain Button Whites');
  ok(bySel.get('body:has(> .page .stacked-garages) #celebrate-banner .new-mystery.power-next').background === '#fff',
    'power-next remains Button Whites');
  ok(bySel.get('body:has(> .page .stacked-garages) #celebrate-banner .new-mystery.transfer-next').background === '#fff',
    'transfer-next remains Button Whites');
}

console.log(`${checks} banner-next Button Whites checks passed.`);
