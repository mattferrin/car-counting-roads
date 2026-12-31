const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

/* The named ResizeObserver registry (resize-observers.js): the
 * one creation path for every watcher in the game, so the /test/
 * error trap can name the watcher that was firing when a
 * browser-generated error (which carries no stack and no source)
 * occurred. Pins: the wrapper's counting/naming behaviour, the
 * guard that no shipped source constructs a raw ResizeObserver,
 * and the page rule — every page that loads a watcher consumer
 * loads the registry first. */

const registrySource = fs.readFileSync('resize-observers.js', 'utf8');

/* ---- behaviour, in a jsdom window over a stub native observer */
const instances = [];
class StubResizeObserver {
  constructor(cb) { this.cb = cb; this.targets = []; instances.push(this); }
  observe(t) { this.targets.push(t); }
  unobserve(t) { this.targets = this.targets.filter((x) => x !== t); }
  disconnect() { this.disconnected = true; }
  takeRecords() { return []; }
}
const { window } = new JSDOM(
  '<!DOCTYPE html><body><section class="quantities iv-board"></section></body>',
  { url: 'https://mathachoo.com/test/', runScripts: 'outside-only' });
window.ResizeObserver = StubResizeObserver;
window.eval(registrySource);
const api = window.ResizeObservers;
assert.ok(api && typeof api.create === 'function' && typeof api.snapshot === 'function',
  'the registry module installs its api');

const board = window.document.querySelector('.quantities');
let layoutCalls = 0;
let footerCalls = 0;
const layout = api.create('inverse-layout', () => { layoutCalls++; });
const footer = api.create('brand-footer', () => { footerCalls++; });
assert.ok(layout && footer, 'create returns a watcher facade');
layout.observe(board);
footer.observe(window.document.body);
let snap = api.snapshot();
assert.equal(snap.lastFired, null, 'nothing has fired yet');
let rec = Object.fromEntries(snap.observers.map((r) => [r.name, r]));
assert.equal(JSON.stringify(rec['inverse-layout'].targets),
  JSON.stringify(['section.quantities.iv-board']),
  'targets are described in plain terms');
assert.equal(JSON.stringify(rec['brand-footer'].targets),
  JSON.stringify(['body']),
  'the body target reads as body');

instances[0].cb([], instances[0]);
instances[0].cb([], instances[0]);
instances[1].cb([], instances[1]);
assert.equal(layoutCalls, 2, 'the wrapped callback runs');
assert.equal(footerCalls, 1, 'each watcher counts its own firings');
snap = api.snapshot();
assert.equal(snap.lastFired, 'brand-footer',
  'the most recently fired watcher is named');
rec = Object.fromEntries(snap.observers.map((r) => [r.name, r]));
assert.equal(rec['inverse-layout'].calls, 2);
assert.equal(rec['brand-footer'].calls, 1);
assert.ok(rec['inverse-layout'].lastSeq < rec['brand-footer'].lastSeq,
  'firing order is a single sequence across watchers');

layout.disconnect();
snap = api.snapshot();
rec = Object.fromEntries(snap.observers.map((r) => [r.name, r]));
assert.equal(rec['inverse-layout'].alive, false, 'disconnect marks the watcher done');
assert.equal(rec['inverse-layout'].targets.length, 0,
  'disconnect clears its targets');
assert.equal(instances[0].disconnected, true, 'disconnect reaches the real observer');
window.close();

/* Absence degrades to the same null the call sites already guard. */
const bare = new JSDOM('<!DOCTYPE html><body></body>',
  { url: 'https://mathachoo.com/test/', runScripts: 'outside-only' });
bare.window.eval(registrySource);
assert.equal(bare.window.ResizeObservers.create('x', () => {}), null,
  'without ResizeObserver, create returns null');
bare.window.close();

/* ---- the guard: no raw construction in shipped source */
const RAW = /new\s+(?:[A-Za-z_$][\w$]*\.)*ResizeObserver\s*\(/;
const shipped = [];
for (const name of fs.readdirSync('.')) {
  if (name.endsWith('.js') && !name.endsWith('.test.cjs') &&
      name !== 'resize-observers.js') shipped.push(name);
}
for (const name of fs.readdirSync(path.join('scripts', 'seasonal'))) {
  if (name.endsWith('.js')) shipped.push(path.join('scripts', 'seasonal', name));
}
assert.ok(shipped.length > 40, 'the guard scans the shipped tree: ' + shipped.length);
for (const file of shipped) {
  assert.ok(!RAW.test(fs.readFileSync(file, 'utf8')),
    file + ' must create watchers through ResizeObservers.create, never raw');
}
assert.ok(RAW.test('new root.ResizeObserver(cb)'),
  'negative control: the guard pattern catches a raw construction');

/* ---- the page rule: registry loads before every consumer */
const CONSUMERS = ['brand-footer.js', 'inverse-quest.js', 'power-of-ten.js',
  'quantity-annotations.js', 'quest-celebration.js', 'road-transit.js'];
for (const page of fs.readdirSync('.').filter((n) => n.endsWith('.html'))) {
  const html = fs.readFileSync(page, 'utf8');
  const registryAt = html.indexOf('resize-observers.js');
  for (const consumer of CONSUMERS) {
    const at = html.indexOf(consumer);
    if (at === -1) continue;
    assert.ok(registryAt !== -1 && registryAt < at,
      page + ' loads resize-observers.js before ' + consumer);
  }
}

console.log('Resize observers passed: named registry, counting, guard, page order.');
