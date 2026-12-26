'use strict';
/* Power of Ten participates FULLY in the pattern process
 * (Matt, 2026-12-25 16:19, superseding the same-day scope
 * limit that left Power out): all the visual machinery is
 * already on the Power screen, so there is no reason for
 * exclusion. Two bypasses are unified here:
 *
 *  1. The pattern visit planning excluded any win that
 *     left a journey obligation outstanding, so the win
 *     that made a Power lesson due went straight to the
 *     lesson offer — no pattern selection was ever offered
 *     for a Power exercise. The visit now follows that win
 *     like any other, she selects the stash for the
 *     lesson, and the lesson is what the visit's Next
 *     presents.
 *  2. The pattern celebration held back Power landings
 *     (kind 'power' was gated out in presentWin); a Power
 *     landing that completes the pattern now celebrates
 *     exactly as an ordinary or practice landing does.
 *     Where the celebration lives was settled by Matt's
 *     device ruling (2026-12-25 17:49): at the win itself —
 *     the completed pattern dances in the win banner's
 *     celebration display instead of the vehicle scene,
 *     and the pattern emblem is awarded on top of the +1.
 *     (The same-day held-at-the-next-pattern-step rendering
 *     is superseded: one celebration, at the win.)
 *
 * Pins:
 *  A. selection offered before a Power exercise: an
 *     ordinary win that makes the lesson due is followed
 *     by the pattern step; the pick stands as the stash;
 *     Next presents the lesson with the stash pending in
 *     its circle on the strip.
 *  B. a pattern completed by a Power landing celebrates
 *     AT THE WIN: the seeded stash completes heart·gem at
 *     the lesson's completion (credit lands, as already
 *     pinned in power-flight-freeze), the lesson win's
 *     celebration display is the completed pattern dancing
 *     (no vehicle scene), the pattern emblem is awarded
 *     exactly once alongside the +1, the practice exercise
 *     follows, and NO celebration row appears at the
 *     pattern step after it.
 * Boots the real addition-quest stack (virtual time at
 * production durations, canonical recorded audio), per
 * TESTING.md — the harness mirrors power-flight-freeze. */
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

function boot(decorate) {
  const html = fs.readFileSync(path.join(__dirname, 'addition-quest.html'), 'utf8');
  const dom = new JSDOM(html, {
    url: 'https://example.org/test/addition-quest.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document, pending = [];
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  Object.defineProperty(d, 'hidden', { value: false, configurable: true });
  /* jsdom rects are zero; the receipt's visible beat needs
   * the celebration stage to read as on-screen, as on a
   * device (the celebration-next-at-start boot's mock). */
  const zeroRect = w.HTMLElement.prototype.getBoundingClientRect;
  w.HTMLElement.prototype.getBoundingClientRect = function () {
    return this.classList && this.classList.contains('qc-stage')
      ? { x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 200,
          width: 320, height: 200 }
      : zeroRect.call(this);
  };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.HTMLElement.prototype.animate = function () {
    return { finished: Promise.resolve(), cancel() {}, finish() {} };
  };
  const vt = installVirtualTime(w);
  installCanonicalAudio(w, pending);
  w.__questProfile = 'default';
  const session = freshSession();
  session.pattern = PV.createState();
  session.dueIn = 99; session.sincePower = 99;
  session.journey = { sessionId: 'seed', nextId: 10, active: null,
    obligation: null, reservation: null, presentation: null,
    reservationOperation: null };
  if (decorate) decorate(session);
  /* Range 0-100, as in power-flight-freeze: a Power pair
   * needs a single-digit operand, which a two-digit lower
   * bound would rule out of the configured range entirely
   * (the lesson would defer, by design). */
  seedQuest(w, { path: '/test/', quest: 'addition',
    range: { lower: 0, upper: 100 }, session });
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
    if (elapsed >= budgetMs)
      assert.fail('did not reach expected state: ' + label +
        ` after ${elapsed} virtual ms (phase=${t.d.body.dataset.phase})`);
    await t.vt.advance(50); elapsed += 50;
    const u = t.pending.shift(); if (u) u.onend();
    await flush();
  }
  return elapsed;
}

function sessionOf(t) {
  return JSON.parse(t.w.sessionStorage.getItem(
    'counting-worlds:quest-profile:/test/:default'));
}

/* Solve the board exercise currently shown, by the
 * independent-answers keypad. */
async function solveBoard(t, label) {
  const d = t.d;
  await drive(t, () => {
    const b = d.querySelector('#i-know');
    return b && !b.disabled && d.body.dataset.phase !== 'complete';
  }, 'I know ready (' + label + ')');
  const a = Number(d.querySelector('#eq-a').textContent);
  const b = Number(d.querySelector('#eq-b').textContent);
  d.querySelector('#i-know').click(); await flush();
  for (const digit of String(a + b)) {
    d.querySelector('.keypad-key[data-digit="' + digit + '"]').click();
  }
  d.querySelector('.keypad-key[data-digit="ok"]').click(); await flush();
  await drive(t, () => d.body.dataset.phase === 'complete',
    'problem complete (' + label + ')');
  return [a, b];
}

async function toPatternScreen(t, label) {
  const d = t.d;
  await drive(t, () => {
    const r = d.querySelector('#review-next');
    return r && !r.hidden && !r.disabled;
  }, 'review Next ready (' + label + ')');
  d.querySelector('#review-next').click(); await flush();
  await drive(t, () =>
    d.body.classList.contains('pattern-entry') &&
    !!d.querySelector('.pattern-play-choice'),
    'pattern screen with palette (' + label + ')');
}

(async () => {
  /* A — the win that makes the lesson due is followed by
   * the pattern step; the pick is the lesson's stash; the
   * lesson follows the visit. */
  {
    const t = boot(session => {
      session.dueIn = 1; /* the first win makes Power due */
      session.journey.active = {
        id: 'seed:1', kind: 'ordinary', operation: 'addition',
        a: 47, b: 26, mode: 'normal',
        range: { lower: 0, upper: 100 }, choice: null,
        assisted: false };
      const play = PP.createState();
      play.proposal = { core: [H, G], source: 'generated' };
      session.patternPlay = JSON.parse(JSON.stringify(play));
    });
    const d = t.d;
    try {
      await solveBoard(t, 'ordinary, Power due');
      /* The pattern step comes BEFORE the lesson: palette
       * offered, no Power panel anywhere yet. */
      await toPatternScreen(t, 'before the Power lesson');
      ok(!d.body.classList.contains('power-ten-playing'),
        'no Power lesson before the pattern selection');
      d.querySelector('.pattern-play-choice[data-icon="worlds/rocket"]')
        .click(); await flush();
      eq(sessionOf(t).patternPlay.stash, 'worlds/rocket',
        'the pick stands as the stash for the Power lesson');
      /* The visit's Next presents the lesson (one click, or
       * the Power continuation the banner then offers). */
      for (let i = 0; i < 3 &&
           !d.body.classList.contains('power-ten-playing'); i++) {
        const b = d.querySelector('#new-mystery');
        if (b && !b.hidden && !b.disabled) { b.click(); await flush(); }
        await drive(t, () =>
          d.body.classList.contains('power-ten-playing') ||
          (b && !b.hidden && !b.disabled &&
            b.dataset.powerNext === 'true'),
          'lesson presented or Power continuation offered', 30000)
          .catch(() => {});
      }
      ok(d.body.classList.contains('power-ten-playing'),
        'the Power lesson follows the pattern selection');
      const pending = d.querySelector(
        '#quest-pattern-strip .pattern-play-pending');
      ok(pending, 'the stash rides the lesson strip in its circle');
      eq(pending.querySelector('.pattern-play-pending-icon') &&
        pending.innerHTML.includes('rocket'), true,
        'the pending stash is her picked rocket');
    } finally { t.close(); }
  }

  /* B — a Power landing completes the pattern; the
   * celebration is the lesson win's own celebration, in
   * its banner display, with the emblem awarded. */
  {
    const t = boot(session => {
      session.journey.obligation = { kind: 'power',
        operation: 'addition',
        problem: { operation: 'addition', a: 27, b: 8 } };
      const play = PP.createState();
      play.proposal = { core: [H, G], source: 'generated' };
      play.icons = [H, G, H, G, H];
      play.stash = G;
      play.lastPickVisit = 'win:seed';
      session.patternPlay = JSON.parse(JSON.stringify(play));
    });
    const d = t.d;
    try {
      await drive(t, () => {
        const b = d.querySelector('#new-mystery');
        return b && !b.hidden && !b.disabled &&
          b.dataset.powerNext === 'true';
      }, 'Power continuation offered');
      d.querySelector('#new-mystery').click(); await flush();
      await drive(t, () =>
        d.querySelector('#eq-a').textContent === '27' &&
        !!d.querySelector('.power-ten'), 'Power lesson started');
      const choice = k =>
        d.querySelector('.power-ten-choices button[data-value="' + k + '"]');
      await drive(t, () => choice('3'), 'distance choice');
      choice('3').click(); await flush();
      await drive(t, () => choice('5'), 'remainder choice');
      choice('5').click(); await flush();
      await drive(t, () => d.body.dataset.phase === 'complete',
        'lesson completes', 60000);
      /* The landing runs in the win presentation, a beat
       * after the panel marks itself complete. */
      await drive(t, () =>
        sessionOf(t).patternPlay.completedCycles === 1,
        'Power landing lands the completing stash', 60000);
      eq(sessionOf(t).patternPlay.completedCycles, 1,
        'the Power landing credits the pattern completion');
      /* The emblem: the lesson win counted once, plus
       * exactly one pattern bonus, kept collected. */
      const events = sessionOf(t).pattern.events;
      eq(events.filter(e => e.kind === 'bonus' && e.stamp === 'pattern')
        .length, 1, 'the Power completion awards the pattern emblem once');
      eq(events.length, 2, 'the lesson win counted once, plus the emblem');
      /* The celebration is at THIS win: the completed
       * pattern dances in the banner's celebration display
       * and no vehicle scene plays. */
      await drive(t, () =>
        !!d.querySelector('#celebrate-banner .qc-stage'),
        'lesson win celebration presented');
      const stage = d.querySelector('#celebrate-banner .qc-stage');
      eq(stage.dataset.patternPlay, 'true',
        'the Power win celebration is the pattern celebration');
      eq([...stage.querySelectorAll('.qc-pattern-token')]
        .map(x => x.dataset.icon).join(','), [H, G, H, G, H, G].join(','),
        'the celebration is her completed heart,gem pattern');
      ok(!stage.querySelector('.qc-actor'),
        'no vehicle scene plays for the Power completion');
      /* The practice exercise follows the lesson: release
       * the lesson's handoff, solve it, and take the
       * pattern step after it — no celebration row waits
       * there (the celebration already happened at the win). */
      await drive(t, () => {
        const b = d.querySelector('#new-mystery');
        const r = d.querySelector('#review-next');
        return (b && !b.hidden && !b.disabled) ||
          (r && !r.hidden && !r.disabled);
      }, 'lesson handoff releases input');
      const reviewNext = d.querySelector('#review-next');
      if (reviewNext && !reviewNext.hidden && !reviewNext.disabled) {
        reviewNext.click();
      } else {
        d.querySelector('#new-mystery').click();
      }
      await flush();
      await solveBoard(t, 'practice after the lesson');
      await toPatternScreen(t, 'after the practice');
      ok(!d.querySelector('.pattern-play-celebration'),
        'no held celebration row at the pattern step after the practice');
    } finally { t.close(); }
  }

  console.log('pattern-power.test.cjs: ' + checks + ' checks passed');
})().catch(e => { console.error(e); process.exit(1); });
