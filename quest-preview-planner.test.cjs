'use strict';
/* Quest Preview — kind=planner (2026-12-30), split beside
 * quest-preview-pattern.test.cjs on the same precedent: the
 * Solve Planner's state links. Each link seeds a Solve plan
 * record (solve-session's own format) into the preview
 * overlay with the unified planner standing at a named
 * state, built by driving a real planner through its own
 * deals — the seeded state is one the dealer itself reaches.
 * lesson (the default): a Power lesson for the link's
 * operation is the standing deal. pair: an Inverse pair's
 * first half stands. due: the operation's first service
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
    { kind: 'planner', operation: 'addition', range: null, seed: 1, theme: null, stage: 'lesson' },
    'parse planner-add (the lesson stage is the default)');
  deep(QP.parseFragment('#v=1&kind=planner&op=sub&stage=pair'),
    { kind: 'planner', operation: 'cancellation', range: null, seed: 1, theme: null, stage: 'pair' },
    'parse planner-sub with the pair stage');
  deep(QP.parseFragment('#v=1&stage=due&kind=planner&op=add'),
    { kind: 'planner', operation: 'addition', range: null, seed: 1, theme: null, stage: 'due' },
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
    createPlanner: (cfg) => SP.create(cfg),
    deriveTable: (cfg) => SP.deriveTable(cfg),
    guidedEligibility: (range, ops) => SP.guidedEligibility(QR, range, ops) };
  for (const [stage, opKey, operation, type] of [
    ['lesson', 'add', 'addition', 'power-lesson'],
    ['lesson', 'sub', 'cancellation', 'power-lesson'],
    ['pair', 'add', 'addition', 'inverse-1'],
    ['pair', 'sub', 'cancellation', 'inverse-1'],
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
}

(async () => {
  /* ---- loaded: the page reads the seeded plan back ---- */
  for (const [page, opKey, operation] of [
    ['addition-quest.html', 'add', 'addition'],
    ['cancellation-quest.html', 'sub', 'cancellation']]) {
    const loaded = await drive.loadGolden(
      { id: 'planner-lesson-' + opKey, page, kind: 'planner' },
      '#v=1&kind=planner&op=' + opKey);
    try {
      eq(loaded.previewActive, true, 'planner-' + opKey + ': preview active');
      const raw = loaded.game.w.sessionStorage.getItem('solve-session:/test/');
      ok(!!raw, 'planner-' + opKey + ': a plan record stands in the overlay');
      const plan = JSON.parse(raw);
      eq(plan.deal.kind, 'lesson',
        'planner-' + opKey + ': the standing deal is a Power lesson');
      eq(plan.deal.operation, operation,
        'planner-' + opKey + ': the lesson names the page operation');
      const deal = loaded.game.w.SolveSession.currentDeal();
      ok(!!deal, 'planner-' + opKey + ': solve-session reads the plan back');
      eq(deal.kind, 'lesson',
        'planner-' + opKey + ': the page sees the lesson deal standing');
      eq(deal.operation, operation,
        'planner-' + opKey + ': the page sees the lesson operation');
      eq(loaded.capture, '/test/' + page,
        'planner-' + opKey + ': capture names no planner state — the plan ' +
        'is invisible to capture, and the fresh journey captures to the empty link');
      eq(loaded.sentinels.session, 'REAL-SESSION-SENTINEL',
        'planner-' + opKey + ': real session record untouched');
      eq(loaded.sentinels.config, 'REAL-CONFIG-SENTINEL',
        'planner-' + opKey + ': real parent config untouched');
    } finally { loaded.game.close(); }
  }

  console.log('quest-preview-planner: ' + checks + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
