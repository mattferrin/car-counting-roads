const assert = require('node:assert/strict');
const { initial, valid, canMove, move, normalizeUpper } = require('./game.js');
/* Exhaustive movement model, every upper bound 0-100. The model is
 * theme-independent (theme only selects controller artwork/names),
 * so this runs once; test-themes.cjs verifies both theme contexts
 * expose the identical model and URLs cannot override the bound. */
let checked = 0;
for (let max = 0; max <= 100; max++) {
  for (let blue = 0; blue <= max; blue++) for (let gold = 0; gold <= max; gold++) {
    const state = { blue, gold, max };
    assert.equal(valid(state), true);
    for (const kind of ['entry','exit','top','bottom']) for (const n of [1,10]) {
      const expected = kind === 'entry' ? blue + n <= max
        : kind === 'top' ? blue >= n && gold + n <= max
        : kind === 'bottom' ? gold >= n && blue + n <= max
        : gold >= n;
      assert.equal(canMove(state, kind, n), expected);
      const after = move(state, kind, n);
      assert(after.blue >= 0 && after.gold >= 0 && after.blue <= max && after.gold <= max);
      const delta = !expected ? 0 : kind === 'entry' ? n : kind === 'exit' ? -n : 0;
      assert.equal(after.blue + after.gold, blue + gold + delta);
      if (expected) {
        assert.equal(after.blue, blue + (kind === 'entry' || kind === 'bottom' ? n : kind === 'top' ? -n : 0));
        assert.equal(after.gold, gold + (kind === 'top' ? n : kind === 'bottom' || kind === 'exit' ? -n : 0));
      } else assert.equal(after, state);
      assert.deepEqual(state, { blue, gold, max });
      checked++;
    }
  }
  assert.deepEqual(initial(max), { blue: Math.min(10, max), gold: 0, max });
}
assert.deepEqual(initial(), { blue: 10, gold: 0, max: 20 });
assert.equal(canMove(initial(20), 'unknown', 1), false);
assert.equal(canMove(initial(20), 'entry', -1), false);
for (const kind of ['entry','exit','top','bottom']) {
  assert.equal(canMove({ blue: 10, gold: 10, max: 20 }, kind, 5), false);
}
/* Normalization and validity boundaries. */
for (const bad of [undefined, null, -1, 101, 1.5, NaN, '20']) {
  assert.equal(normalizeUpper(bad), 20, `normalizeUpper(${bad}) falls back to 20`);
}
for (const good of [0, 1, 20, 100]) assert.equal(normalizeUpper(good), good);
assert.equal(valid(null), false);
assert.equal(valid({ blue: 0, gold: 0, max: 101 }), false);
assert.equal(valid({ blue: -1, gold: 0, max: 20 }), false);
assert.equal(valid({ blue: 21, gold: 0, max: 20 }), false);
assert.equal(valid({ blue: 1.5, gold: 0, max: 20 }), false);
assert.equal(move({ blue: 0, gold: 0, max: 0 }, 'entry', 1).blue, 0);
console.log(`${checked} movement cases passed: every upper bound 0-100, per-operand bounds, all eight tens/ones actions, conservation, immutability, normalization.`);
