'use strict';
/* ONE POST-WIN SCREEN — the landing half (2027-01-02).
 *
 * The merged post-win screen's other half: a plan handoff
 * whose leaving screen already carried the pattern pick
 * lands ONCE — the receiving page deals at once instead of
 * standing a second selection or a second confirmation.
 * Three landings are pinned here on the numbers pages, with
 * their plain-return controls beside them:
 *
 *   picked landing, nothing outstanding — the plan's next
 *     exercise deals at boot; no entry visit stands, and
 *     the plan's picked-exit mark is consumed.
 *   plain landing, nothing outstanding — the entry visit
 *     stands exactly as before (the session's one selection
 *     screen at start).
 *   picked forward, a committed problem standing (a
 *     reservation) — the committed problem deals at boot;
 *     no continuation banner asks for a second tap.
 *   plain return, the same committed problem — the
 *     continuation banner stands exactly as before, over
 *     the undealt board.
 *
 * The subjects' picked landings ride the same arrival
 * doors (solve-session's picked reading, consumed by each
 * page's own arrival door); the shapes landing is driven
 * end-to-end in solve-handoff.test.cjs. */
const assert = require('node:assert/strict');
const { bootQuest } = require('./test-helpers/base.cjs');
const { seedQuest } = require('./quest-test-harness.cjs');
const { freshSession } = require('./quest-progression.js');
const PV = require('./pattern-victories.js');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

const PLAN_KEY = 'solve-session:/test/';
function pickedPlan() {
  return JSON.stringify({
    v: 1, subjects: ['numbers', 'counting', 'words', 'shapes'], turn: 4,
    mathPage: 'addition-quest.html', theme: 'cars',
    wordMode: 'encoding', wordSnapshot: null, pendingWord: false,
    countMode: 'encoding', countSnapshot: null, pendingCount: false,
    shapesSnapshot: null, pendingShapes: false, pickedExit: true });
}
function plainPlan() {
  const plan = JSON.parse(pickedPlan());
  delete plan.pickedExit;
  return JSON.stringify(plan);
}
function sessionWith(journey) {
  const session = freshSession(false);
  session.pattern = PV.createState();
  session.dueIn = 99; session.sincePower = 99;
  if (journey) session.journey = journey;
  return session;
}
function bootLanding(plan, journey) {
  return bootQuest({
    page: 'addition-quest.html',
    url: 'https://example.org/test/addition-quest.html?theme=cars',
    matchMediaMatches: true,
    viewport: { width: 390, height: 844 },
    audio: 'canonical',
    setup(w) {
      Object.defineProperty(w.document, 'hidden', { value: false, configurable: true });
      w.__questProfile = 'default';
    },
    seed(w) {
      seedQuest(w, { path: '/test/', quest: 'addition',
        range: { lower: 0, upper: 100 }, session: sessionWith(journey) });
      if (plan) w.sessionStorage.setItem(PLAN_KEY, plan);
    },
    scripts: { mode: 'document', exclude: ['release-check.js'] },
  });
}
/* Let the boot finish whichever way it goes: a deal or a
 * standing surface, then a little more time so nothing is
 * mid-swing when the pins read the screen. */
async function settleBoot(t) {
  for (let i = 0; i < 80; i++) {
    await t.vt.advance(50); await flush();
    if (t.d.body.classList.contains('pattern-entry') ||
        t.d.body.dataset.phase === 'ready' ||
        !t.d.getElementById('celebrate-banner').hidden) break;
  }
  await t.vt.advance(300); await flush();
}
const RESERVATION = { operation: 'addition', a: 47, b: 26,
  range: { lower: 0, upper: 100 }, mode: null };
function journeyWithReservation() {
  return { sessionId: 'test-session', nextId: 3, active: null,
    presentation: null, obligation: null,
    reservation: Object.assign({}, RESERVATION),
    reservationOperation: null };
}

(async () => {
  /* Picked landing, nothing outstanding: deals at once. */
  {
    const t = bootLanding(pickedPlan(), null);
    await settleBoot(t);
    ok(!t.d.body.classList.contains('pattern-entry'),
      'picked landing: no entry visit stands on the receiving page');
    eq(t.d.body.dataset.phase, 'ready',
      'picked landing: the plan\u2019s exercise is dealt at boot');
    eq(JSON.parse(t.w.sessionStorage.getItem(PLAN_KEY)).pickedExit, false,
      'picked landing: the picked-exit mark is consumed by the landing');
    t.close();
  }
  /* Plain landing, nothing outstanding: the entry visit
   * stands, exactly as before. */
  {
    const t = bootLanding(plainPlan(), null);
    await settleBoot(t);
    ok(t.d.body.classList.contains('pattern-entry'),
      'plain landing: the entry visit stands at boot');
    ok(t.d.body.dataset.phase !== 'ready',
      'plain landing: no exercise is dealt while the visit stands');
    t.close();
  }
  /* Picked forward, a committed problem standing: the
   * committed problem deals at boot — no banner. */
  {
    const t = bootLanding(pickedPlan(), journeyWithReservation());
    await settleBoot(t);
    ok(t.d.getElementById('celebrate-banner').hidden,
      'picked forward: no continuation banner stands');
    ok(!t.d.body.classList.contains('pattern-entry'),
      'picked forward: no pattern view stands');
    eq(t.d.querySelector('#eq-a').textContent, '47',
      'picked forward: the committed problem deals at boot (47)');
    eq(t.d.querySelector('#eq-b').textContent, '26',
      'picked forward: the committed problem deals at boot (26)');
    t.close();
  }
  /* Plain return, the same committed problem: the banner
   * stands over the undealt board, exactly as before. */
  {
    const t = bootLanding(plainPlan(), journeyWithReservation());
    await settleBoot(t);
    ok(!t.d.getElementById('celebrate-banner').hidden,
      'plain return: the continuation banner stands');
    eq(t.d.getElementById('cheer').textContent, 'Your next mystery is ready.',
      'plain return: the banner carries its standing message');
    ok(t.d.body.dataset.phase !== 'ready',
      'plain return: the board stays undealt behind the banner');
    t.close();
  }
  console.log('post-win-landing: ' + checks + ' checks passed — ' +
    'picked landings deal at once (fresh draw and committed problem), ' +
    'plain landings keep the entry visit and the continuation banner');
})().catch((e) => { console.error(e); process.exit(1); });
