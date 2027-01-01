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
 *  4. Flight: the direct arc is a budget by move size — one short
 *     arc for every move (ones, tens and hundreds alike: the same
 *     path shape, scaled for distance and size), three keyframes,
 *     source -> lifted mid -> destination slots at full size, never
 *     fading, never looping around the tapped button. The burst fires
 *     once, at arrival — no waypoint burst mid-flight. The arrivals
 *     keep their DOM identity, and the roll is slaved to the flight.
 *     identity in the destination grid. A ten arcs higher on the
 *     approach than a one. The button's neutral burst / shockwave fire
 *     as the group reaches the loop, and the button booms — the loop's
 *     companion only, so direct arcs have no waypoint burst. The
 *     button is the loop WAYPOINT only: the flight ends in the
 *     destination panel, never at the button. Anticipation runs
 *     concurrently inside the telegraph: one non-countable signal pulse
 *     from the button to the source objects (never for 1-moves or
 *     auto-demo) and a destination ring over the already-computed
 *     slots (regroup style over the forming ten's ones-row slots).
 *     Counts roll by place digit during the flight (rollDigits), and a
 *     regroup is a visible composition event after landing — the
 *     survivor preview never pre-forms the ten. Reduced motion is a
 *     real no-motion variant: zero flight/signal animations, instant
 *     swap, static highlight until the next tap.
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
const {seedQuest, installVirtualTime} = require('./quest-test-harness.cjs');
const flush = async()=>{for(let i=0;i<12;i++)await new Promise(setImmediate)};

/* ---------- CSS audit ---------- */
/* The audit covers the quest's own cascade: addition-quest.css plus
 * quest-shared.css (the single-source shared sheet both quest pages
 * link immediately after their quest sheet, where the formerly
 * duplicated quest rules now live). */
const CSS = (fs.readFileSync(path.join(__dirname,'addition-quest.css'),'utf8') + '\n' +
  fs.readFileSync(path.join(__dirname,'quest-shared.css'),'utf8'))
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
  assert(/\.choice-num\s*\{[^}]*font-size:\s*22px/.test(CSS), 'badge numeral is 22px');
  assert(!/\.history/.test(CSS), 'no equation-history styling (simplified gameplay)');
  assert(CSS.includes('body[data-audio="loading"] .choice-row'), 'loading gate hides the choice row');
  assert(CSS.includes('body.super-hidden .choice-row'), 'super mode hides the choice row');
}

/* ---------- jsdom boot (stubbed clientWidth so transforms are real) ---------- */
function boot(a, b, theme, reduced = true) {
  const q = theme ? `?theme=${theme}` : '';
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname,'addition-quest.html'),'utf8'),
    { url: `https://example.org/test/addition-quest.html${q}`, runScripts: 'outside-only' });
  const w = dom.window, pending = [], watchdogs = [], anims = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  // iPhone portrait: the loop-radius clamp and the flight geometry are
  // viewport-aware, so the tests run in the real viewport.
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.matchMedia = () => ({ matches: reduced });
  w.HTMLElement.prototype.animate = function (kf, opts) {
    /* For a road unit, capture its source centre at call time —
     * the wrap's remembered rect plus the unit's style offsets,
     * exactly as startBeatFlight computes `from` — because by
     * the time a test inspects the flight the unit may already
     * have landed and left the wrap. */
    let startCentre = null;
    const wrap = this.parentElement;
    if (wrap && wrap.__docRect) {
      startCentre = [
        wrap.__docRect.left - (w.scrollX || 0) + parseFloat(this.style.left) + parseFloat(this.style.width) / 2,
        wrap.__docRect.top - (w.scrollY || 0) + parseFloat(this.style.top) + parseFloat(this.style.height) / 2,
      ];
    }
    anims.push({ el: this, kf, opts, startCentre,
      inFlying: !!(this.classList && (this.classList.contains('flying') ||
        (this.closest && this.closest('.flying')))) });
    return { finished: Promise.resolve() };
  };
  const vt = installVirtualTime(w); // production durations, virtual clock
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); } };
  for (const id of ['left-grid', 'right-grid']) {
    Object.defineProperty(w.document.getElementById(id), 'clientWidth', { value: 250, configurable: true });
  }
  w.__questProfile = 'default';
  seedQuest(w, {path:'/test/', quest:'addition', range:{lower:10,upper:50},
    active:{operation:'addition', a, b, mode:null}});
  for (const name of ['profiles.js','quest-range.js','addition-engine.js','cancellation-engine.js','addition-layout.js','theme-switch.js','prediction-engine.js','addition-moves.js','quest-geometry.js','pattern-victories.js','quest-progression.js','pattern-units.js', 'pattern-state.js', 'pattern-play.js','power-of-ten.js','counting-plan.js','counting-numbers.js','counting-presentation.js','quest-songs.js', 'quest-audio.js','road-motion.js','road-transit.js','quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js','addition-quest.js']) {
    w.eval(fs.readFileSync(path.join(__dirname,name),'utf8'));
  }
  return { w, pending, watchdogs, anims, vt, close: () => dom.window.close() };
}
async function settle(t, errors) {
  for (let i = 0; i < 4000 && !['ready','complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush(); const u = t.pending.shift(); if (u) (errors ? u.onerror : u.onend)();
    await t.vt.advance(100);
  }
  await flush();
  assert(['ready','complete'].includes(t.w.document.body.dataset.phase));
}
/* Pump virtual time + speech until the game rests at the wanted
 * phase — the auto path and the regroup hold have real production
 * sleeps (150ms inter-move beat, 200ms/120ms regroup hold) that
 * settle()'s setImmediate loop cannot wait out. */
async function driveTo(t, want, maxMs = 120000) {
  for (let elapsed = 0; elapsed < maxMs; elapsed += 100) {
    await t.vt.advance(100);
    const u = t.pending.shift();
    if (u) u.onend();
    await flush();
    const phase = t.w.document.body.dataset.phase;
    if (want ? phase === want : (phase === 'ready' || phase === 'complete')) return phase;
  }
  throw new Error('Quest failed to settle: ' + t.w.document.body.dataset.phase);
}
function guess(t, str) {
  const d = t.w.document;
  d.querySelector('#i-know').click();
  for (const ch of str) d.querySelector(`.keypad-key[data-digit="${ch}"]`).click();
  d.querySelector('.keypad-key[data-digit="ok"]').click();
}

/* The counting path: move 1 (always offered) until the source is
 * empty. Addition has no guided mode left — every parent range offers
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
/* The shared road convoy: one animation per travelling unit,
 * sampled along its road route (source -> lane -> arch -> parking
 * slot), never fading, full size at both ends. Keyframes carry
 * centre-to-centre deltas from each unit's own source slot, so a
 * landing is recovered as source centre + final delta — the same
 * plan-derived geometry the controller flies from (the wrap's
 * remembered rect plus the unit's style offsets, mirroring
 * startBeatFlight). The mean landing must equal the destination
 * slots centre. Bounded stagger: every unit finishes inside the
 * beat budget (delay + duration <= budget). */
function startCentre(anim) {
  if (anim.startCentre) return anim.startCentre;
  const node = anim.el;
  const wrap = node && node.parentElement;
  if (!wrap || !wrap.__docRect) return [0, 0];
  return [
    wrap.__docRect.left + parseFloat(node.style.left) + parseFloat(node.style.width) / 2,
    wrap.__docRect.top + parseFloat(node.style.top) + parseFloat(node.style.height) / 2,
  ];
}
function assertRoadConvoy(anims, end, budget, what) {
  assert(anims.length >= 1, `${what}: at least one travelling unit`);
  const landings = anims.map(anim => {
    const frames = anim.kf;
    assert(frames.length >= 3, `${what}: road route is sampled keyframes`);
    assert(frames.every(f => f.opacity == null || f.opacity === 1),
      `${what}: road travel never fades`);
    const first = translateOf(frames[0]);
    assert(Math.abs(first[0]) < 1.5 && Math.abs(first[1]) < 1.5,
      `${what}: road travel starts at the source slots`);
    const scales = frames.map(f => {
      const m = /scale\(([\d.]+)\)/.exec(f.transform || '');
      return m ? parseFloat(m[1]) : 1;
    });
    assert(scales[0] === 1 && scales[scales.length - 1] === 1,
      `${what}: road travel starts and ends at full size`);
    assert(anim.opts.delay >= 0 && anim.opts.delay + anim.opts.duration <= budget + 0.001,
      `${what}: unit finishes inside the ${budget}ms beat budget`);
    const start = startCentre(anim);
    const last = translateOf(frames[frames.length - 1]);
    return [start[0] + last[0], start[1] + last[1]];
  });
  const mean = [0, 1].map(i =>
    landings.reduce((sum, p) => sum + p[i], 0) / landings.length);
  assert(Math.abs(mean[0] - end[0]) < 1.5 && Math.abs(mean[1] - end[1]) < 1.5,
    `${what}: convoy parks in the destination slots (${mean.map(v => v.toFixed(1))} vs ${end})`);
}
/* The centre of the destination slots for move `step` (the layout
 * plan's slots, in the stubbed 250px-wide grid), so the flight's end
 * can be checked against the real slots. Slots sit centred in their
 * row (SLOT_DY = 4px of the 8px slack above them), like production. */

/* Stacked display projection (mirrors addition-quest.js): each
 * garage compacts to the rows held; the bottom (right) garage is
 * mirrored so its ones row sits at the seam edge. */
function displayPos(side, count, layoutRows, pos) {
  let dy = pos.y === layoutRows - 1 ? Math.floor(count / 10) : pos.y;
  const rows = Math.max(1, Math.floor(count / 10) + (count % 10 ? 1 : 0));
  if (side === 'right') dy = rows - 1 - dy;
  // Exact completions clamp into the destination grid (staging
  // lands on the row being completed, never one row outside it).
  dy = Math.max(0, Math.min(rows - 1, dy));
  return { id: pos.id, x: pos.x, y: dy };
}
function destCentre(t, sol, step, side) {
  const L = t.w.AdditionLayout;
  const moving = Array.from(L.movingIds(sol, step));
  const plan = L.plan(sol, step + 1);
  const count = plan[side].length;
  const slots = plan[side].filter(p => moving.includes(p.id))
    .map(p => displayPos(side, count, plan.rows, p));
  const labelRows = side === 'left' && count % 10 ? [Math.floor(count / 10)] : [];
  const box = t.w.QuestGeometry.create(250, 'cars', { onesLabelRows: labelRows }).bounds(slots);
  return [box.left + box.width / 2, box.top + box.height / 2];
}
function flyingAnims(t) {
  return t.anims.filter(a => a.inFlying);
}
/* Production counting TIMING delays the first flight beat; advance
 * virtual time (bounded) until the flight exists. */
async function waitUntil(t, predicate, label) {
  for (let elapsed = 0; elapsed < 12000 && !predicate(); elapsed += 25) {
    await t.vt.advance(25);
  }
  assert(predicate(), label);
}
async function waitFlights(t, n) {
  for (let elapsed = 0; elapsed < 8000 && flyingAnims(t).length < n; elapsed += 25) {
    await t.vt.advance(25);
  }
  return flyingAnims(t);
}

(async () => {
  let checks = 0;
  // Rendered counts at every state, both directions, both themes.
  // The seeded parent range is 10–50 (the migrated Medium range):
  // strategic choices, driven here by tapping the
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
  // Stacked display projection: logical dataset rows are unchanged,
  // but each garage compacts to the rows it holds — top garage ones
  // on the lowest display row (seam edge), bottom garage mirrored
  // so its ones row is highest (seam edge), tens below. Objects in
  // one logical row share a display y centred on a geometry row.
  for (const theme of ['cars', 'mermaids']) {
    const t = boot(47, 26, theme), d = t.w.document;
    await settle(t);
    const geometry = t.w.QuestGeometry.create(250, theme);
    const rowTops = new Set();
    for (let y = 0; y < 12; y++) rowTops.add(geometry.slot(0, y).top.toFixed(2));
    // The top garage's ones row carries the label gap below its tens.
    const labelled = t.w.QuestGeometry.create(250, theme, { onesLabelRows: [4] });
    for (let y = 0; y < 12; y++) rowTops.add(labelled.slot(0, y).top.toFixed(2));
    for (const side of ['left', 'right']) {
      const nodes = Array.from(d.querySelectorAll('#' + side + '-grid .obj'));
      assert(nodes.length > 0, `${theme} ${side}: objects rendered`);
      const byLogicalRow = new Map();
      nodes.forEach(n => {
        const m = /translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)/.exec(n.style.transform || '');
        assert(m, `${theme} ${side}: object has a translate transform`);
        const slot = geometry.slot(+n.dataset.x, 0);
        assert(Math.abs(parseFloat(m[1]) - slot.left) < 0.01, 'object x follows the five divider');
        assert(rowTops.has(parseFloat(m[2]).toFixed(2)),
          `${theme} ${side}: object y ${m[2]} centres on a display row`);
        assert(Math.abs(parseFloat(n.style.height) - slot.height) < 0.01,
          `${theme} ${side}: slot is rowHeight-8 tall (${n.style.height})`);
        if (!byLogicalRow.has(n.dataset.y)) byLogicalRow.set(n.dataset.y, new Set());
        byLogicalRow.get(n.dataset.y).add(parseFloat(m[2]));
      });
      for (const ys of byLogicalRow.values()) {
        assert.equal(ys.size, 1, `${theme} ${side}: one logical row, one display y`);
      }
      const logical = [...byLogicalRow.keys()].map(Number).sort((x, y) => x - y);
      const display = logical.map(y => [...byLogicalRow.get(String(y))][0]);
      if (side === 'left') {
        assert(display.every((y, i) => i === 0 || y > display[i - 1]),
          `${theme} top garage: tens above, ones lowest at the seam`);
      } else {
        assert(display.every((y, i) => i === 0 || y < display[i - 1]),
          `${theme} bottom garage mirrored: ones highest at the seam, tens below`);
      }
    }
    checks++; t.close();
  }
  // Direct-flight budget, unit level: one path shape for every move,
  // with the duration scaled by move size — ones 900 ms, tens 1050 ms,
  // hundreds 1350 ms (normal, slowed 1.5x for perceptibility);
  // auto collapses all three to 660.
  {
    const t = boot(47, 26), d = t.w.document;
    await settle(t);
    const S = t.w.AdditionQuestFlight;
    assert(S, 'flight hook exposed for tests');
    assert.equal(S.flightDurationFor(1, S.phases.normal), 900, 'ones fly direct in 900 ms');
    assert.equal(S.flightDurationFor(10, S.phases.normal), 1050, 'tens fly the same direct arc in 1050 ms');
    assert.equal(S.flightDurationFor(100, S.phases.normal), 1350, 'hundreds fly the same direct arc in 1350 ms');
    assert.equal(S.flightDurationFor(35, S.phases.normal), 1050, 'a 35-move is a tens-scale direct flight');
    assert.equal(S.flightDurationFor(1, S.phases.auto), 660, 'auto ones fly direct in 660 ms');
    assert.equal(S.flightDurationFor(10, S.phases.auto), 660, 'auto tens fly direct in 660 ms');
    assert.equal(S.flightDurationFor(100, S.phases.auto), 660, 'auto hundreds fly direct in 660 ms');
    checks++; t.close();
  }
  // Flight: ONE direct arc — a single animation, three keyframes,
  // source -> lifted mid -> destination slots, full size, never
  // fading, no loop around the tapped choice button. Ten-move via the
  // 10 choice button (35+45, where 10 is offered first; the source
  // is the left side). The button's role ends at the tap: the flight
  // ends in the destination panel, and the one burst fires at arrival.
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
    assert.equal(d.querySelector('#progress-status').textContent, 'Count with them…',
      'progress status reports the move while it flies');
    // Anticipation, at t = 0 (checked before the flush lands the move):
    // the destination ring over the already-computed slots.
    const ringEl = d.querySelector('.dest-ring');
    assert(ringEl, 'destination ring shown at t=0');
    assert(!ringEl.classList.contains('regroup-ring'), 'ten-move ring is the plain destination style');
    const planAfter = t.w.AdditionLayout.plan(sol, 1);
    const expectedRing = t.w.QuestGeometry.create(250, 'cars').bounds(
      planAfter.right.filter(p => tenIds.includes(p.id))
        .map(p => displayPos('right', planAfter.right.length, planAfter.rows, p)));
    assert.equal(parseFloat(ringEl.style.left), expectedRing.left, 'ring left equals destSlotsRect');
    assert.equal(parseFloat(ringEl.style.top), expectedRing.top, 'ring top equals destSlotsRect');
    assert.equal(parseFloat(ringEl.style.width), expectedRing.width, 'ring width equals destSlotsRect');
    assert.equal(parseFloat(ringEl.style.height), expectedRing.height, 'ring height equals destSlotsRect');
    await flush();
    const flyAnims = await waitFlights(t, 1);
    assert.equal(flyAnims.length, 10, 'ten-move: one road animation per travelling unit');
    assert.equal(Math.min(...flyAnims.map(a => a.opts.delay)), 0,
      'convoy starts on its counting beat, no telegraph delay');
    assert(flyAnims.every(a => a.opts.easing === 'ease-in-out'), 'eased road travel');
    // One non-countable signal pulse, button -> source objects.
    const signalAnims = t.anims.filter(a => a.el.classList && a.el.classList.contains('signal'));
    assert.equal(signalAnims.length, 1, 'ten-move: ONE signal animation, button -> source objects');
    assert.equal(signalAnims[0].opts.duration, 260, 'signal travels in ~260ms');
    assert.equal(signalAnims[0].kf.length, 2, 'signal is one straight path, not dots');
    assert(signalAnims[0].kf.every(f => f.opacity === 1), 'signal never fades');
    // The ten flies the same direct arc as a one: three keyframes
    // ending in the destination panel — no loop around the button,
    // so no waypoint burst and no button boom. This 10-move crosses
    // fifty (45 -> 55: the fifth ten arrives), so it is a
    // fifty-composition, not an ordinary transfer: the staging row
    // toward the seam is the ones row in display space, so staging
    // there would cover the ones — the arc ends on the final row
    // (display row 1), the ring is fifty,
    // and the composition beat — not an arrival burst — marks the
    // fifty forming.
    assert(ringEl.classList.contains('fifty-ring'), 'crossing-fifty ten-move rings in the double fifty style');
    assertRoadConvoy(flyAnims, [125, t.w.QuestGeometry.create(250, 'cars').row(1) + 26.25 / 2], 780, 'button ten-move road convoy');
    assert.equal(d.querySelectorAll('.page .burst').length, 0, 'ten-move has no waypoint burst');
    assert(!btn.classList.contains('boom'), 'button does not boom without a loop');
    assert.equal(d.querySelectorAll('.arrival-burst').length, 0, 'composition beat fires no arrival burst: the boundary forming is the one focal effect');
    // The composition hold is 240ms; advance past it, then settle.
    await t.vt.advance(350);
    await settle(t);
    assert(!d.querySelector('.dest-ring'), 'destination ring removed after the landing FLIP');
    assert(!d.querySelector('.signal'), 'signal removed after travelling');
    tenNodes.forEach(n => assert.equal(n.parentElement.id, 'right-grid',
      'button ten-move arrivals kept their identity'));
    assert.equal(+d.querySelector('#left-num').textContent, 25);
    assert.equal(+d.querySelector('#right-num').textContent, 55);
    checks++; t.close();
  }
  // One-move via the 1 choice button (always offered): the same
  // single direct arc, and the one still lands in the next free ones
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
    const flyAnims = await waitFlights(t, 1);
    assert.equal(flyAnims.length, 1, 'one-move: one travelling unit');
    assert.equal(flyAnims[0].opts.duration, 660, 'one beat travels the road in 660ms');
    assert.equal(flyAnims[0].opts.delay, 0, 'travel starts on its counting beat');
    // The direct arc is three keyframes, source -> lifted mid -> the
    // next free ones square, at full size and never fading.
    assertRoadConvoy(flyAnims, destCentre(t, counting, 0, 'left'), 660, 'button one-move road travel');
    // No loop, so no waypoint burst: the arrival burst is the one
    // burst for this move, and no signal travels for a 1-move.
    assert.equal(d.querySelectorAll('.page .burst').length, 0, 'one-move has no waypoint burst');
    await waitUntil(t, () => d.querySelectorAll('.arrival-burst').length > 0,
      'one-move arrival burst fires at the destination');
    assert.equal(t.anims.filter(a => a.el.classList && a.el.classList.contains('signal')).length, 0,
      'no signal animation on a 1-move');
    await settle(t);
    assert.equal(oneNode.parentElement.id, 'left-grid', 'button one-move arrival kept its identity');
    assert.equal(+d.querySelector('#left-num').textContent, 48);
    assert.equal(+d.querySelector('#right-num').textContent, 25);
    checks++; t.close();
  }
  // rollDigits (pure) + phase table: the direct-flight budget by move size.
  {
    const t = boot(47, 26), d = t.w.document;
    await settle(t);
    const S = t.w.AdditionQuestFlight;
    const roll = S.rollDigits;
    assert(roll, 'rollDigits exposed for tests');
    // Ten-move: a single tens step, ones frozen.
    assert.equal(roll(47, 57, 0), 47, 'ten-move roll starts at 47');
    assert.equal(roll(47, 57, 0.25), 47, 'ten-move roll holds 47 before the tick');
    assert.equal(roll(47, 57, 0.5), 57, 'ten-move roll ticks the tens once, mid-flight');
    assert.equal(roll(47, 57, 1), 57, 'ten-move roll ends at 57');
    // Ones-wrap at 69 -> 70: the roll shows 69 until the final step.
    assert.equal(roll(69, 70, 0), 69, 'boundary roll starts at 69');
    assert.equal(roll(69, 70, 0.49), 69, 'boundary roll holds 69 before the composition');
    assert.equal(roll(69, 70, 1), 70, 'boundary roll ends at 70');
    // Strategic 35: 3 tens steps + 5 ones steps, tens first, ones
    // wrapping through 0 (79 -> 80 ticks the tens as part of the ones).
    const path = [0, 1, 2, 3, 4, 5, 6, 7].map(i => roll(47, 82, (i + 0.5) / 8));
    assert.deepEqual(path, [57, 67, 77, 78, 79, 80, 81, 82], '35-move rolls 3 tens then 5 ones, wrapping through 0');
    // §8: an intact group steps once at its own scale — a fifty
    // arrives in one 50-step (not five tens), a hundred in one
    // 100-step (not ten tens). Smaller/mixed moves keep the place roll.
    assert.equal(roll(50, 100, 0.25), 50, 'fifty-move roll holds 50 before the step');
    assert.equal(roll(50, 100, 0.5), 100, 'fifty-move rolls in one 50-step');
    assert.equal(roll(50, 100, 1), 100, 'fifty-move roll ends at 100');
    assert.equal(roll(100, 200, 0.25), 100, 'hundred-move roll holds 100 before the step');
    assert.equal(roll(100, 200, 0.5), 200, 'hundred-move rolls in one 100-step');
    // Source rolls down by the same unit: 26 -> 21 is five ones steps.
    assert.deepEqual([0, 1, 2, 3, 4].map(i => roll(26, 21, (i + 0.5) / 5)), [25, 24, 23, 22, 21], 'source rolls down in ones');
    // Phase table: the direct-flight budget by move size, per variant.
    const P = S.phases;
    assert(P, 'phase table exposed for tests');
    assert.equal(P.normal.direct, 900, 'ones fly a short direct arc (900ms)');
    assert.equal(P.normal.directTen, 1050, 'tens fly the same direct arc (1050ms)');
    assert.equal(P.normal.directHundred, 1350, 'hundreds fly the same direct arc (1350ms)');
    assert.equal(P.normal.signal, 260, 'signal travels in 260ms');
    assert.equal(P.normal.telegraph, 300, 'telegraph is 300ms');
    assert.equal(P.normal.regroupHold, 240, 'regroup hold is 240ms');
    assert.equal(P.auto.direct, 660, 'auto flies direct at 660ms');
    assert.equal(P.auto.telegraph, 140, 'auto telegraph restored to 140ms');
    assert.equal(P.reduced.direct, 0, 'reduced motion has no flight');
    assert.equal(P.reduced.signal, 0, 'reduced motion has no signal');
    assert(P.normal.signal >= 180 && P.normal.regroupHold >= 120 && P.normal.rollStepMin >= 50,
      'normal variant respects the legibility floors');
    // Budgets (tap -> next-tappable, visual only): telegraph + flight
    // + settle stays inside ones <= 1.5s, tens <= 2.0s, hundreds <= 2.5s;
    // a regroup one adds its hold and still fits the ones budget.
    assert(P.normal.telegraph + P.normal.direct + P.normal.settle <= 1500, 'ones-move visual total fits 1.5s');
    assert(P.normal.telegraph + P.normal.directTen + P.normal.settle <= 2000, 'ten-move visual total fits 2.0s');
    assert(P.normal.telegraph + P.normal.directHundred + P.normal.settle <= 2500, 'hundred-move visual total fits 2.5s');
    assert(P.normal.telegraph + P.normal.direct + P.normal.regroupHold + P.normal.settle <= 1800, 'regroup one-move visual total fits 1.8s (slowed travel)');
    checks++; t.close();
  }
  // startRoll is slaved to the FLIGHT clock, not the telegraph: the
  // WAAPI currentTime counts through the delay phase, so the delay
  // must be subtracted — otherwise the roll leads the flight by the
  // telegraph (300 ms manual / 140 ms auto) and shows numerals the
  // objects have not reached yet. Drive the rAF loop by hand against
  // a fake flight animation whose currentTime the test controls: a
  // 35-move (3 tens + 5 ones, 8 steps) makes the lead visible.
  {
    const t = boot(35, 47, undefined, false), d = t.w.document;
    await settle(t);
    const S = t.w.AdditionQuestFlight;
    assert(S.startRoll, 'startRoll exposed for tests');
    const cbs = [];
    t.w.requestAnimationFrame = fn => { cbs.push(fn); return cbs.length; };
    t.w.cancelAnimationFrame = () => {};
    const nums = () => [+d.querySelector('#left-num').textContent, +d.querySelector('#right-num').textContent];
    const tick = () => { const fn = cbs.shift(); assert(fn, 'roll schedules a frame'); fn(0); };
    const anim = { currentTime: 0 };
    const roll = S.startRoll({
      srcSide: 'left', srcFrom: 35, srcTo: 0,
      dstSide: 'right', dstFrom: 47, dstTo: 82,
      anim, delay: 300, duration: 700, holdFinal: false
    });
    anim.currentTime = 150; tick(); // mid-telegraph: the group still glows in place
    assert.deepEqual(nums(), [35, 47], 'roll holds at from during the telegraph delay');
    anim.currentTime = 300; tick(); // telegraph just ended, flight starting
    assert.deepEqual(nums(), [35, 47], 'roll still holds at from as the flight starts');
    anim.currentTime = 475; tick(); // true flight progress 0.25: 2 of 8 steps done
    assert.deepEqual(nums(), [15, 67], 'roll steps with the flight, not the telegraph');
    anim.currentTime = 650; tick(); // true flight progress 0.5: 4 of 8 steps done
    assert.deepEqual(nums(), [4, 78], 'roll is halfway at halfway through the flight');
    roll.stop();
    checks++; t.close();
  }
  // Hundred-move via the 100 choice button (100+100, source right):
  // ONE direct arc on the hundreds budget, no loop, no waypoint burst.
  {
    const t = boot(100, 100, undefined, false), d = t.w.document;
    await settle(t);
    const sol = E.solve(100, 100);
    const btn = Array.from(d.querySelectorAll('.choice-btn')).find(b => b.dataset.choiceK === '100');
    assert(btn, 'choice button for 100 renders');
    btn.getBoundingClientRect = () => ({
      left: 40, top: 500, width: 95, height: 104,
      right: 135, bottom: 604, x: 40, y: 500, toJSON: () => ({}),
    });
    t.anims.length = 0;
    btn.click();
    await flush();
    const flyAnims = await waitFlights(t, 1);
    assert.equal(flyAnims.length, 100, 'hundred-move: one road animation per travelling unit');
    assert.equal(Math.min(...flyAnims.map(a => a.opts.delay)), 0,
      'convoy starts on its counting beat');
    assert(flyAnims.every(a => a.opts.easing === 'ease-in-out'), 'eased road travel');
    // The strategic rewrite plays 100, not the engine's first 10, so
    // the expected slots come from the rewritten move/state.
    const played = Object.assign({}, sol, {
      moves: [100],
      states: [{ left: 100, right: 100, moved: 0 }, { left: 200, right: 0, moved: 100 }]
    });
    assertRoadConvoy(flyAnims, destCentre(t, played, 0, 'left'), 1050, 'button hundred-move road convoy');
    assert.equal(d.querySelectorAll('.page .burst').length, 0, 'hundred-move has no waypoint burst');
    assert(!btn.classList.contains('boom'), 'button does not boom without a loop');
    await waitUntil(t, () => d.querySelectorAll('.arrival-burst').length > 0,
      'hundred-move arrival burst fires at the destination');
    await settle(t);
    assert.equal(+d.querySelector('#left-num').textContent, 200);
    assert.equal(+d.querySelector('#right-num').textContent, 0);
    checks++; t.close();
  }
  // Regroup (69+4): the flag is pre-computed before the flight, so the
  // ring is already in regroup style over the forming ten's ones-row
  // slots and the survivor preview has NOT pre-formed the ten. The
  // completing one flies to the ones row as a one, and the ten forms
  // only after landing (post-move state only).
  {
    const t = boot(69, 4, undefined, false), d = t.w.document;
    await settle(t);
    const sol = E.solve(69, 4), L = t.w.AdditionLayout;
    const counting = countingSol(sol);
    const R = Math.floor(sol.total / 10) + 1;
    // Display: 69 compacts to six ten rows + ones row 6 (label gap).
    const lastSlot = t.w.QuestGeometry.create(250, 'cars', { onesLabelRows: [6] }).slot(9, 6);
    const btn = d.querySelector('.choice-btn');
    assert.equal(Number(btn.dataset.choiceK), 1, 'first choice button is the always-offered 1');
    t.anims.length = 0;
    btn.click();
    const ring = d.querySelector('.dest-ring.regroup-ring');
    assert(ring, 'regroup move shows the destination ring in regroup style at t=0');
    assert.equal(parseFloat(ring.style.width), 250, 'regroup ring spans the ten ones-row slots');
    assert.equal(parseFloat(ring.style.top), lastSlot.top, 'regroup ring sits on the (centred) ones row');
    assert.equal(parseFloat(ring.style.height), lastSlot.height, 'regroup ring is one row tall');
    // The nine destination ones are still in the ones row — the ten
    // has not been pre-formed during the flight.
    const onesBefore = Array.from(d.querySelectorAll('#left-grid .obj')).filter(n => Number(n.dataset.id) >= 60);
    assert.equal(onesBefore.length, 9, 'nine destination ones before the regroup move');
    onesBefore.forEach(n => assert.equal(+n.dataset.y, R - 1, 'survivor preview does not pre-form the ten'));
    // No signal on a 1-move.
    assert.equal(d.querySelectorAll('.signal').length, 0, 'no signal element on a 1-move');
    assert.equal(t.anims.filter(a => a.el.classList && a.el.classList.contains('signal')).length, 0,
      'no signal animation on a 1-move');
    await flush();
    // The completing one flies to the ones row as a one — the direct
    // arc ends in the next free ones square, not the ten row.
    const flyAnims = await waitFlights(t, 1);
    assert.equal(flyAnims.length, 1, 'regroup move: one travelling unit');
    // The completing one stages IN the ones row (display row 6 of
    // 0-6), completing it, then fuses into the ten — never one row
    // outside the destination grid.
    const stageSlot = t.w.QuestGeometry.create(250, 'cars').slot(9, 6);
    assertRoadConvoy(flyAnims, [stageSlot.left + stageSlot.width / 2, stageSlot.top + stageSlot.height / 2], 660, 'regroup one-move road travel');
    // The composition hold is 240ms; advance past it, then settle.
    await t.vt.advance(350);
    await settle(t);
    assert(!d.querySelector('.dest-ring'), 'regroup ring removed after the landing FLIP');
    // §8: the regroup beat fires no burst — the boundary forming is
    // the one focal effect (the double burst + shake + boom are gone).
    assert.equal(d.querySelectorAll('.arrival-burst').length, 0, 'regroup beat fires no arrival burst');
    assert.equal(+d.querySelector('#left-num').textContent, 70);
    assert.equal(+d.querySelector('#right-num').textContent, 3);
    // Post-move state only after landing: the ten ones — including the
    // completing one, id 72 — sit in a ten row just above the ones row.
    const tenRowNodes = Array.from(d.querySelectorAll('#left-grid .obj')).filter(n => +n.dataset.y === R - 2);
    assert.equal(tenRowNodes.length, 10, 'the new ten sits in its row after landing');
    assert(tenRowNodes.some(n => Number(n.dataset.id) === 72), 'the completing one is part of the new ten');
    checks++; t.close();
  }
  // Solving composition (99+1): the hundred-formation focal mark
  // must outlive the ordinary 450ms clear — the beat and the win
  // coincide on the final move, and the old clear removed the mark
  // 450ms into the celebration, so the child never saw the hundred
  // form. The hold stretches to 1600ms on a solving move.
  {
    const t = boot(99, 1, undefined, false), d = t.w.document;
    await settle(t);
    const btn = d.querySelector('.choice-btn');
    assert.equal(Number(btn.dataset.choiceK), 1, '99+1 offers the single one-move');
    btn.click();
    let focal = 0, waited = 0;
    while (waited < 30000) {
      await t.vt.advance(100); waited += 100;
      focal = d.querySelectorAll('.group-boundary--focal').length;
      if (focal > 0) break;
    }
    assert(focal > 0, 'solving hundred-composition shows its focal boundary mark');
    await t.vt.advance(900);
    assert(d.querySelectorAll('.group-boundary--focal').length > 0,
      'solving composition focal mark still present 900ms after it appeared (old 450ms clear would have removed it)');
    await settle(t);
    assert.equal(+d.querySelector('#left-num').textContent, 100);
    checks++; t.close();
  }
  // Exact completions stage inside the destination grid: ten
  // (47+3 -> 50, and bottom-mirrored 3+47), hundred (96+4), fifty
  // by tens (40+10). Every flight's landing centre must lie within
  // the destination grid's box.
  for (const [a, b, amount] of [[47, 3, 3], [3, 47, 3], [96, 4, 4], [40, 10, 10], [47, 26, 10], [80, 40, 20], [67, 30, 30]]) {
    const t = boot(a, b, undefined, false), d = t.w.document;
    await settle(t);
    const btn = [...d.querySelectorAll('.choice-btn')]
      .find(x => Number(x.dataset.choiceK) === amount);
    assert(btn, `${a}+${b} offers the exact-completion move ${amount}`);
    t.anims.length = 0;
    btn.click();
    await flush();
    const sol = E.solve(a, b);
    const grid = d.querySelector('#' + sol.destSide + '-grid');
    const gridH = parseFloat(grid.style.height);
    assert(gridH > 0, 'destination grid has a height');
    await driveTo(t, null, 20000);
    const flyAnims = await waitFlights(t, 1);
    assert(flyAnims.length >= 1, `${a}+${b} by ${amount} flies`);
    const landings = flyAnims.map(anim => {
      const start = startCentre(anim);
      const last = translateOf(anim.kf[anim.kf.length - 1]);
      return [start[0] + last[0], start[1] + last[1]];
    });
    for (const last of landings) {
      assert(last[0] >= 0 && last[0] <= 250,
        `${a}+${b} by ${amount}: landing x ${last[0]} inside grid`);
      assert(last[1] >= 0 && last[1] <= gridH,
        `${a}+${b} by ${amount}: landing y ${last[1]} inside grid height ${gridH}`);
    }
    // Staged tens never land on top of each other (80+20 both
    // clamped onto one row before the display-collision fix).
    const landingKeys = landings.map(p => p.map(Math.round).join(','));
    assert.equal(new Set(landingKeys).size, landingKeys.length,
      `${a}+${b} by ${amount}: flight landings are distinct, none covering another`);
    assert.equal(+d.querySelector('#' + sol.destSide + '-num').textContent,
      Math.max(a, b) + amount);
    checks++; t.close();
  }
  // Reduced motion is a real no-motion variant: a move records zero
  // flight/signal animations and still reaches the final state, with
  // the moved objects and the destination number statically highlighted
  // until the next tap.
  {
    const t = boot(47, 26, undefined, true), d = t.w.document;
    await settle(t);
    const btn = Array.from(d.querySelectorAll('.choice-btn')).find(b => b.dataset.choiceK === '1');
    assert(btn, 'choice button for 1 renders in reduced motion');
    t.anims.length = 0;
    btn.click();
    await settle(t);
    const motionAnims = t.anims.filter(a => a.inFlying ||
      (a.el.classList && a.el.classList.contains('signal')));
    assert.equal(motionAnims.length, 0, 'reduced motion records zero flight/signal animations');
    assert.equal(d.querySelectorAll('.signal').length, 0, 'reduced motion creates no signal element');
    assert.equal(d.querySelectorAll('.dest-ring').length, 0, 'reduced motion creates no destination ring');
    assert.equal(+d.querySelector('#left-num').textContent, 48, 'reduced motion reaches the final count');
    assert.equal(+d.querySelector('#right-num').textContent, 25);
    assert.equal(d.querySelectorAll('#left-grid .obj').length, 48);
    assert.equal(d.querySelectorAll('#right-grid .obj').length, 25);
    // Static highlight: the one moved object and the destination
    // number hold .speaking until the next tap.
    assert.equal(d.querySelectorAll('#left-grid .obj.speaking').length, 1,
      'reduced motion statically highlights the moved object');
    assert(d.querySelector('#left-num').classList.contains('speaking'),
      'reduced motion statically highlights the destination number');
    // The next tap clears the hold and highlights the new moving set
    // (lifted into the flying wrapper at this instant, so count
    // document-wide, like the UI suite does).
    const btn1 = d.querySelector('.choice-btn');
    btn1.click();
    assert.equal(d.querySelectorAll('#left-grid .obj.speaking').length, 0, 'next tap clears the old hold');
    assert(d.querySelector('#left-num').classList.contains('count-anticipate'),
      'next tap re-establishes anticipation on the starting quantities');
    assert.equal(d.querySelectorAll('.obj.speaking').length, 1, 'next tap highlights the new moving set');
    await settle(t);
    checks++; t.close();
  }
  // Auto-demo (correct guess, 47+26): counting beats collapsed —
  // direct flights at 450ms on their beat (slowed 1.5x), no button-origin signal.
  {
    const t = boot(47, 26, undefined, false), d = t.w.document;
    await settle(t);
    t.anims.length = 0;
    guess(t, '73');
    await driveTo(t, 'complete');
    assert.equal(d.querySelector('#eq-q').textContent, '73', 'the guessed answer ends up in the equation');
    assert.equal(t.anims.filter(a => a.el.classList && a.el.classList.contains('signal')).length, 0,
      'auto-demo creates no signal (no button tapped)');
    assert.equal(d.querySelectorAll('.signal').length, 0, 'no signal element in auto-demo');
    const flyAnims = await waitFlights(t, 1);
    assert(flyAnims.length >= 3, `auto-demo flies each remaining move (${flyAnims.length} flights)`);
    assert(flyAnims.every(a => a.opts.delay >= 0 &&
      a.opts.delay + a.opts.duration <= 450.001),
      'auto convoy units finish inside the 450ms beat budget');
    assert.equal(d.querySelectorAll('#left-grid .obj').length + d.querySelectorAll('#right-grid .obj').length, 73,
      'objects conserved through auto-completion');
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
    assert(/font-size:\s*22px/.test(num), 'badge numeral is 22px');
    assert(!CSS.includes('.landmark-strip') && !CSS.includes('.landmark'),
      'addition-quest.css carries no landmark rules at all');
    for (const theme of ['cars', 'mermaids']) {
      const t = boot(47, 26, theme), dd = t.w.document;
      await settle(t);
      assert.equal(dd.querySelectorAll('#choice-row').length, 1, `${theme}: exactly one choice row`);
      assert.equal(dd.querySelectorAll('.landmark, .landmark-strip').length, 0, `${theme}: no landmark elements or strips`);
      assert.equal(dd.querySelectorAll('#landmarks-above, #landmarks-below').length, 0, `${theme}: no landmark strip ids`);
      // DOM order: banner (journey region), equation bar, choice row, panels, captions.
      const order = Array.from(dd.querySelectorAll('.eqbar, #celebrate-banner, #choice-row, .quantities, .caption-bar'))
        .map(n => n.id === 'choice-row' ? 'choice-row' : n.id === 'celebrate-banner' ? 'banner'
          : n.id === 'captions' ? 'caption-bar' : n.classList.contains('eqbar') ? 'eqbar' : 'quantities');
      assert.deepEqual(order, ['banner', 'eqbar', 'choice-row', 'quantities', 'caption-bar'],
        `${theme}: choice row sits above the panels in order`);
      // Compact stack: the choice row directly precedes the panels,
      // and the status lines live below the panels, before the caption.
      assert.equal(dd.querySelector('.quantities').previousElementSibling.id, 'choice-row',
        `${theme}: choice row immediately precedes the panels`);
      const statusOrder = Array.from(dd.querySelectorAll('#total-badge, #progress-status, #captions'))
        .map(n => n.id);
      assert.deepEqual(statusOrder, ['total-badge', 'progress-status', 'captions'],
        `${theme}: total badge and progress status live below the panels`);
      assert.equal(dd.querySelector('#total-badge').textContent, 'Total stays the same',
        `${theme}: total badge states conservation without naming the total`);
      assertNavigation(dd);
      t.close();
    }
    checks++;
  }
  // No bigger/smaller badges (simplified gameplay).
  assert(!CSS.includes('.size-badge'), 'no size-badge styling');
  // Captions are visible by design — sound-off carries the words — so
  // the caption bar must NOT live inside .game-announcements, which
  // storybook.css clips to 1px for screen readers only (a caption
  // nested there renders nothing, whatever its own styles say).
  {
    const storybook = fs.readFileSync(path.join(__dirname, 'storybook.css'), 'utf8');
    const wrapperRule = /\.game-announcements\s*\{[^}]*\}/.exec(storybook);
    assert(wrapperRule && /clip:\s*rect\(0,\s*0,\s*0,\s*0\)/.test(wrapperRule[0]),
      'test sanity: .game-announcements is the clipped sr-only wrapper');
    const capRule = /\.caption-bar\s*\{[^}]*\}/.exec(CSS);
    assert(capRule, '.caption-bar rule exists in addition-quest.css');
    assert(/background:/.test(capRule[0]) && /min-height:/.test(capRule[0]),
      'caption bar is styled visibly (card background, min-height)');
    assert(!/display\s*:\s*none/.test(capRule[0]) && !/visibility\s*:\s*hidden/.test(capRule[0]),
      'caption bar is not hidden by its own rule');
    const t = boot(47, 26), d = t.w.document;
    await settle(t);
    const cap = d.querySelector('#captions');
    assert(cap, 'caption bar exists');
    assert(cap.classList.contains('caption-bar'), 'caption bar carries the visible .caption-bar styles');
    assert(!cap.closest('.game-announcements'),
      'caption bar lives OUTSIDE the clipped .game-announcements wrapper');
    assert.equal(cap.getAttribute('aria-live'), 'polite', 'captions keep aria-live="polite"');
    assert(d.querySelector('.game-announcements #total-badge'), 'total badge stays in the sr-only wrapper');
    assert(d.querySelector('.game-announcements #progress-status'), 'progress status stays in the sr-only wrapper');
    checks++; t.close();
  }
  console.log(`Rendered: ${checks} cases passed; rendered counts == labelled counts at every state, ones bottom-anchored in both pools, no transform animation on .obj and no .movable left, road-convoy budget by move size (per-unit road routes for ones/tens/hundreds, no loop, burst at arrival only), destination ring + one-pulse signal, place-digit roll, regroup as a composition event with no pre-formed ten, reduced-motion no-motion variant, one centered choice row above the panels, status lines below the panels, banner placement, badge sizes.`);
})().catch(e => { console.error(e); process.exitCode = 1; });
