const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const Board = require('./cancellation-board');
const Engine = require('./cancellation-engine');
const Layout = require('./cancellation-layout');
const Geometry = require('./quest-geometry');

const checkpoints = [[8, 3, [3]], [13, 5, [3, 2]], [23, 13, [10, 3]],
  [30, 10, [10]], [53, 7, [3, 4]], [51, 2, [1, 1]], [100, 1, [1]],
  [100, 99, Engine.solve(100, 99).moves], [100, 100, [100]], [13, 0, []],
  [83, 53, [1, 20, 10, 1, 21]], [200, 132, [1, 100, 30, 1]]];

function solution(a, b, moves) {
  return { a, b, moves, states: [{ left: a, right: b }].concat(moves.map(amount => {
    a -= amount;
    b -= amount;
    return { left: a, right: b };
  })) };
}

for (const theme of ['cars', 'mermaids']) {
  const geometry = Geometry.create(298, theme);
  for (const [a, b, moves] of checkpoints) {
    const fixture = solution(a, b, moves);
    const reserve = Board.history();
    const retained = { left: new Map(), right: new Map() };
    fixture.states.forEach((state, step) => {
      const plan = Layout.plan(fixture, step);
      const removed = Layout.removingIds(fixture, step);
      for (const side of ['left', 'right']) {
        const original = side === 'left' ? a : b;
        const active = Board.activeSlots(plan[side], side);
        assert.equal(active.length, state[side]);
        assert.deepEqual(active.map(p => p.id), plan[side].map(p => p.id));
        assert(active.every(p => p.x >= 0 && p.x < 10 && p.y >= 0));
        assert.equal(new Set(active.map(p => p.x + ',' + p.y)).size, active.length);
        assert.equal(new Set([...retained[side].keys(), ...active.map(p => p.id)]).size, original);
        const rows = Board.rowCount(active);
        const box = Board.activeGeometry(geometry, side, rows);
        const clearance = geometry.rows(0, Math.max(1, Math.ceil(original / 10)) + (b && original ? 1 : 0)).height + 14;
        for (const slot of active) {
          const bounds = box.slot(slot.x, slot.y);
          assert(bounds.top >= 0 && bounds.left >= 0 && bounds.left + bounds.width <= 299);
          const y = side === 'left' ? bounds.top + bounds.height + 4 : geometry.rows(0, rows).height - bounds.top + 4;
          assert([...retained[side].values()].every(pos => {
            const other = Board.historicalSlot(geometry, side, pos);
            const extent = side === 'left' ? -other.top : other.top + other.height;
            return y + extent <= clearance;
          }), 'active and cancelled zones never overlap');
        }
      }
      if (step === moves.length) return;
      const slots = reserve(moves[step]);
      assert.equal(slots.length, removed.left.length);
      assert.equal(slots.length, removed.right.length);
      for (const side of ['left', 'right']) {
        const ledger = retained[side];
        for (const [i, id] of removed[side].entries()) {
          assert(!ledger.has(id), 'an identity cancels only once per side');
          ledger.set(id, slots[i]);
        }
        assert.equal(ledger.size, new Set([...ledger.values()].map(p => p.x + ',' + p.y)).size);
      }
      for (const slot of slots) {
        const upper = Board.historicalSlot(geometry, 'left', slot);
        const lower = Board.historicalSlot(geometry, 'right', slot);
        assert.equal(upper.left, lower.left);
        assert.equal(upper.width, lower.width);
        assert(Math.abs(upper.top + upper.height + lower.top) < .01);
      }
    });
    assert.equal(retained.left.size, b);
    assert.equal(retained.right.size, b);
  }
}
const reserve = Board.history();
const firstOnes = reserve(3);
const ten = reserve(10);
const moreOnes = reserve(2);
assert.deepEqual(ten.map(slot => slot.x), Array.from({ length: 10 }, (_, i) => i));
assert(ten.every(slot => slot.y !== firstOnes[0].y && slot.ten));
assert.deepEqual(moreOnes.map(slot => [slot.x, slot.y]), [[3, firstOnes[0].y], [4, firstOnes[0].y]]);
function pairCross(withArtwork) {
  const dom = new JSDOM('<!doctype html><body><div id="host"></div></body>', {
    url: 'https://example.test/test/cancellation-quest.html',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window;
  if (withArtwork) {
    w.eval(fs.readFileSync('little-treasures-registry.js', 'utf8'));
    w.eval(fs.readFileSync('little-treasures-controls.js', 'utf8'));
  }
  const host = w.document.querySelector('#host');
  Board.ensurePairMarks(host, { x: 1, y: 2 });
  return { w, host, cross: host.querySelector('.pair-cross') };
}
{
  const { w, host, cross } = pairCross(true);
  assert(cross.querySelector('use[href="#lt-controls-cross"]'),
    'pair cross renders the custom cross artwork');
  assert.equal(cross.textContent.trim(), '',
    'pair cross has no text glyph when artwork is available');
  Board.markPairCancelled(host, { x: 1, y: 2 });
  assert.equal(cross.hidden, false, 'cancelled pair cross is revealed');
  w.close();
}
{
  const { w, cross } = pairCross(false);
  assert.equal(cross.textContent, '×',
    'pair cross falls back to the standard cross character');
  assert(!cross.querySelector('svg'),
    'pair cross fallback carries no broken artwork reference');
  w.close();
}
{
  /* Bond span (Matt, 2026-12-29): the line runs through the pair —
   * 6px past each object's centre, symmetric about the pair centre —
   * in both the expanded and the compact (collapsed rest) metrics,
   * so it still shows through the cross after the corridor shrinks. */
  const { w, host } = pairCross(false);
  for (const expanded of [true, false]) {
    const m = Board.corridorMetrics(390, 'cars', 1, expanded);
    Board.layoutCorridor(host, m, expanded);
    const bond = host.querySelector('.pair-bond');
    const top = parseFloat(bond.style.top);
    const height = parseFloat(bond.style.height);
    const near = (a, b) => Math.abs(a - b) < 0.01;
    assert(near(height, m.objH + m.bond + 12),
      'bond spans centre-to-centre plus 6px overshoot at each end');
    assert(near(top + height / 2, 2 * m.pairH + m.pairH / 2),
      'bond stays centred on the pair centre');
    assert(near(top, 2 * m.pairH + 2 + m.objH / 2 - 6),
      'bond starts 6px past the top object centre');
  }
  w.close();
}
console.log('Stacked cancellation board: identity conservation, stable histories, mirrored slots and active/cancelled clearance passed.');
