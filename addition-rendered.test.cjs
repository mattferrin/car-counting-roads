const {assertNavigation}=require('./ui-contracts.cjs');
/* Addition Quest — rendered-count, CSS-transform-audit and flight tests.
 * Run:  NODE_PATH=~/workspace/cancellation-quest/node_modules node addition-rendered.test.cjs
 *
 * Three things the other suites cannot see (jsdom runs no CSS animations
 * and measures no real layout):
 *  1. Rendered counts: at every state of full playthroughs, each grid
 *     must contain exactly as many .obj nodes as its labelled count, and
 *     the DOM slots must equal the layout plan's slots, with no two
 *     objects sharing a square.
 *  2. Bottom-anchored ones: the ones row sits at y = R-1 (R =
 *     floor(total/10)+1) in BOTH pools at every state, so a one-move
 *     starts and ends on the same bottom row.
 *  3. CSS audit: no transform-animating keyframes may apply to .obj.
 *     (Regression test for the 2026-11-06 live defect: the `nudge`
 *     keyframes animate `transform` and were applied to `.obj.movable`.
 *     A CSS animation overrides the inline translate() that positions
 *     each object, so every movable object collapsed to the grid origin
 *     and stacked as one car — 26 rendered as 17, 6 as 5 — while the
 *     destination panel stayed exact. jsdom cannot run the animation,
 *     so this audit reads the stylesheet directly.) Round 3 removed the
 *     .movable invite entirely — the choice buttons carry it now — so
 *     the audit also asserts no `.movable` selector survives in the CSS
 *     and the choice-row nudge is still there, and no `.landmark`
 *     selector survives at all.
 *  4. Flight: ONE continuous spline — a single animation, sampled at
 *     equal arclength, from the source slots around the tapped choice
 *     button in a genuine loop and on into the destination slots at
 *     full size. No jumps between consecutive samples, the path passes
 *     all four sides of the button, and the arrivals keep their DOM
 *     identity in the destination grid. A ten arcs higher on the
 *     approach than a one. The button's neutral burst / shockwave fire
 *     as the group reaches the loop, and the button booms. The button
 *     is the loop WAYPOINT only: the flight ends in the destination
 *     panel, never at the button.
 *  5. Choice-row layout: one centered row of identical rectangular
 *     buttons directly under the equation card and above the panels —
 *     badge only (numeral + grouped icons), no landmark pictures,
 *     names or scenery. The row keeps a fixed 96px height at every
 *     count, so 1↔4 never moves it. Compact stack: nothing sits
 *     between the choice row and the panels, and the total badge,
 *     moved tally and progress status live below the panels, before
 *     the caption bar.
 *  6. New Mystery banner: hidden until solved, then the big banner
 *     directly under the sticky equation bar holds the only New Mystery
 *     button, in both directions and both themes.
 *  7. Badge sizes: the bigger/smaller/same badge classes render at
 *     18/12/14px — the word matches what it says.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const path = require('node:path');
const E = require('./addition-engine');
const flush = async()=>{for(let i=0;i<12;i++)await new Promise(setImmediate)};

/* ---------- CSS audit ---------- */
const CSS = fs.readFileSync(path.join(__dirname,'addition-quest.css'),'utf8')
  // Strip comments first: a comment mentioning .obj must not count as
  // a rule selecting .obj (it sits directly above .arrival-burst).
  .replace(/\/\*[\s\S]*?\*\//g, '');
function keyframesBody(css, name) {
  const start = css.indexOf('@keyframes ' + name);
  if (start < 0) return null;
  let i = css.indexOf('{', start), depth = 0;
  for (let j = i; j < css.length; j++) {
    if (css[j] === '{') depth++;
    else if (css[j] === '}') { depth--; if (depth === 0) return css.slice(i + 1, j); }
  }
  return null;
}
function animationNames(decls) {
  const names = [];
  const m = decls.match(/animation\s*:\s*([^;]+)/);
  if (m) names.push(m[1].trim().split(/\s+/)[0]);
  const m2 = decls.match(/animation-name\s*:\s*([^;]+)/);
  if (m2) names.push(...m2[1].split(',').map(s => s.trim()));
  return names;
}
{
  const nudge = keyframesBody(CSS, 'nudge');
  assert(nudge && /transform\s*:/.test(nudge), 'test sanity: nudge keyframes animate transform');
  // Every rule that selects .obj and sets an animation must reference
  // keyframes that do NOT animate transform.
  const ruleRe = /([^{}@]+)\{([^{}]*)\}/g;
  let m, objAnimations = [];
  while ((m = ruleRe.exec(CSS))) {
    if (m[1].includes('.obj')) {
      for (const name of animationNames(m[2])) objAnimations.push({ sel: m[1].trim(), name });
    }
  }
  assert(objAnimations.length === 0,
    `no .obj rule may animate at all now — the movable invite moved to the choice buttons, found: ${objAnimations.map(a => a.sel + ' ' + a.name).join(', ')}`);
  // The movable invite is gone entirely: no .movable selector survives.
  assert(!/\.movable/.test(CSS), 'no .movable selector in the stylesheet (choice buttons carry the invite now)');
  // ...and the choice buttons do carry it: the row nudge still animates.
  assert(/\.choice-row\.nudge\s*\{[^}]*animation:\s*nudge/.test(CSS), 'choice row still nudges on the first move');
  // No landmark rules survive in the addition stylesheet at all.
  assert(!/\.landmark/.test(CSS), 'no .landmark selector in the stylesheet');
  // The choice row, badge and history rules are all present.
  assert(/\.choice-row\s*\{[^}]*display:\s*flex/.test(CSS), 'choice row is a flex row');
  assert(/\.choice-btn\s*\{[^}]*flex:\s*0 1 84px/.test(CSS), 'choice button is 84px');
  assert(/\.choice-num\s*\{[^}]*font-size:\s*20px/.test(CSS), 'badge numeral is 20px');
  assert(/\.history-line\s*\{/.test(CSS), 'history lines are styled');
  assert(CSS.includes('body[data-audio="loading"] .choice-row'), 'loading gate hides the choice row');
  assert(CSS.includes('body.super-hidden .choice-row'), 'super mode hides the choice row');
  assert(CSS.includes('body.super-hidden .history .history-star'), 'history star hides in super mode too');
}

/* ---------- jsdom boot (stubbed clientWidth so transforms are real) ---------- */
function boot(a, b, theme, reduced = true) {
  const q = `?a=${a}&b=${b}` + (theme ? `&theme=${theme}` : '');
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname,'addition-quest.html'),'utf8'),
    { url: `https://example.org/${q}`, runScripts: 'outside-only' });
  const w = dom.window, pending = [], watchdogs = [], anims = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  // iPhone portrait: the loop-radius clamp and the flight geometry are
  // viewport-aware, so the tests run in the real viewport.
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.matchMedia = () => ({ matches: reduced });
  w.HTMLElement.prototype.animate = function (kf, opts) {
    anims.push({ el: this, kf, opts });
    return { finished: Promise.resolve() };
  };
  const timer = w.setTimeout.bind(w);
  w.setTimeout = (f, ms) => ms === 8000 ? (watchdogs.push(f), 0) : timer(f, ms);
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); } };
  for (const id of ['left-grid', 'right-grid']) {
    Object.defineProperty(w.document.getElementById(id), 'clientWidth', { value: 250, configurable: true });
  }
  for (const name of ['addition-engine.js','addition-layout.js','theme-switch.js','prediction-engine.js','addition-moves.js','addition-quest.js']) {
    w.eval(fs.readFileSync(path.join(__dirname,name),'utf8'));
  }
  return { w, pending, watchdogs, anims, close: () => dom.window.close() };
}
async function settle(t, errors) {
  for (let i = 0; i < 40 && !['ready','complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush(); const u = t.pending.shift(); if (u) (errors ? u.onerror : u.onend)();
  }
  await flush();
  assert(['ready','complete'].includes(t.w.document.body.dataset.phase));
}

/* The counting path: move 1 (always offered) until the source is
 * empty. Addition has no guided mode left — every known level offers
 * the strategic choices — so playthroughs that used to follow the
 * guided engine moves now follow this path, and the layout plan is
 * checked against its states. */
function countingSol(sol) {
  const states = [{ left: sol.a, right: sol.b, moved: 0 }];
  let left = sol.a, right = sol.b;
  for (let i = 0; i < sol.small; i++) {
    if (sol.sourceSide === 'left') { left -= 1; right += 1; }
    else { right -= 1; left += 1; }
    states.push({ left, right, moved: 1 });
  }
  return Object.assign({}, sol, { moves: Array(sol.small).fill(1), states });
}

/* ---------- rendered counts + slots + bottom-anchored ones ---------- */
function assertRendered(t, sol, step) {
  const d = t.w.document;
  const L = t.w.AdditionLayout;
  const plan = L.plan(sol, step);
  const R = Math.floor(sol.total / 10) + 1;
  assert.equal(plan.rows, R, `plan rows == ${R} at step ${step} of ${sol.a}+${sol.b}`);
  for (const side of ['left','right']) {
    const grid = d.querySelector('#' + side + '-grid');
    const nodes = Array.from(grid.querySelectorAll('.obj'));
    const st = sol.states[step];
    assert.equal(nodes.length, st[side],
      `rendered count ${side} == ${st[side]} at step ${step} of ${sol.a}+${sol.b}`);
    assert.equal(+d.querySelector('#' + side + '-num').textContent, st[side]);
    const domSlots = nodes.map(n => `${n.dataset.x},${n.dataset.y}`).sort();
    // Array.from: plan comes from the jsdom realm, whose Array has a
    // different prototype — deepStrictEqual would fail a cross-realm
    // array on prototypes alone, so materialise it in this realm.
    const planSlots = Array.from(plan[side], o => `${o.x},${o.y}`).sort();
    assert.deepEqual(domSlots, planSlots,
      `DOM slots == plan slots ${side} at step ${step} of ${sol.a}+${sol.b}`);
    assert.equal(new Set(domSlots).size, nodes.length,
      `distinct slots ${side} at step ${step} of ${sol.a}+${sol.b}`);
    const trs = nodes.map(n => n.style.transform);
    assert.equal(new Set(trs).size, nodes.length,
      `distinct transforms ${side} at step ${step} of ${sol.a}+${sol.b} (no stacked objects)`);
    // Ones live on the bottom row (DOM order is canonical, so the tail
    // of each pool's list is its ones).
    const tenCount = Math.floor(st[side] / 10) * 10;
    nodes.forEach((n, j) => {
      if (j >= tenCount) {
        assert.equal(+n.dataset.y, R - 1,
          `ones on bottom row y=${R - 1}, ${side} node ${j} at step ${step} of ${sol.a}+${sol.b}`);
      }
    });
  }
}

function translateOf(frame) {
  const m = /translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)/.exec(frame.transform || '');
  return m ? [parseFloat(m[1]), parseFloat(m[2])] : [0, 0];
}
function stepSizes(frames) {
  const pts = frames.map(translateOf);
  const steps = [];
  for (let i = 1; i < pts.length; i++) steps.push(Math.hypot(pts[i][0] - pts[i-1][0], pts[i][1] - pts[i-1][1]));
  return steps;
}
/* One continuous spline: many evenly spaced keyframes, full size,
 * never fading, no jump between consecutive samples, passing all four
 * sides of the button's centre (the loop is required for the two
 * far sides — the source and destination sit on the near side), and
 * ending in the destination slots. In jsdom the wrapper starts at
 * (0,0) — every rect is zero — so the keyframe translates are absolute
 * page coords and the first keyframe must be (0,0). */
function assertSpline(frames, cx, cy, end, what) {
  assert(frames.length >= 20, `${what}: spline sampled into ${frames.length} keyframes`);
  const scales = frames.map(f => {
    const m = /scale\(([\d.]+)\)/.exec(f.transform || '');
    return m ? parseFloat(m[1]) : 1;
  });
  assert(scales.every(s => s === 1), `${what}: flight stays full size, got ${[...new Set(scales)]}`);
  assert(frames.every(f => f.opacity === 1), `${what}: flight never fades`);
  const steps = stepSizes(frames);
  const sorted = [...steps].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const max = Math.max(...steps);
  assert(max <= 2 * median, `${what}: no jump between samples (max step ${max.toFixed(1)} vs median ${median.toFixed(1)})`);
  const pts = frames.map(translateOf);
  const quads = new Set(pts.map(([x, y]) => (x >= cx ? 1 : 0) + (y >= cy ? 2 : 0)));
  assert.equal(quads.size, 4, `${what}: path visits all four sides of the button centre`);
  const first = pts[0];
  assert(Math.abs(first[0]) < 1.5 && Math.abs(first[1]) < 1.5, `${what}: spline starts at the source slots`);
  const last = pts[pts.length - 1];
  assert(Math.abs(last[0] - end[0]) < 1.5 && Math.abs(last[1] - end[1]) < 1.5,
    `${what}: spline ends in the destination slots (${last.map(v => v.toFixed(1))} vs ${end})`);
}
/* The centre of the destination slots for move `step` (the layout
 * plan's slots, in the stubbed 250px-wide grid), so the spline's end
 * can be checked against the real slots. */
function destCentre(t, sol, step, side) {
  const L = t.w.AdditionLayout;
  const moving = Array.from(L.movingIds(sol, step));
  const plan = L.plan(sol, step + 1);
  const slots = plan[side].filter(p => moving.includes(p.id));
  const cellW = 250 / 10, rowH = Math.max(22, cellW * 0.65 + 10);
  const xs = slots.map(p => p.x), ys = slots.map(p => p.y);
  return [((Math.min(...xs) + Math.max(...xs) + 1) / 2) * cellW,
    ((Math.min(...ys) + Math.max(...ys)) / 2) * rowH + (rowH - 8) / 2];
}
/* The waypoint burst fires mid-flight (on a timer at the loop's
 * arclength fraction), so poll for it in real time — then the boom
 * class must still be present (it is removed 550ms later). */
async function waitForBurst(t, ms = 2500) {
  const d = t.w.document;
  for (let i = 0; i < ms / 100; i++) {
    if (d.querySelector('.page .burst')) return true;
    await new Promise(r => setTimeout(r, 100));
  }
  return !!d.querySelector('.page .burst');
}
function flyingAnims(t) {
  return t.anims.filter(a => a.el.classList && a.el.classList.contains('flying'));
}

(async () => {
  let checks = 0;
  // Rendered counts at every state, both directions, both themes.
  // The boot URL carries no level, so these all play at the default
  // (Medium) level: strategic choices, driven here by tapping the
  // always-offered 1 until the source is empty, so every
  // intermediate state is checked.
  for (const [a, b, theme] of [[47,26,'cars'],[47,26,'mermaids'],[26,47,'cars'],[30,30,'cars'],[69,4,'cars'],[4,69,'cars'],[100,47,'cars']]) {
    const t = boot(a, b, theme), d = t.w.document;
    await settle(t);
    const sol = E.solve(a, b);
    const counting = countingSol(sol);
    assertRendered(t, counting, 0); checks++;
    assert.equal(Number(d.querySelector('.choice-btn').dataset.choiceK), 1, 'strategic: the first button is the always-offered 1');
    assert(d.querySelectorAll('button.choice-btn').length >= 1, 'strategic: choice buttons are offered');
    assert.equal(d.querySelectorAll('.landmark').length, 0, 'no landmark elements anywhere');
    // New Mystery banner: hidden until solved, in both directions and
    // both themes.
    assert(d.querySelector('#celebrate-banner').hidden, 'banner hidden before completion');
    assert(d.querySelector('#new-mystery').hidden, 'New Mystery hidden before completion');
    for (let i = 0; i < sol.small; i++) {
      d.querySelector('.choice-btn').click();
      await settle(t);
      assertRendered(t, counting, i + 1); checks++;
      assert.equal(+d.querySelector('#left-num').textContent, counting.states[i + 1].left);
      assert.equal(+d.querySelector('#right-num').textContent, counting.states[i + 1].right);
    }
    assert.equal(d.querySelector('#eq-q').textContent, String(sol.answer));
    assert.equal(d.querySelector('#celebrate-banner').hidden, false, 'banner shown after completion');
    assert(d.querySelector('#celebrate-banner').classList.contains('show'));
    assert.equal(d.querySelector('#new-mystery').hidden, false);
    t.close();
  }
  // One-move starts and ends on the same bottom row (47+26, first
  // one-move of the counting path: the last source object, id 72,
  // moves from the right ones row to the next free ones square).
  {
    const t = boot(47, 26), d = t.w.document;
    await settle(t);
    const sol = E.solve(47, 26), L = t.w.AdditionLayout;
    const counting = countingSol(sol);
    const R = Math.floor(sol.total / 10) + 1;
    const moving = Array.from(L.movingIds(counting, 0));
    assert.deepEqual(moving, [72]);
    const before = L.plan(counting, 0), after = L.plan(counting, 1);
    const from = before.right.find(o => o.id === 72), to = after.left.find(o => o.id === 72);
    assert.equal(from.y, R - 1, 'one-move starts on the bottom row');
    assert.equal(to.y, R - 1, 'one-move ends on the bottom row');
    assert.equal(to.x, 7, 'one-move lands in the next free ones square');
    checks++; t.close();
  }
  // Spline builder, unit level: the same geometry for a ten and a one.
  // Both are one continuous curve that loops the button once and
  // ends in the destination slots; the ten arcs higher on the approach.
  {
    const t = boot(47, 26), d = t.w.document;
    await settle(t);
    const S = t.w.AdditionQuestSpline;
    assert(S, 'spline builder exposed for tests');
    const start = [100, 400];
    const rect = { left: 250, top: 350, width: 95, height: 104 };
    const dest = [500, 400];
    const cx = 297.5, cy = 402; // the button's centre
    const R = S.loopRadius(rect);
    function checkPath(path, amount) {
      const samples = Array.from(path.samples);
      assert(samples.length >= 20, `spline(${amount}): ${samples.length} samples`);
      assert(Math.abs(samples[0][0] - start[0]) < 0.5 && Math.abs(samples[0][1] - start[1]) < 0.5,
        `spline(${amount}): starts at the source`);
      const last = samples[samples.length - 1];
      assert(Math.abs(last[0] - dest[0]) < 0.5 && Math.abs(last[1] - dest[1]) < 0.5,
        `spline(${amount}): ends at the destination`);
      const steps = [];
      for (let i = 1; i < samples.length; i++) steps.push(Math.hypot(samples[i][0] - samples[i-1][0], samples[i][1] - samples[i-1][1]));
      const sorted = [...steps].sort((a, b) => a - b);
      assert(Math.max(...steps) <= 2 * sorted[Math.floor(sorted.length / 2)],
        `spline(${amount}): no jump between samples`);
      // The loop region: samples near the button cover all four sides.
      const loopPts = samples.filter(p => Math.hypot(p[0] - cx, p[1] - cy) <= R + 6);
      const quads = new Set(loopPts.map(([x, y]) => (x >= cx ? 1 : 0) + (y >= cy ? 2 : 0)));
      assert.equal(quads.size, 4, `spline(${amount}): loop visits all four sides of the button`);
      assert(path.loopFraction > 0.15 && path.loopFraction < 0.65,
        `spline(${amount}): loop starts ${path.loopFraction.toFixed(2)} of the way along`);
      // Approach lift: the highest point before the first loop sample.
      const firstLoop = samples.findIndex(p => Math.hypot(p[0] - cx, p[1] - cy) <= R + 6);
      return Math.min(...samples.slice(0, firstLoop).map(p => p[1]));
    }
    const tenMinY = checkPath(S.buildSplinePath(start, rect, dest, 10), 10);
    const oneMinY = checkPath(S.buildSplinePath(start, rect, dest, 1), 1);
    assert(tenMinY < 350, `ten approach arcs high (min y ${tenMinY.toFixed(1)})`);
    assert(oneMinY > 370, `one approach stays flat (min y ${oneMinY.toFixed(1)})`);
    assert(oneMinY - tenMinY > 20, `ten arcs ${Math.round(oneMinY - tenMinY)}px higher than one on the approach`);
    checks++; t.close();
  }
  // Flight: ONE continuous spline — a single animation, no jumps, a
  // genuine loop around the tapped choice button, landing full-size in
  // the destination slots. Ten-move via the 10 choice button (35+45,
  // where 10 is offered first; the source is the left side).
  // The button is the loop waypoint only: the flight ends in the
  // destination panel, and the burst at the loop is the one neutral set.
  {
    const t = boot(35, 45, undefined, false), d = t.w.document;
    await settle(t);
    const sol = E.solve(35, 45);
    const btn = Array.from(d.querySelectorAll('.choice-btn')).find(b => b.dataset.choiceK === '10');
    assert(btn, 'choice button for 10 renders');
    assert.equal(Number(btn.dataset.choiceK), 10, 'choice button shows the ten move');
    btn.getBoundingClientRect = () => ({
      left: 40, top: 500, width: 95, height: 104,
      right: 135, bottom: 604, x: 40, y: 500, toJSON: () => ({}),
    });
    const tenIds = Array.from(t.w.AdditionLayout.movingIds(sol, 0));
    const tenNodes = Array.from(d.querySelectorAll('#left-grid .obj'))
      .filter(n => tenIds.includes(Number(n.dataset.id)));
    assert.equal(tenNodes.length, 10, 'ten moving nodes before the first move');
    t.anims.length = 0;
    btn.click();
    // Checked before the flush: once the (stubbed, instantly-resolved)
    // flight ends the phase advances to narrating and the status
    // becomes 'Listen to the count…'. During the flight the status
    // names the move, not a place.
    assert.equal(d.querySelector('#progress-status').textContent, 'Watch them move over…',
      'progress status reports the move while it flies');
    await flush();
    const flyAnims = flyingAnims(t);
    assert.equal(flyAnims.length, 1, 'ten-move: ONE flight animation, not three phases');
    assert.equal(flyAnims[0].opts.duration, 1300, 'spline runs 1300ms');
    assert.equal(flyAnims[0].opts.delay, 260, '260ms telegraph before the spline');
    assert.equal(flyAnims[0].opts.easing, 'linear', 'steady speed along the spline');
    // The button's centre is (87, 552) in the mocked iPhone-portrait
    // rect; the spline must loop it and end in the destination slots.
    assertSpline(flyAnims[0].kf, 87, 552, destCentre(t, sol, 0, 'right'), 'button ten-move spline');
    // The burst fires as the group reaches the loop, mid-flight.
    assert(await waitForBurst(t), 'button waypoint bursts mid-flight');
    const bursts = Array.from(d.querySelectorAll('.page .burst'));
    assert(bursts.length === 14, 'button waypoint bursts 14 sparks');
    assert(bursts.some(s => s.textContent === '💥'), 'ten-move loop burst is the big neutral set');
    assert(d.querySelector('.page .shockwave'), 'button waypoint has a shockwave ring');
    assert(btn.classList.contains('boom'), 'button booms at the waypoint');
    await settle(t);
    tenNodes.forEach(n => assert.equal(n.parentElement.id, 'right-grid',
      'button ten-move arrivals kept their identity'));
    assert.equal(+d.querySelector('#left-num').textContent, 25);
    assert.equal(+d.querySelector('#right-num').textContent, 55);
    checks++; t.close();
  }
  // One-move via the 1 choice button (always offered): the same
  // single spline, and the one still lands in the next free ones
  // square. The first one-move of the counting path moves the last
  // source object, id 72.
  {
    const t = boot(47, 26, undefined, false), d = t.w.document;
    await settle(t);
    const sol = E.solve(47, 26);
    const counting = countingSol(sol);
    const btn = d.querySelector('.choice-btn');
    assert.equal(Number(btn.dataset.choiceK), 1, 'first choice button shows the one move (1 is always offered)');
    btn.getBoundingClientRect = () => ({
      left: 250, top: 600, width: 80, height: 100,
      right: 330, bottom: 700, x: 250, y: 600, toJSON: () => ({}),
    });
    const oneIds = Array.from(t.w.AdditionLayout.movingIds(counting, 0));
    assert.deepEqual(oneIds, [72]);
    const oneNode = Array.from(d.querySelectorAll('#right-grid .obj'))
      .find(n => Number(n.dataset.id) === 72);
    assert(oneNode, 'a moving one exists');
    t.anims.length = 0;
    btn.click();
    await flush();
    const flyAnims = flyingAnims(t);
    assert.equal(flyAnims.length, 1, 'one-move: ONE flight animation');
    assert.equal(flyAnims[0].opts.duration, 1300, 'one-move spline runs 1300ms');
    // The button centre is (290, 650); the spline loops it and ends
    // in the next free ones square.
    assertSpline(flyAnims[0].kf, 290, 650, destCentre(t, counting, 0, 'left'), 'button one-move spline');
    assert(await waitForBurst(t), 'button waypoint bursts mid-flight');
    const bursts = Array.from(d.querySelectorAll('.page .burst'));
    assert(bursts.some(s => s.textContent === '✨'), 'one-move loop burst is the small neutral set');
    assert(!bursts.some(s => s.textContent === '💥'), 'one-move loop burst has no big smash');
    await settle(t);
    assert.equal(oneNode.parentElement.id, 'left-grid', 'button one-move arrival kept its identity');
    assert.equal(+d.querySelector('#left-num').textContent, 48);
    assert.equal(+d.querySelector('#right-num').textContent, 25);
    checks++; t.close();
  }
  // Choice-row layout: one centered row of identical rectangular
  // buttons directly under the equation card and above the panels —
  // badge only, no landmark pictures, names or scenery. The row keeps
  // a fixed 96px height at every count. Compact stack: the row sits
  // directly above the panels, and the total badge, moved tally and
  // progress status live below the panels, before the caption bar.
  {
    const row = /\.choice-row\s*\{[^}]*\}/.exec(CSS)[0];
    assert(/display:\s*flex/.test(row), 'choice row is a flex row');
    assert(/justify-content:\s*center/.test(row), 'choice row is centered');
    assert(/gap:\s*8px/.test(row), 'choice row gaps are 8px');
    assert(/height:\s*96px/.test(row), 'choice row reserves a fixed 96px');
    const btn = /\.choice-btn\s*\{[^}]*\}/.exec(CSS)[0];
    assert(/flex:\s*0 1 84px/.test(btn), 'choice button is 84px, shrinkable to 78px at 360px');
    assert(/height:\s*96px/.test(btn), 'choice button is 96px tall');
    assert(/border-radius:\s*16px/.test(btn), 'choice button is a rounded rectangle, not a circle');
    assert(!CSS.includes('choice-pulse'), 'the infinite scale pulse is gone');
    assert(CSS.includes('choice-glow'), 'the glow-only pulse replaces it');
    const num = /\.choice-num\s*\{[^}]*\}/.exec(CSS)[0];
    assert(/font-size:\s*20px/.test(num), 'badge numeral is 20px');
    assert(!CSS.includes('.landmark-strip') && !CSS.includes('.landmark'),
      'addition-quest.css carries no landmark rules at all');
    for (const theme of ['cars', 'mermaids']) {
      const t = boot(47, 26, theme), dd = t.w.document;
      await settle(t);
      assert.equal(dd.querySelectorAll('#choice-row').length, 1, `${theme}: exactly one choice row`);
      assert.equal(dd.querySelectorAll('.landmark, .landmark-strip').length, 0, `${theme}: no landmark elements or strips`);
      assert.equal(dd.querySelectorAll('#landmarks-above, #landmarks-below').length, 0, `${theme}: no landmark strip ids`);
      // DOM order: equation bar, banner, choice row, panels, captions.
      const order = Array.from(dd.querySelectorAll('.eqbar, #celebrate-banner, #choice-row, .quantities, .caption-bar'))
        .map(n => n.id === 'choice-row' ? 'choice-row' : n.id === 'celebrate-banner' ? 'banner'
          : n.id === 'captions' ? 'caption-bar' : n.classList.contains('eqbar') ? 'eqbar' : 'quantities');
      assert.deepEqual(order, ['eqbar', 'banner', 'choice-row', 'quantities', 'caption-bar'],
        `${theme}: choice row sits above the panels in order`);
      // Compact stack: the choice row directly precedes the panels,
      // and the status lines live below the panels, before the caption.
      assert.equal(dd.querySelector('.quantities').previousElementSibling.id, 'choice-row',
        `${theme}: choice row immediately precedes the panels`);
      const statusOrder = Array.from(dd.querySelectorAll('#total-badge, #moved-tally, #progress-status, #captions'))
        .map(n => n.id);
      assert.deepEqual(statusOrder, ['total-badge', 'moved-tally', 'progress-status', 'captions'],
        `${theme}: total badge, moved tally and progress status live below the panels`);
      assert.equal(dd.querySelector('#total-badge').textContent, 'Total stays the same',
        `${theme}: total badge states conservation without naming the total`);
      assertNavigation(dd);
      t.close();
    }
    checks++;
  }
  // Badge sizes: the word matches what it says — bigger is bigger.
  {
    const bigger = /\.size-badge\.bigger\s*\{[^}]*?font-size:\s*([\d.]+)px/.exec(CSS);
    const smaller = /\.size-badge\.smaller\s*\{[^}]*?font-size:\s*([\d.]+)px/.exec(CSS);
    const same = /\.size-badge\.same\s*\{[^}]*?font-size:\s*([\d.]+)px/.exec(CSS);
    assert(bigger && smaller && same, 'badge size classes declared in the stylesheet');
    assert(+bigger[1] >= 17 && +smaller[1] <= 12,
      `bigger ${bigger[1]}px vs smaller ${smaller[1]}px — unmistakably different`);
    assert(+smaller[1] < +same[1] && +same[1] < +bigger[1],
      `same ${same[1]}px sits between smaller ${smaller[1]}px and bigger ${bigger[1]}px`);
    checks++;
  }
  console.log(`Rendered: ${checks} cases passed; rendered counts == labelled counts at every state, ones bottom-anchored in both pools, no transform animation on .obj and no .movable left, one continuous spline flight per move (no jumps, genuine loop, neutral burst at the loop, flatter one-move arc), one centered choice row above the panels, status lines below the panels, banner placement, badge sizes.`);
})().catch(e => { console.error(e); process.exitCode = 1; });
