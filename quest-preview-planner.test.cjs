'use strict';
/* Quest Preview — kind=planner (2026-12-30), split beside
 * quest-preview-pattern.test.cjs on the same precedent: the
 * Solve Planner's state links. Each link seeds a Solve plan
 * record (solve-session's own format) into the preview
 * overlay with the unified planner standing at a named
 * state, built by driving a real planner through its own
 * deals — the seeded state is one the dealer itself reaches.
 * lesson (the default): the state stands one deal before
 * a Power lesson for the link's operation, probed across
 * an rng battery so the first Next — the entry visit's
 * exit — deals that lesson and the planner's directive
 * raises it on this page. pair: the state stands
 * one deal before an Inverse pair's first half, probed
 * across an rng battery so the first Next deals that half
 * and plants the pair request. due: the operation's first service
 * stands at the coverage deadline's edge. Entry-only like
 * solve: capture names no planner state. The general
 * preview contract stays pinned in quest-preview.test.cjs.
 * Run: NODE_PATH=<jsdom> node quest-preview-planner.test.cjs */
const assert = require('node:assert/strict');
const QP = require('./quest-preview.js');
const Profiles = require('./profiles.js');
const SP = require('./solve-planner.js');
const QR = require('./quest-range.js');
const drive = require('./preview-scenario-drive.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

/* ---- pure link format ---- */
{
  deep(QP.parseFragment('#v=1&kind=planner&op=add'),
    { kind: 'planner', operation: 'addition', range: null, seed: 1, stage: 'lesson' },
    'parse planner-add (the lesson stage is the default)');
  deep(QP.parseFragment('#v=1&kind=planner&op=sub&stage=pair'),
    { kind: 'planner', operation: 'cancellation', range: null, seed: 1, stage: 'pair' },
    'parse planner-sub with the pair stage');
  deep(QP.parseFragment('#v=1&stage=due&kind=planner&op=add'),
    { kind: 'planner', operation: 'addition', range: null, seed: 1, stage: 'due' },
    'planner stage is honoured whatever order the keys arrive in');
  eq(QP.parseFragment('#v=1&kind=planner'), null, 'planner without op rejected');
  eq(QP.parseFragment('#v=1&kind=planner&op=add&stage=stash'), null,
    'the pattern stash stage is not a planner stage');
  eq(QP.parseFragment('#v=1&kind=pattern&op=add&stage=pair'), null,
    'the planner pair stage is not a pattern stage');
  eq(QP.parseFragment('#v=1&kind=planner&op=add&stage=sideways'), null,
    'an unknown planner stage rejected');
  eq(QP.buildFragment({ kind: 'planner', operation: 'addition' }, Profiles),
    '#v=1&kind=planner&op=add', 'planner-add canonical link (lesson stage omitted)');
  eq(QP.buildFragment({ kind: 'planner', operation: 'addition', stage: 'lesson' }, Profiles),
    '#v=1&kind=planner&op=add', 'an explicit lesson stage is still the canonical short link');
  eq(QP.buildFragment({ kind: 'planner', operation: 'cancellation', stage: 'pair' }, Profiles),
    '#v=1&kind=planner&op=sub&stage=pair', 'planner-sub pair canonical link');
  eq(QP.buildFragment({ kind: 'planner', operation: 'addition', stage: 'due' }, Profiles),
    '#v=1&kind=planner&op=add&stage=due', 'planner-add due canonical link');
}

/* ---- pure plan: the seeded record per stage ---- */
{
  const deps = {
    createPlanner: (cfg, state) => SP.create(cfg, state),
    deriveTable: (cfg) => SP.deriveTable(cfg),
    guidedEligibility: (range, ops) => SP.guidedEligibility(QR, range, ops) };
  for (const [stage, opKey, operation, type] of [
    ['due', 'add', 'addition', 'add'],
    ['due', 'sub', 'cancellation', 'sub']]) {
    const spec = QP.parseFragment('#v=1&kind=planner&op=' + opKey +
      (stage === 'lesson' ? '' : '&stage=' + stage));
    const plan = QP.planFor(spec, deps);
    ok(!!plan, 'planner-' + stage + '-' + opKey + ': a plan is built');
    eq(plan.v, 1, 'planner-' + stage + '-' + opKey + ': plan version');
    deep(plan.subjects, ['numbers', 'counting', 'words', 'shapes'],
      'planner-' + stage + '-' + opKey + ': all four subjects in registry order');
    eq(plan.deal.type, type,
      'planner-' + stage + '-' + opKey + ': the standing deal is the stage type');
    eq(plan.deal.operation, operation,
      'planner-' + stage + '-' + opKey + ': the standing deal names the operation');
    eq(plan.turn, plan.deal.slot - 1,
      'planner-' + stage + '-' + opKey + ': the turn follows the deal');
    eq(plan.planner.state.slots, plan.deal.slot,
      'planner-' + stage + '-' + opKey + ': the state committed the deal at deal time');
    ok(plan.planner.state.served[type] >= 1,
      'planner-' + stage + '-' + opKey + ': the ledger counted the deal');
    eq(plan.planner.cfg.rng, undefined,
      'planner-' + stage + '-' + opKey + ': the stored cfg carries no live RNG');
    deep(JSON.parse(JSON.stringify(plan)), plan,
      'planner-' + stage + '-' + opKey + ': the record is plain JSON');
    if (stage === 'due') {
      eq(plan.planner.state.served[type], 1,
        'planner-due-' + opKey + ': the standing deal is the first service');
      ok(plan.deal.slot >= 13,
        'planner-due-' + opKey + ': the first service stands at the window edge (14)');
    }
  }

  /* The pair stage, re-pinned for the one-deal-early capture:
   * the standing deal is the deal BEFORE the pair's first
   * half (a standing pair-1 is advanced to its chain step at
   * the entry visit's exit and the request is never planted),
   * and the seeded state must deal that half next under any
   * rng — the stored cfg carries none, so the live page
   * replays under Math.random. The probe battery mirrors
   * planFor's own: fixed seeds and the constant extremes. */
  const probeRngs = [
    () => QP.mulberry32(11), () => QP.mulberry32(222),
    () => QP.mulberry32(3333), () => () => 0,
    () => () => 0.999999999, () => () => 0.42];
  for (const [opKey, operation] of [['add', 'addition'], ['sub', 'cancellation']]) {
    const spec = QP.parseFragment('#v=1&kind=planner&op=' + opKey + '&stage=pair');
    const plan = QP.planFor(spec, deps);
    ok(!!plan, 'planner-pair-' + opKey + ': a plan is built');
    eq(plan.v, 1, 'planner-pair-' + opKey + ': plan version');
    deep(plan.subjects, ['numbers', 'counting', 'words', 'shapes'],
      'planner-pair-' + opKey + ': all four subjects in registry order');
    ok(plan.deal.type !== 'inverse-1',
      'planner-pair-' + opKey + ': the standing deal is not the pair\u2019s ' +
      'first half — the capture stands one deal earlier');
    eq(plan.turn, plan.deal.slot - 1,
      'planner-pair-' + opKey + ': the turn follows the deal');
    eq(plan.planner.state.slots, plan.deal.slot,
      'planner-pair-' + opKey + ': the state committed the deal at deal time');
    eq(plan.planner.state.chain, null,
      'planner-pair-' + opKey + ': no chain step is owed — the next deal ' +
      'is a fresh pick, not a chain step');
    eq(plan.planner.cfg.rng, undefined,
      'planner-pair-' + opKey + ': the stored cfg carries no live RNG');
    deep(JSON.parse(JSON.stringify(plan)), plan,
      'planner-pair-' + opKey + ': the record is plain JSON');
    for (const make of probeRngs) {
      const probe = SP.create(Object.assign({}, plan.planner.cfg,
        { rng: make() }), JSON.parse(JSON.stringify(plan.planner.state)));
      const dealt = probe.deal();
      ok(!!dealt && dealt.kind === 'pair-1' && dealt.operation === operation,
        'planner-pair-' + opKey + ': the seeded state deals the pair\u2019s ' +
        'first half for the operation at the next boundary, under any rng');
    }
  }

  /* The lesson stage, re-pinned for the one-deal-early
   * capture: the standing deal is the deal BEFORE the
   * lesson for the link's operation (a lesson that merely
   * stands is advanced to its chain step at the entry
   * visit's exit, and the directive — which raises a deal
   * only at the boundary that deals it — never raises it),
   * and the seeded state must deal that lesson next under
   * any rng — the stored cfg carries none, so the live
   * page replays under Math.random. The probe battery is
   * the pair block's own, above. */
  for (const [opKey, operation] of [['add', 'addition'], ['sub', 'cancellation']]) {
    const spec = QP.parseFragment('#v=1&kind=planner&op=' + opKey);
    const plan = QP.planFor(spec, deps);
    ok(!!plan, 'planner-lesson-' + opKey + ': a plan is built');
    eq(plan.v, 1, 'planner-lesson-' + opKey + ': plan version');
    deep(plan.subjects, ['numbers', 'counting', 'words', 'shapes'],
      'planner-lesson-' + opKey + ': all four subjects in registry order');
    ok(plan.deal.kind !== 'lesson',
      'planner-lesson-' + opKey + ': the standing deal is not the lesson ' +
      'itself — the capture stands one deal earlier');
    eq(plan.turn, plan.deal.slot - 1,
      'planner-lesson-' + opKey + ': the turn follows the deal');
    eq(plan.planner.state.slots, plan.deal.slot,
      'planner-lesson-' + opKey + ': the state committed the deal at deal time');
    eq(plan.planner.state.chain, null,
      'planner-lesson-' + opKey + ': no chain step is owed — the next deal ' +
      'is a fresh pick, not a chain step');
    eq(plan.planner.cfg.rng, undefined,
      'planner-lesson-' + opKey + ': the stored cfg carries no live RNG');
    deep(JSON.parse(JSON.stringify(plan)), plan,
      'planner-lesson-' + opKey + ': the record is plain JSON');
    for (const make of probeRngs) {
      const probe = SP.create(Object.assign({}, plan.planner.cfg,
        { rng: make() }), JSON.parse(JSON.stringify(plan.planner.state)));
      const dealt = probe.deal();
      ok(!!dealt && dealt.kind === 'lesson' && dealt.operation === operation,
        'planner-lesson-' + opKey + ': the seeded state deals the lesson ' +
        'for the operation at the next boundary, under any rng');
    }
  }
}

(async () => {
  /* ---- loaded lesson: the labelled flow, driven end to end ----
   * The lesson label promises: the pattern visit stands
   * first — press Next, and the planner directive raises
   * the lesson on this page. On the pre-fix capture the
   * standing deal WAS the lesson, the entry visit's exit
   * advanced it to its chain step before any directive
   * could raise it, and no lesson ever stood — this drive
   * fails there at the pre-lesson pins and the raise
   * assertions below. */
  for (const [page, opKey, operation] of [
    ['addition-quest.html', 'add', 'addition'],
    ['cancellation-quest.html', 'sub', 'cancellation']]) {
    const loaded = await drive.loadGolden(
      { id: 'planner-lesson-' + opKey, page, kind: 'planner' },
      '#v=1&kind=planner&op=' + opKey);
    const game = loaded.game;
    try {
      eq(loaded.previewActive, true, 'planner-lesson-' + opKey + ': preview active');
      eq(game.d.body.classList.contains('pattern-entry'), true,
        'planner-lesson-' + opKey + ': the pattern visit stands at entry');
      const raw = game.w.sessionStorage.getItem('solve-session:/test/');
      ok(!!raw, 'planner-lesson-' + opKey + ': a plan record stands in the overlay');
      const seeded = JSON.parse(raw);
      ok(seeded.deal.kind !== 'lesson',
        'planner-lesson-' + opKey + ': the standing deal is the pre-lesson ' +
        'deal, not the lesson itself');
      const deal = game.w.SolveSession.currentDeal();
      ok(!!deal, 'planner-lesson-' + opKey + ': solve-session reads the plan back');
      ok(deal.kind !== 'lesson',
        'planner-lesson-' + opKey + ': the page sees the pre-lesson deal standing');
      eq(loaded.capture, '/test/' + page,
        'planner-lesson-' + opKey + ': capture names no planner state — the plan ' +
        'is invisible to capture, and the fresh journey captures to the empty link');
      eq(loaded.sentinels.session, 'REAL-SESSION-SENTINEL',
        'planner-lesson-' + opKey + ': real session record untouched');
      eq(loaded.sentinels.config, 'REAL-CONFIG-SENTINEL',
        'planner-lesson-' + opKey + ': real parent config untouched');
      game.d.querySelector('#new-mystery').click();
      await drive.settle(game, 3000);
      const plan = JSON.parse(game.w.sessionStorage.getItem('solve-session:/test/'));
      eq(plan.deal.kind, 'lesson',
        'planner-lesson-' + opKey + ': the entry Next deals the lesson');
      eq(plan.deal.operation, operation,
        'planner-lesson-' + opKey + ': the dealt lesson names the page operation');
      const after = JSON.parse(game.w.sessionStorage.getItem(drive.SESSION_KEY));
      const standing = after.journey.obligation || after.journey.active;
      ok(!!standing,
        'planner-lesson-' + opKey + ': a journey unit stands after the Next');
      eq(standing && standing.kind, 'power',
        'planner-lesson-' + opKey + ': the directive raises the lesson — ' +
        'the standing journey unit is the Power lesson');
      eq(standing && standing.operation, operation,
        'planner-lesson-' + opKey + ': the raised lesson names the page operation');
      const panel = game.d.querySelector('.power-ten');
      ok(!!panel && panel.hidden === false,
        'planner-lesson-' + opKey + ': the Power lesson panel stands on this page');
      eq(game.w.__solveForward, undefined,
        'planner-lesson-' + opKey + ': no solve forward recorded');
      eq(game.w.__questForward, undefined,
        'planner-lesson-' + opKey + ': the flow stays on this page');
    } finally { game.close(); }
  }

  /* ---- loaded pair: the labelled flow, driven end to end ----
   * The pair label promises: press Next to plant the pair
   * request; the pair itself starts after the following
   * completion. On the pre-fix capture the standing pair-1
   * was advanced to pair-2 by that same Next and the request
   * was never planted — this drive fails there at the plant
   * assertion. */
  for (const [page, opKey, operation] of [
    ['addition-quest.html', 'add', 'addition'],
    ['cancellation-quest.html', 'sub', 'cancellation']]) {
    const loaded = await drive.loadGolden(
      { id: 'planner-pair-' + opKey, page, kind: 'planner' },
      '#v=1&kind=planner&op=' + opKey + '&stage=pair');
    const game = loaded.game;
    try {
      eq(loaded.previewActive, true, 'planner-pair-' + opKey + ': preview active');
      eq(game.d.body.classList.contains('pattern-entry'), true,
        'planner-pair-' + opKey + ': the pattern visit stands at entry');
      const deal = game.w.SolveSession.currentDeal();
      ok(!!deal && deal.kind !== 'pair-1',
        'planner-pair-' + opKey + ': the standing deal is the pre-pair deal, ' +
        'not the pair\u2019s first half');
      const before = JSON.parse(game.w.sessionStorage.getItem(drive.SESSION_KEY));
      eq(before.inverseRequested, false,
        'planner-pair-' + opKey + ': no pair request stands at entry');
      game.d.querySelector('#new-mystery').click();
      await drive.settle(game, 3000);
      const plan = JSON.parse(game.w.sessionStorage.getItem('solve-session:/test/'));
      eq(plan.deal.kind, 'pair-1',
        'planner-pair-' + opKey + ': the entry Next deals the pair\u2019s first half');
      eq(plan.deal.operation, operation,
        'planner-pair-' + opKey + ': the dealt half names the page operation');
      const after = JSON.parse(game.w.sessionStorage.getItem(drive.SESSION_KEY));
      eq(after.inverseRequested, true,
        'planner-pair-' + opKey + ': the same Next plants the pair request');
      eq(after.journey.active && after.journey.active.kind, 'ordinary',
        'planner-pair-' + opKey + ': an ordinary exercise stands for the ' +
        'following completion');
      eq(game.w.__questForward, undefined,
        'planner-pair-' + opKey + ': the flow stays on this page');
    } finally { game.close(); }
  }

  console.log('quest-preview-planner: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
