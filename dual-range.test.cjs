'use strict';
/* The shared two-ended range slider (dual-range.js): ONE
 * mechanism behind the numbers range (0–100, guided floor) and
 * the Word Quest sounds range (3–5). Pinned here: values are
 * integers and a drag latches point to point (the value changes
 * exactly at the latch, never continuously); the span never
 * inverts (each thumb stops at the other, the numbers slider's
 * clamp semantics); every value is bounded by the global
 * min/max; the upper thumb also respects the owner's
 * upperFloor; sync() renders positions as pure functions of
 * the integer values.
 * Run: NODE_PATH=<jsdom> node dual-range.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const dom = new JSDOM('<!doctype html><body></body>',
  { runScripts: 'dangerously' });
const w = dom.window;
w.eval(fs.readFileSync(path.join(__dirname, 'dual-range.js'), 'utf8'));
const doc = w.document;

function build(opts) {
  doc.body.innerHTML =
    '<div class="range-line"><span class="range-fill"></span>' +
    '<button type="button" class="range-handle" data-h="lower"></button>' +
    '<button type="button" class="range-handle" data-h="upper"></button>' +
    '<output data-o="lower"></output><output data-o="upper"></output></div>';
  const line = doc.querySelector('.range-line');
  line.getBoundingClientRect = () => ({ left: 0, width: 200 });
  const state = { lower: opts.start[0], upper: opts.start[1] };
  const range = w.DualRange.create({
    line,
    fill: doc.querySelector('.range-fill'),
    handles: { lower: doc.querySelector('[data-h="lower"]'),
               upper: doc.querySelector('[data-h="upper"]') },
    outputs: { lower: doc.querySelector('[data-o="lower"]'),
               upper: doc.querySelector('[data-o="upper"]') }
  }, {
    min: opts.min, max: opts.max, pageStep: 10,
    upperFloor: opts.upperFloor || (() => opts.min),
    get: () => state,
    onChange: (which, value) => { state[which] = value; range.sync(state); }
  });
  range.sync(state);
  return { line, state, range,
    lower: doc.querySelector('[data-h="lower"]'),
    upper: doc.querySelector('[data-h="upper"]') };
}

/* ---- the numbers shape: 0–100 with a guided floor of 1 ---- */
{
  const b = build({ min: 0, max: 100, start: [0, 20],
    upperFloor: () => 1 });
  eq(b.range.valueAt(0), 0, 'valueAt: the left end is the min');
  eq(b.range.valueAt(200), 100, 'valueAt: the right end is the max');
  eq(b.range.valueAt(101), 51, 'valueAt: a position rounds to the nearest integer');
  eq(b.range.valueAt(99), 50, 'valueAt: just left of the latch stays at the lower value');
  b.range.apply('upper', 60.4);
  eq(b.state.upper, 60, 'apply: a fractional request lands on the nearest integer');
  b.range.apply('lower', 37.6);
  eq(b.state.lower, 38, 'apply: the lower thumb lands on the nearest integer');
  b.range.apply('lower', 250);
  eq(b.state.lower, 60, 'apply: the lower thumb stops at the upper value');
  b.range.apply('upper', -5);
  eq(b.state.upper, 60, 'apply: the upper thumb stops at the lower value');
  b.state.lower = 0;
  b.range.apply('upper', 0);
  eq(b.state.upper, 1, 'apply: the upper thumb respects the owner\u2019s floor (guided 1)');
  eq(b.lower.style.left, '0%', 'sync: the lower thumb renders at its value');
  eq(b.upper.getAttribute('aria-valuenow'), '1', 'sync: aria follows the value');
  eq(b.upper.getAttribute('aria-valuemin'), '1',
    'sync: the upper thumb\u2019s aria floor is the owner\u2019s upperFloor');
  eq(b.lower.getAttribute('aria-valuemin'), '0',
    'sync: the lower thumb\u2019s aria floor is the global min');
  const key = (h, k) => h.dispatchEvent(new w.KeyboardEvent(
    'keydown', { key: k, bubbles: true }));
  key(b.upper, 'ArrowRight');
  eq(b.state.upper, 2, 'keyboard: an arrow steps by exactly 1');
  key(b.upper, 'PageDown');
  eq(b.state.upper, 1, 'keyboard: PageDown steps by the page step, floored');
  key(b.lower, 'End');
  eq(b.state.lower, 1, 'keyboard: End on the lower thumb stops at the upper value');
}

/* ---- the sounds shape: 3–5, bounded by the global span ---- */
{
  const b = build({ min: 3, max: 5, start: [3, 3] });
  eq(b.range.valueAt(0), 3, 'sounds: the left end is the global min (3)');
  eq(b.range.valueAt(200), 5, 'sounds: the right end is the global max (5)');
  eq(b.range.valueAt(60), 4, 'sounds: the middle latch is 4');
  eq(b.range.valueAt(40), 3, 'sounds: before the latch the value is still 3');
  eq(b.range.valueAt(160), 5, 'sounds: past the last latch the value is 5');
  b.range.apply('upper', 99);
  eq(b.state.upper, 5, 'sounds: no value above the max, however asked');
  b.range.apply('lower', -2);
  eq(b.state.lower, 3, 'sounds: no value below the min, however asked');
  /* A slow pointer sweep latches through the integers in order. */
  const ptr = (type, x) => new w.PointerEvent(type,
    { pointerId: 3, clientX: x, bubbles: true });
  b.upper.dispatchEvent(ptr('pointerdown', 200));
  const seen = [];
  for (let x = 200; x >= 0; x -= 13) {
    b.upper.dispatchEvent(ptr('pointermove', x));
    seen.push(b.state.upper);
  }
  b.upper.dispatchEvent(ptr('pointerup', 0));
  ok(seen.every((v) => v === 3 || v === 4 || v === 5),
    'sounds drag: only integer values, ever');
  deep([...new Set(seen)], [5, 4, 3],
    'sounds drag: the value changes exactly at the latches, in order');
  eq(b.state.lower, 3, 'sounds drag: the other thumb never moved');
}

console.log(`dual-range: ${checks} checks passed`);
