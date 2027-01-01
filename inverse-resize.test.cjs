const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');
const source = readFileSync('inverse-quest.js', 'utf8');

/* ResizeObserver loop guard (device, 2026-12-31): the inverse
 * board's watcher must never answer a board resize by
 * synchronously resizing the board — layout() rewrites the
 * garages' heights inside the very board the watcher observes,
 * and that same-frame pattern is what browsers report as
 * "ResizeObserver loop completed with undelivered notifications"
 * (fired on device at the pair's stage change). Like every other
 * watcher in the game, the callback only coalesces to one
 * animation frame; direct layout() calls stay synchronous. The
 * watcher itself is created through the named ResizeObserver
 * registry as 'inverse-layout'. */
assert.ok(/ResizeObservers\.create\('inverse-layout', scheduleLayout\)/.test(source),
  'the inverse board watcher is created by name with the frame-coalescing scheduler');
assert.ok(!/new ResizeObserver\(layout\)/.test(source) &&
  !/new ResizeObserver\(scheduleLayout\)/.test(source),
  'the inverse board watcher is never constructed raw');
assert.ok(source.includes('if (grid.style.height !== height)'),
  'layout skips a garage height write that would not change the height');

const instances = [];
class StubResizeObserver {
  constructor(cb) { this.cb = cb; instances.push(this); }
  observe(target) { this.target = target; }
  unobserve() {}
  disconnect() { this.disconnected = true; }
}
const frameQueue = [];
let paints = 0;

const { window } = new JSDOM(
  readFileSync('addition-quest.html', 'utf8'), {
    url: 'https://mathachoo.com/test/addition-quest.html?inverse=add',
    runScripts: 'outside-only'
  });
window.QuestGeometry = require('./quest-geometry.js');
window.QuestRange = require('./quest-range.js');
window.CountingPlan = require('./counting-plan.js');
window.CountingPresentation = require('./counting-presentation.js');
window.QuestProfiles = require('./profiles.js');
window.ResizeObserver = StubResizeObserver;
window.requestAnimationFrame = (cb) => frameQueue.push(cb);
window.cancelAnimationFrame = (id) => { frameQueue[id - 1] = null; };
const paint = window.CountingPresentation.paintGarageDecorations;
window.CountingPresentation.paintGarageDecorations = (...args) => {
  paints++;
  return paint(...args);
};
window.eval(readFileSync('resize-observers.js', 'utf8'));
window.eval(readFileSync('quest-celebration.js', 'utf8'));
window.eval(readFileSync('arrow-render.js', 'utf8'));
window.eval(source);

const doc = window.document;
function runFrames() {
  const queued = frameQueue.splice(0, frameQueue.length);
  for (const cb of queued) if (cb) cb();
}
function inverseRecord() {
  return window.ResizeObservers.snapshot().observers
    .find((r) => r.name === 'inverse-layout');
}

(async () => {
  const view = window.InverseQuest.mount(
    {a: 10, b: 3, operation: 'addition', inverse: 1},
    {leftSym: 'car-blue', rightSym: 'car-gold'}, () => true,
    doc.querySelector('#choice-row'));
  runFrames();
  const watcher = instances[instances.length - 1];
  const record = inverseRecord();
  assert.ok(record && record.alive,
    'the registry holds a live inverse-layout watcher');
  assert.ok(record.targets.some((t) => t.includes('quantities')),
    'the inverse watcher observes the board: ' + record.targets.join(', '));
  paints = 0;
  watcher.cb([], watcher); watcher.cb([], watcher); watcher.cb([], watcher);
  assert.equal(inverseRecord().calls, 3,
    'the registry counted the three notifications');
  assert.equal(window.ResizeObservers.snapshot().lastFired, 'inverse-layout',
    'the registry names the inverse watcher as most recently fired');
  assert.equal(paints, 0,
    'a resize notification performs no synchronous layout');
  runFrames();
  assert.equal(paints, 2,
    'a burst of resize notifications coalesces to one layout (one paint per garage)');
  paints = 0;
  watcher.cb([], watcher);
  view.remove();
  assert.equal(watcher.disconnected, true, 'remove disconnects the watcher');
  assert.equal(inverseRecord().alive, false,
    'the registry shows the inverse watcher done after remove');
  runFrames();
  assert.equal(paints, 0, 'remove cancels a pending coalesced layout');
  window.close();
  console.log('Inverse resize passed: the board watcher schedules, never synchronously resizes.');
})().catch(error => { console.error(error); process.exitCode = 1; });
