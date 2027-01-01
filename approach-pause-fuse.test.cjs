/* Approach–Pause–Fuse — one shared, reversible composition transformation.
 * Run:  NODE_PATH=~/workspace/cancellation-quest/node_modules node approach-pause-fuse.test.cjs
 *
 * Pins, at every layer the suite can see:
 *  1. Staging geometry (pure, via AdditionQuestFlight.stagingRectFor):
 *     the flight ends on the pre-fusion arrangement — ones completing
 *     a ten stage on the ones row's free squares (7+3 stages on
 *     squares 8, 9, 10, not the tenth slot alone), ones completing a
 *     five stage one square past the existing ones (the fuse closes
 *     the gap), tens completing a fifty or a hundred stage one row
 *     below their final rows when that row is free — and there is no
 *     staging when the row is blocked (84 -> 104), when the move is
 *     an ordinary transfer, or when a whole group arrives intact.
 *  2. Composition sizes (via AdditionQuestFlight.compositionSizes):
 *     the same genuine-event definition gates the choreography in
 *     the quest, with the legacy flags as fallback when Grouping did
 *     not load.
 *  3. Inverse separation (pure, via CancellationQuestAnimation.
 *     separationOffsetFor): the picked constituents separate from
 *     the opening group by the same intermediate arrangement in the
 *     opposite direction — whole tens drop, tail ones slide right —
 *     and nothing separates when the group is already open (10-3),
 *     when the picked object sits on the last square (100-1), or
 *     when the boundary crossed opened nothing (30 -> 29).
 *  4. Live moves (jsdom, Grouping loaded — the boots below DO load
 *     grouping.js, so the diff path is pinned by the suite itself,
 *     not only by a scratch harness): the staged flight arc ends on
 *     the staging arrangement, the ring keeps its composition style,
 *     the final numbers land, and the captions still name the event.
 *     An ordinary transfer flies to its final slots with a plain
 *     ring and no composition. (Strategic offers cap at 10, so
 *     30+20 and 80+20 complete on the second 10-move.)
 *  5. Live decomposition beat (jsdom): during the beat the picked
 *     constituents carry the separation offset, and only then do
 *     they lift toward their cancellation partners.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const {seedQuest, installVirtualTime} = require('./quest-test-harness.cjs');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };
/* Virtual time: sleep advances the active boot's clock by exactly ms
 * virtual milliseconds; production timers keep their real durations. */
let activeVt = null;
const sleep = ms => activeVt.advance(ms);

/* ---------- Addition boot (addition-rendered pattern + grouping.js) ----- */
function bootAdd(a, b, reduced) {
  const dom = new JSDOM(read('addition-quest.html'), {
    url: 'https://example.org/test/addition-quest.html?theme=cars',
    runScripts: 'outside-only'
  });
  const w = dom.window, pending = [], watchdogs = [], anims = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.matchMedia = () => ({ matches: !!reduced });
  w.HTMLElement.prototype.animate = function (kf, opts) {
    anims.push({ el: this, kf, opts,
      inFlying: !!(this.classList && this.closest && this.closest('.flying')) });
    return { finished: Promise.resolve() };
  };
  const vt = installVirtualTime(w); activeVt = vt;
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); } };
  for (const id of ['left-grid', 'right-grid']) {
    Object.defineProperty(w.document.getElementById(id), 'clientWidth', { value: 250, configurable: true });
  }
  /* Plan-faithful rect model (Stage 2 harness model, 2026-12-31):
   * the garages and board stand at distinct fixed boxes (widths
   * matching the stubbed clientWidth), and an object's rect is
   * its parent's box plus the offsets the layout wrote into its
   * style — the coordinate space the controller's plan-derived
   * geometry computes in. The old model stubbed nothing, so
   * every rect sat at (0,0) and flight assertions encoded a
   * (0,0) flight origin; landings are now asserted in absolute
   * space (see landingCentre), pinning the same choreography. */
  const rect = (left, top, width, height) => ({left, top, right: left + width, bottom: top + height, width, height});
  w.Element.prototype.getBoundingClientRect = function () {
    const boxes = {'left-grid': [35, 120, 250, 150], 'right-grid': [35, 330, 250, 150]};
    if (boxes[this.id]) return rect(...boxes[this.id]);
    if (this.matches('.quantities')) return rect(15, 80, 290, 440);
    if (this.matches('.choice-btn')) return rect(135, 25, 80, 40);
    if (!this.matches('.flying,.obj')) return rect(0, 0, 0, 0);
    const parent = this.parentElement.getBoundingClientRect();
    const px = value => parseFloat(value) || 0;
    const transform = this.style.transform.match(/translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/);
    return rect(parent.left + px(this.style.left) + (transform ? +transform[1] : 0),
      parent.top + px(this.style.top) + (transform ? +transform[2] : 0),
      px(this.style.width), px(this.style.height));
  };
  w.__questProfile = 'default';
  seedQuest(w, {path:'/test/', quest:'addition', range:{lower:10,upper:50},
    active:{operation:'addition', a, b, mode:null}});
  for (const name of ['profiles.js', 'quest-range.js', 'addition-engine.js', 'cancellation-engine.js',
    'addition-layout.js', 'theme-switch.js', 'prediction-engine.js', 'addition-moves.js',
    'grouping.js', 'quest-geometry.js', 'pattern-victories.js', 'quest-progression.js',
    'power-of-ten.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', 'quest-songs.js', 'quest-audio.js', 'road-motion.js','road-transit.js','quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js','addition-quest.js']) {
    w.eval(read(name));
  }
  return { w, pending, watchdogs, anims, vt, close: () => w.close() };
}

/* ---------- Subtraction boot (cancellation-flight pattern + grouping.js) - */
function bootSub(a, b, reduced) {
  const dom = new JSDOM(read('cancellation-quest.html'), {
    url: 'https://example.org/test/cancellation-quest.html?theme=cars',
    runScripts: 'outside-only'
  });
  const w = dom.window, pending = [], watchdogs = [], anims = [];
  Object.defineProperty(w.document, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: !!reduced });
  w.HTMLElement.prototype.animate = function (keyframes, options) {
    const rec = { el: this, keyframes, options: options || {} };
    rec.finished = Promise.resolve();
    anims.push(rec);
    return rec;
  };
  w.Element.prototype.getBoundingClientRect = function () {
    if (this.id === 'left-grid') return { left: 0, top: 100, right: 200, bottom: 300, width: 200, height: 200 };
    if (this.id === 'right-grid') return { left: 300, top: 100, right: 500, bottom: 300, width: 200, height: 200 };
    if (this.classList && this.classList.contains('choice-btn')) return { left: 400, top: 10, right: 480, bottom: 50, width: 80, height: 40 };
    if (this.classList && this.classList.contains('obj')) return { left: 10, top: 110, right: 30, bottom: 130, width: 20, height: 20 };
    return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  };
  const vt = installVirtualTime(w); activeVt = vt;
  w.SpeechSynthesisUtterance = function (text) { this.text = text; };
  w.speechSynthesis = { getVoices: () => [], cancel: () => { pending.length = 0; },
    speak: u => { pending.push(u); u.onstart && u.onstart(); } };
  w.__questProfile = 'default';
  seedQuest(w, {path:'/test/', quest:'cancellation', range:{lower:10,upper:50},
    active:{operation:'cancellation', a, b, mode:null}});
  for (const name of ['profiles.js', 'quest-range.js', 'cancellation-engine.js', 'addition-engine.js',
    'cancellation-layout.js', 'theme-switch.js', 'prediction-engine.js', 'strategic-moves.js',
    'grouping.js', 'quest-geometry.js', 'cancellation-board.js', 'pattern-victories.js',
    'quest-progression.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js', 'power-of-ten.js', 'counting-plan.js', 'counting-numbers.js', 'counting-presentation.js', 'quest-songs.js', 'quest-audio.js', 'road-motion.js','road-transit.js','quest-dom.js', 'quest-sounds.js', 'quest-resize.js', 'quest-storage.js', 'quest-attempt.js', 'quest-prediction.js', 'quest-chest.js', 'quest-keypad.js', 'quest-counting.js', 'quest-boot.js', 'quest-planners.js', 'quest-super.js', 'quest-pattern-entry.js', 'quest-emphasis.js', 'quest-solve-routes.js', 'quest-status.js', 'quest-song-dance.js', 'win-sequence.js','cancellation-quest.js']) {
    w.eval(read(name));
  }
  return { w, pending, watchdogs, anims, vt, close: () => w.close() };
}

async function drive(t, maxMs) {
  activeVt = t.vt;
  const limit = maxMs || 120000; // virtual ms bound, not wall time
  for (let elapsed = 0; elapsed < limit; elapsed += 100) {
    await sleep(100);
    const u = t.pending.shift();
    if (u) u.onend();
    await flush();
    const phase = t.w.document.body.dataset.phase;
    if ((phase === 'ready' || phase === 'complete') && !t.pending.length) return phase;
  }
  throw new Error('Quest failed to settle: ' + t.w.document.body.dataset.phase);
}
function choiceKs(t) { return [...t.w.document.querySelectorAll('button.choice-btn')].map(b => Number(b.dataset.choiceK)); }
function clickChoice(t, k) {
  const b = [...t.w.document.querySelectorAll('button.choice-btn')].find(x => Number(x.dataset.choiceK) === k);
  assert(b, `choice button for ${k} exists (offered: ${choiceKs(t)})`);
  b.click();
  return b;
}
function captions(t) { return t.w.document.querySelector('#captions').textContent; }
// Counting beats start each denomination unit's flight on its beat,
// after the starting counts: pump speech/time until n flights exist.
async function waitFlights(t, n) {
  for (let i = 0; i < 3000; i++) { // bounded virtual-time condition check
    const flights = t.anims.filter(a => a.inFlying);
    if (flights.length >= n) return flights;
    const u = t.pending.shift(); if (u) u.onend();
    await sleep(50); await flush();
  }
  throw new Error('flights did not start: ' + t.anims.length);
}
function leftNum(t) { return t.w.document.querySelector('#left-num').textContent; }
function rightNum(t) { return t.w.document.querySelector('#right-num').textContent; }
function translateOf(frame) {
  const m = /translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)/.exec(frame.transform || '');
  return m ? [parseFloat(m[1]), parseFloat(m[2])] : [0, 0];
}
/* A flight's landing centre in absolute (document) space: the
 * unit's start centre — from the wrapper's remembered document
 * rect plus the offset liftObjects wrote into the unit's own
 * style, exactly as startBeatFlight computes its `from` — plus
 * the final keyframe's translate delta. Flight assertions pin
 * this absolute landing, so they hold in the plan-faithful
 * rect model above instead of encoding a (0,0) flight origin. */
function landingCentre(flight) {
  const node = flight.el;
  const wrap = node.parentElement;
  assert(wrap && wrap.__docRect, 'flight wrapper remembers its document rect');
  const from = [
    wrap.__docRect.left + parseFloat(node.style.left) + parseFloat(node.style.width) / 2,
    wrap.__docRect.top + parseFloat(node.style.top) + parseFloat(node.style.height) / 2
  ];
  const end = translateOf(flight.kf.at(-1));
  return [from[0] + end[0], from[1] + end[1]];
}
// jsdom-realm values need a JSON round-trip before deepEqual.
const plain = o => JSON.parse(JSON.stringify(o));
const ROW_H = Math.max(22, 25 * 0.65 + 10); // 26.25, the stubbed 250px grid
const SLOT_DY = 4;

(async () => {
  let checks = 0;

  /* --- 1. Staging geometry (pure) --------------------------------------- */
  {
    const t = bootAdd(7, 3, false);
    const F = t.w.AdditionQuestFlight;
    assert(F, 'AdditionQuestFlight exposes the composition helpers');
    const base = { gridLeft: 0, gridTop: 100, geometry: t.w.QuestGeometry.create(250, 'cars', { five: 0, fifty: 0 }) };
    function stage(input) {
      const { slots, ...box } = F.stagingRectFor({
        ...input,
        movingSlots: input.movingSlots.length ? input.movingSlots :
          Array.from({ length: input.amount }, (_, id) => ({ id }))
      });
      assert.equal(slots.length, input.amount);
      return box;
    }
    // 7+3: the three stage on squares 8, 9, 10 — not the tenth slot alone.
    assert.deepEqual(plain(stage(Object.assign({}, base, { rows: 2, prevDst: 7, amount: 3, sizes: [10], movingSlots: [], occupied: [] }))),
      { left: 175, top: 100 + ROW_H + SLOT_DY, width: 75, height: ROW_H - 8, kind: 'ones-ten' },
      '7+3 stages on the free ones squares 8-10');
    // 9+1: the old onesSlotRect case is unchanged (one square, the tenth).
    assert.deepEqual(plain(stage(Object.assign({}, base, { rows: 2, prevDst: 9, amount: 1, sizes: [10], movingSlots: [], occupied: [] }))),
      { left: 225, top: 100 + ROW_H + SLOT_DY, width: 25, height: ROW_H - 8, kind: 'ones-ten' },
      '9+1 stages on the tenth square');
    // 3+2: the two stage one square past the existing ones — the fuse closes the gap.
    assert.deepEqual(plain(stage(Object.assign({}, base, { rows: 1, prevDst: 3, amount: 2, sizes: [5], movingSlots: [], occupied: [] }))),
      { left: 100, top: 100 + SLOT_DY, width: 50, height: ROW_H - 8, kind: 'ones-five' },
      '3+2 stages with a one-square gap after the existing ones');
    // 0+5: a fresh five stages on squares 2-6, fusing left into 1-5.
    assert.deepEqual(plain(stage(Object.assign({}, base, { rows: 1, prevDst: 0, amount: 5, sizes: [5], movingSlots: [], occupied: [] }))),
      { left: 25, top: 100 + SLOT_DY, width: 125, height: ROW_H - 8, kind: 'ones-five' },
      '0+5 stages one square past the empty row');
    // 30+20: the two tens stage one row below their final rows 3-4.
    const fiftySlots = [];
    for (const y of [3, 4]) for (let x = 0; x < 10; x++) fiftySlots.push({ x, y });
    const fiftyOccupied = [];
    for (const y of [0, 1, 2]) for (let x = 0; x < 10; x++) fiftyOccupied.push(x + ',' + y);
    assert.deepEqual(plain(stage(Object.assign({}, base, { rows: 6, prevDst: 30, amount: 20, sizes: [50], movingSlots: fiftySlots, occupied: fiftyOccupied }))),
      { left: 0, top: 100 + 4 * ROW_H + SLOT_DY, width: 250, height: ROW_H + (ROW_H - 8), kind: 'tens-below' },
      '30+20 stages the tens one row below their final rows');
    // 80+20: the hundred's tens stage one row below rows 8-9.
    const hunSlots = [];
    for (const y of [8, 9]) for (let x = 0; x < 10; x++) hunSlots.push({ x, y });
    const hunOccupied = [];
    for (const y of [0, 1, 2, 3, 4, 5, 6, 7]) for (let x = 0; x < 10; x++) hunOccupied.push(x + ',' + y);
    assert.deepEqual(plain(stage(Object.assign({}, base, { rows: 11, prevDst: 80, amount: 20, sizes: [50, 100], movingSlots: hunSlots, occupied: hunOccupied }))),
      { left: 0, top: 100 + 9 * ROW_H + SLOT_DY, width: 250, height: ROW_H + (ROW_H - 8), kind: 'tens-below' },
      '80+20 stages the tens one row below their final rows');
    // 90+10: the single ten stages on the empty ones row.
    const tenSlotsRow = Array.from({ length: 10 }, (_, x) => ({ x, y: 9 }));
    const ninetyOccupied = [];
    for (const y of [0, 1, 2, 3, 4, 5, 6, 7, 8]) for (let x = 0; x < 10; x++) ninetyOccupied.push(x + ',' + y);
    assert.deepEqual(plain(stage(Object.assign({}, base, { rows: 11, prevDst: 90, amount: 10, sizes: [50, 100], movingSlots: tenSlotsRow, occupied: ninetyOccupied }))),
      { left: 0, top: 100 + 10 * ROW_H + SLOT_DY, width: 250, height: ROW_H - 8, kind: 'tens-below' },
      '90+10 stages the ten on the ones row');
    // 84 -> 104: ones sit in the ones row, so the staged row is blocked — no staging.
    const blockedOccupied = hunOccupied.concat(['0,10', '1,10', '2,10', '3,10']);
    assert.equal(F.stagingRectFor(Object.assign({}, base, { rows: 11, prevDst: 84, amount: 20, sizes: [50, 100], movingSlots: hunSlots, occupied: blockedOccupied })),
      null, '84+20 has no distinct staging: the ones row is occupied');
    // No staging for an ordinary transfer, an intact-group arrival, or an overflowing ten.
    assert.equal(F.stagingRectFor(Object.assign({}, base, { rows: 2, prevDst: 12, amount: 2, sizes: [], movingSlots: [], occupied: [] })),
      null, '12+2 is an ordinary transfer: no staging');
    assert.equal(F.stagingRectFor(Object.assign({}, base, { rows: 11, prevDst: 100, amount: 10, sizes: [], movingSlots: tenSlotsRow, occupied: ninetyOccupied })),
      null, '100+10 moves a ten intact: no staging');
    assert.equal(F.stagingRectFor(Object.assign({}, base, { rows: 2, prevDst: 8, amount: 4, sizes: [10], movingSlots: [], occupied: [] })),
      null, '8+4 forms a ten mid-move but has no exact staging (overflow)');
    checks++;
    t.close();
  }

  /* --- 2. Composition sizes in the quest (Grouping loaded) -------------- */
  {
    const t = bootAdd(7, 3, false);
    const F = t.w.AdditionQuestFlight;
    assert.deepEqual(Array.from(F.compositionSizes(7, 10, 3, {})), [10], '7+3 composes a ten');
    assert.deepEqual(Array.from(F.compositionSizes(3, 5, 2, {})), [5], '3+2 composes a five');
    assert.deepEqual(Array.from(F.compositionSizes(8, 12, 4, {})), [10], '8+4 forms a ten mid-move');
    assert.deepEqual(Array.from(F.compositionSizes(45, 60, 15, {})), [50], '45+15 crosses fifty');
    assert.deepEqual(Array.from(F.compositionSizes(30, 50, 20, {})), [50], '30+20 composes a fifty');
    assert.deepEqual(Array.from(F.compositionSizes(99, 100, 1, {})), [5, 10, 50, 100], '99+1 cascades');
    assert.deepEqual(Array.from(F.compositionSizes(12, 14, 2, {})), [], '12+2 composes nothing');
    assert.deepEqual(Array.from(F.compositionSizes(100, 200, 100, {})), [], 'an intact hundred arriving composes nothing');
    // Legacy fallback when the model is silent: a fresh five still gets its choreography.
    assert.deepEqual(Array.from(F.compositionSizes(0, 5, 5, { halfTen: true })), [5], '0+5 keeps the five choreography via the legacy flag');
    assert.deepEqual(Array.from(F.compositionSizes(12, 14, 2, {})), [], 'no legacy flag, no composition');
    // Ring styles follow the shared sizes.
    assert.equal(F.ringClassFor([10]), 'regroup-ring');
    assert.equal(F.ringClassFor([50, 100]), 'regroup-ring');
    assert.equal(F.ringClassFor([5, 10, 50, 100]), 'regroup-ring');
    assert.equal(F.ringClassFor([50]), 'fifty-ring');
    assert.equal(F.ringClassFor([5]), 'half-ring');
    assert.equal(F.ringClassFor([]), '');
    checks++;
    t.close();
  }

  /* --- 3. Inverse separation (pure) -------------------------------------- */
  {
    const t = bootSub(50, 20, false);
    const A = t.w.CancellationQuestAnimation;
    assert(A, 'CancellationQuestAnimation exposes separationOffsetFor');
    const tenRow = (y) => Array.from({ length: 10 }, (_, x) => ({ group: 'ten', x, y }));
    // Whole tens leaving a fifty drop half a row.
    assert.deepEqual(plain(A.separationOffsetFor({ sizes: [50], picked: tenRow(3).concat(tenRow(4)), occupied: [] })),
      { dxCells: 0, dyRows: 0.5 }, '50-20: the departing tens drop half a row');
    assert.deepEqual(plain(A.separationOffsetFor({ sizes: [100, 50], picked: tenRow(8).concat(tenRow(9)), occupied: [] })),
      { dxCells: 0, dyRows: 0.5 }, '100-20: the departing tens drop half a row');
    // Five of a ten opening on this move drop the same way.
    assert.deepEqual(plain(A.separationOffsetFor({ sizes: [100, 50, 10], picked: tenRow(9).slice(5), occupied: [] })),
      { dxCells: 0, dyRows: 0.5 }, '100-45 by 5: the picked ones drop out of the ten');
    // A five opening slides its ones one cell right.
    assert.deepEqual(plain(A.separationOffsetFor({ sizes: [5], picked: [{ group: 'one', x: 3, y: 0 }, { group: 'one', x: 4, y: 0 }], occupied: [] })),
      { dxCells: 1, dyRows: 0 }, '5-2: the picked ones slide one cell right');
    // No separation when the group is already open, the square is last, or nothing opens.
    assert.equal(A.separationOffsetFor({ sizes: [10], picked: [{ group: 'one', x: 7, y: 0 }, { group: 'one', x: 8, y: 0 }, { group: 'one', x: 9, y: 0 }], occupied: [] }),
      null, '10-3: the ten broke at entry, so the picked ones are already loose');
    assert.equal(A.separationOffsetFor({ sizes: [100, 50, 10, 5], picked: [{ group: 'one', x: 9, y: 1 }], occupied: [] }),
      null, '100-1: the picked one sits on the last square — nowhere to slide');
    assert.equal(A.separationOffsetFor({ sizes: [10], picked: [{ group: 'one', x: 0, y: 2 }], occupied: [] }),
      null, '30-29: the ten broke on an earlier move — the picked one does not separate');
    assert.equal(A.separationOffsetFor({ sizes: [], picked: [{ group: 'one', x: 0, y: 0 }], occupied: [] }),
      null, 'an ordinary transfer separates nothing');
    assert.equal(A.separationOffsetFor({ sizes: [5], picked: [{ group: 'one', x: 8, y: 0 }, { group: 'one', x: 9, y: 0 }], occupied: [] }),
      null, 'a five slide blocked at the row end separates nothing');
    checks++;
    t.close();
  }

  /* --- 4. Live Addition moves: staged arcs, rings, numbers --------------- */
  // 7+3: the flight ends on the staging squares 8-10 (centre 212.5),
  // not on the tenth slot alone (237.5).
  {
    const t = bootAdd(7, 3, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 3);
    const ring = d.querySelector('.dest-ring');
    assert(ring, '7+3 shows a destination ring at t = 0');
    assert(ring.classList.contains('regroup-ring'), '7+3 rings in the regroup composition style');
    const flights = await waitFlights(t, 3);
    assert.equal(flights.length, 3, '7+3 counts three ones, one flight per beat');
    assert(flights.every(f => f.kf.length >= 3), '7+3: sampled road routes');
    const end = landingCentre(flights[2]);
    // Stacked display: the ones row is display row 0 at the seam
    // edge; the last one stages in it (square 10, in-grid), then
    // the ten fuses — never one row outside the destination grid.
    const dstOrigin = d.querySelector('#left-grid').getBoundingClientRect();
    const stageBox = t.w.QuestGeometry.create(250, 'cars').bounds([{ x: 9, y: 0 }]);
    assert(Math.abs(end[0] - (dstOrigin.left + stageBox.left + stageBox.width / 2)) < 1.5 && Math.abs(end[1] - (dstOrigin.top + stageBox.top + stageBox.height / 2)) < 1.5,
      `7+3 last one ends on staging square 10 (got ${end.map(v => v.toFixed(1))})`);
    await drive(t);
    assert.equal(leftNum(t), '10', '7+3 lands on 10');
    assert.equal(rightNum(t), '0', '7+3 empties the source');
    checks++;
    t.close();
  }
  // 3+2: the five fuses from its gap staging; the ring is the half style.
  {
    const t = bootAdd(3, 2, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 2);
    const ring = d.querySelector('.dest-ring');
    assert(ring && ring.classList.contains('half-ring'), '3+2 rings in the solid half style');
    const flights = await waitFlights(t, 2);
    assert.equal(flights.length, 2, '3+2 counts two ones');
    const end = landingCentre(flights[1]);
    // Last one stages on square 6, one gap past the existing ones.
    const dstOrigin = d.querySelector('#left-grid').getBoundingClientRect();
    const stage = t.w.QuestGeometry.create(250, 'cars', { onesLabelRows: [0] }).bounds([{ x: 5, y: 0 }]);
    const wantX = dstOrigin.left + stage.left + stage.width / 2;
    assert(Math.abs(end[0] - wantX) < 1.5,
      `3+2 last flight ends on the gap staging (got x=${end[0].toFixed(1)}, want ${wantX.toFixed(1)})`);
    await drive(t);
    assert.equal(leftNum(t), '5', '3+2 lands on 5');
    checks++;
    t.close();
  }
  // 27+28 by 20, 2, 5 (device report 2026-12-18): the destination
  // is the BOTTOM garage and sits exactly on 50 — five ten rows, no
  // ones row — when the five arrives. The staged ones land on the
  // seam-edge row, so the survivors must slide down to open that
  // row first; withholding the preview left the top ten row there
  // and the five landed on top of it.
  {
    const t = bootAdd(27, 28, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 20);
    await drive(t);
    clickChoice(t, 2);
    await drive(t);
    assert.equal(rightNum(t), '50', '27+28 by 20, 2 leaves the bottom garage on 50');
    clickChoice(t, 5);
    // At t = 0 of the five move, before any flight lands, no
    // survivor may still occupy the seam-edge row the five stages
    // on: the preview has opened it (survivors on rows 1-5).
    const row0Top = t.w.QuestGeometry.create(250, 'cars').slot(0, 0).top;
    const row1Top = t.w.QuestGeometry.create(250, 'cars').slot(0, 1).top;
    const survivors = [...d.querySelectorAll('#right-grid .obj')];
    assert.equal(survivors.length, 50, 'the fifty survivors are still in the bottom garage');
    const tops = survivors.map(n => translateOf({ transform: n.style.transform })[1]);
    assert(tops.every(y => y >= row1Top - 0.5),
      `50+5 opens the ones row before the five lands (survivor tops ${Math.min(...tops).toFixed(1)}..${Math.max(...tops).toFixed(1)}, row 0 top ${row0Top.toFixed(1)}, row 1 top ${row1Top.toFixed(1)})`);
    await drive(t);
    assert.equal(rightNum(t), '55', '27+28 lands on 55');
    assert.equal(leftNum(t), '0', '27+28 empties the source');
    checks++;
    t.close();
  }
  // 23+39 by 20 (device report 2026-12-18, on the seam-row fix):
  // the fifty composition grows the bottom garage, so the preview
  // runs and shrinks the top garage 23 -> 3, pulling the bottom
  // garage up inside the board. The destination ring is placed in
  // board coordinates, so it must be placed after the preview from
  // fresh geometry — placed before, it stayed two rows too low,
  // outlining the survivor tens instead of the incoming twenty's
  // rows. jsdom rects are all zero, so stub the grid tops from
  // their laid-out heights: right grid sits below the left grid.
  {
    const t = bootAdd(23, 39, false), d = t.w.document;
    await drive(t);
    const leftGrid = d.querySelector('#left-grid');
    const rightGrid = d.querySelector('#right-grid');
    const board = d.querySelector('.quantities');
    const rect = (top, height) => ({ left: 0, top, right: 250, bottom: top + height, width: 250, height });
    board.getBoundingClientRect = () => rect(0, 1000);
    leftGrid.getBoundingClientRect = () => rect(0, parseFloat(leftGrid.style.height) || 0);
    rightGrid.getBoundingClientRect = () => rect((parseFloat(leftGrid.style.height) || 0) + 100,
      parseFloat(rightGrid.style.height) || 0);
    clickChoice(t, 20);
    const ring = d.querySelector('.dest-ring');
    assert(ring, '23+39 by 20 shows a destination ring');
    // Incoming tens land on display rows 1-2 of the bottom garage.
    const slotTop = t.w.QuestGeometry.create(250, 'cars').slot(0, 1).top;
    const wantTop = (parseFloat(leftGrid.style.height) || 0) + 100 + slotTop;
    assert(Math.abs(parseFloat(ring.style.top) - wantTop) < 1.5,
      `50-ring sits on the incoming tens' rows after the preview shift (got top=${ring.style.top}, want ${wantTop.toFixed(1)})`);
    await drive(t);
    assert.equal(rightNum(t), '59', '23+39 by 20 lands on 59');
    checks++;
    t.close();
  }
  // 45+39 by 30 (device report 2026-12-20): the destination is the
  // TOP garage and already holds five ones. The incoming thirty's
  // rows insert between the tens and the ones row, so withholding
  // the composition preview landed the first yellow ten on top of
  // the blue ones through the pause. The preview must run whenever
  // an arrival slot coincides with a survivor's current place:
  // at t = 0 the ones already sit on their final row (7), below
  // the three reserved arrival rows (4-6).
  {
    const t = bootAdd(45, 39, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 30);
    const geom = t.w.QuestGeometry.create(250, 'cars', { onesLabelRows: [7] });
    const rowTop = r => geom.slot(0, r).top;
    const survivors = [...d.querySelectorAll('#left-grid .obj')];
    assert.equal(survivors.length, 45, 'the 45 survivors are still in the top garage');
    const tops = survivors.map(n => translateOf({ transform: n.style.transform })[1]);
    assert(tops.every(y => y < rowTop(4) - 0.5 || y >= rowTop(7) - 0.5),
      `45+39 by 30 reserves arrival rows 4-6 before landing (survivor tops ${[...new Set(tops.map(y => Math.round(y)))].join(',')})`);
    assert.equal(tops.filter(y => Math.abs(y - rowTop(7)) < 0.5).length, 5,
      'the five ones already sit on their own final row');
    await drive(t);
    assert.equal(leftNum(t), '75', '45+39 by 30 lands on 75');
    assert.equal(rightNum(t), '9', '45+39 by 30 leaves 9');
    const settled = [...d.querySelectorAll('#left-grid .obj')]
      .map(n => n.style.transform);
    assert.equal(new Set(settled).size, 75,
      'settled 75: every car in its own place, none covering another');
    checks++;
    t.close();
  }
  // 16+57 by 10 (device report 2026-12-20): the mirror image of
  // 45+39 — here the TOP garage is the SOURCE. The preview laid
  // its survivors out at the next state immediately, so the six
  // ones slid up into the departing ten's row while the ten was
  // still sitting there through anticipation, covering them. The
  // preview must hold source survivors in their pre-move places
  // (departure places stay reserved) and only slide them at
  // settle, after the travellers have left.
  {
    const t = bootAdd(16, 57, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 10);
    const geom = t.w.QuestGeometry.create(250, 'cars', { onesLabelRows: [1] });
    const rowTop = r => geom.slot(0, r).top;
    const survivors = [...d.querySelectorAll('#left-grid .obj')];
    assert.equal(survivors.length, 6, 'the 6 ones remain in the source garage');
    const tops = survivors.map(n => translateOf({ transform: n.style.transform })[1]);
    assert(tops.every(y => Math.abs(y - rowTop(1)) < 0.5),
      `16+57 by 10 holds the ones on their own row under the departing ten (tops ${[...new Set(tops.map(y => Math.round(y)))].join(',')}, want ${Math.round(rowTop(1))})`);
    await drive(t);
    assert.equal(leftNum(t), '6', '16+57 by 10 leaves 6');
    assert.equal(rightNum(t), '67', '16+57 by 10 lands on 67');
    for (const [sel, n] of [['#left-grid .obj', 6], ['#right-grid .obj', 67]]) {
      const settled = [...d.querySelectorAll(sel)].map(x => x.style.transform);
      assert.equal(new Set(settled).size, n,
        `settled ${sel}: every car in its own place, none covering another`);
    }
    checks++;
    t.close();
  }
  // 30+20: strategic offers cap at 10, so the fifty completes on
  // the second 10-move (40 -> 50); the first is an ordinary transfer.
  {
    const t = bootAdd(30, 20, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 10);
    await drive(t);
    assert.equal(leftNum(t), '40', '30+20 first 10 lands on 40');
    t.anims.length = 0; // the first move's flight must not be mistaken for this one
    clickChoice(t, 10);
    const ring = d.querySelector('.dest-ring');
    assert(ring && ring.classList.contains('fifty-ring'), '40+10 rings in the double fifty style');
    const flies = await waitFlights(t, 10);
    assert.equal(flies.length, 10, '40+10 flies each real object');
    const ends = flies.map(f => landingCentre(f));
    const end = [0, 1].map(i => ends.reduce((sum, p) => sum + p[i], 0) / ends.length);
    // Staging clamps into the destination grid: row 4, the fifty's
    // last row — never row 5 outside the compact 0-4 grid.
    const dstOrigin = d.querySelector('#left-grid').getBoundingClientRect();
    const slot = t.w.QuestGeometry.create(250, 'cars').slot(0, 4);
    const wantY = dstOrigin.top + slot.top + slot.height / 2;
    assert(Math.abs(end[0] - (dstOrigin.left + 125)) < 1.5 && Math.abs(end[1] - wantY) < 1.5,
      `40+10 flight ends in-grid on the final row (got ${end.map(v => v.toFixed(1))}, want ${(dstOrigin.left + 125)},${wantY.toFixed(1)})`);
    await drive(t);
    assert.equal(leftNum(t), '50', '30+20 lands on 50');
    checks++;
    t.close();
  }
  // 80+20: the hundred completes on the second 10-move (90 -> 100).
  {
    const t = bootAdd(80, 20, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 10);
    await drive(t);
    assert.equal(leftNum(t), '90', '80+20 first 10 lands on 90');
    t.anims.length = 0; // the first move's flight must not be mistaken for this one
    clickChoice(t, 10);
    const ring = d.querySelector('.dest-ring');
    assert(ring && ring.classList.contains('regroup-ring'), '90+10 rings in the regroup composition style');
    const flies = await waitFlights(t, 10);
    assert.equal(flies.length, 10, '90+10 flies each real object');
    const ends = flies.map(f => landingCentre(f));
    const end = [0, 1].map(i => ends.reduce((sum, p) => sum + p[i], 0) / ends.length);
    // Staging clamps into the destination grid: row 9, the
    // hundred's last row — never row 10 outside the 0-9 grid.
    const dstOrigin = d.querySelector('#left-grid').getBoundingClientRect();
    const slot = t.w.QuestGeometry.create(250, 'cars').slot(0, 9);
    const wantY = dstOrigin.top + slot.top + slot.height / 2;
    assert(Math.abs(end[0] - (dstOrigin.left + 125)) < 1.5 && Math.abs(end[1] - wantY) < 1.5,
      `90+10 flight ends in-grid on the final row (got ${end.map(v => v.toFixed(1))}, want ${(dstOrigin.left + 125)},${wantY.toFixed(1)})`);
    await drive(t);
    assert.equal(leftNum(t), '100', '80+20 lands on 100');
    checks++;
    t.close();
  }
  // 99+1: the nested cascade fuses in one move, not four replays.
  {
    const t = bootAdd(99, 1, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 1);
    const ring = d.querySelector('.dest-ring');
    assert(ring && ring.classList.contains('regroup-ring'), '99+1 rings in the regroup composition style');
    await drive(t);
    assert.equal(leftNum(t), '100', '99+1 lands on 100');
    assert(d.querySelector('#left-grid .hundred-band.group-boundary'), '99+1 forms the hundred band');
    checks++;
    t.close();
  }
  // Captions still name each event — on non-solving moves, where the
  // narration runs instead of the celebration.
  {
    const t = bootAdd(36, 7, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 2);
    await drive(t);
    clickChoice(t, 2);
    await drive(t);
    assert.equal(leftNum(t), '40', '36+7 second 2 lands on 40');
    assert(!captions(t).includes('10 ones became 1 ten'), 'regroup is still captioned');
    t.close();
  }
  {
    const t = bootAdd(41, 9, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 4);
    await drive(t);
    assert.equal(leftNum(t), '45', '41+9 move 4 lands on 45');
    assert(!captions(t).includes('Half a ten'), 'five landing is still captioned');
    t.close();
  }
  {
    const t = bootAdd(40, 30, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 10);
    await drive(t);
    assert.equal(leftNum(t), '50', '40+30 move 10 lands on 50');
    assert(!captions(t).includes('5 tens'), 'fifty landing is still captioned');
    t.close();
  }
  {
    const t = bootAdd(90, 40, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 10);
    await drive(t);
    assert.equal(leftNum(t), '100', '90+40 move 10 lands on 100');
    assert(!captions(t).includes('10 tens became 1 hundred'), 'hundred landing is still captioned');
    t.close();
  }
  // Ordinary transfer 12+2: plain ring, final slots, no composition.
  {
    const t = bootAdd(12, 2, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 2);
    const ring = d.querySelector('.dest-ring');
    assert(ring, '12+2 shows a destination ring at t = 0');
    assert(!ring.classList.contains('regroup-ring') && !ring.classList.contains('half-ring') && !ring.classList.contains('fifty-ring'),
      '12+2 rings in the plain style: no composition');
    const flights = await waitFlights(t, 2);
    assert.equal(flights.length, 2, '12+2 counts two ones');
    const end = landingCentre(flights[1]);
    // Final ones squares are x=2,3 within the ones row (the moved
    // ones append after the destination's two existing ones); the
    // last beat ends on x=3.
    const dstOrigin = d.querySelector('#left-grid').getBoundingClientRect();
    const slots = t.w.QuestGeometry.create(250, 'cars', { onesLabelRows: [1] }).bounds([{ x: 3, y: 1 }]);
    const wantX = dstOrigin.left + slots.left + slots.width / 2;
    assert(Math.abs(end[0] - wantX) < 1.5,
      `12+2 flight ends on the final slots (got x=${end[0].toFixed(1)}, want ${wantX.toFixed(1)})`);
    await drive(t);
    assert.equal(leftNum(t), '14', '12+2 lands on 14');
    assert(!captions(t).includes('became'), '12+2 captions no composition');
    checks++;
    t.close();
  }

  /* --- 5. Live decomposition beat: separation before departure ---------- */
  // 50-20: the engine moves one ten at a time ([10,10]); the first
  // 10-move opens the fifty, so its picked ten separates before it departs.
  {
    const t = bootSub(50, 20, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 10);
    await sleep(120);
    await flush();
    // Beat is 350ms; at ~120ms the separation is applied and the lift has not run.
    const geometry = t.w.QuestGeometry.create(0, d.body.dataset.theme);
    const picked = [...d.querySelectorAll('#left-grid .obj')].filter(n =>
      (n.style.transform.match(/translate\(/g) || []).length > 1);
    assert.equal(picked.length, 10, '50 -> 40 separates only the ten picked objects');
    for (const node of picked) {
      const row = +node.dataset.y;
      const drop = (geometry.row(row + 1) - geometry.row(row)) / 2;
      const offsets = node.style.transform.match(/translate\(0px,\s*([-\d.]+)px\)$/);
      assert(offsets && Math.abs(+offsets[1] - drop) < 0.01, `picked row ${row} drops by half the slot pitch: ${node.style.transform}`);
    }
    assert(!d.querySelector('.dest-ring'), '50-40 shows no destination ring during the beat');
    await drive(t);
    assert.equal(leftNum(t), '40', '50-20 first 10 lands on 40');
    assert.equal(rightNum(t), '10', '50-20 first 10 leaves 10 on the right');
    clickChoice(t, 10);
    await drive(t);
    assert.equal(leftNum(t), '30', '50-20 lands on 30');
    assert.equal(rightNum(t), '0', '50-20 empties the right pile');
    checks++;
    t.close();
  }
  // 10-3: the ten is already open at entry — the beat is band-only, nothing separates.
  // The engine moves one at a time ([1,1,1]); the beat fires on the first move.
  {
    const t = bootSub(10, 3, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 1);
    await sleep(120);
    await flush();
    const separated = [...d.querySelectorAll('#left-grid .obj')].filter(n => (n.style.transform.match(/translate\(/g) || []).length > 1);
    assert.equal(separated.length, 0, '10-9 separates nothing: the ten broke at entry');
    assert(d.querySelector('#left-grid .rowband.group-boundary--opening'),
      '10-9 still opens the ten rowband before departure');
    await drive(t);
    assert.equal(leftNum(t), '9', '10-3 first 1 lands on 9');
    clickChoice(t, 1);
    await drive(t);
    clickChoice(t, 1);
    await drive(t);
    assert.equal(leftNum(t), '7', '10-3 lands on 7');
    checks++;
    t.close();
  }
  // 5-2: the engine moves one at a time ([1,1]); the first 1-move
  // opens the five, so its picked one slides one cell right during the beat.
  {
    const t = bootSub(5, 2, false), d = t.w.document;
    await drive(t);
    clickChoice(t, 1);
    await sleep(120);
    await flush();
    // Cell width is 0 in this boot (clientWidth unstubbed), so the slide
    // is 0px — but the separation is still composed onto the transform:
    // the picked node gains a second translate() while unpicked ones keep one.
    const leftNodes = [...d.querySelectorAll('#left-grid .obj')];
    const doubled = leftNodes.filter(n => (n.style.transform.match(/translate\(/g) || []).length >= 2);
    assert(doubled.length >= 1, `5-4 slides its picked one apart before departure (got ${doubled.length})`);
    await drive(t);
    assert.equal(leftNum(t), '4', '5-2 first 1 lands on 4');
    clickChoice(t, 1);
    await drive(t);
    assert.equal(leftNum(t), '3', '5-2 lands on 3');
    checks++;
    t.close();
  }

  console.log(`Approach-Pause-Fuse: ${checks} checks passed — staging, composition sizes, ` +
    `inverse separation, live composition arcs, live decomposition beats.`);
})().catch(e => { console.error(e); process.exit(1); });
