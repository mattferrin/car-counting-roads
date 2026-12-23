'use strict';
/* Shared road-motion integration contract: one renderer for Explore
 * and both Solve quests, facade above travelers and below counting
 * lanes/controls, scenery independent of control visibility, hidden
 * units never leak through scenery, old transport paths retired. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const sceneCss = read('road-scene.css');
const presentationCss = read('counting-presentation.css');
const freeCss = read('free-play.css');

function zOf(css, selector) {
  const m = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
    '\\s*\\{([^}]*)\\}').exec(css);
  assert.ok(m, selector + ' rule exists');
  const z = /z-index:\s*(-?\d+)/.exec(m[1]);
  return z ? Number(z[1]) : null;
}
assert.equal(zOf(sceneCss, '.road-facade-layer'), 61); checks++;
assert.equal(zOf(sceneCss, '.road-transit-layer'), 60); checks++;
assert.equal(zOf(presentationCss, '.count-lane'), 65); checks++;
ok(zOf(sceneCss, '.road-facade-layer') < zOf(presentationCss, '.count-lane'),
   'facade below counting lane');
ok(/\.road-facade-layer \{[^}]*pointer-events:none/.test(sceneCss),
   'facade never intercepts taps');
ok(/body\.super-hidden \.road-facade-layer/.test(sceneCss) &&
   /body\.super-hidden \.road-seam/.test(sceneCss),
   'Super-hidden suppresses road scenery');
ok(/\.pair-cross\.road-pending/.test(sceneCss),
   'pair cross waits for its cars');
/* Gate art lives once, in the shared sheet, with the masked arch. */
ok(sceneCss.includes('--gate-top-art:') && sceneCss.includes('--gate-mid-art:') &&
   sceneCss.includes('--gate-bottom-art:'), 'shared gate art variables');
ok(!freeCss.includes('--gate-top-art:'), 'gate art not duplicated in free-play.css');
ok(!/\.road-control \{[^}]*background-image:var\(--gate/.test(freeCss),
   'facade is not the control background');
ok(freeCss.includes('.play-network .road-control .play-wheel') &&
   /z-index:62/.test(freeCss), 'Explore controls above facade');
/* Transfer-row stacking trap (device bug 2026-12-20, 100+0): the
 * middle .play-road carried z-index:4 from before facade separation.
 * That traps its wheel/arrow (z 62) in a z-4 stacking context, so
 * the facade layer (z 61) paints gate art over enabled transfer
 * controls. The shared-motion release must free that row, and the
 * release must come after the z-4 rule it overrides. */
ok(freeCss.includes('.play-network .play-seam .play-road { z-index:auto; }') &&
   freeCss.indexOf('.play-network .play-seam .play-road { z-index:auto; }') >
     freeCss.indexOf('.play-network .play-seam .play-road { position:relative; inset:auto; z-index:4;'),
   'middle transfer row releases z-4 trap so controls paint above facade');

/* Every surface loads the shared scene + renderer before its
 * controller, and Solve seams carry both gate slots. */
for (const [page, controller] of [
  ['free-play.html', 'free-play-controller.js'],
  ['addition-quest.html', 'addition-quest.js'],
  ['cancellation-quest.html', 'cancellation-quest.js']
]) {
  const html = read(page);
  ok(html.includes('road-scene.css'), page + ' loads road-scene.css');
  ok(html.indexOf('road-motion.js') > -1 &&
     html.indexOf('road-motion.js') < html.indexOf(controller),
     page + ' loads road-motion before controller');
  ok(html.indexOf('road-transit.js') > -1 &&
     html.indexOf('road-transit.js') < html.indexOf(controller),
     page + ' loads road-transit before controller');
}
for (const page of ['addition-quest.html', 'cancellation-quest.html']) {
  const html = read(page);
  ok(html.includes('data-road-gate="down"') && html.includes('data-road-gate="up"'),
     page + ' seam has down/up gates');
  ok(/class="road-seam" aria-hidden="true"/.test(html),
     page + ' seam scenery is decorative');
}
ok(read('cancellation-quest.html').includes('road-corridor-lanes'),
   'corridor road continuation present');

/* Old physical transport paths are retired for visible moves. */
const addition = read('addition-quest.js');
const cancellation = read('cancellation-quest.js');
const board = read('free-play-board.js');
ok(!addition.includes('flyDirect'), 'addition arc flight retired');
ok(addition.includes('RoadTransit.animateUnits'), 'addition uses shared renderer');
ok(cancellation.includes('RoadTransit.animateUnits'),
   'cancellation uses shared renderer');
ok(board.includes('RoadTransit.animateUnits') &&
   board.includes('RoadMotion.reconcile'),
   'Explore reconciles identities into shared renderer');
ok(!board.includes('duration:260,easing') || board.includes('reflow'),
   'Explore FLIP only for same-zone reflow');
/* Lower cancellation approach: no portal, truthful road only. */
ok(/portals: side === 'left' && portal \? \[portal\] : \[\]/.test(cancellation),
   'only upper cancellation units cross the arch');
ok(/direction = side === 'left' \? 'down' : 'up'/.test(cancellation),
   'cancellation directions by physical side');
ok(/srcSide === 'left' \? 'down' : 'up'/.test(addition),
   'addition direction by actual transfer side');
/* Explore route table: down column left, up column right. */
ok(board.includes("gates.push(direction==='down'?'enterLeft':'leaveLeft')") &&
   board.includes("gates.push(direction==='down'?'down':'up')") &&
   board.includes("gates.push(direction==='down'?'leaveRight':'enterRight')"),
   'Explore six routes by direction column');
/* No wheel hint was added with the road work. */
ok(!/finger|wheel-hint/i.test(board + read('free-play-controller.js')),
   'no deferred wheel hint');

console.log('road-scene.test.cjs: ' + checks + ' checks passed');

/* Full-height extension contract (Matt 2026-12-20). */
{
  const scene = read('road-scene.css');
  const transit = read('road-transit.js');
  const board = read('free-play-board.js');
  ok(scene.includes('.road-extension-layer') && scene.includes('z-index:-1') &&
     scene.includes('pointer-events:none'),
     'extension lanes behind everything, noninteractive');
  ok(transit.includes("querySelector('.holiday-garland')") &&
     transit.includes('scrollHeight'),
     'extension stops below garland and reaches page bottom');
  ok(board.includes('pageTop') && board.includes('pageBottom'),
     'enter/leave travel to the page edges, not the arch');
  ok(scene.includes('.brand-footer { position:fixed; z-index:63; }'),
     'bottom travellers pass behind footer logo, fixed anchor kept');
  /* Extension must never add scroll height (device bug 2026-12-20:
   * roads ran thousands of px past the footer, worse as vehicles
   * were added): height is measured with the extension hidden, so
   * its own lanes cannot feed back into scrollHeight through the
   * body ResizeObserver, and the layer clips to that height. */
  ok(transit.includes("extension.style.display = 'none';") &&
     transit.includes('doc.body.getBoundingClientRect().bottom + scrollY') &&
     transit.includes('extension.style.height = height +'),
     'extension height measured from in-flow body box without itself');
  ok(/\.road-extension-layer \{[^}]*overflow:hidden/.test(scene),
     'extension layer clips lanes to content height');
  console.log('road extension contract passed');
}

/* Departure-place + slowed-travel contract (Matt playtest
 * 2026-12-20): leaving as obvious as entering; travel 1.5x slower. */
{
  const board = read('free-play-board.js');
  const transit = read('road-transit.js');
  const scene = read('road-scene.css');
  ok(scene.includes('.road-departure-mark') &&
     /\.road-departure-mark \{[^}]*border:3px dashed/.test(scene) &&
     /\.road-departure-mark \{[^}]*pointer-events:none/.test(scene),
     'departure place is an empty dashed noninteractive outline');
  ok(board.includes('road-departure-mark') &&
     board.includes('collapseZone') && board.includes('releaseHeight') &&
     board.includes('onClear:unit=>unit.job.clear()'),
     'Explore marks departure place and collapses after arch-clear');
  ok(board.includes('entry.held.push') &&
     board.includes('beforeHeights'),
     'survivors and garage height held until departure clears');
  ok(transit.includes('clearFraction') && transit.includes('onClear'),
     'shared renderer reports the perceptible-left point');
  ok(read('addition-quest.js').includes('origin-ring') &&
     read('cancellation-quest.js').includes('origin-ring') &&
     read('addition-quest.css').includes('.dest-ring.origin-ring') &&
     read('cancellation-quest.css').includes('.dest-ring.origin-ring'),
     'Solve vacated places marked in destination-ring language');
  /* Slowed durations, every surface (before -> after, 1.5x). */
  ok(board.includes('1425') && board.includes('1200') && board.includes('975'),
     'Explore travel 650/800/950 -> 975/1200/1425');
  ok(read('free-play-controller.js').includes('duration:1050'),
     'Explore toggle travel 700 -> 1050');
  ok(read('addition-quest.js').includes('direct: 900, directTen: 1050, directHundred: 1350') &&
     read('addition-quest.js').includes('direct: 660, directTen: 780, directHundred: 1050'),
     'Solve addition travel slowed 1.5x');
  ok(read('cancellation-quest.js').includes('flight: 915') &&
     read('cancellation-quest.js').includes('1050 : beat.denomination === 10 ? 810 : 690'),
     'Solve subtraction travel slowed 1.5x');
  console.log('road departure/slowed contract passed');
}

/* Stranded/missing-unit regression (Matt device bug 2026-12-20,
 * 62+33): road travel fills forwards; if that fill survives
 * landing it overrides the canonical slot transform forever and
 * transferred units render stranded away from their places. */
{
  const transit = read('road-transit.js');
  const addition = read('addition-quest.js');
  const board = read('cancellation-board.js');
  ok(transit.includes('cancelAnimations') &&
     transit.includes("anim.constructor.name === 'CSSAnimation'"),
     'shared cancelAnimations spares CSS animations');
  ok(addition.includes('anims: result.anims') &&
     addition.includes('window.RoadTransit.cancelAnimations(n)'),
     'addition landing cancels road animations after measuring');
  ok((addition.match(/cancelAnimations/g) || []).length >= 2,
     'addition canonical layout also cancels stale transit fill');
  ok(board.includes('window.RoadTransit.cancelAnimations(node)'),
     'corridor canonical layout cancels stale transit fill');
  const harmony = read('mathachoo-harmony.css');
  ok((harmony.match(/border:3px solid var\(--mh-action\);color:var\(--mh-action\);box-shadow:var\(--pc-raised\)/g) || []).length >= 2,
     'inverted Next (celebration + review) wears Play\u2019s white face with world-colour outline, ledge kept');
  console.log('stranded-unit + Next outline contract passed');
}

/* Invisible-traveller regression (Matt device playtest 2026-12-20,
 * Solve 66+27 by 20): destination places were marked but the
 * transferring cars could not be seen. Headless Chromium paints them
 * throughout, so pin the three device hazards structurally: the
 * preview layout must not collapse the source garage out from under
 * waiting travellers (they hung below/above the garage edge), the
 * flying wrapper must not promote a compositing layer around SVG
 * children nor filter a WAAPI-transformed unit, and road travel must
 * fill backwards through its delay so a waiting unit holds its
 * source keyframe. */
{
  const addition = read('addition-quest.js');
  const boardCss = read('counting-board.css');
  const transit = read('road-transit.js');
  ok(addition.includes('srcFloorH') &&
     addition.includes('srcGrid.style.height = srcFloorH'),
     'addition preview reserves source floor for waiting travellers');
  ok(!/\.flying \{[^}]*will-change/.test(boardCss),
     'flying wrapper carries no will-change compositing hint');
  ok(/\.flying \.obj\.speaking \{ filter: none; \}/.test(boardCss),
     'lifted units drop the speaking filter while travelling');
  ok(transit.includes("fill: 'both'") && !transit.includes("fill: 'forwards'"),
     'road travel fills both ways through delay and landing hold');
  console.log('invisible-traveller contract passed');
}

/* Inverted-controls regression (Matt device 2026-12-20, Explore
 * 100+0 after transferring up 100): destination-garage growth moved
 * the seam portal below the source rows' old-layout positions, route
 * validation threw, and the aborted move froze caps/visibility on
 * the previous state. Pin all three layers: board shifts
 * before-points into the after-layout frame, the renderer drops a
 * layout-shifted portal instead of aborting, and the controller
 * refreshes caps even when a move throws. */
{
  const board = read('free-play-board.js');
  const controller = read('free-play-controller.js');
  ok(board.includes('zoneRectsBefore') &&
     board.includes('record.zone!==zone'),
     'board shifts before-points by zone layout delta (one frame)');
  ok((controller.match(/refreshCaps\(\)/g) || []).length >= 3,
     'move and toggle refresh caps in finally, even on throw');
  const RoadTransit = require('./road-transit.js');
  const unit = { node: { style: {} }, from: { x: 50, y: 627 },
    to: { x: 50, y: 496 }, width: 30 };
  const shiftedPortal = { x: 298, top: 650, bottom: 754, aperture: 30 };
  let arrived = false;
  const result = RoadTransit.animateUnits([unit], {
    laneX: 298, portals: [shiftedPortal], direction: 'up',
    duration: 100, onArrive: () => { arrived = true; }
  });
  result.finished.then(() => {
    assert.ok(arrived, 'shifted portal dropped, unit still arrives');
  });
  console.log('inverted-controls contract passed');
}

/* Scenery candidate F (Matt approved 2026-12-20, test only): scenery
 * recedes, math/controls do not. Cars gates swapped (Matt verdict:
 * variant 3 best): stone bridge top, covered bridge (32% blend)
 * middle between the garages; covered centre span is a tall wall
 * panel so the seam-centred operator medallion rests on the wall
 * with clear space below its slate cap, badge itself unmoved.
 * Roads/currents are shared tokens
 * blended 70% toward the world anchor; gate art is paint-only
 * recolor; garage fill and 3px geometry unchanged, rim muted;
 * no opacity/filter may creep onto the facade (travelers must
 * disappear behind opaque gate art). */
{
  const scene = read('road-scene.css');
  const free = read('free-play.css');
  const harmony = read('mathachoo-harmony.css');
  ok((scene.match(/--scene-road-full:/g) || []).length === 2 &&
     (scene.match(/--scene-road-corridor:/g) || []).length === 2 &&
     (scene.match(/--scene-road-edge:/g) || []).length === 2,
     'F road tokens defined once per world in road-scene.css');
  ok(scene.includes('#C6D4D7') && scene.includes('#D3DDDC') &&
     scene.includes('#A8CBD1') && scene.includes('#CAE7E5') &&
     scene.includes('--scene-road-edge:#C4D2D5') &&
     scene.includes('--scene-road-edge:#C0DADC'),
     'F road/current palette present (70% blend)');
  ok(scene.includes('%237791A0') && !scene.includes('%238199A6') &&
     !scene.includes('%23678395'),
     'Cars covered bridge at 32% blend (middle), 38%/22% roofs retired');
  ok(scene.includes('M164%2024H226V92H164Z') &&
     scene.includes('M162%2024L171%2015H219L228%2024Z') &&
     scene.includes('%23859DAB'),
     'covered centre span is tall wall panel y24-92, slate cap y15-24 (medallion rests on wall)');
  ok(!/\.quest-seam \.(plus|minus)-badge[^}]*translateY/.test(scene + free),
     'operator medallion not offset; structure moved to meet centred badge');
  /* Explore rows grew to 140px for selector ergonomics (Harmony,
   * 2026-12-22); Solve has no selector, so its seam stays 104px and
   * gate slots fill it. The divergence is deliberate: shared facade
   * art is measured per slot, so each surface keeps its own scale. */
  ok(scene.includes('.quest-seam:has(.road-seam) { min-height:104px; }') &&
     scene.includes('.cancel-corridor .quest-seam:has(.road-seam) { min-height:104px;') &&
     free.includes('--road-row:140px'),
     'Solve seam stays 104px while Explore road row is 140px');
  ok(/\.road-seam \.road-gate-slot \{[^}]*height:100%/.test(scene) &&
     !scene.includes('min-height:76px'),
     'Solve gate slots fill seam height; 76px compressed wall retired');
  ok(!scene.includes('#7896af') && !scene.includes('#40889e') &&
     !free.includes('#7896af') && !free.includes('#40889e'),
     'pre-F saturated road paint retired everywhere');
  ok((scene.match(/background-image:var\(--scene-road-full\)/g) || []).length === 2 &&
     (scene.match(/background-image:var\(--scene-road-corridor\)/g) || []).length === 1 &&
     (free.match(/background-image:var\(--scene-road-full\)/g) || []).length === 1,
     'seam/extension/Explore lanes wear full token, corridor lanes corridor token');
  ok(free.includes('linear-gradient(175deg,#C4E3E3 0%,#D3E8E6 35%,#CAE3E4 68%,#BEDCDF 100%)'),
     'Mermaid Explore inner network softened (F)');
  ok(harmony.includes('--mh-board: #FDF8EC') &&
     harmony.includes('--mh-board: #F0F8F6'),
     'garage/count-lane opaque fills unchanged');
  ok(harmony.includes('--mh-garage-rim: #7C7665') &&
     harmony.includes('--mh-garage-rim: #54777D') &&
     /body:has\(> \.page \.stacked-garages\) \.stacked-garages \.side \{border-color:var\(--mh-garage-rim\);\}/
       .test(harmony),
     'garage rim token scoped to stacked garages, both worlds');
  ok(!/\.road-facade[^{]*\{[^}]*(opacity|filter)\s*:/.test(scene),
     'no opacity/filter on facade layer or gates');
  ok(/\.road-facade-layer \{[^}]*z-index:61/.test(scene) &&
     /body\.super-hidden \.road-facade-layer/.test(scene),
     'facade layering + Super secrecy preserved under F');
  console.log('scenery F contract passed');
}
