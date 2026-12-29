'use strict';
/* Celebration container guard (Matt, 2026-12-29).
 *
 * The celebration banner's CARD — the surface that makes a
 * Solve celebration read as presented inside a card — is owned
 * by the shared celebration component: the one canonical
 * .celebrate-banner rule lives in quest-celebration.css, the
 * sheet every banner-hosting page links, and pages hand the
 * component celebration data only. Until this guard landed, the
 * identical card rule lived as hand-kept copies in
 * addition-quest.css and cancellation-quest.css, and the Word
 * Solve page — which never had a copy — presented its
 * celebration bare on the page background: same banner, same
 * stage, no card. That is the fork this suite exists to make
 * impossible to repeat by accident:
 *
 *   1. OWNER. quest-celebration.css carries exactly one base
 *      .celebrate-banner rule, and it declares the card surface
 *      (background, border, border-radius).
 *   2. NO PAGE CONTAINERS. No other stylesheet may declare a
 *      celebration-container surface property (background,
 *      border family, border-radius, box-shadow, padding) on a
 *      rule whose subject is the banner. Non-surface banner
 *      rules stay legal anywhere they already live — display
 *      and animation in quest-shared.css, a text alignment in
 *      addition-quest.css, a margin in solve-clarity.css: the
 *      container is the surface, not every mention.
 *   3. THEME RE-SKIN ONLY. mathachoo-harmony.css, the shared
 *      theme layer, may re-skin the card's paper and edge
 *      (background / border-color) for any Solve world — and
 *      only that: no geometry (border width or style, radius,
 *      padding, shadow) may ride the theme layer.
 *   4. SHARED MARKUP. Every page hosting the banner hosts
 *      exactly one, as .celebrate-banner inside the shared
 *      [data-quest-banner-home] home, and links
 *      quest-celebration.css — there is no second celebration
 *      container shape for a page to present in.
 *   5. NEGATIVE CONTROLS prove the scanner can fail: a page
 *      sheet growing a banner background is rejected, a theme
 *      rule growing banner padding is rejected, while a
 *      text-align-only banner rule and a cheer rule pass. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
let checks = 0;

const OWNER = 'quest-celebration.css';
const THEME = 'mathachoo-harmony.css';
const SURFACE = new Set([
  'background', 'background-color', 'background-image',
  'border', 'border-width', 'border-style', 'border-color',
  'border-top', 'border-right', 'border-bottom', 'border-left',
  'border-top-width', 'border-right-width',
  'border-bottom-width', 'border-left-width',
  'border-top-style', 'border-right-style',
  'border-bottom-style', 'border-left-style',
  'border-top-color', 'border-right-color',
  'border-bottom-color', 'border-left-color',
  'border-radius', 'border-top-left-radius',
  'border-top-right-radius', 'border-bottom-left-radius',
  'border-bottom-right-radius',
  'box-shadow',
  'padding', 'padding-top', 'padding-right',
  'padding-bottom', 'padding-left',
]);
const RESKIN = new Set([
  'background', 'background-color', 'background-image',
  'border-color', 'border-top-color', 'border-right-color',
  'border-bottom-color', 'border-left-color',
]);

/* --- a small CSS rule walker: comments stripped, @media /
 * @supports / @layer bodies recursed into, @keyframes skipped.
 * Yields { selector, body } for every style rule. --- */
function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}
const OPEN_BRACE = String.fromCharCode(123);
const CLOSE_BRACE = String.fromCharCode(125);
function* walkRules(css) {
  let i = 0;
  const n = css.length;
  while (i < n) {
    const open = css.indexOf(OPEN_BRACE, i);
    if (open === -1) return;
    const prelude = css.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < n && depth > 0) {
      if (css[j] === OPEN_BRACE) depth++;
      else if (css[j] === CLOSE_BRACE) depth--;
      j++;
    }
    const body = css.slice(open + 1, j - 1);
    if (/^@(media|supports|layer)\b/.test(prelude)) {
      yield* walkRules(body);
    } else if (prelude.startsWith('@')) {
      /* @keyframes stops and @font-face bodies are not style
       * rules with selectors; nothing banner-shaped lives there. */
    } else if (prelude) {
      yield { selector: prelude, body };
    }
    i = j;
  }
}
/* Split a selector list on commas that sit at paren depth 0
 * (commas inside :is()/:has() belong to one selector). */
function splitSelectors(list) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of list) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map(s => s.trim()).filter(Boolean);
}
/* The subject of a selector: its last compound, split on
 * combinators at paren depth 0. */
function subjectOf(selector) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (const ch of selector) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (depth === 0 && (ch === ' ' || ch === '>' || ch === '+' || ch === '~')) {
      if (cur) parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts[parts.length - 1] || '';
}
function isBannerSubject(selector) {
  return /\.celebrate-banner(?![\w-])/.test(subjectOf(selector));
}
function declaredProps(body) {
  const props = [];
  for (const decl of body.split(';')) {
    const colon = decl.indexOf(':');
    if (colon === -1) continue;
    const prop = decl.slice(0, colon).trim().toLowerCase();
    if (prop) props.push(prop);
  }
  return props;
}
/* Surface violations in one sheet's source, under one mode:
 * 'page' — no surface property at all on a banner subject;
 * 'theme' — only the re-skin set may appear. */
function surfaceViolations(css, mode) {
  const violations = [];
  for (const rule of walkRules(stripComments(css))) {
    for (const sel of splitSelectors(rule.selector)) {
      if (!isBannerSubject(sel)) continue;
      for (const prop of declaredProps(rule.body)) {
        if (!SURFACE.has(prop)) continue;
        if (mode === 'theme' && RESKIN.has(prop)) continue;
        violations.push(sel + ' { ' + prop + ' }');
      }
    }
  }
  return violations;
}

/* 1. OWNER: exactly one base .celebrate-banner rule in the
 * component's sheet, declaring the card surface. */
{
  const bases = [];
  for (const rule of walkRules(stripComments(read(OWNER)))) {
    for (const sel of splitSelectors(rule.selector)) {
      if (sel === '.celebrate-banner') bases.push(rule);
    }
  }
  assert.equal(bases.length, 1,
    'quest-celebration.css must carry exactly one base .celebrate-banner rule, found ' + bases.length);
  checks++;
  const props = declaredProps(bases[0].body);
  for (const need of ['background', 'border', 'border-radius']) {
    assert(props.includes(need),
      'the shared celebration container must declare ' + need);
    checks++;
  }
  assert(/linear-gradient/.test(bases[0].body),
    'the shared celebration container keeps the incumbent gold gradient');
  checks++;
}

/* 2 + 3. Every other root sheet: page mode, except the theme
 * sheet in theme mode. */
{
  const sheets = fs.readdirSync(root)
    .filter(f => f.endsWith('.css') && f !== OWNER);
  assert(sheets.length > 10, 'expected the root stylesheets to scan');
  checks++;
  for (const sheet of sheets) {
    const mode = sheet === THEME ? 'theme' : 'page';
    const violations = surfaceViolations(read(sheet), mode);
    assert.deepEqual(violations, [],
      sheet + ' declares celebration-container surface outside the shared component: ' +
      violations.join('; '));
    checks++;
  }
}

/* 4. SHARED MARKUP on every banner-hosting page. */
{
  const pages = fs.readdirSync(root).filter(f => f.endsWith('.html'));
  const hosts = [];
  for (const page of pages) {
    const html = read(page);
    const count = (html.match(/id="celebrate-banner"/g) || []).length;
    if (count === 0) continue;
    hosts.push(page);
    assert.equal(count, 1, page + ' hosts more than one celebration banner');
    checks++;
    const tag = html.match(/<div[^>]*id="celebrate-banner"[^>]*>/);
    assert(tag && /class="celebrate-banner"/.test(tag[0]),
      page + ': the banner is the shared .celebrate-banner element');
    checks++;
    const homeAt = html.indexOf('data-quest-banner-home');
    assert(homeAt !== -1 && homeAt < html.indexOf('id="celebrate-banner"'),
      page + ': the banner lives in the shared [data-quest-banner-home] home');
    checks++;
    assert(html.includes('href="quest-celebration.css"'),
      page + ': a banner-hosting page links the shared celebration sheet');
    checks++;
  }
  for (const expected of ['addition-quest.html', 'cancellation-quest.html', 'word-quest.html']) {
    assert(hosts.includes(expected), expected + ' must host the shared banner');
    checks++;
  }
}

/* 5. NEGATIVE CONTROLS. */
{
  assert.equal(
    surfaceViolations('.celebrate-banner { background: red; }', 'page').length, 1,
    'control: a page sheet growing a banner background is rejected');
  checks++;
  assert.equal(
    surfaceViolations('.page .celebrate-banner { border: 1px solid red; }', 'page').length, 1,
    'control: a page-specificity banner border is rejected');
  checks++;
  assert.equal(
    surfaceViolations('.celebrate-banner { padding: 4px; }', 'theme').length, 1,
    'control: a theme rule growing banner geometry is rejected');
  checks++;
  assert.equal(
    surfaceViolations('.celebrate-banner { text-align: left; }', 'page').length, 0,
    'control: a text-align-only banner rule is not a container');
  checks++;
  assert.equal(
    surfaceViolations('.celebrate-banner .cheer { background: red; }', 'page').length, 0,
    'control: the cheer is banner content, not the container');
  checks++;
  assert.equal(
    surfaceViolations('body .celebrate-banner { background: #fff; border-color: #000; }', 'theme').length, 0,
    'control: a theme paper/edge re-skin is sanctioned');
  checks++;
}

console.log('celebration-container: ' + checks + ' checks passed — ' +
  'one shared celebration container in quest-celebration.css; ' +
  'no page sheet declares its surface; the theme layer re-skins paper and edge only');
