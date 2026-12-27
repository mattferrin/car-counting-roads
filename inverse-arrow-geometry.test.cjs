'use strict';
/* Arrow geometry at phone widths (Matt's fix-first item for
 * the arrow rethink, 2026-12-27): the arrows draw in the
 * gutter the layout reserves LEFT of the sequence column —
 * the lane is 66% of the board (margin-left 34%), the row
 * grid is 57cqw of board width centred in the lane, and each
 * sequence pill is 9.5cqw wide centred in its 13cqw column.
 * From those declared numbers this suite derives, for board
 * widths 320 / 360 / 390, where the pills' left edges sit in
 * lane coordinates, stubs the completed board with exactly
 * that layout, runs a FULL replay dance, and asserts of every
 * drawn arrow:
 *  - every coordinate stays inside the lane (no clipping, no
 *    overflow past either edge);
 *  - the arc itself never enters the pill band — sampled
 *    along the curve, it stays at or left of the pills' edge;
 *  - the tip, which points into the pill's edge, reaches no
 *    further right than the digits' own left inset (30% of
 *    the pill width), so no arrow part ever covers a digit.
 * A real-Chromium pass at 320px on the built page backs this
 * stubbed drive (see the PR description); this suite is the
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
  window.eval(source);
  return window;
}

/* The layout derivation, from inverse-quest.css's declared
 * numbers: lane width fraction, grid width fraction, first
 * column width and pill width (all in board-width units). */
const LANE_FRac = 0.66, GRID_FRac = 0.57, COL_FRac = 0.13, PILL_FRac = 0.095;
function layoutFor(boardW) {
  const laneW = LANE_FRac * boardW;
  const gridW = GRID_FRac * boardW;
  const gridLeft = (laneW - gridW) / 2;
  const colCentre = gridLeft + COL_FRac * boardW / 2;
  const pillW = PILL_FRac * boardW;
  return { laneW, laneH: 120, edgeX: colCentre - pillW / 2, pillW,
    digitInset: 0.30 * pillW };
}

function stubLayout(t, L) {
  const rect = (left, top, width, height) => ({
    left, top, width, height, right: left + width, bottom: top + height,
    x: left, y: top, toJSON() {} });
  t.doc.querySelectorAll('.iv-lane').forEach(lane => {
    lane.getBoundingClientRect = () => rect(0, 0, L.laneW, L.laneH);
    lane.querySelectorAll('.iv-left').forEach(term => {
      const v = +term.style.getPropertyValue('--val');
      term.getBoundingClientRect = () => rect(L.edgeX, (13 - v) * 28, L.pillW, 28);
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

async function geometryAt(boardW) {
  const w = setup('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  const clock = FakeTimers.withGlobal(w).install({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date',
      'performance', 'requestAnimationFrame', 'cancelAnimationFrame']
  });
  const song = { lead: null, live: true,
    play(lead) { song.lead = lead; return { promise: Promise.resolve(true), durationMs: 19765 }; },
    playing() { return song.live; } };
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
      boardW + 'px: the overlay is sized to its lane');
  });
  let arcs = 0, tips = 0;
  doc.querySelectorAll('svg.iv-arrows path').forEach(path => {
    const n = numbers(path.getAttribute('d'));
    const isTip = path.classList.contains('iv-arrow-tip');
    // Every coordinate inside the lane.
    for (let i = 0; i < n.length; i += 2) {
      assert.ok(n[i] >= 0 && n[i] <= L.laneW,
        boardW + 'px: x ' + n[i] + ' inside the lane (0..' + L.laneW + ')');
      assert.ok(n[i + 1] >= -14 && n[i + 1] <= L.laneH + 14,
        boardW + 'px: y ' + n[i + 1] + ' at the board\'s rows');
    }
    if (isTip) {
      tips++;
      const maxX = Math.max(...n.filter((_, i) => i % 2 === 0));
      assert.ok(maxX <= L.edgeX + L.digitInset,
        boardW + 'px: the tip reaches ' + maxX + ', never past the digits\' inset ' +
          (L.edgeX + L.digitInset));
    } else {
      arcs++;
      const from = { x: n[0], y: n[1] }, ctrl = { x: n[2], y: n[3] }, to = { x: n[4], y: n[5] };
      for (let s = 0; s <= 12; s++) {
        const p = quadAt(from, ctrl, to, s / 12);
        assert.ok(p.x <= L.edgeX + 0.5,
          boardW + 'px: the arc stays in the gutter (x ' + p.x.toFixed(1) +
            ' <= pill edge ' + L.edgeX.toFixed(1) + ')');
        assert.ok(p.x >= 0, boardW + 'px: the arc never leaves the lane');
      }
    }
  });
  assert.equal(arcs, 8, boardW + 'px: 6 hops + 2 direct arrows drawn');
  assert.equal(tips, 8, boardW + 'px: every arrow carries its tip');
  view.remove();
  clock.uninstall();
  w.close();
}

(async () => {
  for (const boardW of [320, 360, 390]) await geometryAt(boardW);
  console.log('inverse-arrow-geometry.test.cjs: arrows stay in the gutter, inside the lane, clear of the digits at 320/360/390px');
})().catch(error => { console.error(error); process.exit(1); });
