'use strict';
/* The inverse pair's Speak framing (Matt, 2026-12-27,
 * reaffirmed 2026-12-31 when he approved the Power lesson's
 * Speak-scroll fix "for the inverse pair too"): a Speak press
 * that starts the replay frames the pair view — the board
 * with both lanes — so the arrow dance is visible while the
 * song plays. The framing lives where the song actually
 * starts (beginSongDance's frameBoard), not in the press
 * handler, so a press that starts nothing — and the
 * fade window of a re-press restart — never moves the view,
 * and a board already fully framed is never yanked.
 *
 * This suite pins that behaviour with stubbed geometry (the
 * board's rect is what frameBoard reads; jsdom's zeros made
 * it return early, which is why the choreography suites
 * never exercised it): board taller than the view and cut at
 * the top → one scroll to the board's top on the first
 * press, one more when a re-press's restart actually sings;
 * board already framed → no scroll at all. */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');
const FakeTimers = require('@sinonjs/fake-timers');
const source = readFileSync('inverse-quest.js', 'utf8');

let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise(setImmediate); };

function setup(path) {
  const { window } = new JSDOM(readFileSync('cancellation-quest.html', 'utf8'), {
    url: 'https://mathachoo.com' + path, runScripts: 'outside-only', pretendToBeVisual: true
  });
  window.QuestGeometry = require('./quest-geometry.js');
  window.QuestRange = require('./quest-range.js');
  window.CountingPlan = require('./counting-plan.js');
  window.CountingPresentation = require('./counting-presentation.js');
  window.QuestProfiles = require('./profiles.js');
  window.eval(readFileSync('quest-celebration.js', 'utf8'));
  window.eval(readFileSync('arrow-render.js', 'utf8'));
  window.eval(source);
  return window;
}

function completedPair() {
  const w = setup('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  const clock = FakeTimers.withGlobal(w).install({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date',
      'performance', 'requestAnimationFrame', 'cancelAnimationFrame']
  });
  const song = { lead: null, live: false, plays: 0,
    play(lead) { song.lead = lead; song.live = true; song.plays++;
      return { promise: Promise.resolve(true), durationMs: 19765 }; },
    fade() { song.live = false; },
    playing() { return song.live; } };
  const view = w.InverseQuest.mount({ a: 13, b: 3, operation: 'cancellation', inverse: 2 },
    { leftSym: 'car-blue', rightSym: 'car-gold' }, () => false,
    doc.querySelector('#choice-row'), { song });
  const plan = w.CountingPlan.plan({ operation: 'subtraction',
    left: 13, right: 3, destSide: 'left', amount: 3 });
  return { w, doc, clock, song, view, plan, board: doc.querySelector('.iv-board') };
}

async function driveToCompletion(t) {
  for (const beat of t.plan.beats) { t.view.beat(beat); await flush(); }
  t.view.complete();
  await flush();
  ok(t.board.classList.contains('iv-compare'), 'pair completed: board coloured');
  ok(!!t.doc.querySelector('.iv-replay'), 'speak button present at completion');
  /* The lane/term geometry the arrow dance reads (the
   * choreography suite's fixed layout). */
  t.doc.querySelectorAll('.iv-lane').forEach((lane) => {
    lane.getBoundingClientRect = () => ({ top: 109, left: 0, right: 211, bottom: 229, width: 211, height: 120 });
    Object.defineProperty(lane, 'offsetWidth', { value: 211, configurable: true });
    Object.defineProperty(lane, 'offsetHeight', { value: 120, configurable: true });
    lane.querySelectorAll('.iv-left').forEach((term) => {
      const v = +term.style.getPropertyValue('--val');
      term.getBoundingClientRect = () => ({ top: (13 - v) * 28, left: 20, right: 50, bottom: (13 - v) * 28 + 28, width: 30, height: 28 });
      Object.defineProperty(term, 'offsetLeft', { value: 20, configurable: true });
      Object.defineProperty(term, 'offsetTop', { value: (13 - v) * 28, configurable: true });
      Object.defineProperty(term, 'offsetWidth', { value: 30, configurable: true });
      Object.defineProperty(term, 'offsetHeight', { value: 28, configurable: true });
    });
  });
}

/* Capture scrolls; park the view at scrollY 400 in an 844px
 * viewport. The board's rect is a live function of the
 * scroll position (document top docTop, the given height),
 * as a real browser would report it. */
function parkView(t, docTop, height) {
  const view = { calls: [], setY(v) { y = v; } };
  let y = 400;
  Object.defineProperty(t.w, 'scrollY', { configurable: true, get: () => y });
  Object.defineProperty(t.w, 'innerHeight', { configurable: true, value: 844 });
  t.w.scrollTo = (a, b) => { const top = typeof a === 'object' ? a.top : b; view.calls.push(top); y = top; };
  t.board.getBoundingClientRect = () => ({ top: docTop - y, bottom: docTop - y + height,
    left: 0, right: 390, width: 390, height: height });
  return view;
}

(async () => {
  /* Board taller than the view, cut at the top: a starting
   * press frames it once (dest = scrollY + top − 8); a press
   * during the song is the Sing stop (no scroll, and no
   * restart follows it); a fresh press on the quiet face
   * sings from the top and frames it again. */
  {
    const t = completedPair();
    await driveToCompletion(t);
    const view = parkView(t, 100, 1200);
    t.clock.tick(3300); /* the colour gate has settled */
    await flush();
    /* The completion's own celebration dance frames the
     * numbers when the colour lands — that scroll is the
     * celebration's, not Speak's; re-park the view at the
     * bottom and clear the capture so only the press's
     * framing is measured. */
    view.setY(400);
    view.calls.length = 0;
    t.doc.querySelector('.iv-replay').click();
    await flush();
    ok(t.board.classList.contains('iv-dancing'), 'the replay dance is running');
    assert.deepEqual(view.calls, [92], 'the starting press framed the board exactly once');
    checks++;
    t.doc.querySelector('.iv-replay').click();
    await flush();
    assert.deepEqual(view.calls, [92], 'the stop press alone scrolls nothing');
    checks++;
    t.clock.tick(600);
    await flush();
    assert.deepEqual(view.calls, [92], 'a stop never becomes a restart: no framing follows it');
    checks++;
    t.doc.querySelector('.iv-replay').click();
    await flush();
    ok(t.board.classList.contains('iv-dancing'), 'the fresh press dances the replay again');
    assert.deepEqual(view.calls, [92, 92], 'the fresh press frames the board as the song restarts from the top');
    checks++;
    t.view.remove();
    t.w.close();
  }
  /* Board already fully framed: no scroll, ever. */
  {
    const t = completedPair();
    await driveToCompletion(t);
    /* Document top 410 at scrollY 400: viewport 10..800,
     * fully inside the 844px view. */
    const view = parkView(t, 410, 790);
    t.clock.tick(3300);
    await flush();
    view.setY(400);
    view.calls.length = 0;
    t.doc.querySelector('.iv-replay').click();
    await flush();
    ok(t.board.classList.contains('iv-dancing'), 'the replay dance is running (framed board)');
    assert.deepEqual(view.calls, [], 'an already-framed board is never yanked');
    checks++;
    t.view.remove();
    t.w.close();
  }
  console.log('inverse-speak-scroll: ' + checks + ' checks passed — the pair\'s Speak frames the board when (and only when) its song starts');
})().catch((e) => { console.error(e); process.exit(1); });
