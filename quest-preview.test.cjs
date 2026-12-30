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
  deep(QP.parseFragment('#v=1&kind=super&op=add'),
    { kind: 'super', operation: 'addition', range: null, seed: 1, theme: null, stage: 'promise' },
    'parse super-add (the promise stage is the default)');
  deep(QP.parseFragment('#v=1&kind=super&op=sub&stage=dialog'),
    { kind: 'super', operation: 'cancellation', range: null, seed: 1, theme: null, stage: 'dialog' },
    'parse super-sub with the dialog stage');
  deep(QP.parseFragment('#v=1&stage=dialog&kind=super&op=add'),
    { kind: 'super', operation: 'addition', range: null, seed: 1, theme: null, stage: 'dialog' },
    'stage is honoured whatever order the keys arrive in');
  eq(QP.parseFragment('#v=1&kind=super'), null, 'super without op rejected');
  eq(QP.parseFragment('#v=1&kind=solve&op=add&stage=dialog'), null,
    'stage on a non-super kind rejected');
  eq(QP.parseFragment('#v=1&kind=super&op=add&stage=sideways'), null,
    'an unknown stage rejected');
  eq(QP.buildFragment({ kind: 'super', operation: 'addition' }, Profiles),
    '#v=1&kind=super&op=add', 'super-add canonical link (promise stage omitted)');
  eq(QP.buildFragment({ kind: 'super', operation: 'addition', stage: 'promise' }, Profiles),
    '#v=1&kind=super&op=add', 'an explicit promise stage is still the canonical short link');
  eq(QP.buildFragment({ kind: 'super', operation: 'cancellation', stage: 'dialog' }, Profiles),
    '#v=1&kind=super&op=sub&stage=dialog', 'super-sub dialog canonical link');
  deep(QP.parseFragment('#v=1&kind=landing&op=add&range=0-40'),
    { kind: 'landing', operation: 'addition', range: { lower: 0, upper: 40 }, seed: 1, theme: null },
    'parse landing-add with its range');
  deep(QP.parseFragment('#v=1&kind=landing&op=sub&range=0-50'),
    { kind: 'landing', operation: 'cancellation', range: { lower: 0, upper: 50 }, seed: 1, theme: null },
    'parse landing-sub with its range');
  eq(QP.parseFragment('#v=1&kind=landing'), null, 'landing without op rejected');
  eq(QP.buildFragment({ kind: 'landing', operation: 'addition',
      range: { lower: 0, upper: 40 } }, Profiles),
    '#v=1&kind=landing&op=add&range=0-40', 'landing-add canonical link');
  eq(QP.buildFragment({ kind: 'landing', operation: 'cancellation',
      range: { lower: 0, upper: 50 } }, Profiles),
    '#v=1&kind=landing&op=sub&range=0-50', 'landing-sub canonical link');
  deep(QP.parseFragment('#v=1&kind=inverse&op=add'),
    { kind: 'inverse', operation: 'addition', range: null, seed: 1, theme: null },
    'parse inverse-add');
  deep(QP.parseFragment('#v=1&kind=inverse&op=sub'),
    { kind: 'inverse', operation: 'cancellation', range: null, seed: 1, theme: null },
    'parse inverse-sub');
  eq(QP.parseFragment('#v=1&kind=inverse'), null, 'inverse without op rejected');
  eq(QP.parseFragment('#v=1&kind=inverse&op=add&stage=dialog'), null,
    'stage on the inverse kind rejected');
  eq(QP.buildFragment({ kind: 'inverse', operation: 'addition' }, Profiles),
    '#v=1&kind=inverse&op=add', 'inverse-add canonical link');
  eq(QP.buildFragment({ kind: 'inverse', operation: 'cancellation' }, Profiles),
    '#v=1&kind=inverse&op=sub', 'inverse-sub canonical link');
  deep(QP.parseFragment('#v=1&kind=pattern&op=add'),
    { kind: 'pattern', operation: 'addition', range: null, seed: 1, theme: null, stage: 'empty' },
    'parse pattern-add (the empty stage is the default)');
  deep(QP.parseFragment('#v=1&kind=pattern&op=sub&stage=stash'),
    { kind: 'pattern', operation: 'cancellation', range: null, seed: 1, theme: null, stage: 'stash' },
    'parse pattern-sub with the stash stage');
  deep(QP.parseFragment('#v=1&stage=stash&kind=pattern&op=add'),
    { kind: 'pattern', operation: 'addition', range: null, seed: 1, theme: null, stage: 'stash' },
    'pattern stage is honoured whatever order the keys arrive in');
  eq(QP.parseFragment('#v=1&kind=pattern'), null, 'pattern without op rejected');
  eq(QP.parseFragment('#v=1&kind=pattern&op=add&stage=dialog'), null,
    'the super dialog stage is not a pattern stage');
  eq(QP.parseFragment('#v=1&kind=super&op=add&stage=stash'), null,
    'the pattern stash stage is not a super stage');
  eq(QP.parseFragment('#v=1&kind=pattern&op=add&stage=sideways'), null,
    'an unknown pattern stage rejected');
  eq(QP.buildFragment({ kind: 'pattern', operation: 'addition' }, Profiles),
    '#v=1&kind=pattern&op=add', 'pattern-add canonical link (empty stage omitted)');
  eq(QP.buildFragment({ kind: 'pattern', operation: 'addition', stage: 'empty' }, Profiles),
    '#v=1&kind=pattern&op=add', 'an explicit empty stage is still the canonical short link');
  eq(QP.buildFragment({ kind: 'pattern', operation: 'cancellation', stage: 'stash' }, Profiles),
    '#v=1&kind=pattern&op=sub&stage=stash', 'pattern-sub stash canonical link');
  /* The inverse overlay config always satisfies
   * InverseQuest.allowed(): guided on, both operations on,
   * and — with QuestRange at hand, as the browser entry has
   * it — a range the inverse pool can form in, even when the
   * link names an infeasible one. */
  {
    const inv = QP.configFor(QP.parseFragment('#v=1&kind=inverse&op=sub'), Profiles);
    eq(inv.modes.guided, true, 'inverse config: guided on');
    deep(inv.operations, { addition: true, cancellation: true },
      'inverse config: both operations on');
    global.QuestRange = require('./quest-range.js');
    deep(QP.configFor(QP.parseFragment('#v=1&kind=inverse&op=sub&range=0-10'),
      Profiles).range, { lower: 0, upper: 20 },
      'inverse config: an infeasible named range falls back to the default');
    deep(QP.configFor(QP.parseFragment('#v=1&kind=inverse&op=sub&range=0-50'),
      Profiles).range, { lower: 0, upper: 50 },
      'inverse config: a feasible named range is honoured');
    delete global.QuestRange;
  }
  eq(QP.parseFragment('#v=1&kind=power&op=add&op=sub'), null, 'duplicate key rejected');
  eq(QP.parseFragment('#v=1&kind=power&op=add&bogus=1'), null, 'unknown key rejected');
  deep(QP.parseFragment('#v=1&kind=reset&range=0-5'),
    { kind: 'reset', operation: null, range: { lower: 0, upper: 5 }, seed: 1, theme: null },
    'reset with a named range parses');
  eq(QP.parseFragment(''), null, 'empty fragment is not a preview link');
  eq(QP.parseFragment('#theme=cars'), null, 'theme alone is not a preview link');
}

/* ---- pure session: kind=super commits a Super exercise ---- */
{
  const deps = {
    freshSession: require('./quest-progression.js').freshSession,
    createPatternState: require('./pattern-victories.js').createState,
    powerPair: () => null, rand: () => 0.5 };
  const built = QP.sessionFor(QP.parseFragment('#v=1&kind=super&op=sub'), deps);
  const active = built.session.journey.active;
  eq(active.kind, 'ordinary', 'super session: an ordinary-kind exercise');
  eq(active.mode, 'super', 'super session: committed with mode super');
  eq(active.operation, 'cancellation', 'super session: operation');
  deep({ a: active.a, b: active.b }, QP.SOLVE_PROBLEMS.cancellation,
    'super session: the fixed solve problem, made super');
  deep(active.range, { lower: 0, upper: 20 }, 'super session: default range');
  eq(built.pair, null, 'super session: no Power pair');
}

/* ---- pure session: kind=landing commits the landing problem ---- */
{
  const deps = {
    freshSession: require('./quest-progression.js').freshSession,
    createPatternState: require('./pattern-victories.js').createState,
    powerPair: () => null, rand: () => 0.5 };
  for (const [fragment, operation, range] of [
    ['#v=1&kind=landing&op=add&range=0-40', 'addition', { lower: 0, upper: 40 }],
    ['#v=1&kind=landing&op=sub&range=0-50', 'cancellation', { lower: 0, upper: 50 }]]) {
    const built = QP.sessionFor(QP.parseFragment(fragment), deps);
    const active = built.session.journey.active;
    eq(active.kind, 'ordinary', 'landing session: an ordinary-kind exercise');
    eq(active.mode, 'normal', 'landing session: committed in normal mode');
    eq(active.operation, operation, 'landing session: operation');
    deep({ a: active.a, b: active.b }, QP.LANDING_PROBLEMS[operation],
      'landing session: the fixed landing problem');
    deep(active.range, range, 'landing session: the range the link names');
    eq(built.pair, null, 'landing session: no Power pair');
  }
}

/* ---- pure session: kind=pattern commits the solve problem
 * with a standing pattern-play record ---- */
{
  const deps = {
    freshSession: require('./quest-progression.js').freshSession,
    createPatternState: require('./pattern-victories.js').createState,
    createPatternPlayState: require('./pattern-state.js').createState,
    powerPair: () => null, rand: () => 0.5 };
  for (const [fragment, operation, stage] of [
    ['#v=1&kind=pattern&op=add', 'addition', 'empty'],
    ['#v=1&kind=pattern&op=sub&stage=stash', 'cancellation', 'stash']]) {
    const built = QP.sessionFor(QP.parseFragment(fragment), deps);
    const active = built.session.journey.active;
    eq(active.kind, 'ordinary', 'pattern session: an ordinary-kind exercise');
    eq(active.mode, 'normal', 'pattern session: committed in normal mode');
    eq(active.operation, operation, 'pattern session: operation');
    deep({ a: active.a, b: active.b }, QP.SOLVE_PROBLEMS[operation],
      'pattern session: the fixed solve problem');
    const play = built.session.patternPlay;
    ok(!!play, 'pattern session: a pattern-play record stands');
    deep(play.proposal.core, ['worlds/octopus', 'celebrations/heart'],
      'pattern session: the seeded proposal');
    if (stage === 'empty') {
      deep(play.icons, ['worlds/octopus'],
        'pattern session (empty): one icon landed from an earlier win');
      eq(play.stash, null, 'pattern session (empty): no stash stands');
      eq(play.stashHeld, null, 'pattern session (empty): nothing held');
      eq(play.redoIcon, null, 'pattern session (empty): no redo held');
    } else {
      eq(play.stash, 'worlds/flame',
        'pattern session (stash): the pick stands for the exercise');
      deep(play.icons, [], 'pattern session (stash): nothing landed yet');
    }
    eq(built.pair, null, 'pattern session: no Power pair');
  }
}

/* ---- pure session: kind=inverse commits nothing ---- */
{
  const deps = {
    freshSession: require('./quest-progression.js').freshSession,
    createPatternState: require('./pattern-victories.js').createState,
    powerPair: () => null, rand: () => 0.5 };
  for (const fragment of ['#v=1&kind=inverse&op=add', '#v=1&kind=inverse&op=sub']) {
    const built = QP.sessionFor(QP.parseFragment(fragment), deps);
    eq(built.session.journey, undefined,
      'inverse session: no committed journey — the controllers seed ' +
      'the inverse scope from the overlay config themselves');
    eq(built.pair, null, 'inverse session: no Power pair');
  }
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

  /* ---- kind=landing: an ordinary exercise whose first
   * offered move lands a number exactly on a ten, silently ----
   * Each link commits its fixed landing problem in normal mode
   * with the range it names, so the page boots straight into
   * that operation's Solve view one click away from the
   * landing. (The click itself — offered move, resulting
   * numbers, and no jingle claim in storage — is driven in a
   * real browser by scripts/preview-playtest.cjs, scenarios
   * landing-add / landing-sub.) Entry-only: capture names no
   * landing state. */
  for (const [page, opKey, operation, range] of [
    ['addition-quest.html', 'add', 'addition', { lower: 0, upper: 40 }],
    ['cancellation-quest.html', 'sub', 'cancellation', { lower: 0, upper: 50 }]]) {
    const fragment = '#v=1&kind=landing&op=' + opKey +
      '&range=' + range.lower + '-' + range.upper;
    const loaded = await drive.loadGolden({ id: 'landing-' + opKey, page, kind: 'landing' },
      fragment);
    try {
      eq(loaded.previewActive, true, 'landing-' + opKey + ': preview active');
      const journey = loaded.records.session.journey;
      eq(journey.active.kind, 'ordinary', 'landing-' + opKey + ': ordinary exercise committed');
      eq(journey.active.mode, 'normal', 'landing-' + opKey + ': normal mode');
      eq(journey.active.operation, operation, 'landing-' + opKey + ': operation');
      deep({ a: journey.active.a, b: journey.active.b },
        QP.LANDING_PROBLEMS[operation],
        'landing-' + opKey + ': the fixed landing problem');
      deep(journey.active.range, range, 'landing-' + opKey + ': the named range');
      deep(loaded.records.config.range, range,
        'landing-' + opKey + ': parent config carries the named range');
      eq(loaded.game.d.body.classList.contains('pattern-entry'), false,
        'landing-' + opKey + ': not the pattern invitation');
      eq(loaded.capture, null,
        'landing-' + opKey + ': capture names no landing state (entry-only)');
      eq(loaded.sentinels.session, 'REAL-SESSION-SENTINEL',
        'landing-' + opKey + ': real session record untouched');
      eq(loaded.sentinels.config, 'REAL-CONFIG-SENTINEL',
        'landing-' + opKey + ': real parent config untouched');
    } finally { loaded.game.close(); }
  }

  /* ---- kind=super: a Super exercise, on the promise screen
   * or straight in its dialog ----
   * The Super Mystery state links: each commits the solve
   * kinds' fixed problem with mode 'super'. The promise-stage
   * link lands on the promise screen with the keypad
   * still closed; the dialog-stage link skips the promise and
   * lands in the Super keypad dialog itself (Back gone, Peek
   * and the card chest shown, the confirm key promising the
   * chest). Entry-only: capture names no Super state. */
  for (const [page, opKey, operation] of [
    ['addition-quest.html', 'add', 'addition'],
    ['cancellation-quest.html', 'sub', 'cancellation']]) {
    const promiseLoad = await drive.loadGolden(
      { id: 'super-' + opKey, page, kind: 'super' },
      '#v=1&kind=super&op=' + opKey);
    try {
      eq(promiseLoad.previewActive, true, 'super-' + opKey + ': preview active');
      const journey = promiseLoad.records.session.journey;
      eq(journey.active.kind, 'ordinary', 'super-' + opKey + ': ordinary-kind exercise');
      eq(journey.active.mode, 'super', 'super-' + opKey + ': committed Super mode');
      eq(journey.active.operation, operation, 'super-' + opKey + ': operation');
      deep({ a: journey.active.a, b: journey.active.b },
        QP.SOLVE_PROBLEMS[operation], 'super-' + opKey + ': the fixed problem');
      const d = promiseLoad.game.d;
      ok(d.body.classList.contains('super-hidden'),
        'super-' + opKey + ': objects hidden from the start');
      eq(d.querySelector('#super-promise').hidden, false,
        'super-' + opKey + ': lands on the promise screen');
      eq(d.querySelector('#keypad-sheet').hidden, true,
        'super-' + opKey + ': keypad still closed behind the promise');
      ok(d.querySelector('#super-promise-chest svg'),
        'super-' + opKey + ': the locked chest fills the promise');
      eq(promiseLoad.capture, null,
        'super-' + opKey + ': capture names no Super state (entry-only)');
      eq(promiseLoad.sentinels.session, 'REAL-SESSION-SENTINEL',
        'super-' + opKey + ': real session record untouched');
      eq(promiseLoad.sentinels.config, 'REAL-CONFIG-SENTINEL',
        'super-' + opKey + ': real parent config untouched');
    } finally { promiseLoad.game.close(); }
    const dialogLoad = await drive.loadGolden(
      { id: 'super-' + opKey + '-dialog', page, kind: 'super' },
      '#v=1&kind=super&op=' + opKey + '&stage=dialog');
    try {
      eq(dialogLoad.previewActive, true, 'super-' + opKey + '-dialog: preview active');
      const d = dialogLoad.game.d;
      ok(d.body.classList.contains('super-hidden'),
        'super-' + opKey + '-dialog: objects hidden from the start');
      eq(d.querySelector('#super-promise').hidden, true,
        'super-' + opKey + '-dialog: the promise is skipped');
      eq(d.querySelector('#keypad-sheet').hidden, false,
        'super-' + opKey + '-dialog: lands in the keypad dialog itself');
      eq(d.querySelector('#keypad-close').hidden, true,
        'super-' + opKey + '-dialog: Back is gone in the Super dialog');
      eq(d.querySelector('#keypad-peek').hidden, false,
        'super-' + opKey + '-dialog: Peek is shown in the Super dialog');
      eq(d.querySelector('#keypad-peek').previousElementSibling.id, 'keypad-close',
        'super-' + opKey + '-dialog: Peek sits in Back\u2019s seat at the card top');
      eq(d.querySelector('#keypad-peek').textContent.trim(), 'Peek',
        'super-' + opKey + '-dialog: Peek is just eyes + "Peek"');
      eq(d.querySelector('#keypad-super-chest').hidden, false,
        'super-' + opKey + '-dialog: the card chest is shown');
      eq(d.querySelector('#keypad-super-chest').previousElementSibling.id, 'keypad-peek',
        'super-' + opKey + '-dialog: the card chest sits below Peek, which is in the corner above it (Matt, 2026-12-29)');
      eq(d.querySelector('#keypad-super-chest').nextElementSibling.id, 'keypad-equation',
        'super-' + opKey + '-dialog: the card chest sits directly above the equation');
      ok(d.querySelector('#keypad-ok').classList.contains('super-confirm'),
        'super-' + opKey + '-dialog: the confirm key promises the chest');
      eq(dialogLoad.capture, null,
        'super-' + opKey + '-dialog: capture names no Super state (entry-only)');
    } finally { dialogLoad.game.close(); }
  }

  /* ---- kind=pattern: an exercise whose strip shows one
   * face of the strip return ----
   * The symmetric-return state links (2026-12-30): each
   * commits the solve kinds' fixed problem with a
   * pattern-play record already standing. The empty stage
   * (the default) leaves the current slot unresolved — one
   * icon landed, nothing stashed or held — so the strip
   * shows the empty circle beside the Redo return; the
   * stash stage stands a pick for the exercise, so the
   * strip shows the pending circle beside the Undo return.
   * Entry-only: capture names no pattern state. */
  for (const [page, opKey, operation] of [
    ['addition-quest.html', 'add', 'addition'],
    ['cancellation-quest.html', 'sub', 'cancellation']]) {
    const emptyLoad = await drive.loadGolden(
      { id: 'pattern-redo-' + opKey, page, kind: 'pattern' },
      '#v=1&kind=pattern&op=' + opKey);
    try {
      eq(emptyLoad.previewActive, true, 'pattern-' + opKey + ': preview active');
      const journey = emptyLoad.records.session.journey;
      eq(journey.active.kind, 'ordinary', 'pattern-' + opKey + ': ordinary exercise committed');
      eq(journey.active.mode, 'normal', 'pattern-' + opKey + ': normal mode');
      eq(journey.active.operation, operation, 'pattern-' + opKey + ': operation');
      deep({ a: journey.active.a, b: journey.active.b },
        QP.SOLVE_PROBLEMS[operation], 'pattern-' + opKey + ': the fixed problem');
      const play = emptyLoad.records.session.patternPlay;
      deep(play.icons, ['worlds/octopus'],
        'pattern-' + opKey + ': one icon landed from an earlier win');
      eq(play.stash, null, 'pattern-' + opKey + ': no stash stands');
      eq(play.stashHeld, null, 'pattern-' + opKey + ': nothing held');
      eq(play.redoIcon, null, 'pattern-' + opKey + ': no redo held');
      const d = emptyLoad.game.d;
      eq(d.body.classList.contains('pattern-entry'), false,
        'pattern-' + opKey + ': on the exercise, not in a visit');
      const strip = d.getElementById('quest-pattern-strip');
      eq(strip.hidden, false,
        'pattern-' + opKey + ': the strip stands for the unresolved slot');
      ok(d.querySelector('#quest-pattern-strip .pattern-play-slot'),
        'pattern-' + opKey + ': the empty circle rides the strip');
      eq(d.querySelector('#quest-pattern-strip .pattern-play-pending-icon'), null,
        'pattern-' + opKey + ': no pending piece rides the circle');
      const redoBtn = d.querySelector('#quest-pattern-strip .pattern-play-undo');
      ok(!!redoBtn, 'pattern-' + opKey + ': the strip carries the return');
      eq(redoBtn.dataset.mode, 'redo',
        'pattern-' + opKey + ': the return wears the Redo face');
      eq(redoBtn.dataset.surface, 'strip',
        'pattern-' + opKey + ': the Redo is the strip surface');
      eq(redoBtn.querySelector('.pattern-play-undo-label').textContent, 'Redo',
        'pattern-' + opKey + ': the button says Redo');
      eq(emptyLoad.capture, null,
        'pattern-' + opKey + ': capture names no pattern state (entry-only)');
      eq(emptyLoad.sentinels.session, 'REAL-SESSION-SENTINEL',
        'pattern-' + opKey + ': real session record untouched');
      eq(emptyLoad.sentinels.config, 'REAL-CONFIG-SENTINEL',
        'pattern-' + opKey + ': real parent config untouched');
    } finally { emptyLoad.game.close(); }
    const stashLoad = await drive.loadGolden(
      { id: 'pattern-undo-' + opKey, page, kind: 'pattern' },
      '#v=1&kind=pattern&op=' + opKey + '&stage=stash');
    try {
      eq(stashLoad.previewActive, true, 'pattern-stash-' + opKey + ': preview active');
      const play = stashLoad.records.session.patternPlay;
      eq(play.stash, 'worlds/flame',
        'pattern-stash-' + opKey + ': the pick stands for the exercise');
      deep(play.icons, [], 'pattern-stash-' + opKey + ': nothing landed yet');
      const d = stashLoad.game.d;
      eq(d.body.classList.contains('pattern-entry'), false,
        'pattern-stash-' + opKey + ': on the exercise, not in a visit');
      ok(d.querySelector('#quest-pattern-strip .pattern-play-pending-icon'),
        'pattern-stash-' + opKey + ': the pending piece rides its circle');
      const undoBtn = d.querySelector('#quest-pattern-strip .pattern-play-undo');
      ok(!!undoBtn, 'pattern-stash-' + opKey + ': the strip carries the return');
      eq(undoBtn.dataset.mode, 'undo',
        'pattern-stash-' + opKey + ': the return wears the Undo face');
      eq(undoBtn.dataset.surface, 'strip',
        'pattern-stash-' + opKey + ': the Undo is the strip surface');
      eq(undoBtn.querySelector('.pattern-play-undo-label').textContent, 'Undo',
        'pattern-stash-' + opKey + ': the button says Undo');
      eq(stashLoad.capture, null,
        'pattern-stash-' + opKey + ': capture names no pattern state (entry-only)');
      eq(stashLoad.sentinels.session, 'REAL-SESSION-SENTINEL',
        'pattern-stash-' + opKey + ': real session record untouched');
      eq(stashLoad.sentinels.config, 'REAL-CONFIG-SENTINEL',
        'pattern-stash-' + opKey + ': real parent config untouched');
    } finally { stashLoad.game.close(); }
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
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=inverse&op=add',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=inverse&op=sub',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=fresh',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=stage4',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=naked',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=shift',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=caps',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rotation',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=rival',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=sounds4',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=sounds5',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=digraph',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=cake-middle',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=sun-middle',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=hammer-final',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=pig-middle',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=placement',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-rival',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-stage4',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-naked',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=decode-sun',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=alpha',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=arrival',
      'https://mathachoo.com/test/word-quest.html#v=1&kind=reading&scenario=robot',
      'https://mathachoo.com/test/index.html#wordQuest=session',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=solve&op=add',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=solve&op=sub',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=super&op=add',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=super&op=sub',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=super&op=add&stage=dialog',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=super&op=sub&stage=dialog',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=landing&op=add&range=0-40',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=landing&op=sub&range=0-50',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=pattern&op=add',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=pattern&op=sub',
      'https://mathachoo.com/test/addition-quest.html#v=1&kind=pattern&op=add&stage=stash',
      'https://mathachoo.com/test/cancellation-quest.html#v=1&kind=pattern&op=sub&stage=stash',
      ...['fresh', 'decode', 'tens', 'decode-tens', 'arrival', 'arrival-question', 'fresh']
        .map((s) => 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=' + s),
      'https://mathachoo.com/test/index.html#countQuest=session',
      ...['zero', 'decode-zero', 'ribbon-zero', 'ribbon-47', 'decode-ribbon',
        'preview', 'preview-zero', 'decode-preview']
        .map((s) => 'https://mathachoo.com/test/count-quest.html#v=1&kind=counting&scenario=' + s),
      ...['circle', 'square', 'triangle', 'rectangle', 'oval', 'diamond', 'heart', 'star', 'pentagon']
        .flatMap((s) => ['find-shape', 'find-name'].map((d) => 'https://mathachoo.com/test/shape-quest.html#v=1&kind=shapes&shape=' + s + '&dir=' + d))],
      'pre-existing entries listed unchanged (inverse first, then the Word Quest prototype links, then the Any tap is good fresh Solve views, then the Super Mystery promise/dialog links, then the landing-on-a-ten links, then the Count Solve links, then the Shape Solve links)');
  }

  /* ---- kind=inverse: the inverse-quest bridge ----
   * inverse-quest.js reads the validated spec from
   * quest-preview-early.js (loaded ahead of it on the pages);
   * stand the spec in before the module runs, exactly where
   * the real script order puts it. (These pins live here, not
   * in inverse-quest.test.cjs: that file sits one line under
   * its size cap, with no room for a new block.) */
  {
    const { JSDOM } = require('jsdom');
    const readSrc = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
    const inverseSource = readSrc('inverse-quest.js');
    const celebrationSource = readSrc('quest-celebration.js');
    const bridge = (page, urlPath, spec) => {
      const dom = new JSDOM(readSrc(page),
        { url: 'https://mathachoo.com' + urlPath, runScripts: 'outside-only' });
      const w = dom.window;
      w.QuestGeometry = require('./quest-geometry.js');
      w.QuestRange = require('./quest-range.js');
      w.CountingPlan = require('./counting-plan.js');
      w.CountingPresentation = require('./counting-presentation.js');
      w.QuestProfiles = Profiles;
      if (spec) w.QuestPreviewEarly = { spec };
      w.eval(celebrationSource); w.eval(inverseSource);
      return w;
    };
    const S = (kind, operation) => ({ kind, operation, range: null, seed: 1, theme: null });
    const cases = [
      ['cancellation-quest.html', S('inverse', 'cancellation'), true, '&inverse=sub'],
      ['addition-quest.html', S('inverse', 'addition'), true, '&inverse=add'],
      ['cancellation-quest.html', S('inverse', 'addition'), false, ''],
      ['cancellation-quest.html', S('solve', 'cancellation'), false, '']];
    for (const [page, spec, want, query] of cases) {
      const w = bridge(page, '/test/' + page, spec);
      eq(w.InverseQuest.preview, want, `bridge ${spec.kind}/${spec.operation} on ${page}: preview`);
      eq(w.InverseQuest.first, want, `bridge ${spec.kind}/${spec.operation} on ${page}: first`);
      if (want) eq(w.InverseQuest.query, query, 'bridge: the query converges to the first key');
      w.close();
    }
    const prod = bridge('cancellation-quest.html', '/cancellation-quest.html',
      S('inverse', 'cancellation'));
    eq(prod.InverseQuest.preview, false, 'bridge: a production pathname ignores a spec');
    prod.close();
  }

  console.log(`quest-preview: ${checks} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
