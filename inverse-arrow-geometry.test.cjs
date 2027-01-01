'use strict';
/* Arrow geometry at phone widths, v2 (Matt's approved
 * challenger, 2026-12-27): the arrows draw OUTSIDE the
 * sequence numbers on both lanes — right of the addition
 * lane's sequence column (its rows' last place), left of
 * the subtraction lane's (its first place) — in lane-local
 * LAYOUT coordinates, so scroll can never misalign them.
 * The direct arrow swoops in its own wider band outside the
 * hops, its bow clamped by the arc's true peak inside the
 * BOARD's edges. Every head is hand-drawn in the shaft's
 * own stroke (four quadratic segments per path: the shaft
 * and the head's three curves).
 *
 * From inverse-quest.css's declared numbers this suite
 * derives, for board widths 320 / 360 / 390, where the
 * sequence pills sit in lane coordinates (lane 66% of the
 * board at margin-left 34%; row grid 57cqw centred in the
 * lane; sequence pill 9.5cqw centred in its 13cqw column),
 * stubs the completed board with exactly that layout
 * (offsets for the points, rects for the board-relative
 * peak limits), runs a FULL replay dance, and asserts of
 * every drawn arrow:
 *  - every coordinate stays inside the board band (the
 *    peak limits), so no swoop ever leaves the board;
 *  - the shaft never bows back toward the digits past its
 *    endpoints' offset track, and the direct shaft's peak
 *    sits strictly outside every hop's peak (its own band);
 *  - no coordinate ever reaches a digit: the closest any
 *    part (a head barb, reaching back along the shaft) may
 *    come to the pill's outer edge still clears the
 *    digits' inset (30% of the pill width) inside it.
 * A real-browser pass on the built page backs this stubbed
 * drive (see the PR description); this suite is the
 * regression pin that runs everywhere. */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');
const FakeTimers = require('@sinonjs/fake-timers');
const source = readFileSync('inverse-quest.js', 'utf8');

const flush = async () => { for (let i = 0; i < 8; i++) await new Promise(setImmediate); };

function setup(path) {
  const {window} = new JSDOM(readFileSync('cancellation-quest.html', 'utf8'), {
    url: 'https://mathachoo.com' + path, runScripts: 'outside-only', pretendToBeVisual: true
  });
  window.QuestGeometry = require('./quest-geometry.js');
  window.QuestRange = require('./quest-range.js');
  window.CountingPlan = require('./counting-plan.js');
  window.CountingPresentation = require('./counting-presentation.js');
  window.QuestProfiles = require('./profiles.js');
  /* quest-celebration.js loads before the pair, as on the pages: its Speak is the shared component. */
  window.eval(readFileSync('quest-celebration.js', 'utf8'));
  window.eval(readFileSync('arrow-render.js', 'utf8'));
  window.eval(source);
  return window;
}

/* The layout derivation, from inverse-quest.css's declared
 * numbers: lane width fraction, grid width fraction, the
 * sequence column's place and the pill width (all in
 * board-width units; cqw = board width / 100). */
const LANE_FRac = 0.66, GRID_FRac = 0.57, PILL_FRac = 0.095;
function layoutFor(boardW) {
  const laneW = LANE_FRac * boardW;
  const gridW = GRID_FRac * boardW;
  const gridLeft = (laneW - gridW) / 2;
  const pillW = PILL_FRac * boardW;
  const pillInset = (0.13 * boardW - pillW) / 2;
  /* Subtraction lane: the sequence column is the FIRST
   * place; its pill's left edge, and the arrow track 3px
   * outside (left of) it. */
  const subPillLeft = gridLeft + pillInset;
  /* Addition lane: the sequence column is the LAST place —
   * the four places and gaps before it take 44cqw — and the
   * arrow track sits 3px outside (right of) its pill. */
  const addPillLeft = gridLeft + 0.44 * boardW + pillInset;
  return { boardW, laneW, laneH: 120, pillW,
    subPillLeft, addPillLeft,
    subPointX: subPillLeft - 3, addPointX: addPillLeft + pillW + 3,
    peakMax: laneW - 4, peakMin: -(boardW - laneW) + 4,
    boardMax: laneW, boardMin: -(boardW - laneW),
    digitInset: 0.30 * pillW };
}

function stubLayout(t, L) {
  const rect = (left, top, width, height) => ({
    left, top, width, height, right: left + width, bottom: top + height,
    x: left, y: top, toJSON() {} });
  t.board.getBoundingClientRect = () => rect(0, 0, L.boardW, L.laneH);
  t.doc.querySelectorAll('.iv-lane').forEach(lane => {
    lane.getBoundingClientRect = () =>
      rect(L.boardW - L.laneW, 0, L.laneW, L.laneH);
    Object.defineProperty(lane, 'offsetWidth', { value: L.laneW, configurable: true });
    Object.defineProperty(lane, 'offsetHeight', { value: L.laneH, configurable: true });
    const pillLeft = lane.dataset.op === 'addition' ? L.addPillLeft : L.subPillLeft;
    lane.querySelectorAll('.iv-left').forEach(term => {
      const v = +term.style.getPropertyValue('--val');
      term.getBoundingClientRect = () => rect(pillLeft, (13 - v) * 28, L.pillW, 28);
      Object.defineProperty(term, 'offsetLeft', { value: pillLeft, configurable: true });
      Object.defineProperty(term, 'offsetTop', { value: (13 - v) * 28, configurable: true });
      Object.defineProperty(term, 'offsetWidth', { value: L.pillW, configurable: true });
      Object.defineProperty(term, 'offsetHeight', { value: 28, configurable: true });
    });
  });
}

async function driveFullDance(t) {
  const song = t.song;
  for (const beat of t.plan.beats) {
    t.view.beat(beat);
    await flush();
  }
  t.view.complete();
  await flush();
  assert.ok(t.board.classList.contains('iv-compare'), 'pair completed');
  stubLayout(t, t.L);
  t.clock.tick(3300);
  t.doc.querySelector('.iv-replay').click();
  await flush();
  assert.ok(t.board.classList.contains('iv-dancing'), 'dance running');
  // Every line plus its draw, and the end fade's start.
  t.clock.tick(19765 + 350);
  await flush();
  assert.equal(song.lead, 'addition');
}

function numbers(d) {
  return d.match(/-?\d+(?:\.\d+)?/g).map(Number);
}
function quadAt(from, ctrl, to, t) {
  const u = 1 - t;
  return { x: u * u * from.x + 2 * u * t * ctrl.x + t * t * to.x,
    y: u * u * from.y + 2 * u * t * ctrl.y + t * t * to.y };
}
const rowCentre = v => (13 - v) * 28 + 14;

/* The points of one arrow's path, in order: shaft start
 * (painted), shaft control, shaft end / tip (painted), then
 * per head curve a control and a painted barb point, and
 * the tip again. PAINTED points get the strict checks:
 * inside the board's edges, at the rows, and never reaching
 * a digit (the pill's outer edge less the digits' inset is
 * the closest allowed approach — the painted head curves
 * lie inside their points' hull, so point checks bound them
 * too). CONTROL points are not painted: a quadratic's
 * control sits beyond its curve (the shaft's by exactly
 * bow/2, whose painted peak the sampling in
 * checkLaneArrows pins), so they get a slack band — except
 * the head's controls, which sit at the tip and must also
 * clear the digits. */
function checkPathPoints(boardW, L, op, add, e, pillEdge) {
  const painted = pi => pi % 2 === 0;
  for (let k = 0; k < e.n.length; k += 2) {
    const pi = k / 2;
    if (painted(pi)) {
      assert.ok(e.n[k] >= L.boardMin - 0.5 && e.n[k] <= L.boardMax + 0.5,
        boardW + 'px ' + op + ': painted x ' + e.n[k] + ' inside the board\'s edges');
      assert.ok(e.n[k + 1] >= -20 && e.n[k + 1] <= L.laneH + 20,
        boardW + 'px ' + op + ': y ' + e.n[k + 1] + ' at the board\'s rows');
    } else {
      assert.ok(e.n[k] >= L.peakMin - 20 && e.n[k] <= L.peakMax + 20,
        boardW + 'px ' + op + ': control x ' + e.n[k] + ' near the board');
      assert.ok(e.n[k + 1] >= -24 && e.n[k + 1] <= L.laneH + 24,
        boardW + 'px ' + op + ': control y ' + e.n[k + 1] + ' near the rows');
    }
    if (pi !== 1) {
      if (add) assert.ok(e.n[k] > pillEdge - L.digitInset,
        boardW + 'px ' + op + ': x ' + e.n[k] + ' never reaches the digits');
      else assert.ok(e.n[k] < pillEdge + L.digitInset,
        boardW + 'px ' + op + ': x ' + e.n[k] + ' never reaches the digits');
    }
  }
}

/* One lane's four arrows at one width: exact chain ends,
 * one hand-headed stroked path each, painted points inside
 * the board's edges and clear of the digits, the shaft
 * bowing outward only, the direct peak outside the hops. */
function checkLaneArrows(boardW, L, lane) {
  let count = 0;
    const op = lane.dataset.op;
    const add = op === 'addition';
    const pointX = add ? L.addPointX : L.subPointX;
    const pillEdge = add ? L.addPillLeft + L.pillW : L.subPillLeft;
    const drawn = [...lane.querySelectorAll('svg.iv-arrows path')];
    assert.equal(drawn.length, 4,
      boardW + 'px ' + op + ': 3 hops + 1 direct arrow in the lane');
    /* The expected hop chain and the direct arrow's ends,
     * in drawing order, from the declared corners. */
    const chain = add ? [[10, 11], [11, 12], [12, 13]] : [[13, 12], [12, 11], [11, 10]];
    const ends = drawn.map(p => {
      const n = numbers(p.getAttribute('d'));
      return { from: { x: n[0], y: n[1] }, ctrl: { x: n[2], y: n[3] },
        to: { x: n[4], y: n[5] }, n };
    });
    ends.forEach((e, i) => {
      const want = i < 3 ? chain[i] : [chain[0][0], chain[2][1]];
      assert.deepEqual(e.from, { x: pointX, y: rowCentre(want[0]) },
        boardW + 'px ' + op + ': arrow ' + i + ' starts at its corner\'s outside track');
      assert.deepEqual(e.to, { x: pointX, y: rowCentre(want[1]) },
        boardW + 'px ' + op + ': arrow ' + i + ' lands on its corner\'s outside track');
    });
    let hopPeak = add ? -Infinity : Infinity;
    ends.forEach((e, i) => {
      const p = drawn[i];
      assert.equal((p.getAttribute('d').match(/Q/g) || []).length, 4,
        boardW + 'px ' + op + ': arrow ' + i + ' is one stroked path, hand head included');
      checkPathPoints(boardW, L, op, add, e, pillEdge);
      // The shaft: sampled along its curve, it bows only
      // outward from its endpoints' track, inside the band.
      let peak = add ? -Infinity : Infinity;
      for (let s = 0; s <= 12; s++) {
        const q = quadAt(e.from, e.ctrl, e.to, s / 12);
        if (add) {
          assert.ok(q.x >= pointX - 0.5 && q.x <= L.peakMax + 0.5,
            boardW + 'px ' + op + ': shaft bows outward only (x ' + q.x.toFixed(1) + ')');
          peak = Math.max(peak, q.x);
        } else {
          assert.ok(q.x <= pointX + 0.5 && q.x >= L.peakMin - 0.5,
            boardW + 'px ' + op + ': shaft bows outward only (x ' + q.x.toFixed(1) + ')');
          peak = Math.min(peak, q.x);
        }
      }
      if (i < 3) hopPeak = add ? Math.max(hopPeak, peak) : Math.min(hopPeak, peak);
      else assert.ok(add ? peak > hopPeak : peak < hopPeak,
        boardW + 'px ' + op + ': the direct arrow sweeps in its own band outside the hops');
      count++;
    });
  return count;
}

async function geometryAt(boardW) {
  const w = setup('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  const clock = FakeTimers.withGlobal(w).install({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date',
      'performance', 'requestAnimationFrame', 'cancelAnimationFrame']
  });
  const song = { lead: null, live: false,
    play(lead) { song.lead = lead; song.live = true;
      return { promise: Promise.resolve(true), durationMs: 19765 }; },
    playing() { return song.live; },
    fade() { song.live = false; } };
  const view = w.InverseQuest.mount({a: 13, b: 3, operation: 'cancellation', inverse: 2},
    {leftSym: 'car-blue', rightSym: 'car-gold'}, () => false,
    doc.querySelector('#choice-row'), { song });
  const plan = w.CountingPlan.plan({operation: 'subtraction',
    left: 13, right: 3, destSide: 'left', amount: 3});
  const t = { w, doc, clock, song, view, plan, L: layoutFor(boardW),
    board: doc.querySelector('.iv-board') };
  await driveFullDance(t);
  const L = t.L;
  const overlays = doc.querySelectorAll('svg.iv-arrows');
  assert.equal(overlays.length, 2, boardW + 'px: both lanes carry overlays');
  overlays.forEach(svg => {
    assert.equal(svg.getAttribute('viewBox'),
      '0 0 ' + L.laneW + ' ' + L.laneH,
      boardW + 'px: the overlay is sized to its lane\'s layout box');
  });
  let paths = 0;
  doc.querySelectorAll('.iv-lane').forEach(lane => {
    paths += checkLaneArrows(boardW, L, lane);
  });
  assert.equal(paths, 8, boardW + 'px: 6 hops + 2 direct arrows drawn');
  view.remove();
  clock.uninstall();
  w.close();
}

(async () => {
  for (const boardW of [320, 360, 390]) await geometryAt(boardW);
  console.log('inverse-arrow-geometry.test.cjs: arrows outside on both lanes, hand heads clear of the digits, direct swoops in their own band inside the board at 320/360/390px');
})().catch(error => { console.error(error); process.exit(1); });
