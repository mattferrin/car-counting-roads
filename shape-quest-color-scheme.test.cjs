'use strict';
/* The light-only declaration (2027-01-01), split from
 * shape-quest.test.cjs at its size cap like the hearing suite.
 *
 * The design is a daylight scene in both worlds, and every page
 * declares it: the color-scheme meta in its head — before the
 * first stylesheet, so it governs first paint — and the property
 * on :root in the harmony sheet (the sheet that paints the body
 * background). Without the declaration, a browser's automatic
 * darkening (Android Chrome's "darken websites", Samsung
 * Internet's dark mode, WebView algorithmic darkening) rewrites
 * a light-only page's colours element-by-element on its own
 * heuristics. On device that painted the body background's pale
 * gradient black everywhere outside the harmony radial's cream
 * fade — a smooth curved boundary, white choice cards floating
 * on the black, the holiday flakes still falling over it, the
 * pattern strip's panel darkened into the black at its right
 * end — and in one session it darkened the late-shown ✓ with
 * its seat, so the Check control worked but was nowhere
 * visible. No app element paints that shape: the dark area's
 * boundary is the body background's own radial fade, which is
 * how the culprit was identified. These pins hold the
 * declaration on the Shapes page (the reported arrival), on
 * the shared sheet, and on every user-facing page, so no page
 * can lose it quietly. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

const META = '<meta name="color-scheme" content="only light">';
const html = read('shape-quest.html');
const harmony = read('mathachoo-harmony.css');

ok(html.includes(META) && html.indexOf(META) < html.indexOf('<link rel="stylesheet"'),
  'the shapes page declares only-light in its head, before any stylesheet');
ok(harmony.includes(':root { color-scheme: only light; }'),
  'the harmony sheet declares only-light on :root');

const pages = ['index.html', 'games.html', 'free-play.html', 'addition-quest.html',
  'cancellation-quest.html', 'count-quest.html', 'word-quest.html', 'shape-quest.html',
  'privacy.html', 'install.html', 'quest-celebration-preview.html'];
for (const page of pages) {
  ok(read(page).includes(META), page + ' carries the only-light meta');
}

console.log(`shape-quest-color-scheme.test.cjs: ${checks} checks passed`);
