'use strict';
/* Porcelain & Color I contract: one 5px gray ledge (polish pass:
 * toned down from the first pass's 7px, still solid where the
 * pre-Porcelain edge was 4px translucent) and white porcelain
 * faces on genuinely interactive child-directed controls, solid
 * primaries, flat selected highlights/decor, semantic Explore arrows,
 * equal-size roller neighbours with tap-to-select, and the protected
 * understated For grown-ups disclosure. DOM checks run against the
 * real pages; cascade checks pin the harmony layer that owns paint. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const harmony = read('mathachoo-harmony.css');
const porcelain = harmony.slice(harmony.indexOf('Porcelain & Color I'));
ok(porcelain.length > 1000, 'porcelain layer present in harmony (loaded last)');
ok(porcelain.includes('--pc-ledge: #66777d'), 'shared neutral ledge colour');
ok(porcelain.includes('--pc-raised: 0 5px 0 var(--pc-ledge)'), 'single 5px ledge');
ok(!porcelain.includes('0 7px 0 var(--pc-ledge)'), 'no leftover 7px ledge anywhere');
ok(porcelain.includes('#gate .gate-start { color:var(--mh-action); border:3px solid var(--mh-action); }'),
   'landing Play is inverted (Button Whites A): white face, world colour in text and border');
ok(porcelain.includes('#games .choose-world.cars {color:var(--mh-car-action);border:2px solid var(--mh-car-action);}'),
   'chooser Cars card keeps its blue outline');
ok(porcelain.includes('#games .choose-world.mermaids {color:var(--mh-mer-ink);border:2px solid var(--mh-mer-action);}'),
   'chooser Mermaids card keeps its berry outline');
ok(porcelain.includes('.choice-row + .quantities.stacked-garages {margin-top:17px;}'),
   'choice row shifted so the ledge + centred glow clear the garage beneath');
ok(porcelain.includes('box-shadow:var(--pc-raised),0 2.5px 14px 1px rgba(232,163,61,.55)'),
   'need-choice glow is centred on the face+ledge silhouette');
ok(porcelain.includes('box-shadow:var(--pc-raised),0 2.5px 0 4px rgba(123,47,190,.45)'),
   'fusion ring sits behind the ledge, centred on the silhouette');
ok(porcelain.includes('#gate .level-card[aria-pressed="true"] {box-shadow:var(--pc-raised),inset 0 0 0 2px var(--mh-control-ink);}'),
   'level-card selection ring is inset on the face (choose-world is-default precedent)');
ok(!porcelain.includes('0 0 14px 1px rgba(232,163,61') && !porcelain.includes('0 0 0 3px rgba(123,47,190'),
   'no box-centred halo layer remains in the porcelain layer');
ok(!/^\s*button\s*\{/m.test(porcelain), 'no blanket button rule');

/* The grown-ups entry is explicitly protected: no porcelain selector
 * may target the summary or its chevron. */
ok(!/parent-settings summary|parent-settings-chevron/.test(porcelain),
   'For grown-ups summary/chevron untouched by porcelain selectors');
const gate = new JSDOM(read('index.html')).window.document;
ok(gate.querySelector('#gate .parent-settings summary'), 'grown-ups summary exists');
ok(gate.querySelector('#gate .gate-start .gate-start-play'), 'Play medallion exists');
ok(porcelain.includes('#gate .gate-start-play {background:var(--mh-action);box-shadow:none;}') &&
   porcelain.includes('#gate .gate-start-play::before {border-left-color:#fff;}'),
   'Play medallion takes the world colour on the white primary, white triangle inside');

/* Explore arrows: six real buttons, thick SVG arrows, labels kept,
 * no nested interactive descendants, no text-glyph arrows left. */
const explore = new JSDOM(read('free-play.html')).window.document;
const arrows = [...explore.querySelectorAll('.play-road button')];
ok(arrows.length === 6, 'six Explore movement buttons');
for (const b of arrows) {
  const svg = b.querySelector('.move-arrow svg path');
  ok(svg && /^M12 /.test(svg.getAttribute('d')), b.dataset.action + ' has SVG arrow');
  ok(b.getAttribute('aria-label') || b.dataset.label, b.dataset.action + ' keeps its label');
  ok(!b.querySelector('button,a,input,[tabindex]'), b.dataset.action + ' has no nested control');
  ok(!/[↑↓]/.test(b.textContent), b.dataset.action + ' has no text-glyph arrow');
}
ok(porcelain.includes('button[data-action^="enter"]') && porcelain.includes('var(--mh-op-ink)'),
   'enter arrows wear the one slate operator ink on white');
ok(porcelain.includes('button[data-action^="leave"]') && porcelain.includes('var(--mh-op-ink)') &&
   !porcelain.includes('--mh-add-ink') && !porcelain.includes('--mh-sub-ink'),
   'leave arrows wear the same slate ink — no per-operation ink survives');
ok(/\.play-road button:not\(:disabled\) \{\s*color:var\(--mh-action\);/.test(porcelain),
   'movement faces are white porcelain, transfer keeps world colour');

/* Roller: equal-size neighbours, thirds tap, centre no-op, slide. */
const controller = read('free-play-controller.js');
ok(controller.includes("digit.style.top=(50+d*100/3)+'%';digit.style.fontSize='22px';"),
   'roller values are equal-size thirds');
ok(controller.includes("digit.style.opacity='1';digit.style.fontWeight='800';"),
   'neighbours are not faded or shrunk');
ok(controller.includes('const step=y<rect.height/3?-1:y>2*rect.height/3?1:0;'),
   'tap neighbour selects one step, centre tap is a no-op');
ok(controller.includes('strip.animate(') && controller.includes('prefers-reduced-motion'),
   'tap slide respects reduced motion');
ok(porcelain.includes('.play-network .play-wheel {\n  height:120px;border:2px solid var(--pc-rim);'),
   'roller face is 120px white porcelain (Harmony selector in the 140px road row)');
ok(/\.play-wheel\.is-fixed \{\s*height:38px/.test(porcelain) &&
   porcelain.includes('box-shadow:none;\n  cursor:default;touch-action:pan-y'),
   'cap=1 fixed readout is flat and lets page swipes through');
ok(porcelain.includes('.wheel-digit {\n  color:var(--mh-secondary)'),
   'neighbours are neutral, centre keeps place-value digits');

/* Solve/keypad/reward faces. */
ok(porcelain.includes('.choice-btn {border:3px solid #f2b705'),
   'yellow Solve choices keep yellow rim on white with the gray ledge');
ok(porcelain.includes('.choice-btn.need-choice') && porcelain.includes('border-style:dashed'),
   'need-choice dashed gold teaching cue survives porcelain');
ok(porcelain.includes('.route-step .i-know {border:2px solid var(--mh-action);color:var(--mh-action);}'), 'I know! is white porcelain');
ok(porcelain.includes('.super-peek-btn {border:2px solid var(--mh-power-edge);color:var(--mh-power-ink);}'), 'Peek loses its gradient');
ok(porcelain.includes('.super-peek-btn,.super-promise-go,.pattern-eraser'),
   'the Super promise go button is enrolled in the shared Porcelain ownership list');
ok(porcelain.includes('#celebrate-banner .super-mystery {border:2px solid var(--mh-power-ink);color:var(--mh-power-ink);}'),
   'Super Mystery loses its purple/gold gradient');
ok(porcelain.includes('.keypad-key.confirm {border-color:#17643F;color:#17643F;'),
   'keypad confirm is inverted: semantic green on white');
ok(porcelain.includes('.new-mystery.review-next') && porcelain.includes('border:3px solid var(--mh-action);color:var(--mh-action)'),
   'review Next is inverted like Play (white face, world-colour text/border), not a pattern peer');
ok(porcelain.includes('#install .install-primary {color:#00687F;border:2px solid #00687F;}'),
   'install primary is inverted: brand teal on white');
ok(porcelain.includes('#gate .range-handle {border:3px solid var(--mh-action);}'),
   'range handle is inverted: white thumb, world-colour border');
ok(porcelain.includes('body.pattern-choices') && porcelain.includes('border:3px solid #b97e06'),
   'pattern choices are equal white peers with gold rim');

/* Disabled flat, pressed collapses, focus untouched by porcelain. */
ok(porcelain.includes('box-shadow:none!important'), 'disabled controls are flat');
ok(porcelain.includes('box-shadow:var(--pc-pressed)!important'), 'pressed controls collapse depth');
ok(!porcelain.includes(':focus'), 'porcelain never overrides focus indication');

/* Contrast: semantic arrow inks and primary faces on white / white on
 * solid primaries must clear 4.5:1 (large/bold glyphs would only
 * need 3:1; hold the stricter bar). */
const lum = hex => {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
for (const [name, hex] of [['operator ink', '#2F3E50'],
    ['cars blue', '#315F88'], ['mermaids berry', '#A34F78'], ['neighbour ink', '#455D68'],
    ['keypad confirm', '#17643F'], ['install teal', '#00687F'], ['super purple', '#6633A1']])
  ok(ratio(hex, '#FFFFFF') >= 4.5, `${name} ${hex} >= 4.5:1 against white (${ratio(hex, '#FFFFFF').toFixed(2)})`);

console.log(`Porcelain controls passed: ${checks} checks (ledge/porcelain grammar, grown-ups protection, SVG arrows, equal rollers, state flatness, contrast).`);
