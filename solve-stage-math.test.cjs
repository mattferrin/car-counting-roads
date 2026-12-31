'use strict';
/* The Solve Stage, PR 2 — the math twins (solve-stage-math.test.cjs).
 * Split from solve-stage.test.cjs at the size cap, the way PR 1's
 * subtitle pins split in PR #340: this suite carries the math
 * half of the one-paint-door guard while solve-stage.test.cjs
 * keeps the Stage contract, the recorded opening, and the
 * Count/Word/Shapes scans and drives.
 * Pins, for addition-quest.js + cancellation-quest.js:
 *  - (a) only the Stage writes exercise content: the
 *    one-source scans (dealProblem is the only producer,
 *    newProblem the board painter is reached only as the
 *    Stage's paint dep or the no-Stage fallback, display
 *    boards exist only as declared review sources), with
 *    negative controls;
 *  - (b) a page entry's first dealt exercise is the
 *    planner's pick (the committed active exercise the
 *    restored journey carries — the durable-restore path,
 *    dealing through the 'required' source);
 *  - (c) the audio scope belongs to the currently-dealt
 *    exercise's id (the spec carries the dealt exercise's
 *    own progression id; a review spec claims none and
 *    keeps the completed exercise's problem key);
 *  - (d) transition atomicity: at every sampled instant
 *    of a Next transition the board shows the leaving
 *    exercise or the entering one, never a third, and the
 *    settled board is exactly the committed spec;
 *  - M1 (converted 2026-12-30, Matt's transition ruling —
 *    a moment of NOTHING beats a moment of the wrong
 *    exercise): showJourney's entry display board is
 *    GONE. A continuation entry commits no exercise: the
 *    boot's kind:'entry' spec releases the gate with the
 *    continuation banner standing over the undealt board,
 *    and the banner's Next deals the incoming exercise as
 *    the FIRST exercise painted. The review kind survives
 *    only for the win replay ('win-replay',
 *    win-sequence.js); the 'journey-review' source is
 *    retired tree-wide.
 *  - F2 (same ruling): the inverse pair's second stage
 *    commits AT the Next tap — the standing spec is the
 *    stage-2 exercise throughout the restore animation,
 *    which plays as the committed spec's opening
 *    presentation, with input inert until the stage
 *    starts.
 * Run: NODE_PATH=<jsdom> node solve-stage-math.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => {
  assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m); checks++;
};
const ok = (v, m) => { assert.ok(v, m); checks++; };
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const shippedJs = fs.readdirSync(__dirname)
  .filter((f) => f.endsWith('.js') && !f.endsWith('.test.cjs'));
function countMatches(src, re) { return (src.match(re) || []).length; }

/* ============ 2. the math one-source scans ============ */
{
  const codeOnly = (f) => read(f).replace(/\/\*[\s\S]*?\*\//g, '');
  /* (a) Every deal reaches the board painter only
   * through the Stage: in each controller dealProblem(
   * occurs exactly four times in code — its definition
   * and the three dealing call sites (the boot's inverse
   * deal, the Next handler's inverse stage, the random
   * draw) — and newProblem( exactly three times: its
   * definition, the QuestStage paint dep, and the
   * no-Stage fallback inside dealProblem. The shared
   * modules' newProblem dep is bound to dealProblem in
   * each controller, so their deals ride the same door. */
  for (const f of ['addition-quest.js', 'cancellation-quest.js']) {
    eq(countMatches(codeOnly(f), /dealProblem\(/g), 4,
      'scan: ' + f + ' deals only through its spec producer (definition + 3 call sites)');
    eq(countMatches(codeOnly(f), /newProblem\(/g), 3,
      'scan: ' + f + ' reaches its board painter only at its definition, the Stage dep + the fallback');
    ok(read(f).includes('window.QuestStage.create'),
      'scan: ' + f + ' builds its QuestStage wiring');
    ok(read(f).includes('releaseGate: function () { releaseInitialPresentation(false); }'),
      'scan: ' + f + ' hands its gate release to the Stage as a dep');
    eq(countMatches(codeOnly(f), /releaseInitialPresentation\(false\)/g), 2,
      'scan: ' + f + ' calls the gate release only as the Stage dep + the no-Stage fallback');
    ok(codeOnly(f).includes('questStage.settleEntry()'),
      'scan: ' + f + '\u2019s boot settles its entry through the Stage');
    eq(countMatches(codeOnly(f), /newProblem: function \(\) \{ return dealProblem\.apply/g), 2,
      'scan: ' + f + ' binds both shared-module newProblem deps to the producer');
  }
  ok(countMatches(codeOnly('addition-quest.js') +
    '\nreleaseInitialPresentation(false);', /releaseInitialPresentation\(false\)/g) === 3,
    'scan (negative control): a third direct gate release would be caught');
  ok(countMatches(codeOnly('addition-quest.js') +
    '\ndealProblem(1, 2, {});', /dealProblem\(/g) === 5,
    'scan (negative control): a deal outside the producer count would be caught');
  deep(shippedJs.filter((f) => !['addition-quest.js', 'cancellation-quest.js', 'quest-stage.js']
      .includes(f) && /dealProblem/.test(codeOnly(f))), [],
    'scan: no other shipped module touches the twins\u2019 spec producer');
  /* M1 (converted): display boards exist only as the
   * win replay's declared review source — one in
   * win-sequence.js (presentCommitted), none in
   * quest-planners.js (showJourney's two are deleted),
   * none in either controller; and the retired
   * 'journey-review' source is named by no shipped
   * module's code. */
  const displayCalls = (f) => countMatches(codeOnly(f), /\{\s*display: true/g);
  eq(displayCalls('quest-planners.js'), 0,
    'scan: showJourney paints NO display board — both journey-review deals are deleted');
  eq(displayCalls('win-sequence.js'), 1, 'scan: the win replay\u2019s review board is win-sequence\u2019s');
  eq(displayCalls('addition-quest.js') + displayCalls('cancellation-quest.js'), 0,
    'scan: no controller paints a display board directly');
  ok(read('win-sequence.js').includes("stageSource: 'win-replay'"),
    'scan: the win-replay source is declared at its producer');
  deep(shippedJs.filter((f) => codeOnly(f).includes("'journey-review'")), [],
    'scan: the journey-review source is retired — no shipped module names it in code');
  ok(!codeOnly('quest-planners.js').includes("'journey-review'") &&
    codeOnly('quest-planners.js').includes("stageSource: 'required'") &&
    codeOnly('quest-planners.js').includes("stageSource: 'planned-choice'") &&
    codeOnly('quest-planners.js').includes("'planned-ordinary'"),
    'scan: the obligation / planned sources are declared in quest-planners.js');
  ok(!read('solve-stage.js').includes('math exception') &&
    !read('solve-stage.js').includes('named exceptions'),
    'scan: solve-stage.js carries no math exception any more');
  for (const page of ['addition-quest.html', 'cancellation-quest.html']) {
    const html = read(page);
    const tagAt = (name) => html.indexOf('src="' + name + '"');
    ok(tagAt('solve-stage.js') >= 0 && tagAt('quest-stage.js') > tagAt('solve-stage.js') &&
      tagAt('quest-stage.js') < html.indexOf('src="' + page.replace('.html', '.js') + '?'),
      'scan: ' + page + ' loads solve-stage.js then quest-stage.js before its controller');
  }
  /* The review cleanliness, at the painter: the display
   * branch of each twin's board painter is the branch
   * that skips the audio claim — the setJingleExercise /
   * warmLookAgain calls sit under the !opts.display
   * guard, and the authorize is display-guarded too. */
  for (const f of ['addition-quest.js', 'cancellation-quest.js']) {
    const body = codeOnly(f).slice(codeOnly(f).indexOf('function newProblem('));
    ok(body.includes('!opts.display') && body.includes('setJingleExercise'),
      'scan: ' + f + '\u2019s audio claim is display-guarded in its board painter');
    ok(body.includes('powerTen.authorize') || body.includes('.authorize('),
      'scan: ' + f + '\u2019s board painter authorizes through PowerOfTen (display-guarded)');
  }
}


/* ============ 3. Math drives ============ */
const { bootQuest, driveTo, settleQuest, quantities, flush, ADDITION_SCRIPTS } =
  require('./test-helpers/base.cjs');
const { seedQuest } = require('./quest-test-harness.cjs');
const QuestProgression = require('./quest-progression.js');
function bootMath(seed) {
  return bootQuest({
    page: 'addition-quest.html',
    url: 'https://example.org/test/addition-quest.html',
    matchMediaMatches: true,
    viewport: { width: 390, height: 844 },
    audio: 'canonical',
    setup(w) {
      for (const id of ['left-grid', 'right-grid']) {
        Object.defineProperty(w.document.getElementById(id), 'clientWidth', { value: 250, configurable: true });
      }
      w.__questProfile = 'default';
      /* jsdom does not implement window.scrollTo (the app
       * calls it legitimately when a fresh problem frames
       * itself); stub it here rather than growing the
       * error-capture allowlist for this suite. */
      w.scrollTo = () => {};
    },
    seed,
    /* The restore suites' declared Addition script list,
     * with the two Stage files inserted ahead of the
     * controller exactly as the page loads them (the
     * page's own load order is pinned by the scan above). */
    scripts: { mode: 'list', list: [...ADDITION_SCRIPTS.slice(0, -1),
      'solve-stage.js', 'quest-stage.js', 'addition-quest.js'] },
  });
}
function seedActive(w) {
  seedQuest(w, { path: '/test/', quest: 'addition',
    range: { lower: 10, upper: 50 },
    active: { operation: 'addition', a: 47, b: 26, mode: null } });
}
function choiceBtn(t, k) {
  return [...t.w.document.querySelectorAll('.choice-btn')]
    .find((b) => b.dataset.choiceK === String(k) && !b.disabled && !b.hidden);
}

/* (b)+(c): the entry's first deal is the planner's pick —
 * the committed active exercise the restored journey
 * carries — the gate releases at its commit, and the
 * spec's id is the dealt exercise's own progression id,
 * the id the board's audio claim names. */
async function mathEntryDrive() {
  const t = bootMath(seedActive);
  await settleQuest(t);
  const doc = t.w.document;
  ok(!doc.body.classList.contains('quest-initializing'),
    'math: the gate is released — by the Stage\u2019s first commit, not a boot call');
  const q = quantities(t);
  eq(q.eqA, '47', 'math: the first dealt exercise is the planner\u2019s pick (47)');
  eq(q.eqB, '26', 'math: the first dealt exercise is the planner\u2019s pick (26)');
  const spec = t.w.AdditionQuestFlight.stageCurrent();
  ok(spec && spec.kind === 'ordinary', 'math: the standing spec is the dealt exercise');
  eq(spec.source, 'required',
    'math: the restore deals through the \u2018required\u2019 spec source');
  eq(spec.exerciseId, 'test-session:1',
    'math: the spec\u2019s id is the dealt exercise\u2019s own progression id (its audio scope)');
  eq(spec.audioScope, 'deal', 'math: an ordinary spec carries the deal\u2019s audio scope');
  t.close();
}

/* (d): the transition — play the exercise out, then
 * Next. At every sampled instant the board shows the
 * leaving exercise or the entering one, never a third;
 * the standing spec after the transition is exactly the
 * exercise the board shows. */
async function mathTransitionDrive() {
  const t = bootMath(seedActive);
  await settleQuest(t);
  const first = t.w.AdditionQuestFlight.stageCurrent();
  for (const move of [10, 10, 1, 1, 1, 1, 1]) {
    choiceBtn(t, move).click();
    await driveTo(t, 'ready');
  }
  choiceBtn(t, 1).click();
  await driveTo(t, 'complete');
  const seen = new Set(['47+26']);
  let nextSpec = null;
  for (let i = 0; i < 2400 && !nextSpec; i++) {
    await t.vt.advance(100);
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
    const d2 = t.w.document;
    const rn = d2.querySelector('#review-next');
    if (rn && !rn.hidden && !rn.disabled) rn.click();
    const nm = d2.querySelector('#new-mystery');
    if (nm && !nm.hidden && !nm.disabled) nm.click();
    const now = quantities(t);
    seen.add(now.eqA + '+' + now.eqB);
    const cur = t.w.AdditionQuestFlight.stageCurrent();
    if (cur && cur.exerciseId !== first.exerciseId && cur.kind === 'ordinary') nextSpec = cur;
  }
  ok(nextSpec, 'math: Next deals the next exercise through the Stage');
  eq(seen.size, 2,
    'math: the transition painted only the leaving and the entering exercise — no third exercise, not for a frame');
  const after = quantities(t);
  eq(nextSpec.a + '+' + nextSpec.b, after.eqA + '+' + after.eqB,
    'math: the settled board is exactly the spec the Stage committed');
  t.close();
}

/* Advance a boot until its gate releases (an entry-state
 * boot never reaches a 'ready'/'complete' phase, so
 * settleQuest's phase wait does not apply), sampling the
 * standing spec's kind at every step into `kinds`. */
async function bootSettle(t, kinds) {
  for (let i = 0; i < 600 && t.w.document.body.classList.contains('quest-initializing'); i++) {
    const cur = t.w.AdditionQuestFlight.stageCurrent();
    if (cur && kinds) kinds.add(cur.kind);
    await t.vt.advance(100);
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
  }
  const cur = t.w.AdditionQuestFlight.stageCurrent();
  if (cur && kinds) kinds.add(cur.kind);
}

/* M1 (converted): the journey-continuation entry — a
 * reservation stands with a last completed exercise on
 * this operation: NO exercise is committed at entry. The
 * boot's kind:'entry' spec releases the gate, the board
 * holds no dealt problem (the completed exercise is NOT
 * painted under the banner), the continuation stands,
 * and the banner's Next deals the incoming exercise as
 * the first exercise painted. (The completed exercise is
 * 38+17, distinct from both the shell's placeholder and
 * the reservation, so a review paint could not hide.) */
async function mathEntryContinuationDrive() {
  const session = QuestProgression.freshSession(false);
  session.wins = 1;
  session.lastCompleted = { id: 's-review:1', operation: 'addition', a: 38, b: 17 };
  session.journey = { sessionId: 's-review', nextId: 3, active: null,
    obligation: null, presentation: null,
    reservation: { operation: 'addition', a: 12, b: 5, kind: 'reserved',
      mode: null, range: { lower: 10, upper: 50 } },
    reservationOperation: null };
  const rt = bootMath((w) => seedQuest(w, { path: '/test/', quest: 'addition',
    range: { lower: 10, upper: 50 }, session }));
  const kinds = new Set();
  await bootSettle(rt, kinds);
  const rdoc = rt.w.document;
  ok(!rdoc.body.classList.contains('quest-initializing'),
    'math entry: the gate released — at the entry commit, not a deal');
  ok(!kinds.has('review'),
    'math entry: no review spec was committed at any sampled instant of the boot');
  const espec = rt.w.AdditionQuestFlight.stageCurrent();
  eq(espec.kind, 'entry', 'math entry: the standing spec is the boot\u2019s entry spec');
  eq(espec.source, 'boot-entry', 'math entry: the entry spec is settleEntry\u2019s');
  eq(espec.exerciseId, null, 'math entry: the entry spec carries no exercise');
  const rq = quantities(rt);
  eq(rq.leftObjs + rq.rightObjs, 0,
    'math entry: the board holds no dealt problem — no objects painted');
  ok(rq.eqA !== '38' && rq.eqB !== '17',
    'math entry: the completed exercise (38+17) is NOT painted under the banner');
  eq(rdoc.getElementById('cheer').textContent, 'Your next mystery is ready.',
    'math entry: the continuation banner stands over the undealt board');
  /* The banner's Next deals the incoming exercise — the
   * FIRST exercise this page paints. */
  rdoc.getElementById('new-mystery').click();
  await settleQuest(rt);
  const dspec = rt.w.AdditionQuestFlight.stageCurrent();
  eq(dspec.kind, 'ordinary', 'math entry: the banner tap deals an ordinary spec');
  eq(dspec.source, 'required',
    'math entry: the reservation deals through the \u2018required\u2019 source');
  eq(dspec.a + '+' + dspec.b, '12+5',
    'math entry: the dealt exercise is the reservation (12+5)');
  const dq = quantities(rt);
  eq(dq.eqA, '12', 'math entry: the first painted problem is the incoming one (12)');
  eq(dq.eqB, '5', 'math entry: the first painted problem is the incoming one (5)');
  ok(dq.leftObjs + dq.rightObjs > 0, 'math entry: the deal paints the board');
  rt.close();
}

/* M1 (converted), the pattern-presentation branch of
 * showJourney: a replayed repair milestone stands with a
 * last completed exercise on this operation. The same
 * treatment: no review board is dealt — the entry commit
 * is the boot's only commit, the board holds no dealt
 * problem, and the pattern view plus the required
 * presentation still present. */
async function mathPatternPresentationDrive() {
  const session = QuestProgression.freshSession(false);
  session.wins = 2;
  session.lastCompleted = { id: 's-pres:1', operation: 'addition', a: 38, b: 17 };
  session.journey = { sessionId: 's-pres', nextId: 4, active: null,
    obligation: null, reservation: null, reservationOperation: null,
    presentation: { id: 's-pres:9', operation: 'addition', type: 'repair',
      celebration: 'pattern',
      achievement: { stamp: 'star', completion: null, discovery: null },
      replay: { repair: true, stamp: 'star', completion: null,
        discovery: null, before: null, after: null } } };
  const rt = bootMath((w) => seedQuest(w, { path: '/test/', quest: 'addition',
    range: { lower: 10, upper: 50 }, session }));
  const kinds = new Set();
  await bootSettle(rt, kinds);
  /* The required presentation settles asynchronously;
   * keep sampling while it does. */
  for (let i = 0; i < 60; i++) {
    const cur = rt.w.AdditionQuestFlight.stageCurrent();
    if (cur) kinds.add(cur.kind);
    await rt.vt.advance(100);
    const u = rt.pending.shift(); if (u) u.onend();
    await flush();
  }
  const rdoc = rt.w.document;
  ok(!rdoc.body.classList.contains('quest-initializing'),
    'math presentation entry: the gate released — at the entry commit');
  ok(!kinds.has('review'),
    'math presentation entry: no review spec was committed at any sampled instant');
  const espec = rt.w.AdditionQuestFlight.stageCurrent();
  eq(espec.kind, 'entry',
    'math presentation entry: the standing spec is the entry spec — no board was dealt');
  const rq = quantities(rt);
  eq(rq.leftObjs + rq.rightObjs, 0,
    'math presentation entry: the board holds no dealt problem — the completed exercise is not painted');
  ok(rdoc.body.classList.contains('pattern-entry'),
    'math presentation entry: the pattern view still presents');
  ok(!rdoc.getElementById('celebrate-banner').hidden,
    'math presentation entry: the required presentation\u2019s banner still presents');
  rt.close();
}

/* F2: the inverse pair's second stage. Boot the pair's
 * first stage from its state link, play it out, and tap
 * Next: the stage-2 spec must be the Stage's current
 * FROM THE TAP — sampled synchronously inside the tap's
 * own task and at every instant of the restore interval
 * — while the phase reads 'restoring' and the choices
 * stay inert; the restore animation then lands the stage
 * (board stage 2, phase 'ready', choices live). */
function bootMathInverse() {
  const list = [...ADDITION_SCRIPTS.slice(0, -1)];
  list.splice(list.indexOf('quest-progression.js'), 0, 'inverse-quest.js');
  list.push('solve-stage.js', 'quest-stage.js', 'addition-quest.js');
  return bootQuest({
    page: 'addition-quest.html',
    url: 'https://example.org/test/addition-quest.html?inverse=add',
    matchMediaMatches: true,
    viewport: { width: 390, height: 844 },
    audio: 'canonical',
    setup(w) {
      for (const id of ['left-grid', 'right-grid']) {
        Object.defineProperty(w.document.getElementById(id), 'clientWidth', { value: 250, configurable: true });
      }
      w.__questProfile = 'default';
      w.scrollTo = () => {};
    },
    seed(w) {
      seedQuest(w, { path: '/test/', quest: 'addition',
        operations: { addition: true, cancellation: true },
        range: { lower: 0, upper: 100 } });
    },
    scripts: { mode: 'list', list },
  });
}
async function settlePhase(t, phase) {
  const doc = t.w.document;
  for (let i = 0; i < 400 && doc.body.dataset.phase !== phase; i++) {
    await t.vt.advance(100);
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
  }
}

/* Play stage 1 out (10+3: tap any live choice until the
 * stage completes). */
async function playInverseStage1(t) {
  const doc = t.w.document;
  for (let n = 0; n < 12 && doc.body.dataset.phase !== 'complete'; n++) {
    const btn = [...doc.querySelectorAll('.choice-btn')]
      .find((b) => !b.disabled && !b.hidden);
    ok(btn, 'inverse: a live choice stands during stage 1');
    btn.click();
    await driveTo(t, null, 30000);
  }
  eq(doc.body.dataset.phase, 'complete', 'inverse: stage 1 completes');
}

/* Forward controls: the celebration's receipt beat runs
 * first (a review Next may stand); click whatever is live
 * until the banner Next stands live, then tap it and
 * sample INSIDE the tap's own task — no await has run
 * since the tap, so anything asynchronous in the
 * transition is still outstanding at the samples. */
async function tapInverseBannerNext(t, stage) {
  const doc = t.w.document;
  for (let i = 0; i < 600; i++) {
    await t.vt.advance(100);
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
    const rn = doc.querySelector('#review-next');
    if (rn && !rn.hidden && !rn.disabled) rn.click();
    const nm = doc.querySelector('#new-mystery');
    if (!nm || nm.hidden || nm.disabled) continue;
    nm.click();
    const atTap = stage();
    eq(atTap.source, 'inverse-stage',
      'inverse F2: the stage-2 spec is committed AT the tap, not after the restore');
    eq(atTap.a + '+' + atTap.b, '13+3',
      'inverse F2: the committed spec is the pair\u2019s second stage (13+3)');
    eq(doc.body.dataset.phase, 'restoring',
      'inverse F2: the phase reads \u2018restoring\u2019 from the tap until the stage starts');
    ok([...doc.querySelectorAll('.choice-btn')].every((b) => b.disabled),
      'inverse F2: input is inert during the restore interval');
    const q = quantities(t);
    eq(q.eqA + '+' + q.eqB, '13+3',
      'inverse F2: the header already names the incoming stage — no third problem');
    return;
  }
  ok(false, 'inverse: the banner Next stood live and was tapped');
}

async function mathInverseStageDrive() {
  const t = bootMathInverse();
  const doc = t.w.document;
  const stage = () => t.w.AdditionQuestFlight.stageCurrent();
  const board = () => doc.querySelector('.quantities');
  await settlePhase(t, 'ready');
  eq(stage().source, 'inverse-direct', 'inverse: the boot deals the pair\u2019s first stage');
  eq(board().dataset.inverseStage, '1', 'inverse: the board stands at stage 1');
  await playInverseStage1(t);
  await tapInverseBannerNext(t, stage);
  /* Sample the whole restore interval: the standing spec
   * never leaves the stage-2 exercise and no other
   * problem is ever presented as the live exercise. */
  for (let i = 0; i < 400 && board().dataset.inverseStage !== '2'; i++) {
    const cur = stage();
    eq(cur.source, 'inverse-stage',
      'inverse F2: the standing spec stays the stage-2 exercise during the restore');
    const q = quantities(t);
    eq(q.eqA + '+' + q.eqB, '13+3',
      'inverse F2: only the pair\u2019s own incoming stage is presented during the restore');
    await t.vt.advance(25);
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
  }
  eq(board().dataset.inverseStage, '2', 'inverse F2: the restore lands stage 2');
  eq(doc.body.dataset.phase, 'ready',
    'inverse F2: the phase settles to \u2018ready\u2019 when the stage starts');
  ok([...doc.querySelectorAll('.choice-btn')].some((b) => !b.disabled),
    'inverse F2: input is live again once the stage has started');
  t.close();
}

(async () => {
  await mathEntryDrive();
  await mathTransitionDrive();
  await mathEntryContinuationDrive();
  await mathPatternPresentationDrive();
  await mathInverseStageDrive();
  console.log('solve-stage-math: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
