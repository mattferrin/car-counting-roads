const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { install } = require('./no-zoom.js');

const root = __dirname;
const pages = ['index.html', 'addition-quest.html', 'cancellation-quest.html', 'cancellation-garage.html'];

// All three no-zoom layers are present on every test game page.
for (const page of pages) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  assert.match(html, /maximum-scale=1/, `${page}: viewport blocks scaling`);
  assert.match(html, /user-scalable=no/, `${page}: viewport blocks user scaling`);
  assert.match(html, /<script src="no-zoom\.js\?v=1"/, `${page}: loads the guard`);
  assert.match(html, /storybook\.css\?v=30/, `${page}: uses the new stylesheet`);
}
const css = fs.readFileSync(path.join(root, 'storybook.css'), 'utf8');
assert.match(css, /html, body \{ touch-action: manipulation; \}/, 'stylesheet drops double-tap zoom');

// The guard installs once, blocks pinch gestures and multi-touch moves,
// and leaves single-finger moves alone.
const seen = [];
const fakeDoc = { addEventListener(type, fn, opts) { seen.push([type, fn, opts]); } };
assert.equal(install(fakeDoc), true);
assert.equal(install(fakeDoc), false, 'second install is a no-op');
assert.deepEqual(seen.map(([type]) => type),
  ['gesturestart', 'gesturechange', 'gestureend', 'touchmove', 'dblclick']);
const byType = Object.fromEntries(seen.map(([type, fn]) => [type, fn]));
let prevented = 0;
const fakeEvent = (touches) => ({ touches, preventDefault() { prevented += 1; } });
byType.touchmove(fakeEvent([{ identifier: 0 }])); // one finger: a game move
assert.equal(prevented, 0);
byType.touchmove(fakeEvent([{ identifier: 0 }, { identifier: 1 }])); // two fingers: a pinch
assert.equal(prevented, 1);
byType.gesturestart(fakeEvent());
byType.dblclick(fakeEvent());
assert.equal(prevented, 3);

// Production carries the same three layers (promoted 2026-12-02), with
// its own mermaid, titles and css/js versions untouched.
const prodRoot = path.join(root, '..');
for (const page of pages) {
  const html = fs.readFileSync(path.join(prodRoot, page), 'utf8');
  assert.match(html, /maximum-scale=1/, `${page}: prod viewport blocks scaling`);
  assert.match(html, /user-scalable=no/, `${page}: prod viewport blocks user scaling`);
  assert.match(html, /<script src="no-zoom\.js\?v=1"/, `${page}: prod loads the guard`);
  assert.match(html, /storybook\.css\?v=30/, `${page}: prod uses the new stylesheet`);
  assert.match(html, /classic-e-mermaid\.png/, `${page}: prod keeps Classic E`);
}
const prodCss = fs.readFileSync(path.join(prodRoot, 'storybook.css'), 'utf8');
assert.match(prodCss, /html, body \{ touch-action: manipulation; \}/, 'prod stylesheet drops double-tap zoom');
assert.equal(prodCss, css, 'prod stylesheet is the same file as test');
const prodGuard = fs.readFileSync(path.join(prodRoot, 'no-zoom.js'), 'utf8');
assert.equal(prodGuard, fs.readFileSync(path.join(root, 'no-zoom.js'), 'utf8'), 'prod guard is the same file as test');
console.log('no-zoom checks passed: 4 test pages + 4 prod pages, 3 layers each.');
