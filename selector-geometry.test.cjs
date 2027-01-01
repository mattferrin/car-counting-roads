'use strict';
/* Selector geometry contract: the Explore +/− toggle, the Cars/
 * Mermaids world toggle and the quantity wheels share one inset,
 * one concentric rounding system and one selected-content
 * enlargement. Regression for the minus highlight protruding past
 * the track: `* { box-sizing: border-box }` does not reach
 * pseudo-elements, so #operation-switch::before must declare it —
 * otherwise its border widens the highlight beyond its segment and
 * translateX(100%) overshoots the right half. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const base = read('counting-base.css');
const free = read('free-play.css');
const worlds = read('counting-worlds.css');
const story = read('storybook.css');
const controller = read('free-play-controller.js');

const token = name => {
  const m = new RegExp(name + ':\\s*([0-9.]+)(px)?;').exec(base);
  assert.ok(m, 'counting-base.css defines ' + name);
  return Number(m[1]);
};
const inset = token('--selector-inset');
const trackRadius = token('--selector-track-radius');
const thumbRadius = token('--selector-thumb-radius');
const wheelTrackRadius = token('--selector-wheel-track-radius');
const wheelThumbRadius = token('--selector-wheel-thumb-radius');
const selectedScale = token('--selector-selected-scale');
const unselectedScale = token('--selector-unselected-scale');

/* Concentric rounding: thumb radius = track radius - border - inset,
 * so the highlight's corners nest inside the track's at any size. */
ok(trackRadius - thumbRadius === 1 + inset,
   'segmented radii are concentric (track - thumb = border + inset)');
ok(Math.abs((wheelTrackRadius - wheelThumbRadius) - (1.5 + inset)) <= 0.5,
   'wheel radii follow the same concentric system at wheel size');
ok(selectedScale > 1 && unselectedScale < 1 &&
   selectedScale / unselectedScale >= 1.15,
   'selected content is perceptibly larger than unselected');

/* Highlight geometry, simulated exactly as CSS resolves it:
 * percentages against the padding box (border-box width - 2*border),
 * left/top/bottom at the inset, width one segment, translateX(100%)
 * of the highlight's own border-box width for the second stop. */
for (const width of [86, 260, 314, 210]) {
  const paddingBox = width - 2;
  const segment = (paddingBox - 2 * inset) / 2;
  const segCenters = [1 + inset + segment / 2, 1 + inset + segment * 1.5];
  for (const step of [0, 1]) {
    const left = 1 + inset + step * segment;
    const center = left + segment / 2;
    ok(Math.abs(center - segCenters[step]) < 1e-9,
       `width ${width} step ${step}: highlight centred on its segment`);
    ok(left >= 1 + inset && left + segment <= width - 1 - inset + 1e-9,
       `width ${width} step ${step}: highlight never protrudes past the track`);
  }
  const leftInset = 1 + inset;
  const rightInset = width - (1 + inset + 2 * segment);
  ok(leftInset === rightInset,
     `width ${width}: outer insets symmetric in both states`);
}

const highlightWidth = 'calc((100% - (var(--selector-inset) * 2)) / 2)';
for (const [css, sel, file] of [
  [free, '#operation-switch::before', 'free-play.css'],
  [worlds, '.world-toggle .segment-highlight', 'counting-worlds.css'],
  [story, '.theme-switch .theme-highlight', 'storybook.css'],
]) {
  const rule = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
    '\\s*\\{([^}]*)\\}').exec(css.replace(/\s+/g, ' '));
  ok(rule, file + ': ' + sel + ' rule exists');
  const body = rule[1];
  ok(body.includes('box-sizing:border-box') || body.includes('box-sizing: border-box'),
     file + ': ' + sel + ' declares border-box (pseudo-elements miss the universal rule)');
  ok(body.includes(highlightWidth),
     file + ': ' + sel + ' width is exactly one segment');
  ok(body.includes('var(--selector-inset)'),
     file + ': ' + sel + ' uses the shared inset');
  ok(body.includes('var(--selector-thumb-radius)'),
     file + ': ' + sel + ' uses the shared thumb radius');
}

/* Tracks share padding + radius tokens. */
ok(free.includes('#operation-switch {') &&
   free.includes('border-radius:var(--selector-track-radius)') &&
   free.includes('padding:var(--selector-inset)'),
   'operation track uses shared radius/inset');
ok(worlds.includes('padding:var(--selector-inset);border-radius:var(--selector-track-radius)'),
   'world track uses shared radius/inset');

/* Selected enlargement is transform-only (no layout shift): the
 * operation glyph and the world artwork+label scale through the
 * shared tokens; the old font-size jump is gone. */
ok(free.includes('#operation-switch .segment-label') &&
   free.includes('transform:scale(var(--selector-unselected-scale))') &&
   free.includes('#operation-switch button[aria-checked="true"] .segment-label { transform:scale(var(--selector-selected-scale)); }'),
   'operation glyph scales with the shared tokens');
ok(!/#operation-switch button\[aria-checked="true"\] \{ font-size/.test(free),
   'operation selection no longer changes font-size (layout)');
ok(worlds.includes('.world-choice-content{') &&
   worlds.includes('transform:scale(var(--selector-unselected-scale))') &&
   worlds.includes('.world-choice[aria-pressed="true"] .world-choice-content{transform:scale(var(--selector-selected-scale))}'),
   'world artwork+label scales with the shared tokens');
ok(read('free-play.html').includes('<span class="segment-label" aria-hidden="true">+</span>') &&
   read('free-play.html').includes('<span class="segment-label" aria-hidden="true">−</span>'),
   'operation glyphs are wrapped for scaling');
ok((read('index.html').match(/class="world-choice-content"/g) || []).length === 2,
   'both world choices wrap artwork+label for scaling');

/* Road-controller rollers (Porcelain I): three equal-size values,
 * neighbours neutral and unfaded, centre in its flat tinted window. */
ok(free.includes('border-radius:var(--selector-wheel-track-radius)'),
   'wheel track uses the wheel radius token');
ok(free.includes('.play-network .wheel-window') &&
   free.includes('inset:20px 3px auto'),
   'roller window is centred on the selected quantity');
ok(controller.includes("digit.style.fontSize='22px'") &&
   controller.includes("digit.style.top=(50+d*100/3)+'%'"),
   'roller values are equal-size thirds (22px, neighbours included)');

/* Reduced motion stills the scale transitions too. */
ok(free.includes('#operation-switch .segment-label { transition:none; }'),
   'operation scale respects reduced motion');
ok(worlds.includes('.world-choice-content,.parent-settings-chevron,.parent-section-chevron{transition:none}'),
   'world scale respects reduced motion');

console.log(`Selector geometry passed: ${checks} checks — shared inset/radii/scale, centred non-protruding highlights in both states.`);
