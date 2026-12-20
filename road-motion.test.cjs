'use strict';
const assert = require('node:assert/strict');
const RoadMotion = require('./road-motion.js');
const RoadTransit = require('./road-transit.js');

let checks = 0;
function ok(cond, label) { assert.ok(cond, label); checks++; }

/* Down and up use identical reversed geometry through the arch axis. */
const portal = { x: 100, top: 200, bottom: 304, aperture: 32 };
const down = RoadMotion.route({ x: 40, y: 120 }, { x: 160, y: 420 }, 100, [portal], 'down');
const up = RoadMotion.route({ x: 160, y: 420 }, { x: 40, y: 120 }, 100, [portal], 'up');
for (let i = 0; i <= 20; i++) {
  const a = RoadMotion.sample(down, i / 20);
  const b = RoadMotion.sample(up, 1 - i / 20);
  ok(Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9, 'reversed geometry ' + i);
}
/* The arch is crossed exactly on its axis, monotonically. */
let lastY = -Infinity, crossed = false;
for (let i = 0; i <= 200; i++) {
  const p = RoadMotion.sample(down, i / 200);
  ok(p.y >= lastY - 1e-9, 'monotonic down');
  lastY = p.y;
  if (p.y > portal.top && p.y < portal.bottom) {
    ok(Math.abs(p.x - portal.x) < 1e-9, 'on arch axis inside facade');
    crossed = true;
  }
}
ok(crossed, 'route passes through facade band');
assert.deepEqual(RoadMotion.sample(down, 0), { x: 40, y: 120 }); checks++;
assert.deepEqual(RoadMotion.sample(down, 1), { x: 160, y: 420 }); checks++;

/* Multi-portal entry (outside -> top gate -> seam gate -> corridor)
 * stays on one lane axis through both arches. */
const top = { x: 80, top: 0, bottom: 104, aperture: 32 };
const seam = { x: 80, top: 300, bottom: 404, aperture: 32 };
const enter = RoadMotion.route({ x: 80, y: -40 }, { x: 150, y: 470 }, 80, [seam, top], 'down');
for (let i = 0; i <= 200; i++) {
  const p = RoadMotion.sample(enter, i / 200);
  for (const g of [top, seam]) {
    if (p.y > g.top && p.y < g.bottom) ok(Math.abs(p.x - 80) < 1e-9, 'multi-portal axis');
  }
}

/* Fake detours are rejected: portal off axis, portal not between
 * endpoints, wrong-side through(). */
assert.throws(() => RoadMotion.route({ x: 0, y: 0 }, { x: 0, y: 500 }, 100,
  [{ x: 140, top: 200, bottom: 300 }], 'down'), /off lane axis/); checks++;
assert.throws(() => RoadMotion.route({ x: 0, y: 0 }, { x: 0, y: 150 }, 100,
  [portal], 'down'), /not between/); checks++;
assert.throws(() => RoadMotion.through({ x: 0, y: 250 }, { x: 0, y: 420 },
  portal, 'down'), /wrong side/); checks++;
const thru = RoadMotion.through({ x: 40, y: 120 }, { x: 160, y: 420 }, portal, 'down');
ok(Math.abs(RoadMotion.sample(thru, 0.5).x - 100) < 60, 'through samples');

/* No-portal approach (lower cancellation side): direct road travel,
 * no invented tunnel, endpoints exact. */
const approach = RoadMotion.route({ x: 260, y: 600 }, { x: 120, y: 470 }, 260, [], 'up');
assert.deepEqual(RoadMotion.sample(approach, 1), { x: 120, y: 470 }); checks++;
for (let i = 0; i <= 50; i++) {
  const p = RoadMotion.sample(approach, i / 50);
  ok(p.x >= 120 - 1e-9 && p.x <= 260 + 1e-9, 'approach never detours sideways');
  ok(p.y <= 600 + 1e-9 && p.y >= 470 - 1e-9, 'approach monotonic band');
}

/* Identity reconciliation distinguishes enter/exit/travel/reflow. */
const before = [
  { id: 1, zone: 'left', point: { x: 10, y: 10 } },
  { id: 2, zone: 'left', point: { x: 20, y: 10 } },
  { id: 3, zone: 'corridor', point: { x: 30, y: 90 } },
  { id: 4, zone: 'right', point: { x: 40, y: 190 } }
];
const after = [
  { id: 1, zone: 'left', point: { x: 12, y: 10 } },
  { id: 3, zone: 'right', point: { x: 30, y: 190 } },
  { id: 4, zone: 'right', point: { x: 40, y: 190 } },
  { id: 5, zone: 'corridor', point: { x: 50, y: 90 } }
];
const changes = RoadMotion.reconcile(before, after);
const byId = new Map(changes.map(c => [c.id, c.kind]));
assert.equal(byId.get(1), 'reflow'); checks++;
assert.equal(byId.get(2), 'exit'); checks++;
assert.equal(byId.get(3), 'travel'); checks++;
assert.equal(byId.get(5), 'enter'); checks++;
ok(!byId.has(4), 'unchanged identity produces no change');
assert.throws(() => RoadMotion.reconcile(
  [{ id: 1, zone: 'left', point: { x: 0, y: 0 } },
   { id: 1, zone: 'left', point: { x: 1, y: 1 } }], []), /duplicate/); checks++;

/* Convoy scheduling: 1..100 all finish inside the budget, bounded
 * stagger, reduced motion is immediate. */
for (const count of [1, 5, 10, 50, 100]) {
  const plan = RoadMotion.schedule(count, 800);
  assert.equal(plan.length, count); checks++;
  for (const item of plan) {
    ok(item.delay >= 0 && item.delay <= 280, 'bounded stagger');
    ok(item.delay + item.duration <= 800 + 1e-9, 'finishes inside budget');
    ok(item.duration > 400, 'no serial queue');
  }
}
for (const item of RoadMotion.schedule(10, 800, { reduced: true })) {
  assert.deepEqual(item, { delay: 0, duration: 0 }); checks++;
}
assert.deepEqual(RoadMotion.schedule(0, 800), []); checks++;
assert.throws(() => RoadMotion.schedule(-1, 800), /Invalid schedule/); checks++;

/* Zero-length and invalid routes are safe. */
const still = RoadMotion.polyline([{ x: 5, y: 5 }, { x: 5, y: 5 }]);
assert.deepEqual(RoadMotion.sample(still, 0.5), { x: 5, y: 5 }); checks++;
assert.throws(() => RoadMotion.polyline([{ x: 0, y: 0 }]), /Invalid route/); checks++;
assert.throws(() => RoadMotion.sample(down, NaN), /Invalid progress/); checks++;

/* Aperture scaling: full size outside the facade, fitted inside a
 * narrow arch, never distorted, restored after. */
ok(RoadTransit.scaleAt({ x: 100, y: 100 }, 40, [portal]) === 1, 'full size before gate');
const inside = RoadTransit.scaleAt({ x: 100, y: 252 }, 40, [portal]);
ok(Math.abs(inside - 30 / 40) < 1e-9, 'fitted to clear aperture inside');
ok(RoadTransit.scaleAt({ x: 100, y: 420 }, 40, [portal]) === 1, 'full size after gate');
ok(RoadTransit.scaleAt({ x: 100, y: 252 }, 28, [portal]) === 1, 'no scale when it fits');

/* Departure clear point: through the arch, not at beat onset and
 * not only on arrival. Portal band y 200..304 on the down route
 * (120 -> 420); clear fraction is where the centre passes 304. */
{
  const cf = RoadTransit.clearFraction(down, [portal], 'down');
  ok(cf > 0.4 && cf < 0.95, 'down clear point is through the arch');
  ok(RoadMotion.sample(down, cf).y >= portal.bottom - 1,
     'clear point is beyond the arch far edge');
  ok(RoadMotion.sample(down, Math.max(0, cf - 0.08)).y < portal.bottom,
     'place still held just before clear');
  const cfUp = RoadTransit.clearFraction(up, [portal], 'up');
  ok(cfUp > 0.4 && cfUp < 0.95, 'up clear point is through the arch');
  ok(RoadTransit.clearFraction(down, [], 'down') === 0.5,
     'no-arch approach clears halfway');
  /* Slowed convoy: stagger scales with the budget, still bounded. */
  const slow = RoadMotion.schedule(100, 1425);
  ok(slow.every(i => i.delay <= 420 && i.delay + i.duration <= 1425 + 1e-9),
     '100 convoy inside slowed budget, bounded stagger');
  ok(slow[99].duration > 900, 'slowed convoy is not a serial queue');
}

console.log('road-motion.test.cjs: ' + checks + ' checks passed');
