const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const reference = require('./game.js');
const source = readFileSync(__dirname + '/game.js', 'utf8');
const engineSource = readFileSync(__dirname + '/explore-engine.js', 'utf8');
/* Theme is an entry choice; the movement model is theme-independent
 * and is verified exhaustively once in test.cjs. Here both theme
 * contexts must expose that identical model, and max/a/b/level URL
 * values never override the parent-configured upper bound (the pure
 * model receives it as state.max from the controller). */
let cases = 0;
for (const theme of ['cars', 'mermaids']) {
  const context = {
    URLSearchParams,
    location: { search: `?theme=${theme}&max=100&a=100&b=100&level=big` },
    module: { exports: {} }
  };
  vm.runInNewContext(engineSource, context);
  vm.runInNewContext(source, context);
  const { initial, move, canMove, valid, normalizeUpper } = context.module.exports;
  const start = initial(37); assert.equal(start.blue, 10); assert.equal(start.gold, 0); assert.equal(start.max, 37);
  assert.deepEqual({ ...initial() }, { ...reference.initial() }, `${theme}: default initial matches`);
  // Boundary-heavy equivalence sample against the reference model:
  // every bound edge (0, 1, 9, 10, 11, 99, 100) and operand edges.
  for (const max of [0, 1, 2, 9, 10, 11, 20, 37, 50, 99, 100]) {
    const edges = [...new Set([0, 1, 9, 10, 11, max - 1, max].filter(v => v >= 0 && v <= max))];
    for (const blue of edges) for (const gold of edges) {
      const state = { blue, gold, max };
      assert.equal(valid(state), reference.valid(state));
      for (const kind of ['entry','exit','top','bottom','unknown']) for (const n of [1, 5, 10]) {
        assert.equal(canMove(state, kind, n), reference.canMove(state, kind, n),
          `${theme} canMove ${kind}/${n} at ${blue},${gold}/${max}`);
        assert.deepEqual({ ...move(state, kind, n) }, { ...reference.move(state, kind, n) },
          `${theme} move ${kind}/${n} at ${blue},${gold}/${max}`);
        cases++;
      }
    }
    assert.deepEqual({ ...initial(max) }, { ...reference.initial(max) });
    assert.equal(normalizeUpper(max), reference.normalizeUpper(max));
  }
}
console.log(`${cases} theme-equivalence cases passed: both themes expose the identical movement model; URL max ignored.`);
