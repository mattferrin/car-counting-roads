'use strict';
/* The inverse pair's LIVE arrows (Matt, 2026-12-31, from his
 * Drop 4 play): the hop and direct arrows the completed
 * board's Speak replay draws were, until this change, drawn
 * ONLY after the exercise — the stage's own teaching
 * moments (the direction phrase before every counted beat,
 * the label at the stage's end) passed with no arrow
 * pointing at what they named. This suite pins the live
 * drawing:
 *
 *  - one hop per counted beat, in the live lane, at the
 *    beat — while the car travels and the counting word
 *    sounds — chaining from the stage's start corner;
 *  - the first stage's direct arrow when the stage
 *    completes, as its label sings (through move(), the
 *    controllers' own path); the second stage's direct
 *    arrives with the settle redraw below, because its
 *    completion shift would glide the pills out from
 *    under a just-drawn arrow;
 *  - silent by construction: these drives run with no
 *    audio at all (direct beat() calls and a muted move),
 *    and the arrows draw on the visible action alone —
 *    never gated on a phrase sounding or finishing;
 *  - reduced motion draws each hop whole, dotless;
 *  - a resumed stage's played beats stand whole
 *    (beatRest), and a board restored at its second stage
 *    redraws the first stage's whole picture;
 *  - at pair completion the live picture is redrawn whole
 *    at the compare-shifted places once the colouring
 *    settles, and a Speak replay then clears it and
 *    redraws from scratch on the song's schedule — never
 *    a stale live arrow left over into the replay;
 *  - the ink: one shared colour (ArrowRender.INK, the
 *    deep Power purple) carried as --arrow-ink, at the
 *    prominent widths — no drawn arrow in the old slate;
 *  - the shared draw's walk: every arrow is drawn by
 *    ArrowRender.drawArc over an arc-length sampler — the
 *    dot travels the shaft while the line grows behind
 *    it, and the head's share of the dash pencils in at
 *    the tip in the same continuous stroke.
 *
 * jsdom has no layout, so — like the dance suite — the
 * drives stub a fixed geometry (sequence pills 30 wide at
 * offset x=20 in a 211-wide lane, rows 28px apart, larger
 * values higher). Because live hops draw at beats whose
 * rows are appended mid-drive, the term offsets are
 * stubbed on the prototype, keyed by each term's --val,
 * so a row carries its geometry from the moment it
 * exists. */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');
const FakeTimers = require('@sinonjs/fake-timers');
const source = readFileSync('inverse-quest.js', 'utf8'),
  css = readFileSync('inverse-quest.css', 'utf8');
const ArrowRender = require('./arrow-render.js');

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
  window.eval(readFileSync('quest-celebration.js', 'utf8'));
  window.eval(source);
  /* jsdom does not implement window.scrollTo; the board's
   * dance framing calls it legitimately (the speak-scroll
   * suite's own stubbing pattern, so no allowlist entry is
   * needed for this suite). */
  window.scrollTo = () => {};
  stubOffsets(window);
  return window;
}

/* Prototype offset stubs (see the header): lanes are
 * 211x120; a sequence term is 30x28 at x=20, its row
 * 28px per value step, larger values higher. Every other
 * element keeps jsdom's zero offsets. */
function stubOffsets(w) {
  let proto = w.HTMLElement.prototype, desc = null, owner = null;
  while (proto && !desc) {
    desc = Object.getOwnPropertyDescriptor(proto, 'offsetTop');
    if (desc) owner = proto; else proto = Object.getPrototypeOf(proto);
  }
  const isTerm = el => el.classList && el.classList.contains('iv-left');
  const isLane = el => el.classList && el.classList.contains('iv-lane');
  const val = el => +el.style.getPropertyValue('--val');
  const defs = {
    offsetLeft: el => isTerm(el) ? 20 : 0,
    offsetTop: el => isTerm(el) ? (13 - val(el)) * 28 : 0,
    offsetWidth: el => isTerm(el) ? 30 : isLane(el) ? 211 : 0,
    offsetHeight: el => isTerm(el) ? 28 : isLane(el) ? 120 : 0
  };
  for (const [prop, fn] of Object.entries(defs)) {
    Object.defineProperty(owner, prop, { configurable: true,
      get() { return fn(this); } });
  }
}
function stubRects(board) {
  const rect = (left, top, width, height) => ({
    left, top, width, height, right: left + width, bottom: top + height,
    x: left, y: top, toJSON() {} });
  board.getBoundingClientRect = () => rect(0, 0, 320, 400);
  board.querySelectorAll('.iv-lane').forEach(lane => {
    lane.getBoundingClientRect = () => rect(109, 0, 211, 120);
  });
}
function laneOf(doc, op) {
  return doc.querySelector('.iv-lane[data-op="' + op + '"]');
}
function arrows(lane, cls) {
  return [...lane.querySelectorAll('svg.iv-arrows path' + (cls ? '.' + cls : ''))];
}
function pointOf(lane, value) {
  const term = [...lane.querySelectorAll('.iv-left')]
    .find(el => +el.style.getPropertyValue('--val') === value);
  const outside = lane.dataset.op === 'addition';
  return { x: term.offsetLeft + (outside ? term.offsetWidth + 3 : -3),
    y: term.offsetTop + term.offsetHeight / 2 };
}
function pathEnds(d) {
  const n = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  return { from: { x: n[0], y: n[1] }, ctrl: { x: n[2], y: n[3] }, to: { x: n[4], y: n[5] } };
}
function quietMoveHooks() {
  const view = { beginMove() {}, setDirections() {}, revealInitial() {},
    revealBeat() {}, finish() {}, clearDirections() {} };
  const audio = { beginMove() {}, stopSpeech() {},
    markSequenceSpeechFailed() {}, state: {} };
  return { audio, view, auto: true, voiced: false, previous: null,
    cancelled: () => false, speak: () => Promise.resolve(), render: () => {} };
}

/* Stage 1, addition first: each beat draws its hop in the
 * live lane at the beat — no completion, no replay, and
 * no audio anywhere in the drive (silent by construction). */
async function liveHopsUpTest() {
  const w = setup('/test/addition-quest.html?inverse=add');
  const doc = w.document;
  const view = w.InverseQuest.mount({a: 10, b: 3, operation: 'addition', inverse: 1},
    {leftSym: 'car-blue', rightSym: 'car-gold'}, () => false,
    doc.querySelector('#choice-row'));
  stubRects(doc.querySelector('.iv-board'));
  const add = laneOf(doc, 'addition');
  assert.equal(arrows(add).length, 0, 'no arrows before the first beat');
  const plan = w.CountingPlan.plan({operation: 'addition',
    left: 10, right: 3, destSide: 'left', amount: 3});
  view.beat(plan.beats[0]);
  await flush();
  let hops = arrows(add, 'iv-arrow-hop');
  assert.equal(hops.length, 1, 'the first beat draws its hop during the exercise');
  assert.deepEqual(pathEnds(hops[0].getAttribute('d')).from, pointOf(add, 10),
    'hop 1 starts at the stage start corner (10)');
  assert.deepEqual(pathEnds(hops[0].getAttribute('d')).to, pointOf(add, 11),
    'hop 1 lands on the beat’s value (11)');
  assert.ok(pathEnds(hops[0].getAttribute('d')).ctrl.x >
    pathEnds(hops[0].getAttribute('d')).from.x,
    'the live hop bows outside the column, like the replay’s');
  view.beat(plan.beats[1]); view.beat(plan.beats[2]);
  await flush();
  hops = arrows(add, 'iv-arrow-hop');
  assert.equal(hops.length, 3, 'the hops chain beat by beat into the stepped arrow');
  assert.deepEqual(pathEnds(hops[2].getAttribute('d')).to, pointOf(add, 13),
    'the chain lands on the answer (13)');
  assert.equal(arrows(add, 'iv-arrow-direct').length, 0,
    'no direct arrow before the stage completes');
  view.remove(); w.close();
}

/* Stage 1, subtraction first: the hops mirror downward in
 * the cancellation lane, bowing outside its column. */
async function liveHopsDownTest() {
  const w = setup('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  const view = w.InverseQuest.mount({a: 13, b: 3, operation: 'cancellation', inverse: 1},
    {leftSym: 'car-blue', rightSym: 'car-gold'}, () => false,
    doc.querySelector('#choice-row'));
  stubRects(doc.querySelector('.iv-board'));
  const sub = laneOf(doc, 'cancellation');
  const plan = w.CountingPlan.plan({operation: 'subtraction',
    left: 13, right: 3, destSide: 'left', amount: 3});
  for (const beat of plan.beats) { view.beat(beat); await flush(); }
  const hops = arrows(sub, 'iv-arrow-hop');
  assert.equal(hops.length, 3, 'three down hops drawn during the stage');
  assert.deepEqual(pathEnds(hops[0].getAttribute('d')).from, pointOf(sub, 13),
    'down hop 1 starts at 13');
  assert.deepEqual(pathEnds(hops[2].getAttribute('d')).to, pointOf(sub, 10),
    'down hop 3 lands home on 10');
  assert.ok(pathEnds(hops[0].getAttribute('d')).ctrl.x <
    pathEnds(hops[0].getAttribute('d')).from.x,
    'the down hops bow outside their column (its left)');
  view.remove(); w.close();
}

/* The stage's direct arrow at its completion, through
 * move() — the controllers' own path, muted (voiced:
 * false): the label that follows is the controller's, and
 * the arrow is already drawn when the move returns. The
 * hops soften behind it, exactly as in the replay. */
async function liveDirectAtStageEndTest() {
  const w = setup('/test/addition-quest.html?inverse=add');
  const doc = w.document;
  const view = w.InverseQuest.mount({a: 10, b: 3, operation: 'addition', inverse: 1},
    {leftSym: 'car-blue', rightSym: 'car-gold'}, () => false,
    doc.querySelector('#choice-row'));
  stubRects(doc.querySelector('.iv-board'));
  const result = await view.move({left: 10, right: 3}, 3, quietMoveHooks());
  assert.equal(result.state.right, 0, 'the move completes the stage');
  const add = laneOf(doc, 'addition');
  const direct = arrows(add, 'iv-arrow-direct');
  assert.equal(direct.length, 1, 'the direct arrow draws as the stage completes');
  assert.deepEqual(pathEnds(direct[0].getAttribute('d')).from, pointOf(add, 10),
    'the live direct starts at the same 10 corner as the replay’s');
  assert.deepEqual(pathEnds(direct[0].getAttribute('d')).to, pointOf(add, 13),
    'the live direct ends at the answer corner (13)');
  assert.equal(arrows(add, 'iv-arrow-hop').length, 3, 'the stage’s hops stand with it');
  assert.ok(arrows(add, 'iv-arrow-hop').every(p => p.classList.contains('iv-arrow-soft')),
    'the hops soften behind the direct');
  view.remove(); w.close();
}

/* Reduced motion: the hop appears whole at the beat —
 * no dash draw-on, no riding dot. */
async function liveReducedTest() {
  const w = setup('/test/addition-quest.html?inverse=add');
  const doc = w.document;
  const view = w.InverseQuest.mount({a: 10, b: 3, operation: 'addition', inverse: 1},
    {leftSym: 'car-blue', rightSym: 'car-gold'}, () => true,
    doc.querySelector('#choice-row'));
  stubRects(doc.querySelector('.iv-board'));
  const add = laneOf(doc, 'addition');
  const plan = w.CountingPlan.plan({operation: 'addition',
    left: 10, right: 3, destSide: 'left', amount: 3});
  view.beat(plan.beats[0]);
  await flush();
  const hops = arrows(add, 'iv-arrow-hop');
  assert.equal(hops.length, 1, 'reduced motion still draws the hop, whole');
  assert.equal(hops[0].style.strokeDasharray, '', 'no dash draw-on under reduced motion');
  assert.ok(!add.querySelector('.iv-dot'), 'no riding dot under reduced motion');
  view.remove(); w.close();
}

/* A resumed stage: restoreProgress replays the played
 * moves at rest, and their hops stand whole — the chain
 * a return finds is the chain that was drawn. */
async function liveResumeTest() {
  const w = setup('/test/addition-quest.html?inverse=add');
  const doc = w.document;
  const view = w.InverseQuest.mount({a: 10, b: 3, operation: 'addition', inverse: 1},
    {leftSym: 'car-blue', rightSym: 'car-gold'}, () => false,
    doc.querySelector('#choice-row'));
  stubRects(doc.querySelector('.iv-board'));
  view.restoreProgress([1, 1]);
  const add = laneOf(doc, 'addition');
  const hops = arrows(add, 'iv-arrow-hop');
  assert.equal(hops.length, 2, 'the two played beats’ hops stand on a resume');
  assert.ok(hops.every(p => p.style.strokeDasharray === ''),
    'restored hops stand whole, not mid-draw');
  assert.deepEqual(pathEnds(hops[1].getAttribute('d')).to, pointOf(add, 12),
    'the restored chain reaches the resumed value (12)');
  view.remove(); w.close();
}

/* Pair completion under a fake clock: stage 2's beats
 * draw live hops; the first stage's picture is redrawn
 * whole beside them (the restored board); at the colour
 * settle the whole live picture is redrawn at the
 * shifted places; and the Speak replay then clears it
 * and redraws from scratch on the song's schedule. */
async function settleAndReplayTest() {
  const w = setup('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  const clock = FakeTimers.withGlobal(w).install({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date',
      'performance', 'requestAnimationFrame', 'cancelAnimationFrame']
  });
  const song = { lead: null, live: false,
    play(lead) { song.lead = lead; song.live = true;
      return { promise: Promise.resolve(true), durationMs: 19765 }; },
    fade() { song.live = false; },
    playing() { return song.live; } };
  const view = w.InverseQuest.mount({a: 13, b: 3, operation: 'cancellation', inverse: 2},
    {leftSym: 'car-blue', rightSym: 'car-gold'}, () => false,
    doc.querySelector('#choice-row'), { song });
  stubRects(doc.querySelector('.iv-board'));
  const sub = laneOf(doc, 'cancellation'), add = laneOf(doc, 'addition');
  const plan = w.CountingPlan.plan({operation: 'subtraction',
    left: 13, right: 3, destSide: 'left', amount: 3});
  for (const beat of plan.beats) { view.beat(beat); await flush(); }
  assert.equal(arrows(sub, 'iv-arrow-hop').length, 3,
    'stage 2’s beats draw their hops during the exercise');
  assert.equal(arrows(add, 'iv-arrow-hop').length, 3,
    'the restored first stage’s hop chain stands beside them');
  assert.equal(arrows(add, 'iv-arrow-direct').length, 1,
    'the restored first stage’s direct arrow stands too');
  view.complete();
  await flush();
  const board = doc.querySelector('.iv-board');
  assert.ok(board.classList.contains('iv-compare'), 'pair completed: board coloured');
  assert.equal(doc.querySelectorAll('svg.iv-arrows').length, 0,
    'the pre-shift live picture clears as the compare shift begins — ' +
    'no arrow is left pointing at a place its pill has left');
  /* Past the colour settle (3220ms for this pair's step
   * data): the live picture is redrawn at the shifted
   * places — both lanes, chains softened behind directs. */
  clock.tick(4000);
  await flush();
  for (const [lane, name] of [[add, 'addition'], [sub, 'cancellation']]) {
    assert.equal(arrows(lane, 'iv-arrow-hop').length, 3,
      name + ': the settled picture keeps the hop chain');
    assert.equal(arrows(lane, 'iv-arrow-direct').length, 1,
      name + ': the settled picture keeps the direct arrow');
    assert.ok(arrows(lane, 'iv-arrow-hop').every(p => p.classList.contains('iv-arrow-soft')),
      name + ': the settled hops are softened behind their direct');
  }
  /* The replay: its press clears the settled picture and
   * the dance redraws from scratch — at the first phrase
   * exactly one hop stands in the lead lane, not the
   * settled picture's chain. */
  assert.ok(doc.querySelector('.iv-replay'), 'speak button present at completion');
  doc.querySelector('.iv-replay').click();
  await flush();
  assert.equal(song.lead, 'addition', 'the pair’s lead operation leads the song');
  clock.tick(585);
  await flush();
  assert.equal(arrows(add, 'iv-arrow-hop').length, 1,
    'the replay redraws from scratch: one hop at the first phrase, no stale chain');
  view.remove(); clock.uninstall(); w.close();
}

/* The one ink, at the prominent widths, in the one sheet
 * the board's arrows read — pinned against the shared
 * construction's constant. */
function inkTest() {
  assert.equal(ArrowRender.INK, '#6633a1', 'the shared arrow ink is the deep Power purple');
  assert.ok(css.includes('--arrow-ink:#6633a1'),
    'the board carries the same ink as its --arrow-ink token');
  assert.ok(css.includes('stroke:var(--arrow-ink)'),
    'the drawn arrows stroke with the token');
  assert.ok(!css.includes('stroke:#325f76'),
    'no drawn arrow strokes with the old faint slate (the travel path’s ' +
    'guidance line keeps it as a resting colour, by its own pin)');
  assert.ok(css.includes('.iv-arrow-hop {stroke-width:4.5}'),
    'the hop carries at the prominent width');
  assert.ok(css.includes('.iv-arrow-direct {stroke-width:6}'),
    'the direct carries at the prominent width');
}

/* The shared draw's walk (Matt, 2026-12-31): every
 * arrow is drawn by ArrowRender.drawArc over an
 * arc-length sampler — the dot travels the shaft while
 * the dash grows behind it, and the head's share of
 * the dash pencils in at the tip in the same stroke.
 * The walk starts at the shaft's start and clamps at
 * the tip. */
function quadLen(p0, c, p1) {
  let len = 0, prev = p0;
  for (let i = 1; i <= 400; i++) {
    const t = i / 400, u = 1 - t;
    const p = { x: u * u * p0.x + 2 * u * t * c.x + t * t * p1.x,
      y: u * u * p0.y + 2 * u * t * c.y + t * t * p1.y };
    len += Math.hypot(p.x - prev.x, p.y - prev.y);
    prev = p;
  }
  return len;
}

function pencilGeometryTest() {
  const from = { x: 0, y: 0 }, ctrl = { x: 60, y: 90 }, tip = { x: 100, y: 40 };
  const walk = ArrowRender.quadChainSampler([{ from: from, ctrl: ctrl, to: tip }]);
  const expect1 = quadLen(from, ctrl, tip);
  assert.ok(Math.abs(walk.len - expect1) < expect1 * 0.02,
    'the chain walk measures the arc length');
  const firstStep = walk.pointAt(0);
  assert.ok(Math.hypot(firstStep.x - from.x, firstStep.y - from.y) < walk.len / 10,
    'the walk starts at the shaft’s start (its first sample is one step along)');
  assert.deepEqual(walk.pointAt(walk.len * 2), tip,
    'the walk clamps at the tip past the end');
  const mid = { x: 50, y: 0 }, c1 = { x: 25, y: 0 }, c2 = { x: 75, y: 20 };
  const two = ArrowRender.quadChainSampler([
    { from: from, ctrl: c1, to: mid },
    { from: mid, ctrl: c2, to: tip }]);
  const expect2 = quadLen(from, c1, mid) + quadLen(mid, c2, tip);
  assert.ok(Math.abs(two.len - expect2) < expect2 * 0.02,
    'a chain walk sums its arcs');
  assert.deepEqual(two.pointAt(two.len * 2), tip,
    'the chain walk clamps at the final tip');
  assert.equal(typeof ArrowRender.drawArc, 'function',
    'the one shared drawn stroke exists');
}

(async () => {
  await liveHopsUpTest();
  await liveHopsDownTest();
  await liveDirectAtStageEndTest();
  await liveReducedTest();
  await liveResumeTest();
  await settleAndReplayTest();
  inkTest();
  pencilGeometryTest();
  console.log('inverse-live-arrows.test.cjs: all tests passed');
})().catch(err => { console.error(err); process.exit(1); });
