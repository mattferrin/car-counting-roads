'use strict';
/* "Make a Ten" — the step back (Matt, 2026-12-28): a
 * superimposed story-motion layer (per-entity split/fuse
 * swings, #222) read as destabilizing the synchronization
 * the #220 cue choreography already had — his words: the
 * thing was so good at communicating its meaning that the
 * ambition was the mistake. This suite pins the settled
 * state:
 *
 *   - the story layer is GONE: no story keyframes in
 *     depth.css, no story cue classes in the lesson, the
 *     resolver deals only the shared weave;
 *   - the stray-dancer fix is KEPT: car groups are
 *     snapshotted once when the piece starts (never
 *     re-resolved at cue time, when membership has already
 *     changed), and at the split the remainder group does
 *     not dance — in 9+7 the sixth card, first past the
 *     boundary of five, stays still;
 *   - the colour fix is KEPT: green belongs to the actual
 *     10; the answer group's boxes and the settled final
 *     glow are the base blue.
 * (CI re-run 2026-12-28: the first full-suite run failed
 * without a suite-level readout; content verified surgical
 * locally — depth.css byte-identical to its pre-story state.)
 * The cue data, triggers and dominance are pinned in
 * power-song.test.cjs and power-song-dominance.test.cjs.
 *
 * REOPENED for one point (Matt, 2026-12-29): at the song's
 * final line ("We did it, hooray, a ten!") the emphasis had
 * moved on to the rest and the answer, and the actual ten —
 * in subtraction a ten the taken part has since split — was
 * no longer emphasised while the song celebrated it. The
 * end-line ten now re-emphasises the ten itself, both
 * representations, methods stacked (digits dance + green
 * glow, the ten cars dance, a green tenbox around them),
 * in both operations and in the Speak re-performance; every
 * earlier cue keeps the settled targets, the transfer ten
 * included. Driven below on both quests. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
let checks = 0;
function ok(cond, label) { assert(cond, label); checks++; }

function wiringStepBack() {
  const pot = read('power-of-ten.js');
  const potCss = read('power-of-ten.css');
  const depthCss = read('depth.css');
  ok(!depthCss.includes('@keyframes story-') && !potCss.includes('.song-cue-split') &&
     !potCss.includes('.song-cue-fuse') && !pot.includes('SONG_CUE_MOVES'),
    'the story layer is gone — no story keyframes, no story cue classes, no per-entity motion table');
  ok(pot.includes('songDanceCars = snapshotCars();') &&
     (pot.match(/selectedCars\(challenge\.distance, 0\)/g) || []).length === 1,
    'the car groups are snapshotted once when the piece starts (selectedCars is read exactly there, never at cue time)');
  const splitBlock = pot.slice(pot.indexOf("if (move === 'split')"), pot.indexOf("} else if (move === 'part')"));
  ok(splitBlock.includes('push(snap.selected);') && !splitBlock.includes('snap.remainder'),
    'at the split only the separating part dances — the remainder group (the six, from the card past the five boundary) stays still');
  ok(depthCss.includes('@keyframes depth-weave-soft') &&
     depthCss.includes('0% { translate: 0 0 -15px; scale: .90; rotate: 0 1 0.45 -18deg; }') &&
     depthCss.includes('0% { translate: 0 0 -22px; scale: .86; rotate: 0 1 0.45 -26deg; }') &&
     !/depth-weave(?!-soft)/.test(potCss),
    'the settle trim: the lesson rides the soft variant (same arc, amplitudes trimmed about a third) while the shared weave itself is byte-untouched for every other surface');
  ok(pot.includes('boxAround(A.finalCars, COLORS.base, false);') &&
     potCss.includes('.power-ten-finalbox { box-shadow: 0 0 0 3px #dceaff') &&
     potCss.includes('.power-ten-tenbox { box-shadow: 0 0 0 4px #c9f7d4'),
    'green is left for the actual 10: the answer boxes and the settled final glow are the base blue, never the ten green — and the ten green out-grows the blue when both outlines stand (Matt, 2026-12-30)');
}
function wiringTenOnlyHold() {
  const pot = read('power-of-ten.js');
  ok(pot.includes('finalBox.hidden = finalBoxHeld') &&
     pot.includes("if (isFinalTen && kind === 'song') holdTenEmphasis();") &&
     pot.includes('releaseTenEmphasis();'),
    'while the song\'s ten emphasis holds it is the ONLY emphasis: the settled answer box is held hidden (the final-box sync honours the flag) and stopSongDance releases the hold');
  ok(pot.includes('function drawCompletionTenBox()') &&
     pot.includes('drawSongTenBox(anchor, finalCars)') &&
     (pot.match(/drawCompletionTenBox\(\);/g) || []).length === 2,
    'the main exercise\'s settled completion draws the ten\'s outline beside the answer box at both settle points — arriving at the answer never retires the ten (Matt, 2026-12-30)');
  ok(pot.includes('boxSpecs.push({ target: target, el: box, pad: p });') &&
     pot.includes('var p = spec.pad || 5;'),
    'a box keeps the pad it was drawn with: the one box sync honours the recorded pad, so the ten\'s wide outer ring survives the dance\'s per-frame re-sync instead of snapping back over the answer\'s box');
}
function wiringSpeakReplay() {
  const pot = read('power-of-ten.js');
  ok(pot.includes('sweepStrayTenBoxes();') &&
     pot.includes('drawSongTenBox(focalTenCars(songFinalSnap.anchor))') &&
     pot.includes('idx === q1Count - 1') &&
     pot.includes('songCueClaims.get(pair[0])'),
    'the whole-song hold is wired: at the song start the stray completion tenbox is swept, the ten-only hold engages, and the ten wears its cluster boxes from the first note');
  ok(pot.includes('songFinalSnap = songDanceCars') &&
     pot.includes('finalTenAnchor(songDanceKind, songActiveSnap)') &&
     pot.includes("!(isFinalTen && kind === 'song')"),
    'the Speak replay takes the ten from the persisted question-2 snapshot — not the completed board, whose subtraction anchor is the answer — and its emphasis persists past the transient cleanup');
}
function wiringFinalTen() {
  const pot = read('power-of-ten.js');
  const potCss = read('power-of-ten.css');
  ok(pot.includes("move === 'ten' && finalTen") &&
     pot.includes("'song-cue-ten-glow'") &&
     pot.includes('snap.anchor = A.anchorCars || [];') &&
     pot.includes('drawSongTenBox(anchor)') &&
     pot.includes('function clusterTenGroups(') &&
     pot.includes("'power-ten-tenbox'"),
    'the end-line ten re-emphasis is wired: the resolver\'s final-ten branch, the anchor snapshot, the glow class and the green tenbox');
  ok(pot.includes('songSnap1 = songDanceCars') &&
     pot.includes('songActiveSnap = cueSnap || null') &&
     pot.includes('startSongBoxLoop();') &&
     pot.includes('syncBoxes();'),
    'the stabilised replay is wired: both piece snapshots persist, each song cue carries the snapshot of its own question into fire and cleanup, and the dance boxes re-sync every frame through the one shared syncBoxes');

  ok(potCss.includes('.song-cue-ten-glow { color: #17864e;'),
    'the glow wears the sanctioned ten green — a colour reserved for the actual ten, applied only to the two 10 digits');
  const tenBlock = pot.slice(pot.indexOf("} else if (move === 'ten') {"), pot.indexOf("} else if (move === 'rest')"));
  ok(tenBlock.includes("addEq('eqBase')"),
    'the non-final ten cues keep the settled targets — the transfer ten is not the complaint and is untouched');
}

const drive = require('./test-helpers/power-lesson-drive.cjs');
drive.bindOk(ok);
const { bootPowerQuest, settle, startLesson, tapAnswer, panelOf, choicesOf, speakAtCompletion } = drive;

/* Advance in small steps with microtask drains, the way
 * the shared settle() does — a single long jump strands the
 * promise-chained cue timers. */
async function tick(t, ms) {
  for (let i = 0; i < ms; i += 100) await t.vt.advance(100);
}

async function driveFinalTen(page, op, problem) {
  const t = bootPowerQuest(page, op, problem);
  /* The shared drive boots with every media query matching,
   * which reads as reduced motion — and a reduced-motion
   * session runs no song dance by design. This drive is
   * about the dance, so it presents a full-motion page. */
  t.w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  /* jsdom's window.scrollTo exists but throws Not implemented;
   * the quest's answer framing calls it (guarded by typeof) on
   * this drive's viewport, and the error-capture harness fails
   * the suite on the captured jsdomError. Stub it like
   * matchMedia above — a real browser scrolls fine. */
  t.w.scrollTo = () => {};
  const seen = [];
  try {
    await startLesson(t, seen, op);
    const a = Number(t.d.querySelector('.power-ten-base').textContent);
    const b = Number(t.d.querySelector('.power-ten-operand').textContent);
    const plan = t.w.PowerOfTen.plan(op, a, b);
    await tapAnswer(t, seen, plan.distance,
      { slot: 'question1:' + op, reached: op + ': the first piece starts' });
    await settle(t, seen, () => choicesOf(t).length > 0 &&
        panelOf(t).dataset.stage === '1', op + ': the second question presents');
    /* Question 1 (the transfer ten included) never wears
     * the re-emphasis: the glow is the final line's alone. */
    ok(!t.d.querySelector('.song-cue-ten-glow'),
      op + ': no glow anywhere in question 1 — the transfer ten is not the complaint');
    await tapAnswer(t, seen, plan.remainder,
      { slot: 'question2:' + op, reached: op + ': the second piece starts' });
    /* The final line: at +3.9s the ten is re-emphasised —
     * both digits glowing green and dancing, exactly the
     * ten cars dancing on the board, the green tenbox
     * around them. */
    await tick(t, 4100);
    const digits = ['.power-ten-anchor', '.power-ten-anchor-2'].map((sel) => t.d.querySelector(sel));
    ok(digits.every((n) => n && n.classList.contains('song-cue-ten-glow') &&
        n.classList.contains('song-cue-dance')),
      op + ': at "hooray, a ten!" both 10 digits glow green and dance');
    const boardDancers = [...t.d.querySelectorAll('.song-cue-dance')]
      .filter((n) => !n.closest('.power-ten'));
    ok(boardDancers.length === 10,
      op + ': exactly the ten cars dance on the board at the final line (got ' + boardDancers.length + ')');
    /* The dance's own box, told apart from the settled
     * final box (which also wears the tenbox halo class and
     * stays): the final box carries power-ten-finalbox. */
    const danceBox = () => t.d.querySelector('.power-ten-tenbox:not(.power-ten-finalbox)');
    ok(!!danceBox(),
      op + ': the green tenbox is around the ten at the final line');
    await tick(t, 1400);
    ok(!t.d.querySelector('.song-cue-ten-glow'),
      op + ': the re-emphasis glow lifts when the line ends');
    /* The cue's own box lifts with the glow. A tenbox on
     * the board from here on is the settled completion
     * outline, which stays beside the answer's box by
     * design (Matt, 2026-12-30: arriving at the answer
     * never retires the ten) — its presence at the settle
     * is asserted in the Speak drive below. */
  } finally { t.close(); }
}

/* The focal ten (Matt, 2026-12-31): on a later-ten lesson
 * the anchor group holds tens the split did not make —
 * the green ten emphasis (band mark, song dance, tenbox)
 * belongs to the ONE ten the split made or found: the
 * anchor group's last ten cars in canonical DOM order.
 * Driven on the two cases Matt's report reproduced live
 * (15+6 and 25−6, both anchoring on 20). */
async function driveFocalTen(page, op, problem) {
  const t = bootPowerQuest(page, op, problem);
  t.w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  t.w.scrollTo = () => {};
  const seen = [];
  try {
    await startLesson(t, seen, op);
    const a = Number(t.d.querySelector('.power-ten-base').textContent);
    const b = Number(t.d.querySelector('.power-ten-operand').textContent);
    const plan = t.w.PowerOfTen.plan(op, a, b);
    ok(plan.anchor > 10,
      op + ': the focal-ten drive anchors past the first ten (anchor ' + plan.anchor + ')');
    await tapAnswer(t, seen, plan.distance,
      { slot: 'question1:' + op, reached: op + ': the first piece starts' });
    await settle(t, seen, () => choicesOf(t).length > 0 &&
        panelOf(t).dataset.stage === '1', op + ': the second question presents');
    /* While the board sits on the anchor, the anchor grid
     * is the one holding exactly the anchor's cars; the
     * focal ten is its last ten cars. */
    const grids = ['#left-grid', '#right-grid'].map((sel) => t.d.querySelector(sel)).filter(Boolean);
    const anchorGrid = grids.find((g) => g.querySelectorAll('.obj').length === plan.anchor);
    ok(!!anchorGrid, op + ': the anchor grid holds the whole anchor group at stage 1');
    const focal = new Set([...anchorGrid.querySelectorAll('.obj')].slice(-10));
    const marked = anchorGrid.querySelectorAll('.rowband.ten[data-power-mark="ten"]');
    ok(marked.length === 1,
      op + ': exactly one ten band wears the ten green at stage 1 (got ' + marked.length + ')');
    await tapAnswer(t, seen, plan.remainder,
      { slot: 'question2:' + op, reached: op + ': the second piece starts' });
    await tick(t, 4100);
    const boardDancers = [...t.d.querySelectorAll('.song-cue-dance')]
      .filter((n) => !n.closest('.power-ten'));
    ok(boardDancers.length === 10 && boardDancers.every((n) => focal.has(n)),
      op + ': at the final line exactly the focal ten cars dance (got ' + boardDancers.length + ')');
    const danceBox = () => t.d.querySelector('.power-ten-tenbox:not(.power-ten-finalbox)');
    ok(!!danceBox(), op + ': the green tenbox is around the focal ten at the final line');
  } finally { t.close(); }
}

function boardDancerSet(t) {
  return new Set([...t.d.querySelectorAll('.song-cue-dance')]
    .filter((n) => !n.closest('.power-ten')));
}
function sameSet(a, b) {
  return a.size === b.size && [...a].every((n) => b.has(n));
}

async function assertSongFinalTen(t, op, tenCars) {
  const digits = ['.power-ten-anchor', '.power-ten-anchor-2'].map((sel) => t.d.querySelector(sel));
  ok(digits.every((n) => n && n.classList.contains('song-cue-ten-glow')),
    op + ': on Speak, at "hooray, a ten!" both 10 digits glow green');
  const boardDancers = [...t.d.querySelectorAll('.song-cue-dance')]
    .filter((n) => !n.closest('.power-ten'));
  ok(boardDancers.length === 10 && boardDancers.every((n) => tenCars.has(n)),
    op + ': on Speak the dancers are the SAME ten cars the piece emphasised — not the completed board\'s remainder (got ' + boardDancers.length + ')');
  const danceBox = () => t.d.querySelector('.power-ten-tenbox:not(.power-ten-finalbox)');
  ok(!!danceBox(), op + ': on Speak the green tenbox is around the ten');
  /* Persistence: the piece's emphasis lifted at +1.25s;
   * the song's stays — the lesson is complete and still,
   * and a flash can be too quick for a child to find. */
  await tick(t, 2600);
  ok(!!danceBox() && digits.every((n) => n.classList.contains('song-cue-ten-glow')),
    op + ': on Speak the emphasis STAYS — box and glow still on the ten well past the line');
  /* And it is the ONLY emphasis: the settled box around
   * the answer is held hidden and the panel's result
   * digit is dimmed for as long as the ten holds. */
  const finalBoxEl = t.d.querySelector('.power-ten-finalbox');
  ok(!finalBoxEl || finalBoxEl.hidden,
    op + ': on Speak the settled answer box is out of the way while the ten holds');
  const resultEl = panelOf(t).querySelector('.power-ten-result');
  ok(!!resultEl && resultEl.style.opacity === '0.35',
    op + ': on Speak the answer digit is dimmed while the ten holds');
}

/* Walk the song cue by cue (times relative to the
 * operation's own part — the replay sings only that part,
 * so both operations walk the same clock): every board
 * cue must dance the SAME elements its piece danced —
 * split the part that split, part the part that moved,
 * rest the remainder side — never a group re-resolved
 * from the finished board. */
async function walkSongReplay(t, op, sets) {
  const walk = [[1800, sets.splitSet, 'split'], [1300, sets.partSet, 'part'], [900, sets.tenCars, 'first ten'], [1600, sets.restSet, 'rest']];
  for (const [ms, set, name] of walk) {
    await tick(t, ms);
    ok(sameSet(boardDancerSet(t), set),
      op + ': on Speak the ' + name + ' cue dances exactly the elements its piece danced');
  }
  await tick(t, 5400);
}

/* From the song's first note the ten is already the only
 * emphasis: its cluster boxes are up, the settled answer
 * box is hidden, the result is dimmed — the emphasis
 * never hands off to the answer mid-song. */
function assertSongStartHold(t, op) {
  const fb = t.d.querySelector('.power-ten-finalbox');
  const tb = t.d.querySelector('.power-ten-tenbox:not(.power-ten-finalbox)');
  const res = panelOf(t).querySelector('.power-ten-result');
  ok(fb && fb.hidden && tb && res.style.opacity === '0.35',
    op + ': at the song start the ten is boxed, the answer box is hidden and the result dimmed');
}

async function driveSpeakFinalTen(page, op, problem) {
  const t = bootPowerQuest(page, op, problem);
  t.w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  t.w.scrollTo = () => {};
  const seen = [];
  try {
    await startLesson(t, seen, op);
    const a = Number(t.d.querySelector('.power-ten-base').textContent);
    const b = Number(t.d.querySelector('.power-ten-operand').textContent);
    const plan = t.w.PowerOfTen.plan(op, a, b);
    await tapAnswer(t, seen, plan.distance,
      { slot: 'question1:' + op, reached: op + ': the first piece starts' });
    /* Capture what each of question 1's board cues actually
     * emphasised, live: the song replay must reproduce these
     * element sets exactly — that is the stabilisation. */
    await tick(t, 1300);
    const splitSet = boardDancerSet(t);
    ok(splitSet.size > 0, op + ': the piece split cue dances its part cars');
    await tick(t, 1300);
    const partSet = boardDancerSet(t);
    ok(partSet.size > splitSet.size, op + ': the piece part cue dances the part and the base');
    await settle(t, seen, () => choicesOf(t).length > 0 &&
        panelOf(t).dataset.stage === '1', op + ': the second question presents');
    await tapAnswer(t, seen, plan.remainder,
      { slot: 'question2:' + op, reached: op + ': the second piece starts' });
    await tick(t, 300);
    const restSet = boardDancerSet(t);
    ok(restSet.size > 0, op + ': the piece rest cue dances the remainder side');
    await tick(t, 3800);
    const tenCars = boardDancerSet(t);
    ok(tenCars.size === 10,
      op + ': the piece final line dances the ten cars (got ' + tenCars.size + ')');
    /* Finish the lesson and press Speak: the full song
     * replays over the COMPLETED board. In subtraction the
     * taken cars have left the left grid by then, so a fresh
     * resolution names the answer — the persisted question-2
     * snapshot is the only honest ten (Matt, 2026-12-29).
     * (Not the shared speakAtCompletion helper: it goes on
     * to click the banner's Next and leave the lesson, which
     * parks the button and stops the dance — this drive
     * needs the song still playing.) */
    const speak = t.d.querySelector('.power-ten-speak');
    await settle(t, seen, () => panelOf(t).classList.contains('power-ten-complete') &&
        speak && !speak.hidden, op + ': the completed lesson offers its speak button');
    ok(!!t.d.querySelector('.power-ten-tenbox:not(.power-ten-finalbox)') &&
       !!t.d.querySelector('.power-ten-finalbox'),
      op + ': at the settled completion the ten keeps its green outline beside the answer\'s blue one');
    /* Subtraction's wide outer ring needs real geometry to trigger (jsdom
     * clusters the whole ten into one group): wiring-pinned, browser-proven. */
    speak.click();
    /* The song's final ten: the derived cue list runs on
     * the operation's own part — addition 8.72s in,
     * cancellation 9.16s in. Sampling late is safe here:
     * the song's emphasis persists (next assertions), so
     * overshoot cannot miss it. */
    await tick(t, 300);
    assertSongStartHold(t, op);
    await walkSongReplay(t, op, { splitSet, partSet, restSet, tenCars });
    await assertSongFinalTen(t, op, tenCars);
  } finally { t.close(); }
}

(async () => {
  wiringStepBack();
  wiringFinalTen();
  wiringSpeakReplay();
  wiringTenOnlyHold();
  await driveFinalTen('addition-quest.html', 'addition',
    { operation: 'addition', a: 9, b: 7 });
  await driveFinalTen('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 11, b: 7 });
  await driveSpeakFinalTen('addition-quest.html', 'addition',
    { operation: 'addition', a: 9, b: 7 });
  await driveSpeakFinalTen('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 11, b: 7 });
  await driveFocalTen('addition-quest.html', 'addition',
    { operation: 'addition', a: 15, b: 6 });
  await driveFocalTen('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 25, b: 6 });
  await driveSpeakFinalTen('addition-quest.html', 'addition',
    { operation: 'addition', a: 15, b: 6 });
  await driveSpeakFinalTen('cancellation-quest.html', 'cancellation',
    { operation: 'cancellation', a: 25, b: 6 });
  console.log('power-song-story: ' + checks + ' checks passed — the step back is pinned: story layer gone, the stray-dancer fix and the green fix kept; the end-line ten re-emphasis driven on both quests');
})().catch((e) => { console.error(e); process.exit(1); });
