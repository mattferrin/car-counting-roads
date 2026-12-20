const assert = require('node:assert/strict');
const Geometry = require('./quest-geometry');
const A = require('./addition-engine');
const C = require('./cancellation-engine');
const AL = require('./addition-layout');
const CL = require('./cancellation-layout');

function near(actual, expected) {
  assert(Math.abs(actual - expected) < 1e-8, `${actual} should equal ${expected}`);
}

for (const theme of ['cars', 'mermaids']) {
  for (const width of [140, 156, 250]) {
    const base = width / 10;
    const rowH = theme === 'mermaids' ? Math.max(20, base * 266 / 460 + 8) : Math.max(22, base * 0.65 + 10);
    const uniform = Geometry.create(width, theme, { five: 0, fifty: 0 });
    const spaced = Geometry.create(width, theme);
    const slots = [];
    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 10; x++) {
        slots.push({ x, y });
        assert.deepEqual(uniform.slot(x, y), { left: x * base, top: y * rowH + 4, width: base, height: rowH - 8 });
        const slot = spaced.slot(x, y);
        const grid = spaced.rows(0, 20);
        assert(slot.left >= 0 && slot.left + slot.width <= grid.width + 1e-8);
        assert(slot.top >= 0 && slot.top + slot.height <= grid.height);
        if (x) near(slot.left - spaced.slot(x - 1, y).left, spaced.objectWidth * (x === 5 ? 1.4 : 1));
        if (y) near(slot.top - spaced.slot(x, y - 1).top, rowH * (y % 5 === 0 ? 1.34 : 1));
      }
    }
    const hundred = spaced.rows(0, 10);
    const lowerFifty = spaced.rows(5, 5);
    near(hundred.height, 10.34 * rowH);
    near(lowerFifty.top, 5.34 * rowH);
    near(lowerFifty.height, 5 * rowH);
    near(spaced.bounds(slots.filter(p => p.y < 10)).height, hundred.height - 8);
    near(spaced.bounds(slots.filter(p => p.y === 5)).width, width);
    near(uniform.rows(0, 20).height, 20 * rowH);
  }
}

// Reserve only the missing room above each ones row. Existing tens stay put.
for (const row of [2, 5]) {
  const base = Geometry.create(126.5, 'mermaids');
  const withLane = Geometry.create(126.5, 'mermaids', { onesLabelRows: [row] });
  assert.deepEqual(withLane.rows(0, row), base.rows(0, row));
  const previous = withLane.slot(0, row - 1);
  const ones = withLane.slot(0, row);
  near(ones.top - previous.top - previous.height, 24);
  near(withLane.row(row + 1) - withLane.row(row), base.row(row + 1) - base.row(row));
}

// Projection leaves actual game positions, ordered IDs, and prepared
// subtraction group tags unchanged.
const addition = A.solve(90, 11);
const subtraction = C.solve(101, 23);
for (const [layout, solution] of [[AL, addition], [CL, subtraction]]) {
  for (let i = 0; i < solution.states.length; i++) {
    const plan = layout.plan(solution, i);
    const saved = structuredClone(plan);
    for (const side of ['left', 'right']) {
      Geometry.create(156, 'cars').bounds(plan[side]);
      Geometry.create(156, 'mermaids').bounds(plan[side]);
    }
    assert.deepEqual(plan, saved);
  }
}
// Transfer framing: minimal scroll that keeps source and
// destination (17 + 7 at 375x667: source pushed to 661..677,
// destination at 366) inside the viewport; no scroll when already
// framed or when the union cannot fit.
{
  const delta = Geometry.frameScrollDelta;
  assert.equal(delta(366, 677, 667, 24), 34);
  assert.equal(delta(-41, 292, 667, 24), -65);
  assert.equal(delta(100, 400, 667, 24), 0);
  assert.equal(delta(24, 643, 667, 24), 0);
  assert.equal(delta(-100, 700, 667, 24), 0);
  assert.equal(delta(0, 100, 0, 24), 0);
}

console.log('Quest geometry: both themes, zero-gap parity, compact fives and fifties, grid and boundary extents, unchanged layout identities, transfer framing.');
