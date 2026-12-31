const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

/* The /test/ error trap's precision build (2026-12-31): an entry
 * must carry the context that names a culprit even when the
 * browser gives no stack and no source — the query string, the
 * file/line/column when offered, the state breadcrumb, and the
 * named ResizeObserver registry snapshot — and the tapped panel
 * must show all of it, so one screenshot carries the evidence.
 * The real-browser half (a genuine loop, which jsdom cannot
 * produce) is scripts/resize-loop-playtest.cjs. */
const trapSource = fs.readFileSync('scripts/seasonal/error-trap.js', 'utf8');

/* The hard rules stay pinned: nothing transmitted, no console. */
for (const banned of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket',
  'console.']) {
  assert.ok(!trapSource.includes(banned),
    'the trap never reaches for ' + banned);
}

const SHA = 'abcdef1234567890abcdef1234567890abcdef12';
const html = '<!DOCTYPE html><html><head>' +
  '<meta name="release-sha" content="' + SHA + '">' +
  '</head><body data-phase="restoring" data-theme="cars">' +
  '<section class="quantities" data-inverse-stage="1" data-inverse-op="add">' +
  '</section></body></html>';
const { window } = new JSDOM(html, {
  url: 'https://mathachoo.com/test/addition-quest.html?inverse=add',
  runScripts: 'outside-only'
});
window.ResizeObservers = {
  snapshot: () => ({
    lastFired: 'inverse-layout',
    observers: [
      { name: 'inverse-layout', calls: 7, lastSeq: 9,
        targets: ['section.quantities.iv-board'], alive: true },
      { name: 'brand-footer', calls: 2, lastSeq: 3,
        targets: ['body'], alive: true }
    ]
  })
};
window.eval(trapSource);
const doc = window.document;

function fire(event) { window.dispatchEvent(event); }
function log() {
  return JSON.parse(window.localStorage.getItem('mathachoo:/test/:errorTrapLog'));
}

/* The device error itself: browser-generated, no error object. */
fire(new window.ErrorEvent('error', {
  message: 'ResizeObserver loop completed with undelivered notifications.',
  filename: 'https://mathachoo.com/test/inverse-quest.js',
  lineno: 385, colno: 20
}));
let entries = log();
assert.equal(entries.length, 1, 'the error is logged');
const entry = entries[0];
assert.equal(entry.msg,
  'ResizeObserver loop completed with undelivered notifications.');
assert.equal(entry.stack, null, 'a browser-generated message has no stack to give');
assert.equal(entry.file, 'https://mathachoo.com/test/inverse-quest.js',
  'the offered file is recorded');
assert.equal(entry.line, 385, 'the offered line is recorded');
assert.equal(entry.col, 20, 'the offered column is recorded');
assert.equal(entry.search, '?inverse=add',
  'the query string is recorded (the fragment is rewritten by play)');
assert.equal(entry.sha, SHA, 'the build is recorded');
assert.equal(entry.crumb.phase, 'restoring', 'the breadcrumb names the phase');
assert.equal(entry.crumb.stage, '1', 'the breadcrumb names the inverse stage');
assert.equal(entry.crumb.op, 'add', 'the breadcrumb names the operation');
assert.ok(Array.isArray(entry.crumb.view), 'the breadcrumb carries the viewport');
assert.equal(entry.watchers.lastFired, 'inverse-layout',
  'the registry snapshot names the watcher that fired last');
assert.equal(entry.watchers.observers[0].calls, 7,
  'the registry snapshot carries firing counts');

/* The panel shows the whole entry when tapped. */
const badge = doc.querySelector('button[aria-label="Errors captured on this test page"]');
assert.ok(badge, 'the badge appears');
assert.ok(badge.textContent.includes('1 error'), 'the badge counts one error');
badge.click();
const panel = [...doc.querySelectorAll('div')].find((d) =>
  d.style && d.style.position === 'fixed' && d.textContent.includes('watchers'));
assert.ok(panel, 'the panel opens on tap');
const text = panel.textContent;
for (const needle of [
  'ResizeObserver loop completed with undelivered notifications.',
  'addition-quest.html?inverse=add',
  'inverse-quest.js:385:20',
  'build abcdef1234',
  'phase=restoring', 'stage=1', 'op=add',
  'watchers: last fired inverse-layout',
  'inverse-layout ×7', 'brand-footer ×2'
]) {
  assert.ok(text.includes(needle), 'the panel shows ' + JSON.stringify(needle));
}

/* A script error with a real stack keeps it, and the panel lists
 * the earlier error beneath the latest. */
const err = new Error('boom from a script');
fire(new window.ErrorEvent('error', { message: err.message, error: err }));
entries = log();
assert.equal(entries.length, 2, 'the second error is logged');
assert.ok(entries[1].stack && entries[1].stack.includes('boom from a script'),
  'a real stack is still recorded');
assert.ok(panel.textContent.includes('— earlier —') &&
  panel.textContent.includes(
    'ResizeObserver loop completed with undelivered notifications.'),
  'the panel lists the earlier error under the latest');
window.close();

console.log('Error trap passed: entries carry file/line, breadcrumb and watcher names; the panel shows them.');
