'use strict';
/* Explore wave spacing (Matt device verdict, 2026-12-22, on /test/
 * 647a6fd): the voice wave in Explore's number boxes was great but
 * ran clear to the edges of the box with no space around it, unlike
 * Solve's waves. Root cause, measured at 390px in a real browser:
 * the shared strip rule anchors .voice-wave at left:0; right:0, so
 * in Explore's small number boxes — above all the tight
 * count-current pill (padding 0 3px) — the bar group sat within
 * 1.7px of both edges of a "10" pill (strip inset 0px, bars wider
 * than the 30.4px digit ink), and for 1-digit/zero it spanned the
 * box edge to edge, 3px past the ink on each side. Solve's answer
 * pill already carries the spacing language: its wave is inset
 * .12em on both sides, under the digits, clear of the box edges.
 *
 * The fix is one Explore-scoped rule in free-play.css (loaded only
 * by free-play.html): .bignum > .voice-wave gets the same .12em
 * inset on both sides. jsdom has no layout, so this test pins the
 * stylesheet contract; the geometry itself was verified in a real
 * browser before/after (see the work dir's measure output). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const freePlayCss = fs.readFileSync(path.join(__dirname, 'free-play.css'), 'utf8');
/* Solve's wave rules live single-source in quest-shared.css, linked
 * by both quest pages immediately after their quest sheet. */
const questSharedCss = fs.readFileSync(path.join(__dirname, 'quest-shared.css'), 'utf8');
const cancellationCss = questSharedCss;
const additionCss = questSharedCss;

// The Explore-scoped inset rule exists, with Solve's exact inset.
const rule = freePlayCss.match(/\.bignum > \.voice-wave\s*\{([^}]*)\}/);
ok(rule, 'free-play.css carries the Explore wave inset rule');
ok(/left:\s*\.12em/.test(rule[1]), 'Explore wave strip inset .12em from the left box edge');
ok(/right:\s*\.12em/.test(rule[1]), 'Explore wave strip inset .12em from the right box edge');

// It matches the spacing language of Solve's answer pill, verbatim.
for (const [name, css] of [['cancellation', cancellationCss], ['addition', additionCss]]) {
  const pill = css.match(/\.equation \.q\.speaking > \.voice-wave\s*\{([^}]*)\}/);
  ok(pill && /\.12em/.test(pill[1]), name + ': Solve answer-pill wave keeps its .12em inset (reference)');
}

// The shared strip itself is untouched: still full-width anchored in
// quest-shared.css (Solve geometry unchanged), still seven
// centre-anchored bars — only Explore's host boxes gain the inset.
for (const [name, css] of [['cancellation', cancellationCss], ['addition', additionCss]]) {
  const strip = css.match(/\.voice-wave\s*\{([^}]*)\}/);
  ok(strip && /left:\s*0/.test(strip[1]) && /right:\s*0/.test(strip[1]),
    name + ': shared strip rule unchanged (left:0; right:0)');
  ok(css.includes('.voice-wave i:nth-child(7)'), name + ': seven-bar wave unchanged');
}

// The inset rule must not smuggle in any timing/shape/colour change.
ok(!/animation|height|width|background/.test(rule[1]),
  'Explore inset rule changes spacing only (no timing, shape or colour)');

// free-play.css is Explore-only: no quest page loads it, so Solve
// cannot be affected by the rule.
for (const page of ['addition-quest.html', 'cancellation-quest.html']) {
  const html = fs.readFileSync(path.join(__dirname, page), 'utf8');
  ok(!html.includes('free-play.css'), page + ' does not load free-play.css (Solve unaffected)');
}
const freePlayHtml = fs.readFileSync(path.join(__dirname, 'free-play.html'), 'utf8');
ok(freePlayHtml.includes('free-play.css'), 'free-play.html loads free-play.css');

console.log('explore-wave-spacing: ' + checks + ' checks passed');
