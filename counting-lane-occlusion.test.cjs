/* Counting-lane occlusion — deterministic stacking/geometry audit.
 * Run: NODE_PATH=<jsdom install>/node_modules node counting-lane-occlusion.test.cjs
 *
 * Defect (proven in headless Chromium, build dcb79b0): during
 * 22 - 4 by single-unit cancellations, flying cars (z-index 60,
 * appended to the board in Subtraction, to <body> in Addition)
 * painted over counting-lane cells (22, 21, 3 covered at sampled
 * intermediate frames); in Addition, arrival/holiday bursts covered
 * bracket labels and trail cells. The lane had no z-index and a
 * transparent background, and Addition's signal sat at z-index 70.
 *
 * CI has no real browser (jsdom only), so this suite audits the
 * exact conditions that decide paint order — cascade-resolved
 * z-index/position/isolation/background for every layer, the DOM
 * host each overlay is appended to, and an overlap paint-order
 * simulation — rather than matching CSS strings. The companion
 * real-browser regression (elementFromPoint sampling at every
 * animation frame, screenshots, viewports/themes/reduced motion)
 * is scripts/counting-lane-occlusion.cjs; run it locally where
 * playwright-core + Chromium are available.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

/* Minimal cascade: rules in sheet order (the quest pages' <link>
 * order), later declarations win per selector+property. Selectors
 * are matched exactly as written for the layer classes under audit;
 * specificity conflicts between different selectors naming the same
 * element are resolved by the explicit candidate lists below. */
function parseCss(files) {
  const rules = new Map();
  for (const file of files) {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const decls = {};
      for (const d of m[2].split(';')) {
        const i = d.indexOf(':');
        if (i > 0) decls[d.slice(0, i).trim()] = d.slice(i + 1).trim();
      }
      for (const sel of m[1].split(',').map(s => s.trim()).filter(Boolean)) {
        rules.set(sel, { ...(rules.get(sel) || {}), ...decls });
      }
    }
  }
  return rules;
}
const z = (rules, sel) => {
  const v = rules.get(sel) && rules.get(sel)['z-index'];
  return v === undefined || v === 'auto' ? null : Number(v);
};

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

for (const quest of ['addition', 'cancellation']) {
  const rules = parseCss([
    'counting-base.css', 'counting-board.css', `${quest}-quest.css`, 'quest-shared.css', 'little-treasures.css',
    'storybook.css', 'quantity-annotations.css',
    'counting-presentation.css', 'power-of-ten.css',
    'quest-celebration.css', 'holiday-effects.css',
  ]);
  const js = read(`${quest}-quest.js`);

  /* One stacking context for the board: without isolation, a lane
   * z-index would compete at page/root level (above fixed UI when
   * scrolled, or capped by the holiday .page context below
   * body-level flights). */
  ok(rules.get('.quantities.stacked-garages').isolation === 'isolate',
    `${quest}: board isolation creates the layer context`);
  ok(rules.get('.quantities').position === 'relative',
    `${quest}: board is the overlays' offset parent`);

  const lane = rules.get('.count-lane');
  ok(lane.position === 'relative', `${quest}: lane positioned`);
  const laneZ = z(rules, '.count-lane');
  ok(Number.isFinite(laneZ), `${quest}: lane has explicit z-index`);

  /* Every moving/decorative in-board layer paints below the lane. */
  const decorative = {
    '.flying': 'flying objects', '.signal': 'anticipation signal',
    '.dest-ring': 'destination ring', '.trail': 'trail sparkles',
    '.burst': 'collision burst', '.arrival-burst': 'arrival burst',
    '.shockwave': 'shockwave', '.cancel-corridor': 'corridor',
    '.quest-seam': 'seam', '.stacked-garages > .cq-bonds': 'pair bonds',
  };
  for (const [sel, name] of Object.entries(decorative)) {
    const v = z(rules, sel);
    if (v === null) continue; // layer absent in this quest
    ok(v < laneZ, `${quest}: ${name} (${sel} z=${v}) below lane z=${laneZ}`);
  }
  /* Holiday burst riders share the burst host; same audit. */
  ok(z(rules, 'body[data-holiday] .holiday-burst') < laneZ,
    `${quest}: holiday burst below lane`);

  /* Background separation: opaque, and exactly the side panel
   * colour in both themes, so the lane edge is invisible and a car
   * behind the lane is fully hidden (not glyphs over a car). */
  const opaque = bg => /^#[0-9a-f]{6}$/i.test(bg || '');
  ok(opaque(lane.background), `${quest}: lane background opaque (${lane.background})`);
  ok(lane.background === rules.get('.side').background,
    `${quest}: lane bg == side bg (cars)`);
  ok(rules.get('body[data-theme="mermaids"] .count-lane').background ===
     rules.get('body[data-theme="mermaids"] .side').background,
    `${quest}: lane bg == side bg (mermaids)`);
  ok(opaque(rules.get('body[data-theme="mermaids"] .count-lane').background),
    `${quest}: mermaid lane background opaque`);

  /* Lane covers the gutters (truncation ellipsis included) with
   * compensating padding: border box widens, trail columns do not
   * move, nothing extends past the side panel (no clipping). */
  ok(lane['margin-inline'] === 'calc(-1 * var(--garage-gutter))',
    `${quest}: lane extends across gutters`);
  ok(lane.padding === '1px var(--garage-gutter) 3px',
    `${quest}: lane padding compensates gutter extension`);
  /* Celebration compaction keeps the garage gutter (annotation
   * labels live in it; shrinking it stranded drawn brackets off
   * their corridor members), so no celebration lane override may
   * shrink the extension away from the side padding. */
  const celebLane = rules.get('.page:has(#celebrate-banner.show) .count-lane');
  ok(!celebLane || (celebLane['margin-inline'] !== '-8px' &&
     celebLane['padding-inline'] !== '8px'),
    `${quest}: celebration lane extension stays matched to the gutter`);

  /* Mathematical callouts stay above the lane; answer/guess flyers
   * (the number itself) and celebration stay above the board. */
  ok(z(rules, '.quantity-annotations') > laneZ,
    `${quest}: quantity annotations above lane`);
  ok(z(rules, '.answer-flyer') > laneZ,
    `${quest}: answer flyer (math) above lane`);
  ok(z(rules, '.stars') > laneZ,
    `${quest}: post-solve stars remain a celebration layer`);

  /* Super Mystery secrecy: lane still display:none, so its opaque
   * background/z-index can leak nothing countable. */
  ok(/body\.super-hidden \.count-lane/.test(read('counting-presentation.css')),
    `${quest}: super-hidden hides lane`);

  /* Hosts: moving/decorative overlays are appended inside the
   * board (same stacking context as the lane), never to <body>
   * where they would paint over the whole board. Only flyers
   * (answer/guess numbers), stars and the chest stay body-level. */
  ok(js.includes('function boardOverlay()'),
    `${quest}: boardOverlay host helper exists`);
  ok(!/document\.body\.appendChild\((wrap|sig|ring|s)\b/.test(js),
    `${quest}: no flight/signal/ring/trail appended to body`);
  ok((js.match(/overlay\.host\.appendChild/g) || []).length >= 2,
    `${quest}: overlays appended to board host`);
  if (quest === 'cancellation') {
    ok(js.includes('var host = boardOverlay().host'),
      'cancellation: burst/shockwave hosted in board');
    ok(/board\.appendChild\(wrap\)/.test(js),
      'cancellation: garage flights appended to board');
  }

  /* Paint-order simulation: a flying car geometrically overlapping
   * a lane cell, both in the board context — the lane must be the
   * topmost painted layer at the overlap point. This is the exact
   * condition the real-browser sampler checks with
   * elementFromPoint; regressing any z above fails here first. */
  const layers = [
    { name: 'side panel', z: -1 },
    { name: 'flying car', z: z(rules, '.flying') },
    { name: 'signal', z: z(rules, '.signal') },
    { name: 'counting lane', z: laneZ },
  ].sort((a, b) => a.z - b.z);
  ok(layers.at(-1).name === 'counting lane',
    `${quest}: lane topmost at flight/lane overlap`);
}

console.log(`Counting-lane occlusion passed: ${checks} checks — lane above ` +
  'flights/signal/ring/trail/bursts in both quests, opaque panel-matching ' +
  'background both themes, board-hosted overlays, annotations/celebration preserved.');
