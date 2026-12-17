const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = readFileSync(__dirname + '/game.js', 'utf8');
let cases = 0;
// Theme is an entry choice; max/a/b/level URL values never override
// the parent-configured upper bound (the pure model receives it as
// state.max from the controller).
for (const theme of ['cars', 'mermaids']) {
  const context = {
    URLSearchParams,
    location: { search: `?theme=${theme}&max=100&a=100&b=100&level=big` },
    module: { exports: {} }
  };
  vm.runInNewContext(source, context);
  const { initial, move, canMove } = context.module.exports;
  const start = initial(37); assert.equal(start.blue, 10); assert.equal(start.gold, 0); assert.equal(start.max, 37);
  for (let max = 0; max <= 100; max++) {
    for (let blue = 0; blue <= max; blue++) for (let gold = 0; gold <= max; gold++) {
      for (const kind of ['entry','exit','top','bottom']) for (const n of [1,10]) {
        const state = { blue, gold, max };
        const allowed = kind === 'entry' ? blue + n <= max
          : kind === 'top' ? blue >= n && gold + n <= max
          : kind === 'bottom' ? gold >= n && blue + n <= max
          : gold >= n;
        assert.equal(canMove(state, kind, n), allowed);
        const next = move(state, kind, n);
        assert.equal(next.blue, blue + (allowed ? (kind === 'entry' || kind === 'bottom' ? n : kind === 'top' ? -n : 0) : 0));
        assert.equal(next.gold, gold + (allowed ? (kind === 'top' ? n : kind === 'bottom' || kind === 'exit' ? -n : 0) : 0));
        assert(next.blue >= 0 && next.gold >= 0 && next.blue <= max && next.gold <= max);
        cases++;
      }
    }
  }
}
console.log(`${cases} movement cases passed across both themes and every upper bound 0-100; URL max ignored.`);
