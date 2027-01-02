/* Quest Preview — state links for testing, /test/ Solve pages only.
 *
 * A preview link carries the game's initial state in its fragment
 * (human-readable key=value pairs, format version v=1). The link is
 * the source of truth exactly once, at load: it is decoded into an
 * isolated, in-memory storage overlay seeded with a parent config
 * and a session record in the game's own snapshot format (the
 * quest-progression state record the controllers already persist),
 * so the real journey / session / durable storage of the browser
 * is never read or written by a preview page. Any state dimension
 * the link does not name takes the defined default (the profile's
 * defaultConfig and a fresh session), never leftover browser
 * storage. After entry the state evolves freely in the overlay
 * and NEVER writes back to the link; a new link is made from a
 * state only by the explicit QuestPreview.capture() call.
 *
 * Production pathnames ignore the fragment entirely: the module
 * returns before touching storage, config or the RNG.
 *
 * The fragment is parsed earlier still, by quest-preview-early.js
 * (loaded ahead of adult-nav.js): a fresh arrival on a quest page
 * is bounced to the landing gate by adult-nav unless it carries a
 * Play marker, a journey in progress, an inverse preview — or a
 * valid preview spec, which the early module exposes in time for
 * that bounce to exempt it. This module consumes the early spec
 * and installs the overlay at its own load point, ahead of the
 * controllers.
 *
 * Phase 1 kinds: `reset` (the defined defaults; its canonical
 * link is the empty fragment) and `power` (a committed Power of
 * Ten lesson, drawn through PowerOfTen.powerPair — the same
 * planner the lesson scheduler uses — from the range the link
 * carries; an infeasible range falls back to ordinary play and
 * consumes nothing, exactly like a due lesson the range cannot
 * form). The scenario catalog built on this module lives in
 * preview-catalog.json; scripts/preview-regenerate.cjs rebuilds
 * its golden links from real app execution.
 *
 * Added 2026-12-27 (the "Any tap is good." state links): kind
 * `solve` — a committed ordinary exercise with one fixed
 * problem per operation (SOLVE_PROBLEMS below), seeded as the
 * journey's active record in the game's own format, so the
 * link drops straight into a fresh Solve view of that
 * operation instead of the session's opening pattern
 * invitation. Solve is an entry-only kind: captureFragment
 * still names only fresh and Power states, so a mid-play
 * capture returns null rather than an almost-link, exactly as
 * before.
 *
 * Added 2026-12-28 (the Super Mystery promise screen): kind
 * `super` — the solve kinds' fixed problem committed with
 * mode 'super', so the link drops straight into a Super
 * exercise. Its `stage` key names the surface the link lands
 * on: `promise` (the default; the promise screen) or
 * `dialog` (the keypad dialog itself, promise skipped).
 * Entry-only like solve.
 *
 * Added 2026-12-28 (landing on a ten): kind `landing` — an
 * ordinary exercise whose FIRST offered move lands a number
 * exactly on a ten without composing or splitting one
 * (LANDING_PROBLEMS below), so the silent moment a landing
 * gets today — no move jingle at all — can be dropped into
 * and triggered by hand, for both operations. Entry-only
 * like solve.
 *
 * Added 2026-12-29 (the inverse pair as a state link): kind
 * `inverse` — the guided inverse-pair lesson itself. The
 * query form (?inverse=add|sub) is NOT a state link: its gate
 * exemption asks InverseQuest.allowed() of the DEVICE's saved
 * config, so a cold arrival bounces to the landing gate
 * whenever that config turns guided challenges off, enables
 * only one operation, carries an unresolved legacy row, or
 * names a range the inverse pool cannot form in (a maximum
 * of 10 empties it) — exactly the profiles a parent testing
 * on their own phone is likely to have. The fragment form
 * seeds this module's overlay instead: configFor's forced
 * guided + both-operations config always satisfies allowed(),
 * inverse-quest.js reads the validated spec from
 * quest-preview-early.js (loaded ahead of it) and treats the
 * arrival as the lesson's first stage, and the controllers
 * direct-mount the pair from that overlay config, exactly as
 * a query arrival does from an allowed saved config. No
 * session record is seeded: the lesson's journey lives in
 * the overlay at the inverse scope the controllers already
 * use. Entry-only like solve: capture never names it.
 *
 * Added 2026-12-30 (the symmetric strip return): kind
 * `pattern` — the solve kinds' fixed problem committed with
 * a pattern-play record already standing, so the exercise
 * strip shows one face of the strip's return. Its `stage`
 * key names the slot's state: `empty` (the default — the
 * exercise's pattern visit was left without a pick: one
 * icon landed from an earlier win, the current slot's
 * circle empty beside the Redo return) or `stash` (a pick
 * stands for the current exercise: the pending circle and
 * the Undo return beside it). Entry-only like solve.
 *
 * Added 2026-12-30 (the Solve Planner states): kind
 * `planner` — a Solve plan record (solve-session's own
 * format) seeded into the overlay with the unified planner
 * already standing at a named state, built by driving a
 * real SolvePlanner through its own deals (planFor below),
 * so the seeded state is one the dealer itself can reach.
 * Its `stage` key names the state: `lesson` (the default —
 * a Power lesson for the link's operation is the standing
 * deal: finish the exercise on screen, press Next, and the
 * planner's directive raises the lesson on this page),
 * `pair` (an Inverse pair's first half is the standing
 * deal: Next plants the pair request, and the pair itself
 * starts after the following completion), or `due` (the
 * link's operation has never been served and its first
 * service stands at the coverage deadline's edge — the
 * window's last slots, where only deadline pressure can
 * have brought it).
 * Entry-only like solve: capture never names it.
 *
 * Added 2026-12-31 (the solved-standing link): kind
 * `solved` — a fixed ordinary exercise that stands
 * COMPLETED, its session record a genuine committed win
 * with its presentation outstanding, re-presented on boot
 * by the win-replay path. Its seeding lives in
 * quest-preview-solved.js (split at the size cap).
 * Entry-only like solve.
 */
(function (root) {
  'use strict';

  /* The fragment parser lives in quest-preview-early.js, single
   * source: it must run before adult-nav.js's entry bounce, several
   * script blocks ahead of this module, so it ships as its own
   * dependency-free file and this module consumes its result —
   * in the browser from root.QuestPreviewEarly, in Node via
   * require. Without it there is no preview: this module exports
   * nothing and installs nothing rather than parsing twice. */
  var Early = root.QuestPreviewEarly ||
    (typeof require === 'function' ? require('./quest-preview-early.js') : null);
  if (!Early) return;
  /* The solved kind's seeding (quest-preview-solved.js): a
   * missing module disables only that kind, at its branch. */
  var Solved = root.QuestPreviewSolved ||
    (typeof require === 'function' ? require('./quest-preview-solved.js') : null);

  var VERSION = Early.VERSION;
  var DEFAULT_SEED = Early.DEFAULT_SEED;
  var OPERATION_KEYS = Early.OPERATION_KEYS;
  var parseFragment = Early.parseFragment;

  /* Deterministic RNG (mulberry32, the harness's seeded draw):
   * a preview draw must be reproducible from the link alone. */
  function mulberry32(seed) {
    var state = (seed === undefined ? DEFAULT_SEED : seed) >>> 0;
    return function () {
      state = (state + 0x6D2B79F5) >>> 0;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rangeText(range) { return range.lower + '-' + range.upper; }
  function sameRange(a, b) { return a && b && a.lower === b.lower && a.upper === b.upper; }

  function defaultRange(Profiles) {
    var config = Profiles && Profiles.defaultConfig ? Profiles.defaultConfig() : null;
    return config && config.range
      ? { lower: config.range.lower, upper: config.range.upper }
      : { lower: 0, upper: 20 };
  }
  /* The preview space's declared world (theme-consistency
   * redesign, 2027-01-01): state links are world-silent — the
   * fragment theme parameter is DELETED, a theme input like
   * any other — so the overlay config this module seeds
   * dresses preview pages in this one declared world, and a
   * captured link can never name another. Parental Settings
   * remains the only source of truth on real pages; the
   * preview overlay is a sealed test space, registered in the
   * theme exception registry. */
  var PREVIEW_THEME = 'cars';

  /* The canonical fragment for a spec: keys in one fixed order,
   * defaults omitted. The reset spec at defaults is the empty
   * fragment — capturing an untouched reset state yields no
   * fragment at all. */
  /* Kinds whose link names an operation. */
  var OP_KINDS = { power: true, solve: true, super: true, landing: true, inverse: true, pattern: true, planner: true, solved: true };

  /* The trailing optional keys, in canonical order: range,
   * seed — each present only when it differs from the defined
   * default. (No theme key exists: links are world-silent.) */
  function pushOptionalParts(parts, spec, range, isDefaultRange, Profiles) {
    if (!isDefaultRange) parts.push('range=' + rangeText(range));
    if (spec.seed && spec.seed !== DEFAULT_SEED) parts.push('seed=' + spec.seed);
  }

  /* The stage a canonical fragment names, or null: each
   * staged kind omits its default stage (super's promise,
   * pattern's empty, planner's lesson) and names the rest. */
  function stagePart(spec) {
    if (spec.kind === 'super' && spec.stage === 'dialog') return 'dialog';
    if (spec.kind === 'pattern' && spec.stage === 'stash') return 'stash';
    if (spec.kind === 'planner' && spec.stage && spec.stage !== 'lesson') {
      return spec.stage;
    }
    return null;
  }

  function buildFragment(spec, Profiles) {
    if (!spec || !spec.kind) return '';
    var range = spec.range || defaultRange(Profiles);
    var isDefaultRange = sameRange(range, defaultRange(Profiles));
    if (spec.kind === 'reset' && isDefaultRange) return '';
    var parts = ['v=' + VERSION, 'kind=' + spec.kind];
    if (OP_KINDS[spec.kind]) parts.push('op=' + OPERATION_KEYS[spec.operation]);
    var stage = stagePart(spec);
    if (stage) parts.push('stage=' + stage);
    pushOptionalParts(parts, spec, range, isDefaultRange, Profiles);
    return '#' + parts.join('&');
  }

  /* Parent config for a spec: the profile default, with only the
   * dimensions the link names overridden. Guided challenges are
   * on (a Power lesson requires them) and both operations are
   * enabled, so a link's operation is never vetoed by a leftover
   * stored config; in the preview space the link IS the config. */
  function configFor(spec, Profiles) {
    var config = Profiles && Profiles.defaultConfig
      ? JSON.parse(JSON.stringify(Profiles.defaultConfig())) : {
          version: 2, operations: { addition: true, cancellation: true },
          modes: { guided: true, free: true }, independentAnswers: true,
          soundAllowed: true, theme: PREVIEW_THEME, range: { lower: 0, upper: 20 } };
    if (spec.range) config.range = { lower: spec.range.lower, upper: spec.range.upper };
    if (spec.kind === 'inverse' && spec.range) {
      /* The inverse pair is fixed and its pool is narrow
       * (quest-range.js inversePool): a named range the pool
       * cannot form in leaves InverseQuest.allowed() false, so
       * the link would land on ordinary play instead of the
       * board it names. The link's promise is the board, so an
       * infeasible named range falls back to the default range
       * the config already carries; a feasible one is honoured.
       * The check rides QuestRange where it is at hand (the
       * browser entry, which loads after quest-range.js); the
       * pure Node path keeps the named range untouched. */
      var Range = root.QuestRange ||
        (typeof globalThis !== 'undefined' ? globalThis.QuestRange : null);
      if (Range && Range.inversePool &&
          !Range.inversePool(config.range).length) {
        var seeded = Profiles && Profiles.defaultConfig
          ? Profiles.defaultConfig().range : { lower: 0, upper: 20 };
        config.range = { lower: seeded.lower, upper: seeded.upper };
      }
    }
    config.theme = PREVIEW_THEME;
    config.operations = { addition: true, cancellation: true };
    config.modes = { guided: true, free: true };
    return config;
  }

  /* The fixed problem each kind=solve link commits, per
   * operation: legal in the default 0-20 range (answer never
   * above the maximum) and long enough that a first move does
   * not finish it, so the after-first-move state is reachable
   * from the same link. */
  var SOLVE_PROBLEMS = {
    addition: { a: 12, b: 7 },
    cancellation: { a: 17, b: 6 }
  };


  /* The fixed problem each kind=landing link commits, per
   * operation, and the first offered move that makes it a
   * landing (verified against the move engines and both
   * controllers' jingle predicates):
   * - addition 20 + 15 (link range 0-40): "Move 10" transfers
   *   an intact ten, destination 20 -> 30, source 15 -> 5.
   *   Ten in One needs a compose-of-ones grouping event on
   *   the destination; an intact-ten move produces none (the
   *   addition controller names 20 -> 30 as its example), so
   *   the landing is silent.
   * - cancellation 44 - 26 (link range 0-50): "Cancel 4"
   *   (the engines' L10 offer) lands the top 44 -> 40, bottom
   *   26 -> 22. Still Ten needs a decompose grouping event —
   *   ones cancel inside their decades on both sides, no ten
   *   opens — and Here to Stay needs the remaining-to-cancel
   *   to end on whole tens, which 22 is not, so the landing
   *   is silent. (The lookalike 44 - 41 / cancel 1 lands the
   *   BOTTOM on 40 and DOES earn Here to Stay, so it is
   *   deliberately not the scenario.)
   * Each problem is legal in its link's range (starting
   * numbers and answer both within it) and the landing move
   * does not finish the exercise, so play continues past the
   * moment in silence. */
  var LANDING_PROBLEMS = {
    addition: { a: 20, b: 15 },
    cancellation: { a: 44, b: 26 }
  };

  /* The pattern-play record a kind=pattern link stands on
   * the seeded session (pattern-play's own state shape,
   * built through its factory so the seed cannot drift
   * from the model): one generated proposal, then the
   * stage's slot state. stage=empty: one icon landed from
   * an earlier win and the current slot stands unresolved
   * — nothing stashed, nothing held — so the strip shows
   * the empty circle beside the Redo return. stage=stash:
   * a pick stands for the current exercise, made under a
   * visit key no live visit can reuse, so the strip shows
   * the pending circle beside the Undo return. */
  function seedPatternPlay(spec, deps) {
    var play = deps.createPatternPlayState();
    play.proposal = { core: ['worlds/octopus', 'celebrations/heart'],
      source: 'generated' };
    play.proposalCount = 1;
    play.lastProposalKey = 'worlds/octopuscelebrations/heart';
    if (spec.stage === 'stash') {
      play.stash = 'worlds/flame';
      play.lastPickVisit = 'preview:pattern';
    } else {
      play.icons = ['worlds/octopus'];
    }
    return play;
  }

  /* Session record (the game's own snapshot format) for a spec.
   * For kind=power the lesson pair is drawn by the injected
   * powerPair planner; when it cannot form a pair in the range,
   * pair is null and the session is an ordinary fresh one — the
   * documented fallback. For kind=solve the fixed problem is
   * committed as the journey's active ordinary exercise, in the
   * same record shape the progression planner itself writes.
   * deps: { freshSession, createPatternState, powerPair, rand,
   * createPatternPlayState (kind=pattern only),
   * commitSolved (kind=solved only) }. */
  function sessionFor(spec, deps) {
    var session = deps.freshSession(false);
    session.pattern = deps.createPatternState();
    var pair = null;
    if (spec.kind === 'solve' || spec.kind === 'super' ||
        spec.kind === 'landing' || spec.kind === 'pattern') {
      /* One committed fixed problem (SOLVE_PROBLEMS; the
       * landing kind's own LANDING_PROBLEMS): solve and landing
       * in normal mode, Super with mode 'super' — the page
       * boots straight into the Super Mystery, on the promise
       * screen or (stage=dialog) in the keypad dialog itself;
       * applySuperToCurrentProblem reads the stage off the
       * spec. Entry-only, like solve: capture names none. */
      var problem = spec.kind === 'landing'
        ? LANDING_PROBLEMS[spec.operation] : SOLVE_PROBLEMS[spec.operation];
      var solveRange = spec.range || { lower: 0, upper: 20 };
      session.journey = {
        sessionId: 'preview', nextId: 2,
        active: { id: 'preview:1', kind: 'ordinary', operation: spec.operation,
          a: problem.a, b: problem.b,
          mode: spec.kind === 'super' ? 'super' : 'normal',
          range: { lower: solveRange.lower, upper: solveRange.upper },
          choice: null, assisted: false },
        obligation: null, reservation: null, presentation: null,
        reservationOperation: spec.operation === 'addition' ? 'cancellation' : 'addition' };
      session.nextOrdinaryOperation = spec.operation;
    }
    if (spec.kind === 'pattern' && deps.createPatternPlayState) {
      session.patternPlay = seedPatternPlay(spec, deps);
    }
    if (spec.kind === 'solved') {
      /* The solved kind's seeding is quest-preview-solved.js's. */
      if (!Solved) throw new Error('kind=solved: quest-preview-solved.js did not load');
      session = Solved.seedSession(session, spec, deps.commitSolved, deps.rand);
    }
    if (spec.kind === 'power') {
      pair = deps.powerPair(spec.operation, { a: 0, b: 0 },
        spec.range || { lower: 0, upper: 20 }, { rand: deps.rand });
      if (pair) {
        var op = spec.operation, range = spec.range || { lower: 0, upper: 20 };
        session.wins = 2;
        session.dueIn = 0;
        session.journey = {
          sessionId: 'preview', nextId: 2,
          active: { id: 'preview:1', kind: 'power', operation: op,
            a: pair.problem.a, b: pair.problem.b, mode: null,
            range: { lower: range.lower, upper: range.upper },
            choice: null, assisted: false },
          obligation: { kind: 'power', operation: op,
            problem: { operation: op, a: pair.problem.a, b: pair.problem.b },
            transfer: { operation: op, a: pair.transfer.a, b: pair.transfer.b },
            range: { lower: range.lower, upper: range.upper } },
          reservation: null, presentation: null,
          reservationOperation: op === 'addition' ? 'cancellation' : 'addition' };
        session.nextOrdinaryOperation = op;
        session.operationRun = { operation: op, count: 1 };
      }
    }
    return { session: session, pair: pair };
  }

  /* The Solve plan record a kind=planner link seeds
   * (solve-session's own format, the planner branch of
   * begin): an all-enabled configuration driven through a
   * real planner's own deals until the standing deal IS the
   * stage the link names, so the seeded state is one the
   * dealer itself reaches — never a hand-assembled snapshot.
   * `due` is the only stage a single drive may miss (the
   * operation's first service can land well before its
   * deadline), so the drive retries under derived seeds,
   * deterministically from the link's seed. deps:
   * { createPlanner, deriveTable,
   * guidedEligibility(range, operations) }. */
  function planFor(spec, deps) {
    var range = spec.range || { lower: 0, upper: 20 };
    var elig = deps.guidedEligibility(range, ['addition', 'cancellation']);
    var baseCfg = {
      mathOperations: ['addition', 'cancellation'],
      countOperations: ['encoding', 'decoding'],
      wordOperations: ['encoding', 'decoding'],
      shapesOperations: ['find-shape', 'find-name'],
      guided: true, powerEligible: !!elig.power,
      pairEligible: !!elig.pair, superEnabled: true };
    var type = spec.operation === 'addition' ? 'add' : 'sub';
    var window = deps.deriveTable(baseCfg).window;
    function captured(deal, planner) {
      if (!deal) return false;
      if (spec.stage === 'pair') {
        return deal.kind === 'pair-1' && deal.operation === spec.operation;
      }
      if (spec.stage === 'due') {
        /* The first service standing at the deadline's edge:
         * the coverage window's last two slots (with every
         * subject on the window is 14), where only deadline
         * pressure — not the ledger — can have brought it. */
        return deal.type === type && deal.slot >= window - 1 &&
          planner.snapshot().served[type] === 1;
      }
      return deal.kind === 'lesson' && deal.operation === spec.operation;
    }
    for (var attempt = 0; attempt < 200; attempt++) {
      var cfg = Object.assign({}, baseCfg,
        { rng: mulberry32(spec.seed * 1000 + attempt) });
      var planner = deps.createPlanner(cfg);
      var deal = null;
      for (var i = 0; i < 40 && !captured(deal, planner); i++) {
        deal = planner.deal();
      }
      if (!captured(deal, planner)) continue;
      return {
        v: 1, subjects: ['numbers', 'counting', 'words', 'shapes'],
        turn: deal.slot - 1,
        mathPage: spec.operation === 'cancellation'
          ? 'cancellation-quest.html' : 'addition-quest.html',
        theme: PREVIEW_THEME,
        wordMode: 'encoding', wordSnapshot: null, pendingWord: false,
        countMode: 'encoding', countSnapshot: null, pendingCount: false,
        shapesSnapshot: null, pendingShapes: false,
        planner: { cfg: baseCfg, state: planner.snapshot() },
        deal: deal };
    }
    return null;
  }

  /* Capture: derive the canonical fragment from a live config +
   * session record pair (the same records the game persists).
   * A fresh untouched record pair captures to the empty link; a
   * committed Power lesson (active or obligation) captures to
   * its power link. Anything else is a mid-play state Phase 1
   * does not name: capture returns null rather than a link that
   * would only almost reproduce it. */
  function committedPower(session) {
    var journey = (session && session.journey) || {};
    if (journey.active && journey.active.kind === 'power') return journey.active;
    if (journey.obligation && journey.obligation.kind === 'power') {
      return journey.obligation;
    }
    return null;
  }
  function isFreshSession(session) {
    var journey = (session && session.journey) || {};
    return !session.wins && !(session.collection && session.collection.length) &&
      !journey.active && !journey.obligation && !journey.reservation &&
      !journey.presentation;
  }
  function captureFragment(input, Profiles) {
    var config = input.config, session = input.session;
    if (!config || !session) return null;
    var power = committedPower(session);
    var range = config.range || defaultRange(Profiles);
    if (!power) {
      if (!isFreshSession(session)) return null;
      if (sameRange(range, defaultRange(Profiles))) return '';
      return buildFragment({ kind: 'reset', range: range }, Profiles);
    }
    return buildFragment({ kind: 'power', operation: power.operation,
      range: range, seed: input.seed }, Profiles);
  }

  /* In-memory Storage stand-in: the preview overlay. Seeded with
   * exactly the records the link names; every other key reads as
   * absent, so no dimension can leak in from real storage. */
  function createOverlayStorage(seed) {
    var map = new Map();
    for (var key of Object.keys(seed || {})) map.set(key, String(seed[key]));
    return {
      get length() { return map.size; },
      key: function (i) { var keys = [...map.keys()]; return i < keys.length ? keys[i] : null; },
      getItem: function (k) { k = String(k); return map.has(k) ? map.get(k) : null; },
      setItem: function (k, v) { map.set(String(k), String(v)); },
      removeItem: function (k) { map.delete(String(k)); },
      clear: function () { map.clear(); },
      _map: map };
  }

  var api = { VERSION: VERSION, DEFAULT_SEED: DEFAULT_SEED,
    SOLVE_PROBLEMS: SOLVE_PROBLEMS, LANDING_PROBLEMS: LANDING_PROBLEMS,
    SOLVED_PROBLEMS: Solved ? Solved.SOLVED_PROBLEMS : null,
    mulberry32: mulberry32, parseFragment: parseFragment,
    buildFragment: buildFragment, configFor: configFor,
    sessionFor: sessionFor, planFor: planFor,
    captureFragment: captureFragment,
    createOverlayStorage: createOverlayStorage, active: false, spec: null };
  root.QuestPreview = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  /* ---- Browser entry: /test/ Solve pages only ---- */
  var location = root.location;
  if (!location || !root.document) return;
  var page = /^\/test\/(addition|cancellation)-quest(?:\.html)?$/.exec(location.pathname || '');
  if (!page) return;
  /* The early module already validated this page's fragment; its
   * spec is the one the entry bounce exempted, so it is the spec
   * installed here. The fallback parse covers only a page where
   * the early script itself failed to load. */
  var spec = Early.spec || parseFragment(location.hash || '');
  if (!spec) return;
  var Profiles = root.QuestProfiles;
  var Progression = root.QuestProgression;
  var Power = root.PowerOfTen;
  var PV = root.PatternVictories;
  var PatternState = root.PatternState;
  if (!Profiles || !Progression || !Power || !PV || !PatternState) return;

  var rand = mulberry32(spec.seed);
  var built = sessionFor(spec, {
    freshSession: function (gentle) { return Progression.freshSession(gentle); },
    createPatternState: function () { return PV.createState(); },
    createPatternPlayState: function () { return PatternState.createState(); },
    powerPair: function (op, prev, range, opts) {
      return Power.powerPair(op, prev, range, opts); },
    /* kind=solved's committer: quest-preview-solved.js's
     * commitSession over this page's real progression
     * modules (the victory ledger, the progression committer
     * and the Power module's stampFor). */
    commitSolved: function (input) {
      return Solved.commitSession({ Progression: Progression, ledger: PV,
        stampFor: Power.stampFor, patternPlay: root.PatternPlay || null }, input);
    },
    rand: rand });
  var config = configFor(spec, Profiles);
  var sessionScope = 'counting-worlds:' + Profiles.storageKeyFor(location.pathname) + ':default';
  var configKey = Profiles.configStorageKeyFor(location.pathname);
  var seedRecords = {};
  seedRecords[sessionScope] = JSON.stringify(built.session);
  if (spec.kind === 'planner' && root.SolvePlanner && root.QuestRange) {
    /* The plan record lives in session storage under
     * solve-session's own key for this environment (the
     * preview pages are /test/ pages by the gate above, so
     * the key is the /test/ one); solve-session reads it
     * back through its own read() when the page's Next
     * boundary settles the standing deal. */
    var seededPlan = planFor(spec, {
      createPlanner: function (cfg) { return root.SolvePlanner.create(cfg); },
      deriveTable: function (cfg) { return root.SolvePlanner.deriveTable(cfg); },
      guidedEligibility: function (range, ops) {
        return root.SolvePlanner.guidedEligibility(root.QuestRange, range, ops);
      } });
    if (seededPlan) {
      seedRecords['solve-session:/test/'] = JSON.stringify(seededPlan);
    }
  }
  var sessionOverlay = createOverlayStorage(seedRecords);
  var localOverlay = createOverlayStorage({});
  localOverlay.setItem(configKey, JSON.stringify(config));
  sessionOverlay.setItem('mathachoo:entered:' + Profiles.environmentFor(location.pathname), '1');
  try {
    Object.defineProperty(root, 'sessionStorage', { value: sessionOverlay, configurable: true });
    Object.defineProperty(root, 'localStorage', { value: localOverlay, configurable: true });
  } catch (e) { return; }

  api.active = true;
  api.spec = spec;
  api.fallback = spec.kind === 'power' && !built.pair;
  api.pair = built.pair;
  /* Explicit capture: serialize the CURRENT overlay state into a
   * new link. Never called by the game; never automatic. */
  api.capture = function () {
    var liveConfig = null, liveSession = null;
    try { liveConfig = JSON.parse(localOverlay.getItem(configKey)); } catch (e) {}
    try { liveSession = JSON.parse(sessionOverlay.getItem(sessionScope)); } catch (e) {}
    var fragment = captureFragment({ config: liveConfig, session: liveSession,
      seed: spec.seed }, Profiles);
    if (fragment === null) return null;
    return location.pathname + fragment;
  };
})(typeof self !== 'undefined' ? self : this);
