'use strict';
/* Quest Preview state links (quest-preview.js): a /test/-only
 * link sets the game's initial state once, at load, in an
 * isolated in-memory overlay — the link is the source of truth
 * at entry, completely; production ignores it; state never
 * writes back to the link; capture is explicit.
 *
 * The scenario catalog (preview-catalog.json) is snapshot
 * testing for state: golden links are GENERATED from real app
 * execution by scripts/preview-regenerate.cjs, never maintained
 * by hand. This suite runs both modes per scenario —
 *   fast:   open the golden link, assert the resulting state;
 *   verify: replay the action script through the real app,
 *           recapture, assert the link equals the golden —
 * plus the round-trip gate (reset -> actions -> capture ->
 * reload -> capture again: identical links; the untouched
 * reset state captures to the empty link).
 * Run: NODE_PATH=<jsdom> node quest-preview.test.cjs */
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

const catalog = JSON.parse(fs.readFileSync(
  path.join(__dirname, 'preview-catalog.json'), 'utf8'));
const byId = Object.fromEntries(catalog.scenarios.map((s) => [s.id, s]));

/* ---- pure link format ---- */
{
  eq(QP.buildFragment({ kind: 'reset' }, Profiles), '',
    'reset at defaults is the empty link');
  eq(QP.buildFragment({ kind: 'power', operation: 'addition' }, Profiles),
    '#v=1&kind=power&op=add', 'power-add canonical link');
  eq(QP.buildFragment({ kind: 'power', operation: 'cancellation',
      range: { lower: 0, upper: 50 }, seed: 7 }, Profiles),
    '#v=1&kind=power&op=sub&range=0-50&seed=7', 'non-defaults are named, in order');
  deep(QP.parseFragment('#v=1&kind=power&op=add'),
    { kind: 'power', operation: 'addition', range: null, seed: 1, theme: null },
    'parse power-add');
  eq(QP.parseFragment('#v=2&kind=power&op=add'), null, 'future version rejected');
  eq(QP.parseFragment('#v=1&kind=power'), null, 'power without op rejected');
  deep(QP.parseFragment('#v=1&kind=solve&op=sub'),
    { kind: 'solve', operation: 'cancellation', range: null, seed: 1, theme: null },
    'parse solve-sub');
  eq(QP.parseFragment('#v=1&kind=solve'), null, 'solve without op rejected');
  eq(QP.buildFragment({ kind: 'solve', operation: 'addition' }, Profiles),
    '#v=1&kind=solve&op=add', 'solve-add canonical link');
  eq(QP.parseFragment('#v=1&kind=power&op=add&op=sub'), null, 'duplicate key rejected');
  eq(QP.parseFragment('#v=1&kind=power&op=add&bogus=1'), null, 'unknown key rejected');
  deep(QP.parseFragment('#v=1&kind=reset&range=0-5'),
    { kind: 'reset', operation: null, range: { lower: 0, upper: 5 }, seed: 1, theme: null },
    'reset with a named range parses');
  eq(QP.parseFragment(''), null, 'empty fragment is not a preview link');
  eq(QP.parseFragment('#theme=cars'), null, 'theme alone is not a preview link');
}

/* ---- pure capture ---- */
{
  const fresh = require('./quest-progression.js').freshSession(false);
  fresh.pattern = require('./pattern-victories.js').createState();
  const config = Profiles.defaultConfig();
  eq(QP.captureFragment({ config, session: fresh }, Profiles), '',
    'untouched reset state captures to the empty link');
  const committed = JSON.parse(JSON.stringify(fresh));
  committed.journey = { sessionId: 'x', nextId: 2,
    active: { id: 'x:1', kind: 'power', operation: 'cancellation', a: 11, b: 7,
      mode: null, range: { lower: 0, upper: 20 }, choice: null, assisted: false },
    obligation: null, reservation: null, presentation: null, reservationOperation: null };
  eq(QP.captureFragment({ config, session: committed }, Profiles),
    '#v=1&kind=power&op=sub', 'committed power lesson captures to its link');
  const midPlay = JSON.parse(JSON.stringify(fresh));
  midPlay.journey = { sessionId: 'x', nextId: 2,
    active: { id: 'x:1', kind: 'ordinary', operation: 'addition', a: 3, b: 2,
      mode: null, range: { lower: 0, upper: 20 }, choice: null, assisted: false },
    obligation: null, reservation: null, presentation: null, reservationOperation: null };
  eq(QP.captureFragment({ config, session: midPlay }, Profiles), null,
    'a mid-play state Phase 1 does not name captures to null, never an almost-link');
}

(async () => {
  /* ---- catalog: verify mode (replay actions, recapture) ---- */
  for (const scenario of drive.SCENARIOS) {
    const golden = byId[scenario.id];
    ok(golden, scenario.id + ': catalog entry exists');
    const ran = await drive.runActions(scenario);
    eq(ran.fragment, golden.golden,
      scenario.id + ': verify mode — recaptured link equals the golden link');
  }

  /* ---- catalog: fast mode (open the golden link) + round trip ---- */
  for (const scenario of drive.SCENARIOS) {
    const golden = byId[scenario.id];
    const loaded = await drive.loadGolden(scenario, golden.golden);
    try {
      if (scenario.kind === 'reset') {
        eq(loaded.previewActive, false, 'reset: plain page, preview inactive');
      } else {
        eq(loaded.previewActive, true, scenario.id + ': preview active');
        eq(loaded.previewFallback, false, scenario.id + ': feasible, no fallback');
        const journey = loaded.records.session.journey;
        eq(journey.active.kind, 'power', scenario.id + ': lesson is the active exercise');
        eq(journey.active.operation, scenario.operation, scenario.id + ': operation');
        deep({ a: journey.active.a, b: journey.active.b }, golden.expect.problem,
          scenario.id + ': lesson problem matches the generated expectation');
        deep({ a: journey.obligation.transfer.a, b: journey.obligation.transfer.b },
          golden.expect.transfer, scenario.id + ': follow-up committed as a pair');
        eq(loaded.records.session.powerCount, 0,
          scenario.id + ': entry consumes no Power credit');
        ok(loaded.powerPanel && !loaded.powerPanel.hidden,
          scenario.id + ': guided lesson panel is on screen');
        /* Round trip: capture from the loaded state, in-page. */
        const again = loaded.capture;
        if (scenario.act === 2) {
          /* The second answer committed the lesson's completion
           * to the journey before its presentation finished, so
           * the current records no longer name an in-progress
           * lesson: capture returns nothing, exactly as it does
           * for any state Phase 1 does not name. */
          eq(again, null,
            scenario.id + ': capture after completion names no entry state');
        } else {
          ok(typeof again === 'string', scenario.id + ': capture returns a link');
          eq(again.slice(again.indexOf('#')), golden.golden,
            scenario.id + ': round trip — reload captures the identical link');
        }
        if (scenario.act) {
          /* Acted scenario: the drive replayed the lesson's
           * answers after entry, and the panel state it landed
           * in — the state this link exists to sanity-check
           * (for "Make a Ten": the tap that sang each piece,
           * and the speak button the completed lesson offers) —
           * matches the generated expectation exactly. */
          deep(loaded.powerPanel, golden.expect.powerPanel,
            scenario.id + ': acted panel state matches the generated expectation');
        }
      }
      /* Isolation (preview-active scenarios): the real stores kept
       * their sentinels and gained no journey/config/durable
       * records from the preview. The reset scenario opens the
       * plain page, so normal play legitimately uses real storage
       * there — its isolation claim is only that no preview state
       * exists. */
      if (scenario.kind !== 'reset') {
        eq(loaded.sentinels.session, 'REAL-SESSION-SENTINEL',
          scenario.id + ': real session record untouched');
        eq(loaded.sentinels.config, 'REAL-CONFIG-SENTINEL',
          scenario.id + ': real parent config untouched');
        eq(loaded.sentinels.durable, 'REAL-DURABLE-SENTINEL',
          scenario.id + ': real durable mirror untouched');
        deep(loaded.sentinels.sessionKeys, [drive.SESSION_KEY],
          scenario.id + ': real session store gained no keys');
        ok(loaded.sentinels.localKeys.every((k) =>
          k === drive.CONFIG_KEY || k === drive.DURABLE_KEY ||
          !/counting-worlds|quest-config|mathachoo:durable/.test(k)),
          scenario.id + ': real local store gained no gameplay records');
      }
    } finally { loaded.game.close(); }
  }

  /* ---- kind=solve: a fresh Solve view of one operation ----
   * The "Any tap is good." state links: each commits one fixed
   * ordinary problem as the journey's active exercise, so the
   * page boots straight into that operation's Solve view (not
   * the session's opening pattern invitation), with the new
   * action line on screen. Entry-only: capture names no solve
   * state. */
  for (const [page, opKey, operation] of [
    ['addition-quest.html', 'add', 'addition'],
    ['cancellation-quest.html', 'sub', 'cancellation']]) {
    const loaded = await drive.loadGolden({ id: 'any-tap-' + opKey, page, kind: 'solve' },
      '#v=1&kind=solve&op=' + opKey);
    try {
      eq(loaded.previewActive, true, 'solve-' + opKey + ': preview active');
      const journey = loaded.records.session.journey;
      eq(journey.active.kind, 'ordinary', 'solve-' + opKey + ': ordinary exercise committed');
      eq(journey.active.operation, operation, 'solve-' + opKey + ': operation');
      deep({ a: journey.active.a, b: journey.active.b },
        QP.SOLVE_PROBLEMS[operation],
        'solve-' + opKey + ': the fixed problem');
      const d = loaded.game.d;
      eq(d.body.classList.contains('pattern-entry'), false,
        'solve-' + opKey + ': not the pattern invitation');
      const step = d.querySelector('#route-step');
      const text = d.querySelector('#route-text');
      const know = d.querySelector('#i-know');
      ok(step && !step.hidden, 'solve-' + opKey + ': action line shown');
      eq(text && text.textContent.trim(), 'Any tap is good.',
        'solve-' + opKey + ': invitation text is exact');
      ok(text && !text.hidden, 'solve-' + opKey + ': invitation shown');
      ok(know && know.parentElement === step && !know.hidden,
        'solve-' + opKey + ': I know! in the action line, shown');
      ok(!d.querySelector('.eqbar #i-know'),
        'solve-' + opKey + ': I know! outside the equation box');
      eq(loaded.capture, null,
        'solve-' + opKey + ': capture names no solve state (entry-only)');
      eq(loaded.sentinels.session, 'REAL-SESSION-SENTINEL',
        'solve-' + opKey + ': real session record untouched');
      eq(loaded.sentinels.config, 'REAL-CONFIG-SENTINEL',
        'solve-' + opKey + ': real parent config untouched');
    } finally { loaded.game.close(); }
  }

  /* ---- infeasible range: documented fallback ---- */
  {
    const scenario = drive.SCENARIOS.find((s) => s.id === 'power-add');
    const loaded = await drive.loadGolden(scenario,
      '#v=1&kind=power&op=add&range=0-5');
    try {
      eq(loaded.previewActive, true, 'fallback: preview active');
      eq(loaded.previewFallback, true, 'fallback: flagged as fallback');
      const session = loaded.records.session;
      eq(session.journey.obligation, null, 'fallback: no obligation committed');
      eq(session.powerCount, 0, 'fallback: no credit consumed');
      ok(!session.journey.active || session.journey.active.kind !== 'power',
        'fallback: ordinary play, not a lesson');
    } finally { loaded.game.close(); }
  }

  /* ---- production ignores the mechanism entirely ---- */
  {
    const game = drive.bootWindow('addition-quest.html',
      'https://example.org/addition-quest.html#v=1&kind=power&op=add');
    try {
      game.w.eval(fs.readFileSync(path.join(__dirname, 'quest-preview-early.js'), 'utf8'));
      game.w.eval(fs.readFileSync(path.join(__dirname, 'quest-preview.js'), 'utf8'));
      eq(game.w.QuestPreview.active, false, 'production pathname: preview inactive');
      eq(game.w.sessionStorage.getItem(drive.SESSION_KEY), null,
        'production pathname: no preview session seeded');
    } finally { game.close(); }
  }

  /* ---- early parser: single source, ahead of the entry bounce ----
   * The device failure this guards: adult-nav.js bounces a fresh
   * arrival to the gate before quest-preview.js loads, so the
   * fragment must be validated by a module loaded ahead of it —
   * and the parser must exist exactly once, in that early module. */
  {
    const Early = require('./quest-preview-early.js');
    eq(QP.parseFragment, Early.parseFragment,
      'early: main module consumes the early parser, not a copy');
    const mainSrc = fs.readFileSync(path.join(__dirname, 'quest-preview.js'), 'utf8');
    ok(!/function parseFragment|function applyParam/.test(mainSrc),
      'early: no second parser copy in quest-preview.js');
    const earlySrc = fs.readFileSync(path.join(__dirname, 'quest-preview-early.js'), 'utf8');
    ok(/function parseFragment/.test(earlySrc),
      'early: the parser lives in quest-preview-early.js');
    for (const page of ['addition-quest.html', 'cancellation-quest.html']) {
      const html = fs.readFileSync(path.join(__dirname, page), 'utf8');
      const iEarly = html.indexOf('quest-preview-early.js');
      const iNav = html.indexOf('adult-nav.js');
      const iMain = html.indexOf('quest-preview.js');
      ok(iEarly !== -1 && iEarly < iNav,
        page + ': early parser loads before adult-nav (bounce) ');
      ok(iNav < iMain,
        page + ': overlay install (quest-preview.js) still after adult-nav');
    }
    const navSrc = fs.readFileSync(path.join(__dirname, 'adult-nav.js'), 'utf8');
    ok(navSrc.includes('window.QuestPreviewEarly') &&
       navSrc.includes('QuestPreviewEarly.spec'),
      'early: adult-nav bounce exempts a valid preview spec');
  }

  /* ---- index page is generated from the catalog ---- */
  {
    const page = fs.readFileSync(
      path.join(__dirname, 'scripts', 'seasonal', 'dev-config.html'), 'utf8');
    const block = /<!--preview-links:start-->\n([\s\S]*)\n<!--preview-links:end-->/.exec(page);
    ok(block, 'dev-config.html carries the generated links block');
    eq(block[1], drive.renderLinksHtml(catalog),
      'dev-config.html list equals the catalog rendering (no drift)');
    deep(catalog.preexisting.map((p) => p.link), [
      'https://mathachoo.com/test/addition-quest.html?inverse=add',
      'https://mathachoo.com/test/cancellation-quest.html?inverse=sub',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=fresh',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=stage4',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=naked',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=shift',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=caps',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=rotation',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=rival',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=sounds4',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=sounds5',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=digraph',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=placement',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=decode',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=decode-rival',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=decode-stage4',
      'https://mathachoo.com/test/reading-quest/reading-quest.html#v=1&kind=reading&scenario=decode-naked',
      'https://mathachoo.com/test/index.html#wordQuest=session',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=solve&op=add',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=solve&op=sub'],
      'pre-existing entries listed unchanged (inverse first, then the Word Quest prototype links, then the Any tap is good fresh Solve views)');
  }

  console.log(`quest-preview: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
