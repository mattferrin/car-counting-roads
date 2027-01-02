'use strict';
/* The unified handoff's mathPage contract — and the Shapes
 * pattern-visit exit that broke it (live on /test/, build
 * 6411295, real-browser acceptance drive, 2026-12-30).
 *
 * THE DEFECT: leaving a pattern visit on the Shapes page
 * did not hand off. The exit ran the shared advanceFrom —
 * but Shapes' door named its OWN page in the info's `page`
 * field, and advanceFrom stored that as the plan's
 * mathPage, the page every NUMBERS turn navigates to. With
 * the plan's next turn belonging to numbers, the "handoff"
 * navigated straight back to shape-quest.html. No arrival
 * mark stood for a numbers turn, so the page booted its
 * ordinary session, whose recorded opening is always
 * Circle — the exercise the child had just completed,
 * dealt again as a fresh, answerable exercise, its win
 * countable a second time. Twice in one drive; the session
 * stalled in Shapes, looping on the completed Circle.
 * (PR #342's M3 pin covered a handoff to Counting — an
 * ARRIVALS subject, whose target never reads mathPage —
 * so the door looked unified while the numbers case was
 * broken.)
 *
 * THE FIX, at the shared source: the `page` field is the
 * numbers caller's alone. Shapes' door no longer sends it
 * (Word's and Count's never did), and advanceFrom itself
 * refuses the write from any other subject, so no future
 * caller can retarget a numbers turn to its own page.
 *
 * Pins:
 *  - the one-source scan: every advanceFrom call site —
 *    only the two math controllers name a `page`, and it
 *    is their own math page; with a negative control;
 *  - the door contract, called directly: a shapes advance
 *    carrying its own page still forwards to the plan's
 *    mathPage and leaves it untouched; a numbers advance
 *    carrying a math page still writes it (the legitimate
 *    write survives);
 *  - the drive's exact sequence, end to end: plan arrival
 *    at Shapes (turn 3 of four subjects) → Circle
 *    completed → pattern visit → pick → exit. The exit
 *    forwards to the addition page; the shared session
 *    (victory ledger + pattern state, the standing stash
 *    included) is byte-identical across the exit — no
 *    victory dropped, none doubled — and no new shape is
 *    dealt on the way out;
 *  - the plan return: a later shapes arrival over the
 *    stored snapshot deals the restored rotation's own
 *    pick, with Circle's completion still on its record —
 *    the settled exercise is never resurrected as fresh.
 * Run: NODE_PATH=<jsdom> node solve-handoff.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const settle = (ms) => new Promise((r) => setTimeout(r, ms || 30));
async function until(fn, label) {
  for (let i = 0; i < 200; i++) { if (fn()) return; await settle(); }
  throw new Error('timed out waiting: ' + label);
}

/* ============ 1. the one-source scan ============ */
function advanceInfo(src) {
  const m = /advanceFrom\('[a-z]+',\s*\{([\s\S]*?)\}\)/.exec(src);
  return m ? m[1] : null;
}
{
  for (const f of ['shape-stage.js', 'word-stage.js', 'count-next.js']) {
    const info = advanceInfo(read(f));
    ok(info !== null, 'scan: ' + f + ' calls advanceFrom with an info object');
    ok(!/\bpage\s*:/.test(info),
      'scan: ' + f + ' names NO page — the field is the math pages\u2019 alone');
  }
  for (const f of ['addition-quest.js', 'cancellation-quest.js']) {
    const info = advanceInfo(read(f));
    ok(info !== null && info.includes("page: '" +
      f.replace(/\.js$/, '.html') + "'"),
      'scan: ' + f + ' names its own math page (the one legitimate write)');
  }
  const doctored = "advanceFrom('shapes', {\n page: 'shape-quest.html',\n" +
    ' theme: t, snapshot: s }));';
  ok(/\bpage\s*:/.test(advanceInfo(doctored)),
    'scan (negative control): a subject door naming its own page is caught');
  ok(/subject === 'numbers' && info\.page/.test(read('solve-session.js')),
    'scan: the shared door itself guards the mathPage write to numbers');
}

/* ============ the Shapes page harness ============ */
const shapeHtml = read('shape-quest.html');
const shapeScripts = ['profiles.js', 'word-quest-settings.js',
  'counting-numbers.js', 'counting-bank.js', 'reading-rotation.js',
  'shapes-bank.js', 'shapes-session.js', 'narration-hold.js', 'shapes-voices.js',
  'pattern-victories.js', 'pattern-units.js', 'pattern-state.js', 'pattern-play.js',
  'little-treasures-registry.js', 'little-treasures-controls.js', 'little-treasures-quest.js',
  'quest-songs.js', 'quest-audio.js',
  'theme-bundle-cars.js', 'theme-bundle-mermaids.js',
  'theme-bundle-shared.js', 'theme-runtime.js', 'theme-vocab.js',
  'celebration-fallback.js',
  'quest-celebration.js', 'quest-range.js', 'addition-engine.js',
  'cancellation-engine.js', 'quest-progression.js', 'power-of-ten.js',
  'quest-pattern-entry.js', 'solve-pattern-host.js', 'shape-quest-pattern.js',
  'word-quest-celebration.js', 'solve-sound.js', 'solve-party.js', 'solve-framing.js',
  'solve-session.js', 'narration-hold.js', 'counting-transport.js', 'counting-voices.js', 'solve-submit-ledger.js', 'reading-submit.js',
  'solve-stage.js', 'shape-stage.js', 'shape-quest.js',
  /* The page's seasonal stack, in its page order (2026-12-31):
   * the pattern palette's atomic-reveal gate settles on the
   * loader's marker, so a boot without the loader would leave
   * the palette waiting on a season that can never settle. */
  'seasonal-calendar.js', 'holiday-engine.js', 'holiday-effects.js'].map(read);
function bootShape(url, seedStorage) {
  const dom = new JSDOM(shapeHtml, { url, runScripts: 'dangerously',
    pretendToBeVisual: true });
  dom.window.scrollTo = () => {};
  let seed = 987654321;
  dom.window.Math.random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  if (seedStorage) {
    for (const k of Object.keys(seedStorage)) {
      dom.window.sessionStorage.setItem(k, seedStorage[k]);
    }
  }
  for (const src of shapeScripts) dom.window.eval(src);
  return dom;
}
const PLAN_KEY = 'solve-session:/test/';
function sessionKey(dom) {
  const w = dom.window;
  return 'counting-worlds:' +
    w.QuestProfiles.storageKeyFor(w.location.pathname) + ':default';
}
function sessionState(dom) {
  const raw = dom.window.sessionStorage.getItem(sessionKey(dom));
  return raw ? JSON.parse(raw) : null;
}
function ledgerTotal(dom) {
  return dom.window.PatternVictories.totals(sessionState(dom).pattern).total;
}
function dumpStorage(dom) {
  const out = {};
  const ss = dom.window.sessionStorage;
  for (let i = 0; i < ss.length; i++) {
    const k = ss.key(i);
    out[k] = ss.getItem(k);
  }
  return out;
}
function planOf(subjects, turn, extra) {
  return Object.assign({
    v: 1, subjects: subjects, turn: turn,
    mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', wordSnapshot: null, pendingWord: false,
    countMode: 'encoding', countSnapshot: null, pendingCount: false,
    shapesSnapshot: null, pendingShapes: false }, extra || {});
}

/* ============ 2. the door contract, called directly ============ */
async function doorContract() {
  const dom = bootShape('https://mathachoo.com/test/shape-quest.html');
  const w = dom.window;
  await settle();
  /* A shapes advance whose info (wrongly, as the old door
   * sent) names the shapes page: the forward still goes
   * to the plan's mathPage, and the plan keeps it. */
  w.sessionStorage.setItem(PLAN_KEY, JSON.stringify(
    planOf(['numbers', 'counting', 'words', 'shapes'], 3)));
  eq(w.SolveSession.advanceFrom('shapes',
    { page: 'shape-quest.html', theme: 'cars', snapshot: null }), true,
    'door: the shapes advance forwards');
  eq(w.__solveForward, 'addition-quest.html',
    'door: the forward target is the plan\u2019s math page, not the caller\u2019s');
  eq(JSON.parse(w.sessionStorage.getItem(PLAN_KEY)).mathPage,
    'addition-quest.html',
    'door: a subject caller cannot write the plan\u2019s mathPage');
  /* The legitimate write survives: a numbers advance
   * naming the OTHER math page retargets later numbers
   * turns to it. */
  w.sessionStorage.setItem(PLAN_KEY, JSON.stringify(
    planOf(['numbers', 'counting', 'words', 'shapes'], 0)));
  w.__solveForward = undefined;
  eq(w.SolveSession.advanceFrom('numbers',
    { page: 'cancellation-quest.html', theme: 'cars' }), true,
    'door: the numbers advance forwards');
  eq(w.__solveForward, 'count-quest.html',
    'door: the numbers advance hands off to the counting turn');
  eq(JSON.parse(w.sessionStorage.getItem(PLAN_KEY)).mathPage,
    'cancellation-quest.html',
    'door: a numbers caller still writes the mathPage (its own field)');
  dom.window.close();
}

/* ============ 3. the drive's exact sequence ============ */
/* Complete the dealt Circle, then take the pattern visit
 * the win planned and pick its expected continuation. */
async function winCircleAndPick(dom, doc) {
  const target = [...doc.querySelectorAll('.sq-choice')]
    .find((b) => b.dataset.shapeId === 'circle');
  target.click();
  await settle();
  doc.getElementById('sq-submit').click();
  await until(() => !doc.getElementById('celebrate-banner').hidden,
    'drive: the party presents');
  eq(ledgerTotal(dom), 1, 'drive: the Circle win counts once');
  doc.getElementById('new-mystery').click();
  await settle();
  ok(doc.body.classList.contains('pattern-entry'),
    'drive: the pattern visit follows the win');
  const expected = dom.window.PatternPlay
    .analyze(sessionState(dom).patternPlay).expectedNext;
  const pickBtn = [...doc.querySelectorAll('.pattern-play-choice')]
    .find((b) => b.dataset.icon === expected);
  ok(!!pickBtn, 'drive: the palette offers the continuation');
  pickBtn.click();
  await settle();
  eq(sessionState(dom).patternPlay.stash, expected,
    'drive: the pick stands as the stash');
  eq(ledgerTotal(dom), 1, 'drive: a pick alone never counts');
  return expected;
}
async function exitDrive() {
  const plan = planOf(['numbers', 'counting', 'words', 'shapes'], 3,
    { pendingShapes: true });
  const dom = bootShape('https://mathachoo.com/test/shape-quest.html',
    { [PLAN_KEY]: JSON.stringify(plan) });
  const doc = dom.window.document;
  await settle();
  /* Arrival Phases (2026-12-31): a plan arrival stands the
   * entry pattern visit first (G2); Circle deals at its exit. */
  ok(doc.body.classList.contains('pattern-entry'),
    'drive: the plan arrival stands the entry visit');
  doc.getElementById('new-mystery').click();
  await settle();
  eq(doc.getElementById('eq-prompt').textContent, 'Tap circle',
    'drive: the plan arrival deals Circle at the visit exit');
  const expected = await winCircleAndPick(dom, doc);

  /* The exit: the shared session must be untouched by it,
   * and the forward must be the plan's numbers turn. */
  const sessionBefore = dom.window.sessionStorage.getItem(sessionKey(dom));
  doc.getElementById('new-mystery').click();
  await settle();
  eq(dom.window.__solveForward, 'addition-quest.html',
    'exit: the pattern-visit exit hands off to the numbers turn\u2019s page');
  const after = JSON.parse(dom.window.sessionStorage.getItem(PLAN_KEY));
  eq(after.mathPage, 'addition-quest.html',
    'exit: the plan\u2019s mathPage is still the math page');
  eq(after.turn, 4, 'exit: the plan advanced exactly one turn');
  eq(after.shapesSnapshot.active
    .find((e) => e.id === 'circle').encounters, 1,
    'exit: the stored snapshot carries Circle\u2019s completion');
  eq(dom.window.sessionStorage.getItem(sessionKey(dom)), sessionBefore,
    'exit: the shared session is byte-identical across the exit — ' +
    'no victory dropped, none doubled');
  eq(ledgerTotal(dom), 1, 'exit: the ledger still counts the win once');
  eq(sessionState(dom).patternPlay.stash, expected,
    'exit: the standing stash survives for its landing');
  ok(dom.window.ShapeQuest.statText().includes('Encounters completed: 1'),
    'exit: no second shape was dealt on the way out');
  eq(doc.getElementById('eq-prompt').textContent, 'Tap circle',
    'exit: the surface still stands on the completed exercise');
  const stored = dumpStorage(dom);
  dom.window.close();
  return { plan: after, stored: stored };
}

/* ============ 4. the plan return ============ */
async function returnDrive(exit) {
  /* A later shapes turn (turn 7 ≡ shapes in the four-
   * subject cycle) arrives over the stored snapshot and
   * the shared session the exit left untouched. */
  const snapshot = exit.plan.shapesSnapshot;
  const plan = planOf(['numbers', 'counting', 'words', 'shapes'], 7,
    { pendingShapes: true, shapesSnapshot: snapshot });
  const seed = Object.assign({}, exit.stored,
    { [PLAN_KEY]: JSON.stringify(plan) });
  const dom = bootShape('https://mathachoo.com/test/shape-quest.html', seed);
  const doc = dom.window.document;
  await settle();
  /* Arrival Phases (2026-12-31): the plan return stands the
   * entry visit first; the restored rotation deals at its exit. */
  ok(doc.body.classList.contains('pattern-entry'),
    'return: the entry visit stands on the plan return');
  doc.getElementById('new-mystery').click();
  await settle();
  /* The restored rotation's candidates are Square and
   * Triangle (Circle stands as lastPlayed and is excluded
   * from the draw); which of the two deals is the
   * rotation's own random draw. The invariant is that the
   * deal is one of them — never the settled Circle
   * resurrected — and that the deal's bookkeeping landed:
   * the dealt entry's counter reset to 0. */
  const dealt = doc.getElementById('sq-prompt-name').textContent
    .toLowerCase();
  ok(dealt === 'square' || dealt === 'triangle',
    'return: the first deal is a restored-rotation candidate (' +
    dealt + '), not the settled Circle');
  const lines = dom.window.ShapeQuest.rotationText().split('\n');
  const dealtLine = lines.find((l) => l.startsWith(dealt));
  ok(/counter 0\b/.test(dealtLine),
    'return: the deal\u2019s bookkeeping landed on the restored rotation');
  const circleLine = lines.find((l) => l.startsWith('circle'));
  ok(/encounters 1\b/.test(circleLine),
    'return: Circle\u2019s completion is still on its record — ' +
    'the settled exercise was not resurrected as fresh');
  eq(ledgerTotal(dom), 1,
    'return: the ledger still counts the one win — nothing re-counted');
  dom.window.close();
}

/* ============ 5. the picked landing ============ */
/* One post-win screen (2027-01-02): a plan arrival whose
 * leaving screen already carried the pattern pick deals at
 * once — no entry visit stands on the receiving page. The
 * plain arrivals above (the drive's first landing, the plan
 * return) keep their entry visits exactly as before; this
 * landing differs only by the plan's picked-exit mark. */
async function pickedLandingDrive() {
  const plan = planOf(['numbers', 'counting', 'words', 'shapes'], 3,
    { pendingShapes: true, pickedExit: true });
  const dom = bootShape('https://mathachoo.com/test/shape-quest.html',
    { [PLAN_KEY]: JSON.stringify(plan) });
  const doc = dom.window.document;
  await settle();
  ok(!doc.body.classList.contains('pattern-entry'),
    'picked landing: no entry visit stands on the receiving page');
  ok(doc.getElementById('eq-prompt').textContent.startsWith('Tap '),
    'picked landing: the shapes exercise deals at boot (' +
    doc.getElementById('eq-prompt').textContent + ')');
  eq(JSON.parse(dom.window.sessionStorage.getItem(PLAN_KEY)).pickedExit,
    false, 'picked landing: the picked-exit mark is consumed');
  dom.window.close();
}

(async () => {
  await doorContract();
  const exit = await exitDrive();
  await returnDrive(exit);
  await pickedLandingDrive();
  console.log('solve-handoff: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
