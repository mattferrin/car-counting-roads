'use strict';
/* The Solve Stage (solve-stage.js) — the ONE paint door
 * for the Solve subject pages (Count, Word, Shapes), built
 * 2026-12-30 from Matt's transition-flash direction: a
 * transition paints exactly two things — the exercise
 * being left (or its celebration tail), then the exercise
 * being entered, fully composed — and the fix is
 * structural, never a timing patch: one door, specs that
 * paint whole or not at all, and the paths that dealt or
 * painted outside the door deleted. Pins:
 *  - the Stage contract, as data: validation (a spec
 *    paints whole or not at all), deal → commit in one
 *    task, resume re-presenting the SAME spec without
 *    resolving (rotation counters move at deal time only),
 *    and the first commit as the only gate release;
 *  - the recorded opening (reading-rotation.js): a seed's
 *    opening deal is a ROTATION decision, consumed by
 *    next() with the deal's own bookkeeping, still dealt
 *    when it stands past the active trio (Shapes' state
 *    links seed AT their shape), and retired by restore()
 *    — a plan return's first exercise is the restored
 *    rotation's own pick, never a specimen;
 *  - the one-source scans, with negative controls: no
 *    firstPick side channel anywhere in the shipped
 *    sources, exactly one rotation.next() per page (in
 *    its Stage wiring, none in its controller), forcePlay
 *    contained in the rotation, and one gate releaser per
 *    page (the Stage, via the releaseGate dep — Word's
 *    placement view the one declared exception);
 *  - the page drives: Count's fresh deal and its
 *    plan-return repro (the specimen the old side channel
 *    would have dealt), Count's Continue transitions
 *    settling on exactly the dealt exercise, Shapes'
 *    ordinary + past-the-trio deals, Shapes' pattern-visit
 *    exit offering the unified handoff (M3), and Word's
 *    arrival — gate released at the arrival commit, the
 *    deal following as the same spec's second transition,
 *    the opening song sounded once under the dealt
 *    exercise's claim.
 * PR 2 (the math twins): addition-quest.js and
 * cancellation-quest.js adopt the Stage through the
 * shared quest-stage.js wiring — their boot deals and
 * Next-handler deals are spec producers, the Stage's
 * first commit is the pages' only gate release
 * (quest-boot.js's release is its releaseGate dep), and
 * the win replay's board is a declared kind:'review'
 * spec: no audio scope, no planner bookkeeping, never
 * confusable with a deal. (M1's journey entry board was
 * converted away 2026-12-30 under Matt's transition
 * ruling: a continuation entry now commits NO exercise —
 * the banner stands over the undealt board and its Next
 * deals the incoming exercise first; the conversion's
 * drives live in solve-stage-math.test.cjs.) The
 * invariants are extended to the math pages below:
 * (a) only the Stage writes exercise content (one-source
 * scans, negative controls); (b) a page entry's first
 * dealt exercise is the planner's pick; (c) the audio
 * scope belongs to the currently-dealt exercise's id
 * (review specs claim none); (d) transition atomicity —
 * the leaving exercise stands until the Stage commits
 * the entering spec. Run: NODE_PATH=<jsdom> node
 * solve-stage.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => {
  assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m); checks++;
};
const ok = (v, m) => { assert.ok(v, m); checks++; };
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const settle = (ms) => new Promise((r) => setTimeout(r, ms || 30));
async function until(fn, label) {
  for (let i = 0; i < 200; i++) { if (fn()) return; await settle(); }
  throw new Error('timed out waiting: ' + label);
}

require('./solve-stage.js');
const SolveStage = globalThis.SolveStage;
const Rotation = require('./reading-rotation.js');

/* ============ 1. the Stage contract, as data ============ */
{
  const calls = [];
  const stage = SolveStage.create({
    subject: 'counting',
    resolve: () => {
      calls.push('resolve');
      return { subject: 'counting', exerciseId: '7',
        kind: 'ordinary', mode: 'encoding', stage: 2, arrival: false };
    },
    paint: (spec) => calls.push('paint:' + spec.exerciseId),
    repaint: (spec) => calls.push('repaint:' + spec.exerciseId),
    releaseGate: () => calls.push('release')
  });
  eq(stage.current(), null, 'stage: nothing stands before the first deal');
  eq(stage.deal().exerciseId, '7', 'stage: deal returns the committed spec');
  deep(calls, ['resolve', 'paint:7', 'release'],
    'stage: resolve → paint → gate release, in one task, in that order');
  stage.deal();
  deep(calls, ['resolve', 'paint:7', 'release', 'resolve', 'paint:7'],
    'stage: the gate releases exactly once — the first commit is the only one');
  const before = calls.length;
  stage.resume();
  eq(calls.length, before + 1, 'stage: resume repaints once');
  eq(calls[calls.length - 1], 'repaint:7',
    'stage: resume re-presents the SAME spec and never resolves a new deal');
}
{
  /* Whole or not at all: a defective spec commits nothing. */
  const painted = [];
  const stage = SolveStage.create({
    subject: 'words',
    resolve: () => null,
    paint: (s) => painted.push(s),
    releaseGate: () => painted.push('release')
  });
  eq(stage.deal(), null, 'stage: no deal stood → no commit');
  eq(stage.commit({ subject: 'counting', exerciseId: 'x', kind: 'ordinary' }),
    null, 'stage: another subject\u2019s spec is refused');
  eq(stage.commit({ subject: 'words', kind: 'ordinary' }),
    null, 'stage: an ordinary spec with no exercise paints nothing');
  eq(stage.commit({ subject: 'words', exerciseId: 'cat' }),
    null, 'stage: a spec with no kind paints nothing');
  deep(painted, [], 'stage: refused specs paint nothing and release nothing');
  /* The arrival commit: Word's first spec, carrying the
   * recorded opening (or null behind a restored rotation). */
  const arrival = stage.commitArrival('cat');
  eq(arrival.kind, 'arrival', 'stage: the arrival commit is its own kind');
  eq(arrival.exerciseId, 'cat', 'stage: the arrival spec carries its opening');
  eq(painted.length, 2, 'stage: the arrival commit paints and releases');
  eq(stage.commitArrival(null).exerciseId, null,
    'stage: an arrival behind a restored rotation carries no specimen');
}
{
  /* The entry commit (2027-01-01): a page whose entry
   * visit precedes its deal (Count, Shapes) commits the
   * visit as its first spec — the commit paints through
   * the page's paint door and releases the gate exactly
   * once; without it a standing visit releases nothing
   * and the startup guard cycles forever. */
  const painted = [];
  let releases = 0;
  const stage = SolveStage.create({
    subject: 'counting',
    resolve: () => null,
    paint: (s) => painted.push(s),
    releaseGate: () => { releases++; }
  });
  const entry = stage.commitEntry();
  eq(entry.kind, 'entry', 'stage: the entry commit is its own kind');
  eq(entry.exerciseId, null, 'stage: the entry spec carries no exercise');
  eq(painted.length, 1, 'stage: the entry commit paints');
  eq(releases, 1, 'stage: the entry commit releases the gate');
  eq(stage.current(), entry, 'stage: the entry spec stands as current');
  eq(stage.released(), true, 'stage: the stage reports released');
}
{
  /* PR 2, the math contract: a refused paint commits
   * nothing (whole or not at all, at the door), and the
   * review and entry kinds commit as declared
   * non-deals. */
  const calls = [];
  let refuse = false;
  const stage = SolveStage.create({
    subject: 'numbers',
    paint: (spec) => { calls.push('paint:' + spec.kind); return refuse ? false : true; },
    releaseGate: () => calls.push('release')
  });
  const first = stage.commit({ subject: 'numbers', exerciseId: 'ex-1',
    kind: 'ordinary', mode: 'addition', source: 'required' });
  eq(first.exerciseId, 'ex-1', 'math stage: the first deal commits');
  refuse = true;
  eq(stage.commit({ subject: 'numbers', exerciseId: 'ex-2',
    kind: 'ordinary', mode: 'addition', source: 'random' }), null,
    'math stage: a paint that refuses (animating / unauthorized) commits nothing');
  eq(stage.current().exerciseId, 'ex-1',
    'math stage: the previous spec stands after a refused paint — no third state');
  refuse = false;
  const review = stage.commit({ subject: 'numbers', exerciseId: 'addition:47:26',
    kind: 'review', mode: 'addition', source: 'win-replay', audioScope: null });
  eq(review.kind, 'review', 'math stage: the review kind commits as its own kind');
  eq(review.audioScope, null, 'math stage: a review spec claims NO audio scope');
  const entry = stage.commit({ subject: 'numbers', exerciseId: null,
    kind: 'entry', mode: 'addition', source: 'pattern-entry', audioScope: null });
  eq(entry.kind, 'entry', 'math stage: an entry spec may carry no exercise');
  deep(calls, ['paint:ordinary', 'release', 'paint:ordinary', 'paint:review', 'paint:entry'],
    'math stage: the gate released exactly once, at the first commit');
}

/* ============ 2. the recorded opening ============ */
function freshRotation(ids) {
  const r = Rotation.create({ wordIds: ids, startStage: 1 });
  r.seed(ids);
  return r;
}
{
  const r = freshRotation(['cat', 'dog', 'sun', 'pig']);
  r.seedOpening('dog');
  eq(r.openingId, 'dog', 'opening: the seed records it on the rotation');
  const pick = r.next();
  deep(pick, { id: 'dog', via: 'forced' },
    'opening: next() deals the recorded opening, as a recorded decision');
  eq(r.lastPlayed, 'dog', 'opening: the deal\u2019s bookkeeping lands (lastPlayed)');
  eq(r.counters.dog, 0, 'opening: the dealt item\u2019s due counter discharges');
  eq(r.openingId, null, 'opening: consumed by the deal — it cannot deal twice');
  ok(r.next().via !== 'forced', 'opening: the next deal is an ordinary pick');
}
{
  /* Shapes' case: the link seeds AT a shape past the
   * active trio — introduced, not active. The deal is
   * the link's regardless; no bookkeeping invents itself. */
  const r = freshRotation(['circle', 'square', 'triangle', 'pentagon']);
  r.seedOpening('pentagon');
  deep(r.next(), { id: 'pentagon', via: 'forced' },
    'opening: a target past the trio is still the deal');
  eq(r.counters.circle, 2,
    'opening: a past-the-trio deal moves no active counter');
}
{
  /* The specimen defect, at the mechanism: a snapshot
   * restore retires the recorded opening, so a plan
   * return's first deal is the restored rotation's own
   * pick — here the rescue that stands due. */
  const r = freshRotation(['cat', 'dog', 'sun', 'pig']);
  r.seedOpening('dog');
  r.restore({
    active: [{ id: 'cat', stage: 2, streak: 1, encounters: 4, firstTaps: 2, read: false, tenure: 0 },
      { id: 'dog', stage: 1, streak: 0, encounters: 3, firstTaps: 1, read: false, tenure: 0 },
      { id: 'sun', stage: 3, streak: 2, encounters: 6, firstTaps: 4, read: false, tenure: 0 }],
    counters: { cat: 3, dog: 1, sun: 2 }, retired: [], resting: [],
    parked: [], lastPlayed: 'dog', debutId: null, log: [] });
  eq(r.openingId, null, 'opening: restore retires it');
  deep(r.next(), { id: 'cat', via: 'rescue' },
    'opening: after restore the first deal is the rotation\u2019s own rescue, not the specimen');
  const snap = freshRotation(['cat', 'dog', 'sun']).snapshot();
  ok(!('openingId' in snap) && !('opening' in snap),
    'opening: a snapshot never carries one');
}

/* ============ 3. the one-source scans ============ */
const shippedJs = fs.readdirSync(__dirname)
  .filter((f) => f.endsWith('.js') && !f.endsWith('.test.cjs'));
const FIRSTPICK_RE = /\.firstPick\b|firstPick\s*[:=]/;
function countMatches(src, re) { return (src.match(re) || []).length; }
{
  for (const f of shippedJs) {
    ok(!FIRSTPICK_RE.test(read(f)),
      'scan: no firstPick side channel in ' + f);
  }
  ok(FIRSTPICK_RE.test("out.firstPick = { id: 'cat', via: 'forced' };"),
    'scan (negative control): the side channel\u2019s own shape is caught');
  const grouping = read('quest-grouping.js');
  ok(!FIRSTPICK_RE.test(grouping),
    'scan: quest-grouping\u2019s unrelated firstPicked is not the channel');
}
{
  /* One deal per page, in its Stage wiring; none in its
   * controller; forcePlay contained in the rotation and its
   * Stage wirings. Comments are stripped first (the
   * controllers' prose names the door; the scan counts
   * code) — none of these six files carries a comment
   * marker inside a string. */
  const codeOnly = (f) => read(f).replace(/\/\*[\s\S]*?\*\//g, '');
  const dealFiles = { 'count-quest.js': 'count-next.js',
    'word-quest.js': 'word-stage.js', 'shape-quest.js': 'shape-stage.js' };
  for (const [controller, wiring] of Object.entries(dealFiles)) {
    eq(countMatches(codeOnly(wiring), /rotation\.next\(\)/g), 1,
      'scan: exactly one rotation.next() in ' + wiring);
    eq(countMatches(codeOnly(controller), /rotation\.next\(\)/g), 0,
      'scan: no deal call in ' + controller + ' — it asks the Stage');
    ok(countMatches(codeOnly(wiring) + '\nvar pick = rotation.next();',
      /rotation\.next\(\)/g) === 2,
      'scan (negative control): a second deal call would be caught');
  }
  deep(shippedJs.filter((f) => read(f).includes('forcePlay(')),
    ['count-next.js', 'reading-rotation.js', 'shape-stage.js', 'word-stage.js'],
    'scan: forcePlay lives only inside the rotation that owns it ' +
    'and its three Stage wirings — the rotation\u2019s dealing partners, ' +
    'which discharge the planner\u2019s shown/interest pick through it ' +
    '(the one bookkeeping); any further caller fails this pin');
}
{
  /* One gate releaser per page: the Stage — and ONE
   * definition of the release itself, SolveStage's own
   * static (solve-stage.js), which every page's Stage
   * wiring hands to its Stage as the dep. Word's
   * placement view (it paints no exercise) is the
   * declared second caller. (The definition moved from
   * the three controllers into solve-stage.js with the
   * truthful-sound build's size-cap remediation, which
   * also moved the pages' sound-detector wiring into
   * the Stage satellites; the invariant this block has
   * always pinned — one releaser, no stray calls — is
   * unchanged and now holds of one definition tree-wide.) */
  const CALL_RE = /(^|[^\w.])releaseGate\(\)/g;
  const releaseCalls = (f) => countMatches(read(f), CALL_RE) -
    countMatches(read(f), /function releaseGate\(\)/g);
  eq(releaseCalls('count-quest.js'), 0,
    'scan: Count\u2019s controller never calls its gate release');
  eq(releaseCalls('shape-quest.js'), 0,
    'scan: Shapes\u2019 controller never calls its gate release');
  eq(releaseCalls('word-quest.js'), 0,
    'scan: Word\u2019s controller makes no bare release call either');
  eq(countMatches(read('word-quest.js'), /SolveStage\.releaseGate\(\)/g), 1,
    'scan: Word\u2019s one direct call is the placement view\u2019s (declared)');
  ok(CALL_RE.test(read('count-quest.js') + '\nreleaseGate();'),
    'scan (negative control): a boot-time release call would be caught');
  eq(countMatches(read('solve-stage.js'), /function releaseGate\(\)/g), 1,
    'scan: the release is defined exactly once, in solve-stage.js');
  for (const f of ['count-next.js', 'word-stage.js', 'shape-stage.js']) {
    ok(read(f).includes('releaseGate: window.SolveStage.releaseGate'),
      'scan: ' + f + ' hands the shared release to its Stage as the dep');
  }
  /* The pages load the door before their controllers. */
  for (const [page, satellite] of [['count-quest.html', null],
      ['word-quest.html', 'word-stage.js'],
      ['shape-quest.html', 'shape-stage.js']]) {
    const html = read(page);
    const tagAt = (name) => html.indexOf('src="' + name + '"');
    ok(tagAt('solve-stage.js') >= 0 &&
      tagAt('solve-stage.js') < tagAt(page.replace('.html', '.js')),
      'scan: ' + page + ' loads solve-stage.js before its controller');
    if (satellite) {
      ok(tagAt(satellite) >= 0 &&
        tagAt(satellite) < tagAt(page.replace('.html', '.js')),
        'scan: ' + page + ' loads ' + satellite + ' before its controller');
    }
  }
}

/* ============ 4. Count drives ============ */
const countHtml = read('count-quest.html');
const countScripts = ['profiles.js', 'word-quest-settings.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js', 'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'counting-session.js', 'counting-decode.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'count-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'counting-cars.js', 'counting-alpha.js', 'solve-submit-ledger.js', 'count-entry-display.js', 'count-pad.js',
  'count-arrival.js', 'count-seed.js', 'count-next.js', 'solve-session.js',
  'solve-stage.js', 'count-quest.js'].map(read);
function bootCount(url, plan) {
  const dom = new JSDOM(countHtml, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  dom.window.Math.random = () => 0;
  if (plan) {
    dom.window.sessionStorage.setItem('solve-session:/test/',
      JSON.stringify(plan));
  }
  for (const src of countScripts) dom.window.eval(src);
  return dom;
}
function answerCount(doc, digits) {
  for (const d of String(digits)) {
    doc.querySelector('#digit-pad [data-digit="' + d + '"]').click();
  }
  doc.querySelector('#digit-pad [data-action="ok"]').click();
}
async function countDrives() {
  /* Fresh: the recorded opening deals through the door,
   * the gate is released by the commit, and Continue
   * transitions settle on exactly the dealt exercise. */
  const dom = bootCount('https://mathachoo.com/test/count-quest.html' +
    '#v=1&kind=counting&scenario=fresh');
  const doc = dom.window.document;
  const rot = () => dom.window.CountingQuest.rotationText();
  ok(!doc.body.classList.contains('quest-initializing'),
    'count: the gate is released — by the first commit, not a boot call');
  ok(rot().includes('last played: 1'),
    'count: the first deal is the seed\u2019s recorded opening (1), dealt by next()');
  eq(doc.querySelectorAll('#quantity-zone .cq-car').length, 1,
    'count: the surface shows exactly the dealt exercise (one car for 1)');
  answerCount(doc, '1');
  ok(dom.window.CountingQuest.statText().includes('Encounters completed: 1'),
    'count: the dealt exercise completes');
  doc.getElementById('new-mystery').click();
  ok(doc.body.classList.contains('pattern-entry'),
    'count: Next presents the pattern step the win planned');
  doc.getElementById('new-mystery').click();
  eq(doc.getElementById('encounter').hidden, false,
    'count: leaving the visit deals the next exercise');
  ok(rot().includes('last played: 2'),
    'count: the transition\u2019s deal is the rotation\u2019s rescue (2)');
  eq(doc.querySelectorAll('#quantity-zone .cq-car').length, 2,
    'count: the settled surface is exactly that exercise — no third exercise painted');
  dom.window.close();

  /* The plan return (the M2 repro): the restored
   * rotation's own pick deals — not the specimen the old
   * factory side channel would have forced (the ordinary
   * seed's opening, 1). */
  const entry = (id) => ({ id, stage: 1, streak: 0, encounters: 0,
    firstTaps: 0, read: false, tenure: 0 });
  const planDom = bootCount('https://mathachoo.com/test/count-quest.html', {
    v: 1, subjects: ['counting', 'words'], turn: 0,
    mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', wordSnapshot: null, pendingWord: false,
    countMode: 'encoding', pendingCount: true,
    countSnapshot: { active: [entry('5'), entry('6'), entry('7')],
      counters: { 5: 3, 6: 0, 7: 0 }, retired: [], resting: [],
      parked: [], lastPlayed: '6', debutId: null, log: [] },
    shapesSnapshot: null, pendingShapes: false });
  const pdoc = planDom.window.document;
  /* Arrival Phases (2026-12-31): a plan arrival stands the
   * entry pattern visit first; the restored pick deals at
   * its exit. */
  ok(pdoc.body.classList.contains('pattern-entry'),
    'count plan return: the entry visit stands on the plan arrival');
  pdoc.getElementById('new-mystery').click();
  ok(planDom.window.CountingQuest.rotationText().includes('last played: 5'),
    'count plan return: the restored rotation\u2019s rescue (5) deals first');
  eq(pdoc.querySelectorAll('#quantity-zone .cq-car').length, 5,
    'count plan return: the surface is the restored pick — five cars, not the specimen\u2019s one');
  ok(!pdoc.body.classList.contains('quest-initializing'),
    'count plan return: the gate released at the commit');
  planDom.window.close();
}

/* The sampled-instant pin for a subject-page Next (the
 * math suite's §3 pattern, brought to Count): drive the
 * fresh exercise out through its pattern visit to the
 * next deal, sampling the surface at every instant —
 * the quantity zone may only ever hold the leaving
 * exercise (1) or the entering one (2); a third exercise
 * painted at any sampled instant fails, however briefly
 * it stood. */
async function countSampledTransitionDrive() {
  const dom = bootCount('https://mathachoo.com/test/count-quest.html' +
    '#v=1&kind=counting&scenario=fresh');
  const doc = dom.window.document;
  const cars = () => doc.querySelectorAll('#quantity-zone .cq-car').length;
  answerCount(doc, '1');
  const seen = new Set();
  for (let i = 0; i < 400; i++) {
    seen.add(cars());
    if (!doc.getElementById('encounter').hidden && cars() === 2) break;
    const nm = doc.getElementById('new-mystery');
    if (nm && !nm.hidden && !nm.disabled) nm.click();
    await settle(10);
  }
  ok(seen.has(1) && seen.has(2),
    'count sampled: the transition was observed from the leaving exercise to the entering one');
  deep([...seen].sort(), [1, 2],
    'count sampled: at every sampled instant the surface held the leaving or the entering ' +
    'exercise — no third exercise, not for a frame');
  eq(cars(), 2, 'count sampled: the settled surface is exactly the entering exercise');
  dom.window.close();
}

/* ============ 5. Shapes drives ============ */
const shapeHtml = read('shape-quest.html');
const shapeScripts = ['profiles.js', 'word-quest-settings.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js', 'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js', 'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'shapes-bank.js', 'shapes-session.js', 'narration-hold.js', 'shapes-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js', 'celebration-fallback.js', 'quest-celebration.js',
  'quest-range.js', 'addition-engine.js', 'cancellation-engine.js', 'quest-progression.js',
  'power-of-ten.js', 'quest-pattern-entry.js', 'solve-pattern-host.js', 'shape-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'solve-session.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js', 'solve-submit-ledger.js', 'reading-submit.js',
  'solve-stage.js', 'shape-stage.js', 'shape-quest.js'].map(read);
function bootShape(url, plan) {
  const dom = new JSDOM(shapeHtml, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  if (plan) {
    dom.window.sessionStorage.setItem('solve-session:/test/',
      JSON.stringify(plan));
  }
  for (const src of shapeScripts) dom.window.eval(src);
  return dom;
}
async function shapeDrives() {
  const dom = bootShape('https://mathachoo.com/test/shape-quest.html');
  const doc = dom.window.document;
  await settle();
  /* Arrival Phases (2026-12-31): the ordinary entry stands its
   * pattern visit first; the first commit is the deal at its exit. */
  ok(doc.body.classList.contains('pattern-entry'),
    'shapes: the entry visit stands on an ordinary entry');
  doc.getElementById('new-mystery').click();
  await settle();
  ok(!doc.body.classList.contains('quest-initializing'),
    'shapes: the gate is released at the first commit');
  eq(doc.getElementById('eq-prompt').textContent, 'Tap circle',
    'shapes: the ordinary session\u2019s recorded opening (Circle) deals');
  dom.window.close();

  /* A link seeds AT a shape past the active trio: the
   * recorded opening still deals, through the door. */
  const link = bootShape('https://mathachoo.com/test/shape-quest.html' +
    '#v=1&kind=shapes&shape=pentagon&dir=find-name');
  const ldoc = link.window.document;
  await settle();
  eq(ldoc.querySelector('#display-art svg').getAttribute('aria-label'),
    'Pentagon', 'shapes: the past-the-trio opening (Pentagon) is the deal');
  eq(ldoc.querySelectorAll('#display-art .sq-seg').length, 5,
    'shapes: the dealt pentagon paints whole — five traceable sides');
  link.window.close();

  /* M3: leaving the pattern visit offers the unified
   * handoff BEFORE dealing — with the plan's next turn
   * belonging to Counting, the visit exit forwards, and
   * no new shape is dealt on this page. */
  const planDom = bootShape('https://mathachoo.com/test/shape-quest.html', {
    v: 1, subjects: ['shapes', 'counting'], turn: 0, mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', wordSnapshot: null, pendingWord: false,
    countMode: 'encoding', countSnapshot: null, pendingCount: false, shapesSnapshot: null, pendingShapes: true });
  const pdoc = planDom.window.document;
  await settle();
  /* Arrival Phases: the plan arrival stands the entry visit first. */
  pdoc.getElementById('new-mystery').click();
  await settle();
  const target = [...pdoc.querySelectorAll('.sq-choice')].find((b) => b.dataset.shapeId === 'circle');
  target.click();
  await settle();
  pdoc.getElementById('sq-submit').click();
  await until(() => !pdoc.getElementById('celebrate-banner').hidden,
    'shapes M3: the party presents');
  for (let i = 0; i < 3 && !planDom.window.__solveForward; i++) {
    pdoc.getElementById('new-mystery').click();
    await settle();
  }
  ok(String(planDom.window.__solveForward || '').includes('count-quest.html'),
    'shapes M3: the pattern-visit exit hands off to the counting turn');
  ok(planDom.window.ShapeQuest.statText().includes('Encounters completed: 1'),
    'shapes M3: no second shape was dealt on the way out');
  eq(pdoc.getElementById('eq-prompt').textContent, 'Tap circle',
    'shapes M3: the surface still stands on the completed exercise');
  planDom.window.close();
}

/* ============ 6. Word's arrival drive ============ */
const { bootFraming, until: untilF, clipsOf } =
  require('./test-helpers/word-quest-framing-harness.cjs');
const SONG_OPEN = 'audio/lets-find-out-why-a-major.mp3';
async function wordDrive() {
  const { dom, doc, sounded } = bootFraming(
    'https://mathachoo.com/test/word-quest.html', 'running');
  /* Arrival Phases: a direct entry deals at once in
   * quiet — the arrival commit IS the deal (no Start, no
   * song; the song lives only on a pattern visit, and
   * this harness boots no visit). The gate is released
   * with the encounter already dealt. */
  ok(!doc.body.classList.contains('quest-initializing'),
    'word: the gate released at the ARRIVAL commit');
  eq(doc.getElementById('encounter').hidden, false,
    'word: at the arrival commit the encounter is already dealt');
  await untilF(() => clipsOf(sounded).length >= 4, 'the chant follows the deal');
  ok(dom.window.ReadingQuest.rotationText().includes('last played: cat'),
    'word: the deal is the recorded opening (cat), dealt by next()');
  eq(sounded.filter((u) => u === SONG_OPEN).length, 0,
    'word: no opening song sounds at a direct entry');
  dom.window.close();
}

(async () => {
  await countDrives();
  await countSampledTransitionDrive();
  await shapeDrives();
  await wordDrive();
  console.log('solve-stage: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
