'use strict';
/* Quest Preview — the kind=solved state links
 * (quest-preview-solved.js), split from quest-preview.test.cjs
 * at that file's size cap (the pattern/planner split
 * precedent): a kind=solved link drops the reader onto a
 * solved exercise standing — the fixed addition problem
 * 8 + 5 committed and completed through the game's own
 * progression committer, its win presentation re-presented
 * on boot by the win-replay path.
 * Run: NODE_PATH=<jsdom> node quest-preview-solved.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const QP = require('./quest-preview.js');
const Profiles = require('./profiles.js');
const drive = require('./preview-scenario-drive.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* ---- pure link format ---- */
{
  deep(QP.parseFragment('#v=1&kind=solved&op=add'),
    { kind: 'solved', operation: 'addition', range: null, seed: 1 },
    'parse solved-add');
  eq(QP.parseFragment('#v=1&kind=solved'), null, 'solved without op rejected');
  eq(QP.parseFragment('#v=1&kind=solved&op=add&stage=dialog'), null,
    'stage on the solved kind rejected');
  eq(QP.buildFragment({ kind: 'solved', operation: 'addition' }, Profiles),
    '#v=1&kind=solved&op=add', 'solved-add canonical link');
}

/* ---- pure session: kind=solved runs the fixed problem
 * through the injected committer ---- */
{
  const calls = [];
  const deps = {
    freshSession: require('./quest-progression.js').freshSession,
    createPatternState: require('./pattern-victories.js').createState,
    powerPair: () => null, rand: () => 0.5,
    commitSolved: (input) => {
      calls.push(input);
      const session = JSON.parse(JSON.stringify(input.session));
      session.wins = 1;
      session.journey.presentation = { id: 'preview:v1',
        operation: input.operation, type: 'arithmetic',
        celebration: 'character',
        win: { id: 'preview:v1', kind: 'ordinary',
          operation: input.operation, a: input.a, b: input.b } };
      return session;
    } };
  const built = QP.sessionFor(QP.parseFragment('#v=1&kind=solved&op=add'), deps);
  eq(calls.length, 1, 'solved session: the committer runs exactly once');
  eq(calls[0].operation, 'addition', 'solved session: operation');
  deep({ a: calls[0].a, b: calls[0].b }, QP.SOLVED_PROBLEMS.addition,
    'solved session: the fixed solved problem (8 + 5)');
  deep(calls[0].range, { lower: 0, upper: 20 },
    'solved session: the default range');
  eq(calls[0].session.journey.sessionId, 'preview',
    'solved session: the deterministic preview session id');
  eq(built.session.wins, 1, 'solved session: one win stands committed');
  eq(built.session.journey.active, null,
    'solved session: no exercise is active — it is finished');
  eq(built.session.journey.presentation.type, 'arithmetic',
    'solved session: the win presentation stands outstanding');
  deep({ a: built.session.journey.presentation.win.a,
      b: built.session.journey.presentation.win.b },
    QP.SOLVED_PROBLEMS.addition,
    'solved session: the presentation is the fixed problem\u2019s win');
  eq(built.pair, null, 'solved session: no Power pair');
  let threw = false;
  try {
    QP.sessionFor(QP.parseFragment('#v=1&kind=solved&op=add'), {
      freshSession: deps.freshSession,
      createPatternState: deps.createPatternState,
      powerPair: deps.powerPair, rand: deps.rand });
  } catch (e) { threw = /commitSolved/.test(e.message); }
  ok(threw, 'solved session: no committer, no solved state (fails loud)');
}


(async () => {
  /* ---- kind=solved: a solved exercise standing ----
   * The solved-standing link: the fixed addition problem
   * 8 + 5 stands completed — the session record is a genuine
   * committed win (built by the game's own progression
   * committer in the browser entry, so the stamp below is
   * the real one), its presentation outstanding at entry and
   * re-presented by the boot's win-replay path: the finished
   * board, the celebration stage, and the review Next the
   * replay state carries. Entry-only: capture names no
   * solved state. */
  {
    const loaded = await drive.loadGolden(
      { id: 'solved-add', page: 'addition-quest.html', kind: 'solved' },
      '#v=1&kind=solved&op=add');
    try {
      eq(loaded.previewActive, true, 'solved-add: preview active');
      const session = loaded.records.session;
      eq(session.wins, 1, 'solved-add: one win committed');
      eq(session.journey.active, null, 'solved-add: no active exercise');
      const presentation = session.journey.presentation;
      ok(presentation && presentation.type === 'arithmetic',
        'solved-add: an arithmetic win presentation stands');
      deep({ a: presentation.win.a, b: presentation.win.b },
        QP.SOLVED_PROBLEMS.addition, 'solved-add: the win is 8 + 5');
      eq(presentation.win.stamp, 'regroup',
        'solved-add: the real committer earned the regroup stamp');
      eq(presentation.celebration, 'character',
        'solved-add: a character celebration, no pattern milestone');
      const d = loaded.game.d;
      eq(d.body.dataset.phase, 'complete', 'solved-add: the board stands complete');
      eq(d.querySelector('#eq-a').textContent, '8', 'solved-add: equation left');
      eq(d.querySelector('#eq-b').textContent, '5', 'solved-add: equation right');
      eq(d.querySelector('#eq-q').textContent, '13',
        'solved-add: the equation shows the answer, not the ?');
      eq(d.querySelectorAll('#left-grid .obj').length, 13,
        'solved-add: thirteen stand on the destination side');
      eq(d.querySelectorAll('#right-grid .obj').length, 0,
        'solved-add: the source side is empty — every move made');
      const banner = d.querySelector('#celebrate-banner');
      ok(banner && !banner.hidden && banner.classList.contains('show'),
        'solved-add: the celebration banner stands');
      ok(d.querySelector('#celebrate-banner .qc-stage'),
        'solved-add: a celebration stage stands in the banner');
      /* Nothing auto-continues on any finish (2027-01-02
       * amendment, superseding the same-day one-post-win-screen
       * settle): once the presentation receipt and the reward
       * beats settle, the standing rests at its review — the
       * review Next is the forward control, and its tap lands
       * the win's pattern visit on the standing's own screen,
       * where the visit's Next takes over. */
      await drive.settle(loaded.game, 6000);
      eq(d.body.classList.contains('quest-review-ready'), true,
        'solved-add: the finished standing stands at its review');
      eq(d.body.classList.contains('pattern-entry'), false,
        'solved-add: no pattern visit lands on its own');
      const reviewNext = d.querySelector('#review-next');
      ok(reviewNext && !reviewNext.hidden && !reviewNext.disabled,
        'solved-add: the review Next stands as the forward control');
      eq(JSON.parse(loaded.game.w.sessionStorage.getItem(drive.SESSION_KEY))
        .journey.presentation, null,
        'solved-add: the presentation receipt has settled');
      reviewNext.click();
      await drive.settle(loaded.game, 2000);
      eq(d.body.classList.contains('pattern-entry'), true,
        'solved-add: the review Next tap lands the pattern visit on the solved screen');
      ok(d.querySelector('.pattern-play-choice'),
        'solved-add: the palette stands live on the solved screen');
      const bannerNext = d.querySelector('#new-mystery');
      ok(bannerNext && !bannerNext.hidden,
        'solved-add: the visit\u2019s one Next stands as the forward control');
      eq(loaded.capture, null,
        'solved-add: capture names no solved state (entry-only)');
      eq(loaded.sentinels.session, 'REAL-SESSION-SENTINEL',
        'solved-add: real session record untouched');
      eq(loaded.sentinels.config, 'REAL-CONFIG-SENTINEL',
        'solved-add: real parent config untouched');
    } finally { loaded.game.close(); }
  }

  /* ---- the replay presents the win as its final celebration ----
   * The device verdict on the first drop (2027-01-01): the
   * re-presented win was a lesser ceremony than the win itself —
   * the collection flyer started above the answer, and the
   * celebration Sing re-armed a synthesized motif instead of the
   * song — because win-sequence's presentCommitted presented a
   * NON-final celebration from a banner that only opened
   * mid-measurement. These pins hold the repaired contract in
   * the shared door itself, so every committed-win replay (the
   * drop, a journey re-entry, the celebrate() fallback) stands
   * as the finishing moment: banner open before presentWin
   * measures, finalCelebration carried, the pattern completion
   * read in presentWin's own beat. (The Sing's composition
   * re-pick on replay is the celebration controller's present()
   * behaviour on EVERY win, natural ones included — probed
   * against the real controller 2027-01-01 — and belongs to
   * the Sing build, not to this door.) */
  {
    const ws = fs.readFileSync(path.join(__dirname, 'win-sequence.js'), 'utf8');
    const body = ws.slice(ws.indexOf('function presentCommitted'),
      ws.indexOf('/* Commit a solved exercise'));
    ok(body.includes("banner.hidden = false; banner.classList.add('show');"),
      'fidelity: presentCommitted opens the banner itself');
    ok(body.indexOf('banner.hidden = false') <
        body.indexOf('presentWin(win'),
      'fidelity: the banner opens before presentWin measures its flights');
    ok(body.includes('finalCelebration: true'),
      'fidelity: the replayed win is presented as a final celebration');
    ok(body.includes('lifecycle.begin(') && body.includes('lifeGen: lifeGen'),
      'fidelity: the replay carries a lifecycle generation like showVictory');
    ok(body.includes('patternCompletion()') && body.includes('patternPlay: patternPlay'),
      'fidelity: the replay carries the win\'s pattern completion');
    ok(body.includes('presentWhenLanded') &&
        body.indexOf('presentWin(win') < body.indexOf('presentWhenLanded') &&
        body.includes('setTimeout(presentWhenLanded, 10000)'),
      'fidelity: the celebration presents after the collection flight lands, bounded');
  }

  console.log('quest-preview-solved: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
