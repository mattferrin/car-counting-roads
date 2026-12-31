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
 *  - M1: showJourney's entry display board is a declared
 *    kind:'review' spec ('journey-review'), standing under
 *    its continuation, never a deal.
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
  /* M1: display boards exist only as declared review
   * sources — two in quest-planners.js (showJourney), one
   * in win-sequence.js (presentCommitted) — each naming
   * its spec source; none in either controller. */
  const displayCalls = (f) => countMatches(codeOnly(f), /\{\s*display: true/g);
  eq(displayCalls('quest-planners.js'), 2, 'scan: showJourney\u2019s two review boards are the planners\u2019');
  eq(displayCalls('win-sequence.js'), 1, 'scan: the win replay\u2019s review board is win-sequence\u2019s');
  eq(displayCalls('addition-quest.js') + displayCalls('cancellation-quest.js'), 0,
    'scan: no controller paints a display board directly');
  for (const src of ['journey-review', 'win-replay']) {
    ok(read('quest-planners.js').includes("stageSource: '" +
      (src === 'journey-review' ? src : '') + "'") ||
      read('win-sequence.js').includes("stageSource: '" + src + "'"),
      'scan: the ' + src + ' source is declared at its producer');
  }
  ok(codeOnly('quest-planners.js').includes("stageSource: 'required'") &&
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

/* M1: the journey-review entry — a reservation stands
 * with a last completed exercise: the entry board is a
 * kind:'review' spec of the COMPLETED exercise (its
 * problem key, no audio scope, no new deal), the
 * continuation stands over it, and the gate releases
 * at that commit. */
async function mathReviewDrive() {
  const session = QuestProgression.freshSession(false);
  session.wins = 1;
  session.lastCompleted = { id: 's-review:1', operation: 'addition', a: 47, b: 26 };
  session.journey = { sessionId: 's-review', nextId: 3, active: null,
    obligation: null, presentation: null,
    reservation: { operation: 'addition', a: 12, b: 5, kind: 'reserved',
      mode: null, range: { lower: 10, upper: 50 } },
    reservationOperation: null };
  const rt = bootMath((w) => seedQuest(w, { path: '/test/', quest: 'addition',
    range: { lower: 10, upper: 50 }, session }));
  await settleQuest(rt);
  const rdoc = rt.w.document;
  ok(!rdoc.body.classList.contains('quest-initializing'),
    'math review: the gate released at the review commit');
  const rspec = rt.w.AdditionQuestFlight.stageCurrent();
  eq(rspec.kind, 'review', 'math review: the entry board is a declared review spec, not a deal');
  eq(rspec.source, 'journey-review', 'math review: its source is showJourney\u2019s review');
  eq(rspec.audioScope, null, 'math review: the review claims no audio scope');
  eq(rspec.exerciseId, 'addition:47:26',
    'math review: the review keeps the completed exercise\u2019s problem key — it is not upgraded to a deal id');
  const rq = quantities(rt);
  eq(rq.eqA, '47', 'math review: the board under review is the completed exercise (47)');
  eq(rq.eqB, '26', 'math review: the board under review is the completed exercise (26)');
  eq(rdoc.getElementById('cheer').textContent, 'Your next mystery is ready.',
    'math review: the continuation stands over the review board');
  rt.close();
}

(async () => {
  await mathEntryDrive();
  await mathTransitionDrive();
  await mathReviewDrive();
  console.log('solve-stage-math: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
