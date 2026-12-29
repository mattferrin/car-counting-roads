'use strict';
/* "Make a Ten" story layer (Matt, 2026-12-28): the split
 * must read as a split and the fusions as fusions — ONE
 * declared movement per (entity, cue moment), every
 * representation of the entity subscribing to the same
 * movement (car group, equation numeral, split-diagram
 * numbers, circled count number), the story motions
 * composed on top of the shared depth weave, car groups
 * snapshotted once at the piece's start (the stray-dancer
 * fix), destination slots moving with the travelling part,
 * and the flying numerals excluded. The cue data, triggers
 * and dominance are pinned in power-song.test.cjs and
 * power-song-dominance.test.cjs; this suite pins the story
 * layer's wiring (split from power-song.test.cjs at the
 * size cap, the dominance split's precedent). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

function wiringStory() {
  const pot = read('power-of-ten.js');
  const potCss = read('power-of-ten.css');
  const depthCss = read('depth.css');
  ok(depthCss.includes('@keyframes story-split-a') && depthCss.includes('@keyframes story-split-b') &&
     depthCss.includes('@keyframes story-fuse-a') && depthCss.includes('@keyframes story-fuse-b'),
    'the story motions (split apart / fuse together) are declared once in depth.css, the movement home');
  ok(potCss.includes('.song-cue-split-a { animation: depth-weave .9s ease-in-out, story-split-a 1.15s ease-in-out; }') &&
     potCss.includes('.song-cue-fuse-a { animation: depth-weave .9s ease-in-out, story-fuse-a 1.05s ease-in-out; }'),
    'the story classes compose the story swing ON TOP of the shared weave (superposition), never instead of it');
}

function wiringUnison() {
  const pot = read('power-of-ten.js');
  ok(pot.includes('var SONG_CUE_MOVES = {') &&
     pot.includes("split: [['operand', 'song-cue-dance'], ['part', 'song-cue-split-a']]") &&
     pot.includes("part: [['part', 'song-cue-fuse-a'], ['base', 'song-cue-fuse-b'], ['bridge', 'song-cue-fuse-b'], ['ten', 'song-cue-dance']]") &&
     pot.includes("compose: [['rest', 'song-cue-fuse-a'], ['ten', 'song-cue-fuse-b'], ['answer', 'song-cue-dance']]"),
    'ONE declared movement per (entity, cue moment): split moves the components away, joins move them towards, in a single table');
  ok(pot.includes('function ' + 'snapshotCars()') && pot.includes('songDanceCars = snapshotCars();') &&
     (pot.match(/selectedCars\(challenge\.distance, 0\)/g) || []).length === 1,
    'the car groups are snapshotted once when the piece starts (selectedCars is read exactly there, never at cue time) — cue-time re-resolution is what caught the stray dancer');
  ok(pot.includes("list[i].closest('.side')") && pot.includes("side.querySelector('.bignum')") &&
     pot.includes("qa('[data-part=\"0\"]')") && pot.includes("qa('[data-part=\"1\"]')"),
    'every representation subscribes: car groups, equation numerals, ALL split-diagram presentations of each part, and the circled .bignum seated with its group');
  ok(pot.includes('snap.need = A.needEls || [];') && pot.includes('E.part = songCat(E.part, snap.need);') &&
     pot.includes("rest: [['rest', 'song-cue-fuse-a'], ['ten', 'song-cue-fuse-b'], ['answer', 'song-cue-dance']]"),
    'the empty space moves too: the destination slots share the travelling part\'s swing, and at the rest cue the result — the rest\'s destination — shares the moment');
  const danceRegion = pot.slice(pot.indexOf('snapshotCars() {'), pot.indexOf('Park the speak button'));
  ok(!danceRegion.includes("'.power-ten-flight-num'") && !danceRegion.includes('getElementsByClassName'),
    'the flying numerals are never part of the unison — the dance region does not touch them');
}

wiringStory();
wiringUnison();


function wiringPaceAndGreen() {
  const pot = read('power-of-ten.js');
  const potCss = read('power-of-ten.css');
  ok(pot.includes('var PACE = add ? 1 : 1.25;') &&
     pot.includes('converge: Math.round(t.converge * PACE)'),
    'subtraction runs proportionally slower by one declared factor — its waits and the fusion meeting (two sides meeting in the middle) — addition stays 1');
  ok(pot.includes('boxAround(A.finalCars, COLORS.base, false);') &&
     potCss.includes('.power-ten-finalbox { box-shadow: 0 0 0 4px #dceaff'),
    'green is left for the actual 10: the answer boxes and the settled final glow are the base blue, never the ten green');
}
wiringPaceAndGreen();
console.log('power-song-story: ' + checks + ' checks passed — the split reads as a split and the fusions as fusions: story motions declared once in depth.css, composed on the shared weave, one movement per (entity, cue moment) across every representation, snapshot targeting, destination slots, flying numerals excluded');
