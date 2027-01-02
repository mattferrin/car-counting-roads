'use strict';
/* Pattern celebration AT THE WIN + the pattern emblem
 * (Matt, 2026-12-25 17:49–17:53, device reports on 1989ff4):
 * he completed 9 − 9 = 0, the landing completed his
 * gem·heart pattern for the third time — and the celebration
 * that played was the NORMAL win celebration (car/star), not
 * the pattern celebration; and no pattern emblem was awarded
 * on top of the +1 in either of his two completions. His
 * ruling: when a landing completes a pattern, THAT win's
 * celebration is the pattern celebration — the completed
 * pattern, whole, dancing in the win banner's celebration
 * display INSTEAD of the vehicle scene — and finishing a
 * pattern awards the pattern emblem (victories/pattern) in
 * addition to the win's +1, flown to the rewards and
 * kept/counted like the other victory emblems. This is a
 * regression restore: before the rework, every pattern
 * completion behaved this way (the stamp-pattern completion
 * danced in the display and paid its bonus emblem). The
 * restore is uniform through the one shared landing path —
 * ordinary, practice (transfer), Power, Super, inverse —
 * and it supersedes the same-day held-at-the-next-pattern-
 * step rendering (PR #138): one celebration, at the win.
 *
 * Pins:
 *  1. a pattern completed by a PRACTICE (transfer) landing:
 *     the pattern celebration is the win's celebration
 *     (pattern stage in the banner, no vehicle actor), the
 *     pattern emblem is awarded exactly once alongside the
 *     +1, and NO celebration row appears at the following
 *     pattern step;
 *  2. the same on an ordinary landing;
 *  3. a practice landing that does NOT complete the
 *     pattern: the normal vehicle celebration, no pattern
 *     stage, no emblem;
 *  4. the same completion award on a Super landing;
 *  5. Matt's exact device scenario played end-to-end with
 *     no seeded pattern state (2026-12-25 18:37, build
 *     a6bf636): a fresh session, the served proposal
 *     followed pick by pick through real visits and real
 *     solves — the win landing the last icon of her FIRST
 *     full repetition takes the pattern celebration and
 *     awards the emblem. (The seeded pins above pass on
 *     the unfixed celebration path too when the state is
 *     seeded past the old bar; this pin is the one that
 *     failed in real play.)
 *  6. the counter arithmetic, end to end (Matt,
 *     2026-12-25 19:19): a completing win pays TWO points
 *     into the victories counter — the exercise's +1 and
 *     the pattern's bonus point, each flown as its own
 *     coin→1 flight — exactly as the pre-rework stamp
 *     bonus did (the same ledger bonus event, created
 *     collected, counted by the same totals). A
 *     non-completing win pays exactly one point, one
 *     flight. Pinned on the visible counter and the
 *     flight count for the FIRST and a SECOND completion
 *     back-to-back in one session, so the award cannot
 *     silently degrade to an emblem-only ledger entry.
 * (The Power landing's celebration lives in
 * pattern-power.test.cjs; the inverse precedence — pattern
 * celebration takes the slot, the number dance stands down
 * — is pinned in inverse-quest.test.cjs.)
 * Boots the real quest stack per TESTING.md. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const PP = require('./pattern-play.js');
const { seedQuest, installVirtualTime } =
  require('./quest-test-harness.cjs');
const { startSession, sessionOf, bootEntry, toEntryScreen,
  pickIcon, clickNext } =
  require('./test-helpers/pattern-rework-helpers.cjs');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const H = 'celebrations/heart', G = 'celebrations/gem';

/* One icon into her first repetition of the heart·gem
 * unit, with the completing gem stashed for the exercise
 * being served: the landing makes the displayed pattern
 * whole (the given unit twice, plus her repetition). */
function seededPlay(stash) {
  const play = PP.createState();
  play.proposal = { core: [H, G], source: 'generated' };
  play.icons = [H];
  if (stash) {
    play.stash = stash;
    play.lastPickVisit = 'win:seed';
  }
  return JSON.parse(JSON.stringify(play));
}

/* Boot with a seeded ACTIVE exercise of any kind — the
 * shared helpers' boot serves ordinary exercises; a
 * practice (transfer) exercise is seeded the same way the
 * Power suites seed theirs, through seedSession's active
 * record (kind + obligation). */
function bootActive(quest, active, play) {
  const path = '/test/';
  const dom = new JSDOM(fs.readFileSync(quest + '-quest.html', 'utf8'), {
    url: 'https://example.org' + path + quest + '-quest.html?theme=cars',
    runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete' });
  w.matchMedia = () => ({ matches: true });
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
  const vt = installVirtualTime(w);
  w.SpeechSynthesisUtterance = function () {};
  w.speechSynthesis = { getVoices: () => [], cancel() {},
    speak: u => queueMicrotask(() => u.onend && u.onend()) };
  w.HTMLElement.prototype.animate = function () {
    return { finished: Promise.resolve() };
  };
  w.__questProfile = 'default';
  const session = startSession([], 0);
  session.patternPlay = play;
  seedQuest(w, { path, quest, range: { lower: 10, upper: 50 },
    independentAnswers: true, session, active });
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = new URL(script.src).pathname.split('/').pop();
    if (filename !== 'release-check.js') w.eval(fs.readFileSync(filename, 'utf8'));
  }
  return { dom, w, d, vt, quest, close: () => dom.window.close() };
}

/* Local drivers on this boot's own virtual clock (the
 * shared helpers' drivers run on their boot's clock). */
async function waitFor(game, predicate, label) {
  for (let i = 0; i < 12000; i++) {
    if (predicate()) return;
    await game.vt.advance(25);
  }
  assert.fail('did not reach expected state: ' + label);
}
async function solveByGuess(game) {
  const { d } = game;
  const a = Number(d.querySelector('#eq-a').textContent);
  const b = Number(d.querySelector('#eq-b').textContent);
  const answer = game.quest === 'addition' ? a + b : a - b;
  if (d.querySelector('#keypad-sheet').hidden) {
    await waitFor(game, () => !d.querySelector('#i-know').disabled,
      'I know ready');
    d.querySelector('#i-know').click();
  }
  for (const digit of String(answer)) {
    d.querySelector('.keypad-key[data-digit="' + digit + '"]').click();
  }
  d.querySelector('.keypad-key[data-digit="ok"]').click();
  await waitFor(game, () => d.body.dataset.phase === 'complete',
    'problem complete');
}
async function toPatternScreen(game) {
  /* One post-win screen (2027-01-02): the win screen IS
   * the pattern screen — the palette stands on it when
   * the child taps the standing review Next; no ferry to
   * a second screen, and nothing lands it automatically
   * (nothing auto-continues, 2027-01-02). */
  await waitFor(game, () => {
    const next = game.d.querySelector('#review-next');
    return !!next && !next.hidden && !next.disabled;
  }, 'the review Next stands on the win screen');
  game.d.querySelector('#review-next').click();
  await waitFor(game, () =>
    game.d.body.classList.contains('pattern-entry') &&
    !!game.d.querySelector('.pattern-play-choice'),
    'pattern screen with palette');
}

/* The win banner's celebration stage, once the win's
 * celebration has been presented. */
async function winStage(game) {
  let stage = null;
  await waitFor(game, () => {
    stage = game.d.querySelector('#celebrate-banner .qc-stage');
    return !!stage;
  }, 'win celebration stage presented');
  return stage;
}

/* The visible victories counter (the chip's spoken total). */
function chipValue(game) {
  const el = [...game.d.querySelectorAll('span')].find(e =>
    /victories this session/.test(e.getAttribute('aria-label') || ''));
  if (!el) return null;
  const m = /(\d+) victories/.exec(el.getAttribute('aria-label'));
  return m ? Number(m[1]) : null;
}
/* Advance through a win's presentation, counting how many
 * reward flights run (each enters the 'celebrate' phase
 * exactly once), until the reward row has been idle. */
async function samplePresentation(game) {
  let flights = 0, last = null, idle = 0;
  for (let i = 0; i < 800 && idle < 40; i++) {
    await game.vt.advance(50);
    const row = game.d.querySelector('.reward-row');
    const phase = row ? row.dataset.rewardPhase : null;
    if (phase === 'celebrate' && last !== 'celebrate') flights++;
    if (phase) idle = 0; else idle++;
    last = phase;
  }
  return flights;
}

/* The completion award as committed in the victory ledger:
 * the win counted once, plus exactly one pattern bonus. */
function assertEmblemAwarded(game, label) {
  const events = sessionOf(game).pattern.events;
  const bonuses = events.filter(e =>
    e.kind === 'bonus' && e.stamp === 'pattern');
  eq(bonuses.length, 1, label + ': pattern emblem awarded exactly once');
  eq(events.length, 2, label + ': the win counted once, plus the emblem');
  eq(bonuses[0].status, 'collected',
    label + ': the emblem is kept (collected)');
}
function assertPatternStage(stage, label) {
  eq(stage.dataset.patternPlay, 'true',
    label + ': the win celebration is the pattern celebration');
  eq(stage.dataset.patternPlayCore, [H, G].join(','),
    label + ': the celebration subject is her heart,gem unit');
  eq(stage.dataset.patternPlayReps, '3',
    label + ': the celebration shows three repetitions');
  eq([...stage.querySelectorAll('.qc-pattern-token')]
    .map(t => t.dataset.icon).join(','), [H, G, H, G, H, G].join(','),
    label + ': the full completed pattern dances in the display');
  ok(!stage.querySelector('.qc-actor'),
    label + ': no vehicle scene plays for a completing win');
}

(async () => {
  /* 1 — the device scenario's shape: the practice
   * (transfer) exercise after a Power lesson delivers the
   * completing landing; the celebration is at the win. */
  {
    const game = bootActive('addition',
      { kind: 'transfer', operation: 'addition', a: 6, b: 67,
        mode: 'normal',
        obligation: { kind: 'transfer', operation: 'addition',
          problem: { operation: 'addition', a: 6, b: 67 } } },
      seededPlay(G));
    try {
      await solveByGuess(game);
      eq(sessionOf(game).patternPlay.completedCycles, 1,
        'practice landing credits the pattern completion');
      assertEmblemAwarded(game, 'practice completion');
      assertPatternStage(await winStage(game), 'practice completion');
      await toPatternScreen(game);
      ok(!game.d.querySelector('.pattern-play-celebration'),
        'no held celebration row at the following pattern step');
    } finally { game.close(); }
  }

  /* 2 — ordinary landing: the same celebration and award
   * (the presentation is unified through the one landing
   * path; Matt's own report was an ordinary subtraction). */
  {
    const game = bootActive('cancellation',
      { kind: 'ordinary', operation: 'cancellation', a: 44, b: 27,
        mode: 'normal' },
      seededPlay(G));
    try {
      await solveByGuess(game);
      eq(sessionOf(game).patternPlay.completedCycles, 1,
        'ordinary landing credits the pattern completion');
      assertEmblemAwarded(game, 'ordinary completion');
      assertPatternStage(await winStage(game), 'ordinary completion');
    } finally { game.close(); }
  }

  /* 3 — a practice landing that does not complete the
   * pattern: the normal celebration, untouched, and no
   * emblem. */
  {
    const play = PP.createState();
    play.proposal = { core: [H, G], source: 'generated' };
    play.icons = [];
    play.stash = G;
    play.lastPickVisit = 'win:seed';
    const game = bootActive('addition',
      { kind: 'transfer', operation: 'addition', a: 6, b: 67,
        mode: 'normal',
        obligation: { kind: 'transfer', operation: 'addition',
          problem: { operation: 'addition', a: 6, b: 67 } } },
      JSON.parse(JSON.stringify(play)));
    try {
      await solveByGuess(game);
      eq(sessionOf(game).patternPlay.completedCycles, 0,
        'non-completing practice landing credits no completion');
      const events = sessionOf(game).pattern.events;
      eq(events.filter(e => e.kind === 'bonus').length, 0,
        'no pattern emblem on a non-completing landing');
      eq(events.length, 1, 'the win alone is counted');
      const stage = await winStage(game);
      ok(stage.dataset.patternPlay !== 'true',
        'no pattern celebration on a non-completing landing');
      ok(stage.querySelector('.qc-actor'),
        'the normal vehicle celebration plays, untouched');
    } finally { game.close(); }
  }

  /* 4 — a Super landing completes the pattern: the same
   * celebration and award (Super is an ordinary rotation
   * member; its win lands through the same path). A Super
   * exercise is an active record with mode 'super', as the
   * Super suite seeds it. */
  {
    const game = bootActive('addition',
      { operation: 'addition', a: 47, b: 26, mode: 'super' },
      seededPlay(G));
    try {
      await solveByGuess(game);
      eq(sessionOf(game).patternPlay.completedCycles, 1,
        'Super landing credits the pattern completion');
      assertEmblemAwarded(game, 'Super completion');
      assertPatternStage(await winStage(game), 'Super completion');
    } finally { game.close(); }
  }

  /* 5 — the device scenario, end-to-end: fresh entry in
   * the subtraction quest (Matt's 33 − 11 shape, range
   * 10–50), the served proposal followed through real
   * pattern visits and real keypad solves. The win that
   * lands the last icon of her FIRST full repetition —
   * the win his screenshot shows wearing the vehicle
   * scene — takes the pattern celebration and the emblem. */
  {
    const game = bootEntry('cancellation',
      { range: { lower: 10, upper: 50 } });
    try {
      /* Same on-screen stage mock as bootActive: the
       * receipt's visible beat needs the stage to read as
       * on-screen, as on a device. */
      const zeroRect = game.w.HTMLElement.prototype
        .getBoundingClientRect;
      game.w.HTMLElement.prototype.getBoundingClientRect =
        function () {
          return this.classList &&
            this.classList.contains('qc-stage')
            ? { x: 0, y: 0, top: 0, left: 0, right: 320,
                bottom: 200, width: 320, height: 200 }
            : zeroRect.call(this);
        };
      await toEntryScreen(game);
      const core = game.d.querySelector('.pattern-play')
        .dataset.proposal.split(',');
      eq(core.length, 2, 'device scenario: a two-icon unit is served');
      pickIcon(game, core[0]);
      clickNext(game);
      await waitFor(game, () =>
        game.d.body.dataset.phase !== 'complete',
        'first exercise started');
      await solveByGuess(game);
      eq(sessionOf(game).patternPlay.completedCycles, 0,
        'device scenario: half the unit landed, no completion yet');
      eq(sessionOf(game).patternPlay.icons.join(','), core[0],
        'device scenario: the first pick stands in the pattern');
      await toPatternScreen(game);
      pickIcon(game, core[1]);
      clickNext(game);
      await waitFor(game, () =>
        game.d.body.dataset.phase !== 'complete',
        'second exercise started');
      await solveByGuess(game);
      eq(sessionOf(game).patternPlay.completedCycles, 1,
        'device scenario: the first full repetition completes ' +
        'the pattern at its landing');
      const events = sessionOf(game).pattern.events;
      const bonuses = events.filter(e =>
        e.kind === 'bonus' && e.stamp === 'pattern');
      eq(bonuses.length, 1,
        'device scenario: the pattern emblem is awarded exactly once');
      eq(bonuses[0].status, 'collected',
        'device scenario: the emblem is kept (collected)');
      eq(events.length, 3,
        'device scenario: two wins counted, plus the one emblem');
      const stage = await winStage(game);
      eq(stage.dataset.patternPlay, 'true',
        'device scenario: the win celebration is the pattern celebration');
      eq(stage.dataset.patternPlayCore, core.join(','),
        'device scenario: the celebration subject is the served unit');
      eq(stage.dataset.patternPlayReps, '3',
        'device scenario: the celebration shows three repetitions');
      eq([...stage.querySelectorAll('.qc-pattern-token')]
        .map(t => t.dataset.icon).join(','),
        core.concat(core, core).join(','),
        'device scenario: the full completed pattern dances');
      ok(!stage.querySelector('.qc-actor'),
        'device scenario: no vehicle scene for the completing win');
    } finally { game.close(); }
  }

  /* 6 — the counter arithmetic, end to end: one fresh
   * session followed through TWO pattern completions,
   * proposal by proposal, asserting on every win the
   * visible counter's delta and the number of reward
   * flights. A completing win pays two points (the
   * exercise's +1 and the pattern's bonus point, flown as
   * its own coin→1 flight); any other win pays one. */
  {
    const game = bootEntry('cancellation',
      { range: { lower: 10, upper: 50 } });
    try {
      const zeroRect = game.w.HTMLElement.prototype
        .getBoundingClientRect;
      game.w.HTMLElement.prototype.getBoundingClientRect =
        function () {
          return this.classList &&
            this.classList.contains('qc-stage')
            ? { x: 0, y: 0, top: 0, left: 0, right: 320,
                bottom: 200, width: 320, height: 200 }
            : zeroRect.call(this);
        };
      await toEntryScreen(game);
      const wins = [];
      while (sessionOf(game).patternPlay.completedCycles < 2 &&
          wins.length < 8) {
        const play = sessionOf(game).patternPlay;
        const core = game.d.querySelector('.pattern-play')
          .dataset.proposal.split(',');
        const chipBefore = chipValue(game);
        const cyclesBefore = play.completedCycles;
        pickIcon(game, core[play.icons.length % core.length]);
        clickNext(game);
        await waitFor(game, () =>
          game.d.body.dataset.phase !== 'complete',
          'counter arithmetic: exercise started');
        await solveByGuess(game);
        const flights = await samplePresentation(game);
        const after = sessionOf(game);
        wins.push({ chipBefore, chipAfter: chipValue(game),
          flights,
          completed: after.patternPlay.completedCycles >
            cyclesBefore });
        if (after.patternPlay.completedCycles >= 2) break;
        await toPatternScreen(game);
      }
      const completing = wins.filter(w => w.completed);
      eq(completing.length, 2,
        'counter arithmetic: two completions in one session');
      wins.forEach((w, i) => {
        eq(w.chipAfter - w.chipBefore, w.completed ? 2 : 1,
          'counter arithmetic: win ' + (i + 1) + (w.completed
            ? ' completes the pattern and pays two points'
            : ' pays exactly one point'));
        eq(w.flights, w.completed ? 2 : 1,
          'counter arithmetic: win ' + (i + 1) + (w.completed
            ? ' flies the +1 and the pattern bonus point'
            : ' flies only its +1'));
      });
      eq(completing[0].chipAfter - completing[0].chipBefore, 2,
        'counter arithmetic: the FIRST completion pays two');
      eq(chipValue(game), wins.length + 2,
        'counter arithmetic: the counter ends at wins + 2 bonuses');
      const events = sessionOf(game).pattern.events;
      eq(events.length, wins.length + 2,
        'counter arithmetic: the ledger holds wins + 2 bonuses');
      eq(events.filter(e => e.kind === 'bonus').length, 2,
        'counter arithmetic: exactly one bonus per completion');
    } finally { game.close(); }
  }

  console.log('pattern-celebration.test.cjs: ' + checks + ' checks passed');
})().catch(e => { console.error(e); process.exit(1); });
