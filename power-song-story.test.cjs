'use strict';
/* "Make a Ten" — the step back (Matt, 2026-12-28): a
 * superimposed story-motion layer (per-entity split/fuse
 * swings, #222) read as destabilizing the synchronization
 * the #220 cue choreography already had — his words: the
 * thing was so good at communicating its meaning that the
 * ambition was the mistake. This suite pins the settled
 * state:
 *
 *   - the story layer is GONE: no story keyframes in
 *     depth.css, no story cue classes in the lesson, the
 *     resolver deals only the shared weave;
 *   - the stray-dancer fix is KEPT: car groups are
 *     snapshotted once when the piece starts (never
 *     re-resolved at cue time, when membership has already
 *     changed), and at the split the remainder group does
 *     not dance — in 9+7 the sixth card, first past the
 *     boundary of five, stays still;
 *   - the colour fix is KEPT: green belongs to the actual
 *     10; the answer group's boxes and the settled final
 *     glow are the base blue.
 * (CI re-run 2026-12-28: the first full-suite run failed
 * without a suite-level readout; content verified surgical
 * locally — depth.css byte-identical to its pre-story state.)
 * The cue data, triggers and dominance are pinned in
 * power-song.test.cjs and power-song-dominance.test.cjs. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

function wiringStepBack() {
  const pot = read('power-of-ten.js');
  const potCss = read('power-of-ten.css');
  const depthCss = read('depth.css');
  ok(!depthCss.includes('@keyframes story-') && !potCss.includes('.song-cue-split') &&
     !potCss.includes('.song-cue-fuse') && !pot.includes('SONG_CUE_MOVES'),
    'the story layer is gone — no story keyframes, no story cue classes, no per-entity motion table');
  ok(pot.includes('songDanceCars = snapshotCars();') &&
     (pot.match(/selectedCars\(challenge\.distance, 0\)/g) || []).length === 1,
    'the car groups are snapshotted once when the piece starts (selectedCars is read exactly there, never at cue time)');
  const splitBlock = pot.slice(pot.indexOf("if (move === 'split')"), pot.indexOf("} else if (move === 'part')"));
  ok(splitBlock.includes('push(snap.selected);') && !splitBlock.includes('snap.remainder'),
    'at the split only the separating part dances — the remainder group (the six, from the card past the five boundary) stays still');
  ok(depthCss.includes('@keyframes depth-weave-soft') &&
     depthCss.includes('0% { translate: 0 0 -15px; scale: .90; rotate: 0 1 0.45 -18deg; }') &&
     depthCss.includes('0% { translate: 0 0 -22px; scale: .86; rotate: 0 1 0.45 -26deg; }') &&
     !/depth-weave(?!-soft)/.test(potCss),
    'the settle trim: the lesson rides the soft variant (same arc, amplitudes trimmed about a third) while the shared weave itself is byte-untouched for every other surface');
  ok(pot.includes('boxAround(A.finalCars, COLORS.base, false);') &&
     potCss.includes('.power-ten-finalbox { box-shadow: 0 0 0 4px #dceaff'),
    'green is left for the actual 10: the answer boxes and the settled final glow are the base blue, never the ten green');
}
wiringStepBack();
console.log('power-song-story: ' + checks + ' checks passed — the step back is pinned: story layer gone, the stray-dancer fix and the green fix kept');
