/* Flight, pairing and preservation of the actual objects in the stacked garages. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const path = require('node:path');
const E = require('./cancellation-engine');
const { seedQuest, installVirtualTime } = require('./quest-test-harness.cjs');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
let activeVt=null; const sleep = ms => activeVt.advance(ms); // virtual time

function boot(a, b, reduced, strategic) {
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, 'cancellation-quest.html'), 'utf8'),
    { url: 'https://example.org/test/cancellation-quest.html?theme=cars', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, pending = [], watchdogs = [], anims = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: !!reduced });
  // Controllable animations: every animate() call records its element,
  // keyframes and options, and waits until the test resolves it, so
  // mid-flight state is observable.
  w.HTMLElement.prototype.animate = function (keyframes, options) {
    const rec = { el: this, keyframes, options: options || {},
      inFlying: !!(this.classList && this.closest && this.closest('.flying')) };
    rec.finished = new Promise(function (res) { rec.resolve = res; });
    anims.push(rec);
    return rec;
  };
  const rect = (left, top, width, height) => ({left, top, right: left + width, bottom: top + height, width, height});
  for (const grid of w.document.querySelectorAll('.grid')) Object.defineProperty(grid, 'clientWidth', {value: 200});
  w.Element.prototype.getBoundingClientRect = function () {
    const boxes = {'left-grid': [50, 110, 200, 100], 'right-grid': [50, 340, 200, 90],
      'corridor-pairs': [50, 235, 200, 60],
      'left-cancelled': [50, 235, 200, 0], 'right-cancelled': [50, 265, 200, 0]};
    if (boxes[this.id]) return rect(...boxes[this.id]);
    if (this.matches('.quantities')) return rect(10, 65, 280, 420);
    if (this.matches('.cancel-seam')) return rect(10, 240, 280, 20);
    if (this.matches('.choice-btn')) return rect(110, 25, 80, 40);
    if (!this.matches('.flying,.obj')) return rect(0, 0, 0, 0);
    /* Plan-faithful object rects (Stage 2 harness model, 2026-12-31):
     * an object at rest in a garage stands exactly at its layout
     * plan's slot — the controller positions it purely from
     * QuestGeometry (it writes translate(slot.left, slot.top) at
     * the geometry's object size and nothing else), and since
     * Stage 1 the controller itself derives rest rects from the
     * plan (restRectsFor) rather than measuring nodes. The stub
     * therefore computes a garage object's rect from the same
     * modules and the slot the layout recorded in dataset.x/y,
     * at full float precision. The previous model re-derived the
     * position by parsing jsdom's serialized transform, which
     * cssstyle rounds to 4 decimal places (19.230769... comes
     * back 19.2308), so a centroid computed from stub rects sat
     * 0.0001px away from the plan's — a model artifact, not a
     * board error. Corridor and flying objects keep the parse
     * model: their positions are written as document-space
     * translates by the flight/corridor code, not plan slots. */
    const grid = this.parentElement;
    if (this.matches('.obj') && grid && boxes[grid.id] &&
        w.QuestGeometry && w.CancellationBoard) {
      const side = grid.id === 'left-grid' ? 'left' : 'right';
      let rows = 0;
      grid.querySelectorAll('.obj').forEach(n => {
        rows = Math.max(rows, (Number(n.dataset.y) || 0) + 1);
      });
      const projection = w.CancellationBoard.activeGeometry(
        w.QuestGeometry.create(grid.clientWidth,
          w.document.body.dataset.theme || 'cars'), side, rows);
      const origin = rect(...boxes[grid.id]);
      return w.QuestGeometry.slotRect(projection,
        { x: Number(this.dataset.x) || 0, y: Number(this.dataset.y) || 0 },
        origin);
    }
    const parent = this.parentElement.getBoundingClientRect();
    const px = value => parseFloat(value) || 0;
    const transform = this.style.transform.match(/translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/);
    return rect(parent.left + px(this.style.left) + (transform ? +transform[1] : 0),
      parent.top + px(this.style.top) + (transform ? +transform[2] : 0),
      px(this.style.width), px(this.style.height));
  };
 const vt=installVirtualTime(w); activeVt=vt; // production durations, virtual clock
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => { pending.length = 0; }, speak: u => { pending.push(u); u.onstart && u.onstart(); } };
  seedQuest(w, { path: '/test/', quest: 'cancellation',
    range: strategic ? { lower: 10, upper: 50 } : { lower: 0, upper: 100 },
    independentAnswers: true, active: { operation: 'cancellation', a, b, mode: null } });
  for (const script of w.document.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (['release-check.js','quest-clip-preload.js','little-treasures-registry.js','little-treasures-controls.js','little-treasures-quest.js','little-treasures-holiday.js','holiday-effects.js','quantity-annotations.js','grouping.js','quest-grouping.js'].includes(filename)) continue; // optional annotation/treasure layers omitted, as before
    if (filename === 'strategic-moves.js' && !strategic) continue;
    w.eval(fs.readFileSync(path.join(__dirname, filename), 'utf8'));
  }
  return { w, pending, watchdogs, anims, vt, close: () => dom.window.close() };
}

function drainSpeech(t) {
  let u;
  while ((u = t.pending.shift())) { if (u.onend) u.onend(); }
}
function resolveAnims(t, pred) {
  for (let i = t.anims.length - 1; i >= 0; i--) {
    if (!pred || pred(t.anims[i])) {
      const rec = t.anims[i];
      const finish = rec.keyframes.at(-1);
      if (rec.options.fill && finish.transform) rec.el.style.transform = finish.transform;
      rec.resolve(); t.anims.splice(i, 1);
    }
  }
}
async function settle(t) {
  activeVt = t.vt;
  for (let i = 0; i < 20000 && !['ready', 'complete'].includes(t.w.document.body.dataset.phase); i++) {
    await flush(); drainSpeech(t); resolveAnims(t);
    await sleep(10); // small step: burst elements are transient
  }
  await flush();
  assert(['ready', 'complete'].includes(t.w.document.body.dataset.phase));
}
const ids = (t, side) => [...t.w.document.querySelectorAll('#' + side + '-grid .obj')].map(n => Number(n.dataset.id));
const flying = t => [...t.w.document.querySelectorAll('.flying')];
const flightAnims = t => t.anims.filter(r => r.inFlying);

async function playOneMove(t, a, b, moveIndex, chosenAmount) {
  const sol = E.solve(a, b);
  const amount = chosenAmount || sol.moves[moveIndex];
  if (chosenAmount) {
    // Strategic choice rewrites the solution step, as the quest does.
    sol.moves[moveIndex] = chosenAmount;
    sol.states[moveIndex + 1] = {
      left: sol.states[moveIndex].left - chosenAmount,
      right: sol.states[moveIndex].right - chosenAmount
    };
  }
  const d = t.w.document;
  const preLeft = ids(t, 'left'), preRight = ids(t, 'right');
  // removingIds lives in the jsdom realm: JSON round-trips it into
  // plain Node arrays before deep-comparing (same as the phase
  // tables below — deepStrictEqual rejects cross-realm arrays).
  const expected = JSON.parse(JSON.stringify(t.w.CancellationLayout.removingIds(sol, moveIndex)));
  // removingIds is the layout's own answer for which objects the
  // move cancels (bottom group, not the top rows): the picked/flown
  // group must be exactly those ids, in pre-move display order.
  const pickedRects = ['left', 'right'].flatMap(side => expected[side].map(id =>
    d.querySelector('#' + side + '-grid [data-id="' + id + '"]').getBoundingClientRect()));
  const centerX = (Math.min(...pickedRects.map(r => r.left)) + Math.max(...pickedRects.map(r => r.right))) / 2;
  const centerY = (Math.min(...pickedRects.map(r => r.top)) + Math.max(...pickedRects.map(r => r.bottom))) / 2;
  const btn = chosenAmount
    ? d.querySelector('.choice-btn[data-choice-k="' + chosenAmount + '"]')
    : d.querySelector('.choice-btn');
  assert(btn, 'choice button for amount ' + amount + ' is offered');
  btn.click();
  await flush();
  if (moveIndex === 0 && t.pending.length) {
    // Selection is still speaking: the corridor must not expand
    // empty or lift objects until pairing.
    assert.notEqual(d.querySelector('#corridor-pairs').dataset.expanded, 'true',
      'corridor does not expand during selection speech');
    assert.equal(flying(t).length, 0,
      'objects stay in their garages during selection');
  }
  drainSpeech(t); await flush();
  assert.equal(d.body.dataset.phase, 'moving');
  // Anticipation beat: one non-countable signal pulse (never for
  // 1-moves) and the destination ring at the gap midpoint.
  const signalAnims = t.anims.filter(r => r.el.classList.contains('signal'));
  if (amount > 1) {
    assert(d.querySelector('.signal'), 'one signal pulse travels button -> objects');
    assert.equal(signalAnims.length, 1, 'signal is ONE animation, not one per object');
    assert.equal(signalAnims[0].keyframes.length, 2, 'signal is a straight path');
    assert.equal(signalAnims[0].options.duration, 280, 'signal travels in 280 ms');
    assert.equal(signalAnims[0].keyframes[1].transform, 'translate(' + (centerX - 150) + 'px,' + (centerY - 45) + 'px) scale(1)',
      'signal goes from the button center to the picked centroid');
  } else {
    assert(!d.querySelector('.signal'), 'no signal for a 1-move');
    assert.equal(signalAnims.length, 0, 'no signal animation for a 1-move');
  }
  const ring = d.querySelector('.dest-ring');
  assert(ring, 'destination ring marks the meeting point');
  // Board-hosted (counting-lane occlusion): coordinates are
  // board-relative — seam centre (150,250) minus board origin
  // (10,65) minus half the 40px ring — and the ring lives inside
  // the board stacking context, below the counting lanes.
  assert.equal(ring.parentElement, d.querySelector('.quantities'),
    'ring is hosted in the quantities board');
  assert.equal(ring.style.left, '120px');
  assert.equal(ring.style.top, '165px', 'ring is centered on the horizontal seam');
  // Pairing prepares only: corridor expands, but nothing lifts —
  // every selected object stays in its garage until its own
  // denomination beat, mirroring Addition Quest's per-beat flight.
  const corridor = d.querySelector('#corridor-pairs');
  for (let i = 0; i < 200 && corridor.dataset.expanded !== 'true'; i++) {
    drainSpeech(t); await sleep(50); await flush();
  }
  assert.equal(corridor.dataset.expanded, 'true',
    'corridor expands during pairing');
  assert.equal(flying(t).length, 0,
    'pairing launches nothing: selected objects remain in their garages');
  for (const side of ['left', 'right']) {
    for (const id of expected[side]) {
      assert(ids(t, side).includes(id),
        side + ' selected id ' + id + ' still in its garage at pairing');
    }
  }
  // Beats launch one denomination at a time: only the current
  // beat's pair lifts, future beats' objects stay in their garages,
  // and the numeric step lands with the launch.
  const plan = t.w.CountingPlan.plan({
    operation: 'subtraction',
    left: sol.states[moveIndex].left, right: sol.states[moveIndex].right,
    amount
  });
  const beatExpected = JSON.parse(JSON.stringify(t.w.CancellationLayout.removingBeatIds(sol, moveIndex)));
  const beatIds = {};
  for (const side of ['left', 'right']) {
    beatIds[side] = JSON.parse(JSON.stringify(
      t.w.CountingPlan.partitionIds(plan, beatExpected[side])));
    assert.deepEqual([...beatExpected[side]].sort((x, y) => x - y),
      [...expected[side]].sort((x, y) => x - y));
  }
  const nodesBySide = { left: [], right: [] };
  let launchedUnits = 0;
  for (let beatIndex = 0; beatIndex < plan.beats.length; beatIndex++) {
    const beat = plan.beats[beatIndex];
    launchedUnits += beatIds.left[beatIndex].length + beatIds.right[beatIndex].length;
    for (let i = 0; i < 400 && flightAnims(t).length < launchedUnits; i++) {
      drainSpeech(t); await sleep(50); await flush();
    }
    const wraps = flying(t);
    assert.equal(wraps.length, 2 * (beatIndex + 1),
      'beat ' + beatIndex + ' lifted exactly its own pair of wrappers');
    // Wrappers are created beat by beat, left then right per beat.
    const [leftWrap, rightWrap] = wraps.slice(-2);
    assert.deepEqual([...leftWrap.querySelectorAll('.obj')].map(n => Number(n.dataset.id)),
      beatIds.left[beatIndex], 'beat ' + beatIndex + ' left objects are exactly its denomination set');
    assert.deepEqual([...rightWrap.querySelectorAll('.obj')].map(n => Number(n.dataset.id)),
      beatIds.right[beatIndex], 'beat ' + beatIndex + ' right objects are exactly its denomination set');
    nodesBySide.left.push(...leftWrap.querySelectorAll('.obj'));
    nodesBySide.right.push(...rightWrap.querySelectorAll('.obj'));
    for (const side of ['left', 'right']) {
      for (let future = beatIndex + 1; future < plan.beats.length; future++) {
        for (const id of beatIds[side][future]) {
          assert(ids(t, side).includes(id),
            'future beat ' + future + ' ' + side + ' id ' + id +
            ' remains in its garage during beat ' + beatIndex);
        }
      }
    }
    assert.equal(+d.querySelector('#left-num').textContent, beat.after.left,
      'left number steps with beat ' + beatIndex + ' launch');
    assert.equal(+d.querySelector('#right-num').textContent, beat.after.right,
      'right number steps with beat ' + beatIndex + ' launch');
    const beatUnits = beatIds.left[beatIndex].length + beatIds.right[beatIndex].length;
    const budget = beat.denomination === 100 ? 1050 : beat.denomination === 10 ? 810 : 690;
    for (const flight of flightAnims(t).slice(-beatUnits)) {
      assert(flight.options.delay >= 0 &&
        flight.options.delay + flight.options.duration <= budget + 0.001,
        'beat unit finishes inside the ' + budget + 'ms road budget');
      assert.match(flight.keyframes.at(-1).transform,
        /^translate\([^)]*\) scale\(1\)$/);
    }
  }
  const totalPairs = b - sol.states[moveIndex + 1].right;
  assert.equal(corridor.querySelectorAll('.pair-bond').length, totalPairs,
    'one bond per pair, previous pairs included');
  // Nothing is lost mid-flight: survivors + flyers still add up.
  const flyingLeft = flying(t).reduce((n, w) => n + w.querySelectorAll('.obj').length, 0);
  assert.equal(ids(t, 'left').length + ids(t, 'right').length + flyingLeft,
    sol.states[moveIndex].left + sol.states[moveIndex].right,
    'object conservation mid-flight');
  const burstsBefore = d.querySelectorAll('.burst').length;
  resolveAnims(t);
  await flush(); drainSpeech(t);
  // Burst elements are transient (removed after their animation);
  // record the peak count while settling at production durations.
  let burstPeak = 0;
  for (let i = 0; i < 2000 && !['ready', 'complete'].includes(d.body.dataset.phase); i++) {
    await flush(); drainSpeech(t); resolveAnims(t);
    burstPeak = Math.max(burstPeak, d.querySelectorAll('.burst').length - burstsBefore);
    await t.vt.advance(10);
  }
  await settle(t);
  burstPeak = Math.max(burstPeak, d.querySelectorAll('.burst').length - burstsBefore);
  assert.equal(flying(t).length, 0, 'wrappers removed after preservation');
  assert.equal(corridor.dataset.expanded, 'false',
    'corridor contracts to persistent pairs after the move');
  assert(parseFloat(corridor.style.height) > 0, 'persistent pairs keep their space');
  assert.equal(corridor.querySelectorAll('.pair-cross:not([hidden])').length,
    totalPairs, 'every pair crossed exactly once');
  assert(!d.querySelector('.dest-ring'), 'destination ring removed after landing');
  assert(burstPeak >= 14 && burstPeak % 14 === 0, 'burst fires at completion');
  const st = sol.states[moveIndex + 1];
  assert.equal(+d.querySelector('#left-num').textContent, st.left);
  assert.equal(+d.querySelector('#right-num').textContent, st.right);
  assert.deepEqual(ids(t, 'left'), preLeft.filter(id => !expected.left.includes(id)), 'left survivors keep identity');
  assert.deepEqual(ids(t, 'right'), preRight.filter(id => !expected.right.includes(id)), 'right survivors keep identity');
  ['left', 'right'].forEach(side => {
    const preserved = [...d.querySelectorAll('#corridor-pairs .obj[data-side="' + side + '"]')];
    assert.equal(preserved.length, totalPairs, side + ' pairs preserved in corridor');
    for (const node of nodesBySide[side]) assert(preserved.includes(node), 'same node preserved, coupled');
    assert(preserved.every(n => n.classList.contains('cancelled')),
      side + ' preserved objects desaturated/cancelled');
    const slots = preserved.map(n => n.dataset.historyX + ',' + n.dataset.historyY);
    assert.equal(new Set(slots).size, slots.length, 'no preserved positions overlap');
  });
  // Coupled pairs share a history slot across sides.
  const leftSlots = [...d.querySelectorAll('#corridor-pairs .obj[data-side="left"]')]
    .map(n => n.dataset.historyX + ',' + n.dataset.historyY).sort();
  const rightSlots = [...d.querySelectorAll('#corridor-pairs .obj[data-side="right"]')]
    .map(n => n.dataset.historyX + ',' + n.dataset.historyY).sort();
  assert.deepEqual(leftSlots, rightSlots, 'pairs share slots exactly once');
  return st;
}

(async () => {
  let checks = 0;
  // Ten-move: 78-35, first move cancels one whole row of 10 per side.
  let t = boot(78, 35);
  await settle(t);
  await playOneMove(t, 78, 35, 0); checks++;
  t.close();
  // One-move: 9-5, a single object per side flies to the midpoint.
  t = boot(9, 5);
  await settle(t);
  await playOneMove(t, 9, 5, 0); checks++;
  t.close();
  // Bottom-cancel picks, pinned: a 10-cancel on 41-17 flies the
  // BOTTOM ten per side (left ids 30-39, right ids 0-9), never the
  // top rows; the following 1-cancel in the ones phase flies the
  // tail's right-end id per side (left 40, the original one; right
  // 16). removingIds is the layout's own answer, so the pin is
  // stated against it directly as well as through the flown group.
  t = boot(41, 17);
  await settle(t);
  {
    const sol = E.solve(41, 17);
    assert.deepEqual(JSON.parse(JSON.stringify(t.w.CancellationLayout.removingIds(sol, 0))),
      { left: [30, 31, 32, 33, 34, 35, 36, 37, 38, 39], right: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
      '41-17 first move cancels the bottom ten per side');
    assert.deepEqual(JSON.parse(JSON.stringify(t.w.CancellationLayout.removingIds(sol, 1))),
      { left: [40], right: [16] },
      '41-17 ones-phase 1-cancel takes the tail right-end id per side');
  }
  await playOneMove(t, 41, 17, 0); checks++;
  await playOneMove(t, 41, 17, 1); checks++;
  t.close();
  // Hundred-move: 100-100 solves in one move, 100 objects per side.
  t = boot(100, 100);
  await settle(t);
  await playOneMove(t, 100, 100, 0); checks++;
  assert.equal(t.w.document.querySelector('#eq-q').textContent, '0');
  assert.equal(t.w.document.body.dataset.phase, 'complete');
  t.close();
  // Multi-beat tens, strategic: 78-35 cancel 30 in one move —
  // three intact ten beats. Each ten lifts as one whole row on
  // its own beat; the later tens stay in their garages through
  // the earlier beats. (Multi-beat ones: the 9-5 move above.)
  t = boot(78, 35, false, true);
  await settle(t);
  await playOneMove(t, 78, 35, 0, 30); checks++;
  t.close();

  // Phase table as data: normal / auto / reduced-motion durations.
  t = boot(78, 35);
  await settle(t);
  const hook = t.w.CancellationQuestAnimation;
  assert(hook, 'animation test hook is exposed');
  // Phase tables live in the jsdom realm; JSON round-trips them into
  // plain Node objects before deep-comparing.
  const phases = auto => JSON.parse(JSON.stringify(hook.phasesFor(auto)));
  assert.deepEqual(phases(false), { signal: 280, telegraph: 300, flight: 915, pairHold: 250, settle: 300 },
    'normal variant phase table (1-row hold; slowed 1.5x flight, 250 ms hold)');
  assert.deepEqual(phases(true), { signal: 0, telegraph: 140, flight: 690, pairHold: 140, settle: 140 },
    'auto variant: same beats, collapsed, no signal');
  assert(phases(false).signal >= 180, 'signal floor 180 ms');
  assert(phases(false).pairHold >= 120, 'paired-hold floor 120 ms');
  // The paired hold scales with the rows to read, and the row count
  // is the bond count: ten objects per row.
  assert.equal(hook.rowsFor(1), 1, 'rowsFor: a 1-cancel is one row');
  assert.equal(hook.rowsFor(10), 1, 'rowsFor: a 10-cancel is one row');
  assert.equal(hook.rowsFor(11), 2, 'rowsFor: an 11-cancel is two rows');
  assert.equal(hook.rowsFor(30), 3, 'rowsFor: a 30-cancel is three rows');
  assert.equal(hook.rowsFor(100), 10, 'rowsFor: a 100-cancel is ten rows');
  assert.equal(hook.pairHoldFor(1, false), 250, 'normal 1-row hold is 250 ms');
  assert.equal(hook.pairHoldFor(10, false), 250, 'normal 10-cancel hold is 250 ms');
  assert.equal(hook.pairHoldFor(30, false), 350, 'normal 3-row hold is 350 ms');
  assert.equal(hook.pairHoldFor(50, false), 400, 'normal 5-row hold is 400 ms');
  assert.equal(hook.pairHoldFor(100, false), 450, 'normal 10-row hold is 450 ms');
  assert.equal(hook.pairHoldFor(250, false), 450, 'normal 25-row hold is 450 ms');
  assert.equal(hook.pairHoldFor(1, true), 140, 'auto 1-row hold is 140 ms');
  assert.equal(hook.pairHoldFor(30, true), 200, 'auto 3-row hold is 200 ms');
  assert.equal(hook.pairHoldFor(50, true), 225, 'auto 5-row hold is 225 ms');
  assert.equal(hook.pairHoldFor(100, true), 250, 'auto 10-row hold is 250 ms');
  assert(hook.pairHoldFor(100, true) < hook.pairHoldFor(100, false), 'auto stays faster than normal at every size');
  assert.equal(JSON.parse(JSON.stringify(hook.phasesFor(false, 100))).pairHold, 450,
    'phasesFor scales the hold by amount');
  assert.equal(JSON.parse(JSON.stringify(hook.phasesFor(true, 30))).pairHold, 200,
    'phasesFor scales the auto hold by amount');
  // Move token: a stale callback is a no-op, a current one runs.
  const before = hook.token();
  await playOneMove(t, 78, 35, 0); checks++;
  assert(hook.token() !== before, 'a move advances the token');
  let staleRan = false, liveRan = false;
  hook.guarded(before, () => { staleRan = true; })();
  assert.equal(staleRan, false, 'stale token callback is a no-op');
  hook.guarded(hook.token(), () => { liveRan = true; })();
  assert.equal(liveRan, true, 'current token callback runs');
  t.close();

  t = boot(78, 35, true);
  await settle(t);
  let d = t.w.document;
  const original = [...d.querySelectorAll('.garage-floor .obj')];
  for (let move = 1; move <= 2; move++) {
    d.querySelector('.choice-btn').click();
    await settle(t);
    assert.equal(flying(t).length, 0);
    assert.equal(d.querySelectorAll('.dest-ring, .signal, .burst').length, 0);
    assert.equal(d.querySelectorAll('#corridor-pairs .pair-bond').length, 10 * move);
    assert.equal(d.querySelectorAll('#corridor-pairs .pair-cross:not([hidden])').length, 10 * move);
    assert.equal(d.querySelectorAll('#corridor-pairs .obj[data-side="left"]').length, 10 * move);
    assert.equal(d.querySelectorAll('#corridor-pairs .obj[data-side="right"]').length, 10 * move);
    assert.equal(d.querySelectorAll('.obj').length, original.length,
      'no object lost or duplicated across garages + corridor');
    assert(original.every(node => node.isConnected));
  }
  t.close(); checks++;

  // Auto-demo: a correct guess plays the remaining moves itself —
  // same beats, collapsed, and never a button-origin signal (no
  // button was tapped). Drive in real time: the auto loop sleeps
  // 150 ms before the first move and the celebration flies first.
  t = boot(78, 35);
  await settle(t);
  d = t.w.document;
  d.querySelector('#i-know').click();
  for (const ch of '43') d.querySelector(`.keypad-key[data-digit="${ch}"]`).click();
  d.querySelector('.keypad-key[data-digit="ok"]').click();
  let autoFlightsSeen = 0;
  const start = Date.now();
  while (Date.now() - start < 15000) {
    await sleep(30);
    assert(!d.querySelector('.signal'), 'no button-origin signal in auto-demo');
    assert(!t.anims.some(r => r.el.classList && r.el.classList.contains('signal')), 'no signal animation in auto-demo');
    if (t.anims.some(r => r.inFlying)) autoFlightsSeen++;
    drainSpeech(t);
    resolveAnims(t);
    if (d.body.dataset.phase === 'complete') break;
  }
  assert.equal(d.body.dataset.phase, 'complete', 'auto-completion finishes the problem');
  assert(autoFlightsSeen > 0, 'auto moves flew');
  assert.equal(d.querySelector('#eq-q').textContent, '43', 'the guessed answer ends up in the equation');
  checks++;
  t.close();

  // Captions are visible by design — sound-off carries the words — so
  // the caption bar must NOT live inside .game-announcements, which
  // storybook.css clips to 1px for screen readers only (a caption
  // nested there renders nothing, whatever its own styles say).
  {
    const storybook = fs.readFileSync(path.join(__dirname, 'storybook.css'), 'utf8');
    const wrapperRule = /\.game-announcements\s*\{[^}]*\}/.exec(storybook);
    assert(wrapperRule && /clip:\s*rect\(0,\s*0,\s*0,\s*0\)/.test(wrapperRule[0]),
      'test sanity: .game-announcements is the clipped sr-only wrapper');
    const cqCss = fs.readFileSync(path.join(__dirname, 'cancellation-quest.css'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    const capRule = /\.caption-bar\s*\{[^}]*\}/.exec(cqCss);
    assert(capRule, '.caption-bar rule exists in cancellation-quest.css');
    assert(/background:/.test(capRule[0]) && /min-height:/.test(capRule[0]),
      'caption bar is styled visibly (card background, min-height)');
    assert(!/display\s*:\s*none/.test(capRule[0]) && !/visibility\s*:\s*hidden/.test(capRule[0]),
      'caption bar is not hidden by its own rule');
    t = boot(78, 35);
    await settle(t);
    d = t.w.document;
    const cap = d.querySelector('#captions');
    assert(cap, 'caption bar exists');
    assert(cap.classList.contains('caption-bar'), 'caption bar carries the visible .caption-bar styles');
    assert(!cap.closest('.game-announcements'),
      'caption bar lives OUTSIDE the clipped .game-announcements wrapper');
    assert.equal(cap.getAttribute('aria-live'), 'polite', 'captions keep aria-live="polite"');
    assert(d.querySelector('.game-announcements #next-chip'), 'next-move chip stays in the sr-only wrapper');
    assert(d.querySelector('.game-announcements #progress-status'), 'progress status stays in the sr-only wrapper');
    assert(!d.querySelector('#cancelled-tally') && !d.querySelector('.seam-tally'), 'no cancelled tally');
    checks++;
    t.close();
  }

  // Slots are centred in their rows (Play parity): the object box is
  // rowHeight-8 tall inside a rowHeight row, so its translate carries
  // +4px — every object sits on its band centre, never 4px high.
  // (jsdom reports clientWidth 0, so rowHeight is its 22px floor.)
  {
    t = boot(78, 35);
    await settle(t);
    d = t.w.document;
    const geometry = t.w.QuestGeometry.create(200, 'cars');
    for (const side of ['left', 'right']) {
      const nodes = Array.from(d.querySelectorAll('#' + side + '-grid .obj'));
      assert(nodes.length > 0, side + ': objects rendered');
      nodes.forEach(n => {
        const m = /translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)/.exec(n.style.transform || '');
        assert(m, side + ': object has a translate transform');
        const slot = geometry.slot(+n.dataset.x, +n.dataset.y);
        const expectY = slot.top;
        assert(Math.abs(parseFloat(m[2]) - expectY) < 0.01,
          `${side}: object y ${m[2]} == row ${n.dataset.y} centred (${expectY})`);
        assert(Math.abs(parseFloat(n.style.height) - slot.height) < 0.01,
          `${side}: slot is rowHeight-8 tall (${n.style.height})`);
      });
    }
    checks++;
    t.close();
  }

  // Clear the previous fixture's overlay along with the cancelled objects.
  t = boot(5, 3, true);
  await settle(t);
  d = t.w.document;
  while (d.body.dataset.phase !== 'complete') {
    d.querySelector('.choice-btn').click();
    await settle(t);
  }
  assert.equal(d.querySelectorAll('#corridor-pairs .pair-bond').length, 3);
  // Celebration settles into arithmetic review; Next releases the
  // banner choices, then New Mystery resets the board.
  const reviewReady = () => { const r = d.querySelector('#review-next');
    return r && !r.hidden && !r.disabled; };
  for (let i = 0; i < 4000 && !reviewReady() &&
       (d.querySelector('#new-mystery').hidden || d.querySelector('#new-mystery').disabled); i++) {
    await flush(); drainSpeech(t); resolveAnims(t); await sleep(30);
  }
  if (reviewReady()) {
    assert.equal(d.querySelectorAll('#corridor-pairs .pair-bond').length, 3,
      'completed corridor retained during review');
    d.querySelector('#review-next').click();
  }
  for (let i = 0; i < 100 && (d.querySelector('#new-mystery').hidden || d.querySelector('#new-mystery').disabled); i++) {
    await flush(); drainSpeech(t); resolveAnims(t); await sleep(30);
  }
  d.querySelector('#new-mystery').click();
  await flush(); drainSpeech(t); resolveAnims(t); await settle(t);
  assert.equal(d.querySelectorAll('#corridor-pairs .pair-bond').length, 0,
  'reset clears corridor pairs');
  t.close(); checks++;

  console.log(`Flight: ${checks} moves passed; matching objects pair in the shared corridor, cancel in sync and preserve identities coupled.`);
})().catch(e => { console.error(e); process.exitCode = 1; });
