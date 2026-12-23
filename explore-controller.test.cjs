'use strict';
/* Explore controller contract: the six movement controls are the
 * tactile toy. One semantic colour per kind of move (green adds,
 * burnt orange removes, one shared theme accent transfers in both
 * directions — never the source/destination garage colour), raised
 * drawn-edge depth when pressable, flat desaturation when not, a
 * held-down saturated executing state, and the receiving garage
 * rimmed in its own identity colour while quantity arrives. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const css = read('free-play.css');
const sceneCss = read('road-scene.css');
const controller = read('free-play-controller.js');
const html = read('free-play.html');

/* Semantic tokens exist, transfer is theme-scoped, add/remove are not. */
for (const t of ['--move-add:', '--move-remove:', '--move-transfer:'])
  ok(css.includes(t), 'free-play.css defines ' + t);
const mermaidBlock = /body\[data-theme="mermaids"\] \{([^}]*)\}/.exec(css);
ok(mermaidBlock && mermaidBlock[1].includes('--move-transfer:'),
   'mermaids re-scopes the transfer accent');
ok(mermaidBlock && !mermaidBlock[1].includes('--move-add:') &&
   !mermaidBlock[1].includes('--move-remove:'),
   'add/remove semantics are identical across themes');

/* Action -> colour wiring: enter=green, leave=orange, and up/down
 * share the default transfer accent (no per-direction override, so
 * neither direction can take a garage colour). */
ok(/\[data-action\^="enter"\] \{[^}]*--face:var\(--move-add\)/.test(css),
   'enter controls wear addition green');
ok(/\[data-action\^="leave"\] \{[^}]*--face:var\(--move-remove\)/.test(css),
   'leave controls wear subtraction burnt orange');
ok(!/\[data-action="(up|down)"\] \{[^}]*--face:/.test(css),
   'transfer directions share one accent, no per-direction face');

/* White arrow+quantity contrast on every face stop that sits behind
 * the text (mid + deep; the hi stop is the top highlight sliver). */
const lum = hex => {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrastWhite = hex => 1.05 / (lum(hex) + 0.05);
for (const name of ['--move-add', '--move-add-deep', '--move-remove',
                    '--move-remove-deep', '--move-transfer',
                    '--move-transfer-deep']) {
  for (const m of css.matchAll(new RegExp(name + ':(#[0-9a-f]{6});', 'g')))
    ok(contrastWhite(m[1]) >= 4.5,
       `${name} ${m[1]} keeps white text >= 4.5:1 (${contrastWhite(m[1]).toFixed(2)})`);
}

/* Geometry and states. */
const btn = /\.play-road button \{([^}]*)\}/.exec(css)[1];
ok(/min-height:(\d+)px/.test(btn) && +/min-height:(\d+)px/.exec(btn)[1] >= 44,
   'movement touch target is at least 44px tall');
ok(/min-width:(\d+)px/.test(btn) && +/min-width:(\d+)px/.exec(btn)[1] >= 44,
   'movement touch target is at least 44px wide');
ok(btn.includes('box-shadow:0 5px 0 var(--edge)'),
   'pressable face carries a drawn bottom edge (no filter depth)');
const disabled = /\.play-road button:disabled \{([^}]*)\}/.exec(css)[1];
ok(disabled.includes('box-shadow:none') && disabled.includes('var(--flat-bg)'),
   'unavailable is flat and desaturated, hue faintly readable');
const executing = /\.play-road button\.is-executing:disabled \{([^}]*)\}/.exec(css)[1];
ok(executing.includes('var(--face)') && executing.includes('translateY(4px)'),
   'executing stays saturated and held down despite disabled');
ok(/button:not\(:disabled\):active \{[^}]*translateY\(4px\)/.test(css),
   'pressed face physically depresses onto its edge');
ok(css.includes('.side.is-receiving') && css.includes('var(--side-identity)'),
   'receiving garage is rimmed in its own identity colour');
ok(css.includes('.play-road button, .side { transition:none; }'),
   'controller transitions respect reduced motion');

/* Controller wiring: executing + receiving are set before the busy
 * refresh disables everything, and cleared in the finally path so
 * interruption/error cannot strand the emphasis. Destinations are
 * arrivals only (enter/transfer); leaving emphasises no garage. */
ok(controller.includes("destinations={enterLeft:'left',up:'left',down:'right',enterRight:'right'}"),
   'receiving side is the arrival garage for enter/transfer only');
ok(controller.includes("classList.add('is-executing')") &&
   controller.includes("classList.add('is-receiving')"),
   'move() marks executing control and receiving garage');
ok(controller.includes("classList.remove('is-executing')") &&
   controller.includes("classList.remove('is-receiving')"),
   'executing/receiving emphasis is cleared after the move');
ok(controller.indexOf("classList.add('is-executing')") <
   controller.indexOf('busy=true;refresh();', controller.indexOf('async function move')),
   'executing feedback lands before the busy disable refresh');
ok((html.match(/data-action=/g) || []).length === 6,
   'six-action architecture preserved');


/* Independent road controllers: six rollers, left down / right up,
 * harmonized lanes behind (never over) the board, arrow-only submit
 * wiring, per-action caps from FreePlayState.can via road-controls. */
const road = read('road-controls.js');
ok((html.match(/class="road-control"/g) || []).length === 6 &&
   (html.match(/class="play-wheel"/g) || []).length === 6,
   'six independent road controllers with six rollers');
ok(!html.includes('play-picker') && html.includes('src="road-controls.js"'),
   'shared picker replaced by road-controls module');
const order = [...html.matchAll(/data-action="(\w+)"/g)].map(m => m[1]);
ok(JSON.stringify(order) === JSON.stringify(
     ['enterLeft','leaveLeft','down','up','leaveRight','enterRight']),
   'rows are enter/leave, transfer down/up, leave/enter (left down, right up): ' + order);
ok(road.includes('M.can(state,kind,n)') && controller.includes('Road.capacities(M,state)'),
   'per-action caps delegate legality to FreePlayState.can');
ok(controller.includes('quantities[kind]') && controller.includes('Road.reconcileQuantities(quantities,previousCaps,caps)') && !controller.includes('refreshCaps(ok)'),
   'each arrow submits its own quantity; selections reconcile, never reset to capacity');
ok(controller.includes('Road.startingInventory(max)') && controller.includes('Road.initialQuantities(caps)'),
   'Explore starts from the populated inventory with default quantities');
ok(css.includes('.play-network') && css.includes('var(--mh-paper') &&
   css.includes('var(--mh-mist') && css.includes('var(--mh-blush'),
   'harmony paper/mist/blush surfaces remain in the controller language');
/* Approved scenic gates: gable/viaduct/summit art behind theme hooks. */
for (const v of ['--gate-top-art:','--gate-mid-art:','--gate-bottom-art:',
                 '--gate-span-top-art:','--gate-span-mid-art:',
                 '--gate-span-bottom-art:'])
  ok((sceneCss.match(new RegExp(v.replace(/[-]/g,'\\-'),'g'))||[]).length===2,
     v+' defined for both themes (swappable art hook)');
ok(sceneCss.includes('background-image:var(--gate-top-art)') &&
   sceneCss.includes('background-image:var(--gate-mid-art)') &&
   sceneCss.includes('background-image:var(--gate-bottom-art)'),
   'facade rows wear gable/viaduct/summit gate art via theme variables');
ok(css.includes('.play-network > .play-road:has(+ .stacked-garages)::before { background-image:var(--gate-span-top-art); }') &&
   css.includes('.play-network .play-seam .play-road::before { background-image:var(--gate-span-mid-art); }') &&
   css.includes('.play-network > .stacked-garages + .play-road::before { background-image:var(--gate-span-bottom-art); }'),
   'top/middle/bottom centre spans wear their theme art hooks');
/* Ridge-vanish regression (Matt, 2026-12-20): road-transit appends
 * facade/transit layers into .play-network, so a :last-child span
 * selector silently stops matching the bottom road row and the
 * mountain ridge disappears while its variable stays defined.
 * Span selectors must anchor on the garages sibling, and the DOM
 * order they rely on (top road, garages, bottom road) must hold. */
ok(!/\.play-road:(first|last)-child::before/.test(css),
   'span selectors never use :first/:last-child (appended layers break them)');
{
  const html = read('free-play.html');
  const topRoad = html.indexOf('<main class="play-network"><div class="play-road">');
  const garages = html.indexOf('<section class="quantities stacked-garages"');
  const bottomRoad = html.indexOf('</section><div class="play-road">');
  ok(topRoad !== -1 && garages > topRoad && bottomRoad > garages,
     'DOM order top road / garages / bottom road backs the span selectors');
}
const bottomSpanArt = /--gate-span-bottom-art:(url\("data:image\/svg\+xml,[^"]+"\));/.exec(sceneCss);
ok(bottomSpanArt && bottomSpanArt[1].includes('viewBox%3D%220%200%2094%20104%22') &&
   bottomSpanArt[1].includes('id%3D%22ridge%22') &&
   bottomSpanArt[1].includes('M51%2030'),
   'Cars bottom span is the approved low mountain-ridge art');
const centreSpan = /\.play-network \.play-road::before \{([^}]*)\}/.exec(css)[1];
ok(centreSpan.includes('content:""') &&
   centreSpan.includes('width:min(150px,40%)') &&
   centreSpan.includes('height:var(--road-row)') &&
   centreSpan.includes('z-index:0') &&
   centreSpan.includes('pointer-events:none'),
   'centre spans stay behind portals/controls and noninteractive');
ok(css.includes('width:min(100%,196px); height:var(--road-row);'),
   'ridge paint does not change road-control geometry');
ok(!css.includes('hue-rotate'), 'mermaids art is token-translated, never hue-rotated');
/* Approved Mermaid candidate D (2026-12-20): shell/pearl top, beveled
 * stone middle, underwater rock bottom, no centre span, no B blend. */
ok(sceneCss.includes('d0-shell') && sceneCss.includes('d0-pearl') && sceneCss.includes('d2-stone') &&
   sceneCss.includes('d4-rock') && sceneCss.includes('--gate-span-top-art:none') &&
   sceneCss.includes('--gate-span-mid-art:none') &&
   sceneCss.includes('--gate-span-bottom-art:none') &&
   css.includes('body[data-theme="mermaids"] .play-network > .stacked-garages + .play-road::before { content:none; }'),
   'mermaids wears approved candidate D art with no centre span');
ok(css.includes('body[data-theme="mermaids"] .play-network::before'),
   'mermaids lanes become the underwater current treatment');
ok(/\.play-network \.corridor-pairs \{[^}]*z-index:1/.test(css),
   'cancellation pairs paint above the corridor road');
/* One road axis per column (device-reported misalignment): network,
 * corridor and seam lanes all centre on the same formula — the seam
 * spans the full network width, so no gutter term may creep back in —
 * and the corridor road is solid, carrying the column through the
 * open cancellation corridor to the next box. */
for (const sel of ['.play-network::before,.play-network .cancel-corridor::before',
                   '.play-network::after,.play-network .cancel-corridor::after',
                   '.play-network .play-seam::before',
                   '.play-network .play-seam::after'])
  ok(css.includes(sel), 'lane layer present: ' + sel);
ok((css.match(/left:calc\(\(100% - var\(--road-gap\)\)\/4\)/g)||[]).length===2 &&
   (css.match(/right:calc\(\(100% - var\(--road-gap\)\)\/4\)/g)||[]).length===2,
   'all lane layers share one centre formula per column');
ok(!/play-seam::(before|after) \{[^}]*--garage-gutter/.test(css),
   'seam lanes carry no gutter offset (half-gutter jog regression)');
ok(!/cancel-corridor::before,\.play-network \.cancel-corridor::after \{\s*opacity/.test(css),
   'corridor road is solid, not a faint wash');
ok(!css.includes('#77828a') && !css.includes('#dce1e3'),
   'candidate grey-slab road colours are not shipped');

/* Hundred outline seam (device-reported missing purple edge): the
 * Explore grid reset must out-specify Quest's directional offsets
 * (.side.left .garage-floor .grid { top:4px } in
 * cancellation-quest.css), or the grid shifts into the opaque count
 * lane and the lane hides the seam-facing stroke of a complete
 * hundred. Lane-facing clearance keeps the full stroke visible
 * without moving z-index or lane opacity. */
ok(/\.play-network \.side \.garage-floor \.grid \{\s*position: relative;\s*inset: auto;\s*\}/.test(css),
   'Explore grid reset overrides Quest directional offsets (inset:auto)');
ok(!/^\.garage-floor \.grid \{/m.test(css),
   'low-specificity grid reset is gone (offset-survival regression)');
ok(css.includes('.play-network .side.left .garage-floor { margin-bottom: 2px; }') &&
   css.includes('.play-network .side.right .garage-floor { margin-top: 2px; }'),
   'lane-facing clearance preserves the hundred outline stroke');

/* Controller visibility (2026-12-20): infeasible wheel+arrow are absent,
 * scenic wrapper/grid preserved; cap=1 fixed readout captures nothing;
 * visibility freezes during a move; focus is rescued without scrolling. */
ok(css.includes('.play-network .road-control .play-wheel[hidden]') &&
   css.includes('.play-network .road-control button[hidden] { display:none !important; }'),
   'hidden wheel/arrow explicitly display:none (wrapper art untouched)');
ok(css.includes('.play-network .play-wheel.is-fixed { touch-action:pan-y; cursor:default; }'),
   'cap=1 fixed readout lets page swipe pass through');
ok(controller.includes('frozenVisibility=Road.visible(caps)') &&
   controller.includes('if(!busy||!frozenVisibility)'),
   'visibility judged at idle and frozen while busy');
ok(controller.includes('n.hidden=!vis[kind]') && controller.includes('w.hidden=!vis[kind]'),
   'arrow and wheel hide together from feasibility');
ok((controller.match(/caps\[kind\]<=1/g)||[]).length===3,
   'pointer, keyboard and wheel all ignore cap<=1 readouts');
ok(controller.includes("w.tabIndex=cap>1?0:-1") &&
   controller.includes("classList.toggle('is-fixed',Road.fixed(cap))"),
   'fixed readout leaves the tab order and wears is-fixed');
ok(controller.includes("next.focus({preventScroll:true})"),
   'focus rescued to next visible control without scrolling');
ok(!/hint/i.test(controller), 'no hint code in this increment');
/* Cars middle span (variant 3 swap, 2026-12-20): covered-bridge
 * tall wall panel behind the centred badge, wall y24-92 under a
 * slate cap y15-24; stone span moved to top; mermaids span absent. */
const midSpan = /--gate-span-mid-art:(url\("data:image\/svg\+xml,[^"]+"\));/.exec(sceneCss);
ok(midSpan && midSpan[1].includes('viewBox%3D%22148%200%2094%20104%22') &&
   midSpan[1].includes('M164%2024H226V92H164Z') &&
   midSpan[1].includes('M162%2024L171%2015H219L228%2024Z'),
   'Cars middle span is the covered tall wall panel behind the badge');
const topSpan = /--gate-span-top-art:(url\("data:image\/svg\+xml,[^"]+"\));/.exec(sceneCss);
ok(topSpan && topSpan[1].includes('id%3D%22midwall%22'),
   'Cars top span is the stone wall art after the swap');
ok(sceneCss.includes('--gate-span-mid-art:none'),
   'mermaids middle span remains absent');

/* Selector ergonomics (Harmony, 2026-12-22): taller drum and action in
 * a 140px row, breathing room under the equation, and a gesture model a
 * stabilising second touch cannot break. */
ok(css.includes('--road-row:140px') && css.includes('margin-top:12px'),
   'Explore road rows are 140px with space below the equation bar');
ok(css.includes('width:50px; min-width:50px; height:64px; min-height:64px'),
   'action buttons are 50x64');
ok(!controller.includes('e.isPrimary'),
   'selector drag does not require the primary pointer (stabilising touch first)');
ok(controller.includes("doc.addEventListener('touchmove',e=>{if(gesture)e.preventDefault();},{passive:false})"),
   'page cannot scroll under an active selector drag');
ok(controller.includes('strayPress') && controller.includes('e.stopPropagation()'),
   'a second touch pressing a button mid-drag cannot execute a move');
ok(controller.includes('if(busy||gesture||caps[kind]<=1||e.button!==0)return;'),
   'one exclusive selector gesture owns quantity changes');
/* Wave + freeze regressions (Matt device 2026-12-22): Explore's
 * emphasize must build the same voice-wave Solve builds, and a
 * selector gesture must be endable from the document level — a
 * pointer the wheel never captured (or a page hide) must not be
 * able to strand every control disabled with Back's click swallowed
 * by the stray-press guard. Behavioural coverage is in
 * explore-wave-freeze.test.cjs. */
ok(controller.includes('function attachWave(numEl,side)') &&
   controller.includes("wave.classList.add('speak-'+side)") &&
   controller.includes('attachWave(speakingNode,p.attribution.side)'),
   'Explore emphasize attaches the seven-bar voice wave in the speaking side colour');
ok(controller.includes("doc.querySelectorAll('.voice-wave').forEach(n=>n.remove())"),
   'clearEmphasis removes the wave document-wide (clip end / interruption)');
ok(controller.includes("doc.addEventListener('pointerup',e=>{if(gestureEnder&&e.pointerId===gestureEnder.id)gestureEnder.up(e);});") &&
   controller.includes("doc.addEventListener('pointercancel',e=>{if(gestureEnder&&e.pointerId===gestureEnder.id)gestureEnder.cancel();});"),
   'document-level pointerup/pointercancel end the owning wheel gesture');
ok(controller.includes('function cancelGesture()') &&
   (controller.match(/cancelGesture\(\)/g)||[]).length>=3,
   'visibilitychange and pagehide cancel any active gesture');
ok((controller.match(/e\.target\.closest\('nav'\)/g)||[]).length>=2,
   'stray-press guard never records or swallows top-navigation clicks');
ok(css.includes('.play-wheel { position:relative;') &&
   /\.play-wheel \{[^}]*touch-action:none/.test(css),
   'adjustable selector itself never scrolls the page');

/* Cap/visibility sweep at edge states (device bug 2026-12-20:
 * transfers at 100+0 looked disabled). For every action, both
 * operations: cap is the true maximum legal quantity, the control
 * is visible iff cap>=1, and cap=1 is the fixed readout. */
{
  const M = require('./free-play-state.js');
  const Road = require('./road-controls.js');
  const states = [[0,0],[100,0],[0,100],[100,100],[1,0],[0,1],[99,1],[1,99],[50,50]];
  for (const op of ['addition','subtraction'])
    for (const [a,b] of states) {
      const s = M.create(a,b,100,op);
      const caps = Road.capacities(M,s);
      const vis = Road.visible(caps);
      for (const kind of Object.keys(M.vectors)) {
        const cap = caps[kind];
        ok(vis[kind] === (cap >= 1), `${op} ${a},${b} ${kind} visible iff cap>=1 (cap ${cap})`);
        ok(cap === 0 || M.can(s,kind,cap), `${op} ${a},${b} ${kind} cap ${cap} is legal`);
        ok(!M.can(s,kind,cap+1), `${op} ${a},${b} ${kind} cap ${cap} is maximal`);
        ok(Road.fixed(cap) === (cap === 1), `${op} ${a},${b} ${kind} fixed iff cap=1`);
      }
    }
  const s100 = M.create(100,0,100,'addition');
  const caps100 = Road.capacities(M,s100);
  ok(caps100.down === 100 && caps100.up === 0 &&
     caps100.leaveLeft === 100 && caps100.enterRight === 100 &&
     caps100.enterLeft === 0 && caps100.leaveRight === 0,
     '100+0: transfer down cap 100 visible, transfer up hidden');
  const s001 = M.create(0,100,100,'addition');
  const caps001 = Road.capacities(M,s001);
  ok(caps001.up === 100 && caps001.down === 0,
     '0+100: transfer up cap 100 visible, transfer down hidden');
}

/* Inverted visibility impossibility (Matt device 2026-12-20): after
 * transferring up 100 into an empty top garage, feasible controls
 * were hidden and infeasible ones pale — caps froze on the previous
 * state when the move threw. Caps must refresh on every exit path. */
ok((controller.match(/refreshCaps\(\)/g)||[]).length>=3,
   'caps refresh in finally for move and toggle, even on throw');
const boardSrc = read('free-play-board.js');
ok(boardSrc.includes('zoneRectsBefore'),
   'board measures routes in one layout frame');

console.log(`Explore controller passed: ${checks} checks (semantic colours, shared transfer accent, contrast, raised/flat/pressed/executing states, receiving rim, reduced motion, hundred seam, controller visibility, cap sweep).`);
