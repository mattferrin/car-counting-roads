'use strict';
/* The inverse END REPLAY DANCE choreography (Matt, 2026-12-27):
 * the speak button's replay dance, rebuilt from the symmetric
 * colour-column bob into a lyric-timed choreography on the
 * compare colouring's own value groups.
 *
 * Matt's rules, pinned here:
 *  - COLOUR FIRST: no dance — celebration or replay — starts
 *    until the compare colouring has fully landed (its
 *    staggered iv-match/iv-shift animations settle at
 *    max(--step) * 340 + 500 ms after the reveal, derived in
 *    inverse-quest.js from the board's own step data). A
 *    number never dances uncoloured.
 *  - COLOUR FOREVER: the colouring (.iv-compare and the terms'
 *    --val/--step) is never removed while the completed board
 *    is on screen — not at dance end, not on a tap-stop, not
 *    at replay end — and the replay no longer removes and
 *    re-adds it (no re-colouring, no flash). Tap stops motion
 *    only.
 *  - PHRASE LANDINGS: each "Now we go up" singing lands on
 *    the next landing number (10+3: 11, 12, 13), each "Now we
 *    go down" on 12, 11, 10 — on the song's own line times,
 *    re-derived below from quest-audio.js's declared slice
 *    tables. A landing fires on the colouring's value group
 *    (every term carrying that --val): full height in the
 *    singing lane, a smaller echo in the other lane, graded
 *    by each row's mover share; pass-throughs recover, the
 *    answer stays, and the answer fires at full height in
 *    BOTH lanes in one pass.
 *  - LABELS slide the segment lane's terms together (up) or
 *    apart (down) and hold; the song's end settles everything
 *    in one slow settle.
 *
 * The board drives run under fake timers at production
 * durations (the conventions in scripts/TESTING.md): the
 * choreography's line times are the real song's, ticked
 * through, never waited out. */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');
const FakeTimers = require('@sinonjs/fake-timers');
const source = readFileSync('inverse-quest.js', 'utf8');
const css = readFileSync('inverse-quest.css', 'utf8');
const audioSource = readFileSync('quest-audio.js', 'utf8');

const flush = async () => { for (let i = 0; i < 8; i++) await new Promise(setImmediate); };

function setup(path) {
  const {window} = new JSDOM(readFileSync(path.includes('addition') ? 'addition-quest.html' : 'cancellation-quest.html', 'utf8'), {
    url: 'https://mathachoo.com' + path, runScripts: 'outside-only'
  });
  window.QuestGeometry = require('./quest-geometry.js');
  window.QuestRange = require('./quest-range.js');
  window.CountingPlan = require('./counting-plan.js');
  window.CountingPresentation = require('./counting-presentation.js');
  window.QuestProfiles = require('./profiles.js');
  window.eval(source);
  return window;
}

function termsWithValue(doc, value) {
  return [...doc.querySelectorAll('.iv-lane .iv-left, .iv-lane .iv-right, .iv-lane .iv-fixed')]
    .filter(t => +t.style.getPropertyValue('--val') === value);
}
function laneOp(term) {
  const lane = term.closest('.iv-lane');
  return lane && lane.dataset.op;
}

/* Mount a completed pair (stage 2, like inverse-quest.test's
 * danceTest) with a stubbed full-song surface, under a fake
 * clock installed on the page. Returns the drive handles. */
function completedPair({ones = 3, soundOff = false} = {}) {
  const w = setup('/test/cancellation-quest.html?inverse=sub');
  const doc = w.document;
  if (soundOff) w.localStorage.setItem('aq-sound', 'off');
  const clock = FakeTimers.withGlobal(w).install({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date']
  });
  const song = { lead: null, live: true,
    play(lead) { song.lead = lead; return { promise: Promise.resolve(true), durationMs: 19765 }; },
    playing() { return song.live; } };
  const total = 10 + ones;
  const view = w.InverseQuest.mount({a: total, b: ones, operation: 'cancellation', inverse: 2},
    {leftSym: 'car-blue', rightSym: 'car-gold'}, () => false,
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
}

/* Start a replay dance on a completed pair and hand back the
 * shared probes. Colour fully lands before anything dances
 * (3220ms for this pair's step data). */
async function startReplay(t) {
  await driveToCompletion(t);
  t.clock.tick(3300);
  t.doc.querySelector('.iv-replay').click();
  await flush();
  assert.ok(t.board.classList.contains('iv-dancing'), 'replay dance running');
  return {
    coloured: label => assert.ok(t.board.classList.contains('iv-compare'),
      'colouring still applied: ' + label),
    jumping: (value, cls) => termsWithValue(t.doc, value)
      .filter(term => term.classList.contains(cls))
  };
}

/* The up half of the addition-led choreography on a 10+3
 * pair, line by line. */
async function choreographyUpTest() {
  const t = completedPair();
  const { coloured, jumping } = await startReplay(t);
  assert.equal(t.song.lead, 'addition', 'the pair\'s lead operation leads the song');
  assert.equal(t.doc.querySelectorAll('.iv-dance-a,.iv-dance-b').length, 0,
    'the replay dance is the choreography, not the old phase bob');
  // Before the first line: nothing has jumped.
  t.clock.tick(584);
  assert.equal(t.doc.querySelectorAll('.iv-jump-up,.iv-jump-down').length, 0,
    'no jump before the first phrase');
  // Phrase 1 (585ms): 11 jumps — full in the addition lane,
  // a smaller echo in the cancellation lane, same tick.
  t.clock.tick(1);
  const elevens = termsWithValue(t.doc, 11);
  assert.ok(elevens.length >= 2, '11 sits in both lanes');
  for (const term of elevens) assert.ok(term.classList.contains('iv-jump-up'),
    'every 11 jumps on the first up phrase, in both lanes at once');
  const amp = term => parseFloat(term.style.getPropertyValue('--iv-amp'));
  const main11 = elevens.find(term => laneOp(term) === 'addition');
  const echo11 = elevens.find(term => laneOp(term) === 'cancellation');
  assert.ok(Math.abs(amp(main11) - 2 / 3) < 1e-9, 'main-lane 11 graded by its row\'s mover share (2/3)');
  assert.ok(amp(echo11) > 0 && amp(echo11) < amp(main11),
    'echo 11 is the same jump, smaller');
  coloured('after phrase 1');
  // Pass-throughs recover.
  t.clock.tick(750);
  assert.equal(jumping(11, 'iv-jump-up').length, 0, 'the 11 jump recovers (pass-through)');
  // Phrase 2 (2800ms): 12 jumps. Phrase 3 (5015ms): the
  // answer — BOTH lanes' 13s, full height, in one pass, and
  // the rise STAYS.
  t.clock.tick(2800 - 1335);
  assert.ok(jumping(12, 'iv-jump-up').length > 0, '12 jumps on the second up phrase');
  t.clock.tick(5015 - 2800);
  const thirteens = termsWithValue(t.doc, 13);
  assert.ok(thirteens.length >= 2, '13 sits in both lanes');
  for (const term of thirteens) {
    assert.ok(term.classList.contains('iv-answer'), 'answer landing marks every 13 at once');
    assert.ok(term.classList.contains('iv-stay-up'), 'answer 13 stays up');
    assert.equal(term.style.getPropertyValue('--iv-amp'), '1', 'answer jumps at full height in both lanes');
  }
  t.clock.tick(1000);
  for (const term of thirteens) assert.ok(term.classList.contains('iv-stay-up'),
    'the answer rise is still held a second later (no fall)');
  coloured('after the answer landing');
  // Label (6810ms): the addition lane slides together and holds.
  t.clock.tick(6810 - 6015);
  const addLane = t.doc.querySelector('.iv-lane[data-op="addition"]');
  assert.ok([...addLane.querySelectorAll('.iv-fixed')].every(x => x.classList.contains('iv-label-rise')),
    'addition label: fixed terms rise');
  assert.ok([...addLane.querySelectorAll('.iv-left')].every(x => x.classList.contains('iv-label-join')),
    'addition label: terms slide together toward the answer');
  assert.ok([...addLane.querySelectorAll('.iv-right')].every(x => x.classList.contains('iv-label-join-soft')),
    'addition label: movers join too');
  t.view.remove();
  t.clock.uninstall();
  t.w.close();
}

/* The down half: the turn, the down landings and answer, the
 * separating label, and the end — one settle, colour still on. */
async function choreographyDownTest() {
  const t = completedPair();
  const { coloured, jumping } = await startReplay(t);
  // Down segment, phrase 1 (9375ms): 12 bobs down, and the
  // turn releases the up segment's held answer.
  t.clock.tick(9375);
  assert.ok(jumping(12, 'iv-jump-down').length > 0, '12 bobs down on the first down phrase');
  assert.equal(t.doc.querySelectorAll('.iv-stay-up').length, 0,
    'the turn releases the held up-answer (motion only)');
  coloured('after the turn');
  // Down phrases 2 and 3 (11500 / 13625ms): 11, then the
  // answer 10 — both lanes, full height, stays down.
  t.clock.tick(11500 - 9375);
  assert.ok(jumping(11, 'iv-jump-down').length > 0, '11 bobs down on the second down phrase');
  t.clock.tick(13625 - 11500);
  const tens = termsWithValue(t.doc, 10);
  assert.ok(tens.length >= 2, '10 sits in both lanes');
  for (const term of tens) {
    assert.ok(term.classList.contains('iv-answer'), 'down answer marks every 10 at once');
    assert.ok(term.classList.contains('iv-stay-down'), 'answer 10 stays down (settled home)');
  }
  // Down label (15980ms): the cancellation lane separates.
  t.clock.tick(15980 - 13625);
  const subLane = t.doc.querySelector('.iv-lane[data-op="cancellation"]');
  assert.ok([...subLane.querySelectorAll('.iv-right')].every(x => x.classList.contains('iv-label-away')),
    'subtraction label: movers sink down-and-away (separating)');
  assert.ok([...subLane.querySelectorAll('.iv-fixed')].every(x => x.classList.contains('iv-label-settle-down')),
    'subtraction label: results settle down and stay');
  coloured('after the down label');
  // Song ends: the dance stops, everything settles in one
  // settle, and the colouring is STILL on.
  t.song.live = false;
  t.clock.tick(200);
  assert.equal(t.board.classList.contains('iv-dancing'), false, 'dance stops when the song stops');
  assert.equal(t.doc.querySelectorAll('.iv-jump-up,.iv-jump-down,.iv-stay-up,.iv-stay-down,.iv-label-rise,.iv-label-away').length, 0,
    'all choreography motion classes are off at the end');
  assert.ok(t.board.classList.contains('iv-settling'), 'the end is one settle, not per-term falls');
  coloured('after the dance ended');
  t.clock.tick(900);
  assert.equal(t.board.classList.contains('iv-settling'), false, 'the settle itself finishes');
  coloured('after the settle');
  t.view.remove();
  t.clock.uninstall();
  t.w.close();
}

/* A tap stops the dance mid-flight — motion only, colour
 * untouched — and a second replay re-runs the choreography
 * on the same coloured board (no re-colouring). */
async function tapStopAndReplayTest() {
  const t = completedPair();
  await driveToCompletion(t);
  t.clock.tick(3300);
  t.doc.querySelector('.iv-replay').click();
  await flush();
  t.clock.tick(600);
  assert.ok(t.doc.querySelectorAll('.iv-jump-up').length > 0, 'dance mid-flight');
  const other = t.doc.createElement('button');
  t.doc.body.append(other);
  other.click();
  assert.equal(t.board.classList.contains('iv-dancing'), false, 'a tap stops the dance at once');
  assert.equal(t.doc.querySelectorAll('.iv-jump-up,.iv-jump-down').length, 0,
    'tap-stop clears the motion classes');
  assert.ok(t.board.classList.contains('iv-compare'),
    'tap-stop never touches the colouring');
  // Replay again on the already-coloured board.
  t.doc.querySelector('.iv-replay').click();
  await flush();
  assert.ok(t.board.classList.contains('iv-dancing'), 'second replay dances again');
  assert.ok(t.board.classList.contains('iv-compare'), 'still the same colouring — never re-applied');
  t.clock.tick(600);
  assert.ok(t.doc.querySelectorAll('.iv-jump-up').length > 0,
    'second replay runs the choreography from the top');
  t.view.remove();
  t.clock.uninstall();
  t.w.close();
}

/* The colour gate on the replay itself: a press the moment
 * the button appears (colouring still landing) starts the
 * song but NOT the dance; the dance begins when the colour
 * settles, on the coloured board. Sound is off for the
 * celebration fallback in this page (the aq-sound key the
 * cancellation page reads), so only the replay's gate can
 * start a dance here. */
async function colourGateTest() {
  const t = completedPair({soundOff: true});
  await driveToCompletion(t);
  t.doc.querySelector('.iv-replay').click();
  await flush();
  assert.equal(t.song.lead, 'addition', 'the song started at once');
  assert.equal(t.board.classList.contains('iv-dancing'), false,
    'no dance while the colouring is still landing');
  t.clock.tick(3000);
  await flush();
  assert.equal(t.board.classList.contains('iv-dancing'), false,
    'still no dance at 3s: the colouring settles at 3.22s for this pair');
  t.clock.tick(300);
  await flush();
  assert.equal(t.board.classList.contains('iv-dancing'), true,
    'the dance begins once the colour has settled, song still sounding');
  assert.ok(t.board.classList.contains('iv-compare'), 'the dance runs on the coloured board');
  t.view.remove();
  t.clock.uninstall();
  t.w.close();
}

/* A ones=2 pair: fewer landings than phrases — the walk
 * still ends on the answer, and the extra phrase holds the
 * answer landing at full emphasis. */
async function onesTwoTest() {
  const t = completedPair({ones: 2});
  await driveToCompletion(t);
  t.clock.tick(3300);
  t.doc.querySelector('.iv-replay').click();
  await flush();
  t.clock.tick(585);
  assert.ok(termsWithValue(t.doc, 11).some(x => x.classList.contains('iv-jump-up')),
    'ones=2: first up phrase lands on 11');
  t.clock.tick(2800 - 585);
  const twelves = termsWithValue(t.doc, 12);
  assert.ok(twelves.every(x => x.classList.contains('iv-answer') && x.classList.contains('iv-stay-up')),
    'ones=2: second up phrase already lands on the answer (12), both lanes, and it stays');
  t.clock.tick(5015 - 2800);
  assert.ok(twelves.every(x => x.classList.contains('iv-stay-up')),
    'ones=2: the third phrase holds the answer landing (still up, never fell)');
  t.view.remove();
  t.clock.uninstall();
  t.w.close();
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
  // Flipped render: each slice starts at the cumulative
  // duration minus the joins before it.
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

/* Source and stylesheet pins for the colour rules. */
function colourRulePins() {
  assert.ok(source.includes('colourSettledAt = Date.now() + colouringMs();'),
    'reveal stamps the colour settle from the board\'s step data');
  assert.ok(source.includes('function colourReady()'),
    'one colour gate, read by both dance starts');
  const begin = source.slice(source.indexOf('function beginSongDance'));
  assert.ok(begin.slice(0, 900).includes('if (!colourReady())'),
    'the replay dance gates on the colour before anything moves');
  const onclick = source.slice(source.indexOf('replay.onclick'),
    source.indexOf('progress.append(replay)'));
  assert.ok(!onclick.includes("classList.remove('iv-compare')"),
    'the replay never removes the colouring (no re-colour, no flash)');
  assert.ok(!source.includes("board.classList.remove('iv-compare');\n        void board.offsetWidth"),
    'the old remove-and-re-add colouring replay is gone');
  assert.ok(css.includes('@keyframes iv-jump-up {0% {translate:0 0} 35% {translate:0 calc(-7px * var(--iv-amp,1))} 100% {translate:0 0}}'),
    'up jumps are graded by the per-term mover share');
  assert.ok(css.includes('@keyframes iv-jump-down {0% {translate:0 0} 35% {translate:0 calc(7px * var(--iv-amp,1))} 100% {translate:0 0}}'),
    'down jumps mirror the up jumps');
  assert.ok(css.includes('.iv-stay-up {translate:0 -6px}') && css.includes('.iv-stay-down {translate:0 6px}'),
    'answer landings hold their rise / settle');
  assert.ok(css.includes('.iv-settling .iv-row > span {transition:translate .7s ease}'),
    'the end settle is one slow glide');
  assert.ok(!/\.iv-compare[^{]*\{[^}]*animation:[^}]*iv-jump/.test(css),
    'no dance animation is keyed off the colouring state itself');
}

(async () => {
  await choreographyUpTest();
  await choreographyDownTest();
  await tapStopAndReplayTest();
  await colourGateTest();
  await onesTwoTest();
  timelinePinTest();
  colourRulePins();
  console.log('Inverse end replay dance choreography passed: colour gate, colour persistence, phrase landings, both-copies answers, labels, settle, ones=2 hold, timeline pins.');
})().catch(error => { console.error(error); process.exitCode = 1; });
