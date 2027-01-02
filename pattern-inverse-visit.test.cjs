'use strict';
/* The pattern visit follows the win that SCHEDULES an inverse
 * pair, exactly as it follows the win that makes a Power lesson
 * due (uniformity audit, 2026-12-25). The audit found the
 * inverse win was the last exercise-type exception in the
 * pattern process, and it was excluded twice over:
 *
 *  1. presentWin's visit gate dropped any win that left an
 *     inverse stage active, so the scheduling win — whose
 *     pair's first stage is a fresh exercise, not a pair
 *     interior — never planned a visit. Only the pair's
 *     interior (stage 2, the mirror that follows stage 1
 *     immediately) is a genuine exclusion, the same shape as
 *     the transfer obligation inside a Power pair.
 *  2. renderBannerOffer's paired-continuation branch called
 *     hideChoiceFork unconditionally, which clears the planned
 *     choices and review phase — silently cancelling a visit
 *     the win had just planned. The banner render now hides
 *     the fork buttons without clearing a planned visit.
 *
 * Pins (one boot, the real addition-quest stack, virtual time
 * at production durations, canonical recorded audio):
 *  A. win 6 schedules the pair (stage 1 committed, inverse:1)
 *     and the standing stash lands on it — landing is uniform.
 *  B. the pattern visit follows: review Next appears, the
 *     visit opens, a pick stashes, and the visit's Next
 *     presents stage 1 itself.
 *  C. stage 1's win lands the visit's stash, and NO visit is
 *     planned before stage 2: the mirror presents directly.
 * The pair is addition-led deterministically (inverseLead is
 * the previous pair's lead, so the scheduler alternates to
 * addition), in the general 0-20 range where pairs can form. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const PV = require('./pattern-victories.js');
const PP = require('./pattern-play.js');
const { freshSession } = require('./quest-progression.js');
const { seedQuest, installVirtualTime, installCanonicalAudio } =
  require('./quest-test-harness.cjs');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(setImmediate); };

const H = 'celebrations/heart', G = 'celebrations/gem';
const ROCKET = 'worlds/rocket';
const SKEY = 'counting-worlds:quest-profile:/test/:default';

function boot() {
  const html = fs.readFileSync(path.join(__dirname, 'addition-quest.html'), 'utf8');
  const dom = new JSDOM(html, {
    url: 'https://example.org/test/addition-quest.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document, pending = [];
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  Object.defineProperty(d, 'hidden', { value: false, configurable: true });
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.HTMLElement.prototype.animate = function () {
    return { finished: Promise.resolve(), cancel() {}, finish() {} };
  };
  const vt = installVirtualTime(w);
  installCanonicalAudio(w, pending);
  w.__questProfile = 'default';
  const session = freshSession();
  session.pattern = PV.createState();
  /* Five wins banked: the next win is the pair's slot (win 6,
   * per the scheduler audit). No Power due, no Super pending. */
  session.wins = 5;
  session.dueIn = 99; session.sincePower = 99;
  session.superSince = 0; session.superNext = false;
  session.inversePairs = 0; session.inverseSpacing = 99;
  session.inverseLead = 'cancellation'; session.inverseOnes = null;
  session.nextOrdinaryOperation = 'addition';
  session.journey = { sessionId: 'seed', nextId: 10,
    active: { id: 'seed:1', kind: 'ordinary', operation: 'addition',
      a: 7, b: 2, mode: 'normal', range: { lower: 0, upper: 20 },
      choice: null, assisted: false },
    obligation: null, reservation: null, presentation: null,
    reservationOperation: null };
  const play = PP.createState();
  play.proposal = { core: [H, G], source: 'generated' };
  /* A standing stash from the previous visit: it must land on
   * the scheduling win itself, like on any other win. */
  play.stash = ROCKET;
  play.lastPickVisit = 'win:prev';
  session.patternPlay = JSON.parse(JSON.stringify(play));
  seedQuest(w, { path: '/test/', quest: 'addition',
    operations: { addition: true, cancellation: true },
    range: { lower: 0, upper: 20 }, session });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js')
      w.eval(fs.readFileSync(path.join(__dirname, filename), 'utf8'));
  }
  return { dom, w, d, pending, vt, close: () => dom.window.close() };
}

async function drive(t, pred, label, budgetMs = 120000) {
  let elapsed = 0;
  while (!pred()) {
    if (elapsed >= budgetMs) throw new Error('drive timed out: ' + label);
    await t.vt.advance(50); elapsed += 50;
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
  }
}

function stored(t) {
  return JSON.parse(t.w.sessionStorage.getItem(SKEY));
}

function boardMatchesActive(t) {
  const active = stored(t).journey.active;
  if (!active) return false;
  const eqA = t.d.querySelector('#eq-a'), eqB = t.d.querySelector('#eq-b');
  return !!eqA && !!eqB && eqA.textContent === String(active.a) &&
    eqB.textContent === String(active.b) &&
    !t.d.body.classList.contains('pattern-entry');
}

async function solveBoard(t, answer, label) {
  await drive(t, () => {
    const b = t.d.querySelector('#i-know');
    return b && !b.disabled && t.d.body.dataset.phase !== 'complete';
  }, label + ': i-know ready');
  t.d.querySelector('#i-know').click(); await flush();
  for (const digit of String(answer))
    t.d.querySelector('.keypad-key[data-digit="' + digit + '"]').click();
  t.d.querySelector('.keypad-key[data-digit="ok"]').click(); await flush();
  await drive(t, () => t.d.body.dataset.phase === 'complete', label + ': complete');
}

(async () => {
  const t = boot();
  const d = t.d;
  try {
    /* Win 6: solves the seeded ordinary exercise and schedules
     * the inverse pair. */
    await solveBoard(t, 9, 'scheduling win');
    let s = stored(t);
    eq(s.wins, 6, 'the scheduling win counted');
    eq(s.inversePairs, 1, 'the pair was scheduled by win 6');
    ok(s.journey.active && s.journey.active.inverse === 1,
      'stage 1 is committed as the active exercise');
    eq(s.journey.active.operation, 'addition', 'the pair is addition-led');
    /* A: the standing stash landed on the scheduling win. */
    eq(s.patternPlay.stash, null, 'the standing stash was consumed by the win');
    ok(s.patternPlay.icons.includes(ROCKET),
      'the standing stash landed in the pattern on the scheduling win');

    /* B: the pattern visit follows the scheduling win —
     * on the win's own screen: the finished win stands at
     * its review (nothing auto-continues on any finish,
     * 2027-01-02 amendment), and the standing review Next's
     * tap lands the visit in place on that same screen. */
    await drive(t, () => {
      const r = d.querySelector('#review-next');
      return r && !r.hidden && !r.disabled;
    }, 'review Next stands');
    d.querySelector('#review-next').click(); await flush();
    await drive(t, () =>
      d.body.classList.contains('pattern-entry') &&
      !!d.querySelector('.pattern-play-choice'), 'pattern visit opens');
    ok(true, 'the pattern visit opened on the scheduling win\u2019s screen');
    const pick = d.querySelector('.pattern-play-choice[data-icon="' + ROCKET + '"]');
    ok(!!pick, 'the palette offers the rocket at the visit');
    pick.click(); await flush();
    eq(stored(t).patternPlay.stash, ROCKET, 'the visit pick stashed the rocket');
    /* The visit's Next presents stage 1 itself. */
    let presented = false;
    for (let i = 0; i < 80 && !presented; i++) {
      const b = d.querySelector('#new-mystery');
      if (b && !b.hidden && !b.disabled) { b.click(); await flush(); }
      await t.vt.advance(250);
      const u = t.pending.shift(); if (u) u.onend();
      await flush();
      presented = boardMatchesActive(t);
    }
    ok(presented, 'the visit Next presented stage 1');
    const stage1 = stored(t).journey.active;

    /* C: stage 1's win lands the visit's stash; no visit
     * is planned before stage 2. */
    await solveBoard(t, stage1.a + stage1.b, 'stage 1');
    s = stored(t);
    eq(s.wins, 7, 'stage 1 counted');
    eq(s.patternPlay.stash, null, 'the visit stash was consumed by stage 1');
    eq(s.patternPlay.icons[s.patternPlay.icons.length - 1], ROCKET,
      'the visit stash landed in the pattern on stage 1\'s win');
    ok(s.journey.active && s.journey.active.inverse === 2,
      'stage 2 is committed as the active exercise');
    let visitBeforeStage2 = false, stage2Presented = false;
    for (let i = 0; i < 80 && !stage2Presented; i++) {
      await t.vt.advance(250);
      const u = t.pending.shift(); if (u) u.onend();
      await flush();
      if (d.body.classList.contains('pattern-entry')) visitBeforeStage2 = true;
      const rn = d.querySelector('#review-next');
      if (rn && !rn.hidden && !rn.disabled) { rn.click(); await flush(); }
      const b = d.querySelector('#new-mystery');
      if (b && !b.hidden && !b.disabled) { b.click(); await flush(); }
      stage2Presented = boardMatchesActive(t);
    }
    ok(stage2Presented, 'stage 2 presented');
    eq(visitBeforeStage2, false, 'no pattern visit was planned before stage 2');
  } finally { t.close(); }
  console.log('pattern-inverse-visit.test.cjs: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
