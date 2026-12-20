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
  ok(scene.includes('.brand-footer { position:relative; z-index:63; }'),
     'bottom travellers pass behind footer logo');
  console.log('road extension contract passed');
}
