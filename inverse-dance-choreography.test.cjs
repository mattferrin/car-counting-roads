'use strict';
/* The inverse END REPLAY DANCE, arrow rethink (Matt, 2026-12-27):
 * the speak button's replay dance. PR #167's movement
 * choreography failed Matt's device verdict — the numbers'
 * tiny jumps were imperceptible and felt unstable, and its
 * animation shorthand stripped the colouring. The rethink:
 *
 *  - THE BOARD NEVER MOVES, nothing dims. A glowing dot
 *    travels in a per-lane overlay and DRAWS arrows: one
 *    little hop-arrow per phrase OUTSIDE the sequence column
 *    (10->11->12->13 up, 13->12->11->10 down), chaining into
 *    one greater stepped arrow; every head is hand-drawn in
 *    the shaft's own stroke (curved barbs, no filled tip);
 *    and the glow unit is the landed value's REGION — the
 *    whole sequence group lights together across both boxes
 *    as the dot lands, the answer's light holding through
 *    the label (v2, Matt's approved challenger, 2026-12-27).
 *  - At each label a DIRECT corner-to-corner arrow draws in
 *    one sweep over the label's whole span — two arrows from
 *    the same corner, stepped by ones vs direct by the whole
 *    jump — while the stepped arrows soften behind it. At the
 *    song's end both lanes' pairs stand together, then fade
 *    together; the board rests coloured, aligned, unmoved.
 *  - COLOUR FIRST, COLOUR FOREVER: no dance starts until the
 *    compare colouring has fully landed, and nothing in the
 *    dance ever touches a term's colouring — arrows and dot
 *    are overlay SVG, glow is a box-shadow halo.
 *  - Settled rules: phrases beyond the landings hold on the
 *    answer and draw nothing new (ones=1/2); a tap stops the
 *    dot and the arrows drawn so far STAY; reduced motion
 *    draws every arrow whole, dotless; the choreography is
 *    anchored to the song's actual start — lines a
 *    colour-gated start has already passed are counted, never
 *    drawn late (skipped, not shifted).
 *
 * jsdom has no layout, so the drives stub each lane's and
 * sequence term's offsets (and the board/lane rects the peak
 * limits read) with a fixed geometry (sequence pills 30 wide
 * at offset x=20 in a 211-wide lane, rows 28px apart, larger
 * values higher) and assert the drawn paths' exact endpoints
 * against it. The line times are the real song's, ticked
 * through under fake timers at production durations (the
 * conventions in scripts/TESTING.md), with rAF and performance
 * on the same fake clock so the dot's draws complete in step. */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');
const FakeTimers = require('@sinonjs/fake-timers');
const source = readFileSync('inverse-quest.js', 'utf8'),
  css = readFileSync('inverse-quest.css', 'utf8'), speakCss = readFileSync('quest-celebration.css', 'utf8');
const audioSource = readFileSync('quest-audio.js', 'utf8');

const flush = async () => { for (let i = 0; i < 8; i++) await new Promise(setImmediate); };

function setup(path) {
  const {window} = new JSDOM(readFileSync(path.includes('addition') ? 'addition-quest.html' : 'cancellation-quest.html', 'utf8'), {
    url: 'https://mathachoo.com' + path, runScripts: 'outside-only', pretendToBeVisual: true
  });
  window.QuestGeometry = require('./quest-geometry.js');
  window.QuestRange = require('./quest-range.js');
  window.CountingPlan = require('./counting-plan.js');
  window.CountingPresentation = require('./counting-presentation.js');
  window.QuestProfiles = require('./profiles.js');
  /* quest-celebration.js loads before the pair, as on the pages: its Speak is the shared component. */
  window.eval(readFileSync('quest-celebration.js', 'utf8'));
  window.eval(readFileSync('arrow-render.js', 'utf8')); window.eval(source);
  return window;
}

function termsWithValue(doc, value) {
  return [...doc.querySelectorAll('.iv-lane .iv-left, .iv-lane .iv-right, .iv-lane .iv-fixed')]
    .filter(t => +t.style.getPropertyValue('--val') === value);
}
function laneOf(doc, op) {
  return doc.querySelector('.iv-lane[data-op="' + op + '"]');
}
function arrows(lane, cls) {
  return [...lane.querySelectorAll('svg.iv-arrows path' + (cls ? '.' + cls : ''))];
}
/* The v2 touch point, from the same stubbed layout the code
 * reads: the term's OUTER edge centre in lane-local layout
 * coordinates (offsets), plus the 3px breathing gap — the
 * right edge in the addition lane, the left in the
 * subtraction lane. */
function pointOf(lane, value) {
  const term = [...lane.querySelectorAll('.iv-left')]
    .find(el => +el.style.getPropertyValue('--val') === value);
  const outside = lane.dataset.op === 'addition';
  return { x: term.offsetLeft + (outside ? term.offsetWidth + 3 : -3),
    y: term.offsetTop + term.offsetHeight / 2 };
}
function regionTerms(doc) {
  return [...doc.querySelectorAll('.iv-lane .iv-left')];
}
function headSegments(path) {
  return (path.getAttribute('d').match(/Q/g) || []).length;
}
function pathEnds(d) {
  const n = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  return { from: { x: n[0], y: n[1] }, ctrl: { x: n[2], y: n[3] }, to: { x: n[4], y: n[5] } };
}
function tickTo(t, at) {
  const now = t.clock.now;
  assert.ok(at >= now, 'tick target in the future: ' + at + ' >= ' + now);
  t.clock.tick(at - now);
}

/* Stub the layout jsdom cannot compute: each lane is 211x120
 * (its rect at board x=109 in a 320-wide board, for the peak
 * limits); each sequence term is 30x28 with its left edge at
 * offset x=20, its row 28px per value step, larger values
 * higher. The code reads OFFSETS for its points (lane-local
 * layout space) and RECTS only for the board-relative peak
 * limits, so both are stubbed, consistently. */
function stubRects(t) {
  const rect = (left, top, width, height) => ({
    left, top, width, height, right: left + width, bottom: top + height,
    x: left, y: top, toJSON() {} });
  t.board.getBoundingClientRect = () => rect(0, 0, 320, 400);
  t.doc.querySelectorAll('.iv-lane').forEach(lane => {
    lane.getBoundingClientRect = () => rect(109, 0, 211, 120);
    Object.defineProperty(lane, 'offsetWidth', { value: 211, configurable: true });
    Object.defineProperty(lane, 'offsetHeight', { value: 120, configurable: true });
    lane.querySelectorAll('.iv-left').forEach(term => {
      const v = +term.style.getPropertyValue('--val');
      term.getBoundingClientRect = () => rect(20, (13 - v) * 28, 30, 28);
      Object.defineProperty(term, 'offsetLeft', { value: 20, configurable: true });
      Object.defineProperty(term, 'offsetTop', { value: (13 - v) * 28, configurable: true });
      Object.defineProperty(term, 'offsetWidth', { value: 30, configurable: true });
      Object.defineProperty(term, 'offsetHeight', { value: 28, configurable: true });
    });
  });
}

/* Mount a completed pair with a stubbed full-song surface,
 * under a fake clock. Returns the drive handles. */
function completedPair({ones = 3, soundOff = false, reducedFn = null} = {}) {
  const w = setup('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  if (soundOff) w.localStorage.setItem('aq-sound', 'off');
  const clock = FakeTimers.withGlobal(w).install({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date',
      'performance', 'requestAnimationFrame', 'cancelAnimationFrame']
  });
  const song = { lead: null, live: false, plays: 0, fades: [],
    play(lead) { song.lead = lead; song.live = true; song.plays++;
      return { promise: Promise.resolve(true), durationMs: 19765 }; },
    fade(lead) { song.fades.push(lead); song.live = false; },
    playing() { return song.live; } };
  const total = 10 + ones;
  const view = w.InverseQuest.mount({a: total, b: ones, operation: 'cancellation', inverse: 2},
    {leftSym: 'car-blue', rightSym: 'car-gold'}, reducedFn || (() => false),
    doc.querySelector('#choice-row'), { song });
  const plan = w.CountingPlan.plan({operation: 'subtraction',
    left: total, right: ones, destSide: 'left', amount: ones});
  return { w, doc, clock, song, view, plan, total, ones,
    board: doc.querySelector('.iv-board') };
}

async function driveToCompletion(t) {
  for (const beat of t.plan.beats) {
    t.view.beat(beat);
    await flush();
  }
  t.view.complete();
  await flush();
  assert.ok(t.board.classList.contains('iv-compare'), 'pair completed: board coloured');
  assert.ok(t.doc.querySelector('.iv-replay'), 'speak button present at completion');
  stubRects(t);
}

/* Start a replay dance on a completed pair (colour fully
 * landed first: 3220ms for this pair's step data). The fake
 * clock stands at 3300 when the dance starts; line times below
 * are song-relative, so drives tick to 3300 + line. */
async function startReplay(t) {
  await driveToCompletion(t);
  t.clock.tick(3300);
  t.doc.querySelector('.iv-replay').click();
  await flush();
  assert.ok(t.board.classList.contains('iv-dancing'), 'replay dance running');
  return {
    at: line => 3300 + line,
    coloured: label => assert.ok(t.board.classList.contains('iv-compare'),
      'colouring still applied: ' + label)
  };
}

/* The up half: the hop chain 10->11->12->13 in the addition
 * lane, a glow per landing, the answer's both-copies held
 * glow, and the direct arrow at the label. */
async function arrowUpTest() {
  const t = completedPair();
  const { at, coloured } = await startReplay(t);
  assert.equal(t.song.lead, 'addition', 'the pair\'s lead operation leads the song');
  const add = laneOf(t.doc, 'addition');
  // Before the first line: nothing drawn; and no term anywhere
  // carries a movement class — the board never moves.
  tickTo(t, at(584));
  assert.equal(arrows(add, 'iv-arrow-hop').length, 0, 'no arrow before the first phrase');
  assert.equal(t.doc.querySelectorAll('.iv-jump-up,.iv-jump-down,.iv-stay-up,.iv-stay-down').length, 0,
    'the movement choreography is gone: no term ever jumps or stays');
  // Phrase 1 (585ms): the first hop draws, dot riding it.
  tickTo(t, at(585));
  assert.equal(arrows(add, 'iv-arrow-hop').length, 1, 'first hop is drawing');
  assert.ok(add.querySelector('.iv-dot'), 'the glowing dot rides the growing line');
  let ends = pathEnds(arrows(add, 'iv-arrow-hop')[0].getAttribute('d'));
  assert.deepEqual(ends.from, pointOf(add, 10), 'hop 1 starts at the 10 corner');
  assert.deepEqual(ends.to, pointOf(add, 11), 'hop 1 lands on 11');
  assert.ok(ends.ctrl.x > ends.from.x, 'the hop bows OUTSIDE the column, away from the digits');
  tickTo(t, at(585 + 1000));
  assert.ok(!add.querySelector('.iv-dot'), 'the dot lands and leaves the arrow');
  assert.equal(headSegments(arrows(add, 'iv-arrow-hop')[0]), 4,
    'the hop carries its hand-drawn head in its own stroke (shaft + three head curves)');
  assert.equal(t.doc.querySelectorAll('.iv-arrow-tip').length, 0,
    'no filled tip element exists anywhere');
  const eleven = [...add.querySelectorAll('.iv-left')].find(el => +el.style.getPropertyValue('--val') === 11);
  assert.ok(eleven.classList.contains('iv-glow'), '11 glows as the dot lands on it');
  assert.ok(regionTerms(t.doc).every(x => x.classList.contains('iv-glow')),
    'the whole sequence REGION glows together, in both boxes, on a landing');
  assert.ok(![...t.doc.querySelectorAll('.iv-lane .iv-right')].some(x => x.classList.contains('iv-glow')),
    'the other regions stay dark: the glow unit is the landed region');
  tickTo(t, at(585 + 2200));
  assert.ok(!eleven.classList.contains('iv-glow'), 'a pass-through glow releases');
  // Phrase 2 (2800ms): the chain continues 11->12.
  tickTo(t, at(2800 + 950));
  const hops = arrows(add, 'iv-arrow-hop');
  assert.equal(hops.length, 2, 'two hops drawn by the second phrase');
  assert.deepEqual(pathEnds(hops[1].getAttribute('d')).from, pointOf(add, 11),
    'hop 2 starts where hop 1 landed (11)');
  assert.deepEqual(pathEnds(hops[1].getAttribute('d')).to, pointOf(add, 12),
    'hop 2 lands on 12');
  // Phrase 3 (5015ms): the answer landing — the sequence
  // region glows in both boxes, held through the label; the
  // totals region (.iv-fixed) is a different group, dark.
  tickTo(t, at(5015 + 1000));
  assert.deepEqual(pathEnds(arrows(add, 'iv-arrow-hop')[2].getAttribute('d')).to,
    pointOf(add, 13), 'hop 3 lands on the answer 13');
  assert.ok(regionTerms(t.doc).every(x => x.classList.contains('iv-glow')),
    'the answer landing lights the whole sequence region, both boxes');
  const fixedThirteens = termsWithValue(t.doc, 13).filter(x => x.classList.contains('iv-fixed'));
  assert.ok(fixedThirteens.length >= 2 &&
    fixedThirteens.every(x => !x.classList.contains('iv-glow')),
    'the totals region is a different group: it does not glow with the sequence');
  tickTo(t, at(6800));
  assert.ok(regionTerms(t.doc).every(x => x.classList.contains('iv-glow')),
    'the answer region glow holds through to the label');
  coloured('after the answer landing');
  t.view.remove(); t.clock.uninstall(); t.w.close();
}

/* The up label (6810ms): the direct arrow draws corner to
 * corner in one sweep over the label's whole span; the
 * stepped arrows soften behind it. */
async function arrowUpLabelTest() {
  const t = completedPair();
  const { at } = await startReplay(t);
  const add = laneOf(t.doc, 'addition');
  tickTo(t, at(5015 + 1000));
  const hops = arrows(add, 'iv-arrow-hop');
  assert.equal(hops.length, 3, 'all three hops drawn before the label');
  tickTo(t, at(6810 + 100));
  const direct = arrows(add, 'iv-arrow-direct');
  assert.equal(direct.length, 1, 'the label draws the direct arrow');
  const dEnds = pathEnds(direct[0].getAttribute('d'));
  assert.deepEqual(dEnds.from, pointOf(add, 10), 'direct arrow starts at the same 10 corner');
  assert.deepEqual(dEnds.to, pointOf(add, 13), 'direct arrow ends at the same 13 corner');
  assert.ok(dEnds.ctrl.x > pathEnds(hops[0].getAttribute('d')).ctrl.x, 'the direct sweeps wider than the hops');
  assert.ok(arrows(add, 'iv-arrow-hop').every(p => p.classList.contains('iv-arrow-soft')), 'the hops soften');
  t.view.remove(); t.clock.uninstall(); t.w.close();
}

/* The down half: the turn, the mirrored hop chain, the down
 * answer, its direct arrow, the end picture and its fade. */
async function arrowDownTest() {
  const t = completedPair();
  const { at, coloured } = await startReplay(t);
  const sub = laneOf(t.doc, 'cancellation');
  // Down segment: the turn releases the up answer's held glow;
  // the hops mirror in the subtraction lane, 13->12->11->10.
  tickTo(t, at(9375));
  assert.ok(!regionTerms(t.doc).some(x => x.classList.contains('iv-glow')), 'the turn releases the held glow');
  tickTo(t, at(9375 + 950));
  tickTo(t, at(11500 + 950));
  tickTo(t, at(13625 + 1000));
  const downHops = arrows(sub, 'iv-arrow-hop');
  assert.equal(downHops.length, 3, 'three down hops in the subtraction lane');
  assert.deepEqual(pathEnds(downHops[0].getAttribute('d')).from, pointOf(sub, 13), 'down hop 1 starts at 13');
  assert.deepEqual(pathEnds(downHops[2].getAttribute('d')).to, pointOf(sub, 10), 'down hop 3 lands home on 10');
  assert.ok(pathEnds(downHops[0].getAttribute('d')).ctrl.x < pathEnds(downHops[0].getAttribute('d')).from.x,
    'the down hops bow OUTSIDE their column too (its left), away from the digits');
  assert.ok(regionTerms(t.doc).every(x => x.classList.contains('iv-glow')), 'the down answer lights the region');
  coloured('after the down answer');
  // Down label (15980ms): the subtraction lane's direct arrow.
  tickTo(t, at(15980 + 100));
  const subDirect = arrows(sub, 'iv-arrow-direct');
  assert.equal(subDirect.length, 1, 'the down label draws its direct arrow');
  assert.deepEqual(pathEnds(subDirect[0].getAttribute('d')).from, pointOf(sub, 13), 'down direct starts at 13');
  assert.deepEqual(pathEnds(subDirect[0].getAttribute('d')).to, pointOf(sub, 10), 'down direct ends at 10');
  assert.ok(pathEnds(subDirect[0].getAttribute('d')).ctrl.x < pathEnds(downHops[0].getAttribute('d')).ctrl.x,
    'the down direct arrow sweeps wider than its hops, outside them');
  // The song's end: the end picture stands, then both lanes'
  // overlays fade together and go; the board rests coloured.
  tickTo(t, at(19765 + 350));
  const overlays = t.doc.querySelectorAll('.iv-arrows');
  assert.ok(overlays.length === 2 && [...overlays].every(s => s.classList.contains('iv-arrows-done')),
    'both arrow pairs fade together at the end');
  tickTo(t, at(19765 + 350 + 900));
  assert.equal(t.doc.querySelectorAll('.iv-arrows').length, 0, 'the overlays are gone after the fade');
  coloured('after the fade — the board rests coloured');
  t.song.live = false;
  tickTo(t, at(19765 + 1600));
  assert.ok(!t.board.classList.contains('iv-dancing'), 'the dance stops with the song');
  t.view.remove(); t.clock.uninstall(); t.w.close();
}

/* A tap stops the dot mid-draw: the arrows drawn so far STAY
 * on the board, the dot and glows go — and a fresh replay
 * clears the frozen arrows and draws again from the top. */
async function tapStopTest() {
  const t = completedPair();
  const { at } = await startReplay(t);
  const add = laneOf(t.doc, 'addition');
  tickTo(t, at(585 + 400));
  assert.ok(add.querySelector('.iv-dot'), 'dot mid-draw');
  const other = t.doc.createElement('button');
  t.doc.body.append(other);
  other.click();
  assert.ok(!t.board.classList.contains('iv-dancing'), 'a tap stops the dance at once');
  assert.ok(!add.querySelector('.iv-dot'), 'the dot is gone');
  assert.equal(t.doc.querySelectorAll('.iv-glow').length, 0, 'the glows release');
  assert.equal(arrows(add, 'iv-arrow-hop').length, 1,
    'the arrow drawn so far STAYS on the board');
  tickTo(t, at(9000));
  assert.equal(arrows(add, 'iv-arrow-hop').length, 1,
    'the frozen arrow is still there long after the stop');
  assert.ok(t.board.classList.contains('iv-compare'), 'the colouring is untouched');
  // The song is still sounding (a tap stops the dance, not
  // the song), so the next press on the song button is its
  // STOP press: it fades the song and restarts nothing (the
  // Sing rule; the full discipline is stopPressTest's).
  t.doc.querySelector('.iv-replay').click();
  await flush();
  assert.deepEqual(t.song.fades, ['addition'], 'the stop press fades the still-sounding song');
  t.clock.tick(2000);
  await flush();
  assert.equal(t.song.plays, 1, 'the stop press restarts nothing');
  assert.ok(!t.board.classList.contains('iv-dancing'), 'the dance stays down after the stop');
  // A fresh press on the quiet face sings from the top, and
  // the dance draws again, clearing the frozen arrow.
  const pressAt = t.clock.now;
  t.doc.querySelector('.iv-replay').click();
  await flush();
  assert.equal(t.song.plays, 2, 'a fresh press sings from the top');
  assert.ok(t.board.classList.contains('iv-dancing'), 'the fresh replay dances again');
  tickTo(t, pressAt + 585 + 950);
  assert.equal(arrows(add, 'iv-arrow-hop').length, 1,
    'the fresh replay draws its own first hop (the frozen one was cleared)');
  t.view.remove(); t.clock.uninstall(); t.w.close();
}

/* A press while the replay is sounding is the Sing STOP:
 * the song fades out on the transport's fade, the arrow
 * picture fades with it (never vanishes), and NOTHING
 * restarts — hearing it again is a fresh press on the
 * quiet face, which sings from the top and redraws from
 * the first hop. (The Sing build, 2026-12-31, retiring
 * the 2026-12-27 press-while-sounding restart.) */
async function stopPressTest() {
  const t = completedPair();
  const { at } = await startReplay(t);
  const add = laneOf(t.doc, 'addition');
  tickTo(t, at(2800 + 950));
  assert.equal(arrows(add, 'iv-arrow-hop').length, 2, 'two hops drawn before the stop press');
  assert.equal(t.song.plays, 1, 'one song start before the stop press');
  t.doc.querySelector('.iv-replay').click();
  await flush();
  assert.deepEqual(t.song.fades, ['addition'], 'the stop press fades the sounding song');
  assert.ok(!t.board.classList.contains('iv-dancing'), 'the dance stands down for the stop');
  const fading = [...t.doc.querySelectorAll('.iv-arrows')];
  assert.ok(fading.length > 0 && fading.every(s => s.classList.contains('iv-arrows-done')),
    'the arrow picture fades out — it does not vanish');
  // No restart follows, however long the old restart beat
  // is given.
  t.clock.tick(2000);
  await flush();
  assert.equal(t.song.plays, 1, 'the stop never becomes a restart');
  assert.equal(t.song.fades.length, 1, 'the stop fades exactly once');
  // A fresh press on the quiet face sings from the top and
  // redraws from the first hop, at the first corner.
  const pressAt = t.clock.now;
  t.doc.querySelector('.iv-replay').click();
  await flush();
  assert.equal(t.song.plays, 2, 'a fresh press sings from the top');
  assert.ok(t.board.classList.contains('iv-dancing'), 'the fresh dance runs');
  tickTo(t, pressAt + 585 + 400);
  const hops = arrows(add, 'iv-arrow-hop');
  assert.equal(hops.length, 1, 'the fresh dance redraws from the first hop');
  assert.deepEqual(pathEnds(hops[0].getAttribute('d')).from, pointOf(add, 10),
    'the redrawn first hop starts at the 10 corner again');
  t.view.remove(); t.clock.uninstall(); t.w.close();
}

/* The presence gate: the song button belongs to the
 * completed board only. It survives the phase review (the
 * board stays on screen through it) and leaves the moment
 * the pattern view takes the page. */
async function gateTest() {
  const t = completedPair();
  await driveToCompletion(t);
  const banner = t.doc.getElementById('celebrate-banner');
  const replayBtn = t.doc.querySelector('.iv-replay');
  assert.ok(replayBtn && banner.contains(replayBtn), 'the button is seated at completion');
  t.doc.body.classList.add('quest-review-ready');
  await flush();
  assert.ok(t.doc.querySelector('.iv-replay'), 'the phase review keeps the button');
  t.doc.body.classList.remove('quest-review-ready');
  // Start a replay, stop it with a second press, then the
  // pattern view takes the page.
  t.clock.tick(3300);
  t.doc.querySelector('.iv-replay').click();
  await flush();
  assert.ok(t.board.classList.contains('iv-dancing'), 'replay dance running');
  const at = line => 3300 + line;
  tickTo(t, at(585 + 400));
  t.doc.querySelector('.iv-replay').click();
  await flush();
  assert.equal(t.song.fades.length, 1, 'the stop fade began');
  t.doc.body.classList.add('pattern-entry');
  await flush();
  assert.ok(!t.doc.querySelector('.iv-replay'), 'the pattern view takes the page: button gone');
  t.clock.tick(2000);
  await flush();
  assert.equal(t.song.plays, 1, 'nothing restarts after the button leaves');
  t.view.remove(); t.clock.uninstall(); t.w.close();
}

/* The colour gate, with the song-start anchor: a press the
 * moment the button appears starts the song but NOT the
 * dance; when the colour settles at 3.22s the first two
 * phrases are already past — they are counted, never drawn
 * late — and the walk stays in step: the third phrase lands
 * the answer with one hop straight from the corner. */
async function colourGateTest() {
  const t = completedPair({soundOff: true});
  await driveToCompletion(t);
  t.doc.querySelector('.iv-replay').click();
  await flush();
  assert.equal(t.song.lead, 'addition', 'the song started at once');
  assert.ok(!t.board.classList.contains('iv-dancing'),
    'no dance while the colouring is still landing');
  t.clock.tick(3000);
  await flush();
  assert.ok(!t.board.classList.contains('iv-dancing'),
    'still no dance at 3s: the colouring settles at 3.22s for this pair');
  t.clock.tick(300);
  await flush();
  assert.ok(t.board.classList.contains('iv-dancing'), 'the dance begins once the colour has settled');
  const add = laneOf(t.doc, 'addition');
  // The dance began at ~3.3s of song time; the third phrase
  // (5.015s) is 1715ms later, its hop landed 950ms after that.
  t.clock.tick(1715 + 950);
  const hops = arrows(add, 'iv-arrow-hop');
  assert.equal(hops.length, 1, 'the two past phrases were skipped: only the answer hop draws');
  assert.deepEqual(pathEnds(hops[0].getAttribute('d')).from, pointOf(add, 10), 'the hop starts at the corner');
  assert.deepEqual(pathEnds(hops[0].getAttribute('d')).to, pointOf(add, 13), 'the third phrase lands the answer');
  t.view.remove(); t.clock.uninstall(); t.w.close();
}

/* A ones=2 pair: phrases beyond the landings hold on the
 * answer — the second phrase already lands it, the third
 * draws nothing new — and the label still draws the direct
 * arrow (by two, the pair's whole jump). */
async function onesTwoTest() {
  const t = completedPair({ones: 2});
  const { at } = await startReplay(t);
  const add = laneOf(t.doc, 'addition');
  tickTo(t, at(585 + 950));
  tickTo(t, at(2800 + 1000));
  assert.equal(arrows(add, 'iv-arrow-hop').length, 2, 'ones=2: two hops for two landings');
  assert.ok(regionTerms(t.doc).every(x => x.classList.contains('iv-glow')), 'ones=2: the answer region glows');
  tickTo(t, at(5015 + 950));
  assert.equal(arrows(add, 'iv-arrow-hop').length, 2, 'ones=2: the third phrase holds, draws nothing new');
  assert.ok(regionTerms(t.doc).every(x => x.classList.contains('iv-glow')), 'ones=2: the glow is still held');
  tickTo(t, at(6810 + 100));
  assert.equal(arrows(add, 'iv-arrow-direct').length, 1, 'ones=2: the label still draws the direct arrow');
  t.view.remove(); t.clock.uninstall(); t.w.close();
}

/* Reduced motion: every arrow appears fully drawn, the dot
 * never travels, and the arrows rest on the board. */
async function reducedMotionTest() {
  const t = completedPair({reducedFn: () => true});
  await driveToCompletion(t);
  t.clock.tick(3300);
  t.doc.querySelector('.iv-replay').click();
  await flush();
  const add = laneOf(t.doc, 'addition');
  const sub = laneOf(t.doc, 'cancellation');
  assert.equal(arrows(add, 'iv-arrow-hop').length, 3, 'reduced: the up hops are all drawn');
  assert.equal(arrows(add, 'iv-arrow-direct').length, 1, 'reduced: the up direct arrow is drawn');
  assert.equal(arrows(sub, 'iv-arrow-hop').length, 3, 'reduced: the down hops are all drawn');
  assert.equal(arrows(sub, 'iv-arrow-direct').length, 1, 'reduced: the down direct arrow is drawn');
  assert.equal(t.doc.querySelectorAll('.iv-dot').length, 0, 'reduced: the dot never travels');
  assert.ok(arrows(add).every(p => headSegments(p) === 4) &&
    arrows(sub).every(p => headSegments(p) === 4),
    'reduced: every arrow is drawn whole, hand head included');
  assert.ok(t.board.classList.contains('iv-compare'), 'reduced: the colouring is on');
  t.view.remove(); t.clock.uninstall(); t.w.close();
}

/* The line-time table in inverse-quest.js, re-derived from
 * quest-audio.js's declared slice tables (INVERSE_SLICES and
 * the flipped playlist) — the two tables can never drift. */
function timelinePinTest() {
  const slicesText = audioSource.match(/var INVERSE_SLICES = (\{[\s\S]*?\n  \});/)[1];
  const SLICES = eval('(' + slicesText.replace(/(\w+):/g, '"$1":') + ')');
  const flippedText = audioSource.match(/var INVERSE_FLIPPED_SEGMENTS = (\[[\s\S]*?\]);/)[1];
  const FLIPPED = eval('(' + flippedText + ')');
  const joinsText = audioSource.match(/var INVERSE_FLIPPED_JOINS = (\[[\s\S]*?\]);/)[1];
  const JOINS = eval('(' + joinsText + ')');
  const linesText = source.match(/const INVERSE_SONG_LINES = (\{[\s\S]*?\n    \});/)[1];
  const LINES = eval('(' + linesText + ')');
  const linesFor = (lead, op) => LINES[lead].filter(([o]) => o === op)
    .map(([o, kind, at]) => [kind, at]);
  for (const op of ['addition', 'cancellation']) {
    const s = SLICES[op];
    const spacing = s.phrase[0] - s.segment[0];
    const expected = [['phrase', s.segment[0]], ['phrase', s.phrase[0]],
      ['phrase', s.phrase[0] + spacing], ['label', s.label[0]]]
      .map(([kind, sec]) => [kind, Math.round(sec * 1000)]);
    assert.deepEqual(linesFor('addition', op), expected,
      'addition-led ' + op + ' lines are the recording\'s own slice starts');
  }
  const starts = [];
  let pos = 0;
  FLIPPED.forEach((slice, i) => {
    starts.push(pos);
    pos += (slice[1] - slice[0]) * 1000 - (JOINS[i] || 0) * 1000;
  });
  const flippedLines = (sliceIdx, contentStart, absLines) =>
    absLines.map(([kind, at]) => [kind, Math.round(starts[sliceIdx] + (at - contentStart) * 1000)]);
  const canAbs = linesFor('addition', 'cancellation');
  assert.deepEqual(linesFor('cancellation', 'cancellation'),
    flippedLines(1, 8.90, canAbs.map(([k, at]) => [k, at / 1000])),
    'subtraction-led down lines ride the flipped render\'s second slice');
  const addAbs = linesFor('addition', 'addition');
  assert.deepEqual(linesFor('cancellation', 'addition'),
    flippedLines(3, 0.585, addAbs.map(([k, at]) => [k, at / 1000])),
    'subtraction-led up lines ride the flipped render\'s fourth slice');
}

/* Source and stylesheet pins: one sequencer, one draw path,
 * the movement choreography gone, the colour rules intact. */
function arrowPins() {
  assert.equal((source.match(/function drawArrow/g) || []).length, 1,
    'one arrow-drawing path draws every arrow');
  assert.equal((source.match(/function startArrowDance/g) || []).length, 1,
    'one sequencer walks the line table');
  assert.ok(!source.includes('iv-jump') && !css.includes('iv-jump'),
    'the PR #167 jump choreography is fully removed');
  assert.ok(!source.includes('iv-stay-up') && !css.includes('.iv-stay-up'),
    'no term ever stays risen or settled: the board never moves');
  assert.ok(css.includes('.iv-arrows {position:absolute'),
    'the arrows live in a per-lane overlay');
  assert.ok(!source.includes('iv-arrow-tip') && !css.includes('iv-arrow-tip'),
    'the filled polygon tip is gone: heads are drawn in the shaft\'s own stroke');
  assert.ok(source.includes('term.offsetWidth'),
    'arrow points are computed in lane-local layout coordinates (offsets), never from scrollable rects');
  assert.ok(css.includes('.iv-arrow-soft {opacity:.6}'),
    'softened hops recede only to .6, so their hand-drawn heads stay readable');
  assert.ok(speakCss.includes('.qc-sing.qc-sing-inviting') &&
    speakCss.includes('animation:qc-sing-pulse 1.5s ease-in-out 1'),
    'the song button gives ONE invitation pulse at completion (the Sing rule) — never a standing invitation');
  assert.ok(source.includes('replay.singInvite()'),
    'the one pulse is given as the button appears at completion');
  assert.ok(css.includes('.iv-glow {box-shadow:'),
    'a landing\'s glow is a halo, never a repaint');
  assert.ok(source.includes('colourSettledAt = Date.now() + colouringMs();'),
    'reveal stamps the colour settle from the board\'s step data');
  const begin = source.slice(source.indexOf('function beginSongDance'));
  assert.ok(begin.slice(0, 900).includes('if (!colourReady())'),
    'the replay dance gates on the colour before anything draws');
  const onclick = source.slice(source.indexOf('function startReplayPress'),
    source.indexOf('function showReplay'));
  assert.ok(!onclick.includes("classList.remove('iv-compare')"),
    'the replay never removes the colouring (no re-colour, no flash)');
  assert.equal((source.match(/songHooks\.play\(/g) || []).length, 1,
    'one start path: every start sings through startReplay');
  assert.ok(onclick.includes("stopDance(false, 'fade')") && source.includes("mode === 'fade'"),
    'a press while sounding stops through the fade: song faded, picture faded, never cut');
  assert.ok(!source.includes('replayRestartTimer'),
    'no restart timer survives: a stop is a stop (the Sing rule)');
  const stopper = source.slice(source.indexOf('function armDanceStopper'),
    source.indexOf('function beginDance'));
  assert.ok(stopper.includes("closest('.iv-replay')"), 'the tap-stopper exempts the song button');
  assert.ok(source.includes('function syncReplayGate') &&
    source.includes("classList.contains('pattern-entry')") &&
    source.includes('new MutationObserver(syncReplayGate)'), 'the presence gate, watched');
}

(async () => {
  await arrowUpTest();
  await arrowUpLabelTest();
  await arrowDownTest();
  await tapStopTest();
  await stopPressTest();
  await gateTest();
  await colourGateTest();
  await onesTwoTest();
  await reducedMotionTest();
  timelinePinTest();
  arrowPins();
  console.log('Inverse end replay arrow dance passed: colour gate, song-start anchor with past lines skipped, outside hop chains with hand-drawn heads, region glows across both boxes, direct label arrows, end fade, tap-stop freeze, Sing stop press (fade, no restart; a fresh press redraws from the top), presence gate (pattern view removes the button, review keeps it), ones=2 hold, reduced motion, timeline pins.');
})().catch(error => { console.error(error); process.exitCode = 1; });
