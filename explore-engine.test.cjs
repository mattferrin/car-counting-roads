'use strict';
/* Explore engine deduplication lock.
 *
 * The pure movement engine of the two legacy Explore controllers
 * (Addition: game.js; Subtraction: cancellation-garage-engine.js)
 * lives single-source in explore-engine.js. Each controller declares
 * only its transfer-kind pair — Addition {aToB:'top', bToA:'bottom'},
 * Subtraction {aToB:'down', bToA:'up'} (top≡down: blue→gold;
 * bottom≡up: gold→blue) — and re-exports the shared functions.
 * This suite fails if the shared file is missing, if either
 * controller re-introduces a private copy of a shared function, if a
 * controller stops declaring/passing its pair, or if either page
 * stops loading the shared engine before its controller. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = (f) => fs.readFileSync(__dirname + '/' + f, 'utf8');

const ExploreEngine = require('./explore-engine.js');
const Addition = require('./game.js');
const Garage = require('./cancellation-garage-engine.js');

/* Declared variants are the only difference between the controllers. */
assert.equal(typeof ExploreEngine.create, 'function', 'shared engine exposes create(transfers)');
assert.throws(() => ExploreEngine.create(), /aToB.*bToA|transfers/, 'create requires the declared transfer pair');
assert.throws(() => ExploreEngine.create({ aToB: 'top' }), /aToB.*bToA|transfers/, 'create requires both transfer kinds');
const gameSrc = read('game.js');
const garageSrc = read('cancellation-garage-engine.js');
assert.ok(gameSrc.includes("ExploreEngine.create({aToB:'top',bToA:'bottom'})"),
  'game.js declares its transfer pair {aToB:top, bToA:bottom} at the engine call site');
assert.ok(garageSrc.includes("ExploreEngine.create({aToB:'down',bToA:'up'})"),
  'cancellation-garage-engine.js declares its transfer pair {aToB:down, bToA:up} at the engine call site');

/* Single source: no private copy of a shared function may reappear
 * in either controller/engine file. The shared definitions live in
 * explore-engine.js only. */
const SHARED = ['capacity', 'normalizeUpper', 'valid', 'canMove', 'move', 'initial'];
for (const [file, src] of [['game.js', gameSrc], ['cancellation-garage-engine.js', garageSrc]]) {
  for (const name of SHARED) {
    assert.ok(!new RegExp(`function ${name}\\s*\\(`).test(src),
      `${file} must not define its own ${name} (single source: explore-engine.js)`);
    assert.ok(!new RegExp(`(?:const|let|var) ${name}\\s*=\\s*(?:\\(|function|\\{)`).test(src),
      `${file} must not define its own ${name} (single source: explore-engine.js)`);
  }
  assert.ok(src.includes('explore-engine'), `${file} loads the shared explore engine`);
}
/* The subtraction controller's initial state also comes from the
 * shared engine, not an inline copy of the construction. */
assert.ok(!read('cancellation-garage.js').includes('{blue:Math.min(10,max),gold:0,max}'),
  'cancellation-garage.js must not inline the shared initial-state construction');

/* Pages load the shared engine before their controller. */
for (const [page, controller] of [['addition-play.html', 'game.js'], ['cancellation-garage.html', 'cancellation-garage-engine.js']]) {
  const html = read(page);
  const sharedAt = html.indexOf('explore-engine.js');
  assert.ok(sharedAt !== -1, `${page} loads explore-engine.js`);
  assert.ok(sharedAt < html.indexOf(controller), `${page} loads explore-engine.js before ${controller}`);
}

/* Exhaustive cross-variant equivalence: both controllers' re-exported
 * surfaces are the shared engine under their declared pair, and the
 * two vocabularies agree move-for-move (top≡down, bottom≡up). */
let checked = 0;
for (let max = 0; max <= 100; max++) {
  assert.deepEqual(Addition.initial(max), { blue: Math.min(10, max), gold: 0, max });
  assert.deepEqual(Garage.initial(max), Addition.initial(max), 'initial construction is shared');
  assert.equal(Garage.capacity(max), Addition.normalizeUpper(max), 'capacity/normalizeUpper are one function');
  for (let blue = 0; blue <= max; blue++) for (let gold = 0; gold <= max; gold++) {
    const s = { blue, gold, max };
    assert.equal(Addition.valid(s), Garage.valid(s));
    for (const n of [1, 10]) {
      for (const [addKind, subKind] of [['entry', 'entry'], ['exit', 'exit'], ['top', 'down'], ['bottom', 'up']]) {
        assert.equal(Addition.canMove(s, addKind, n), Garage.canMove(s, subKind, n),
          `canMove ${addKind}/${subKind} ${n} at ${blue},${gold}/${max}`);
        assert.deepEqual(Addition.move(s, addKind, n), Garage.move(s, subKind, n),
          `move ${addKind}/${subKind} ${n} at ${blue},${gold}/${max}`);
        checked++;
      }
    }
  }
}
for (const bad of [undefined, null, -1, 101, 1.5, NaN, '20']) {
  assert.equal(Addition.normalizeUpper(bad), 20);
  assert.equal(Garage.capacity(bad), 20);
}
console.log(`Explore engine dedup lock passed: ${checked} cross-variant move cases, one shared source, declared transfer pairs only.`);
